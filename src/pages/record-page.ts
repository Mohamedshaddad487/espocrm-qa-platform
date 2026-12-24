import type { Locator, Page } from '@playwright/test';

/** What the page of a saved record and its form have in common for every entity type. */
export abstract class RecordPage {
  readonly editButton: Locator;
  readonly saveButton: Locator;
  /**
   * Shown for a short time once EspoCRM has saved the record. Wait for it after a change: the page
   * leaves the form and shows the new values before EspoCRM has answered. The next save replaces
   * the message at once, so an old one cannot be taken for a new one.
   */
  readonly savedMessage: Locator;

  constructor(
    protected readonly page: Page,
    private readonly entityType: string,
  ) {
    this.editButton = page.getByRole('button', { name: 'Edit', exact: true });
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.savedMessage = page.getByText('Saved', { exact: true });
  }

  async goto(id: string): Promise<void> {
    await this.page.goto(`/#${this.entityType}/view/${id}`);
  }

  /** A field by its EspoCRM name: the value on the page of a saved record, or the inputs in the form. */
  field(name: string): Locator {
    return this.page.locator(`.field[data-name="${name}"]`);
  }
}
