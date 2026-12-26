import { test as setup } from '@playwright/test';
import { apiKeyAuth, createRecord, openAdminApi, openApi, tokenAuth } from '../../src/api';
import { createTestUser, type TestUser } from '../../src/builders';
import { createExtraRoles } from '../../src/extra-roles';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { apiUserRole, mailUserRole, salesManagerRole, salespersonRole } from '../../src/roles';
import { saveSharedSession } from '../../src/sessions';
import { neverEmptySettings, readSettings } from '../../src/settings';
import { saveSharedState, sharedUserKeys, type SharedUserKey } from '../../src/shared-state';

// Names carry a suffix per run, so the suite can run again on the same instance
// without meeting the users, or outdated roles, of an earlier run.
const run = randomSuffix();

setup('create shared teams, roles, Users and sessions', async ({ browser }) => {
  // A fresh instance is slow on its first requests, and this one test does all the preparation.
  setup.setTimeout(120_000);

  const admin = await openAdminApi();
  await expect(await admin.put('Settings', { data: neverEmptySettings })).toHaveStatus(200);
  const settings = await readSettings(admin);
  const createId = async (entityType: string, data: Record<string, unknown>) =>
    (await createRecord(admin, entityType, data)).id;

  const teamAId = await createId('Team', { name: `Team A ${run}` });
  const teamBId = await createId('Team', { name: `Team B ${run}` });

  // Roles go to users directly. EspoCRM merges roles to the most permissive level,
  // so a role on a team could hide a denial.
  const salespersonRoleId = await createId('Role', { name: `Salesperson ${run}`, ...salespersonRole });
  const salesManagerRoleId = await createId('Role', { name: `Sales Manager ${run}`, ...salesManagerRole });
  const apiUserRoleId = await createId('Role', { name: `API User ${run}`, ...apiUserRole });
  const emptyPortalRoleId = await createId('PortalRole', { name: `No access ${run}`, data: {} });
  const mailUserRoleId = await createId('Role', { name: `Mail User ${run}`, ...mailUserRole });

  const createSharedUser = (firstName: string, lastName: string, roleId: string, teamId: string) =>
    createTestUser(admin, {
      userName: `${firstName}.${lastName}.${run}`.toLowerCase(),
      firstName,
      lastName: `${lastName} ${run}`,
      rolesIds: [roleId],
      teamsIds: [teamId],
      defaultTeamId: teamId,
    });

  const users: Record<SharedUserKey, TestUser> = {
    salespersonA: await createSharedUser('SalespersonA', 'Test', salespersonRoleId, teamAId),
    salesManagerA: await createSharedUser('SalesManagerA', 'Test', salesManagerRoleId, teamAId),
    salespersonB: await createSharedUser('SalespersonB', 'Test', salespersonRoleId, teamBId),
  };

  const apiUser = await createRecord(admin, 'User', {
    type: 'api',
    userName: `api.${run}`,
    authMethod: 'ApiKey',
    rolesIds: [apiUserRoleId],
  });
  await createExtraRoles(admin);
  await admin.dispose();

  const apiKey = String(apiUser.apiKey);

  // Fail here, and not in some later test, if a credential does not work.
  const credentials = [
    apiKeyAuth(apiKey),
    ...sharedUserKeys.map((key) => tokenAuth(users[key].userName, users[key].token)),
  ];
  for (const headers of credentials) {
    const api = await openApi(headers);
    await expect(await api.get('Lead')).toHaveStatus(200);
    await api.dispose();
  }

  saveSharedState({ teamAId, teamBId, apiKey, mailUserRoleId, emptyPortalRoleId, users, settings });

  for (const key of sharedUserKeys) await saveSharedSession(browser, key, users[key].userName);
});
