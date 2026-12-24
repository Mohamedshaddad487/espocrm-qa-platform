import type { Locator, Page } from '@playwright/test';
import { RecordPage, type FieldKind } from './record-page';

/** The parts of an address. A field is named after its address, for example `billingAddressCity`. */
export const addressParts = ['Street', 'City', 'State', 'PostalCode', 'Country'] as const;
export type AddressField = `${'billing' | 'shipping'}Address${(typeof addressParts)[number]}`;

const addressFields = Object.fromEntries(
  ['billing', 'shipping'].flatMap((kind) => addressParts.map((part) => [`${kind}Address${part}`, 'text'])),
) as Record<AddressField, 'text'>;

const formFields = {
  ...addressFields,
  name: 'text',
  website: 'text',
  emailAddress: 'email',
  phoneNumber: 'phone',
  type: 'choice',
  industry: 'choice',
  description: 'text',
} as const satisfies Record<string, FieldKind>;

/** The account form and the page of a saved account. The list is a `ListPage`. */
export class AccountPage extends RecordPage<keyof typeof formFields> {
  /** Above the account list. It opens the empty form. */
  readonly createButton: Locator;
  /** Next to the name in the form. EspoCRM hides it again after a few seconds. */
  readonly nameRequiredMessage: Locator;
  /** Under the shipping address in the form, while only the billing address has a value. */
  readonly copyBillingButton: Locator;
  /** The warning about existing records that match the new one. */
  readonly duplicateDialog: Locator;
  /** The suggestions under the address input that has the focus. */
  readonly suggestions: Locator;

  constructor(private readonly accountPage: Page) {
    super(accountPage, 'Account', formFields);
    this.createButton = accountPage.getByRole('link', { name: 'Create Account' });
    this.nameRequiredMessage = accountPage.getByText('Name is required', { exact: true });
    this.copyBillingButton = accountPage.getByRole('button', { name: 'Copy Billing' });
    this.duplicateDialog = accountPage.getByRole('dialog').filter({ hasText: 'might already exist' });
    this.suggestions = accountPage.locator('.autocomplete-suggestion:visible');
  }

  async gotoCreate(): Promise<void> {
    await this.accountPage.goto('/#Account/create');
  }

  /** The input of one part of an address, or of the name or website, in the open form. */
  input(name: AddressField | 'name' | 'website'): Locator {
    return this.accountPage.locator(`input[data-name="${name}"], textarea[data-name="${name}"]`);
  }
}
