import { apiKeyAuth, logInStatus, openApi, passwordAuth } from '../../src/api';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';

test.describe('P2: API request without valid credentials is refused', () => {
  test('P2: the same request with a valid API key is accepted', async ({ api }) => {
    await expect(await api.get('Lead')).toHaveStatus(200);
  });

  const invalidCredentials = [
    { title: 'no credentials', headers: () => ({}) },
    { title: 'an unknown API key', headers: () => apiKeyAuth('unknown-key') },
    {
      title: 'a wrong password',
      headers: (userName: string) => passwordAuth(userName, 'wrong-password'),
    },
  ];

  for (const { title, headers } of invalidCredentials) {
    test(`P2: ${title}`, async ({ shared }) => {
      const api = await openApi(headers(shared.users.salespersonA.userName));
      await expect(await api.get('Lead')).toHaveStatus(401);
      await api.dispose();
    });
  }
});

test.describe('AUTH-04: login data', () => {
  test('AUTH-04.2: the user name is accepted in any letter case', async ({ createUser }) => {
    const { userName } = await createUser();
    const mixedCase = userName.replace('user', 'uSeR');
    for (const name of [userName, userName.toUpperCase(), mixedCase]) {
      expect(await logInStatus(name, env.userPassword), name).toBe(200);
    }
  });

  test('AUTH-04.3: an empty user name or password, or a password in another case, is refused', async ({
    createUser,
  }) => {
    const { userName } = await createUser();
    expect(await logInStatus('', env.userPassword)).toBe(401);
    expect(await logInStatus(userName, '')).toBe(401);
    expect(await logInStatus(userName, env.userPassword.toUpperCase())).toBe(401);
    expect(await logInStatus(userName, env.userPassword)).toBe(200);
  });
});

test.describe('AUTH-05: who cannot log in', () => {
  for (const type of ['regular', 'portal'] as const) {
    test(`AUTH-05.1: an inactive ${type} User is refused`, async ({ admin, apiAs, createUserOfType }) => {
      const user = await createUserOfType(type);
      const openSession = await apiAs(user);
      const logIn = () => logInStatus(user.userName, env.userPassword, user.portalId);
      const setActive = async (isActive: boolean) =>
        expect(await admin.put(`User/${user.id}`, { data: { isActive } })).toHaveStatus(200);

      expect(await logIn()).toBe(200);
      await expect(await openSession.get('App/user')).toHaveStatus(200);

      await setActive(false);
      expect(await logIn()).toBe(401);
      await expect(await openSession.get('App/user')).toHaveStatus(401);

      // The password is still the right one: only the inactive User was the reason.
      await setActive(true);
      expect(await logIn()).toBe(200);
    });
  }

  test('AUTH-05.2: an unknown User is refused', async ({ createUser }) => {
    const { userName } = await createUser();
    expect(await logInStatus(`unknown.${userName}`, env.userPassword)).toBe(401);
    expect(await logInStatus(userName, env.userPassword)).toBe(200);
  });
});
