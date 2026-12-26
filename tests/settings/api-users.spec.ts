import type { APIRequestContext } from '@playwright/test';
import { accessStatus, apiKeyAuth, openApi, readJson } from '../../src/api';
import type { ApiUser } from '../../src/builders';
import { expect, test } from '../../src/fixtures';

// Here because EspoCRM writes its configuration when an API User is created. Keys are secrets, and
// the log is public. So these tests compare only statuses and IDs.

const generatePath = 'UserSecurity/apiKey/generate';

const generateStatus = async (client: APIRequestContext, data: object) =>
  (await client.post(generatePath, { data })).status();

/** The status of a request with the API key of this User. */
const keyStatus = ({ apiKey }: ApiUser) => accessStatus(apiKeyAuth(apiKey));

test('AUTH-23.1: a valid key lets its API User in', async ({ createApiUser }) => {
  const users = [await createApiUser('ApiKey'), await createApiUser('ApiKey')];
  for (const { id, apiKey } of users) {
    const client = await openApi(apiKeyAuth(apiKey));
    const { user } = await readJson<{ user: { id: string } }>(await client.get('App/user'));
    expect(user.id).toBe(id);
    await client.dispose();
  }
});

test('AUTH-23.2: an empty, a shortened and a changed key are refused', async ({ createApiUser }) => {
  const { apiKey } = await createApiUser('ApiKey');
  const shortened = apiKey.slice(0, -1);
  const keys = {
    empty: '',
    shortened,
    'changed at the end': `${shortened}x`,
  };
  for (const [name, key] of Object.entries(keys)) {
    expect(await accessStatus(apiKeyAuth(key)), name).toBe(401);
  }
  expect(await accessStatus(apiKeyAuth(apiKey))).toBe(200);
});

test('AUTH-23.3: a new key ends the old one', async ({ admin, createApiUser }) => {
  const user = await createApiUser('ApiKey');
  const other = await createApiUser('ApiKey');
  expect(await keyStatus(user)).toBe(200);

  const generated = await readJson<ApiUser>(await admin.post(generatePath, { data: { id: user.id } }));
  expect(await keyStatus(generated)).toBe(200);
  expect(await keyStatus(user)).toBe(401);
  expect(await keyStatus(other)).toBe(200);
});

test('AUTH-23.4: a Sales Manager and a portal User cannot generate a new key', async ({
  admin,
  apiAs,
  createApiUser,
  createPortalUser,
  shared,
}) => {
  // In team A, so that the Sales Manager can read this User and the refusal is about the key. A
  // portal User cannot read them, so for that one the refusal can have either reason.
  const user = await createApiUser('ApiKey', { teamsIds: [shared.teamAId] });
  const manager = await apiAs('salesManagerA');
  const portalUser = await apiAs(await createPortalUser({}));
  expect((await manager.get(`User/${user.id}`)).status()).toBe(200);
  expect((await portalUser.get(`User/${user.id}`)).status()).toBe(403);
  await expect(await portalUser.get('App/user')).toHaveStatus(200);

  for (const client of [manager, portalUser]) {
    expect(await generateStatus(client, { id: user.id })).toBe(403);
    expect(await keyStatus(user)).toBe(200);
  }
  expect(await generateStatus(admin, { id: user.id })).toBe(200);
  expect(await keyStatus(user)).toBe(401);
});

test('AUTH-23.5: no key is generated without an ID, for an unknown ID or for a regular User', async ({
  admin,
  createApiUser,
  createUser,
}) => {
  const apiUser = await createApiUser('ApiKey');
  const { id } = await createUser();
  expect(await generateStatus(admin, {}), 'no ID').toBe(400);
  expect(await generateStatus(admin, { id: 'no-such-user' }), 'an unknown ID').toBe(404);
  expect(await generateStatus(admin, { id }), 'a regular User').toBe(403);
  expect(await keyStatus(apiUser)).toBe(200);
  expect(await generateStatus(admin, { id: apiUser.id }), 'an API User').toBe(200);
});

test('AUTH-23.6: the key of an inactive API User is refused', async ({ admin, createApiUser }) => {
  const user = await createApiUser('ApiKey');
  const setActive = async (isActive: boolean) =>
    expect((await admin.put(`User/${user.id}`, { data: { isActive } })).status()).toBe(200);

  expect(await keyStatus(user)).toBe(200);
  await setActive(false);
  expect(await keyStatus(user)).toBe(401);
  await setActive(true);
  expect(await keyStatus(user)).toBe(200);
});
