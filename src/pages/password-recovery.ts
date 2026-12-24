import type { Locator, Page } from '@playwright/test';

/** What **Forgot Password?** opens on the login page. */
export class RecoveryDialog {
  readonly userName: Locator;
  readonly emailAddress: Locator;
  readonly submitButton: Locator;
  /** The same text for a sent link and, with "Prevent email address exposure", for an unknown address. */
  readonly sentMessage: Locator;
  readonly notFoundMessage: Locator;
  /** For a second request while the first link still works. */
  readonly tooSoonMessage: Locator;

  constructor(page: Page) {
    const dialog = page.locator('.modal-dialog').filter({ hasText: 'Password Change Request' });
    this.userName = dialog.locator('input[name="username"]');
    this.emailAddress = dialog.locator('input[name="emailAddress"]');
    this.submitButton = dialog.getByRole('button', { name: 'Submit', exact: true });
    this.sentMessage = dialog.getByText(
      'The unique URL has been sent to the specified email address. Assuming the entered data matched any user account.',
      { exact: true },
    );
    this.notFoundMessage = page.getByText('Username/Email Address not found', { exact: true });
    this.tooSoonMessage = page.getByText('Forbidden, please try later', { exact: true });
  }

  async request(userName: string, emailAddress: string): Promise<void> {
    await this.userName.fill(userName);
    await this.emailAddress.fill(emailAddress);
    await this.submitButton.click();
  }
}

/** The page behind the link in a password mail. */
export class NewPasswordPage {
  readonly submitButton: Locator;
  readonly changedMessage: Locator;
  /** Instead of the form, for a link that was used or has expired. */
  readonly notFoundMessage: Locator;
  /** After the change. It leads to the login page. */
  readonly loginLink: Locator;

  constructor(private readonly page: Page) {
    this.submitButton = page.getByRole('button', { name: 'Submit', exact: true });
    this.changedMessage = page.getByText('Password has been changed.', { exact: true });
    this.notFoundMessage = page.getByText('The password change request is not found.');
    this.loginLink = page.getByRole('link', { name: 'Login', exact: true });
  }

  /**
   * Opens the link as a person does, with a click in the mail. The address is a secret and `page.goto`
   * would write it into the report, which is public.
   */
  async open(link: string): Promise<void> {
    await this.page.setContent(`<a href="${link}">Link in the mail</a>`);
    await this.page.getByRole('link', { name: 'Link in the mail' }).click();
  }

  async setPassword(password: string, confirmation = password): Promise<void> {
    await this.page.locator('.field[data-name="password"] input').fill(password);
    await this.page.locator('.field[data-name="passwordConfirm"] input').fill(confirmation);
    await this.submitButton.click();
  }
}
