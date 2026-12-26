import type { Locator, Page } from '@playwright/test';

/** The search box in the top bar, with its suggested screens and the panel of its results. */
export class GlobalSearch {
  readonly input: Locator;
  /** The screens suggested while typing. */
  readonly suggestions: Locator;
  readonly panel: Locator;
  /** One per record found. */
  readonly results: Locator;

  constructor(page: Page) {
    this.input = page.locator('input.global-search-input');
    this.suggestions = page.locator('.autocomplete-suggestions:not(.text-search-suggestions) .autocomplete-suggestion');
    this.panel = page.locator('#global-search-panel');
    this.results = this.panel.locator('li[data-id]');
  }

  result(id: string): Locator {
    return this.panel.locator(`li[data-id="${id}"]`);
  }

  async type(text: string): Promise<void> {
    await this.input.clear();
    await this.input.pressSequentially(text);
  }

  async search(text: string): Promise<void> {
    await this.input.fill(text);
    await this.input.press('Enter');
  }
}

/** The search box of a list, with the earlier searches that it suggests. */
export class TextFilter {
  readonly input: Locator;
  readonly suggestions: Locator;

  constructor(private readonly page: Page) {
    this.input = page.locator('input.text-filter');
    this.suggestions = page.locator('.text-search-suggestions .autocomplete-suggestion');
  }

  /** Searches, and returns when EspoCRM has answered. */
  async search(text: string): Promise<void> {
    const answer = this.page.waitForResponse((response) => new URL(response.url()).search.includes('textFilter'));
    await this.input.fill(text);
    await this.input.press('Enter');
    await answer;
  }

  async type(text: string): Promise<void> {
    await this.input.clear();
    await this.input.pressSequentially(text);
  }

  /** The button that takes one suggestion out of the history. */
  removeButton(text: string): Locator {
    return this.suggestions.filter({ hasText: text }).getByTitle('Remove');
  }
}
