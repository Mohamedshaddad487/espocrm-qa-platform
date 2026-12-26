import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { LoginPage } from '../../src/pages/login-page';
import { UserPage } from '../../src/pages/user-page';

test('AUTH-27.1: an administrator logs in as a regular User with the link from the page of the User', async ({
  page,
  pageAs,
  createUser,
  createUserOfType,
}) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  const adminPage = await pageAs(administrator);
  const adminMenu = new LoginPage(adminPage);
  const userPage = new UserPage(adminPage);
  await userPage.goto(user.id);

  // `page` is a second browser session, like the incognito window that EspoCRM recommends.
  await page.goto(await userPage.loginAsLink());
  const loginPage = new LoginPage(page);
  await expect(loginPage.userNameInput).toHaveValue(administrator.userName);
  await expect(page.getByText(user.userName, { exact: true })).toBeVisible();
  await loginPage.logIn(administrator.userName, 'wrong-password');
  await expect(loginPage.wrongCredentialsMessage).toBeVisible();
  await expect(loginPage.userMenu).toBeHidden();
  await loginPage.logIn(administrator.userName, env.userPassword);

  // The menu of the User, who is no administrator, also after loading the page again.
  await expect(loginPage.userMenu).toBeVisible();
  await page.reload();
  await loginPage.userMenu.click();
  await expect(loginPage.openedUserMenu.getByRole('link', { name: user.name })).toBeVisible();
  await expect(loginPage.openedUserMenu.getByText('Administration', { exact: true })).toBeHidden();
  await page.keyboard.press('Escape');

  // The logout ends only this session.
  await loginPage.logOut();
  await page.reload();
  await expect(loginPage.loginButton).toBeVisible();
  await adminPage.reload();
  await adminMenu.userMenu.click();
  await expect(adminMenu.openedUserMenu.getByRole('link', { name: administrator.name })).toBeVisible();
  await expect(adminMenu.openedUserMenu.getByText('Administration', { exact: true })).toBeVisible();
});

test('AUTH-27.6: the page of a regular User offers the login to an administrator and not to a Sales Manager', async ({
  pageAs,
  createUser,
  createUserOfType,
  shared,
}) => {
  const adminPage = new UserPage(await pageAs(await createUserOfType('admin')));
  const openMenu = async (userPage: UserPage, user: { id: string; name: string }) => {
    await userPage.goto(user.id);
    await expect(userPage.field('name')).toHaveText(user.name);
    await userPage.openRecordActions();
  };

  for (const type of ['admin', 'portal'] as const) {
    await openMenu(adminPage, await createUserOfType(type));
    await expect(adminPage.menuItem('Remove'), type).toBeVisible();
    await expect(adminPage.menuItem('Log in'), type).toBeHidden();
  }
  await openMenu(adminPage, await createUser());
  await expect(adminPage.menuItem('Log in')).toBeVisible();

  // The Sales Manager can read the Users of the team. Only their own page has a menu.
  const managerPage = new UserPage(await pageAs('salesManagerA'));
  await openMenu(managerPage, shared.users.salesManagerA);
  await expect(managerPage.menuItem('Change Password')).toBeVisible();
  await expect(managerPage.menuItem('Log in')).toBeHidden();
  await managerPage.goto(shared.users.salespersonA.id);
  await expect(managerPage.field('name')).toHaveText(shared.users.salespersonA.name);
  await expect(managerPage.menuItem('Change Password')).not.toBeAttached();
  await expect(managerPage.menuItem('Log in')).not.toBeAttached();
});
