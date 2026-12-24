import type { Page } from '@playwright/test';
import { createRecord, readJson, validationFailure } from '../../src/api';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { AccountPage } from '../../src/pages/account-page';

const test = base.extend<{
  /** A page of a new regular User who may create accounts. */
  userPage: Page;
  /** Two new address countries, removed again after the test. */
  countries: [string, string];
}>({
  userPage: async ({ createUser, pageAs }, use) => {
    const user = await createUser({ rolesIds: [extraRoleId('accountFull')] });
    await use(await pageAs(user));
  },

  // Address countries are records, so the settings check does not restore them.
  countries: async ({ admin }, use) => {
    const names: [string, string] = [`Qa ${randomSuffix()}`, `Qb ${randomSuffix()}`];
    const ids: string[] = [];
    // EspoCRM refuses a second country with a used code. No country has these.
    for (const [i, code] of ['XA', 'XB'].entries()) {
      ids.push((await createRecord(admin, 'AddressCountry', { name: names[i], code })).id);
    }
    await use(names);
    for (const id of ids) await expect(await admin.delete(`AddressCountry/${id}`)).toHaveStatus(200);
    const { list } = await readJson<{ list: { id: string }[] }>(await admin.get('AddressCountry?maxSize=200'));
    expect(list.filter(({ id }) => ids.includes(id))).toEqual([]);
  },
});

test('ACC-04.6: a phone number of 36 characters is saved and one of 37 is refused', async ({
  admin,
  api,
  uniqueName,
}) => {
  // With the international format on, no number that long is valid.
  await expect(await admin.put('Settings', { data: { phoneNumberInternational: false } })).toHaveStatus(200);
  const create = (phoneNumber: string) =>
    api.post('Account', {
      data: { name: uniqueName('ACC-04'), phoneNumber },
      headers: { 'X-Skip-Duplicate-Check': 'true' },
    });
  const longest = '1'.repeat(36);

  const accepted = await create(longest);
  await expect(accepted).toHaveStatus(200);
  expect(await accepted.json()).toMatchObject({ phoneNumber: longest });

  const refused = await create(`${longest}1`);
  await expect(refused).toHaveStatus(400);
  expect(await refused.json()).toMatchObject(validationFailure('phoneNumber', 'maxLength'));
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

test('ACC-05.3: the form suggests the address countries', async ({ countries, userPage }) => {
  const [wanted] = countries;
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

test('ACC-05.4: a regular User cannot add an address country', async ({ admin, apiAs, createUser }) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('accountFull')] }));
  const name = `Qa ${randomSuffix()}`;
  const data = { name, code: 'XC' };
  const named = `AddressCountry?where[0][type]=equals&where[0][attribute]=name&where[0][value]=${encodeURIComponent(name)}`;

  await expect(await user.post('AddressCountry', { data })).toHaveStatus(403);
  expect(await readJson(await admin.get(named))).toMatchObject({ total: 0 });

  const { id } = await createRecord(admin, 'AddressCountry', data);
  expect(await readJson(await admin.get(named))).toMatchObject({ total: 1 });
  await expect(await admin.delete(`AddressCountry/${id}`)).toHaveStatus(200);
});
