import type { APIRequestContext } from '@playwright/test';
import { openApi, passwordAuth, readJson } from '../../src/api';
import { installedLoginLimit, setLoginLimit } from '../../src/config';
import { docker } from '../../src/docker';
import { env } from '../../src/env';
import { expect, test as base } from '../../src/fixtures';

// The defaults in the EspoCRM docs. No test sets the period, so the instance has its default.
const limit = 10;
const periodSeconds = 60;

// Logs in like the login form. The correct password is only in the environment of the container.
const logInScript = `curl -s -o /dev/null -w '%{http_code}' \
  -H "Espo-Authorization: $(printf '%s:%s' "$1" "\${2-$ESPOCRM_USER_PASSWORD}" | base64 -w 0)" \
  http://app/api/v1/App/user`;

/** Logs in from a container and returns the status. Without a wrong password, it uses the correct one. */
async function logInFrom(container: string, userName: string, wrongPassword?: string): Promise<number> {
  const args = wrongPassword === undefined ? [userName] : [userName, wrongPassword];
  return Number(await docker('exec', container, 'sh', '-c', logInScript, 'sh', ...args));
}

/** The IP addresses of the failed logins that EspoCRM still counts, one for each login. */
async function countedFailures(admin: APIRequestContext): Promise<string[]> {
  const answer = await admin.get('AuthLogRecord', {
    params: {
      orderBy: 'createdAt',
      order: 'desc',
      maxSize: 200,
      'where[0][type]': 'isTrue',
      'where[0][attribute]': 'isDenied',
    },
  });
  const { list } = await readJson<{ list: { ipAddress: string; requestTime: number }[] }>(answer);
  // The clock of the server, because this machine can have another time.
  const { date } = answer.headers();
  if (!date) throw new Error('The answer of EspoCRM has no date.');
  const now = Date.parse(date) / 1000;
  return list.filter(({ requestTime }) => requestTime > now - periodSeconds - 1).map(({ ipAddress }) => ipAddress);
}

const test = base.extend<{ loginClient: string; defaultLimit: void }>({
  /** ID of a new container with its own IP address, for `logInFrom`. */
  loginClient: async ({}, use) => {
    const container = await docker('compose', 'run', '--detach', '--rm', 'login-client');
    await use(container);
    await docker('rm', '--force', '--volumes', container);
  },

  /** Gives the instance the default limit of failed logins, and the raised one again after the test. */
  defaultLimit: [
    async ({ admin, loginClient }, use) => {
      const address = await docker(
        'inspect',
        '--format',
        '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
        loginClient,
      );
      // Failed logins of earlier tests still count. They would block the address of the other tests as
      // soon as the limit is lower. A new container can also have the address of an earlier one.
      await expect(async () => {
        const failures = await countedFailures(admin);
        expect(failures).not.toContain(address);
        expect(failures.length).toBeLessThanOrEqual(limit);
      }).toPass({ timeout: (periodSeconds + 15) * 1000, intervals: [1000] });

      const installedLimit = await installedLoginLimit();
      try {
        await setLoginLimit(limit);
        await use();
      } finally {
        await setLoginLimit(installedLimit);
      }
    },
    // Its own time, so a test that used up all of its time cannot stop the restore.
    { auto: true, timeout: 120_000 },
  ],
});

test('M1: more than 10 failed logins block the IP address for 60 seconds', async ({
  admin,
  createUser,
  loginClient,
}) => {
  test.setTimeout(120_000);
  const { userName } = await createUser();
  const logIn = () => logInFrom(loginClient, userName);
  const failToLogIn = () => logInFrom(loginClient, userName, 'wrong-password');
  expect(await logIn()).toBe(200);

  const firstFailure = Date.now();
  for (let count = 1; count <= limit; count++) expect(await failToLogIn()).toBe(401);
  // Exactly at the limit, which is still allowed.
  expect(await logIn()).toBe(200);

  expect(await failToLogIn()).toBe(401);
  expect(await logIn()).toBe(403);

  // The block is about the address: the same User and the administrator get in from another one.
  const elsewhere = await openApi(passwordAuth(userName, env.userPassword));
  await expect(await elsewhere.get('App/user')).toHaveStatus(200);
  await elsewhere.dispose();
  await expect(await admin.get('App/user')).toHaveStatus(200);

  // It ends when the first failure is older than the period, because 10 failures are allowed.
  const answers = new Set<number>();
  await expect(async () => {
    const status = await logIn();
    answers.add(status);
    expect(status).toBe(200);
  }).toPass({ timeout: (periodSeconds + 15) * 1000, intervals: [1000] });
  // One second less, because EspoCRM measures the period with the clock of its container.
  expect(Date.now() - firstFailure).toBeGreaterThanOrEqual((periodSeconds - 1) * 1000);
  expect([...answers]).toEqual([403, 200]);
});
