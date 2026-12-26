import type { Locator, Page } from '@playwright/test';
import { chooseOption } from './dropdown';

/** The filters above a list: fields, the yes/no filters and the saved filters in the filter menu. */
export class Filters {
  readonly resetButton: Locator;
  /** The button of the filter menu, which shows the name of the chosen filter. */
  readonly menuButton: Locator;
  readonly saveItem: Locator;
  readonly removeItem: Locator;
  /** The dialog that asks for the name of a filter. */
  readonly saveDialog: Locator;

  constructor(private readonly page: Page) {
    this.resetButton = page.locator('.search-row button[data-action="reset"]');
    this.menuButton = page.locator('.search-row button.filters-button');
    this.saveItem = page.locator('.filter-menu a[data-action="savePreset"]');
    this.removeItem = page.locator('.filter-menu a[data-action="removePreset"]');
    this.saveDialog = page.getByRole('dialog').filter({ has: page.locator('input[data-name="name"]') });
  }

  /** The box of one field filter. */
  field(name: string): Locator {
    return this.page.locator(`.advanced-filters .filter[data-name="${name}"]`);
  }

  async add(name: string): Promise<void> {
    await this.page.locator('.search-row button.add-filter-button').click();
    await this.page.locator(`.filter-list a.add-filter[data-name="${name}"]`).click();
  }

  async remove(name: string): Promise<void> {
    await this.field(name).locator('a.remove-filter').click();
  }

  /** Chooses the operator of a field filter by its label. */
  async operator(name: string, label: string): Promise<void> {
    await chooseOption(this.field(name).locator('.selectize-control.search-type'), label);
  }

  async apply(): Promise<void> {
    await this.page.locator('.search-row button[data-action="search"]').click();
  }

  async openMenu(): Promise<void> {
    await this.menuButton.click();
  }

  /** A filter in the menu, by its label. */
  preset(label: string): Locator {
    return this.page.locator('.filter-menu a.preset').filter({ hasText: label });
  }

  yesNo(name: string): Locator {
    return this.page.locator(`.filter-menu input[data-name="${name}"]`);
  }

  async save(name: string): Promise<void> {
    await this.openMenu();
    await this.saveItem.click();
    await this.saveDialog.locator('input[data-name="name"]').fill(name);
    await this.saveDialog.getByRole('button', { name: 'Save', exact: true }).click();
  }
}
