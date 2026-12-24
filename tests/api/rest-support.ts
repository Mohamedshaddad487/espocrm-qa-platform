import type { APIRequestContext, APIResponse } from '@playwright/test';
import { validationFailure, type EspoRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';

export interface Actor {
  api: APIRequestContext;
  user: TestUser;
}

export const test = base.extend<{
  /** A new regular User with one of the roles of `src/extra-roles.ts`, and no other rights. */
  actAs: (role: ExtraRole) => Promise<Actor>;
}>({
  actAs: async ({ createUser, apiAs }, use) => {
    await use(async (role) => {
      const user = await createUser({ rolesIds: [extraRoleId(role)] });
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

/** A 400 that names the field and the broken rule. */
export async function expectInvalid(response: APIResponse, field: string, rule: string): Promise<void> {
  await expect(response).toHaveStatus(400);
  expect(await response.json()).toMatchObject(validationFailure(field, rule));
}

/** The IDs of the records whose `attribute` starts with `prefix`, sorted so that they can be compared. */
export async function idsStarting(
  client: APIRequestContext,
  entityType: string,
  attribute: string,
  prefix: string,
): Promise<string[]> {
  const query = where('startsWith', attribute, prefix).toString();
  const { list } = await read<Page>(client, `${entityType}?${query}&select=id&maxSize=50`);
  return list.map(({ id }) => id).sort();
}

/** The data of several email addresses. The first is the primary one. */
export const emails = (...list: string[]) => ({
  emailAddressData: list.map((emailAddress, i) => ({ emailAddress, primary: i === 0 })),
});

/** The data of several phone numbers, each with its type. The first is the primary one. */
export const phones = (...list: [string, string][]) => ({
  phoneNumberData: list.map(([phoneNumber, type], i) => ({ phoneNumber, type, primary: i === 0 })),
});
