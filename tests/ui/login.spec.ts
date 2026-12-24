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
