import type { Locator, Page } from '@playwright/test';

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

/** The lead list, the lead form and the page of a saved lead. */
export class LeadPage {
  readonly createButton: Locator;
  readonly saveButton: Locator;
  /** Next to the name in the form. EspoCRM hides it again after a few seconds. */
  readonly nameRequiredMessage: Locator;

  constructor(private readonly page: Page) {
    this.createButton = page.getByRole('link', { name: 'Create Lead' });
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.nameRequiredMessage = page.getByText('Name is required', { exact: true });
  }

  async gotoList(): Promise<void> {
    await this.page.goto('/#Lead');
  }

  /** A field by its EspoCRM name: the value on the page of a saved lead, or the inputs in the form. */
  field(name: string): Locator {
    return this.page.locator(`.field[data-name="${name}"]`);
  }

  async fillForm(values: Partial<Record<LeadFormField, string>>): Promise<void> {
    for (const [field, value] of Object.entries(values)) await this.enter(field as LeadFormField, value);
  }

  private async enter(field: LeadFormField, value: string): Promise<void> {
    switch (field) {
      case 'source':
      case 'industry':
        await this.field(field).locator('.selectize-input').click();
        await this.field(field).locator('.option').getByText(value, { exact: true }).click();
        // A moment later the list takes the focus back. Text typed into the next field before that is lost.
        await this.field(field).locator('.selectize-input input:focus').waitFor({ state: 'attached' });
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
