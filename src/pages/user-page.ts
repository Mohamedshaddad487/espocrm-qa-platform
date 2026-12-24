import type { Page } from '@playwright/test';
import { RecordPage } from './record-page';

/** The page of a User, as the administrator or the User sees it. */
export class UserPage extends RecordPage<never> {
  constructor(private readonly userPage: Page) {
    super(userPage, 'User', {});
  }

  /** Ends every session of this User in the **Security** dialog, and returns when EspoCRM has done it. */
  async endAllSessions(): Promise<void> {
    await this.recordActions.getByRole('button', { name: 'Security', exact: true }).click();
    await this.userPage.getByRole('button', { name: 'Revoke all authentication tokens' }).click();
    await this.userPage.getByRole('button', { name: 'Yes', exact: true }).click();
    await this.userPage.getByText('Done', { exact: true }).waitFor();
  }
}
