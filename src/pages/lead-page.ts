import type { Locator, Page } from '@playwright/test';
import { chooseOption } from './dropdown';
import { RecordPage } from './record-page';

/** The fields of the lead form that tests fill in. Choices are given by their label. */
export type LeadFormField =
  | 'firstName'
  | 'lastName'
  | 'accountName'
  | 'emailAddress'
  | 'phoneNumber'
  | 'title'
  | 'website'
  | 'addressStreet'
  | 'addressCity'
  | 'addressState'
  | 'addressPostalCode'
  | 'addressCountry'
  | 'source'
  | 'opportunityAmount'
  | 'industry'
  | 'description';

/**
 * The lead list, the lead form and the page of a saved lead.
 *
 * The menus hold only what the User may do. An item of a closed menu counts as hidden, so before
 * checking that one is missing, open the menu and check that it shows another item.
 */
export class LeadPage extends RecordPage {
  readonly createButton: Locator;
  /** On the page of a saved lead. It opens the form in `LeadConversionPage`. */
  readonly convertButton: Locator;
  /** Next to the name in the form. EspoCRM hides it again after a few seconds. */
  readonly nameRequiredMessage: Locator;
  /** The buttons at the top of the page of a saved lead, with the "..." menu. */
  readonly recordActions: Locator;
  /** The names of all leads that the list shows. */
  readonly listedNames: Locator;
  /** The **Actions** menu of the list, for the selected leads. */
  readonly bulkActions: Locator;

  constructor(page: Page) {
    super(page, 'Lead');
    this.createButton = page.getByRole('link', { name: 'Create Lead' });
    this.convertButton = page.getByRole('button', { name: 'Convert', exact: true });
    this.nameRequiredMessage = page.getByText('Name is required', { exact: true });
    this.recordActions = page.locator('.record-buttons');
    this.listedNames = page.locator('tr[data-id] td[data-name="name"]');
    this.bulkActions = page.locator('.list-buttons-container .actions');
  }

  async gotoList(): Promise<void> {
    await this.page.goto('/#Lead');
  }

  /**
   * Narrows the list to leads whose name starts with the text. The list must show a lead before.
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

  async openRecordActions(): Promise<void> {
    await this.recordActions.locator('.dropdown-toggle').click();
  }

  /** The menu at the end of a row in the list. */
  rowActions(id: string): Locator {
    return this.page.locator(`tr[data-id="${id}"] .list-row-buttons`);
  }

  async openRowActions(id: string): Promise<void> {
    await this.rowActions(id).locator('.dropdown-toggle').click();
  }

  /** Selects one lead in the list and opens the **Actions** menu. */
  async openBulkActions(id: string): Promise<void> {
    await this.page.locator(`tr[data-id="${id}"] input.record-checkbox`).check();
    await this.bulkActions.locator('.actions-button').click();
  }

  async fillForm(values: Partial<Record<LeadFormField, string>>): Promise<void> {
    for (const [field, value] of Object.entries(values)) await this.enter(field as LeadFormField, value);
  }

  private async enter(field: LeadFormField, value: string): Promise<void> {
    switch (field) {
      case 'source':
      case 'industry':
        await chooseOption(this.field(field), value);
        break;
      case 'opportunityAmount':
        // EspoCRM drops an amount entered with `fill()`.
        await this.field(field).locator('input').pressSequentially(value);
        break;
      case 'emailAddress':
        await this.field(field).locator('input.email-address').fill(value);
        break;
      case 'phoneNumber':
        await this.field(field).locator('input.phone-number').fill(value);
        break;
      default:
        await this.page.locator(`input[data-name="${field}"], textarea[data-name="${field}"]`).fill(value);
    }
  }
}
