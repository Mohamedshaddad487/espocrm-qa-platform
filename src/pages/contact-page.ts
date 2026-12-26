import type { Locator, Page } from '@playwright/test';
import { RecordPage, type FieldKind } from './record-page';

const formFields = {
  firstName: 'text',
  middleName: 'text',
  lastName: 'text',
  emailAddress: 'email',
  phoneNumber: 'phone',
  addressStreet: 'text',
  addressCity: 'text',
  addressState: 'text',
  addressPostalCode: 'text',
  addressCountry: 'text',
  description: 'text',
} as const satisfies Record<string, FieldKind>;

/** The contact form and the page of a saved contact. The list is a `ListPage`. */
export class ContactPage extends RecordPage<keyof typeof formFields> {
  /** Above the contact list. It opens the empty form. */
  readonly createButton: Locator;
  /** Shown by the form when it is saved without a last name. */
  readonly lastNameRequiredMessage: Locator;

  constructor(page: Page) {
    super(page, 'Contact', formFields);
    this.createButton = page.getByRole('link', { name: 'Create Contact' });
    this.lastNameRequiredMessage = page.getByText('Last Name is required').first();
  }
}
