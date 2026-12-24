import { expect } from '../../src/fixtures';
import { ok, read, test, where } from './rest-support';

const editor = { create: 'yes', read: 'all', edit: 'all' } as const;
const skip = (value: string) => ({ 'X-Skip-Duplicate-Check': value });
const version = (value: number | string) => ({ 'X-Version-Number': String(value) });

test('API-05.1: a duplicate is refused unless the header says to skip the check', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs({ data: { Account: editor } });
  const name = uniqueName('API-05');
  const data = { name };
  const named = `Account?${where('equals', 'name', name).toString()}`;
  const first = await ok(await user.post('Account', { data }));

  // Only the word "true" skips the check, in any letter case.
  for (const headers of [{}, skip('false'), skip('1'), skip('')]) {
    const response = await user.post('Account', { data, headers });
    await expect(response).toHaveStatus(409);
    expect(response.headers()['x-status-reason']).toBe('duplicate');
    expect(await response.json()).toEqual([expect.objectContaining({ id: first.id, name })]);
  }
  expect(await read(api, named)).toMatchObject({ total: 1 });

  await ok(await user.post('Account', { data, headers: skip('true') }));
  await ok(await user.post('Account', { data, headers: skip('TRUE') }));

  expect(await read(api, named)).toMatchObject({ total: 3 });
});

test('API-05.2: the duplicate check shows a User no more than they may read', { tag: '@critical' }, async ({
  actAs,
  createRecord,
}) => {
  const { name, id } = await createRecord('Account', { sicCode: '4321' });
  const data = { name };
  const { api: full } = await actAs({ data: { Account: editor } });
  const { api: noSicCode } = await actAs({
    data: { Account: editor },
    fieldData: { Account: { sicCode: { read: 'no', edit: 'no' } } },
  });
  const { api: ownOnly } = await actAs({ data: { Account: { create: 'yes', read: 'own' } } });

  const [all, filtered] = [await full.post('Account', { data }), await noSicCode.post('Account', { data })];

  await expect(all).toHaveStatus(409);
  expect(await all.json()).toEqual([expect.objectContaining({ id, sicCode: '4321' })]);
  await expect(filtered).toHaveStatus(409);
  const [duplicate] = (await filtered.json()) as Record<string, unknown>[];
  expect(duplicate).toMatchObject({ id });
  expect(duplicate).not.toHaveProperty('sicCode');
  // A record that the User may not read is not reported as a duplicate at all.
  await ok(await ownOnly.post('Account', { data }));
});

/** The types that have optimistic concurrency control without any change of metadata. */
const versioned = ['Account', 'Opportunity', 'Case', 'Task', 'KnowledgeBaseArticle', 'EmailTemplate'];

for (const type of versioned) {
  test(`API-05.3: an update with an outdated version of a record is refused (${type})`, async ({
    actAs,
    api,
    createRecord,
  }) => {
    const access = { data: { [type]: editor } };
    const [{ api: first }, { api: second }] = [await actAs(access), await actAs(access)];
    const { id } = await createRecord(type, { description: 'original' });
    const path = `${type}/${id}`;
    const seen = await read(first, path);
    expect(seen.versionNumber).toBe(1);
    await ok(await second.put(path, { data: { description: 'by the second' } }));
    const before = await read(api, path);

    const response = await first.put(path, { data: { description: 'by the first' }, headers: version(1) });

    await expect(response).toHaveStatus(409);
    expect(response.headers()['x-status-reason']).toBe('modified');
    expect(await response.json()).toEqual({ values: { description: 'by the second' }, versionNumber: 2 });
    expect(await read(api, path)).toEqual(before);

    await ok(await first.put(path, { data: { description: 'by the first' }, headers: version(2) }));
    expect(await read(api, path)).toMatchObject({ description: 'by the first', versionNumber: 3 });
  });
}

test('API-05.4: only the current version number is accepted for a changed field', async ({
  actAs,
  api,
  createRecord,
}) => {
  const { api: user } = await actAs({ data: { Account: editor } });
  const { id } = await createRecord('Account', { description: 'first' });
  const path = `Account/${id}`;
  await ok(await user.put(path, { data: { description: 'second' }, headers: version(1) }));
  const before = await read(api, path);
  const data = { description: 'third' };

  // One below, one above and not a number.
  for (const number of [1, 3, 'two']) {
    await expect(await user.put(path, { data, headers: version(number) })).toHaveStatus(409);
  }
  expect(await read(api, path)).toEqual(before);

  // Nothing would be overwritten when the sent value is the saved one.
  await ok(await user.put(path, { data: { description: 'second' }, headers: version(1) }));
  const { versionNumber } = await read(api, path);
  await ok(await user.put(path, { data, headers: version(versionNumber as number) }));
  expect(await read(api, path)).toMatchObject(data);
});

test('API-05.5: without the header, or for a type without the control, an update is not refused', async ({
  actAs,
  createRecord,
}) => {
  const { api: user } = await actAs({ data: { Account: editor, Lead: editor } });
  const account = await createRecord('Account');
  const lead = await createRecord('Lead');
  await ok(await user.put(`Account/${account.id}`, { data: { description: 'first' } }));
  await ok(await user.put(`Lead/${lead.id}`, { data: { description: 'first' } }));

  await ok(await user.put(`Account/${account.id}`, { data: { description: 'second' } }));
  await ok(await user.put(`Lead/${lead.id}`, { data: { description: 'second' }, headers: version(99) }));

  expect(await read(user, `Account/${account.id}`)).toMatchObject({ description: 'second' });
  const saved = await read(user, `Lead/${lead.id}`);
  expect(saved.description).toBe('second');
  expect(saved).not.toHaveProperty('versionNumber');
});

test('API-05.6: a User without edit access is refused before the version is compared', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
}) => {
  const { api: reader } = await actAs({ data: { Account: { read: 'all', edit: 'no' } } });
  const { api: user } = await actAs({ data: { Account: editor } });
  const { id } = await createRecord('Account', { description: 'first' });
  const path = `Account/${id}`;
  const before = await read(api, path);
  const data = { description: 'second' };

  await expect(await reader.put(path, { data, headers: version(99) })).toHaveStatus(403);

  expect(await read(api, path)).toEqual(before);
  await expect(await user.put(path, { data, headers: version(99) })).toHaveStatus(409);
});

