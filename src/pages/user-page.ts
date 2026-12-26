import type { Locator, Page } from '@playwright/test';
import { RecordPage } from './record-page';

interface PasswordChange {
  current: string;
  password: string;
  /** The new password again. The same as `password` by default. */
  confirmation?: string;
}

/** The page of a User, as the administrator or the User sees it. */
export class UserPage extends RecordPage<never> {
  /** The dialog in which a User changes their own password. */
  readonly passwordDialog: Locator;
  readonly passwordChangedMessage: Locator;

  constructor(private readonly userPage: Page) {
    super(userPage, 'User', {});
    this.passwordDialog = userPage.locator('.modal-dialog').filter({ hasText: 'Current Password' });
    this.passwordChangedMessage = userPage.getByText('Password has been changed', { exact: true });
  }

  /** An item of the "..." menu, which counts as hidden while the menu is closed. */
  menuItem(name: string): Locator {
    return this.recordActions.getByText(name, { exact: true });
  }

  /** Ends every session of this User in the **Security** dialog, and returns when EspoCRM has done it. */
  async endAllSessions(): Promise<void> {
    await this.recordActions.getByRole('button', { name: 'Security', exact: true }).click();
    await this.userPage.getByRole('button', { name: 'Revoke all authentication tokens' }).click();
    await this.confirm('Yes');
  }

  /** Opens the dialog, on the page of the User who is logged in. */
  async openPasswordDialog(): Promise<void> {
    await this.chooseAction('Change Password');
    await this.passwordDialog.waitFor();
  }

  /** Fills in the open dialog and selects **Change**. */
  async changePassword({ current, password, confirmation = password }: PasswordChange): Promise<void> {
    const input = (field: string) => this.passwordDialog.locator(`.field[data-name="${field}"] input`);
    await input('currentPassword').fill(current);
    await input('password').fill(password);
    await input('passwordConfirm').fill(confirmation);
    await this.passwordDialog.getByRole('button', { name: 'Change', exact: true }).click();
  }

  /** As the administrator: sends this User a link to set a password, and returns when EspoCRM has done it. */
  async sendPasswordLink(): Promise<void> {
    await this.chooseAction('Send Password Change Link');
    await this.confirm('Send');
  }

  /** As the administrator: sends this User a new password, and returns when EspoCRM has done it. */
  async generatePassword(): Promise<void> {
    await this.chooseAction('Generate New Password');
    await this.confirm('Yes');
  }

  /** As the administrator: returns the address on which they can log in as this User. */
  async loginAsLink(): Promise<string> {
    await this.chooseAction('Log in');
    const address = await this.userPage.getByRole('link', { name: 'Login Link', exact: true }).getAttribute('href');
    if (!address) throw new Error('The login link has no address.');
    return `/${address}`;
  }

  private async chooseAction(name: string): Promise<void> {
    await this.openRecordActions();
    await this.menuItem(name).click();
  }

  private async confirm(button: string): Promise<void> {
    await this.userPage.getByRole('button', { name: button, exact: true }).click();
    await this.userPage.getByText('Done', { exact: true }).waitFor();
  }
}
