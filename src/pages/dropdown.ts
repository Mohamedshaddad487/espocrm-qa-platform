import type { Locator } from '@playwright/test';

/** Chooses an option by its label in a dropdown field of an EspoCRM form. */
export async function chooseOption(field: Locator, label: string): Promise<void> {
  await field.locator('.selectize-input').click();
  await field.locator('.option').getByText(label, { exact: true }).click();
  // A moment later the list takes the focus back. Text typed into the next field before that is lost.
  await field.locator('.selectize-input input:focus').waitFor({ state: 'attached' });
}

/** Chooses a record by its name in a link field of an EspoCRM form, from the suggestions for the typed name. */
export async function chooseRecord(field: Locator, name: string): Promise<void> {
  await field.locator('input.main-element').pressSequentially(name);
  await field.page().locator('.autocomplete-suggestion:visible').filter({ hasText: name }).click();
}
