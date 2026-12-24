import { logInStatus } from '../../src/api';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { newPassword } from '../../src/names';
import { LoginPage } from '../../src/pages/login-page';
import { UserPage } from '../../src/pages/user-page';

test('AUTH-12.6: a User changes their own password and has to log in again', async ({ pageAs, createUser }) => {
  const user = await createUser();
  const page = await pageAs(user);
  const loginPage = new LoginPage(page);
  const userPage = new UserPage(page);
  const password = newPassword();

  await userPage.goto(user.id);
  await userPage.openPasswordDialog();
  await userPage.changePassword({ current: env.userPassword, password, confirmation: `${password}x` });
  await expect(page.getByText('Password not confirmed properly')).toBeVisible();
  await userPage.changePassword({ current: 'wrong-password', password });
  await expect(page.getByText('Wrong password')).toBeVisible();
  await expect(userPage.passwordDialog).toBeVisible();
  expect(await logInStatus(user.userName, password)).toBe(401);

  await userPage.changePassword({ current: env.userPassword, password });
  await expect(userPage.passwordChangedMessage).toBeVisible();
  await expect(loginPage.loginButton).toBeVisible();
  await loginPage.logIn(user.userName, env.userPassword);
  await expect(loginPage.wrongCredentialsMessage).toBeVisible();
  await loginPage.logIn(user.userName, password);
  await expect(loginPage.userMenu).toBeVisible();
});
