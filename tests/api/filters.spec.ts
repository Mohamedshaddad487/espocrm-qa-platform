import { createRecord as createAs } from '../../src/api';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { createSet, matching, search, type Condition } from './filter-support';
import { read, type Page } from './rest-support';

/** A word that only the records of one test hold. */
const word = () => `zf${randomSuffix()}`;

const is = (type: string, attribute: string, value?: unknown): Condition => ({ type, attribute, value });

test('LIST-07.1: equality operators on a text field', async ({ apiAs, createRecord, shared }) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    one: { sicCode: `${token}-one`, teamsIds },
    two: { sicCode: `${token}-two`, teamsIds },
    three: { sicCode: `${token}-three`, teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (...where: Condition[]) => matching(user, 'Account', records, { where });

  expect(await found(is('equals', 'sicCode', `${token}-one`))).toEqual(['one']);
  expect(await found(is('notEquals', 'sicCode', `${token}-one`))).toEqual(['three', 'two']);
  expect(await found(is('in', 'sicCode', [`${token}-one`, `${token}-two`]))).toEqual(['one', 'two']);
  expect(await found(is('notIn', 'sicCode', [`${token}-one`, `${token}-two`]))).toEqual(['three']);
  // The whole value must be the same, and capitals do not count.
  expect(await found(is('equals', 'sicCode', token))).toEqual([]);
  expect(await found(is('equals', 'sicCode', `${token}-ONE`.toUpperCase()))).toEqual(['one']);
});

test('LIST-07.2: text pattern operators on a text field', async ({ apiAs, createRecord, shared }) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    start: { sicCode: `${token}-middle`, teamsIds },
    end: { sicCode: `middle-${token}`, teamsIds },
    none: { sicCode: 'unrelated', teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (type: string, value: string) =>
    matching(user, 'Account', records, { where: [is(type, 'sicCode', value)] });

  expect(await found('startsWith', token)).toEqual(['start']);
  expect(await found('endsWith', token)).toEqual(['end']);
  expect(await found('contains', token)).toEqual(['end', 'start']);
  expect(await found('notContains', token)).toEqual(['none']);
  expect(await found('like', `${token}%`)).toEqual(['start']);
  expect(await found('notLike', `${token}%`)).toEqual(['end', 'none']);
});

test('LIST-07.3: empty and not empty on a text field', async ({ apiAs, createRecord, shared }) => {
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    filled: { sicCode: word(), teamsIds },
    missing: { sicCode: null, teamsIds },
    blank: { sicCode: '', teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (where: Condition) => matching(user, 'Account', records, { where: [where] });

  // The same conditions as the list view sends for "Is Empty" and "Is Not Empty".
  const empty = { type: 'or', value: [is('isNull', 'sicCode'), is('equals', 'sicCode', '')] };
  const filled = { type: 'and', value: [is('isNotNull', 'sicCode'), is('notEquals', 'sicCode', '')] };
  // EspoCRM stores an empty text as no value, so the two records are alike here.
  expect(await read(user, `Account/${records.blank.id}`)).toMatchObject({ sicCode: null });
  expect(await read(user, `Account/${records.missing.id}`)).toMatchObject({ sicCode: null });
  expect(await found(empty)).toEqual(['blank', 'missing']);
  expect(await found(filled)).toEqual(['filled']);
});

test('LIST-07.4: comparison operators on a number field, at the value and one past it', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Opportunity', {
    below: { probability: 39, teamsIds },
    at: { probability: 40, teamsIds },
    above: { probability: 41, teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (type: string) => matching(user, 'Opportunity', records, { where: [is(type, 'probability', 40)] });

  expect(await found('equals')).toEqual(['at']);
  expect(await found('notEquals')).toEqual(['above', 'below']);
  expect(await found('greaterThan')).toEqual(['above']);
  expect(await found('greaterThanOrEquals')).toEqual(['above', 'at']);
  expect(await found('lessThan')).toEqual(['below']);
  expect(await found('lessThanOrEquals')).toEqual(['at', 'below']);
});

test('LIST-07.5: a range of a number includes both ends, and an amount can be empty', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Lead', {
    before: { opportunityAmount: 99, teamsIds },
    from: { opportunityAmount: 100, teamsIds },
    to: { opportunityAmount: 200, teamsIds },
    after: { opportunityAmount: 201, teamsIds },
    empty: { teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (where: Condition) => matching(user, 'Lead', records, { where: [where] });

  expect(await found(is('between', 'opportunityAmount', [100, 200]))).toEqual(['from', 'to']);
  expect(await found(is('between', 'opportunityAmount', [200, 100]))).toEqual([]);
  expect(await found(is('isNull', 'opportunityAmount'))).toEqual(['empty']);
  expect(await found(is('isNotNull', 'opportunityAmount'))).toEqual(['after', 'before', 'from', 'to']);
});

test('LIST-07.6: any of, none of and empty on an enum field', async ({ apiAs, createRecord, shared }) => {
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    customer: { type: 'Customer', teamsIds },
    partner: { type: 'Partner', teamsIds },
    reseller: { type: 'Reseller', teamsIds },
    empty: { type: '', teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (where: Condition) => matching(user, 'Account', records, { where: [where] });
  const list = ['Customer', 'Partner'];

  expect(await found(is('in', 'type', list))).toEqual(['customer', 'partner']);
  // The list view sends "None Of" so that records without a value are included.
  const noneOf = { type: 'or', value: [is('notIn', 'type', list), is('isNull', 'type')] };
  expect(await found(noneOf)).toEqual(['empty', 'reseller']);
  const empty = { type: 'or', value: [is('isNull', 'type'), is('equals', 'type', '')] };
  expect(await found(empty)).toEqual(['empty']);
});

test('LIST-07.7: operators on a link field', async ({ apiAs, createRecord, shared }) => {
  const teamsIds = [shared.teamAId];
  const [first, second, third] = await Promise.all(
    [1, 2, 3].map(() => createRecord('Account', { teamsIds })),
  );
  const records = await createSet(createRecord, 'Opportunity', {
    first: { accountId: first!.id, teamsIds },
    second: { accountId: second!.id, teamsIds },
    third: { accountId: third!.id, teamsIds },
    empty: { teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (type: string, value?: unknown) =>
    matching(user, 'Opportunity', records, { where: [is(type, 'accountId', value)] });

  expect(await found('equals', first!.id)).toEqual(['first']);
  expect(await found('notEquals', first!.id)).toEqual(['second', 'third']);
  expect(await found('in', [first!.id, second!.id])).toEqual(['first', 'second']);
  expect(await found('notIn', [first!.id, second!.id])).toEqual(['third']);
  expect(await found('isNull')).toEqual(['empty']);
  expect(await found('isNotNull')).toEqual(['first', 'second', 'third']);
});

test('LIST-07.8: yes and no on a boolean field', async ({ apiAs, createRecord, shared }) => {
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Lead', {
    yes: { doNotCall: true, teamsIds },
    no: { doNotCall: false, teamsIds },
    unset: { teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (type: string) => matching(user, 'Lead', records, { where: [is(type, 'doNotCall')] });

  expect(await found('isTrue')).toEqual(['yes']);
  expect(await found('isFalse')).toEqual(['no', 'unset']);
});

test('LIST-07.9: operators on a field with several linked records', async ({ apiAs, createRecord, shared }) => {
  const teamsIds = [shared.teamAId];
  const [first, second] = await Promise.all([1, 2].map(() => createRecord('Account', { teamsIds })));
  const records = await createSet(createRecord, 'Contact', {
    both: { accountsIds: [first!.id, second!.id], teamsIds },
    first: { accountsIds: [first!.id], teamsIds },
    second: { accountsIds: [second!.id], teamsIds },
    empty: { teamsIds },
  });
  const user = await apiAs('salespersonA');
  const found = (type: string, value?: unknown) =>
    matching(user, 'Contact', records, { where: [is(type, 'accounts', value)] });

  expect(await found('linkedWith', [first!.id])).toEqual(['both', 'first']);
  expect(await found('linkedWith', [first!.id, second!.id])).toEqual(['both', 'first', 'second']);
  expect(await found('linkedWithAll', [first!.id, second!.id])).toEqual(['both']);
  expect(await found('notLinkedWith', [first!.id])).toEqual(['empty', 'second']);
  expect(await found('isLinked')).toEqual(['both', 'first', 'second']);
  expect(await found('isNotLinked')).toEqual(['empty']);
});

test('LIST-07.10: operators on a field with a list of values', async ({ admin, apiAs, createUser, uniqueName }) => {
  // The positions of a team are the only list of values that a new instance lets a regular User filter by.
  const [sales, support] = [word(), word()];
  const team = async (positionList: string[]) =>
    createAs(admin, 'Team', { name: uniqueName('Team'), positionList });
  const teams = {
    both: await team([sales, support]),
    sales: await team([sales]),
    support: await team([support]),
    empty: await team([]),
  };
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('userAndTeamReader')] }));
  const found = (type: string, value?: unknown) =>
    matching(user, 'Team', teams, { where: [is(type, 'positionList', value)] });

  expect(await found('arrayAnyOf', [sales])).toEqual(['both', 'sales']);
  expect(await found('arrayAnyOf', [sales, support])).toEqual(['both', 'sales', 'support']);
  expect(await found('arrayAllOf', [sales, support])).toEqual(['both']);
  expect(await found('arrayNoneOf', [sales])).toEqual(['empty', 'support']);
  expect(await found('arrayIsEmpty')).toEqual(['empty']);
  expect(await found('arrayIsNotEmpty')).toEqual(['both', 'sales', 'support']);
});

test('LIST-07.11: a condition with a wrong operator or value is refused', async ({ apiAs, createRecord, shared }) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    one: { sicCode: token, teamsIds },
    other: { sicCode: word(), teamsIds },
  });
  const user = await apiAs('salespersonA');
  const refused = [
    is('sameAs', 'sicCode', token),
    is('equals', 'noSuchField', token),
    is('in', 'sicCode', token),
    is('between', 'sicCode', [token]),
  ];

  for (const condition of refused) {
    await expect(await search(user, 'Account', { where: [condition] }), condition.type).toHaveStatus(400);
  }
  // The controls differ only in the fault.
  for (const condition of [is('equals', 'sicCode', token), is('in', 'sicCode', [token]), is('between', 'sicCode', [token, token])]) {
    expect(await matching(user, 'Account', records, { where: [condition] }), condition.type).toEqual(['one']);
  }
});

test('LIST-07.12: a filter does not show a record that the User may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const data = { sicCode: token, type: 'Customer' };
  const records = await createSet(createRecord, 'Account', {
    own: { ...data, teamsIds: [shared.teamAId] },
    other: { ...data, teamsIds: [shared.teamBId] },
    unmatched: { sicCode: word(), teamsIds: [shared.teamAId] },
  });
  const where = [is('equals', 'sicCode', token), is('in', 'type', ['Customer'])];

  expect(await matching(await apiAs('salespersonA'), 'Account', records, { where })).toEqual(['own']);
  expect(await matching(api, 'Account', records, { where })).toEqual(['other', 'own']);
});

test('LIST-07.13: a User cannot filter by a field that they may not read', { tag: '@critical' }, async ({
  apiAs,
  createRecord,
  createUser,
}) => {
  const token = word();
  const records = await createSet(createRecord, 'Account', { match: { sicCode: token }, other: { sicCode: word() } });
  const [hidden, reader] = await Promise.all(
    (['noSicCode', 'accountEditor'] as const).map((role) => createUser({ rolesIds: [extraRoleId(role)] })),
  );
  const where = [is('equals', 'sicCode', token)];

  const response = await search(await apiAs(hidden!), 'Account', { where });
  await expect(response).toHaveStatus(400);
  expect(response.headers()['x-status-reason']).toBe("Forbidden attribute 'sicCode' in where.");
  // The control: the same request of a User who may read the field.
  expect(await matching(await apiAs(reader!), 'Account', records, { where })).toEqual(['match']);
});

test('LIST-07.14: a User cannot filter by a linked record that they may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const teamsIds = [shared.teamAId];
  const [own, other] = await Promise.all(
    [shared.teamAId, shared.teamBId].map((teamId) => createRecord('Account', { teamsIds: [teamId] })),
  );
  const records = await createSet(createRecord, 'Contact', {
    own: { accountsIds: [own!.id], teamsIds },
    other: { accountsIds: [other!.id], teamsIds },
  });
  const user = await apiAs('salespersonA');
  const where = [is('linkedWith', 'accounts', [other!.id])];

  const response = await search(user, 'Contact', { where });
  await expect(response).toHaveStatus(400);
  expect(response.headers()['x-status-reason']).toBe(`No access to 'Account' \`${other!.id}\`.`);
  // The controls: the same filter by someone who may read the account, and by a readable account.
  expect(await matching(api, 'Contact', records, { where })).toEqual(['other']);
  expect(await matching(user, 'Contact', records, { where: [is('linkedWith', 'accounts', [own!.id])] })).toEqual(['own']);
});

test('LIST-07.15: the API refuses filters by fields of linked records, expressions and sub-queries', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const account = await createRecord('Account', { sicCode: token, teamsIds });
  const records = await createSet(createRecord, 'Contact', {
    linked: { accountId: account.id, teamsIds },
    other: { teamsIds },
  });
  const user = await apiAs('salespersonA');
  const refused: [Condition, string][] = [
    [is('equals', 'account.sicCode', token), 'Complex expressions are forbidden in where.'],
    [is('expression', 'IS_NOT_NULL:(accountId)'), 'Complex expressions are forbidden in where.'],
    [{ type: 'subQueryIn', value: [is('equals', 'accountId', account.id)] }, 'Sub-queries are forbidden in where.'],
    [{ type: 'not', value: [is('isNull', 'accountId')] }, 'Sub-queries are forbidden in where.'],
  ];

  // Also for the administrator, so no role can allow it.
  for (const client of [user, admin]) {
    for (const [condition, reason] of refused) {
      const response = await search(client, 'Contact', { where: [condition] });
      await expect(response, condition.type).toHaveStatus(400);
      expect(response.headers()['x-status-reason'], condition.type).toBe(reason);
    }
  }
  // The control: a plain condition on the link finds the contact.
  expect(await matching(user, 'Contact', records, { where: [is('equals', 'accountId', account.id)] })).toEqual(['linked']);
});

test('LIST-09.1: all field filters must match', async ({ apiAs, createRecord, shared }) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    all: { sicCode: token, type: 'Customer', industry: 'Banking', teamsIds },
    noCode: { sicCode: 'other', type: 'Customer', industry: 'Banking', teamsIds },
    noType: { sicCode: token, type: 'Partner', industry: 'Banking', teamsIds },
    noIndustry: { sicCode: token, type: 'Customer', industry: 'Energy', teamsIds },
  });
  const user = await apiAs('salespersonA');
  const code = is('equals', 'sicCode', token);
  const type = is('in', 'type', ['Customer']);
  const industry = is('in', 'industry', ['Banking']);
  const found = (...where: Condition[]) => matching(user, 'Account', records, { where });

  expect(await found(code, type)).toEqual(['all', 'noIndustry']);
  expect(await found(code, type, industry)).toEqual(['all']);
  // Two conditions on one field must both match too.
  expect(await found(type, is('in', 'type', ['Partner']))).toEqual([]);
});

test('LIST-09.2: the text filter, a primary filter and field filters must all match', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const token = word();
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', {
    all: { name: `${token} a`, type: 'Customer', industry: 'Banking', teamsIds },
    noText: { name: `${word()} b`, type: 'Customer', industry: 'Banking', teamsIds },
    noPrimary: { name: `${token} c`, type: 'Partner', industry: 'Banking', teamsIds },
    noField: { name: `${token} d`, type: 'Customer', industry: 'Energy', teamsIds },
  });
  const user = await apiAs('salespersonA');
  const where = [is('in', 'industry', ['Banking'])];
  const found = (params: Parameters<typeof matching>[3]) => matching(user, 'Account', records, params);

  expect(await found({ textFilter: token, primaryFilter: 'customers', where })).toEqual(['all']);
  expect(await found({ textFilter: token, primaryFilter: 'customers' })).toEqual(['all', 'noField']);
  expect(await found({ textFilter: token, where })).toEqual(['all', 'noPrimary']);
  expect(await found({ primaryFilter: 'customers', where })).toEqual(['all', 'noText']);
});

test('LIST-09.3: yes/no filters match if any applies, and field filters still apply', async ({
  apiAs,
  createRecord,
  createUser,
}) => {
  const user = await createUser({ rolesIds: [extraRoleId('accountStreamReader')] });
  const assignedUserId = user.id;
  const records = await createSet(createRecord, 'Account', {
    mine: { assignedUserId, type: 'Customer' },
    followed: { type: 'Customer' },
    both: { assignedUserId, type: 'Partner' },
    neither: { type: 'Customer' },
  });
  const client = await apiAs(user);
  for (const record of [records.followed, records.both]) {
    await expect(await client.put(`Account/${record.id}/subscription`)).toHaveStatus(200);
  }
  // EspoCRM lets the assigned User follow a record on its own.
  await expect(await client.delete(`Account/${records.mine.id}/subscription`)).toHaveStatus(200);
  const found = (boolFilterList: string[], where: Condition[] = []) =>
    matching(client, 'Account', records, { boolFilterList, where });

  expect(await found(['onlyMy'])).toEqual(['both', 'mine']);
  expect(await found(['followed'])).toEqual(['both', 'followed']);
  expect(await found(['onlyMy', 'followed'])).toEqual(['both', 'followed', 'mine']);
  expect(await found(['onlyMy', 'followed'], [is('in', 'type', ['Customer'])])).toEqual(['followed', 'mine']);
});

test('LIST-09.4: a yes/no filter does not show a record that the User may no longer read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const teamsIds = [shared.teamAId];
  const records = await createSet(createRecord, 'Account', { kept: { teamsIds }, moved: { teamsIds } });
  const user = await apiAs('salespersonA');
  for (const record of [records.kept, records.moved]) {
    await expect(await user.put(`Account/${record.id}/subscription`)).toHaveStatus(200);
  }
  const followed = { boolFilterList: ['followed'] };
  expect(await matching(user, 'Account', records, followed)).toEqual(['kept', 'moved']);

  await expect(await api.put(`Account/${records.moved.id}`, { data: { teamsIds: [shared.teamBId] } })).toHaveStatus(200);

  expect(await matching(user, 'Account', records, followed)).toEqual(['kept']);
  // The control: the User still follows the moved account, so the filter left it out for the access.
  const followers = await read<Page>(api, `Account/${records.moved.id}/followers`);
  expect(followers.list.map(({ id }) => id)).toContain(shared.users.salespersonA.id);
});

test('LIST-10.3: a User cannot read or change the saved filters of another User', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createUser,
}) => {
  const [owner, other] = await Promise.all([createUser(), createUser()]);
  const presetFilters = { Account: [{ id: 'f1', name: 'f1', label: word(), data: {}, primary: null }] };
  const ownerApi = await apiAs(owner);
  await expect(await ownerApi.put(`Preferences/${owner.id}`, { data: { presetFilters } })).toHaveStatus(200);
  const otherApi = await apiAs(other);

  await expect(await otherApi.get(`Preferences/${owner.id}`)).toHaveStatus(403);
  await expect(await otherApi.put(`Preferences/${owner.id}`, { data: { presetFilters: {} } })).toHaveStatus(403);
  // Nothing changed, and the owner can read them: the control.
  expect(await read(ownerApi, `Preferences/${owner.id}`)).toMatchObject({ presetFilters });
  expect(await read(admin, `Preferences/${owner.id}`)).toMatchObject({ presetFilters });
});

/** Four accounts that differ in code, type and industry, for the groups of conditions. */
async function groupRecords(
  createRecord: Parameters<typeof createSet>[0],
  teamAId: string,
  token: string,
) {
  const teamsIds = [teamAId];
  return createSet(createRecord, 'Account', {
    customerBanking: { sicCode: token, type: 'Customer', industry: 'Banking', teamsIds },
    customerEnergy: { sicCode: token, type: 'Customer', industry: 'Energy', teamsIds },
    partnerBanking: { sicCode: token, type: 'Partner', industry: 'Banking', teamsIds },
    partnerEnergy: { sicCode: token, type: 'Partner', industry: 'Energy', teamsIds },
  });
}

const or = (...value: Condition[]): Condition => ({ type: 'or', value });
const and = (...value: Condition[]): Condition => ({ type: 'and', value });
const customer = is('equals', 'type', 'Customer');
const partner = is('equals', 'type', 'Partner');
const banking = is('equals', 'industry', 'Banking');
const energy = is('equals', 'industry', 'Energy');

test('LIST-13.1: a group "or" matches if one of its conditions matches', async ({ apiAs, createRecord, shared }) => {
  const records = await groupRecords(createRecord, shared.teamAId, word());
  const user = await apiAs('salespersonA');
  const found = (...where: Condition[]) => matching(user, 'Account', records, { where });

  expect(await found(or(partner, banking))).toEqual(['customerBanking', 'partnerBanking', 'partnerEnergy']);
  // A group and a single condition beside it must both match.
  expect(await found(or(partner, banking), energy)).toEqual(['partnerEnergy']);
});

test('LIST-13.2: groups "and" and "or" can be put inside each other', async ({ apiAs, createRecord, shared }) => {
  const records = await groupRecords(createRecord, shared.teamAId, word());
  const user = await apiAs('salespersonA');
  const found = (...where: Condition[]) => matching(user, 'Account', records, { where });

  expect(await found(or(and(customer, banking), and(partner, energy)))).toEqual(['customerBanking', 'partnerEnergy']);
  expect(await found(and(or(customer, partner), or(energy)))).toEqual(['customerEnergy', 'partnerEnergy']);
  // Ten levels.
  let deep = and(customer, energy);
  for (let level = 0; level < 5; level++) deep = or(and(deep));
  expect(await found(deep)).toEqual(['customerEnergy']);
});

test('LIST-13.3: a fault inside a group refuses the whole request', async ({ apiAs, createRecord, shared }) => {
  const records = await groupRecords(createRecord, shared.teamAId, word());
  const user = await apiAs('salespersonA');

  const groups = (inner: Condition) => [or(banking, and(partner, inner))];

  for (const fault of [is('sameAs', 'industry', 'Energy'), is('equals', 'noSuchField', 'Energy')]) {
    await expect(await search(user, 'Account', { where: groups(fault) }), fault.type).toHaveStatus(400);
  }
  // The control leaves one record out, so the groups are not ignored.
  const kept = ['customerBanking', 'partnerBanking', 'partnerEnergy'];
  expect(await matching(user, 'Account', records, { where: groups(energy) })).toEqual(kept);
});

test('LIST-13.4: groups do not show a record that the User may not read, or use a hidden field', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  createUser,
  shared,
}) => {
  const token = word();
  const records = await createSet(createRecord, 'Account', {
    own: { sicCode: token, type: 'Customer', teamsIds: [shared.teamAId] },
    other: { sicCode: token, type: 'Partner', teamsIds: [shared.teamBId] },
  });
  const where = [or(customer, and(partner))];

  expect(await matching(await apiAs('salespersonA'), 'Account', records, { where })).toEqual(['own']);
  expect(await matching(api, 'Account', records, { where })).toEqual(['other', 'own']);

  const user = await createUser({ rolesIds: [extraRoleId('noSicCode')] });
  const client = await apiAs(user);
  const hidden = await search(client, 'Account', { where: [or(customer, and(is('equals', 'sicCode', token)))] });
  await expect(hidden).toHaveStatus(400);
  expect(hidden.headers()['x-status-reason']).toBe("Forbidden attribute 'sicCode' in where.");
  // The control: the same groups without the hidden field.
  expect(await matching(client, 'Account', records, { where })).toEqual(['other', 'own']);
});
