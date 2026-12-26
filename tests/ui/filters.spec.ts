import type { APIRequestContext, Page } from '@playwright/test';
import { readJson } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { onStableDay, today } from '../../src/dates';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { chooseOption } from '../../src/pages/dropdown';
import { Filters } from '../../src/pages/filters';
import { ListPage } from '../../src/pages/list-page';
import { test as adminTest } from '../../src/temporary-admins';
import { createSet } from '../api/filter-support';

/** A word that only the records of one test hold. */
const word = () => `zf${randomSuffix()}`;

/** The names that the list shows, sorted. Use with `expect.poll`, which waits for the list. */
const listed = (list: ListPage) => async () => (await list.listedNames.allInnerTexts()).map((name) => name.trim()).sort();

const names = (...records: { name: string }[]) => records.map(({ name }) => name).sort();

async function open(page: Page, entityType: string): Promise<{ list: ListPage; filters: Filters }> {
  const list = new ListPage(page, entityType);
  await list.goto();
  await expect(list.listedNames.first()).toBeVisible();
  return { list, filters: new Filters(page) };
}

/** Picks a record in a link filter, from the suggestions for its name. */
async function pick(page: Page, input: ReturnType<Filters['field']>, name: string): Promise<void> {
  await input.pressSequentially(name);
  await page.locator('.autocomplete-suggestion:visible').filter({ hasText: name }).click();
}

test('LIST-07.16: a text filter and an enum filter in the list', async ({ pageAs, createRecord, shared }) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    match: { name: `${token} match`, website: `www.${token}.example.com`, type: 'Partner', teamsIds },
    otherSite: { name: `${token} site`, website: 'www.example.org', type: 'Partner', teamsIds },
    otherType: { name: `${token} type`, website: `www.${token}.example.net`, type: 'Customer', teamsIds },
  });
  const { list, filters } = await open(await pageAs('salespersonA'), 'Account');
  await list.search(token);

  await filters.add('website');
  await filters.operator('website', 'Starts With');
  await filters.field('website').locator('input[data-name="website"]').fill(`www.${token}`);
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match, records.otherType));

  await filters.add('type');
  const type = filters.field('type').locator('.input-container');
  await type.locator('.selectize-input').click();
  await type.locator('.option').getByText('Partner', { exact: true }).click();
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match));
});

test('LIST-07.17: a number filter and a link filter in the list', async ({ pageAs, createRecord, shared }) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const account = await createRecord('Account', { name: `${token} account`, teamsIds });
  const second = await createRecord('Account', { name: `${token} second`, teamsIds });
  const records = await createSet(createRecord, 'Opportunity', {
    elsewhere: { name: `${token} elsewhere`, probability: 60, accountId: second.id, teamsIds },
    match: { name: `${token} match`, probability: 60, accountId: account.id, teamsIds },
    low: { name: `${token} low`, probability: 40, accountId: account.id, teamsIds },
    noAccount: { name: `${token} alone`, probability: 60, teamsIds },
  });
  const page = await pageAs('salespersonA');
  const { list, filters } = await open(page, 'Opportunity');
  await list.search(token);

  await filters.add('probability');
  await filters.operator('probability', 'Greater Than');
  await filters.field('probability').locator('input[data-name="probability"]').pressSequentially('50');
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match, records.noAccount, records.elsewhere));

  await filters.add('account');
  await pick(page, filters.field('account').locator('input[data-name="accountName"]'), account.name);
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match));
});

test('LIST-07.18: a filter on several linked records in the list', async ({ pageAs, createRecord, createUser }) => {
  const token = word();
  const account = await createRecord('Account', { name: `${token} account` });
  const second = await createRecord('Account', { name: `${token} second` });
  const records = await createSet(createRecord, 'Contact', {
    elsewhere: { lastName: `${token} elsewhere`, accountsIds: [second.id] },
    linked: { lastName: `${token} linked`, accountsIds: [account.id] },
    alone: { lastName: `${token} alone` },
  });
  const viewer = await createUser({ rolesIds: [extraRoleId('contactEditorAccountReader')] });
  const page = await pageAs(viewer);
  const { list, filters } = await open(page, 'Contact');
  await list.search(token);
  await expect.poll(listed(list)).toEqual(names(records.linked, records.alone, records.elsewhere));

  await filters.add('accounts');
  await pick(page, filters.field('accounts').locator('input.main-element'), account.name);
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.linked));
});

// Only an administrator sees inactive Users, so this case creates one for the time of the test.
adminTest('LIST-07.19: a yes/no filter in the list', async ({ admin, pageAs, createAdmin, createUser }) => {
  const token = word();
  const active = await createUser({ lastName: `${token} active` });
  const inactive = await createUser({ lastName: `${token} inactive` });
  // The builder logs a new User in, so deactivate only afterwards.
  await expect(await admin.put(`User/${inactive.id}`, { data: { isActive: false } })).toHaveStatus(200);
  const { list, filters } = await open(await pageAs(await createAdmin()), 'User');
  await list.search(token);
  // The list of Users starts with the filter "Active".
  await expect.poll(listed(list)).toEqual(names(active));
  await filters.openMenu();
  await filters.preset('All').click();
  await expect.poll(listed(list)).toEqual(names(active, inactive));

  await filters.add('isActive');
  await chooseOption(filters.field('isActive').locator('.field'), 'No');
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(inactive));
});

/** A new User who reads accounts and sees only their own, so the default list holds only theirs. */
async function ownerWithAccounts<Key extends string>(
  createUser: (data: Record<string, unknown>) => Promise<TestUser>,
  createRecord: Parameters<typeof createSet>[0],
  data: Record<Key, Record<string, unknown>>,
) {
  const user = await createUser({ rolesIds: [extraRoleId('accountOwnReader')] });
  const own = Object.fromEntries(
    Object.entries<Record<string, unknown>>(data).map(([key, values]) => [
      key,
      { assignedUserId: user.id, ...values },
    ]),
  ) as unknown as Record<Key, Record<string, unknown>>;
  return { user, records: await createSet(createRecord, 'Account', own) };
}

async function setTimeZone(admin: APIRequestContext, user: TestUser, timeZone: string): Promise<void> {
  await expect(await admin.put(`Preferences/${user.id}`, { data: { timeZone } })).toHaveStatus(200);
}

test(`LIST-08.13: the filter "Today's" gives each User the day of their own time zone`, async ({
  admin,
  pageAs,
  createRecord,
  createUser,
}) => {
  // Two logins, and both again if the date changes during the run.
  test.slow();
  const zones = ['Africa/Johannesburg', 'Pacific/Honolulu'] as const; // UTC+2 and UTC-10, 12 hours apart
  const roles = { rolesIds: [extraRoleId('meetingReader')] };
  const [east, west] = await Promise.all([createUser(roles), createUser(roles)]);
  await setTimeZone(admin, east, zones[0]);
  await setTimeZone(admin, west, zones[1]);

  await onStableDay([...zones], async () => {
    const token = word();
    const hour = 3_600_000;
    // When the today of each zone started, in UTC.
    const eastStart = Date.parse(`${today(zones[0])}T00:00:00Z`) - 2 * hour;
    const westStart = Date.parse(`${today(zones[1])}T00:00:00Z`) + 10 * hour;
    // A time in the today of one zone and not of the other, six hours away from both ends.
    const meeting = (name: string, own: number, other: number) => {
      const dateStart = new Date(own + 12 * hour - (other - own) / 2).toISOString().slice(0, 19).replace('T', ' ');
      return createRecord('Meeting', { name: `${token} ${name}`, dateStart, dateEnd: dateStart });
    };
    const eastern = await meeting('east', eastStart, westStart);
    const western = await meeting('west', westStart, eastStart);

    for (const [user, expected] of [[east, eastern], [west, western]] as const) {
      const { list, filters } = await open(await pageAs(user), 'Meeting');
      await list.search(token);
      await expect.poll(listed(list)).toEqual(names(eastern, western));

      await filters.openMenu();
      await filters.preset("Today's").click();
      await expect.poll(listed(list)).toEqual(names(expected));
    }
  });
});

test('LIST-08.14: a date filter in the list, on one day and between two days', async ({
  pageAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const closing = (closeDate: string) => ({ name: `${token} ${closeDate}`, closeDate, teamsIds });
  const records = await createSet(createRecord, 'Opportunity', {
    d09: closing('2030-03-09'),
    d10: closing('2030-03-10'),
    d11: closing('2030-03-11'),
  });
  const { list, filters } = await open(await pageAs('salespersonA'), 'Opportunity');
  await list.search(token);
  const field = filters.field('closeDate');

  await filters.add('closeDate');
  await filters.operator('closeDate', 'On');
  await field.locator('input[data-name="closeDate"]').pressSequentially('2030-03-10');
  await field.locator('input[data-name="closeDate"]').press('Tab');
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.d10));

  await filters.operator('closeDate', 'Between');
  for (const [selector, date] of [['input.filter-from', '2030-03-09'], ['input.filter-to', '2030-03-10']] as const) {
    await field.locator(selector).fill('');
    await field.locator(selector).pressSequentially(date);
    await field.locator(selector).press('Tab');
  }
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.d09, records.d10));
});

test('LIST-09.5: field filters and a yes/no filter in the list', async ({ pageAs, createRecord, createUser }) => {
  const token = word();
  const user = await createUser({ rolesIds: [extraRoleId('accountReader')] });
  const assignedUserId = user.id;
  const records = await createSet(createRecord, 'Account', {
    match: { name: `${token} match`, type: 'Partner', website: 'www.example.com', assignedUserId },
    otherOwner: { name: `${token} owner`, type: 'Partner', website: 'www.example.com' },
    otherSite: { name: `${token} site`, type: 'Partner', website: 'www.example.org', assignedUserId },
  });
  const { list, filters } = await open(await pageAs(user), 'Account');
  await list.search(token);

  await filters.add('website');
  await filters.operator('website', 'Contains');
  await filters.field('website').locator('input[data-name="website"]').fill('example.com');
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match, records.otherOwner));

  await filters.openMenu();
  await filters.yesNo('onlyMy').check();
  await expect.poll(listed(list)).toEqual(names(records.match));
});

/** Filters the account list to one website. */
async function filterWebsite(filters: Filters, website: string): Promise<void> {
  await filters.add('website');
  await filters.operator('website', 'Equals');
  await filters.field('website').locator('input[data-name="website"]').fill(website);
  await filters.apply();
}

async function savedFilterLabels(admin: APIRequestContext, user: TestUser): Promise<string[]> {
  const { presetFilters } = await readJson<{ presetFilters?: { Account?: { label: string }[] } }>(
    await admin.get(`Preferences/${user.id}`),
  );
  return (presetFilters?.Account ?? []).map(({ label }) => label);
}

const sites = {
  match: { website: 'www.example.com' },
  other: { website: 'www.example.org' },
};

test('LIST-10.1: a User saves a filter, uses it in a new session and removes it', async ({
  admin,
  pageAs,
  createRecord,
  createUser,
}) => {
  const { user, records } = await ownerWithAccounts(createUser, createRecord, {
    ...sites,
    // The same website, but of someone else.
    foreign: { website: 'www.example.com', assignedUserId: null },
  });
  const label = word();

  const first = await open(await pageAs(user), 'Account');
  await filterWebsite(first.filters, 'www.example.com');
  await expect.poll(listed(first.list)).toEqual(names(records.match));
  await first.filters.save(label);
  await expect(first.filters.menuButton).toContainText(label);
  await expect.poll(() => savedFilterLabels(admin, user)).toEqual([label]);

  const page = await pageAs(user);
  const { list, filters } = await open(page, 'Account');
  await expect.poll(listed(list)).toEqual(names(records.match, records.other));
  await filters.openMenu();
  await filters.preset(label).click();
  await expect.poll(listed(list)).toEqual(names(records.match));
  await expect(filters.field('website').locator('input[data-name="website"]')).toHaveValue('www.example.com');

  await filters.openMenu();
  await filters.removeItem.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes', exact: true }).click();
  await expect.poll(listed(list)).toEqual(names(records.match, records.other));
  await expect.poll(() => savedFilterLabels(admin, user)).toEqual([]);
  await page.reload();
  await filters.openMenu();
  await expect(filters.preset('All')).toBeVisible();
  await expect(filters.preset(label)).toHaveCount(0);
});

test('LIST-10.2: a saved filter is shown to its own User only', async ({
  admin,
  pageAs,
  createRecord,
  createUser,
}) => {
  const [owner, other] = await Promise.all([
    ownerWithAccounts(createUser, createRecord, sites),
    ownerWithAccounts(createUser, createRecord, sites),
  ]);
  const label = word();

  const first = await open(await pageAs(owner.user), 'Account');
  await filterWebsite(first.filters, 'www.example.com');
  await first.filters.save(label);
  await expect(first.filters.menuButton).toContainText(label);
  // The other sessions must start after EspoCRM has stored it.
  await expect.poll(() => savedFilterLabels(admin, owner.user)).toEqual([label]);

  const second = await open(await pageAs(other.user), 'Account');
  await second.filters.openMenu();
  await expect(second.filters.preset('All')).toBeVisible();
  await expect(second.filters.preset(label)).toHaveCount(0);

  // The control: the owner still has it in a new session.
  const again = await open(await pageAs(owner.user), 'Account');
  await again.filters.openMenu();
  await expect(again.filters.preset(label)).toBeVisible();
});

test('LIST-10.4: a filter is offered for saving only with a field filter, and needs a name', async ({
  admin,
  pageAs,
  createRecord,
  createUser,
}) => {
  const { user, records } = await ownerWithAccounts(createUser, createRecord, sites);
  const page = await pageAs(user);
  const { list, filters } = await open(page, 'Account');

  await filters.openMenu();
  await expect(filters.preset('All')).toBeVisible();
  await expect(filters.saveItem).toBeHidden();
  await filters.openMenu();

  await filterWebsite(filters, 'www.example.com');
  await expect.poll(listed(list)).toEqual(names(records.match));
  await filters.save('');
  await expect(filters.saveDialog.locator('.has-error')).toBeVisible();
  expect(await savedFilterLabels(admin, user)).toEqual([]);

  // The control: with a name, the same dialog saves it.
  const label = word();
  await filters.saveDialog.locator('input[data-name="name"]').fill(label);
  await filters.saveDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => savedFilterLabels(admin, user)).toEqual([label]);
});

test('LIST-11.1: removing one filter keeps the others, and Reset brings back the default list', async ({
  pageAs,
  createRecord,
  createUser,
}) => {
  const { user, records } = await ownerWithAccounts(createUser, createRecord, {
    match: { website: 'www.example.com', type: 'Partner' },
    site: { website: 'www.example.com', type: 'Customer' },
    type: { website: 'www.example.org', type: 'Partner' },
    none: { website: 'www.example.org', type: 'Customer' },
  });
  const page = await pageAs(user);
  const { list, filters } = await open(page, 'Account');
  const all = Object.values(records);
  await expect.poll(listed(list)).toEqual(names(...all));
  await expect(filters.resetButton).toBeHidden();

  await filterWebsite(filters, 'www.example.com');
  await filters.add('type');
  const type = filters.field('type').locator('.input-container');
  await type.locator('.selectize-input').click();
  await type.locator('.option').getByText('Partner', { exact: true }).click();
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match));

  await filters.remove('website');
  await expect(filters.field('website')).toHaveCount(0);
  await filters.apply();
  await expect.poll(listed(list)).toEqual(names(records.match, records.type));

  await filters.resetButton.click();
  await expect.poll(listed(list)).toEqual(names(...all));
  await expect(filters.field('type')).toHaveCount(0);
  await page.reload();
  await expect.poll(listed(list)).toEqual(names(...all));
  await expect(filters.resetButton).toBeHidden();
});

test('LIST-11.2: Reset clears the search text and the order of the list', async ({
  pageAs,
  createRecord,
  createUser,
}) => {
  const [first, second] = [word(), word()];
  const { user, records } = await ownerWithAccounts(createUser, createRecord, {
    first: { name: `a ${first}` },
    second: { name: `b ${second}` },
  });
  const page = await pageAs(user);
  const { list, filters } = await open(page, 'Account');
  await expect.poll(listed(list)).toEqual(names(records.first, records.second));
  // The column that the list is sorted by has an arrow. The default order, by creation, has no column.
  const header = page.locator('th[data-name="name"]');
  const arrow = header.locator('.fas');
  await expect(arrow).toHaveCount(0);

  await header.locator('a.sort').click();
  await expect(arrow).toHaveCount(1);
  await expect(list.listedNames).toHaveText([records.first.name, records.second.name]);
  await list.search(records.first.name);
  await expect.poll(listed(list)).toEqual(names(records.first));

  await filters.resetButton.click();
  await expect.poll(listed(list)).toEqual(names(records.first, records.second));
  await expect(page.locator('input.text-filter')).toHaveValue('');
  await expect(arrow).toHaveCount(0);
});

test('LIST-11.3: choosing "All" takes away a saved filter', async ({ pageAs, createRecord, createUser }) => {
  const { user, records } = await ownerWithAccounts(createUser, createRecord, sites);
  const { list, filters } = await open(await pageAs(user), 'Account');
  const label = word();
  await filterWebsite(filters, 'www.example.com');
  await filters.save(label);
  await expect(filters.menuButton).toContainText(label);
  await expect.poll(listed(list)).toEqual(names(records.match));

  await filters.openMenu();
  await filters.preset('All').click();

  await expect.poll(listed(list)).toEqual(names(records.match, records.other));
  await expect(filters.field('website')).toHaveCount(0);
  await expect(filters.menuButton).not.toContainText(label);
});
