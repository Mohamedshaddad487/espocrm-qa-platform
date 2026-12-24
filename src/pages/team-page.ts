import type { Locator, Page } from '@playwright/test';
import { chooseOption } from './dropdown';
import { RecordPage, type FieldKind } from './record-page';

const formFields = { name: 'text', description: 'text' } as const satisfies Record<string, FieldKind>;

/** The team form and the page of a saved team, with the list of its members. */
export class TeamPage extends RecordPage<keyof typeof formFields> {
  /** Shown when a team that has members is removed. */
  readonly hasUsersMessage: Locator;
  /** The dialog in which the administrator sets the position of a member. */
  readonly positionDialog: Locator;

  constructor(private readonly teamPage: Page) {
    super(teamPage, 'Team', formFields);
    this.hasUsersMessage = teamPage.getByText('Cannot remove the team as it has users.');
    this.positionDialog = teamPage.getByRole('dialog').filter({ hasText: 'Change Position' });
  }

  async gotoCreate(): Promise<void> {
    await this.teamPage.goto('/#Team/create');
  }

  /** Adds a position to the list in the open form. */
  async addPosition(position: string): Promise<void> {
    const input = this.field('positionList').locator('input.main-element');
    await input.fill(position);
    await input.press('Enter');
  }

  /** The row of one member. */
  member(userId: string): Locator {
    return this.teamPage.locator(`.panel[data-name="users"] tr[data-id="${userId}"]`);
  }

  /** Chooses an action in the menu of one member. */
  async chooseMemberAction(userId: string, action: 'Change Position' | 'Unlink'): Promise<void> {
    await this.member(userId).locator('.dropdown-toggle').click();
    await this.member(userId).getByText(action, { exact: true }).click();
  }

  /** Chooses a position in the open dialog and saves it. */
  async setPosition(position: string): Promise<void> {
    await chooseOption(this.positionDialog.locator('.field[data-name="position"]'), position);
    await this.positionDialog.getByRole('button', { name: 'Save' }).click();
  }

  /** Selects **Remove** on the page of the team and confirms it. */
  async remove(): Promise<void> {
    await this.openRecordActions();
    await this.recordActions.getByRole('button', { name: 'Remove' }).click();
    await this.teamPage.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  }
}
