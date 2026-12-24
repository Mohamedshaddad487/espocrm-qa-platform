import { logInStatus, requestToken } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { newPassword } from '../../src/names';

// These tests change passwords, so they use only new Users and never the administrator.
const path = 'UserSecurity/password';

/** Proves that a refused change changed nothing. */
async function expectOldPassword({ userName, portalId }: TestUser, refused: string): Promise<void> {
  expect(await logInStatus(userName, refused, portalId), 'login with the refused password').toBe(401);
  expect(await logInStatus(userName, env.userPassword, portalId), 'login with the old password').toBe(200);
}

for (const type of ['regular', 'portal', 'admin'] as const) {
  test(`AUTH-12.1: a User of type ${type} changes their own password`, async ({ apiAs, createUserOfType }) => {
    const user = await createUserOfType(type);
    const api = await apiAs(user);
    const password = newPassword();

    await expect(await api.put(path, { data: { currentPassword: env.userPassword, password } })).toHaveStatus(200);
    expect(await logInStatus(user.userName, password, user.portalId)).toBe(200);
    expect(await logInStatus(user.userName, env.userPassword, user.portalId)).toBe(401);
  });
}

test('AUTH-12.2: the change needs the current password', async ({ apiAs, createUser }) => {
  const user = await createUser();
  const api = await apiAs(user);
  const password = newPassword();
  const refusals = [
    { data: { password }, status: 400 },
    { data: { password, currentPassword: '' }, status: 403 },
    { data: { password, currentPassword: 'wrong-password' }, status: 403 },
    { data: { password, currentPassword: password }, status: 403 },
  ];

  for (const { data, status } of refusals) {
    await expect(await api.put(path, { data })).toHaveStatus(status);
    await expectOldPassword(user, password);
  }

  // The same request works with the current password.
  await expect(await api.put(path, { data: { password, currentPassword: env.userPassword } })).toHaveStatus(200);
  expect(await logInStatus(user.userName, password)).toBe(200);
});

test('AUTH-12.3: a User who may edit the own record cannot set a password without the current one', async ({
  admin,
  apiAs,
  createRole,
  createUser,
}) => {
  const role = await createRole({ data: { User: { read: 'all', edit: 'own' } } });
  const user = await createUser({ rolesIds: [role.id] });
  const other = await createUser();
  const api = await apiAs(user);
  const password = newPassword();

  // The User can edit the own record, and EspoCRM leaves the password out of the change.
  const own = await api.put(`User/${user.id}`, { data: { password, title: 'Changed' } });
  await expect(own).toHaveStatus(200);
  expect(await own.json()).toMatchObject({ title: 'Changed' });
  await expectOldPassword(user, password);

  await expect(await api.get(`User/${other.id}`)).toHaveStatus(200);
  await expect(await api.put(`User/${other.id}`, { data: { password } })).toHaveStatus(403);
  await expectOldPassword(other, password);

  // The same request works for the administrator.
  await expect(await admin.put(`User/${other.id}`, { data: { password } })).toHaveStatus(200);
  expect(await logInStatus(other.userName, password)).toBe(200);
});

test('AUTH-12.4: a password can have 150 characters and not more', async ({ apiAs, createUser }) => {
  const user = await createUser();
  const api = await apiAs(user);
  const change = (password: string) => api.put(path, { data: { currentPassword: env.userPassword, password } });

  const tooLong = newPassword(151);
  await expect(await change(tooLong)).toHaveStatus(403);
  await expectOldPassword(user, tooLong);

  const longest = newPassword(150);
  await expect(await change(longest)).toHaveStatus(200);
  expect(await logInStatus(user.userName, longest)).toBe(200);
});

test('AUTH-12.5: the change ends the open sessions of the User', async ({ apiAs, createUser }) => {
  const user = await createUser();
  const first = await apiAs(user);
  const second = await apiAs({ ...user, token: await requestToken(user.userName, env.userPassword) });
  const other = await apiAs(await createUser());
  await expect(await second.get('App/user')).toHaveStatus(200);

  const data = { currentPassword: env.userPassword, password: newPassword() };
  await expect(await first.put(path, { data })).toHaveStatus(200);
  await expect(await first.get('App/user')).toHaveStatus(401);
  await expect(await second.get('App/user')).toHaveStatus(401);
  await expect(await other.get('App/user')).toHaveStatus(200);
});
