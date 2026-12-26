import type { Locator, Page } from '@playwright/test';
import { RecordPage, type FieldKind } from './record-page';

const formFields = {
  status: 'choice',
  firstName: 'text',
  lastName: 'text',
  accountName: 'text',
  emailAddress: 'email',
  phoneNumber: 'phone',
  title: 'text',
  website: 'text',
  addressStreet: 'text',
  addressCity: 'text',
  addressState: 'text',
  addressPostalCode: 'text',
  addressCountry: 'text',
  source: 'choice',
  opportunityAmount: 'amount',
  industry: 'choice',
  description: 'text',
} as const satisfies Record<string, FieldKind>;

/** The lead form and the page of a saved lead. The list is a `ListPage`. */
export class LeadPage extends RecordPage<keyof typeof formFields> {
  /** Above the lead list. It opens the empty form. */
  readonly createButton: Locator;
  /** On the page of a saved lead. It opens the form in `LeadConversionPage`. */
  readonly convertButton: Locator;
  /** On the page of a converted lead: links to the records of the conversion. */
  readonly convertedTo: Locator;
  /** Next to the name in the form. EspoCRM hides it again after a few seconds. */
  readonly nameRequiredMessage: Locator;

  constructor(page: Page) {
    super(page, 'Lead', formFields);
    this.createButton = page.getByRole('link', { name: 'Create Lead' });
    this.convertButton = page.getByRole('button', { name: 'Convert', exact: true });
    this.convertedTo = page.locator('.panel[data-name="convertedTo"]');
    this.nameRequiredMessage = page.getByText('Name is required', { exact: true });
  }
}
