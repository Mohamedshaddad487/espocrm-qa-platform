import type { Locator, Page } from '@playwright/test';

export class LoginPage {
  readonly loginButton: Locator;
  readonly wrongCredentialsMessage: Locator;
  /** Next to the empty field. It stays until the User clicks into the form. */
  readonly userNameRequiredMessage: Locator;
  /** Instead of the login page, when the session has ended and the open form has unsaved input. */
  readonly loggedOutMessage: Locator;
  /** Only while recovery is on and EspoCRM can send mail. It opens the `RecoveryDialog`. */
  readonly forgotPasswordLink: Locator;
  /** In the top bar of every page, but only for a logged-in User. */
  readonly userMenu: Locator;
  /** What `userMenu` opens. Closed menus do not match. */
  readonly openedUserMenu: Locator;

  constructor(private readonly page: Page) {
    this.loginButton = page.getByRole('button', { name: 'Log in' });
    this.wrongCredentialsMessage = page.getByText('Wrong username/password');
    this.userNameRequiredMessage = page.getByText('Username can not be empty', { exact: true });
    this.loggedOutMessage = page.getByText('Logged out. The session is inactive.');
    this.forgotPasswordLink = page.getByText('Forgot Password?', { exact: true });
    this.userMenu = page.getByTitle('Menu', { exact: true });
    this.openedUserMenu = page.getByRole('menu');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async logIn(userName: string, password: string): Promise<void> {
    await this.page.getByLabel('Username').fill(userName);
    await this.page.getByLabel('Password', { exact: true }).fill(password);
    await this.loginButton.click();
  }

  /** Returns when EspoCRM has answered: the page shows the login form before the session has ended. */
  async logOut(): Promise<void> {
    await this.userMenu.click();
    const answer = this.page.waitForResponse('**/App/destroyAuthToken');
    await this.openedUserMenu.getByText('Log Out', { exact: true }).click();
    await answer;
  }
}
