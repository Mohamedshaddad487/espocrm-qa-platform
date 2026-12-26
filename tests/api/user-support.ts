import type { APIRequestContext } from '@playwright/test';
import { createRecord } from '../../src/api';
import { createTestUser, type TestUser } from '../../src/builders';
import { extraRoleId } from '../../src/extra-roles';
import { loadSharedState } from '../../src/shared-state';
import { newPassword, randomSuffix, uniquePhoneNumber } from '../../src/names';
import { expectOldPassword } from '../../src/passwords';
import { expect } from '../../src/fixtures';
import { ok, read, stableFields } from './rest-support';

// Who may change what on a User record. The table in docs/test-cases/users-and-teams.md says the same.

/** Saved for a User who may edit their own record. The avatar is an image that the sender has uploaded. */
export const ownFields = ['salutationName', 'firstName', 'lastName', 'title', 'phoneNumber', 'avatarId'] as const;

/**
 * Only the administrator can change these. EspoCRM ignores them in a request of the User. A role could
 * allow the gender and the avatar colour. The roles of these tests do not.
 */
export const adminFields = [
  'password',
  'userName',
  'emailAddress',
  'gender',
  'avatarColor',
  'rolesIds',
  'teamsIds',
  'teamsColumns',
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

/** EspoCRM keeps these only for a portal User, whoever sends them. */
export const portalFields = ['portalsIds', 'portalRolesIds'] as const;

type Field = (typeof ownFields | typeof adminFields | typeof portalFields)[number];
export type FieldValues = Record<Field, unknown>;

/** What a User needs, so that every value of `newValues` is valid for them. */
export type Teams = { teamsIds: string[]; defaultTeamId: string };

export async function createTeams(admin: APIRequestContext): Promise<Teams> {
  const create = async () =>
    (await createRecord(admin, 'Team', { name: `Team ${randomSuffix()}`, positionList: ['Lead'] })).id;
  const teamsIds = [await create(), await create()];
  return { teamsIds, defaultTeamId: teamsIds[0]! };
}

export const createPortal = async (admin: APIRequestContext) =>
  (await createRecord(admin, 'Portal', { name: `Portal ${randomSuffix()}` })).id;

/**
 * Creates a portal User without a portal role or a contact. The fixture `createPortalUser` creates a
 * portal role, for which EspoCRM writes its configuration.
 */
export async function createPlainPortalUser(admin: APIRequestContext): Promise<TestUser> {
  const portalId = await createPortal(admin);
  const suffix = randomSuffix();
  const data = { type: 'portal', userName: `portal.${suffix}`, lastName: `Portal User ${suffix}`, portalsIds: [portalId] };
  return createTestUser(admin, data, portalId);
}

/** Uploads an image that this client may use as an avatar. */
async function uploadAvatar(client: APIRequestContext): Promise<string> {
  const file =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const data = { name: 'avatar.png', type: 'image/png', role: 'Attachment', relatedType: 'User', field: 'avatar', file };
  return (await ok(await client.post('Attachment', { data }))).id;
}

/** A new valid value for each field of a User with these teams. The avatar is one of the administrator. */
export async function newValues(admin: APIRequestContext, { teamsIds }: Teams): Promise<FieldValues> {
  const suffix = randomSuffix();
  const createId = async (entityType: string, data: Record<string, unknown> = { name: `New ${suffix}` }) =>
    (await createRecord(admin, entityType, data)).id;
  return {
    salutationName: 'Dr.',
    firstName: `First ${suffix}`,
    lastName: `Last ${suffix}`,
    title: `Title ${suffix}`,
    phoneNumber: uniquePhoneNumber(),
    avatarId: await uploadAvatar(admin),
    password: newPassword(),
    userName: `new.${suffix}`,
    emailAddress: `new.${suffix}@example.com`,
    gender: 'Neutral',
    avatarColor: '#112233',
    rolesIds: [extraRoleId('accountFull')],
    teamsIds: [...teamsIds, await createId('Team')],
    teamsColumns: { [teamsIds[0]!]: { role: 'Lead' } },
    defaultTeamId: teamsIds[1],
    contactId: await createId('Contact', { lastName: `New ${suffix}` }),
    accountsIds: [await createId('Account')],
    workingTimeCalendarId: await createId('WorkingTimeCalendar'),
    layoutSetId: await createId('LayoutSet'),
    dashboardTemplateId: await createId('DashboardTemplate'),
    authMethod: 'ApiKey',
    isActive: false,
    type: 'admin',
    portalsIds: [await createPortal(admin)],
    portalRolesIds: [loadSharedState().emptyPortalRoleId],
  };
}

/** Lists of IDs have no order. */
export function sortedIds(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).map(([field, value]) => [field, field.endsWith('Ids') ? [...(value as string[])].sort() : value]),
  );
}

/**
 * The User as the administrator reads it, without what changes with every request or save, and without
 * the keys of an API User, which a failed comparison would print.
 */
export async function readUser(admin: APIRequestContext, id: string): Promise<Record<string, unknown>> {
  const user = stableFields(await read(admin, `User/${id}`));
  for (const field of ['lastAccess', 'apiKey', 'secretKey']) delete user[field];
  return user;
}

const allFields = [...ownFields, ...adminFields, ...portalFields];

/**
 * Checks that EspoCRM refuses each field on its own. The control is the title only, sent by the
 * administrator. ADM-04.5 proves that the administrator can change every field to such values.
 */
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

/**
 * Checks that a User changes their own profile and nothing else. The other fields are ignored without an
 * error. The password cannot be read, so the test has to check it. For `portalFields` this says nothing
 * about the rights of the sender: EspoCRM drops them for every User who is not a portal User.
 */
export async function expectOnlyOwnFieldsSaved(
  sender: APIRequestContext,
  admin: APIRequestContext,
  userId: string,
  values: FieldValues,
): Promise<void> {
  const path = `User/${userId}`;
  const ownValues = { ...values, avatarId: await uploadAvatar(sender) };
  for (const field of ownFields) {
    await ok(await sender.put(path, { data: { [field]: ownValues[field] } }));
    expect((await read(admin, path))[field], field).toBe(ownValues[field]);
  }
  const before = await readUser(admin, userId);
  for (const field of [...adminFields, ...portalFields]) {
    await ok(await sender.put(path, { data: { [field]: values[field] } }));
    expect(await readUser(admin, userId), field).toEqual(before);
  }
}
