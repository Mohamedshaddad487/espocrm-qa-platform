import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { ListPage } from '../../src/pages/list-page';
import { GlobalSearch, TextFilter } from '../../src/pages/search';
import { test as adminTest } from '../../src/temporary-admins';
import { phones } from '../api/rest-support';

/** A word that only the records of one test hold. */
const word = () => `zs${randomSuffix()}`;

test('LIST-01.5: the search box of a list shows only the records that the User may read', { tag: '@critical' }, async ({
  pageAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const visible = await createRecord('Account', { name: `${token} own`, teamsIds: [shared.teamAId] });
  await createRecord('Account', { name: `${token} other`, teamsIds: [shared.teamBId] });
  await createRecord('Account', { name: word(), teamsIds: [shared.teamAId] });
  const page = await pageAs('salespersonA');
  const list = new ListPage(page, 'Account');

  await list.goto();
  await list.search(token);
  await expect(list.listedNames).toHaveText([visible.name]);
});

test('LIST-02.7: global search in the top bar shows the type and status of each record', { tag: '@critical' }, async ({
  pageAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const account = await createRecord('Account', { name: `${token} account`, teamsIds });
  const lead = await createRecord('Lead', { firstName: token, lastName: 'Person', status: 'In Process', teamsIds });
  const opportunity = await createRecord('Opportunity', { name: `${token} deal`, stage: 'Proposal', teamsIds });
  await createRecord('Lead', { firstName: token, teamsIds: [shared.teamBId] });
  const page = await pageAs('salespersonA');
  const search = new GlobalSearch(page);

  await page.goto('/');
  await search.search(token);

  await expect(search.result(account.id)).toContainText('Account');
  await expect(search.result(lead.id)).toContainText(lead.name);
  await expect(search.result(lead.id)).toContainText('Lead');
  await expect(search.result(lead.id)).toContainText('In Process');
  await expect(search.result(opportunity.id)).toContainText('Opportunity');
  await expect(search.result(opportunity.id)).toContainText('Proposal');
  // Three records of the User's own team, and not the lead of the other team.
  await expect(search.results).toHaveCount(3);
});

test('LIST-02.8: global search in the top bar needs at least two characters', async ({ pageAs }) => {
  const page = await pageAs('salespersonA');
  const search = new GlobalSearch(page);
  const searched: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/GlobalSearch')) searched.push(url.searchParams.get('q') ?? '');
  });
  await page.goto('/');

  await search.search('z');
  await search.search(' z ');
  await search.search('zz');

  await expect(search.panel).toBeVisible();
  await expect.poll(() => searched).toEqual(['zz']);
});

test('LIST-03.1: typing suggests a screen, and choosing it opens the screen', async ({ pageAs }) => {
  const page = await pageAs('salespersonA');
  const search = new GlobalSearch(page);
  await page.goto('/');

  // One character is enough, and capitals do not matter.
  await search.type('a');
  await expect(search.suggestions.filter({ hasText: 'Accounts' })).toBeVisible();
  await search.type('ACC');
  await expect(search.suggestions).toHaveText(['Accounts']);

  await search.suggestions.getByText('Accounts').click();
  await expect(page).toHaveURL(/#Account$/);
});

test('LIST-03.2: the middle of a name suggests nothing', async ({ pageAs }) => {
  const page = await pageAs('salespersonA');
  const search = new GlobalSearch(page);
  await page.goto('/');

  await search.type('Acc');
  await expect(search.suggestions).toHaveText(['Accounts']);
  await search.type('ccounts');
  await expect(search.suggestions.filter({ visible: true })).toHaveCount(0);
});

test('LIST-03.3: only screens that the User may open are suggested', { tag: '@critical' }, async ({ pageAs, createUser }) => {
  const reader = await createUser({ rolesIds: [extraRoleId('accountReader')] });
  const search = new GlobalSearch(await pageAs(reader));
  const salesperson = await pageAs('salespersonA');
  const control = new GlobalSearch(salesperson);
  await salesperson.goto('/');

  await control.type('Cont');
  await expect(control.suggestions).toHaveText(['Contacts']);

  await search.type('Acc');
  await expect(search.suggestions).toHaveText(['Accounts']);
  await search.type('Cont');
  await expect(search.suggestions.filter({ visible: true })).toHaveCount(0);
});

adminTest('LIST-03.4: administration screens are suggested to an administrator only', { tag: '@critical' }, async ({
  pageAs,
  createAdmin,
}) => {
  const search = new GlobalSearch(await pageAs(await createAdmin()));
  const salesperson = await pageAs('salespersonA');
  const other = new GlobalSearch(salesperson);
  await salesperson.goto('/');

  // A screen is also found by the start of its second word.
  await search.type('Manag');
  await expect(search.suggestions.filter({ hasText: 'Entity Manager' })).toBeVisible();

  await other.type('Acc');
  await expect(other.suggestions).toHaveText(['Accounts']);
  await other.type('Manag');
  await expect(other.suggestions.filter({ visible: true })).toHaveCount(0);
});

test('LIST-05.5: a formatted number typed into the search box of a list finds the contact', { tag: '@critical' }, async ({
  pageAs,
  createRecord,
  shared,
}) => {
  const number = uniquePhoneNumber();
  const data = phones([number, 'Mobile']);
  const visible = await createRecord('Contact', { ...data, teamsIds: [shared.teamAId] });
  await createRecord('Contact', { ...data, teamsIds: [shared.teamBId] });
  await createRecord('Contact', { ...phones([uniquePhoneNumber(), 'Mobile']), teamsIds: [shared.teamAId] });
  const page = await pageAs('salespersonA');
  const list = new ListPage(page, 'Contact');

  await list.goto();
  await new TextFilter(page).search(`(${number.slice(2, 5)}) ${number.slice(5, 8)}-${number.slice(8)}`);
  await expect(list.listedNames).toHaveText([visible.name]);
});

/** A new User with a session of its own. */
const historyTest = test.extend<{ history: TextFilter }>({
  history: async ({ createUser, pageAs }, use) => {
    const page = await pageAs(await createUser({ rolesIds: [extraRoleId('accountAndContactReader')] }));
    await page.goto('/#Account');
    await use(new TextFilter(page));
  },
});

historyTest('LIST-06.1: earlier searches of the same list are suggested, the newest first', async ({ history }) => {
  const page = history.input.page();
  await history.search('alpha one');
  await history.search('alpha two');

  await history.type('ALP');
  await expect(history.suggestions).toHaveText(['alpha two', 'alpha one']);

  // Choosing one puts it into the box, and Enter runs it.
  await history.suggestions.getByText('alpha one').click();
  await expect(history.input).toHaveValue('alpha one');

  // The history survives a reload, and another list has its own.
  await page.reload();
  await history.type('alpha');
  await expect(history.suggestions).toHaveCount(2);
  await page.goto('/#Contact');
  // The search box of the account list stays on the screen until the contact list is drawn.
  await expect(page.locator('.page-header')).toContainText('Contacts');
  await history.search('beta');
  await history.type('alpha');
  await expect(history.suggestions.filter({ visible: true })).toHaveCount(0);
  await history.type('bet');
  await expect(history.suggestions).toHaveText(['beta']);
});

historyTest('LIST-06.2: a text that does not start an earlier search gets no suggestion', async ({ history }) => {
  await history.search('alpha one');

  await history.type('one');
  await expect(history.suggestions.filter({ visible: true })).toHaveCount(0);
  await history.type('alpha');
  await expect(history.suggestions).toHaveText(['alpha one']);
});

historyTest('LIST-06.3: at most seven earlier searches are suggested', async ({ history }) => {
  const searches = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `gamma ${i}`);
  for (const text of searches.slice(0, 7)) await history.search(text);
  await history.type('gamma');
  await expect(history.suggestions).toHaveText(searches.slice(0, 7).reverse());

  await history.search('gamma 8');
  await history.type('gamma');
  await expect(history.suggestions).toHaveText(searches.slice(1).reverse());
});

historyTest('LIST-06.4: a suggestion can be removed from the history', async ({ history }) => {
  await history.search('delta one');
  await history.search('delta two');

  await history.type('delta');
  await history.removeButton('delta one').click();
  await history.input.page().reload();
  await history.type('delta');
  await expect(history.suggestions).toHaveText(['delta two']);
});

historyTest('LIST-06.5: the history can be turned off in the Preferences', async ({ history }) => {
  const page = history.input.page();
  const checkbox = page.locator('input[data-name="textSearchStoringDisabled"]');
  const setDisabled = async (disabled: boolean) => {
    await page.goto('/#Preferences');
    await page.getByRole('button', { name: 'General' }).click();
    await checkbox.setChecked(disabled);
    // The page stays on the form, so wait for the answer of EspoCRM.
    const saved = page.waitForResponse(
      (response) => response.url().includes('/Preferences/') && response.request().method() === 'PUT',
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    expect((await saved).status()).toBe(200);
    await page.goto('/#Account');
    await page.reload();
  };
  await history.search('kept one');

  await setDisabled(true);
  await history.search('kept two');
  await history.type('kept');
  await expect(history.suggestions.filter({ visible: true })).toHaveCount(0);

  // Turned on again: the search from before is still there, the one made while it was off is not.
  await setDisabled(false);
  await history.type('kept');
  await expect(history.suggestions).toHaveText(['kept one']);
});
