import { accessStatus, asAnotherUser, openApi, passwordAuth, readJson, tokenAuth } from '../../src/api';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { newPassword } from '../../src/names';

test('AUTH-27.2: the session has the access of the User, and the administrator keeps their own', async ({
  createUser,
  createUserOfType,
}) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  const login = await openApi({ ...passwordAuth(administrator.userName, env.userPassword), ...asAnotherUser(user) });
  const { token, user: loggedIn } = await readJson<{ token: string; user: { id: string } }>(await login.get('App/user'));
  await login.dispose();
  expect(loggedIn.id).toBe(user.id);

  // Only administrators may read roles.
  const asUser = await openApi({ ...tokenAuth(administrator.userName, token), ...asAnotherUser(user) });
  await expect(await asUser.get(`User/${user.id}`)).toHaveStatus(200);
  await expect(await asUser.get('Role')).toHaveStatus(403);
  await asUser.dispose();
  const asAdministrator = await openApi(tokenAuth(administrator.userName, administrator.token));
  await expect(await asAdministrator.get('Role')).toHaveStatus(200);
  await asAdministrator.dispose();
});

test('AUTH-27.3: the password of the administrator is required', async ({ admin, createUser, createUserOfType }) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  const ownPassword = newPassword();
  await expect(await admin.put(`User/${user.id}`, { data: { password: ownPassword } })).toHaveStatus(200);
  const statusWith = (password: string) =>
    accessStatus({ ...passwordAuth(administrator.userName, password), ...asAnotherUser(user) });

  expect(await statusWith('wrong-password'), 'a wrong password').toBe(401);
  expect(await statusWith(''), 'no password').toBe(401);
  expect(await statusWith(ownPassword), 'the password of the User').toBe(401);
  expect(await statusWith(env.userPassword), 'the password of the administrator').toBe(200);
});

for (const type of ['regular', 'portal'] as const) {
  test(`AUTH-27.4: a ${type} User cannot log in as another User`, async ({ createUser, createUserOfType }) => {
    const { userName, portalId } = await createUserOfType(type);
    const target = await createUser();
    const administrator = await createUserOfType('admin');
    const password = passwordAuth(userName, env.userPassword);

    expect(await accessStatus({ ...password, ...asAnotherUser(target) }, portalId)).toBe(401);
    expect(await accessStatus(password, portalId), 'the own login').toBe(200);
    const asAdministrator = { ...passwordAuth(administrator.userName, env.userPassword), ...asAnotherUser(target) };
    expect(await accessStatus(asAdministrator), 'the administrator').toBe(200);
  });
}

test('AUTH-27.5: the other User cannot be an administrator, a portal User or an unknown one', async ({
  createUser,
  createUserOfType,
}) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  const statusAs = (target: { userName: string }) =>
    accessStatus({ ...passwordAuth(administrator.userName, env.userPassword), ...asAnotherUser(target) });

  expect(await statusAs(await createUserOfType('admin')), 'another administrator').toBe(401);
  expect(await statusAs(await createUserOfType('portal')), 'a portal User').toBe(401);
  expect(await statusAs({ userName: `unknown.${user.userName}` }), 'an unknown User').toBe(401);
  expect(await statusAs(user), 'a regular User').toBe(200);
});
