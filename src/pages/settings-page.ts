import type { Locator, Page } from '@playwright/test';

/** A page of the administration that changes system-wide settings. Use it only in `tests/settings`. */
export class SettingsPage {
  /** `section` is the end of its address: `settings` or `authentication`. */
  constructor(
    private readonly page: Page,
    private readonly section: string,
  ) {}

  async goto(): Promise<void> {
    await this.page.goto(`/#Admin/${this.section}`);
  }

  checkbox(name: string): Locator {
    return this.field(name).getByRole('checkbox');
  }

  /** Adds an item to a list in which the administrator can type any text. */
  async addItem(name: string, item: string): Promise<void> {
    const input = this.field(name).getByPlaceholder('Type & press enter');
    await input.fill(item);
    await input.press('Enter');
    await this.field(name).locator('.list-group-item').filter({ hasText: item }).waitFor();
  }

  /** Returns when EspoCRM has saved the settings. */
  async save(): Promise<void> {
    await this.page.getByRole('button', { name: 'Save', exact: true }).click();
    await this.page.getByText('Saved', { exact: true }).waitFor();
  }

  private field(name: string): Locator {
    return this.page.locator(`.field[data-name="${name}"]`);
  }
}
