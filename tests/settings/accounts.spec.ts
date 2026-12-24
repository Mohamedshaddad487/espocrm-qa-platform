import type { Page } from '@playwright/test';
import { createRecord, validationFailure } from '../../src/api';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { AccountPage } from '../../src/pages/account-page';
import { read, where, type Page as Records } from '../api/rest-support';

// EspoCRM refuses a second country with a used code. No country has these, and every country of
// this file has one of them.
const countryCodes = ['XA', 'XB', 'XC'] as const;

const test = base.extend<{
  /** A page of a new regular User who may create accounts. */
  userPage: Page;
  /** Creates an address country. Countries are records, so the settings check does not restore them. */
  addCountry: (name: string, code: (typeof countryCodes)[number]) => Promise<void>;
}>({
  userPage: async ({ createUser, pageAs }, use) => {
    const user = await createUser({ rolesIds: [extraRoleId('accountFull')] });
    await use(await pageAs(user));
  },

  addCountry: async ({ admin }, use) => {
    const query = new URLSearchParams({ 'where[0][type]': 'in', 'where[0][attribute]': 'code' });
    for (const code of countryCodes) query.append('where[0][value][]', code);
    const removeAll = async () => {
      const { list } = await read<Records>(admin, `AddressCountry?${query.toString()}`);
      // Try every delete before the first check can stop the loop.
      const answers = [];
      for (const { id } of list) answers.push(await admin.delete(`AddressCountry/${id}`));
      for (const answer of answers) await expect(answer).toHaveStatus(200);
      for (const { id } of list) await expect(await admin.get(`AddressCountry/${id}`)).toHaveStatus(404);
    };
    // A killed run can leave countries behind.
    await removeAll();
    try {
      await use(async (name, code) => {
        await createRecord(admin, 'AddressCountry', { name, code });
      });
    } finally {
      // Also removes one that a User under test managed to create.
      await removeAll();
    }
  },
});

test('ACC-04.6: a phone number of 36 characters is saved and one of 37 is refused', async ({
  admin,
  api,
  apiAs,
  createUser,
  uniqueName,
}) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('accountEditor')] }));
  // With the international format on, no number that long is valid.
  await expect(await admin.put('Settings', { data: { phoneNumberInternational: false } })).toHaveStatus(200);
  const name = uniqueName('ACC-04');
  const longest = uniquePhoneNumber().slice(1).padEnd(36, '1');
  const found = async () => {
    const query = where('startsWith', 'name', name).toString();
    return (await read<Records>(api, `Account?${query}`)).list.map((account) => account.name);
  };

  const accepted = await user.post('Account', { data: { name, phoneNumber: longest } });
  await expect(accepted).toHaveStatus(200);
  expect(await accepted.json()).toMatchObject({ phoneNumber: longest });

  const refused = await user.post('Account', { data: { name: `${name} refused`, phoneNumber: `${longest}1` } });
  await expect(refused).toHaveStatus(400);
  expect(await refused.json()).toMatchObject(validationFailure('phoneNumber', 'maxLength'));
  expect(await found()).toEqual([name]);
});

for (const [part, setting] of [
  ['City', 'addressCityList'],
  ['State', 'addressStateList'],
] as const) {
  test(`ACC-05.2: the form suggests the values of the ${part.toLowerCase()} list and accepts others`, async ({
    admin,
    userPage,
    uniqueName,
  }) => {
    const wanted = `Qa ${randomSuffix()}`;
    const other = `Qb ${randomSuffix()}`;
    await expect(await admin.put('Settings', { data: { [setting]: [wanted, other] } })).toHaveStatus(200);
    const accountPage = new AccountPage(userPage);
    await accountPage.gotoCreate();
    // The page was opened before the change, and reads the settings only when it loads.
    await userPage.reload();
    await accountPage.fillForm({ name: uniqueName('ACC-05') });

    for (const kind of ['billing', 'shipping'] as const) {
      const input = accountPage.input(`${kind}Address${part}`);
      await input.pressSequentially('Qa');
      await expect(accountPage.suggestions).toHaveText([wanted]);
      await accountPage.suggestions.click();
      await expect(input).toHaveValue(wanted);
    }
    // A suggestion is only a help: any other text is saved too.
    await accountPage.input(`shippingAddress${part}`).fill('Somewhere else');
    await accountPage.saveButton.click();
    await expect(userPage).toHaveURL(/#Account\/view\/\w+$/);
    await userPage.reload();
    await expect(accountPage.field('billingAddress')).toContainText(wanted);
    await expect(accountPage.field('shippingAddress')).toContainText('Somewhere else');
  });
}

test('ACC-05.3: the form suggests the address countries', async ({ addCountry, userPage }) => {
  const wanted = `Qa ${randomSuffix()}`;
  await addCountry(wanted, 'XA');
  await addCountry(`Qb ${randomSuffix()}`, 'XB');
  const accountPage = new AccountPage(userPage);
  await accountPage.gotoCreate();
  // The page reads the countries only when it loads.
  await userPage.reload();

  for (const kind of ['billing', 'shipping'] as const) {
    const input = accountPage.input(`${kind}AddressCountry`);
    await input.pressSequentially('Qa');
    await expect(accountPage.suggestions).toHaveText([wanted]);
    await accountPage.suggestions.click();
    await expect(input).toHaveValue(wanted);
  }
});

test('ACC-05.4: a regular User cannot add an address country', async ({ addCountry, admin, apiAs, createUser }) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('accountFull')] }));
  const name = `Qc ${randomSuffix()}`;
  const named = async () =>
    (await read<Records>(admin, `AddressCountry?${where('equals', 'name', name).toString()}`)).total;

  await expect(await user.post('AddressCountry', { data: { name, code: 'XC' } })).toHaveStatus(403);
  expect(await named()).toBe(0);

  await addCountry(name, 'XC');
  expect(await named()).toBe(1);
});

test('ACC-05.5: without configured values the form suggests nothing', async ({ addCountry, admin, userPage }) => {
  const value = `Qa ${randomSuffix()}`;
  const accountPage = new AccountPage(userPage);
  const parts = ['City', 'State', 'Country'] as const;
  const save = async (data: Record<string, unknown>) =>
    expect(await admin.put('Settings', { data })).toHaveStatus(200);
  const typeInto = async (part: (typeof parts)[number]) => {
    const input = accountPage.input(`billingAddress${part}`);
    await input.clear();
    await input.pressSequentially('Qa');
  };
  // No address countries either: the fixture has removed those of this file, and a new instance has none.
  await save({ addressCityList: null, addressStateList: null });
  await accountPage.gotoCreate();
  await userPage.reload();
  for (const part of parts) {
    await typeInto(part);
    await expect(accountPage.suggestions, part).toHaveCount(0);
  }

  // The same typing offers the value once it is configured.
  await save({ addressCityList: [value], addressStateList: [value] });
  await addCountry(value, 'XA');
  await userPage.reload();
  for (const part of parts) {
    await typeInto(part);
    await expect(accountPage.suggestions, part).toHaveText([value]);
    await accountPage.input('name').click();
  }
});
