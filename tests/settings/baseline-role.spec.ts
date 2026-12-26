import type { APIRequestContext } from '@playwright/test';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { AccountPage } from '../../src/pages/account-page';
import { Navigation } from '../../src/pages/navigation';
import { readSettings } from '../../src/settings';
import { read } from '../api/rest-support';

// The baseline role applies to every internal User, so these tests run alone.

/** Makes a role the baseline, or takes the baseline away. The fixture restores the setting. */
async function setBaseline(admin: APIRequestContext, role: ExtraRole | null): Promise<void> {
  const data = { baselineRoleId: role && extraRoleId(role) };
  await expect(await admin.put('Settings', { data })).toHaveStatus(200);
}

test('ROLE-09.1: the baseline role gives a User without a role its access, and takes it back', async ({
  admin,
  api,
  apiAs,
  createUser,
  createRecord,
  uniqueName,
}) => {
  const user = await apiAs(await createUser());
  const { id } = await createRecord('Account');
  const path = `Account/${id}`;
  const before = await read(api, path);
  await expect(await user.get(path)).toHaveStatus(403);

  await setBaseline(admin, 'accountReader');
  await expect(await user.get(path)).toHaveStatus(200);
  // The baseline gives what it names and nothing more.
  await expect(await user.put(path, { data: { description: uniqueName('ROLE-09') } })).toHaveStatus(403);
  expect(await read(api, path)).toEqual(before);

  await setBaseline(admin, null);
  await expect(await user.get(path)).toHaveStatus(403);
});

test('ROLE-09.2: the baseline role and the own roles of a User combine to the higher level', async ({
  admin,
  api,
  apiAs,
  createUser,
  createRecord,
  shared,
  uniqueName,
}) => {
  const userWith = async (role: ExtraRole) => {
    const user = await createUser({ rolesIds: [extraRoleId(role)] });
    return { id: user.id, api: await apiAs(user) };
  };
  const owner = await userWith('accountOwnRecords');
  const disabled = await userWith('accountDisabled');
  const own = await createRecord('Account', { assignedUserId: owner.id });
  const others = await createRecord('Account', { assignedUserId: shared.users.salespersonA.id });
  const before = await read(api, `Account/${others.id}`);
  const data = { description: uniqueName('ROLE-09') };

  await setBaseline(admin, 'accountReader');
  await expect(await owner.api.get(`Account/${others.id}`)).toHaveStatus(200);
  await expect(await owner.api.put(`Account/${own.id}`, { data })).toHaveStatus(200);
  await expect(await owner.api.put(`Account/${others.id}`, { data })).toHaveStatus(403);
  expect(await read(api, `Account/${others.id}`)).toEqual(before);
  // A role of the User that disables the scope does not take the baseline away.
  await expect(await disabled.api.get(`Account/${others.id}`)).toHaveStatus(200);

  // Nor does a baseline that disables the scope take away what a role of the User gives.
  await setBaseline(admin, 'accountDisabled');
  await expect(await owner.api.put(`Account/${own.id}`, { data })).toHaveStatus(200);
  await expect(await disabled.api.get(`Account/${others.id}`)).toHaveStatus(403);
});

test('ROLE-09.3: the baseline role does not apply to portal Users', async ({
  admin,
  apiAs,
  createUser,
  createPortalUser,
  createRecord,
}) => {
  const portalUser = await apiAs(await createPortalUser({}));
  const internal = await apiAs(await createUser());
  const { id } = await createRecord('Account');
  await setBaseline(admin, 'accountReader');

  await expect(await internal.get(`Account/${id}`)).toHaveStatus(200);
  await expect(await portalUser.get('App/user')).toHaveStatus(200);
  await expect(await portalUser.get(`Account/${id}`)).toHaveStatus(403);
});

test('ROLE-09.4: a regular User cannot set the baseline role', async ({ admin, apiAs, shared }) => {
  const user = await apiAs('salesManagerA');
  const data = { baselineRoleId: extraRoleId('accountReader') };

  await expect(await user.put('Settings', { data })).toHaveStatus(403);
  expect((await readSettings(admin)).baselineRoleId ?? null).toBe(shared.settings.baselineRoleId ?? null);

  await expect(await admin.put('Settings', { data })).toHaveStatus(200);
  expect(await readSettings(admin)).toMatchObject(data);
});

test('ROLE-09.5: with a baseline role, a User without a role sees the tab and the record', async ({
  admin,
  createUser,
  pageAs,
  createRecord,
}) => {
  const user = await createUser();
  const account = await createRecord('Account');
  const before = new Navigation(await pageAs(user));
  await expect(before.tab('Home')).toBeVisible();
  await expect(before.tab('Account')).toHaveCount(0);

  await setBaseline(admin, 'accountReader');
  // A new page, which loads the access again.
  const page = await pageAs(user);
  await expect(new Navigation(page).tab('Account')).toBeVisible();
  const accountPage = new AccountPage(page);
  await accountPage.goto(account.id);
  await expect(accountPage.field('name')).toContainText(account.name);
});
