import type { Locator, Page } from '@playwright/test';
import { chooseOption } from './dropdown';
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

/** The properties of one email address or phone number in the form, as the titles of its buttons. */
export type EntryProperty = 'Primary' | 'Opted Out' | 'Invalid' | 'Remove';

/** The contact form and the page of a saved contact. The list is a `ListPage`. */
export class ContactPage extends RecordPage<keyof typeof formFields> {
  /** Above the contact list. It opens the empty form. */
  readonly createButton: Locator;
  /** Shown by the form when it is saved without a last name. */
  readonly lastNameRequiredMessage: Locator;
  /** One row for each email address in the form. */
  readonly emailRows: Locator;
  /** One row for each phone number in the form. */
  readonly phoneRows: Locator;

  constructor(private readonly contactPage: Page) {
    super(contactPage, 'Contact', formFields);
    this.createButton = contactPage.getByRole('link', { name: 'Create Contact' });
    this.lastNameRequiredMessage = contactPage.getByText('Last Name is required').first();
    this.emailRows = contactPage.locator('.email-address-block');
    this.phoneRows = contactPage.locator('.phone-number-block');
  }

  async gotoCreate(): Promise<void> {
    await this.contactPage.goto('/#Contact/create');
  }

  /** An input of the name or of the address, in the open form. */
  input(name: keyof typeof formFields): Locator {
    return this.contactPage.locator(`input[data-name="${name}"], textarea[data-name="${name}"]`);
  }

  /** The salutation is part of the name field, next to the name inputs. */
  async chooseSalutation(salutation: string): Promise<void> {
    await chooseOption(this.field('name'), salutation);
  }

  /** Adds an empty row for another email address or phone number. */
  async addRow(kind: 'Email' | 'Phone'): Promise<void> {
    const action = kind === 'Email' ? 'addEmailAddress' : 'addPhoneNumber';
    await this.contactPage.locator(`[data-action="${action}"]`).click();
  }

  /** A button of one row. The buttons have no text, only a title. */
  rowButton(row: Locator, property: EntryProperty): Locator {
    return row.locator(`button[title="${property}"], button[data-original-title="${property}"]`);
  }
}
