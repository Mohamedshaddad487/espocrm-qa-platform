import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { EspoRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { expect, test as base } from '../../src/fixtures';
import type { RoleDefinition } from '../../src/roles';

export interface Actor {
  api: APIRequestContext;
  user: TestUser;
}

/** Users of the same rights can share a role, so each worker creates one for each definition. */
const roles = new Map<string, string>();

export const test = base.extend<{
  /** A new regular User with one role, so that only this role decides what they may do. */
  actAs: (role: RoleDefinition) => Promise<Actor>;
}>({
  actAs: async ({ createRole, createUser, apiAs }, use) => {
    await use(async (definition) => {
      const key = JSON.stringify(definition);
      const roleId = roles.get(key) ?? (await createRole(definition)).id;
      roles.set(key, roleId);
      const user = await createUser({ rolesIds: [roleId] });
      return { user, api: await apiAs(user) };
    });
  },
});

/** The body of an answer that must be 200. */
export async function ok<T = EspoRecord>(response: APIResponse): Promise<T> {
  await expect(response).toHaveStatus(200);
  return (await response.json()) as T;
}

/** Reads a record, or anything else behind a GET, as a client who must be able to. */
export async function read<T = EspoRecord>(client: APIRequestContext, path: string): Promise<T> {
  return ok<T>(await client.get(path));
}

/** Search parameters for one condition. Tests use it to see their own records only. */
export function where(type: string, attribute: string, value: string): URLSearchParams {
  return new URLSearchParams({
    'where[0][type]': type,
    'where[0][attribute]': attribute,
    'where[0][value]': value,
  });
}

export interface Page<T = EspoRecord> {
  total: number;
  list: T[];
}

/** The IDs of the records linked through `link`, sorted so that they can be compared. */
export async function linkedIds(client: APIRequestContext, path: string): Promise<string[]> {
  const { list } = await read<Page>(client, `${path}?select=id&maxSize=50`);
  return list.map(({ id }) => id).sort();
}

/** A record without the fields that EspoCRM changes on every save. */
export function stableFields(record: EspoRecord): Record<string, unknown> {
  const stable: Record<string, unknown> = { ...record };
  for (const field of ['modifiedAt', 'modifiedById', 'modifiedByName', 'versionNumber', 'streamUpdatedAt']) {
    delete stable[field];
  }
  return stable;
}
