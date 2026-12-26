import { mergeTests, type APIRequestContext } from '@playwright/test';
import { apiKeyAuth, logInStatus, openApi } from '../../src/api';
import { env } from '../../src/env';
import { extraRoleId } from '../../src/extra-roles';
import { expect } from '../../src/fixtures';
import { messageText, readMessages, setUpSystemMail, uniqueAddress, waitForMessage } from '../../src/mail';
import { newPassword, randomSuffix } from '../../src/names';
import { LoginPage } from '../../src/pages/login-page';
import { NewPasswordPage } from '../../src/pages/password-recovery';
import { UserPage } from '../../src/pages/user-page';
import { hoursUntilRemoval, receivedLink, requestId } from '../../src/password-links';
import { test as adminTest } from '../../src/temporary-admins';
import { idsStarting, ok, read, test as restTest } from '../api/rest-support';
import { createPortal, createTeams, expectOnlyOwnFieldsSaved, newValues, type Teams } from '../api/user-support';

interface ApiClient {
  id: string;
  userName: string;
  api: APIRequestContext;
}

const test = mergeTests(restTest, adminTest).extend<{
  /** A new API User and a client that uses its key. EspoCRM writes its configuration, so these tests are here. */
  createApiClient: (data: Record<string, unknown> & { userName?: string }) => Promise<ApiClient>;
}>({
  createApiClient: async ({ createApiUser }, use) => {
    const opened: APIRequestContext[] = [];
    await use(async (data) => {
      const userName = data.userName ?? `api.${randomSuffix()}`;
      const { id, apiKey } = await createApiUser('ApiKey', { ...data, userName });
      const api = await openApi(apiKeyAuth(apiKey));
      opened.push(api);
      return { id, userName, api };
    });
    await Promise.all(opened.map((api) => api.dispose()));
  },
});

test('ADM-02.6: an API User gets in with the key and has no password', async ({ admin, createApiClient }) => {
  const userName = `api.${randomSuffix()}`;
  const { id, api } = await createApiClient({ userName, password: env.userPassword, rolesIds: [extraRoleId('ownUser')] });
  // EspoCRM uses the user name as the last name.
  expect(await read(admin, `User/${id}`)).toMatchObject({ type: 'api', name: userName });
  await expect(await api.get('App/user')).toHaveStatus(200);
  await expect(await api.get('Role?maxSize=1')).toHaveStatus(403);
  expect(await logInStatus(userName, env.userPassword)).toBe(401);
});

test('ADM-02.7: the administrator creates an API User in the UI', async ({ page, admin }) => {
  const userName = `api.${randomSuffix()}`;
  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.logIn(env.adminUserName, env.adminPassword);
  await expect(loginPage.userMenu).toBeVisible();
  const userPage = new UserPage(page);

  await page.goto('/#ApiUser');
  await page.getByRole('link', { name: 'Create API User' }).click();
  await userPage.fillForm({ userName });
  await expect(userPage.field('type')).toHaveText('API');
  await userPage.saveButton.click();
  await expect(page).toHaveURL(/#ApiUser\/view\/\w+$/);
  const [id] = await idsStarting(admin, 'User', 'userName', userName);
  const user = await read(admin, `User/${id}`);
  expect(user).toMatchObject({ type: 'api', authMethod: 'ApiKey' });
  const api = await openApi(apiKeyAuth(String(user.apiKey)));
  await expect(await api.get('App/user')).toHaveStatus(200);
  await api.dispose();
});

test('ADM-04.9: an API User with the right changes only their profile, not their rights', async ({
  admin,
  createApiClient,
  createUser,
  removeAfterTest,
}) => {
  const teams: Teams = await createTeams(admin);
  const { id, userName, api } = await createApiClient({
    rolesIds: [extraRoleId('userAndTeamReader')],
    password: env.userPassword,
    ...teams,
  });
  removeAfterTest(id);
  const values = await newValues(admin, teams);
  // The User already has the method `ApiKey`.
  await expectOnlyOwnFieldsSaved(api, admin, id, { ...values, authMethod: 'Hmac' });
  await expect(await api.get('App/user')).toHaveStatus(200);

  // Another User is out of reach.
  const other = await createUser();
  await ok(await api.get(`User/${other.id}`));
  const before = await read(admin, `User/${other.id}`);
  await expect(await api.put(`User/${other.id}`, { data: { title: 'Changed' } })).toHaveStatus(403);
  expect(await read(admin, `User/${other.id}`)).toEqual(before);

  // An API User cannot log in with a password. As a regular User, they still have the old one.
  await ok(await admin.put(`User/${id}`, { data: { type: 'regular' } }));
  expect(await logInStatus(userName, String(values.password))).toBe(401);
  expect(await logInStatus(userName, env.userPassword)).toBe(200);
});

test('ADM-05.4: an API User cannot create or delete Users, nor delete themselves', async ({
  admin,
  createApiClient,
  createUser,
  removeIfCreated,
}) => {
  const { id, api } = await createApiClient({ rolesIds: [extraRoleId('userAndTeamReader')] });
  const other = await createUser();
  const suffix = randomSuffix();
  const data = { userName: `adm.${suffix}`, lastName: suffix };
  await ok(await api.get(`User/${other.id}`));

  await expect(await removeIfCreated(await api.post('User', { data }))).toHaveStatus(403);
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([]);
  for (const target of [other.id, id]) {
    await expect(await api.delete(`User/${target}`)).toHaveStatus(403);
    expect((await read(admin, `User/${target}`)).deleted).toBe(false);
  }

  const created = await ok(await admin.post('User', { data }));
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([created.id]);
  await ok(await admin.delete(`User/${other.id}`));
});

test.describe('ADM-03: access info email', { tag: '@mail' }, () => {
  const subjectFor = (type: string) => (type === 'portal' ? 'EspoCRM Portal Access Info' : 'EspoCRM User Access Info');

  const newUser = () => {
    const suffix = randomSuffix();
    return { userName: `adm.${suffix}`, lastName: `User ${suffix}`, emailAddress: uniqueAddress() };
  };

  /** The path of the page where a User logs in. */
  const startPath = (portalId?: string) => (portalId ? `/portal/${portalId}/` : '/');

  const mailCount = async (address: string) => (await readMessages(address)).length;

  /** Sets a password with the link of a mail, as the page behind the link does. */
  async function useLink(link: string, password: string): Promise<number> {
    const api = await openApi();
    try {
      const data = { requestId: requestId(link), password };
      return (await api.post('User/changePasswordByRequest', { data })).status();
    } finally {
      await api.dispose();
    }
  }

  test.beforeEach(({ admin }) => setUpSystemMail(admin));

  const noPortals = () => Promise.resolve([]);
  for (const [type, createPortals] of [
    ['regular', noPortals],
    ['admin', noPortals],
    ['portal', async (admin: APIRequestContext) => [await createPortal(admin)]],
  ] as const) {
    test(`ADM-03.1: a new User of type ${type} gets a link, sets a password with it once and logs in`, async ({
      admin,
      removeIfCreated,
    }) => {
      const portalsIds: string[] = await createPortals(admin);
      const [portalId] = portalsIds;
      const user = newUser();
      const data = { ...user, type, portalsIds, sendAccessInfo: true };
      await ok(await removeIfCreated(await admin.post('User', { data })));
      expect(await hoursUntilRemoval(admin)).toBeCloseTo(48, 2);

      const link = await receivedLink(user.emailAddress, subjectFor(type));
      expect(await mailCount(user.emailAddress)).toBe(1);
      const text = messageText(await waitForMessage(user.emailAddress, subjectFor(type)));
      expect(text.includes(`Username: ${user.userName}`), 'the mail has the user name').toBe(true);
      expect(text.includes('Password:'), 'the mail has a password').toBe(false);
      const { origin, pathname } = new URL(link);
      expect({ origin, pathname }).toEqual({ origin: env.baseURL, pathname: startPath(portalId) });

      const password = newPassword();
      expect(await useLink(link, password)).toBe(200);
      expect(await logInStatus(user.userName, password, portalId)).toBe(200);
      const second = newPassword();
      expect(await useLink(link, second)).toBe(404);
      expect(await logInStatus(user.userName, second, portalId)).toBe(401);
    });
  }

  test('ADM-03.2: no mail is sent without the choice, without an address or to an inactive User', async ({ admin }) => {
    const users = [newUser(), newUser(), newUser(), newUser()] as const;
    const [notChosen, unset, inactive, chosen] = users;
    await ok(await admin.post('User', { data: { ...notChosen, sendAccessInfo: false } }));
    await ok(await admin.post('User', { data: unset }));
    await ok(await admin.post('User', { data: { ...inactive, isActive: false, sendAccessInfo: true } }));
    // The User is created although the mail cannot be sent.
    const noAddress = await ok(await admin.post('User', { data: { ...newUser(), emailAddress: null, sendAccessInfo: true } }));
    expect(await read(admin, `User/${noAddress.id}`)).toMatchObject({ emailAddress: null, isActive: true });

    // The control. EspoCRM sends a mail before it answers, so the others would have theirs by now.
    await ok(await admin.post('User', { data: { ...chosen, sendAccessInfo: true } }));
    const counts = await Promise.all(users.map(({ emailAddress }) => mailCount(emailAddress)));
    expect(counts).toEqual([0, 0, 0, 1]);
  });

  test('ADM-03.3: a password from the administrator is in the mail, instead of a link', async ({ admin }) => {
    const user = newUser();
    const password = newPassword();
    await ok(await admin.post('User', { data: { ...user, password, sendAccessInfo: true } }));

    const text = messageText(await waitForMessage(user.emailAddress, subjectFor('regular')));
    expect(text.includes(`Password: ${password}`), 'the mail has the password').toBe(true);
    expect(text.includes('changePassword'), 'the mail has a link to set a password').toBe(false);
    expect(await logInStatus(user.userName, password)).toBe(200);
  });

  test('ADM-03.4: without outgoing mail, the User is created and nothing is sent', async ({ admin }) => {
    await ok(await admin.put('Settings', { data: { outboundEmailFromAddress: null } }));
    const user = newUser();
    const { id } = await ok(await admin.post('User', { data: { ...user, sendAccessInfo: true } }));
    expect(await read(admin, `User/${id}`)).toMatchObject(user);

    await setUpSystemMail(admin);
    const control = newUser();
    await ok(await admin.post('User', { data: { ...control, sendAccessInfo: true } }));
    expect(await mailCount(control.emailAddress)).toBe(1);
    expect(await mailCount(user.emailAddress)).toBe(0);
  });

  test('ADM-03.5: the form offers the mail, and the new User sets a password on the page behind the link', async ({
    page,
    browser,
  }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.logIn(env.adminUserName, env.adminPassword);
    await expect(loginPage.userMenu).toBeVisible();
    const userPage = new UserPage(page);

    const createInForm = async (sendAccessInfo: boolean) => {
      const { userName, lastName, emailAddress } = newUser();
      await userPage.gotoCreate();
      await userPage.fillForm({ userName, lastName });
      await expect(userPage.sendAccessInfo).toBeHidden();
      await userPage.fillForm({ emailAddress });
      // Leave the field: only then does the form know the address.
      await userPage.field('title').click();
      // Ticked from the start.
      await expect(userPage.sendAccessInfo).toBeChecked();
      await userPage.sendAccessInfo.setChecked(sendAccessInfo);
      await userPage.saveButton.click();
      await expect(page).toHaveURL(/#User\/view\/\w+$/);
      return { userName, emailAddress };
    };
    const without = await createInForm(false);
    const user = await createInForm(true);
    const link = await receivedLink(user.emailAddress, subjectFor('regular'));
    expect(await mailCount(without.emailAddress)).toBe(0);

    const context = await browser.newContext();
    const userTab = await context.newPage();
    const passwordPage = new NewPasswordPage(userTab);
    const password = newPassword();
    await passwordPage.open(link);
    // The page draws its form again after the first password, which drops a confirmation entered at once.
    await passwordPage.setPassword(password, `${password}x`);
    await expect(userTab.getByText('Password not confirmed properly')).toBeVisible();
    await passwordPage.setPassword(password);
    await expect(passwordPage.changedMessage).toBeVisible();
    await passwordPage.loginLink.click();
    const userLogin = new LoginPage(userTab);
    await userLogin.logIn(user.userName, password);
    await expect(userLogin.userMenu).toBeVisible();
    await context.close();
  });
});
