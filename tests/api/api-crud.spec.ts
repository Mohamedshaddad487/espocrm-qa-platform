import { expect } from '../../src/fixtures';
import { ok, read, stableFields, test, where } from './rest-support';

// Writes are sent as regular or portal Users. The `api` client only prepares and reads.

const ownRecords = { create: 'yes', read: 'own', edit: 'own', delete: 'own' } as const;

test('API-01.1: create an account and read it back', { tag: '@smoke' }, async ({ actAs, uniqueName }) => {
  const { api: user, user: { id: userId } } = await actAs({ data: { Account: ownRecords } });
  const data = { name: uniqueName('API-01'), website: 'http://a.example.com', description: 'first', assignedUserId: userId };

  const { id } = await ok(await user.post('Account', { data }));

  expect(await read(user, `Account/${id}`)).toMatchObject({ ...data, id, createdById: userId });
});

const updates = [
  { id: 'API-01.2: PUT', method: 'put' },
  { id: 'API-01.3: PATCH', method: 'patch' },
] as const;

for (const { id: title, method } of updates) {
  test(`${title} changes only the fields that are sent`, async ({ actAs, uniqueName }) => {
    const { api: user, user: { id: userId } } = await actAs({ data: { Account: ownRecords } });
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
  });
}

test('API-01.4: a deleted record is gone for reading, updating and deleting', async ({ actAs, api, uniqueName }) => {
  const { api: user, user: { id: userId } } = await actAs({ data: { Account: ownRecords } });
  const data = { name: uniqueName('API-01'), assignedUserId: userId };
  const { id } = await ok(await user.post('Account', { data }));
  await read(user, `Account/${id}`);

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
  const all = { create: 'yes', read: 'all', edit: 'all', delete: 'all' } as const;
  const record = await createRecord('Account', { description: 'first' });
  const path = `Account/${record.id}`;
  const before = await read(api, path);
  const newName = uniqueName('API-01');

  const without = (lacking: object) => actAs({ data: { Account: { ...all, ...lacking } } });
  const noCreate = await without({ create: 'no' });
  const noRead = await without({ read: 'no' });
  const noEdit = await without({ edit: 'no' });
  const noDelete = await without({ delete: 'no' });
  const allowed = await without({});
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
  expect(await read(api, named)).toMatchObject({ total: 1 });
  expect(await read(api, path)).toMatchObject(edit.data);
  await ok(await allowed.api.delete(path));
});

test('API-01.6: an update without any field changes nothing', async ({ actAs, createRecord, api }) => {
  const { api: user } = await actAs({ data: { Account: { read: 'all', edit: 'all' } } });
  const { id } = await createRecord('Account', { description: 'first' });
  const before = await read(api, `Account/${id}`);

  await ok(await user.put(`Account/${id}`, { data: {} }));
  await ok(await user.patch(`Account/${id}`, { data: {} }));

  expect(stableFields(await read(api, `Account/${id}`))).toEqual(stableFields(before));
});

test('API-01.7: a portal User creates, reads and updates their own case, and no more', async ({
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
  // The API User shows that the refused delete works for someone who is allowed.
  await ok(await api.delete(`Case/${id}`));
});
