import { expect } from '../../src/fixtures';
import { ok, read, stableFields, test, where, type Actor } from './rest-support';

// Writes are sent as regular or portal Users. The `api` client only prepares and reads.

test('API-01.1: create an account and read it back', { tag: '@smoke' }, async ({ actAs, uniqueName }) => {
  const { api: user, user: { id: userId } } = await actAs('accountOwnRecords');
  const data = { name: uniqueName('API-01'), website: 'http://a.example.com', description: 'first', assignedUserId: userId };

  const { id } = await ok(await user.post('Account', { data }));

  expect(await read(user, `Account/${id}`)).toMatchObject({ ...data, id, createdById: userId });
});

/** Sends an update with `method`, and compares the whole record before and after. */
const changesOnlySentFields =
  (method: 'put' | 'patch') =>
  async ({ actAs, uniqueName }: { actAs: (role: 'accountOwnRecords') => Promise<Actor>; uniqueName: (prefix: string) => string }) => {
  const { api: user, user: { id: userId } } = await actAs('accountOwnRecords');
  const { id } = await ok(
    await user.post('Account', {
      data: {
        name: uniqueName('API-01'),
        website: 'http://a.example.com',
        sicCode: '1234',
        description: 'first',
        assignedUserId: userId,
      },
    }),
  );
  const before = await read(user, `Account/${id}`);

  await ok(await user[method](`Account/${id}`, { data: { description: 'second' } }));

  const after = await read(user, `Account/${id}`);
  expect(stableFields(after)).toEqual({ ...stableFields(before), description: 'second' });

  // A field sent as null is emptied, which a field that is left out is not.
  await ok(await user[method](`Account/${id}`, { data: { website: null } }));

  const emptied = await read(user, `Account/${id}`);
  expect(stableFields(emptied)).toEqual({ ...stableFields(after), website: null });
  };

test('API-01.2: PUT changes only the fields that are sent', changesOnlySentFields('put'));
test('API-01.3: PATCH changes only the fields that are sent', changesOnlySentFields('patch'));

test('API-01.4: a deleted record is gone for reading, updating and deleting', async ({ actAs, api, uniqueName }) => {
  const { api: user, user: { id: userId } } = await actAs('accountOwnRecords');
  const data = { name: uniqueName('API-01'), assignedUserId: userId };
  const { id } = await ok(await user.post('Account', { data }));
  // The read and the update work while the record exists.
  await read(user, `Account/${id}`);
  await ok(await user.put(`Account/${id}`, { data: { description: 'early' } }));

  expect(await ok<boolean>(await user.delete(`Account/${id}`))).toBe(true);

  await expect(await user.get(`Account/${id}`)).toHaveStatus(404);
  await expect(await api.get(`Account/${id}`)).toHaveStatus(404);
  await expect(await user.put(`Account/${id}`, { data: { description: 'late' } })).toHaveStatus(404);
  await expect(await user.delete(`Account/${id}`)).toHaveStatus(404);
});

test('API-01.5: each action is refused to a User whose role lacks it', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
  uniqueName,
}) => {
  const record = await createRecord('Account', { description: 'first' });
  const path = `Account/${record.id}`;
  const before = await read(api, path);
  const newName = uniqueName('API-01');

  const noCreate = await actAs('accountNoCreate');
  const noRead = await actAs('accountNoRead');
  const noEdit = await actAs('accountNoEdit');
  const noDelete = await actAs('accountNoDelete');
  const allowed = await actAs('accountFull');
  const create = { data: { name: newName } };
  const edit = { data: { description: 'second' } };

  await expect(await noCreate.api.post('Account', create)).toHaveStatus(403);
  await expect(await noRead.api.get(path)).toHaveStatus(403);
  await expect(await noEdit.api.put(path, edit)).toHaveStatus(403);
  await expect(await noEdit.api.patch(path, edit)).toHaveStatus(403);
  await expect(await noDelete.api.delete(path)).toHaveStatus(403);

  expect(await read(api, path)).toEqual(before);
  const named = `Account?${where('equals', 'name', newName).toString()}`;
  expect(await read(api, named)).toMatchObject({ total: 0 });

  // The same requests work for a User whose role allows everything.
  await ok(await allowed.api.post('Account', create));
  await ok(await allowed.api.get(path));
  await ok(await allowed.api.put(path, edit));
  await ok(await allowed.api.patch(path, edit));
  expect(await read(api, named)).toMatchObject({ total: 1 });
  expect(await read(api, path)).toMatchObject(edit.data);
  await ok(await allowed.api.delete(path));
});

test('API-01.6: an update without any field changes nothing', async ({ actAs, createRecord, api }) => {
  const { api: user } = await actAs('accountEditor');
  const { id } = await createRecord('Account', { description: 'first' });
  const before = await read(api, `Account/${id}`);

  await ok(await user.put(`Account/${id}`, { data: {} }));
  await ok(await user.patch(`Account/${id}`, { data: {} }));

  expect(stableFields(await read(api, `Account/${id}`))).toEqual(stableFields(before));
});

test('API-01.7: a portal User creates, reads and updates their own case, and no more', async ({
  actAs,
  apiAs,
  api,
  createPortalUser,
  createRecord,
  uniqueName,
}) => {
  const portalUser = await createPortalUser({ Case: { create: 'yes', read: 'own', edit: 'own', delete: 'no' } });
  const portal = await apiAs(portalUser);
  const other = await createRecord('Case');
  const otherBefore = await read(api, `Case/${other.id}`);

  const { id } = await ok(await portal.post('Case', { data: { name: uniqueName('API-01') } }));
  await ok(await portal.put(`Case/${id}`, { data: { description: 'from the portal' } }));
  expect(await read(portal, `Case/${id}`)).toMatchObject({ description: 'from the portal' });
  const before = await read(api, `Case/${id}`);

  await expect(await portal.delete(`Case/${id}`)).toHaveStatus(403);
  await expect(await portal.get(`Case/${other.id}`)).toHaveStatus(403);
  await expect(await portal.put(`Case/${other.id}`, { data: { description: 'x' } })).toHaveStatus(403);

  expect(await read(api, `Case/${id}`)).toEqual(before);
  expect(await read(api, `Case/${other.id}`)).toEqual(otherBefore);
  // The refused requests work for a regular User whose role allows them.
  const { api: allowed } = await actAs('caseFull');
  await ok(await allowed.get(`Case/${other.id}`));
  await ok(await allowed.put(`Case/${other.id}`, { data: { description: 'x' } }));
  await ok(await allowed.delete(`Case/${id}`));
});
