import type { Locator, Page } from '@playwright/test';

export class LoginPage {
  readonly loginButton: Locator;
  readonly wrongCredentialsMessage: Locator;
  /** In the top bar of every page, but only for a logged-in User. */
  readonly userMenu: Locator;
  /** What `userMenu` opens. Closed menus do not match. */
  readonly openedUserMenu: Locator;

  constructor(private readonly page: Page) {
    this.loginButton = page.getByRole('button', { name: 'Log in' });
    this.wrongCredentialsMessage = page.getByText('Wrong username/password');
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
}
