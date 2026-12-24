import type { APIRequestContext } from '@playwright/test';
import { expect } from '../../src/fixtures';
import { ok, read, test, where, type Actor, type Page } from './rest-support';

// Every list is narrowed to the records of the test itself, so totals do not depend on others.

/** One page of the records whose name starts with `tag`, as their names' last characters. */
async function page(client: APIRequestContext, type: string, tag: string, params: Record<string, string> = {}) {
  const query = where('startsWith', 'name', tag);
  for (const [key, value] of Object.entries({ orderBy: 'name', order: 'asc', ...params })) query.set(key, value);
  const { total, list } = await read<Page>(client, `${type}?${query.toString()}`);
  return { total, numbers: list.map(({ name }) => name.slice(-1)).join('') };
}

/** Five accounts that the User owns, and two of someone else with the same start of the name. */
async function fiveOfSeven(
  actAs: (role: { data: Record<string, { read: 'own' }> }) => Promise<Actor>,
  createRecord: (type: string, data: Record<string, unknown>) => Promise<unknown>,
  tag: string,
) {
  const owner = await actAs({ data: { Account: { read: 'own' } } });
  for (let number = 0; number < 7; number++) {
    const assignedUserId = number < 5 ? owner.user.id : undefined;
    await createRecord('Account', { name: `${tag} ${number}`, ...(assignedUserId && { assignedUserId }) });
  }
  return owner.api;
}

test('API-06.1: offset and maxSize cut the list into pages, and total counts all of it', async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const tag = uniqueName('API-06');
  const user = await fiveOfSeven(actAs, createRecord, tag);

  expect(await page(user, 'Account', tag)).toEqual({ total: 5, numbers: '01234' });
  expect(await page(user, 'Account', tag, { maxSize: '2' })).toEqual({ total: 5, numbers: '01' });
  expect(await page(user, 'Account', tag, { maxSize: '2', offset: '2' })).toEqual({ total: 5, numbers: '23' });
  expect(await page(user, 'Account', tag, { maxSize: '2', offset: '4' })).toEqual({ total: 5, numbers: '4' });
  expect(await page(user, 'Account', tag, { order: 'desc', maxSize: '2' })).toEqual({ total: 5, numbers: '43' });
});

test('API-06.2: a page past the end, or of size 0, is empty and still has the total', async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const tag = uniqueName('API-06');
  const user = await fiveOfSeven(actAs, createRecord, tag);
  const empty = { total: 5, numbers: '' };

  expect(await page(user, 'Account', tag, { offset: '4' })).toEqual({ total: 5, numbers: '4' });
  expect(await page(user, 'Account', tag, { offset: '5' })).toEqual(empty);
  expect(await page(user, 'Account', tag, { offset: '1000' })).toEqual(empty);
  expect(await page(user, 'Account', tag, { maxSize: '0' })).toEqual(empty);
});

test('API-06.3: maxSize may be 200 and not 201', async ({ actAs, createRecord }) => {
  const { api: user } = await actAs({ data: { Account: { read: 'all' }, Contact: { read: 'all' } } });
  const { id } = await createRecord('Account');

  for (const path of ['Account', `Account/${id}/contacts`]) {
    await ok(await user.get(`${path}?maxSize=200`));

    const response = await user.get(`${path}?maxSize=201`);
    await expect(response).toHaveStatus(403);
    expect(response.headers()['x-status-reason']).toBe('Max size should not exceed 200. Use offset and limit.');
  }
});

test('API-06.4: an unknown sort direction is refused', async ({ actAs }) => {
  const { api: user } = await actAs({ data: { Account: { read: 'all' } } });

  await expect(await user.get('Account?order=sideways&maxSize=1')).toHaveStatus(400);
  await ok(await user.get('Account?order=desc&maxSize=1'));
});

test('API-06.5: the total and the pages hold only what the User may read', { tag: '@critical' }, async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const tag = uniqueName('API-06');
  const owner = await fiveOfSeven(actAs, createRecord, tag);
  const { api: reader } = await actAs({ data: { Account: { read: 'all' } } });

  expect(await page(owner, 'Account', tag)).toEqual({ total: 5, numbers: '01234' });
  expect(await page(owner, 'Account', tag, { offset: '5' })).toEqual({ total: 5, numbers: '' });
  expect(await page(reader, 'Account', tag)).toEqual({ total: 7, numbers: '0123456' });
});

/**
 * What the total is when EspoCRM does not count: -1 if more records follow the page,
 * and -2 if none do.
 */
const uncounted: { params: Record<string, string>; total: number; numbers: string }[] = [
  { params: { maxSize: '2' }, total: -1, numbers: '01' },
  { params: { maxSize: '3' }, total: -2, numbers: '012' },
  { params: { maxSize: '4' }, total: -2, numbers: '012' },
  { params: { maxSize: '2', offset: '2' }, total: -2, numbers: '2' },
];

test('API-06.6: emails are not counted: the total says only whether more follow', async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const { api: user } = await actAs({ data: { Email: { read: 'all' } } });
  const tag = uniqueName('API-06');
  for (let number = 0; number < 3; number++) await createRecord('Email', { name: `${tag} ${number}` });

  for (const { params, total, numbers } of uncounted) {
    expect(await page(user, 'Email', tag, params)).toEqual({ total, numbers });
  }
});

test('API-06.7: the X-No-Total header leaves the count out in the same way', async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const { api: user } = await actAs({ data: { Account: { read: 'all' } } });
  const tag = uniqueName('API-06');
  for (let number = 0; number < 3; number++) await createRecord('Account', { name: `${tag} ${number}` });
  const query = (params: Record<string, string>) => {
    const search = where('startsWith', 'name', tag);
    for (const [key, value] of Object.entries(params)) search.set(key, value);
    return `Account?${search.toString()}`;
  };

  for (const { params, total } of uncounted) {
    const response = await user.get(query(params), { headers: { 'X-No-Total': 'true' } });
    expect((await ok<Page>(response)).total).toBe(total);
  }
  // Without the header the same list is counted.
  expect(await read<Page>(user, query({ maxSize: '2' }))).toMatchObject({ total: 3 });
});
