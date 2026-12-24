import type { APIRequestContext } from '@playwright/test';
import type { RoleDefinition } from '../../src/roles';
import { expect } from '../../src/fixtures';
import { linkedIds, ok, read, test } from './rest-support';

const editAll = { read: 'all', edit: 'all' } as const;
const linker: RoleDefinition = { data: { Account: editAll, Contact: editAll, Opportunity: editAll } };
const unknownId = 'aaaaaaaaaaaaaaaaa';

/** Links or unlinks, and expects the plain answer `true`. */
async function change(user: APIRequestContext, method: 'post' | 'delete', path: string, data: object) {
  expect(await ok<boolean>(await user[method](path, { data }))).toBe(true);
}

test('API-03.1: link one record, then several by their IDs', async ({ actAs, createRecord }) => {
  const { api: user } = await actAs(linker);
  const account = await createRecord('Account');
  const [a, b, c] = [await createRecord('Contact'), await createRecord('Contact'), await createRecord('Contact')];
  const path = `Account/${account.id}/contacts`;

  await change(user, 'post', path, { id: a.id });
  expect(await linkedIds(user, path)).toEqual([a.id]);

  await change(user, 'post', path, { ids: [b.id, c.id] });
  expect(await linkedIds(user, path)).toEqual([a.id, b.id, c.id].sort());

  // Relating a record that is already related is accepted and does not add it twice.
  await change(user, 'post', path, { id: a.id });
  expect(await linkedIds(user, path)).toEqual([a.id, b.id, c.id].sort());
});

test('API-03.2: unlink one record, then several by their IDs', async ({ actAs, api, createRecord }) => {
  const { api: user } = await actAs(linker);
  const account = await createRecord('Account');
  const [a, b, c] = [await createRecord('Contact'), await createRecord('Contact'), await createRecord('Contact')];
  const path = `Account/${account.id}/contacts`;
  await change(api, 'post', path, { ids: [a.id, b.id, c.id] });

  await change(user, 'delete', path, { id: a.id });
  expect(await linkedIds(user, path)).toEqual([b.id, c.id].sort());

  // Unlinking a record that is not linked is accepted.
  await change(user, 'delete', path, { id: a.id });
  await change(user, 'delete', path, { ids: [b.id, c.id] });
  expect(await linkedIds(user, path)).toEqual([]);
  // Unlinking does not delete the records.
  await read(user, `Contact/${a.id}`);
});

test('API-03.3: linking and unlinking an opportunity sets and empties its account', async ({
  actAs,
  createRecord,
}) => {
  const { api: user } = await actAs(linker);
  const account = await createRecord('Account');
  const opportunity = await createRecord('Opportunity');

  await change(user, 'post', `Account/${account.id}/opportunities`, { id: opportunity.id });
  expect(await read(user, `Opportunity/${opportunity.id}`)).toMatchObject({ accountId: account.id });

  await change(user, 'delete', `Account/${account.id}/opportunities`, { id: opportunity.id });
  expect(await read(user, `Opportunity/${opportunity.id}`)).toMatchObject({ accountId: null });
});

/** A search for the contacts with this last name, for `massRelate`. */
const byLastName = (lastName: string) => ({
  massRelate: true,
  where: [{ type: 'equals', attribute: 'lastName', value: lastName }],
});

test('API-03.4: link by search links the records that match, and no others', async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const { api: user } = await actAs({ data: { TargetList: { create: 'yes', ...editAll }, Contact: editAll } });
  const list = await createRecord('TargetList');
  const lastName = uniqueName('API-03');
  // Two first names, so that EspoCRM does not take the second contact for a duplicate.
  const matching = [
    await createRecord('Contact', { firstName: 'One', lastName }),
    await createRecord('Contact', { firstName: 'Two', lastName }),
  ];
  await createRecord('Contact');
  const path = `TargetList/${list.id}/contacts`;

  await change(user, 'post', path, byLastName(uniqueName('API-03 nobody')));
  expect(await linkedIds(user, path)).toEqual([]);

  await change(user, 'post', path, byLastName(lastName));

  expect(await linkedIds(user, path)).toEqual(matching.map(({ id }) => id).sort());
});

test('API-03.5: link by search takes only the records that the User may read', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
  uniqueName,
}) => {
  const { api: user, user: { id: userId } } = await actAs({
    data: { TargetList: { create: 'yes', read: 'own', edit: 'own' }, Contact: { read: 'own' } },
  });
  const { api: reader } = await actAs({ data: { TargetList: editAll, Contact: { read: 'all' } } });
  const list = await createRecord('TargetList', { assignedUserId: userId });
  const lastName = uniqueName('API-03');
  const own = await createRecord('Contact', { firstName: 'Own', lastName, assignedUserId: userId });
  const other = await createRecord('Contact', { firstName: 'Other', lastName });
  const path = `TargetList/${list.id}/contacts`;

  await change(user, 'post', path, byLastName(lastName));
  expect(await linkedIds(api, path)).toEqual([own.id]);
  await expect(await user.post(path, { data: { id: other.id } })).toHaveStatus(403);
  expect(await linkedIds(api, path)).toEqual([own.id]);

  // The same search finds both for a User who may read both.
  await change(reader, 'post', path, byLastName(lastName));
  expect(await linkedIds(api, path)).toEqual([own.id, other.id].sort());
});

test('API-03.6: link by search is refused for a link that does not offer it', async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const { api: user } = await actAs(linker);
  const account = await createRecord('Account');
  const lastName = uniqueName('API-03');
  const contact = await createRecord('Contact', { lastName });
  const path = `Account/${account.id}/contacts`;

  await expect(await user.post(path, { data: byLastName(lastName) })).toHaveStatus(403);
  expect(await linkedIds(user, path)).toEqual([]);

  await change(user, 'post', path, { id: contact.id });
  expect(await linkedIds(user, path)).toEqual([contact.id]);
});

test('API-03.7: an unknown link, record or foreign record is refused', async ({ actAs, createRecord }) => {
  const { api: user } = await actAs(linker);
  const account = await createRecord('Account');
  const contact = await createRecord('Contact');
  const linked = await createRecord('Contact');
  const path = `Account/${account.id}/contacts`;
  await change(user, 'post', path, { id: linked.id });
  const data = { id: contact.id };

  await expect(await user.post(`Account/${account.id}/noSuchLink`, { data })).toHaveStatus(404);
  await expect(await user.get(`Account/${account.id}/noSuchLink`)).toHaveStatus(404);
  await expect(await user.post(`Account/${unknownId}/contacts`, { data })).toHaveStatus(404);
  await expect(await user.post(path, { data: { id: unknownId } })).toHaveStatus(404);
  await expect(await user.delete(path, { data: { id: unknownId } })).toHaveStatus(404);
  // A request that names no record answers `false`.
  expect(await ok<boolean>(await user.post(path, { data: {} }))).toBe(false);
  expect(await ok<boolean>(await user.post(path, { data: { ids: [] } }))).toBe(false);
  expect(await ok<boolean>(await user.delete(path, { data: {} }))).toBe(false);

  expect(await linkedIds(user, path)).toEqual([linked.id]);
  await change(user, 'post', path, data);
  expect(await linkedIds(user, path)).toEqual([contact.id, linked.id].sort());
});

const oneSideOnly = [
  { side: 'the record', data: { Account: { read: 'all', edit: 'no' }, Contact: editAll }, label: 'noAccessToRecord' },
  { side: 'the other record', data: { Account: editAll, Contact: { read: 'all', edit: 'no' } }, label: 'noAccessToForeignRecord' },
] as const;

for (const { side, data, label } of oneSideOnly) {
  test(`API-03.8: link and unlink are refused to a User who may not edit ${side}`, { tag: '@critical' }, async ({
    actAs,
    api,
    createRecord,
  }) => {
    const { api: user } = await actAs({ data });
    const { api: allowed } = await actAs(linker);
    const account = await createRecord('Account');
    const linked = await createRecord('Contact');
    const other = await createRecord('Contact');
    const path = `Account/${account.id}/contacts`;
    await change(api, 'post', path, { id: linked.id });
    const before = await read(api, `Contact/${linked.id}`);

    for (const [method, id] of [['post', other.id], ['delete', linked.id]] as const) {
      const response = await user[method](path, { data: { id } });
      await expect(response).toHaveStatus(403);
      expect(await response.json()).toMatchObject({ messageTranslation: { label } });
    }

    expect(await linkedIds(api, path)).toEqual([linked.id]);
    expect(await read(api, `Contact/${linked.id}`)).toEqual(before);
    await change(allowed, 'post', path, { id: other.id });
    await change(allowed, 'delete', path, { id: linked.id });
    expect(await linkedIds(api, path)).toEqual([other.id]);
  });
}

test('API-03.9: link by search is refused to a User who may not edit the list', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
  uniqueName,
}) => {
  const { api: user } = await actAs({ data: { TargetList: { read: 'all', edit: 'no' }, Contact: editAll } });
  const { api: allowed } = await actAs({ data: { TargetList: editAll, Contact: editAll } });
  const list = await createRecord('TargetList');
  const lastName = uniqueName('API-03');
  const contact = await createRecord('Contact', { lastName });
  const path = `TargetList/${list.id}/contacts`;

  await expect(await user.post(path, { data: byLastName(lastName) })).toHaveStatus(403);
  expect(await linkedIds(api, path)).toEqual([]);

  await change(allowed, 'post', path, byLastName(lastName));
  expect(await linkedIds(api, path)).toEqual([contact.id]);
});
