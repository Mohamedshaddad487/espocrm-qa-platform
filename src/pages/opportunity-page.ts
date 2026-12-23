import type { Locator, Page } from '@playwright/test';
import { chooseOption } from './dropdown';

/** The page of a saved opportunity and its form, which **Edit** opens in the same place. */
export class OpportunityPage {
  readonly editButton: Locator;
  readonly saveButton: Locator;
  /**
   * Shown for a short time once EspoCRM has saved the record. Wait for it after a change: the page
   * leaves the form and shows the new values before EspoCRM has answered. The next save replaces
   * the message at once, so an old one cannot be taken for a new one.
   */
  readonly savedMessage: Locator;

  constructor(private readonly page: Page) {
    this.editButton = page.getByRole('button', { name: 'Edit', exact: true });
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.savedMessage = page.getByText('Saved', { exact: true });
  }

  async goto(id: string): Promise<void> {
    await this.page.goto(`/#Opportunity/view/${id}`);
  }

  /** A field by its EspoCRM name: the value on the page, or the input in the form. */
  field(name: string): Locator {
    return this.page.locator(`.field[data-name="${name}"]`);
  }

  /** Opens the form, chooses the stage and saves. The probability is left to EspoCRM. */
  async changeStage(stage: string): Promise<void> {
    await this.editButton.click();
    await chooseOption(this.field('stage'), stage);
    await this.saveButton.click();
  }
}
