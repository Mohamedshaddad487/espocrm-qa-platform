import type { APIRequestContext } from '@playwright/test';
import { readJson } from '../../src/api';
import { expect, test } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { ListPage } from '../../src/pages/list-page';
import { TextFilter } from '../../src/pages/search';
import { readSettings } from '../../src/settings';
import { globalIds, idsOf, textSearch } from '../api/search-support';

test('LIST-01.6: with "contains" turned on, four characters are found in the middle of a name', async ({
  admin,
  apiAs,
  createRecord,
  shared,
}) => {
  const [start, inner] = [`zs${randomSuffix()}`, `mv${randomSuffix()}`];
  const visible = await createRecord('Account', { name: `${start} ${inner}`, teamsIds: [shared.teamAId] });
  const hidden = await createRecord('Account', { name: `${start} other ${inner}`, teamsIds: [shared.teamBId] });
  const among = [visible.id, hidden.id];
  const user = await apiAs('salespersonA');
  const found = (text: string) => textSearch(user, 'Account', text, among);

  expect(await found(inner.slice(0, 4))).toEqual([]);
  const data = { textFilterUseContainsForVarchar: true };
  await expect(await admin.put('Settings', { data })).toHaveStatus(200);
  expect(await readSettings(admin)).toMatchObject(data);

  expect(await found(inner.slice(0, 4))).toEqual([visible.id]);
  expect(await found(inner.slice(0, 3))).toEqual([]);
  // The control: three characters are still found at the start.
  expect(await found(start.slice(0, 3))).toEqual([visible.id]);
});

/** Whether full-text search is on for accounts. */
async function fullTextOn(admin: APIRequestContext): Promise<boolean> {
  const response = await admin.get('Metadata?key=entityDefs.Account.collection');
  return (await readJson<{ fullTextSearch?: boolean }>(response)).fullTextSearch === true;
}

/** EspoCRM builds the index only when it is rebuilt. */
async function rebuild(admin: APIRequestContext): Promise<void> {
  await expect(await admin.post('Admin/rebuild')).toHaveStatus(200);
}

const fullTextTest = test.extend<{ enableFullText: () => Promise<void> }>({
  enableFullText: [
    async ({ admin }, use) => {
      expect(await fullTextOn(admin), 'full-text search for accounts is off before the test').toBe(false);
      await use(async () => {
        const data = { name: 'Account', fullTextSearch: true };
        await expect(await admin.post('EntityManager/action/updateEntity', { data })).toHaveStatus(200);
        await rebuild(admin);
      });
      // Also after a failure. It takes away what the Entity Manager saved for accounts.
      const reset = await admin.post('EntityManager/action/resetToDefault', { data: { scope: 'Account' } });
      await expect(reset).toHaveStatus(200);
      await rebuild(admin);
      expect(await fullTextOn(admin)).toBe(false);
    },
    { timeout: 60_000 },
  ],
});

/** Words that only the accounts of one test hold. */
function words(): [string, string, string] {
  const suffix = randomSuffix();
  return [`alpha${suffix}`, `bravo${suffix}`, `delta${suffix}`];
}

fullTextTest('LIST-04.1: full-text search finds whole words anywhere in a name', async ({
  apiAs,
  createRecord,
  shared,
  enableFullText,
}) => {
  const [alpha, bravo] = words();
  const short = `j${randomSuffix().slice(0, 3)}`;
  const mail = `mail${randomSuffix()}`;
  const { id } = await createRecord('Account', {
    name: `${alpha} ${bravo} ${short}`,
    emailAddress: `${mail}@example.com`,
    teamsIds: [shared.teamAId],
  });
  const user = await apiAs('salespersonA');
  const found = (text: string) => textSearch(user, 'Account', text, [id]);
  expect(await found(bravo)).toEqual([]);

  await enableFullText();

  // A word of four characters is the shortest that EspoCRM's documentation promises.
  for (const text of [bravo, short, `${bravo.slice(0, 6)}*`, `${short.slice(0, 3)}*`, `ft:${bravo}`]) {
    expect(await found(text), text).toEqual([id]);
  }
  expect(await found(bravo.slice(0, 6))).toEqual([]);
  // The other fields are still searched, unless `ft:` asks for full-text search only.
  expect(await found(mail)).toEqual([id]);
  expect(await found(`ft:${mail}`)).toEqual([]);
});

fullTextTest('LIST-04.2: the operators +, - and quotes work in a list and in global search', async ({
  apiAs,
  createRecord,
  shared,
  enableFullText,
}) => {
  const [alpha, bravo, delta] = words();
  const teamsIds = [shared.teamAId];
  const both = await createRecord('Account', { name: `${alpha} ${bravo}`, teamsIds });
  const reversed = await createRecord('Account', { name: `${bravo} ${alpha}`, teamsIds });
  const without = await createRecord('Account', { name: `${alpha} ${delta}`, teamsIds });
  const among = [both.id, reversed.id, without.id];
  const user = await apiAs('salespersonA');
  await enableFullText();

  const cases: [string, { id: string }[]][] = [
    [`+${alpha} +${bravo}`, [both, reversed]],
    [`+${alpha} -${bravo}`, [without]],
    [`${bravo} ${delta}`, [both, reversed, without]],
    [`"${alpha} ${bravo}"`, [both]],
    [`"${bravo} ${delta}"`, []],
    [`-${bravo}`, []],
  ];
  for (const [text, records] of cases) {
    expect(await textSearch(user, 'Account', text, among), text).toEqual(idsOf(...records));
    expect(await globalIds(user, text), text).toEqual(idsOf(...records));
  }
});

fullTextTest('LIST-04.3: full-text search does not show a record that the User may not read', async ({
  api,
  apiAs,
  createRecord,
  shared,
  enableFullText,
}) => {
  const [alpha, bravo] = words();
  const visible = await createRecord('Account', { name: `${alpha} ${bravo}`, teamsIds: [shared.teamAId] });
  const hidden = await createRecord('Account', { name: `${alpha} ${bravo} other`, teamsIds: [shared.teamBId] });
  const among = [visible.id, hidden.id];
  const user = await apiAs('salespersonA');
  await enableFullText();

  for (const text of [bravo, `+${alpha} +${bravo}`, `"${alpha} ${bravo}"`, `ft:${alpha}`, `${alpha.slice(0, 8)}*`]) {
    expect(await textSearch(user, 'Account', text, among), text).toEqual([visible.id]);
    expect(await globalIds(user, text), text).toEqual([visible.id]);
    expect(await textSearch(api, 'Account', text, among), text).toEqual(idsOf(visible, hidden));
  }
});

fullTextTest('LIST-04.4: the operators work in the search box of a list', async ({
  pageAs,
  createRecord,
  shared,
  enableFullText,
}) => {
  const [alpha, bravo, delta] = words();
  await createRecord('Account', { name: `${alpha} ${bravo}`, teamsIds: [shared.teamAId] });
  const without = await createRecord('Account', { name: `${alpha} ${delta}`, teamsIds: [shared.teamAId] });
  await createRecord('Account', { name: `${alpha} ${delta} other`, teamsIds: [shared.teamBId] });
  await enableFullText();
  const page = await pageAs('salespersonA');
  const list = new ListPage(page, 'Account');

  await list.goto();
  await new TextFilter(page).search(`+${alpha} -${bravo}`);

  await expect(list.listedNames).toHaveText([without.name]);
});

fullTextTest('LIST-04.5: a regular User cannot turn on full-text search or rebuild', async ({
  admin,
  apiAs,
  createRecord,
  shared,
  enableFullText,
}) => {
  const [alpha, bravo] = words();
  const { id } = await createRecord('Account', { name: `${alpha} ${bravo}`, teamsIds: [shared.teamAId] });
  const user = await apiAs('salesManagerA');

  const data = { name: 'Account', fullTextSearch: true };
  await expect(await user.post('EntityManager/action/updateEntity', { data })).toHaveStatus(403);
  await expect(await user.post('Admin/rebuild')).toHaveStatus(403);
  expect(await fullTextOn(admin)).toBe(false);
  expect(await textSearch(user, 'Account', bravo, [id])).toEqual([]);

  // The control: the same change by the administrator.
  await enableFullText();
  expect(await fullTextOn(admin)).toBe(true);
  expect(await textSearch(user, 'Account', bravo, [id])).toEqual([id]);
});
