import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { LoginPage } from '../../src/pages/login-page';

// No saved session here: these tests are about logging in.
test.describe('P1: log in through the UI', { tag: '@smoke' }, () => {
  test('P1: a valid password lets the User in', async ({ page, shared }) => {
    const { name, userName } = shared.users.salespersonA;
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.logIn(userName, env.userPassword);

    await loginPage.userMenu.click();
    // Only in the menu: the home page also shows the name once the User has created records.
    await expect(loginPage.openedUserMenu.getByRole('link', { name })).toBeVisible();
    await expect(loginPage.loginButton).toBeHidden();
  });

  test('P1: a wrong password is refused with an error', async ({ page, shared }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.logIn(shared.users.salespersonA.userName, 'wrong-password');

    await expect(loginPage.wrongCredentialsMessage).toBeVisible();
    await expect(loginPage.loginButton).toBeVisible();
    await expect(loginPage.userMenu).toBeHidden();
  });
});

test.describe('AUTH-04: login form validation', () => {
  for (const { title, entered } of [
    { title: 'an empty user name', entered: '' },
    { title: 'a user name of spaces only', entered: '   ' },
  ]) {
    test(`AUTH-04.1: ${title} is refused with a message`, async ({ page, createUser }) => {
      const user = await createUser();
      const loginPage = new LoginPage(page);
      const loginRequests: string[] = [];
      page.on('request', (request) => {
        if (request.url().endsWith('/App/user')) loginRequests.push(request.url());
      });
      await loginPage.goto();
      await loginPage.logIn(entered, env.userPassword);
      await expect(loginPage.userNameRequiredMessage).toBeVisible();
      await expect(loginPage.loginButton).toBeEnabled();
      await expect(loginPage.userMenu).toBeHidden();
      expect(loginRequests).toEqual([]);

      // The same form works once the user name is there.
      await loginPage.logIn(user.userName, env.userPassword);
      await expect(loginPage.userMenu).toBeVisible();
      expect(loginRequests).not.toEqual([]);
    });
  }

  test('AUTH-04.4: the form accepts the user name in another letter case', async ({ page, createUser }) => {
    const user = await createUser();
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.logIn(user.userName.toUpperCase(), env.userPassword);

    await loginPage.userMenu.click();
    await expect(loginPage.openedUserMenu.getByRole('link', { name: user.name })).toBeVisible();
  });
});

test('AUTH-05.3: the form refuses an unknown and an inactive User with the same message', async ({
  page,
  admin,
  createUser,
}) => {
  const user = await createUser();
  const loginPage = new LoginPage(page);
  const setActive = async (isActive: boolean) =>
    expect(await admin.put(`User/${user.id}`, { data: { isActive } })).toHaveStatus(200);

  await setActive(false);
  for (const userName of [`unknown.${user.userName}`, user.userName]) {
    // A new page each time, so that an old message cannot be taken for a new one.
    await page.goto('about:blank');
    await loginPage.goto();
    await loginPage.logIn(userName, env.userPassword);
    await expect(loginPage.wrongCredentialsMessage).toBeVisible();
    await expect(loginPage.loginButton).toBeEnabled();
    await expect(loginPage.userMenu).toBeHidden();
  }

  await setActive(true);
  await loginPage.logIn(user.userName, env.userPassword);
  await expect(loginPage.userMenu).toBeVisible();
});
