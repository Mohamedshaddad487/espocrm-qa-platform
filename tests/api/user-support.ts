import type { APIRequestContext } from '@playwright/test';
import { createRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { extraRoleId } from '../../src/extra-roles';
import { newPassword, randomSuffix, uniquePhoneNumber } from '../../src/names';
import { expectOldPassword } from '../../src/passwords';
import { expect } from '../../src/fixtures';
import { ok, read, stableFields } from './rest-support';

// Who may change what on a User record. The table in docs/test-cases/users-and-teams.md says the same.

/** Saved for a User who may edit their own record. */
export const ownFields = ['salutationName', 'firstName', 'lastName', 'title', 'phoneNumber'] as const;

/** Only the administrator can change these. EspoCRM ignores them in a request of the User. */
export const adminFields = [
  'password',
  'userName',
  'emailAddress',
  'gender',
  'avatarColor',
  'rolesIds',
  'teamsIds',
  'defaultTeamId',
  'contactId',
  'accountsIds',
  'workingTimeCalendarId',
  'layoutSetId',
  'dashboardTemplateId',
  'authMethod',
  'isActive',
  'type',
] as const;

/** The same, but EspoCRM keeps these only for a portal User, whoever sends them. */
export const portalFields = ['portalsIds', 'portalRolesIds'] as const;

type Field = (typeof ownFields | typeof adminFields | typeof portalFields)[number];
export type FieldValues = Record<Field, unknown>;

/** What a User needs, so that every value of `newValues` is valid for them. */
export type Teams = { teamsIds: string[]; defaultTeamId: string };

export async function createTeams(admin: APIRequestContext): Promise<Teams> {
  const create = async () => (await createRecord(admin, 'Team', { name: `Team ${randomSuffix()}` })).id;
  const teamsIds = [await create(), await create()];
  return { teamsIds, defaultTeamId: teamsIds[0]! };
}

/** A new valid value for each field of a User with these teams. `portalUserId` lends its portal and its role. */
export async function newValues(
  admin: APIRequestContext,
  { teamsIds }: Teams,
  portalUserId: string,
): Promise<FieldValues> {
  const suffix = randomSuffix();
  const createId = async (entityType: string, data: Record<string, unknown> = { name: `New ${suffix}` }) =>
    (await createRecord(admin, entityType, data)).id;
  const { portalsIds, portalRolesIds } = await read(admin, `User/${portalUserId}`);
  return {
    salutationName: 'Dr.',
    firstName: `First ${suffix}`,
    lastName: `Last ${suffix}`,
    title: `Title ${suffix}`,
    phoneNumber: uniquePhoneNumber(),
    password: newPassword(),
    userName: `new.${suffix}`,
    emailAddress: `new.${suffix}@example.com`,
    gender: 'Neutral',
    avatarColor: '#112233',
    rolesIds: [extraRoleId('accountFull')],
    teamsIds: [...teamsIds, await createId('Team')],
    defaultTeamId: teamsIds[1],
    contactId: await createId('Contact', { lastName: `New ${suffix}` }),
    accountsIds: [await createId('Account')],
    workingTimeCalendarId: await createId('WorkingTimeCalendar'),
    layoutSetId: await createId('LayoutSet'),
    dashboardTemplateId: await createId('DashboardTemplate'),
    authMethod: 'ApiKey',
    isActive: false,
    type: 'admin',
    portalsIds,
    portalRolesIds,
  };
}

/** Lists of IDs have no order. */
export function sortedIds(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).map(([field, value]) => [field, field.endsWith('Ids') ? [...(value as string[])].sort() : value]),
  );
}

/** The User as the administrator reads it, without what changes with every request or save. */
async function readUser(admin: APIRequestContext, id: string): Promise<Record<string, unknown>> {
  return { ...stableFields(await read(admin, `User/${id}`)), lastAccess: undefined };
}

const allFields = [...ownFields, ...adminFields, ...portalFields];

/** Checks that EspoCRM refuses each field on its own, and that the administrator may send the same request. */
export async function expectEveryFieldRefused(
  sender: APIRequestContext,
  admin: APIRequestContext,
  target: TestUser,
  values: FieldValues,
): Promise<void> {
  const path = `User/${target.id}`;
  const before = await readUser(admin, target.id);
  for (const field of allFields) {
    await expect(await sender.put(path, { data: { [field]: values[field] } })).toHaveStatus(403);
  }
  expect(await readUser(admin, target.id)).toEqual(before);
  await expectOldPassword(target, String(values.password));

  const { title } = values;
  expect(await ok(await admin.put(path, { data: { title } }))).toMatchObject({ title });
}

/** Checks that a User changes their own profile and nothing else. The other fields are ignored without an error. */
export async function expectOnlyOwnFieldsSaved(
  sender: APIRequestContext,
  admin: APIRequestContext,
  userId: string,
  values: FieldValues,
): Promise<void> {
  const path = `User/${userId}`;
  for (const field of ownFields) {
    await ok(await sender.put(path, { data: { [field]: values[field] } }));
    expect((await read(admin, path))[field], field).toBe(values[field]);
  }
  const before = await readUser(admin, userId);
  for (const field of [...adminFields, ...portalFields]) {
    await ok(await sender.put(path, { data: { [field]: values[field] } }));
    expect(await readUser(admin, userId), field).toEqual(before);
  }
}
