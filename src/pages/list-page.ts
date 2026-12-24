import type { Locator, Page } from '@playwright/test';

/**
 * The list of the records of one entity type.
 *
 * The menus hold only what the User may do. An item of a closed menu counts as hidden, so before
 * checking that one is missing, open the menu and check that it shows another item.
 */
export class ListPage {
  /** The names of all records that the list shows. */
  readonly listedNames: Locator;
  /** The **Actions** menu, for the selected records. */
  readonly bulkActions: Locator;

  constructor(
    private readonly page: Page,
    private readonly entityType: string,
  ) {
    this.listedNames = page.locator('tr[data-id] td[data-name="name"]');
    this.bulkActions = page.locator('.list-buttons-container .actions');
  }

  async goto(): Promise<void> {
    await this.page.goto(`/#${this.entityType}`);
  }

  /**
   * Narrows the list with the search box. The list must show a record before.
   * EspoCRM keeps the old rows until it has the result, and then replaces all of them. That would
   * close an opened menu and clear a selection, so wait until an old row is gone.
   */
  async search(text: string): Promise<void> {
    const oldRow = await this.page.locator('tr[data-id]').first().getAttribute('data-view-cid');
    const input = this.page.locator('input.text-filter');
    await input.fill(text);
    await input.press('Enter');
    await this.page.locator(`tr[data-view-cid="${oldRow}"]`).waitFor({ state: 'detached' });
  }

  /** The menu at the end of a row. */
  rowActions(id: string): Locator {
    return this.page.locator(`tr[data-id="${id}"] .list-row-buttons`);
  }

  async openRowActions(id: string): Promise<void> {
    await this.rowActions(id).locator('.dropdown-toggle').click();
  }

  /** Selects one record and opens the **Actions** menu. */
  async openBulkActions(id: string): Promise<void> {
    await this.page.locator(`tr[data-id="${id}"] input.record-checkbox`).check();
    await this.bulkActions.locator('.actions-button').click();
  }
}
