import { accessStatus, openApi, passwordAuth, readJson, tokenAuth } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';

// Tokens and cookies are secrets, and the log is public. So these tests compare only statuses.

const cookieName = 'auth-token-secret';

interface Session {
  token: string;
  /** The value of the cookie, or undefined if EspoCRM set none. */
  secret?: string;
  /** The value of the cookie after a logout in this session. */
  logOut: () => Promise<string | undefined>;
}

/** Logs in like the login form, which asks for a token secret, or without asking for one. */
async function logIn({ userName, portalId }: TestUser, withSecret: boolean): Promise<Session> {
  const headers = {
    ...passwordAuth(userName, env.userPassword),
    ...(withSecret && { 'Espo-Authorization-Create-Token-Secret': 'true' }),
  };
  // Like a browser, the client keeps the cookie and sends it with every request.
  const client = await openApi(headers, portalId);
  const cookie = async () => (await client.storageState()).cookies.find(({ name }) => name === cookieName)?.value;
  const { token } = await readJson<{ token: string }>(await client.get('App/user'));
  return {
    token,
    secret: await cookie(),
    logOut: async () => {
      const answer = await client.post('App/destroyAuthToken', { headers: tokenAuth(userName, token), data: { token } });
      expect(answer.status()).toBe(200);
      const left = await cookie();
      await client.dispose();
      return left;
    },
  };
}

function statusWith({ userName, portalId }: TestUser, token: string, secret?: string): Promise<number> {
  const headers = tokenAuth(userName, token);
  if (secret !== undefined) headers.Cookie = `${cookieName}=${secret}`;
  return accessStatus(headers, portalId);
}

for (const type of ['regular', 'portal', 'admin'] as const) {
  test(`AUTH-25.1: a token with a secret works only with its cookie (${type} User)`, async ({ createUserOfType }) => {
    const user = await createUserOfType(type);
    const first = await logIn(user, true);
    const second = await logIn(user, true);
    expect(Boolean(first.secret && second.secret), 'each login sets the cookie').toBe(true);

    expect(await statusWith(user, first.token, first.secret), 'its cookie').toBe(200);
    expect(await statusWith(user, first.token), 'no cookie').toBe(401);
    expect(await statusWith(user, first.token, ''), 'an empty cookie').toBe(401);
    expect(await statusWith(user, first.token, second.secret), 'the cookie of another session').toBe(401);
    // The refused requests did not end the session, and the other cookie is a good one.
    expect(await statusWith(user, first.token, first.secret), 'its cookie again').toBe(200);
    expect(await statusWith(user, second.token, second.secret), 'the other session').toBe(200);
  });
}

test('AUTH-25.2: a token requested without a secret needs no cookie', async ({ createUser }) => {
  const user = await createUser();
  const { token, secret } = await logIn(user, false);
  expect(secret === undefined, 'no cookie is set').toBe(true);
  expect(await statusWith(user, token)).toBe(200);
});

test('AUTH-25.3: a logout ends the token and removes the cookie', async ({ createUser }) => {
  const user = await createUser();
  const { token, secret, logOut } = await logIn(user, true);
  const other = await logIn(user, true);
  expect(await statusWith(user, token, secret)).toBe(200);

  const left = await logOut();
  expect(left === undefined, 'the cookie is gone').toBe(true);
  expect(await statusWith(user, token, secret)).toBe(401);
  expect(await statusWith(user, other.token, other.secret)).toBe(200);
});
