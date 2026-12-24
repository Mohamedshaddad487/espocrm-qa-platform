import type { Locator, Page } from '@playwright/test';

export class LoginPage {
  readonly loginButton: Locator;
  readonly userNameInput: Locator;
  readonly wrongCredentialsMessage: Locator;
  /** After a login that is refused for another reason than the login data, such as the IP address. */
  readonly accessDeniedMessage: Locator;
  /** For everyone but administrators, after a login or any other action. */
  readonly maintenanceMessage: Locator;
  /** What an administrator sees after the login while the maintenance mode is on. */
  readonly maintenanceNotice: Locator;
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
    this.userNameInput = page.getByLabel('Username');
    this.wrongCredentialsMessage = page.getByText('Wrong username/password');
    this.accessDeniedMessage = page.getByText('Access denied', { exact: true });
    // Not by its text alone: the notice for administrators starts with the same sentence.
    this.maintenanceMessage = page
      .locator('#notification')
      .filter({ hasText: 'The application currently is in maintenance mode.' });
    this.maintenanceNotice = page.locator('.modal-dialog').filter({ hasText: 'Only admin users have access.' });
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
    await this.userNameInput.fill(userName);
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
