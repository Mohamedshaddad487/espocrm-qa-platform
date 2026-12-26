import { accessStatus, apiKeyAuth, passwordAuth, readJson, tokenAuth, validationFailure } from '../../src/api';
import { env } from '../../src/env';
import { expect } from '../../src/fixtures';
import { accessStatusFromLoopback, test as base } from '../../src/login-client';
import { LoginPage } from '../../src/pages/login-page';
import { SettingsPage } from '../../src/pages/settings-page';
import { readSettings } from '../../src/settings';

interface Restriction {
  /** The IP address of all tests, as EspoCRM sees it. */
  ownAddress: string;
  /**
   * Restricts access to these addresses. `admin` is on the list of excluded Users in the same request:
   * otherwise nothing could turn the restriction off again.
   */
  restrictTo: (whitelist: string[], excludedUserIds?: string[]) => Promise<void>;
}

const test = base.extend<{ restriction: Restriction }>({
  restriction: async ({ admin }, use) => {
    const { user } = await readJson<{ user: { id: string; ipAddress: string } }>(await admin.get('App/user'));
    await use({
      ownAddress: user.ipAddress,
      restrictTo: async (authIpAddressWhitelist, excludedUserIds = []) => {
        const data = {
          authIpAddressCheck: true,
          authIpAddressWhitelist,
          authIpAddressCheckExcludedUsersIds: [user.id, ...excludedUserIds],
        };
        await expect(await admin.put('Settings', { data })).toHaveStatus(200);
      },
    });
  },
});

const passwordOf = ({ userName }: { userName: string }) => passwordAuth(userName, env.userPassword);

for (const type of ['regular', 'admin'] as const) {
  test(`AUTH-26.1: a User (${type}) gets in only from a listed address`, async ({
    admin,
    createUserOfType,
    loginClient,
    restriction,
  }) => {
    const user = await createUserOfType(type);
    const session = tokenAuth(user.userName, user.token);
    const statuses = async () => ({
      login: await loginClient.accessStatus(passwordOf(user)),
      session: await loginClient.accessStatus(session),
    });
    // Without the check, the list has no effect.
    const onlyList = { authIpAddressWhitelist: [restriction.ownAddress] };
    await expect(await admin.put('Settings', { data: onlyList })).toHaveStatus(200);
    expect(await statuses()).toEqual({ login: 200, session: 200 });

    await restriction.restrictTo([restriction.ownAddress]);
    expect(await statuses()).toEqual({ login: 403, session: 403 });
    expect(await accessStatus(passwordOf(user)), 'from the listed address').toBe(200);

    await restriction.restrictTo([restriction.ownAddress, loginClient.address]);
    expect(await statuses()).toEqual({ login: 200, session: 200 });
  });
}

test('AUTH-26.2: an excluded User gets in from an address that is not listed', async ({
  createUser,
  loginClient,
  restriction,
}) => {
  const first = await createUser();
  const second = await createUser();
  const statuses = async () => [
    await loginClient.accessStatus(passwordOf(first)),
    await loginClient.accessStatus(passwordOf(second)),
  ];
  await restriction.restrictTo([restriction.ownAddress], [first.id]);
  expect(await statuses()).toEqual([200, 403]);
  await restriction.restrictTo([restriction.ownAddress], [second.id]);
  expect(await statuses()).toEqual([403, 200]);
});

test('AUTH-26.3: the restriction applies to an API User and not to a portal User', async ({
  createApiUser,
  createPortalUser,
  loginClient,
  restriction,
}) => {
  const { apiKey } = await createApiUser('ApiKey');
  const portalUser = await createPortalUser({});
  const statuses = async () => ({
    apiUser: await loginClient.accessStatus(apiKeyAuth(apiKey)),
    portalUser: await loginClient.accessStatus(passwordOf(portalUser), portalUser.portalId),
  });
  expect(await statuses()).toEqual({ apiUser: 200, portalUser: 200 });
  await restriction.restrictTo([restriction.ownAddress]);
  expect(await statuses()).toEqual({ apiUser: 403, portalUser: 200 });
});

for (const { title, listed, inside, outside } of [
  {
    title: 'a range includes its first and its last address',
    listed: '127.0.1.8/29',
    inside: ['127.0.1.8', '127.0.1.15'],
    outside: ['127.0.1.7', '127.0.1.16'],
  },
  {
    title: 'a single address includes no other one',
    listed: '127.0.1.8',
    inside: ['127.0.1.8'],
    outside: ['127.0.1.7', '127.0.1.9'],
  },
]) {
  test(`AUTH-26.4: ${title}`, async ({ createUser, restriction }) => {
    const user = await createUser();
    const statusFrom = (address: string) => accessStatusFromLoopback(address, passwordOf(user));
    for (const address of outside) expect(await statusFrom(address), address).toBe(200);

    await restriction.restrictTo([restriction.ownAddress, listed]);
    for (const address of inside) expect(await statusFrom(address), address).toBe(200);
    for (const address of outside) expect(await statusFrom(address), address).toBe(403);
  });
}

test('AUTH-26.5: the list checks each new item', async ({ admin }) => {
  const name = 'authIpAddressWhitelist';
  const save = (item: string) => admin.put('Settings', { data: { [name]: [item] } });
  for (const item of ['192.0.2.1', '192.0.2.0/24', '192.0.2.1/32', '2001:db8::1', '2001:db8::/128']) {
    await expect(await save(item)).toHaveStatus(200);
    expect((await readSettings(admin))[name]).toEqual([item]);
  }
  const last = ['2001:db8::/128'];
  for (const item of ['192.0.2.256', '192.0.2', '192.0.2.0/', '192.0.2.0/x', '2001:db8::/129', 'example.com']) {
    const answer = await save(item);
    await expect(answer).toHaveStatus(400);
    expect(await answer.json(), item).toMatchObject(validationFailure(name, 'valid'));
    expect((await readSettings(admin))[name]).toEqual(last);
  }
});

test('AUTH-26.6: the administrator turns the restriction on, and the login form refuses other addresses', async ({
  admin,
  page,
  pageAs,
  createUser,
  createUserOfType,
}) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  // Both administrators are excluded before the check is on, so nothing in the form can lock them out.
  const { user: self } = await readJson<{ user: { id: string } }>(await admin.get('App/user'));
  const exclude = async (...ids: string[]) => {
    const data = { authIpAddressCheckExcludedUsersIds: [self.id, administrator.id, ...ids] };
    await expect(await admin.put('Settings', { data })).toHaveStatus(200);
  };
  await exclude();

  const settingsPage = new SettingsPage(await pageAs(administrator), 'authentication');
  await settingsPage.goto();
  await settingsPage.checkbox('authIpAddressCheck').check();
  // An address for documentation, which nobody has.
  await settingsPage.addItem('authIpAddressWhitelist', '192.0.2.1');
  await settingsPage.save();
  expect(await readSettings(admin)).toMatchObject({
    authIpAddressCheck: true,
    authIpAddressWhitelist: ['192.0.2.1'],
  });

  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.logIn(user.userName, env.userPassword);
  await expect(loginPage.accessDeniedMessage).toBeVisible();
  await expect(loginPage.loginButton).toBeEnabled();
  await expect(loginPage.userMenu).toBeHidden();

  await exclude(user.id);
  await loginPage.logIn(user.userName, env.userPassword);
  await expect(loginPage.userMenu).toBeVisible();
});
