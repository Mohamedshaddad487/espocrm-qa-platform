import { accessStatus, apiKeyAuth, hmacAuth, openApi, readJson, type EspoRecord } from '../../src/api';
import type { ApiUser } from '../../src/builders';
import { expect, test } from '../../src/fixtures';

// Here because EspoCRM writes the secret key of an API User into its configuration. Keys and
// signatures are secrets, and the log is public. So these tests compare only statuses and records.

const leadAccess = { data: { Lead: { create: 'yes', read: 'own', edit: 'own', delete: 'own' } } } as const;

/** The status of `GET App/user`, signed with these keys. */
const signedStatus = ({ apiKey, secretKey }: Pick<ApiUser, 'apiKey' | 'secretKey'>) =>
  accessStatus(hmacAuth(apiKey, secretKey, 'GET', 'App/user'));

test('AUTH-24.1: signed requests of each method are accepted', async ({ createApiUser, createRole, uniqueName }) => {
  const role = await createRole(leadAccess);
  const { id: userId, apiKey, secretKey } = await createApiUser('Hmac', { rolesIds: [role.id] });
  const client = await openApi();
  const send = (method: string, path: string, options: { data?: object; params?: Record<string, number> } = {}) =>
    client.fetch(path, { method, headers: hmacAuth(apiKey, secretKey, method, path), ...options });

  const lastName = uniqueName('Lead');
  const lead = await readJson<EspoRecord>(await send('POST', 'Lead', { data: { lastName, assignedUserId: userId } }));
  expect(lead).toMatchObject({ lastName, createdById: userId });
  await expect(await send('PUT', `Lead/${lead.id}`, { data: { title: 'Signed' } })).toHaveStatus(200);
  expect(await readJson(await send('GET', `Lead/${lead.id}`))).toMatchObject({ lastName, title: 'Signed' });
  // The query is not part of the signature.
  const list = await readJson<{ list: EspoRecord[] }>(await send('GET', 'Lead', { params: { maxSize: 5 } }));
  expect(list.list.map(({ id }) => id)).toContain(lead.id);
  await expect(await send('DELETE', `Lead/${lead.id}`)).toHaveStatus(200);
  await expect(await send('GET', `Lead/${lead.id}`)).toHaveStatus(404);
  await client.dispose();
});

test('AUTH-24.2: a request with a wrong signature is refused', async ({
  admin,
  createApiUser,
  createRecord,
  createRole,
}) => {
  const role = await createRole(leadAccess);
  const { id: userId, apiKey, secretKey } = await createApiUser('Hmac', { rolesIds: [role.id] });
  const other = await createApiUser('Hmac', { rolesIds: [role.id] });
  const lead = await createRecord('Lead', { assignedUserId: userId, title: 'Old' });
  const path = `Lead/${lead.id}`;
  const client = await openApi();
  const change = async (headers: Record<string, string>) =>
    (await client.put(path, { headers, data: { title: 'New' } })).status();
  const title = async () => (await readJson<EspoRecord>(await admin.get(path))).title;

  const refused = {
    'the secret key of another User': hmacAuth(apiKey, other.secretKey, 'PUT', path),
    'the signature of another method': hmacAuth(apiKey, secretKey, 'GET', path),
    'the signature of another path': hmacAuth(apiKey, secretKey, 'PUT', 'Lead'),
    'an unknown API key': hmacAuth('unknown-key', secretKey, 'PUT', path),
    'the API key without a signature': apiKeyAuth(apiKey),
  };
  for (const [name, headers] of Object.entries(refused)) {
    expect(await change(headers), name).toBe(401);
    expect(await title(), name).toBe('Old');
  }
  expect(await change(hmacAuth(apiKey, secretKey, 'PUT', path))).toBe(200);
  expect(await title()).toBe('New');
  await client.dispose();
});

test('AUTH-24.3: new keys end the old ones', async ({ admin, createApiUser }) => {
  const old = await createApiUser('Hmac');
  expect(await signedStatus(old)).toBe(200);

  const generated = await readJson<ApiUser>(
    await admin.post('UserSecurity/apiKey/generate', { data: { id: old.id } }),
  );
  expect(await signedStatus(generated)).toBe(200);
  expect(await signedStatus(old), 'both old keys').toBe(401);
  expect(await signedStatus({ apiKey: generated.apiKey, secretKey: old.secretKey }), 'the old secret key').toBe(401);
});

test('AUTH-24.4: an inactive API User is refused', async ({ admin, createApiUser }) => {
  const user = await createApiUser('Hmac');
  const setActive = async (isActive: boolean) =>
    expect((await admin.put(`User/${user.id}`, { data: { isActive } })).status()).toBe(200);

  expect(await signedStatus(user)).toBe(200);
  await setActive(false);
  expect(await signedStatus(user)).toBe(401);
  await setActive(true);
  expect(await signedStatus(user)).toBe(200);
});
