import type { Locator, Page } from '@playwright/test';
import { chooseOption } from './dropdown';

/** How a value gets into a field of a form. `text` covers every plain input and text area. */
export type FieldKind = 'text' | 'choice' | 'amount' | 'email' | 'phone';

/** Every request that could save something, whatever its address. */
export function writesOf(page: Page): string[] {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return writes;
}

/**
 * What the page of a saved record and its form have in common for every entity type.
 *
 * The menu holds only what the User may do. An item of a closed menu counts as hidden, so before
 * checking that one is missing, open the menu and check that it shows another item.
 */
export abstract class RecordPage<Field extends string> {
  readonly editButton: Locator;
  readonly saveButton: Locator;
  /**
   * Shown for a short time once EspoCRM has saved the record. Wait for it after a change: the page
   * leaves the form and shows the new values before EspoCRM has answered. The next save replaces
   * the message at once, so an old one cannot be taken for a new one.
   */
  readonly savedMessage: Locator;
  /** The buttons at the top of the page of a saved record, with the "..." menu. */
  readonly recordActions: Locator;
  /** The warning about existing records that match the new one. */
  readonly duplicateDialog: Locator;

  /** `fields` names the fields of the form that tests fill in, by their EspoCRM name. */
  constructor(
    private readonly page: Page,
    private readonly entityType: string,
    private readonly fields: Readonly<Record<Field, FieldKind>>,
  ) {
    this.editButton = page.getByRole('button', { name: 'Edit', exact: true });
    this.saveButton = page.getByRole('button', { name: 'Save', exact: true });
    this.savedMessage = page.getByText('Saved', { exact: true });
    this.recordActions = page.locator('.record-buttons');
    this.duplicateDialog = page.getByRole('dialog').filter({ hasText: 'might already exist' });
  }

  async goto(id: string): Promise<void> {
    await this.page.goto(`/#${this.entityType}/view/${id}`);
  }

  async openRecordActions(): Promise<void> {
    await this.recordActions.locator('.dropdown-toggle').click();
  }

  /** A field by its EspoCRM name: the value on the page of a saved record, or the inputs in the form. */
  field(name: string): Locator {
    return this.page.locator(`.field[data-name="${name}"]`);
  }

  /** Fills in the open form in the given order. Choices are given by their label. */
  async fillForm(values: Partial<Record<Field, string>>): Promise<void> {
    for (const [field, value] of Object.entries(values) as [Field, string][]) await this.enter(field, value);
  }

  private async enter(field: Field, value: string): Promise<void> {
    switch (this.fields[field]) {
      case 'choice':
        await chooseOption(this.field(field), value);
        break;
      case 'amount':
        // EspoCRM drops an amount entered with `fill()`.
        await this.field(field).locator('input').pressSequentially(value);
        break;
      case 'email':
        await this.field(field).locator('input.email-address').fill(value);
        break;
      case 'phone':
        await this.field(field).locator('input.phone-number').fill(value);
        break;
      default:
        await this.page.locator(`input[data-name="${field}"], textarea[data-name="${field}"]`).fill(value);
    }
  }
}
