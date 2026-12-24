import type { APIRequestContext } from '@playwright/test';
import { logInStatus, readJson, requestToken } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { env } from '../../src/env';
import { expect, test as base } from '../../src/fixtures';
import { runJob } from '../../src/jobs';
import { LoginPage } from '../../src/pages/login-page';
import { saveSharedSession } from '../../src/sessions';
import { readSettings } from '../../src/settings';
import { saveSharedState, sharedUserKeys } from '../../src/shared-state';

// Every session that a test checks belongs to a new User: these tests end sessions.

/** The settings are in hours. */
const oneMinute = 1 / 60;

const test = base.extend<{ endExpiredSessions: () => Promise<void> }>({
  /**
   * Ends every expired session with the job for it. A request does not check the age of its session.
   * The job works on all Users and ends at most 500 sessions in one run, so it runs until none is
   * left. After the test, the shared Users log in again, because other tests need their sessions.
   */
  endExpiredSessions: [
    async ({ admin, browser, shared }, use) => {
      await use(async () => {
        let before: number;
        let after = await activeSessions(admin);
        do {
          before = after;
          await runJob('AuthTokenControl');
          after = await activeSessions(admin);
        } while (after < before);
      });
      for (const key of sharedUserKeys) {
        const user = shared.users[key];
        user.token = await requestToken(user.userName, env.userPassword);
        await saveSharedSession(browser, key, user.userName);
      }
      saveSharedState(shared);
    },
    { timeout: 60_000 },
  ],
});

/**
 * How many sessions are active, of one User or of all. Unlike a request in a session, this does not
 * use it. Each call opens a session of the administrator.
 */
async function activeSessions(admin: APIRequestContext, user?: TestUser): Promise<number> {
  const params = {
    maxSize: 1,
    'where[0][type]': 'isTrue',
    'where[0][attribute]': 'isActive',
    ...(user && {
      'where[1][type]': 'equals',
      'where[1][attribute]': 'userId',
      'where[1][value]': user.id,
    }),
  };
  return (await readJson<{ total: number }>(await admin.get('AuthToken', { params }))).total;
}

test.describe('AUTH-07: token lifetime and idle time', () => {
  // One test for both settings, because the sessions have to get older than one minute.
  test('AUTH-07.1: an unused session ends after the idle time, and a used one after its lifetime', async ({
    admin,
    browser,
    apiAs,
    pageAs,
    createUser,
    endExpiredSessions,
  }) => {
    test.setTimeout(150_000);
    const onlyIdleTime = { authTokenLifetime: 0, authTokenMaxIdleTime: oneMinute };
    await expect(await admin.put('Settings', { data: onlyIdleTime })).toHaveStatus(200);
    // First the old sessions of other tests, which can take many runs of the job.
    await endExpiredSessions();

    const user = await createUser();
    const newSession = async () =>
      apiAs({ ...user, token: await requestToken(user.userName, env.userPassword) });
    const idle = await apiAs(user);
    const used = await newSession();
    // An open page asks for notifications all the time, so it is never idle. A closed one is.
    const page = await pageAs(user);
    const storageState = await page.context().storageState();
    await page.context().close();

    await endExpiredSessions();
    expect(await activeSessions(admin, user), 'before the idle time is over').toBe(3);
    await expect(async () => {
      await expect(await used.get('App/user')).toHaveStatus(200);
      await endExpiredSessions();
      expect(await activeSessions(admin, user)).toBe(1);
    }).toPass({ timeout: 90_000, intervals: [5_000] });
    await expect(await idle.get('App/user')).toHaveStatus(401);
    await expect(await used.get('App/user')).toHaveStatus(200);

    // The used session is now older than one minute, and this new one is not.
    const recent = await newSession();
    const onlyLifetime = { authTokenLifetime: oneMinute, authTokenMaxIdleTime: 0 };
    await expect(await admin.put('Settings', { data: onlyLifetime })).toHaveStatus(200);
    await expect(async () => {
      await endExpiredSessions();
      expect(await activeSessions(admin, user)).toBe(1);
    }).toPass({ timeout: 20_000 });
    await expect(await used.get('App/user')).toHaveStatus(401);
    await expect(await recent.get('App/user')).toHaveStatus(200);

    // The browser that was closed all the time has to log in again.
    const reopened = await browser.newContext({ storageState });
    const loginPage = new LoginPage(await reopened.newPage());
    await loginPage.goto();
    await expect(loginPage.loginButton).toBeVisible();
    await loginPage.logIn(user.userName, env.userPassword);
    await expect(loginPage.userMenu).toBeVisible();
    await reopened.close();
  });

  test('AUTH-07.2: a new instance has no lifetime and an idle time of 48 hours', ({ shared }) => {
    expect(shared.settings).toMatchObject({ authTokenLifetime: 0, authTokenMaxIdleTime: 48 });
  });

  for (const setting of ['authTokenLifetime', 'authTokenMaxIdleTime']) {
    test(`AUTH-07.3: ${setting} accepts 0 and more, and nothing else`, async ({ admin }) => {
      for (const value of [0, 0.5]) {
        await expect(await admin.put('Settings', { data: { [setting]: value } })).toHaveStatus(200);
        expect((await readSettings(admin))[setting]).toBe(value);
      }
      for (const value of [-1, 'two days']) {
        await expect(await admin.put('Settings', { data: { [setting]: value } })).toHaveStatus(400);
        expect((await readSettings(admin))[setting]).toBe(0.5);
      }
    });
  }
});

test.describe('AUTH-08: one token per User', () => {
  for (const type of ['regular', 'portal'] as const) {
    test(`AUTH-08.1: with the setting on, a new login of a ${type} User ends the older session`, async ({
      admin,
      apiAs,
      createUserOfType,
    }) => {
      const user = await createUserOfType(type);
      const other = await apiAs(await createUserOfType(type));
      const logIn = async () =>
        apiAs({ ...user, token: await requestToken(user.userName, env.userPassword, user.portalId) });
      const first = await apiAs(user);

      // Off, as on a new instance: this is the control.
      const second = await logIn();
      await expect(await first.get('App/user')).toHaveStatus(200);
      await expect(await second.get('App/user')).toHaveStatus(200);

      await expect(await admin.put('Settings', { data: { authTokenPreventConcurrent: true } })).toHaveStatus(200);
      const third = await logIn();
      await expect(await first.get('App/user')).toHaveStatus(401);
      await expect(await second.get('App/user')).toHaveStatus(401);
      await expect(await third.get('App/user')).toHaveStatus(200);
      await expect(await other.get('App/user')).toHaveStatus(200);
    });
  }

  test('AUTH-08.2: a failed login ends no session', async ({ admin, apiAs, createUser }) => {
    const user = await createUser();
    const session = await apiAs(user);
    await expect(await admin.put('Settings', { data: { authTokenPreventConcurrent: true } })).toHaveStatus(200);

    expect(await logInStatus(user.userName, 'wrong-password')).toBe(401);
    await expect(await session.get('App/user')).toHaveStatus(200);
    expect(await logInStatus(user.userName, env.userPassword)).toBe(200);
    await expect(await session.get('App/user')).toHaveStatus(401);
  });

  test('AUTH-08.3: a login in a second browser logs the first one out', async ({ admin, pageAs, createUser }) => {
    const user = await createUser();
    await expect(await admin.put('Settings', { data: { authTokenPreventConcurrent: true } })).toHaveStatus(200);
    const first = await pageAs(user);
    await first.reload();
    await expect(new LoginPage(first).userMenu).toBeVisible();

    const second = await pageAs(user);
    await first.reload();
    await expect(new LoginPage(first).loginButton).toBeVisible();
    await second.reload();
    await expect(new LoginPage(second).userMenu).toBeVisible();
  });
});
