import type { Locator, Page } from '@playwright/test';

export type ConversionTarget = 'Account' | 'Contact' | 'Opportunity';

/** The form that **Convert** on the page of a lead opens. It starts with nothing selected. */
export class LeadConversionPage {
  readonly convertButton: Locator;
  /** Opens when a record of the conversion might already exist. */
  readonly duplicateWarning: Locator;

  constructor(private readonly page: Page) {
    this.convertButton = page.getByRole('button', { name: 'Convert', exact: true });
    this.duplicateWarning = page.getByRole('dialog').filter({
      hasText: 'The record you are creating might already exist',
    });
  }

  /**
   * Selects a record type to convert to. EspoCRM then shows the fields of that record, which moves
   * everything below them. Its dropdowns only appear once all fields are drawn, so wait for one.
   */
  async select(target: ConversionTarget): Promise<void> {
    await this.checkbox(target).check();
    await this.section(target).locator('.selectize-control').first().waitFor();
  }

  checkbox(target: ConversionTarget): Locator {
    return this.page.getByRole('checkbox', { name: target, exact: true });
  }

  /** Fills in what a conversion to an opportunity needs and the lead does not provide. */
  async fillOpportunity(values: { name: string; amount: string; closeDate: string }): Promise<void> {
    const input = (field: string) => this.section('Opportunity').locator(`input[data-name="${field}"]`);
    await input('name').fill(values.name);
    // EspoCRM drops an amount or a date entered with `fill()`.
    await input('amount').pressSequentially(values.amount);
    await input('closeDate').pressSequentially(values.closeDate);
    // Leave the field, because its open calendar covers the Convert button.
    await input('closeDate').press('Tab');
  }

  /** The fields of one record. Several records have fields with the same name. */
  private section(target: ConversionTarget): Locator {
    return this.page.locator(`.edit-container-${target.toLowerCase()}`);
  }
}
