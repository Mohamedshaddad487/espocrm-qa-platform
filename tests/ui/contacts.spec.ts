import type { APIRequestContext, Page } from '@playwright/test';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { ContactPage } from '../../src/pages/contact-page';
import { ListPage } from '../../src/pages/list-page';
import { writesOf } from '../../src/pages/record-page';
import { idsStarting, read } from '../api/rest-support';

const test = base.extend<{
  /** A page of a new regular User with one of the roles of `src/extra-roles.ts`. */
  openAs: (role: ExtraRole) => Promise<{ page: Page; contactPage: ContactPage; userId: string }>;
}>({
  openAs: async ({ createUser, pageAs }, use) => {
    await use(async (role) => {
      const user = await createUser({ rolesIds: [extraRoleId(role)] });
      const page = await pageAs(user);
      return { page, contactPage: new ContactPage(page), userId: user.id };
    });
  },
});

const savedContactUrl = /#Contact\/view\/(\w+)$/;
const savedId = (page: Page) => savedContactUrl.exec(page.url())![1]!;

/** The IDs of the contacts with this last name. */
const idsNamed = (api: APIRequestContext, lastName: string) => idsStarting(api, 'Contact', 'lastName', lastName);

const newEmail = () => `con.${randomSuffix()}@example.com`;

test('CON-01.4: create a contact with only a last name, change it and remove it in the UI', async ({
  openAs,
  api,
  uniqueName,
}) => {
  const { page, contactPage } = await openAs('contactFull');
  const lastName = uniqueName('CON-01');
  await new ListPage(page, 'Contact').goto();
  await contactPage.createButton.click();
  await contactPage.fillForm({ firstName: 'Ada' });
  const writes = writesOf(page);

  await contactPage.saveButton.click();
  await expect(contactPage.lastNameRequiredMessage).toBeVisible();

  await contactPage.fillForm({ firstName: '', lastName });
  await contactPage.saveButton.click();
  await expect(page).toHaveURL(savedContactUrl);
  // Only the second attempt sent anything.
  expect(writes).toEqual(['POST /api/v1/Contact']);
  const id = savedId(page);

  await contactPage.editButton.click();
  await contactPage.fillForm({ lastName: `${lastName} changed` });
  await contactPage.saveButton.click();
  await expect(contactPage.savedMessage).toBeVisible();
  await page.reload();
  await expect(contactPage.field('name')).toHaveText(`${lastName} changed`);

  await contactPage.openRecordActions();
  await contactPage.recordActions.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page).toHaveURL(/#Contact$/);
  await expect(await api.get(`Contact/${id}`)).toHaveStatus(404);
});

test('CON-01.5: the page offers Edit and Remove only for the contacts a User may change', async ({
  openAs,
  createRecord,
}) => {
  const { contactPage, userId } = await openAs('contactChangesOwn');
  const other = await createRecord('Contact');
  const own = await createRecord('Contact', { assignedUserId: userId });
  // A button of the menu, or a link, as EspoCRM renders it.
  const item = (name: string) => contactPage.recordActions.locator('.dropdown-menu').getByText(name, { exact: true });

  await contactPage.goto(other.id);
  await contactPage.openRecordActions();
  await expect(item('Duplicate')).toBeVisible();
  await expect(item('Remove')).toBeHidden();
  await expect(contactPage.editButton).toBeHidden();

  await contactPage.goto(own.id);
  await expect(contactPage.editButton).toBeVisible();
  await contactPage.openRecordActions();
  await expect(item('Remove')).toBeVisible();
});

test('CON-02.4: the form offers the salutations and shows the name with the chosen one', async ({
  openAs,
  api,
  uniqueName,
}) => {
  const { page, contactPage } = await openAs('contactFull');
  const lastName = uniqueName('CON-02');
  await contactPage.gotoCreate();

  await contactPage.field('name').locator('.selectize-input').click();
  const options = contactPage.field('name').locator('.option');
  await expect(options.first()).toBeVisible();
  // The empty option has no text.
  expect((await options.allTextContents()).map((text) => text.trim())).toEqual(['', 'Mr.', 'Ms.', 'Mrs.', 'Dr.']);
  await contactPage.input('lastName').click();
  // The default format has no middle name.
  await expect(contactPage.input('middleName')).toBeHidden();
  await expect(contactPage.input('firstName')).toHaveAttribute('maxlength', '100');
  await expect(contactPage.input('lastName')).toHaveAttribute('maxlength', '100');

  await contactPage.chooseSalutation('Mrs.');
  await contactPage.fillForm({ firstName: 'Ada', lastName });
  await contactPage.saveButton.click();
  await expect(page).toHaveURL(savedContactUrl);
  await page.reload();
  await expect(contactPage.field('name')).toHaveText(`Mrs. Ada ${lastName}`);
  expect(await read(api, `Contact/${savedId(page)}`)).toMatchObject({
    salutationName: 'Mrs.',
    name: `Ada ${lastName}`,
  });
});

test('CON-03.5: choose the primary entry and the flags in the form, then remove an entry', async ({
  openAs,
  api,
  uniqueName,
}) => {
  const { page, contactPage } = await openAs('contactFull');
  const [first, second] = [newEmail(), newEmail()];
  const [firstNumber, secondNumber] = [uniquePhoneNumber(), uniquePhoneNumber()];
  await contactPage.gotoCreate();
  await contactPage.fillForm({ lastName: uniqueName('CON-03'), emailAddress: first, phoneNumber: firstNumber });
  // EspoCRM allows another row once the current one has a value and has lost the focus.
  await contactPage.input('lastName').click();
  await contactPage.addRow('Email');
  await contactPage.emailRows.nth(1).locator('input.email-address').fill(second);
  await contactPage.addRow('Phone');
  await contactPage.phoneRows.nth(1).locator('input.phone-number').fill(secondNumber);
  for (const rows of [contactPage.emailRows, contactPage.phoneRows]) {
    await contactPage.rowButton(rows.nth(1), 'Primary').click();
    await contactPage.rowButton(rows.nth(0), 'Opted Out').click();
  }
  for (const rows of [contactPage.emailRows, contactPage.phoneRows]) {
    await contactPage.rowButton(rows.nth(1), 'Invalid').click();
  }
  await contactPage.saveButton.click();
  await expect(page).toHaveURL(savedContactUrl);
  const path = `Contact/${savedId(page)}`;

  await page.reload();
  const flags = (value: Record<string, unknown>) => expect.objectContaining(value);
  await expect.poll(async () => (await read(api, path)).emailAddressData).toEqual([
    flags({ emailAddress: second, primary: true, optOut: false, invalid: true }),
    flags({ emailAddress: first, primary: false, optOut: true, invalid: false }),
  ]);
  expect((await read(api, path)).phoneNumberData).toEqual([
    flags({ phoneNumber: secondNumber, primary: true, optOut: false, invalid: true }),
    flags({ phoneNumber: firstNumber, primary: false, optOut: true, invalid: false }),
  ]);
  const emailField = contactPage.field('emailAddress');
  await expect(emailField.getByTitle('Invalid')).toBeVisible();
  await expect(emailField.locator('.text-strikethrough')).toHaveText(first);
  const phoneField = contactPage.field('phoneNumber');
  await expect(phoneField.getByTitle('Invalid')).toBeVisible();
  await expect(phoneField.locator('.text-strikethrough')).toHaveCount(1);

  // Remove the primary entries: the others take over.
  await contactPage.editButton.click();
  await contactPage.rowButton(contactPage.emailRows.nth(0), 'Remove').click();
  await contactPage.rowButton(contactPage.phoneRows.nth(0), 'Remove').click();
  await contactPage.saveButton.click();
  await expect(contactPage.savedMessage).toBeVisible();
  await page.reload();
  await expect(emailField).toHaveText(first);
  expect(await read(api, path)).toMatchObject({ emailAddress: first, phoneNumber: firstNumber });
});

const billing = {
  billingAddressStreet: '1 Main Street',
  billingAddressCity: 'Oslo',
  billingAddressState: 'Viken',
  billingAddressCountry: 'Norway',
  billingAddressPostalCode: '0150',
};
const copied = {
  addressStreet: '1 Main Street',
  addressCity: 'Oslo',
  addressState: 'Viken',
  addressCountry: 'Norway',
  addressPostalCode: '0150',
};

test('CON-04.3: a contact created from an account gets its billing address once', async ({
  openAs,
  api,
  createRecord,
  uniqueName,
}) => {
  const { page, contactPage } = await openAs('accountReadContactCreate');
  const account = await createRecord('Account', billing);
  const lastName = uniqueName('CON-04');
  await page.goto(`/#Account/view/${account.id}`);
  // The panels of the account are behind a tab of this name.
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await page.locator('.panel[data-name="contacts"]').getByTitle('Create').click();

  const dialog = page.getByRole('dialog');
  await dialog.locator('input[data-name="lastName"]').fill(lastName);
  await expect(contactPage.input('addressCity')).toHaveValue('Oslo');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();

  await expect.poll(() => idsNamed(api, lastName)).toHaveLength(1);
  const path = `Contact/${(await idsNamed(api, lastName))[0]!}`;
  expect(await read(api, path)).toMatchObject({ ...copied, accountId: account.id });

  await expect(await api.put(`Account/${account.id}`, { data: { billingAddressCity: 'Bergen' } })).toHaveStatus(200);
  expect((await read(api, `Account/${account.id}`)).billingAddressCity).toBe('Bergen');
  expect(await read(api, path)).toMatchObject(copied);
});

test('CON-04.4: a contact created from the contact list does not get the address of its account', async ({
  openAs,
  api,
  createRecord,
  uniqueName,
}) => {
  const { page, contactPage } = await openAs('accountReadContactCreate');
  const account = await createRecord('Account', billing);
  const lastName = uniqueName('CON-04');
  await new ListPage(page, 'Contact').goto();
  await contactPage.createButton.click();
  await contactPage.fillForm({ lastName });
  const accounts = contactPage.field('accounts');
  await accounts.locator('input.main-element').pressSequentially(account.name);
  await page.locator('.autocomplete-suggestion:visible').filter({ hasText: account.name }).click();
  await expect(accounts.getByText(account.name)).toBeVisible();
  await expect(contactPage.input('addressCity')).toHaveValue('');

  await contactPage.saveButton.click();
  await expect(page).toHaveURL(savedContactUrl);
  expect(await read(api, `Contact/${savedId(page)}`)).toMatchObject({
    accountId: account.id,
    addressStreet: null,
    addressCity: null,
    addressState: null,
    addressCountry: null,
    addressPostalCode: null,
  });
});

test('CON-04.5: address and description entered in the form are shown on the page', async ({
  openAs,
  api,
  uniqueName,
}) => {
  const { page, contactPage } = await openAs('contactFull');
  await contactPage.gotoCreate();
  await contactPage.fillForm({ lastName: uniqueName('CON-04'), ...copied, description: 'First line\nSecond line' });
  await contactPage.saveButton.click();
  await expect(page).toHaveURL(savedContactUrl);
  await page.reload();

  await expect(contactPage.field('address')).toContainText('1 Main Street');
  await expect(contactPage.field('address')).toContainText('Oslo, Viken 0150');
  await expect(contactPage.field('address')).toContainText('Norway');
  await expect(contactPage.field('description')).toContainText('Second line');
  // The default layouts have no field for Do Not Call.
  await expect(contactPage.field('doNotCall')).toHaveCount(0);
  expect(await read(api, `Contact/${savedId(page)}`)).toMatchObject({
    ...copied,
    description: 'First line\nSecond line',
  });
});

type Existing = { firstName: string; lastName: string; emailAddress: string };

/** The values of a new contact that match an existing one. */
const matching = [
  {
    same: 'name',
    values: ({ firstName, lastName }: Existing) => ({ firstName, lastName }),
  },
  {
    same: 'email address',
    values: ({ emailAddress }: Existing, lastName: string) => ({ lastName, emailAddress }),
  },
];

for (const { same, values } of matching) {
  test(`CON-05.6: a warning shows the contact with the same ${same}, and the User decides`, { tag: '@critical' }, async ({
    openAs,
    api,
    createRecord,
    uniqueName,
  }) => {
    const { page, contactPage } = await openAs('contactFull');
    const existing = { firstName: 'Ada', lastName: uniqueName('CON-05'), emailAddress: newEmail() };
    const { name } = await createRecord('Contact', existing);
    const entered = values(existing, uniqueName('CON-05'));
    const before = await idsNamed(api, entered.lastName);
    await contactPage.gotoCreate();
    await contactPage.fillForm(entered);

    await contactPage.saveButton.click();
    await expect(contactPage.duplicateDialog.getByRole('link', { name })).toBeVisible();
    await contactPage.duplicateDialog.getByRole('button', { name: 'Cancel' }).click();

    await expect(contactPage.duplicateDialog).toBeHidden();
    await expect(contactPage.input('lastName')).toHaveValue(entered.lastName);
    expect(await idsNamed(api, entered.lastName)).toEqual(before);

    await contactPage.saveButton.click();
    await contactPage.duplicateDialog.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(savedContactUrl);
    expect(await idsNamed(api, entered.lastName)).toEqual([...before, savedId(page)].sort());
  });
}
