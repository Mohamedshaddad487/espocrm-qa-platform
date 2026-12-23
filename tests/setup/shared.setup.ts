import { test as setup } from '@playwright/test';
import { apiKeyAuth, createRecord, openApi, passwordAuth, requestToken, tokenAuth } from '../../src/api';
import { env } from '../../src/env';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { LoginPage } from '../../src/pages/login-page';
import { apiUserRole, salesManagerRole, salespersonRole } from '../../src/roles';
import {
  saveSharedState,
  sessionFile,
  sharedUserKeys,
  type SharedUser,
  type SharedUserKey,
} from '../../src/shared-state';

// Names carry a suffix per run, so the suite can run again on the same instance
// without meeting the users, or outdated roles, of an earlier run.
const run = randomSuffix();

setup('create shared teams, roles, Users and sessions', async ({ browser }) => {
  // A fresh instance is slow on its first requests, and this one test does all the preparation.
  setup.setTimeout(120_000);

  const admin = await openApi(passwordAuth(env.adminUserName, env.adminPassword));
  const createId = async (entityType: string, data: Record<string, unknown>) =>
    (await createRecord(admin, entityType, data)).id;

  const teamAId = await createId('Team', { name: `Team A ${run}` });
  const teamBId = await createId('Team', { name: `Team B ${run}` });

  // Roles go to users directly. EspoCRM merges roles to the most permissive level,
  // so a role on a team could hide a denial.
  const salespersonRoleId = await createId('Role', { name: `Salesperson ${run}`, ...salespersonRole });
  const salesManagerRoleId = await createId('Role', { name: `Sales Manager ${run}`, ...salesManagerRole });
  const apiUserRoleId = await createId('Role', { name: `API User ${run}`, ...apiUserRole });

  const createSharedUser = async (
    firstName: string,
    lastName: string,
    roleId: string,
    teamId: string,
  ): Promise<SharedUser> => {
    const userName = `${firstName}.${lastName}.${run}`.toLowerCase();
    const user = await createRecord(admin, 'User', {
      type: 'regular',
      userName,
      firstName,
      lastName: `${lastName} ${run}`,
      password: env.userPassword,
      rolesIds: [roleId],
      teamsIds: [teamId],
      defaultTeamId: teamId,
    });
    return { id: user.id, name: user.name, userName, token: await requestToken(userName, env.userPassword) };
  };

  const users: Record<SharedUserKey, SharedUser> = {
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

  saveSharedState({ teamAId, teamBId, apiKey, users });

  for (const key of sharedUserKeys) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.logIn(users[key].userName, env.userPassword);
    await expect(loginPage.userMenu).toBeVisible({ timeout: 30_000 });
    await context.storageState({ path: sessionFile(key) });
    await context.close();

    // Prove that the saved session alone is enough, as the UI tests rely on it.
    const savedContext = await browser.newContext({ storageState: sessionFile(key) });
    const savedPage = new LoginPage(await savedContext.newPage());
    await savedPage.goto();
    await expect(savedPage.userMenu).toBeVisible({ timeout: 30_000 });
    await savedContext.close();
  }
});
