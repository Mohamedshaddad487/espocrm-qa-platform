import type { APIRequestContext } from '@playwright/test';
import { logInStatus, requestToken } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { env } from '../../src/env';
import { expect, test as base } from '../../src/fixtures';

interface Sessions {
  user: TestUser;
  first: APIRequestContext;
  second: APIRequestContext;
}

const test = base.extend<{
  /** Two sessions of one new User. Each has its own token. */
  twoSessions: (type: 'regular' | 'portal') => Promise<Sessions>;
}>({
  twoSessions: async ({ apiAs, createUserOfType }, use) => {
    await use(async (type) => {
      const user = await createUserOfType(type);
      const token = await requestToken(user.userName, env.userPassword, user.portalId);
      return { user, first: await apiAs(user), second: await apiAs({ ...user, token }) };
    });
  },
});

for (const type of ['regular', 'portal'] as const) {
  test(`AUTH-06.1: the logout of a ${type} User ends one session only`, async ({ twoSessions }) => {
    const { user, first, second } = await twoSessions(type);
    await expect(await first.get('App/user')).toHaveStatus(200);

    const logout = await first.post('App/destroyAuthToken', { data: { token: user.token } });
    await expect(logout).toHaveStatus(200);
    expect(await logout.json()).toBe(true);
    await expect(await first.get('App/user')).toHaveStatus(401);
    await expect(await second.get('App/user')).toHaveStatus(200);
  });
}

test('AUTH-06.2: a logout without a valid token ends no session', async ({ twoSessions }) => {
  const { first, second } = await twoSessions('regular');
  const unknown = await first.post('App/destroyAuthToken', { data: { token: 'no-such-token' } });
  await expect(unknown).toHaveStatus(200);
  expect(await unknown.json()).toBe(false);
  await expect(await first.post('App/destroyAuthToken', { data: {} })).toHaveStatus(400);

  await expect(await first.get('App/user')).toHaveStatus(200);
  await expect(await second.get('App/user')).toHaveStatus(200);
});

for (const type of ['regular', 'portal'] as const) {
  test(`AUTH-11.1: the administrator ends every session of a ${type} User`, async ({ admin, twoSessions }) => {
    const { user, first, second } = await twoSessions(type);
    const other = await twoSessions(type);
    await expect(await first.get('App/user')).toHaveStatus(200);
    await expect(await second.get('App/user')).toHaveStatus(200);

    await expect(await admin.post(`User/${user.id}/revokeAllAuthenticationTokens`)).toHaveStatus(200);
    await expect(await first.get('App/user')).toHaveStatus(401);
    await expect(await second.get('App/user')).toHaveStatus(401);
    await expect(await other.first.get('App/user')).toHaveStatus(200);
    expect(await logInStatus(user.userName, env.userPassword, user.portalId)).toBe(200);
  });

  test(`AUTH-11.2: a ${type} User cannot end the sessions of another User`, async ({ admin, twoSessions }) => {
    const { user, first, second } = await twoSessions('regular');
    const other = await twoSessions(type);
    const path = `User/${user.id}/revokeAllAuthenticationTokens`;

    await expect(await other.first.post(path)).toHaveStatus(403);
    await expect(await first.get('App/user')).toHaveStatus(200);
    await expect(await second.get('App/user')).toHaveStatus(200);

    // The same request works for the administrator.
    await expect(await admin.post(path)).toHaveStatus(200);
    await expect(await first.get('App/user')).toHaveStatus(401);
  });
}

test('AUTH-11.3: a User can end all of their own sessions', async ({ twoSessions }) => {
  const { user, first, second } = await twoSessions('regular');
  await expect(await first.post(`User/${user.id}/revokeAllAuthenticationTokens`)).toHaveStatus(200);
  await expect(await first.get('App/user')).toHaveStatus(401);
  await expect(await second.get('App/user')).toHaveStatus(401);
});
