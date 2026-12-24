import { expect } from '../../src/fixtures';
import { ok, read, test, where, type Page } from './rest-support';

const editAll = { create: 'yes', read: 'all', edit: 'all' } as const;

/** Values for fields that only EspoCRM sets. */
const forged = {
  id: 'forged00000000001',
  createdAt: '2000-01-01 00:00:00',
  createdById: '1',
  modifiedAt: '2000-01-01 00:00:00',
  modifiedById: '1',
  versionNumber: 99,
};

test('API-02.1: values for read-only fields are ignored on create', async ({ actAs, uniqueName }) => {
  const { api: user, user: { id: userId } } = await actAs({ data: { Account: editAll } });
  const name = uniqueName('API-02');

  const { id } = await ok(await user.post('Account', { data: { name, ...forged } }));

  const saved = await read(user, `Account/${id}`);
  expect(saved).toMatchObject({ name, createdById: userId, versionNumber: 1 });
  expect(saved.id).not.toBe(forged.id);
  expect(saved.createdAt).not.toBe(forged.createdAt);
  expect(saved.modifiedAt).not.toBe(forged.modifiedAt);
  await expect(await user.get(`Account/${forged.id}`)).toHaveStatus(404);
});

test('API-02.2: values for read-only fields are ignored on update', async ({ actAs, createRecord }) => {
  const { api: user, user: { id: userId } } = await actAs({ data: { Account: editAll } });
  const { id } = await createRecord('Account');
  const before = await read(user, `Account/${id}`);

  await ok(await user.put(`Account/${id}`, { data: { ...forged, description: 'sent together' } }));

  const after = await read(user, `Account/${id}`);
  // The description shows that the request was applied.
  expect(after).toMatchObject({
    id,
    description: 'sent together',
    createdAt: before.createdAt,
    createdById: before.createdById,
    modifiedById: userId,
    versionNumber: 2,
  });
  expect(after.modifiedAt).not.toBe(forged.modifiedAt);
});

test('API-02.3: unknown fields are ignored on create and update', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs({ data: { Account: editAll } });

  const { id } = await ok(await user.post('Account', { data: { name: uniqueName('API-02'), noSuchField: 'a' } }));
  await ok(await user.put(`Account/${id}`, { data: { noSuchField: 'b', description: 'known' } }));

  const saved = await read(user, `Account/${id}`);
  expect(saved.description).toBe('known');
  expect(saved).not.toHaveProperty('noSuchField');
});

/** The role may read the website but not change it, and may not see the SIC code at all. */
const restricted = {
  data: { Account: editAll },
  fieldData: { Account: { website: { read: 'yes', edit: 'no' }, sicCode: { read: 'no', edit: 'no' } } },
} as const;

const values = { website: 'http://kept.example.com', sicCode: '1111' };
const changes = { website: 'http://new.example.com', sicCode: '2222' };

test('API-02.4: an update does not change fields that the role makes read-only or hides', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
}) => {
  const { api: user } = await actAs(restricted);
  const { api: unrestricted } = await actAs({ data: { Account: editAll } });
  const { id } = await createRecord('Account', values);

  await ok(await user.put(`Account/${id}`, { data: { ...changes, description: 'allowed' } }));

  expect(await read(api, `Account/${id}`)).toMatchObject({ ...values, description: 'allowed' });
  // The same values are saved for a User whose role does not restrict the fields.
  await ok(await unrestricted.put(`Account/${id}`, { data: changes }));
  expect(await read(api, `Account/${id}`)).toMatchObject(changes);
});

test('API-02.5: a create does not set fields that the role makes read-only or hides', { tag: '@critical' }, async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs(restricted);
  const { api: unrestricted } = await actAs({ data: { Account: editAll } });

  const { id } = await ok(await user.post('Account', { data: { name: uniqueName('API-02'), ...values } }));
  const allowed = await ok(await unrestricted.post('Account', { data: { name: uniqueName('API-02'), ...values } }));

  expect(await read(api, `Account/${id}`)).toMatchObject({ website: null, sicCode: null });
  expect(await read(api, `Account/${allowed.id}`)).toMatchObject(values);
});

test('API-02.6: a hidden field cannot be read, searched or sorted by', { tag: '@critical' }, async ({
  actAs,
  createRecord,
}) => {
  const { api: user } = await actAs(restricted);
  const { api: unrestricted } = await actAs({ data: { Account: editAll } });
  const { id, name } = await createRecord('Account', values);
  const own = where('equals', 'name', name).toString();
  const byHidden = where('equals', 'sicCode', values.sicCode).toString();

  const record = await read(user, `Account/${id}`);
  const { list } = await read<Page>(user, `Account?${own}&select=sicCode,website`);
  expect(record).toHaveProperty('website', values.website);
  expect(record).not.toHaveProperty('sicCode');
  expect(list).toHaveLength(1);
  expect(list[0]).not.toHaveProperty('sicCode');
  await expect(await user.get(`Account?${byHidden}`)).toHaveStatus(400);
  await expect(await user.get(`Account?${own}&orderBy=sicCode`)).toHaveStatus(400);

  expect(await read(unrestricted, `Account/${id}`)).toHaveProperty('sicCode', values.sicCode);
  await ok(await unrestricted.get(`Account?${byHidden}&maxSize=1`));
  await ok(await unrestricted.get(`Account?${own}&orderBy=sicCode`));
});
