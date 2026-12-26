import type { Locator, Page } from '@playwright/test';

/**
 * The tabs of the top bar and the page for an address that EspoCRM does not open. A tab that the
 * User may not see is not there at all, so before checking that one is missing, check another tab.
 */
export class Navigation {
  /** Instead of the content, for a link that EspoCRM does not handle for this User. */
  readonly notFoundMessage: Locator;

  constructor(private readonly page: Page) {
    this.notFoundMessage = page.getByText("The url you requested can't be handled.", { exact: true });
  }

  /** The tab of a scope, such as `Home` or `Account`. */
  tab(scope: string): Locator {
    return this.page.locator(`.navbar .tabs li[data-name="${scope}"]`);
  }
}
