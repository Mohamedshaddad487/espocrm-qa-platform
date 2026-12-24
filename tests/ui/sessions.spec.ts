import type { TestUser } from '../../src/builders';
import { env } from '../../src/env';
import { expect, test as base } from '../../src/fixtures';
import { LeadPage } from '../../src/pages/lead-page';
import { ListPage } from '../../src/pages/list-page';
import { LoginPage } from '../../src/pages/login-page';
import { UserPage } from '../../src/pages/user-page';
import { salespersonRole } from '../../src/roles';

// These tests end sessions, so they use only new Users.
const test = base.extend<{ salesperson: TestUser }>({
  /** A new User with the role Salesperson and no team. */
  salesperson: async ({ createRole, createUser }, use) => {
    const role = await createRole(salespersonRole);
    await use(await createUser({ rolesIds: [role.id] }));
  },
});

test('AUTH-06.3: logging out returns to the login page and ends that session only', async ({
  browser,
  pageAs,
  createUser,
}) => {
  const user = await createUser();
  const first = await pageAs(user);
  const second = await pageAs(user);
  // With the saved state, a browser could go on with the session if only the page had forgotten it.
  const savedStates = [await first.context().storageState(), await second.context().storageState()];

  await new LoginPage(first).logOut();
  await expect(new LoginPage(first).loginButton).toBeVisible();
  await first.reload();
  await expect(new LoginPage(first).loginButton).toBeVisible();
  await second.reload();
  await expect(new LoginPage(second).userMenu).toBeVisible();

  const [firstLoggedIn, secondLoggedIn] = await Promise.all(
    savedStates.map(async (storageState) => {
      const page = await (await browser.newContext({ storageState })).newPage();
      const loginPage = new LoginPage(page);
      await loginPage.goto();
      await expect(loginPage.loginButton.or(loginPage.userMenu)).toBeVisible();
      const loggedIn = await loginPage.userMenu.isVisible();
      await page.context().close();
      return loggedIn;
    }),
  );
  expect({ firstLoggedIn, secondLoggedIn }).toEqual({ firstLoggedIn: false, secondLoggedIn: true });
});

test('AUTH-09.1: after the login, the page opens that was requested before', async ({
  page,
  salesperson,
  createRecord,
}) => {
  const lead = await createRecord('Lead', { assignedUserId: salesperson.id });
  const loginPage = new LoginPage(page);
  const leadPage = new LeadPage(page);

  await leadPage.goto(lead.id);
  await expect(loginPage.loginButton).toBeVisible();
  await expect(leadPage.field('name')).toBeHidden();
  // A failed login in between does not lose the address.
  await loginPage.logIn(salesperson.userName, 'wrong-password');
  await expect(loginPage.wrongCredentialsMessage).toBeVisible();

  await loginPage.logIn(salesperson.userName, env.userPassword);
  await expect(leadPage.field('name')).toHaveText(lead.name);
  await expect(page).toHaveURL(new RegExp(`#Lead/view/${lead.id}$`));
});

test('AUTH-10.1: the next action after the session has ended leads to the login page', async ({
  admin,
  pageAs,
  salesperson,
  createRecord,
}) => {
  const lead = await createRecord('Lead', { assignedUserId: salesperson.id });
  const page = await pageAs(salesperson);
  const loginPage = new LoginPage(page);
  const leadList = new ListPage(page, 'Lead');
  const contactList = new ListPage(page, 'Contact');
  await leadList.goto();
  await expect(leadList.listedNames.filter({ hasText: lead.name })).toBeVisible();

  await expect(await admin.post(`User/${salesperson.id}/revokeAllAuthenticationTokens`)).toHaveStatus(200);
  // Only the part after "#" changes, so this is an action in the open page and not a new load.
  await contactList.goto();
  await expect(loginPage.loginButton).toBeVisible();
  await expect(loginPage.userMenu).toBeHidden();

  await loginPage.logIn(salesperson.userName, env.userPassword);
  await expect(loginPage.userMenu).toBeVisible();
  await expect(page).toHaveURL(/#Contact$/);
});

test('AUTH-10.2: entered data stays on the page when the session has ended', async ({
  admin,
  pageAs,
  salesperson,
  createRecord,
}) => {
  const lead = await createRecord('Lead', { assignedUserId: salesperson.id });
  const page = await pageAs(salesperson);
  const leadPage = new LeadPage(page);
  await leadPage.goto(lead.id);
  await leadPage.editButton.click();
  await leadPage.fillForm({ title: 'Not saved yet' });

  await expect(await admin.post(`User/${salesperson.id}/revokeAllAuthenticationTokens`)).toHaveStatus(200);
  await leadPage.saveButton.click();
  await expect(new LoginPage(page).loggedOutMessage).toBeVisible();
  await expect(leadPage.field('title').locator('input')).toHaveValue('Not saved yet');
  const saved = await admin.get(`Lead/${lead.id}`);
  await expect(saved).toHaveStatus(200);
  expect(await saved.json()).toMatchObject({ title: null });
});

test('AUTH-11.4: the administrator ends every session of a User in the UI', async ({ page, pageAs, createUser }) => {
  const user = await createUser();
  const other = await createUser();
  const sessions = [await pageAs(user), await pageAs(user)];
  const otherSession = await pageAs(other);

  const adminLogin = new LoginPage(page);
  await adminLogin.goto();
  await adminLogin.logIn(env.adminUserName, env.adminPassword);
  await expect(adminLogin.userMenu).toBeVisible();
  const userPage = new UserPage(page);
  await userPage.goto(user.id);
  await userPage.endAllSessions();

  for (const session of sessions) {
    await session.reload();
    await expect(new LoginPage(session).loginButton).toBeVisible();
  }
  await otherSession.reload();
  await expect(new LoginPage(otherSession).userMenu).toBeVisible();
});
