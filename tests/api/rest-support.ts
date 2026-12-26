import type { APIRequestContext, APIResponse } from '@playwright/test';
import { validationFailure, type EspoRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';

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

/** An address of exactly `length` characters, built from labels that are not too long by themselves. */
export function emailOfLength(length: number): string {
  const start = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${randomSuffix()}`;
  return `${start}${'d'.repeat(length - start.length - '.com'.length)}.com`;
}

/** The data of several email addresses. The first is the primary one. */
export const emails = (...list: string[]) => ({
  emailAddressData: list.map((emailAddress, i) => ({ emailAddress, primary: i === 0 })),
});

/** The data of several phone numbers, each with its type. The first is the primary one. */
export const phones = (...list: [string, string][]) => ({
  phoneNumberData: list.map(([phoneNumber, type], i) => ({ phoneNumber, type, primary: i === 0 })),
});

/**
 * Checks that `<`, `>` and `=` are refused in each part of an address that has a pattern, on create
 * and on update. `nameField` is the field that holds `name`, and `address` the address field.
 * Returns the record of the control, as it was before the updates, so the test can compare.
 */
export async function expectBadAddressRefused(
  user: APIRequestContext,
  api: APIRequestContext,
  [entityType, nameField, address]: readonly [string, string, string],
  name: string,
): Promise<{ path: string; before: EspoRecord }> {
  const fields = ['City', 'State', 'Country', 'PostalCode'].map((part) => `${address}${part}`);
  // The control: the same values without the character.
  const valid = Object.fromEntries(fields.map((field) => [field, 'ab']));
  const { id } = await ok(await user.post(entityType, { data: { [nameField]: name, ...valid } }));
  const path = `${entityType}/${id}`;
  const before = await read(api, path);
  expect(before).toMatchObject(valid);

  for (const field of fields) {
    for (const value of ['a<b', 'a>b', 'a=b']) {
      const data = { [nameField]: `${name} refused`, ...valid, [field]: value };
      await expectInvalid(await user.post(entityType, { data }), field, 'pattern');
      await expectInvalid(await user.put(path, { data: { [field]: value } }), field, 'pattern');
    }
  }
  return { path, before };
}
