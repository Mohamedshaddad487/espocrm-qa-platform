import type { Page } from '@playwright/test';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { AccountPage, addressParts } from '../../src/pages/account-page';
import { ListPage } from '../../src/pages/list-page';
import { read, where, type Page as Records } from '../api/rest-support';

const test = base.extend<{
  /** A page of a new regular User with one of the roles of `src/extra-roles.ts`. */
  openAs: (role: ExtraRole) => Promise<{ page: Page; accountPage: AccountPage; userId: string }>;
}>({
  openAs: async ({ createUser, pageAs }, use) => {
    await use(async (role) => {
      const user = await createUser({ rolesIds: [extraRoleId(role)] });
      const page = await pageAs(user);
      return { page, accountPage: new AccountPage(page), userId: user.id };
    });
  },
});

const savedAccountUrl = /#Account\/view\/(\w+)$/;

/** Every request that could save something, whatever its address. */
function writesOf(page: Page): string[] {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return writes;
}

test('ACC-01.4: create an account with only a name, change it and remove it in the UI', async ({
  openAs,
  api,
  uniqueName,
}) => {
  const { page, accountPage } = await openAs('accountFull');
  const name = uniqueName('ACC-01');
  await new ListPage(page, 'Account').goto();
  await accountPage.createButton.click();
  const writes = writesOf(page);

  await accountPage.saveButton.click();
  await expect(accountPage.nameRequiredMessage).toBeVisible();

  await accountPage.fillForm({ name });
  await accountPage.saveButton.click();
  await expect(page).toHaveURL(savedAccountUrl);
  // Only the second attempt sent anything.
  expect(writes).toEqual(['POST /api/v1/Account']);
  const id = savedAccountUrl.exec(page.url())![1]!;

  await accountPage.editButton.click();
  await accountPage.fillForm({ name: `${name} changed` });
  await accountPage.saveButton.click();
  await expect(accountPage.savedMessage).toBeVisible();
  await page.reload();
  await expect(accountPage.field('name')).toHaveText(`${name} changed`);

  await accountPage.openRecordActions();
  await accountPage.recordActions.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page).toHaveURL(/#Account$/);
  await expect(await api.get(`Account/${id}`)).toHaveStatus(404);
});

test('ACC-01.5: the page offers Edit and Remove only for the accounts a User may change', async ({
  openAs,
  createRecord,
}) => {
  const { accountPage, userId } = await openAs('accountChangesOwn');
  const other = await createRecord('Account');
  const own = await createRecord('Account', { assignedUserId: userId });
  // A button of the menu, or a link, as EspoCRM renders it.
  const item = (name: string) => accountPage.recordActions.locator('.dropdown-menu').getByText(name, { exact: true });

  await accountPage.goto(other.id);
  await accountPage.openRecordActions();
  await expect(item('Duplicate')).toBeVisible();
  await expect(item('Remove')).toBeHidden();
  await expect(accountPage.editButton).toBeHidden();

  await accountPage.goto(own.id);
  await expect(accountPage.editButton).toBeVisible();
  await accountPage.openRecordActions();
  await expect(item('Remove')).toBeVisible();
});

test('ACC-03.3: the lists of the form offer exactly the options of the metadata', async ({
  openAs,
  admin,
  uniqueName,
}) => {
  const { page, accountPage } = await openAs('accountFull');
  const optionsOf = async (field: string) => {
    const key = `entityDefs.Account.fields.${field}.options`;
    const options = (await (await admin.get(`Metadata?key=${key}`)).json()) as string[];
    return options.filter(Boolean);
  };
  const listOf = async (field: string) => {
    await accountPage.field(field).locator('.selectize-input').click();
    const options = accountPage.field(field).locator('.option');
    await expect(options.first()).toBeVisible();
    // The empty option comes first and has no text.
    const [empty, ...others] = (await options.allTextContents()).map((text) => text.trim());
    expect(empty).toBe('');
    await accountPage.input('name').click();
    return others;
  };
  await accountPage.gotoCreate();

  expect(await listOf('type')).toEqual(await optionsOf('type'));
  // EspoCRM sorts this list by the labels.
  expect(await listOf('industry')).toEqual((await optionsOf('industry')).sort((a, b) => a.localeCompare(b)));

  await accountPage.fillForm({ name: uniqueName('ACC-03'), type: 'Investor', industry: 'Water' });
  await accountPage.saveButton.click();
  await expect(page).toHaveURL(savedAccountUrl);
  await page.reload();
  await expect(accountPage.field('type')).toHaveText('Investor');
  await expect(accountPage.field('industry')).toHaveText('Water');
});

test('ACC-04.5: the form shows which contact values are invalid and saves nothing', async ({
  openAs,
  uniqueName,
}) => {
  const { page, accountPage } = await openAs('accountFull');
  await accountPage.gotoCreate();
  const writes = writesOf(page);

  await accountPage.fillForm({
    name: uniqueName('ACC-04'),
    website: 'notaurl',
    emailAddress: 'plain',
    phoneNumber: 'abc',
  });
  await accountPage.saveButton.click();
  for (const message of ['Website is invalid', 'Email should be a valid email', 'Phone is invalid']) {
    await expect(page.getByText(message), message).toBeVisible();
  }

  await accountPage.fillForm({
    website: 'example.com',
    emailAddress: `acc.${randomSuffix()}@example.com`,
    phoneNumber: uniquePhoneNumber(),
  });
  await accountPage.saveButton.click();
  await expect(page).toHaveURL(savedAccountUrl);
  expect(writes).toEqual(['POST /api/v1/Account']);
});

test('ACC-05.1: the billing address is copied to the shipping address and does not follow it', async ({
  openAs,
  uniqueName,
}) => {
  const { page, accountPage } = await openAs('accountFull');
  const billing = { Street: '1 Main Street', City: 'Oslo', State: 'Viken', PostalCode: '0150', Country: 'Norway' };
  await accountPage.gotoCreate();
  await accountPage.fillForm({ name: uniqueName('ACC-05') });
  await expect(accountPage.copyBillingButton).toBeHidden();

  for (const part of addressParts) await accountPage.fillForm({ [`billingAddress${part}`]: billing[part] });
  // EspoCRM takes over a value when the input loses the focus.
  await accountPage.input('name').click();
  await accountPage.copyBillingButton.click();

  for (const part of addressParts) {
    await expect(accountPage.input(`shippingAddress${part}`)).toHaveValue(billing[part]);
  }
  await expect(accountPage.copyBillingButton).toBeHidden();

  await accountPage.fillForm({ billingAddressCity: 'Bergen' });
  await accountPage.input('name').click();
  await expect(accountPage.input('shippingAddressCity')).toHaveValue('Oslo');
  await accountPage.saveButton.click();
  await expect(page).toHaveURL(savedAccountUrl);
  await page.reload();
  await expect(accountPage.field('billingAddress')).toContainText('Bergen, Viken 0150');
  await expect(accountPage.field('shippingAddress')).toContainText('Oslo, Viken 0150');
});

/** The values of a new account that match an existing one in one field. */
const matching = [
  { same: 'name', values: (existing: string) => ({ name: existing }) },
  {
    same: 'emailAddress',
    values: (_existing: string, name: string, emailAddress: string) => ({ name, emailAddress }),
  },
];

for (const { same, values } of matching) {
  test(`ACC-06.6: a warning shows the account with the same ${same}, and the User decides`, { tag: '@critical' }, async ({
    openAs,
    api,
    createRecord,
    uniqueName,
  }) => {
    const { page, accountPage } = await openAs('accountFull');
    const emailAddress = `acc.${randomSuffix()}@example.com`;
    const existing = await createRecord('Account', { emailAddress });
    const entered = values(existing.name, uniqueName('ACC-06'), emailAddress);
    const { name } = entered;
    const found = async () =>
      (await read<Records>(api, `Account?${where('equals', 'name', name).toString()}`)).total;
    const before = await found();
    await accountPage.gotoCreate();
    await accountPage.fillForm(entered);

    await accountPage.saveButton.click();
    await expect(accountPage.duplicateDialog.getByRole('link', { name: existing.name })).toBeVisible();
    await accountPage.duplicateDialog.getByRole('button', { name: 'Cancel' }).click();

    await expect(accountPage.duplicateDialog).toBeHidden();
    await expect(accountPage.input('name')).toHaveValue(name);
    expect(await found()).toBe(before);

    await accountPage.saveButton.click();
    await accountPage.duplicateDialog.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(savedAccountUrl);
    expect(await found()).toBe(before + 1);
  });
}
