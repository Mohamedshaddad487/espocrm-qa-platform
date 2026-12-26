import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { germanNumber, britishNumber } from '../../src/search-data';
import { phones, read } from './rest-support';
import { globalIds, globalSearch, idsOf, textSearch } from './search-support';

/** A word that only the records of one test hold. */
const word = () => `zs${randomSuffix()}`;

test('LIST-01.1: the text filter finds a record by the start of its name, email address or account name', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const [first, last, company, mail] = [word(), word(), word(), word()];
  const teamsIds = [shared.teamAId];
  const lead = await createRecord('Lead', {
    firstName: first,
    lastName: last,
    accountName: company,
    emailAddress: `${mail}@example.com`,
    teamsIds,
  });
  const user = await apiAs('salespersonA');

  for (const text of [first, last, `${first} ${last}`, `${last} ${first}`, company, mail, first.toUpperCase()]) {
    expect(await textSearch(user, 'Lead', text, [lead.id]), text).toEqual([lead.id]);
  }
});

test('LIST-01.2: the wildcard finds text in the middle and at the end', async ({ apiAs, createRecord, shared }) => {
  const [start, middle, end] = [word(), word(), word()];
  const { id } = await createRecord('Account', { name: `${start} ${middle} ${end}`, teamsIds: [shared.teamAId] });
  const user = await apiAs('salespersonA');

  for (const text of [`*${middle}*`, `*${end}`, `${start}*${end}`]) {
    expect(await textSearch(user, 'Account', text, [id]), text).toEqual([id]);
  }
  // Without the wildcard the name must start with the text.
  for (const text of [middle, end]) expect(await textSearch(user, 'Account', text, [id]), text).toEqual([]);
  // The wildcard at the end adds nothing, and does not stand for text before the word.
  expect(await textSearch(user, 'Account', `${end}*`, [id])).toEqual([]);
});

test('LIST-01.3: the text filter searches only the configured fields', async ({ apiAs, createRecord, shared }) => {
  const [inName, inWebsite, inDescription] = [word(), word(), word()];
  const { id } = await createRecord('Account', {
    name: inName,
    website: `${inWebsite}.example.com`,
    description: inDescription,
    teamsIds: [shared.teamAId],
  });
  const user = await apiAs('salespersonA');

  expect(await textSearch(user, 'Account', inName, [id])).toEqual([id]);
  expect(await textSearch(user, 'Account', inWebsite, [id])).toEqual([]);
  expect(await textSearch(user, 'Account', inDescription, [id])).toEqual([]);
});

test('LIST-01.4: the text filter does not show a record that the User may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const visible = await createRecord('Account', { name: `${token} A`, teamsIds: [shared.teamAId] });
  const hidden = await createRecord('Account', { name: `${token} B`, teamsIds: [shared.teamBId] });
  const among = [visible.id, hidden.id];

  // The control in the same query: the record of the User's own team is found.
  const user = await apiAs('salespersonA');
  for (const text of [token, `*${token.slice(2)}*`]) {
    expect(await textSearch(user, 'Account', text, among), text).toEqual([visible.id]);
  }
  // Naming the hidden record does not show it either.
  expect(await textSearch(user, 'Account', `${token} B`, among)).toEqual([]);
  expect(await textSearch(api, 'Account', `${token} B`, among)).toEqual([hidden.id]);
  expect(await textSearch(api, 'Account', token, among)).toEqual(idsOf(visible, hidden));
});

test('LIST-02.1: global search finds several record types and shows their type and status', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const account = await createRecord('Account', { name: `${token} account`, teamsIds });
  const contact = await createRecord('Contact', { firstName: token, teamsIds });
  const lead = await createRecord('Lead', { firstName: token, status: 'In Process', teamsIds });
  const opportunity = await createRecord('Opportunity', { name: `${token} deal`, stage: 'Proposal', teamsIds });

  const list = await globalSearch(await apiAs('salespersonA'), token);

  expect(list.map(({ id }) => id).sort()).toEqual(idsOf(account, contact, lead, opportunity));
  const byType = Object.fromEntries(list.map((record) => [record._scope, record]));
  expect(byType.Account?.id).toBe(account.id);
  expect(byType.Contact?.id).toBe(contact.id);
  expect(byType.Lead).toMatchObject({ id: lead.id, status: 'In Process' });
  expect(byType.Opportunity).toMatchObject({ id: opportunity.id, stage: 'Proposal' });
});

test('LIST-02.2: global search searches only the configured record types', async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const account = await createRecord('Account', { name: `${token} account`, teamsIds: [shared.teamAId] });
  // A case is not in the global search, although its own list finds it.
  const issue = await createRecord('Case', { name: `${token} case`, teamsIds: [shared.teamAId] });
  expect(await textSearch(api, 'Case', token, [issue.id])).toEqual([issue.id]);

  expect(await globalIds(api, token)).toEqual([account.id]);
  expect(await globalIds(await apiAs('salespersonA'), token)).toEqual([account.id]);
});

test('LIST-02.3: global search does not show records that the User may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const create = (teamId: string, team: string) => {
    const teamsIds = [teamId];
    return Promise.all([
      // Account names differ, or EspoCRM refuses the second one as a duplicate.
      createRecord('Account', { name: `${token} account ${team}`, teamsIds }),
      createRecord('Contact', { firstName: token, teamsIds }),
      createRecord('Lead', { firstName: token, teamsIds }),
      createRecord('Opportunity', { name: `${token} deal ${team}`, teamsIds }),
    ]);
  };
  const visible = await create(shared.teamAId, 'A');
  const hidden = await create(shared.teamBId, 'B');

  // The control in the same query: the records of the User's own team are found.
  expect(await globalIds(await apiAs('salespersonA'), token)).toEqual(idsOf(...visible));
  expect(await globalIds(api, token)).toEqual(idsOf(...visible, ...hidden));
});

test('LIST-02.4: global search leaves out a record type that the User may not read at all', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  createUser,
}) => {
  const token = word();
  const account = await createRecord('Account', { name: `${token} account` });
  const contact = await createRecord('Contact', { firstName: token });
  const user = await createUser({ rolesIds: [extraRoleId('accountReader')] });

  expect(await globalIds(await apiAs(user), token)).toEqual([account.id]);
  expect(await globalIds(api, token)).toEqual(idsOf(account, contact));
});

test('LIST-02.5: global search refuses a request without a search text', async ({ apiAs, createRecord, shared }) => {
  const token = word();
  const { id } = await createRecord('Account', { name: token, teamsIds: [shared.teamAId] });
  const user = await apiAs('salespersonA');

  await expect(await user.get('GlobalSearch')).toHaveStatus(400);
  await expect(await user.get('GlobalSearch?q=')).toHaveStatus(400);
  expect(await globalIds(user, token)).toEqual([id]);
});

test('LIST-02.6: global search returns at most 200 records in one request', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  await createRecord('Account', { name: `${token} one`, teamsIds });
  await createRecord('Account', { name: `${token} two`, teamsIds });
  const user = await apiAs('salespersonA');
  const path = `GlobalSearch?q=${token}&maxSize=`;

  expect((await read<{ list: unknown[] }>(user, `${path}1`)).list).toHaveLength(1);
  expect((await read<{ list: unknown[] }>(user, `${path}200`)).list).toHaveLength(2);
  await expect(await user.get(`${path}201`)).toHaveStatus(403);
});

test('LIST-05.1: a phone number is found with or without a preferred country code', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const american = uniquePhoneNumber();
  const german = germanNumber();
  const teamsIds = [shared.teamAId];
  const first = await createRecord('Contact', { ...phones([american, 'Mobile']), teamsIds });
  const second = await createRecord('Contact', { ...phones([german, 'Mobile']), teamsIds });
  const among = [first.id, second.id];
  const user = await apiAs('salespersonA');
  const national = american.slice(2);
  const formatted = `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;

  for (const text of [american, american.slice(1), national, formatted]) {
    expect(await textSearch(user, 'Contact', text, among), text).toEqual([first.id]);
    expect(await globalIds(user, text), text).toEqual([first.id]);
  }
  for (const text of [german, german.slice(1), german.slice(3)]) {
    expect(await textSearch(user, 'Contact', text, among), text).toEqual([second.id]);
    expect(await globalIds(user, text), text).toEqual([second.id]);
  }
});

test('LIST-05.2: a country code that is not preferred, or a plus without a code, is not filled in', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const british = britishNumber();
  const american = uniquePhoneNumber();
  const teamsIds = [shared.teamAId];
  const first = await createRecord('Contact', { ...phones([british, 'Mobile']), teamsIds });
  const second = await createRecord('Contact', { ...phones([american, 'Mobile']), teamsIds });
  const among = [first.id, second.id];
  const user = await apiAs('salespersonA');

  expect(await textSearch(user, 'Contact', british.slice(1), among)).toEqual([first.id]);
  expect(await textSearch(user, 'Contact', british.slice(3), among)).toEqual([]);
  expect(await textSearch(user, 'Contact', american.slice(2), among)).toEqual([second.id]);
  // With the plus, the digits must start with the country code.
  expect(await textSearch(user, 'Contact', `+${american.slice(2)}`, among)).toEqual([]);
});

test('LIST-05.3: a part of a number is found from its start, and elsewhere with the wildcard', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const number = uniquePhoneNumber();
  const { id } = await createRecord('Contact', { ...phones([number, 'Mobile']), teamsIds: [shared.teamAId] });
  const user = await apiAs('salespersonA');
  const end = number.slice(5);

  expect(await textSearch(user, 'Contact', number.slice(2, -1), [id])).toEqual([id]);
  expect(await textSearch(user, 'Contact', end, [id])).toEqual([]);
  expect(await textSearch(user, 'Contact', `*${end}`, [id])).toEqual([id]);
  // A text with a letter is not taken as a phone number.
  expect(await textSearch(user, 'Contact', `x${number.slice(2)}`, [id])).toEqual([]);
});

test('LIST-05.4: a number search does not show a record that the User may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const number = uniquePhoneNumber();
  const data = phones([number, 'Mobile']);
  const visible = await createRecord('Contact', { ...data, teamsIds: [shared.teamAId] });
  const hidden = await createRecord('Contact', { ...data, teamsIds: [shared.teamBId] });
  const among = [visible.id, hidden.id];
  const user = await apiAs('salespersonA');

  // Both hold the number, so the record of the User's own team is the control in the same query.
  expect(await textSearch(user, 'Contact', number.slice(2), among)).toEqual([visible.id]);
  expect(await globalIds(user, number.slice(2))).toEqual([visible.id]);
  expect(await textSearch(api, 'Contact', number.slice(2), among)).toEqual(idsOf(visible, hidden));
});
