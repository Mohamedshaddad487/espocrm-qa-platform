import { accessStatus, apiKeyAuth, hmacAuth, openApi, readJson, type EspoRecord } from '../../src/api';
import type { ApiUser } from '../../src/builders';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';

// Here because EspoCRM writes the secret key of an API User into its configuration. Keys and
// signatures are secrets, and the log is public. So these tests compare only statuses and records.

/** The status of `GET App/user`, signed with these keys. */
const signedStatus = ({ apiKey, secretKey }: Pick<ApiUser, 'apiKey' | 'secretKey'>) =>
  accessStatus(hmacAuth(apiKey, secretKey, 'GET', 'App/user'));

test('AUTH-24.1: signed requests of each method are accepted', async ({ createApiUser, uniqueName }) => {
  const rolesIds = [extraRoleId('accountOwnRecords')];
  const { id: userId, apiKey, secretKey } = await createApiUser('Hmac', { rolesIds });
  const client = await openApi();
  const send = (method: string, path: string, options: { data?: object; params?: Record<string, number> } = {}) =>
    client.fetch(path, { method, headers: hmacAuth(apiKey, secretKey, method, path), ...options });

  const name = uniqueName('Account');
  const account = await readJson<EspoRecord>(await send('POST', 'Account', { data: { name, assignedUserId: userId } }));
  expect(account).toMatchObject({ name, createdById: userId });
  await expect(await send('PUT', `Account/${account.id}`, { data: { description: 'Signed' } })).toHaveStatus(200);
  expect(await readJson(await send('GET', `Account/${account.id}`))).toMatchObject({ name, description: 'Signed' });
  // The query is not part of the signature.
  const list = await readJson<{ list: EspoRecord[] }>(await send('GET', 'Account', { params: { maxSize: 5 } }));
  expect(list.list.map(({ id }) => id)).toContain(account.id);
  await expect(await send('DELETE', `Account/${account.id}`)).toHaveStatus(200);
  await expect(await send('GET', `Account/${account.id}`)).toHaveStatus(404);
  await client.dispose();
});

test('AUTH-24.2: a request with a wrong signature is refused', async ({
  admin,
  createApiUser,
  createRecord,
}) => {
  const rolesIds = [extraRoleId('accountOwnRecords')];
  const { id: userId, apiKey, secretKey } = await createApiUser('Hmac', { rolesIds });
  const other = await createApiUser('Hmac', { rolesIds });
  const account = await createRecord('Account', { assignedUserId: userId, description: 'Old' });
  const path = `Account/${account.id}`;
  const client = await openApi();
  const change = async (headers: Record<string, string>) =>
    (await client.put(path, { headers, data: { description: 'New' } })).status();
  const description = async () => (await readJson<EspoRecord>(await admin.get(path))).description;

  const refused = {
    'the secret key of another User': hmacAuth(apiKey, other.secretKey, 'PUT', path),
    'the signature of another method': hmacAuth(apiKey, secretKey, 'GET', path),
    'the signature of another path': hmacAuth(apiKey, secretKey, 'PUT', 'Account'),
    'an unknown API key': hmacAuth('unknown-key', secretKey, 'PUT', path),
    'the API key without a signature': apiKeyAuth(apiKey),
  };
  for (const [name, headers] of Object.entries(refused)) {
    expect(await change(headers), name).toBe(401);
    expect(await description(), name).toBe('Old');
  }
  expect(await change(hmacAuth(apiKey, secretKey, 'PUT', path))).toBe(200);
  expect(await description()).toBe('New');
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
