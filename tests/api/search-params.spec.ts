import type { APIRequestContext } from '@playwright/test';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { createSet } from './filter-support';
import { ok, read, where, type Page } from './rest-support';

// Search parameters as parameters of their own in the address. Every list is narrowed to the records
// of the test itself. Paging on its own is in the API paging tests.

const word = () => `zp${randomSuffix()}`;

/** The query of a list of accounts whose name starts with `tag`, with more parameters. */
function listed(tag: string, params: Record<string, string> = {}): string {
  const query = where('startsWith', 'name', tag);
  for (const [key, value] of Object.entries(params)) query.append(key, value);
  return `Account?${query.toString()}`;
}

/** The last word of each name, in the order of the list. */
async function order(client: APIRequestContext, tag: string, params: Record<string, string> = {}) {
  const { list } = await read<Page>(client, listed(tag, params));
  return list.map(({ name }) => name.split(' ').pop());
}

async function accounts(createRecord: Parameters<typeof createSet>[0], tag: string, teamAId: string) {
  const teamsIds = [teamAId];
  return createSet(createRecord, 'Account', {
    first: { name: `${tag} first`, sicCode: '30', type: 'Customer', teamsIds },
    second: { name: `${tag} second`, sicCode: '20', type: 'Partner', teamsIds },
    third: { name: `${tag} third`, sicCode: '10', type: 'Customer', teamsIds },
  });
}

test('LIST-12.1: select, orderBy, order, offset and maxSize shape the answer', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const tag = word();
  await accounts(createRecord, tag, shared.teamAId);
  const user = await apiAs('salespersonA');
  const sorted = { orderBy: 'sicCode', order: 'asc' };

  expect(await order(user, tag, sorted)).toEqual(['third', 'second', 'first']);
  expect(await order(user, tag, { ...sorted, order: 'desc' })).toEqual(['first', 'second', 'third']);
  expect(await order(user, tag, { ...sorted, offset: '1', maxSize: '1' })).toEqual(['second']);

  const { list } = await read<Page>(user, listed(tag, { select: 'name,sicCode' }));
  expect(list).toHaveLength(3);
  expect(list[0]).toHaveProperty('sicCode');
  expect(list[0]).not.toHaveProperty('type');
});

test('LIST-12.2: textFilter, primaryFilter and boolFilterList narrow the list', async ({
  apiAs,
  createRecord,
  createUser,
}) => {
  const tag = word();
  const user = await createUser({ rolesIds: [extraRoleId('accountReader')] });
  await createSet(createRecord, 'Account', {
    mineCustomer: { name: `${tag} mine customer`, type: 'Customer', assignedUserId: user.id },
    minePartner: { name: `${tag} mine partner`, type: 'Partner', assignedUserId: user.id },
    otherCustomer: { name: `${tag} other customer`, type: 'Customer' },
  });
  const client = await apiAs(user);
  const names = async (params: string) => {
    const { list } = await read<Page>(client, `Account?${params}&select=name&orderBy=name&order=asc`);
    return list.map(({ name }) => name.slice(tag.length + 1));
  };
  const text = `textFilter=${tag}`;

  expect(await names(text)).toEqual(['mine customer', 'mine partner', 'other customer']);
  expect(await names(`${text}&primaryFilter=customers`)).toEqual(['mine customer', 'other customer']);
  expect(await names(`${text}&boolFilterList[]=onlyMy`)).toEqual(['mine customer', 'mine partner']);
  expect(await names(`${text}&primaryFilter=customers&boolFilterList[]=onlyMy`)).toEqual(['mine customer']);
});

test('LIST-12.3: the parameters can be sent as one JSON value too', async ({ apiAs, createRecord, shared }) => {
  const tag = word();
  await accounts(createRecord, tag, shared.teamAId);
  const user = await apiAs('salespersonA');
  const searchParams = JSON.stringify({
    where: [{ type: 'startsWith', attribute: 'name', value: tag }],
    primaryFilter: 'customers',
    orderBy: 'sicCode',
    order: 'asc',
    select: ['name'],
  });

  const { list } = await read<Page>(user, `Account?searchParams=${encodeURIComponent(searchParams)}`);
  expect(list.map(({ name }) => name)).toEqual([`${tag} third`, `${tag} first`]);
  await expect(await user.get('Account?searchParams=%7B')).toHaveStatus(400);
});

test('LIST-12.4: maxSize may be 200 and not 201 together with a filter', async ({ apiAs, createRecord, shared }) => {
  const tag = word();
  await accounts(createRecord, tag, shared.teamAId);
  const user = await apiAs('salespersonA');

  expect(await order(user, tag, { maxSize: '200' })).toHaveLength(3);
  await expect(await user.get(listed(tag, { maxSize: '201' }))).toHaveStatus(403);
});

/** A request with an unknown name, and the same request with a known one. */
const names = [
  { kind: 'where type', unknown: 'where[1][type]=sameAs&where[1][attribute]=name', known: 'where[1][type]=isNotNull&where[1][attribute]=name' },
  { kind: 'where attribute', unknown: 'where[1][type]=isNotNull&where[1][attribute]=noSuchField', known: 'where[1][type]=isNotNull&where[1][attribute]=name' },
  { kind: 'primaryFilter', unknown: 'primaryFilter=noSuchFilter', known: 'primaryFilter=customers' },
  { kind: 'boolFilterList', unknown: 'boolFilterList[]=noSuchFilter', known: 'boolFilterList[]=followed' },
  { kind: 'orderBy', unknown: 'orderBy=noSuchField', known: 'orderBy=name' },
  { kind: 'order', unknown: 'order=sideways', known: 'order=desc' },
];

test('LIST-12.5: an unknown name is refused with 400', async ({ apiAs, createRecord, shared }) => {
  const tag = word();
  await accounts(createRecord, tag, shared.teamAId);
  const user = await apiAs('salespersonA');

  for (const { kind, unknown, known } of names) {
    await expect(await user.get(`${listed(tag)}&${unknown}`), kind).toHaveStatus(400);
    await ok(await user.get(`${listed(tag)}&${known}`));
  }
});

test('LIST-12.6: an unknown name in select, or an unknown parameter, is left out', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const tag = word();
  await accounts(createRecord, tag, shared.teamAId);
  const user = await apiAs('salespersonA');

  const selected = await read<Page>(user, listed(tag, { select: 'name,noSuchField' }));
  expect(selected.list).toHaveLength(3);
  expect(selected.list[0]).not.toHaveProperty('noSuchField');
  expect(await order(user, tag, { noSuchParameter: '1' })).toHaveLength(3);
});

test('LIST-12.7: the text and primary filter do not show a record that the User may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const tag = word();
  const data = { type: 'Customer' };
  await createSet(createRecord, 'Account', {
    own: { ...data, name: `${tag} own`, teamsIds: [shared.teamAId] },
    other: { ...data, name: `${tag} other`, teamsIds: [shared.teamBId] },
  });
  const user = await apiAs('salespersonA');

  for (const params of [`textFilter=${tag}`, `textFilter=${tag}&primaryFilter=customers`]) {
    const path = `Account?${params}&select=name&orderBy=name&order=asc`;
    const own = await read<Page>(user, path);
    expect(own.total, params).toBe(1);
    expect(own.list.map(({ name }) => name), params).toEqual([`${tag} own`]);
    expect((await read<Page>(api, path)).total, params).toBe(2);
  }
});

test('LIST-12.8: select and orderBy give nothing away of a hidden field', { tag: '@critical' }, async ({
  apiAs,
  createRecord,
  createUser,
  shared,
}) => {
  const tag = word();
  await accounts(createRecord, tag, shared.teamAId);
  const [hidden, reader] = await Promise.all(
    (['noSicCode', 'accountEditor'] as const).map((role) => createUser({ rolesIds: [extraRoleId(role)] })),
  );
  const user = await apiAs(hidden!);
  const select = listed(tag, { select: 'name,sicCode' });
  const sorted = listed(tag, { orderBy: 'sicCode' });

  const answer = await read<Page>(user, select);
  expect(answer.list).toHaveLength(3);
  for (const record of answer.list) expect(record).not.toHaveProperty('sicCode');
  await expect(await user.get(sorted)).toHaveStatus(400);

  // The control: the same requests of a User who may read the field.
  const other = await apiAs(reader!);
  expect((await read<Page>(other, select)).list[0]).toHaveProperty('sicCode');
  await ok(await other.get(sorted));
});
