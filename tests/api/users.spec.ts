import { mergeTests } from '@playwright/test';
import { createRecord, logInStatus } from '../../src/api';
import { env } from '../../src/env';
import { extraRoleId } from '../../src/extra-roles';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { expectNewPassword, expectOldPassword } from '../../src/passwords';
import { test as adminTest } from '../../src/temporary-admins';
import { expectInvalid, idsStarting, ok, read, test as restTest } from './rest-support';
import {
  createPlainPortalUser,
  createTeams,
  expectEveryFieldRefused,
  expectOnlyOwnFieldsSaved,
  newValues,
  readUser,
  sortedIds,
} from './user-support';

const test = mergeTests(restTest, adminTest);

test('ADM-01.1: create a User, change the name and make the User inactive and active', async ({ admin }) => {
  const suffix = randomSuffix();
  const { id } = await ok(await admin.post('User', { data: { userName: `adm.${suffix}`, lastName: suffix } }));
  const path = `User/${id}`;
  expect(await read(admin, path)).toMatchObject({
    userName: `adm.${suffix}`,
    name: suffix,
    type: 'regular',
    isActive: true,
  });

  for (const data of [
    { userName: `renamed.${suffix}` },
    { firstName: 'Ada', lastName: `${suffix} changed` },
    { isActive: false },
    { isActive: true },
  ]) {
    await ok(await admin.put(path, { data }));
    expect(await read(admin, path)).toMatchObject(data);
  }
});

test('ADM-01.2: a user name has at most 50 characters, a name part and the title 100', async ({ admin }) => {
  const prefix = `adm.${randomSuffix()}.`;
  // Two bytes each: the limit counts characters.
  const text = 'é'.repeat(100);
  const longest = { userName: prefix.padEnd(50, 'x'), firstName: text, lastName: text, title: text };
  const { id } = await ok(await admin.post('User', { data: longest }));
  const path = `User/${id}`;
  const before = await read(admin, path);
  expect(before).toMatchObject(longest);

  const valid = { ...longest, userName: `${prefix}2` };
  for (const [field, value] of Object.entries(longest)) {
    const data = { [field]: `${value}x` };
    await expectInvalid(await admin.post('User', { data: { ...valid, ...data } }), field, 'maxLength');
    await expectInvalid(await admin.put(path, { data }), field, 'maxLength');
  }
  expect(await idsStarting(admin, 'User', 'userName', prefix)).toEqual([id]);
  expect(await read(admin, path)).toEqual(before);
});

test('ADM-01.3: a user name is required and has only small letters, digits and - _ @ .', async ({ admin }) => {
  const suffix = randomSuffix();
  const userName = `adm-_@.${suffix}`;
  const { id } = await ok(await admin.post('User', { data: { userName, lastName: suffix } }));
  const path = `User/${id}`;
  const before = await read(admin, path);
  expect(before.userName).toBe(userName);

  for (const [value, rule] of [
    [`${userName} x`, 'valid'],
    [`${userName}X`, 'valid'],
    [`${userName}é`, 'valid'],
    [`${userName}+`, 'valid'],
    [`${userName}/`, 'valid'],
    [`${userName}<`, 'valid'],
    ['', 'required'],
    [null, 'required'],
  ] as const) {
    const data = { userName: value };
    await expectInvalid(await admin.post('User', { data: { ...data, lastName: suffix } }), 'userName', rule);
    await expectInvalid(await admin.put(path, { data }), 'userName', rule);
  }
  await expectInvalid(await admin.post('User', { data: { lastName: suffix } }), 'userName', 'required');
  // Every attempt had this last name.
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([id]);
  expect(await read(admin, path)).toEqual(before);
});

test('ADM-01.4: a user name is unique among all Users who are not deleted', async ({ admin }) => {
  const suffix = randomSuffix();
  const userName = `adm.${suffix}`;
  const create = (name: string) => admin.post('User', { data: { userName: name, lastName: suffix } });
  const first = await ok(await create(userName));
  const second = await ok(await create(`${userName}.2`));
  const expectTaken = async () => {
    await expect(await create(userName)).toHaveStatus(409);
    await expect(await admin.put(`User/${second.id}`, { data: { userName } })).toHaveStatus(409);
    expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([first.id, second.id].sort());
    expect((await read(admin, `User/${second.id}`)).userName).toBe(`${userName}.2`);
  };

  await expectTaken();
  // The name of an inactive User is taken too.
  await ok(await admin.put(`User/${first.id}`, { data: { isActive: false } }));
  await expectTaken();

  await ok(await admin.delete(`User/${first.id}`));
  await ok(await admin.put(`User/${second.id}`, { data: { userName } }));
  expect((await read(admin, `User/${second.id}`)).userName).toBe(userName);
});

test('ADM-01.5: only an administrator can create a User', { tag: '@critical' }, async ({
  actAs,
  admin,
  apiAs,
  createAdmin,
  removeIfCreated,
}) => {
  const { api: regular } = await actAs('userAndTeamReader');
  const portal = await apiAs(await createPlainPortalUser(admin));
  const suffix = randomSuffix();
  const data = { userName: `adm.${suffix}`, lastName: suffix };
  // The User may read Users, so the refusal is about creating one.
  await ok(await regular.get('User?maxSize=1'));

  for (const sender of [regular, portal]) {
    for (const type of ['regular', 'admin']) {
      const answer = await removeIfCreated(await sender.post('User', { data: { ...data, type } }));
      await expect(answer).toHaveStatus(403);
    }
  }
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([]);

  const { id } = await ok(await (await apiAs(await createAdmin())).post('User', { data }));
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([id]);
});

test('ADM-02.1: regular Users, administrators and portal Users get in only where they belong', async ({
  admin,
  apiAs,
  createAdmin,
  createUser,
}) => {
  const regular = await createUser();
  const administrator = await createAdmin();
  const portal = await createPlainPortalUser(admin);

  // Roles can be read only by administrators.
  await expect(await (await apiAs(administrator)).get('Role?maxSize=1')).toHaveStatus(200);
  for (const user of [regular, portal]) {
    const api = await apiAs(user);
    await expect(await api.get('App/user')).toHaveStatus(200);
    await expect(await api.get('Role?maxSize=1')).toHaveStatus(403);
  }
  // A portal User does not get into the application itself, and nobody else into the portal.
  expect(await logInStatus(portal.userName, env.userPassword)).toBe(401);
  for (const { userName } of [regular, administrator]) {
    expect(await logInStatus(userName, env.userPassword, portal.portalId)).toBe(401);
  }
});

test('ADM-02.2: a User cannot get a type that is internal or unknown', async ({
  admin,
  createUser,
  removeAfterTest,
  removeIfCreated,
}) => {
  const suffix = randomSuffix();
  const user = await createUser();
  removeAfterTest(user.id);
  const path = `User/${user.id}`;
  const before = await read(admin, path);

  for (const [type, status] of [['system', 403], ['super-admin', 403], ['manager', 400], ['Admin', 400]] as const) {
    const data = { userName: `adm.${suffix}`, lastName: suffix, type };
    await expect(await removeIfCreated(await admin.post('User', { data }))).toHaveStatus(status);
    await expect(await admin.put(path, { data: { type } })).toHaveStatus(status);
  }
  expect(await read(admin, path)).toEqual(before);
  // The name of the refused Users is still free, and the same request works with a type that is allowed.
  const { id } = await ok(await admin.post('User', { data: { userName: `adm.${suffix}`, lastName: suffix, type: 'regular' } }));
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([id]);
});

test('ADM-02.3: a change of the type gives and takes the rights of an administrator', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createUser,
  removeAfterTest,
}) => {
  const user = await createUser();
  removeAfterTest(user.id);
  const api = await apiAs(user);
  for (const [type, status] of [['admin', 200], ['regular', 403]] as const) {
    await ok(await admin.put(`User/${user.id}`, { data: { type } }));
    await expect(await api.get('Role?maxSize=1')).toHaveStatus(status);
  }
});

test('ADM-04.1: a User with the right changes only their profile, not their rights', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createUser,
  removeAfterTest,
}) => {
  const teams = await createTeams(admin);
  const user = await createUser({ rolesIds: [extraRoleId('ownUser')], ...teams });
  // For the case that EspoCRM lets the User become an administrator.
  removeAfterTest(user.id);
  const values = await newValues(admin, teams);

  const api = await apiAs(user);
  await expectOnlyOwnFieldsSaved(api, admin, user.id, values);
  await expectOldPassword(user, String(values.password));
  // Not an administrator.
  await expect(await api.get('Role?maxSize=1')).toHaveStatus(403);
});

test('ADM-04.2: a User without the right changes nothing on their record', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createUser,
  removeAfterTest,
}) => {
  const teams = await createTeams(admin);
  const user = await createUser({ rolesIds: [extraRoleId('ownUserReadOnly')], ...teams });
  removeAfterTest(user.id);
  const values = await newValues(admin, teams);
  const api = await apiAs(user);
  await expect(await api.get(`User/${user.id}`)).toHaveStatus(200);

  await expectEveryFieldRefused(api, admin, user, values);
});

test('ADM-04.3: nobody but an administrator changes the record of another User', { tag: '@critical' }, async ({
  actAs,
  admin,
  apiAs,
  createUser,
  removeAfterTest,
}) => {
  const teams = await createTeams(admin);
  const target = await createUser(teams);
  removeAfterTest(target.id);
  const portalUser = await createPlainPortalUser(admin);
  const values = await newValues(admin, teams);
  const { api, user } = await actAs('userAndTeamReader');
  // The User may read the record and edit their own, so the refusals are about the record of another User.
  await expect(await api.get(`User/${target.id}`)).toHaveStatus(200);
  await ok(await api.put(`User/${user.id}`, { data: { title: 'Own' } }));

  await expectEveryFieldRefused(api, admin, target, values);
  await expectEveryFieldRefused(await apiAs(portalUser), admin, target, { ...values, title: 'Second' });
});

test('ADM-04.4: a portal User changes nothing on their record', { tag: '@critical' }, async ({
  admin,
  apiAs,
  removeAfterTest,
}) => {
  const user = await createPlainPortalUser(admin);
  removeAfterTest(user.id);
  const values = await newValues(admin, await createTeams(admin));
  const api = await apiAs(user);
  await expect(await api.get(`User/${user.id}`)).toHaveStatus(200);

  await expectEveryFieldRefused(api, admin, user, values);
});

test('ADM-04.5: the administrator changes every field of another User', async ({
  admin,
  createUser,
  removeAfterTest,
}) => {
  const teams = await createTeams(admin);
  const user = await createUser(teams);
  removeAfterTest(user.id);
  const portalUser = await createPlainPortalUser(admin);
  const values = await newValues(admin, teams);

  const { password, type, portalsIds, portalRolesIds, ...others } = values;
  await ok(await admin.put(`User/${user.id}`, { data: { password } }));
  await expectNewPassword(user, String(password));

  for (const [id, data] of [
    [user.id, others],
    // On its own, because EspoCRM empties the authentication method when the type changes.
    [user.id, { type }],
    [portalUser.id, { portalsIds, portalRolesIds }],
  ] as const) {
    await ok(await admin.put(`User/${id}`, { data }));
    expect(sortedIds(await read(admin, `User/${id}`))).toMatchObject(sortedIds(data));
  }
});

test('ADM-04.6: administrators cannot make themselves inactive or change their own type', async ({
  admin,
  apiAs,
  createAdmin,
}) => {
  const user = await createAdmin();
  const api = await apiAs(user);
  const path = `User/${user.id}`;
  await ok(await api.put(path, { data: { isActive: false, type: 'regular', title: 'Changed' } }));
  expect(await read(admin, path)).toMatchObject({ isActive: true, type: 'admin', title: 'Changed' });

  // Another administrator can do both.
  const data = { isActive: false, type: 'regular' };
  await ok(await admin.put(path, { data }));
  expect(await read(admin, path)).toMatchObject(data);
});

test('ADM-04.10: a User gets no role or team through the links of a record', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createUser,
}) => {
  const [team, own] = (await createTeams(admin)).teamsIds as [string, string];
  const roles = [extraRoleId('userAndTeamReader')];
  const user = await createUser({ rolesIds: roles, teamsIds: [own] });
  const api = await apiAs(user);
  const roleId = extraRoleId('accountFull');
  const before = await readUser(admin, user.id);
  // The User may edit their record and read the team.
  await ok(await api.get(`Team/${team}`));

  for (const [path, id] of [
    [`User/${user.id}/roles`, roleId],
    [`User/${user.id}/teams`, team],
    [`Role/${roleId}/users`, user.id],
    [`Team/${team}/users`, user.id],
  ] as const) {
    await expect(await api.post(path, { data: { id } })).toHaveStatus(403);
    expect(await readUser(admin, user.id), path).toEqual(before);
  }
  await expect(await api.get('Account?maxSize=1')).toHaveStatus(403);

  // The administrator gives both, on the record: the first three links are read-only for everyone.
  const data = { rolesIds: [...roles, roleId], teamsIds: [own, team] };
  await ok(await admin.put(`User/${user.id}`, { data }));
  expect(sortedIds(await read(admin, `User/${user.id}`))).toMatchObject(sortedIds(data));
  await ok(await api.get('Account?maxSize=1'));
});

test('ADM-05.1: a deleted User is out at once, and their records stay', { tag: '@critical' }, async ({
  actAs,
  admin,
  api,
  uniqueName,
}) => {
  const { api: session, user } = await actAs('accountFull');
  const account = await createRecord(session, 'Account', { name: uniqueName('ADM-05'), assignedUserId: user.id });
  const before = await read(api, `Account/${account.id}`);
  expect(before).toMatchObject({ assignedUserId: user.id, createdById: user.id });
  await ok(await api.get(`User/${user.id}`));

  await ok(await admin.delete(`User/${user.id}`));
  await expect(await session.get('App/user')).toHaveStatus(401);
  expect(await logInStatus(user.userName, env.userPassword)).toBe(401);
  await expect(await api.get(`User/${user.id}`)).toHaveStatus(404);

  // The account keeps the ID of the User, but there is no name for it any more.
  expect(await read(api, `Account/${account.id}`)).toEqual({ ...before, assignedUserName: null, createdByName: null });
});

test('ADM-05.2: administrators cannot delete themselves', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createAdmin,
  createUser,
}) => {
  const user = await createAdmin();
  const api = await apiAs(user);
  const other = await createUser();
  const deleteMany = (...ids: string[]) =>
    api.post('MassAction', { data: { entityType: 'User', action: 'delete', params: { ids }, data: {} } });

  await expect(await api.delete(`User/${user.id}`)).toHaveStatus(403);
  await expect(await deleteMany(user.id, other.id)).toHaveStatus(403);
  await expect(await api.get('App/user')).toHaveStatus(200);
  expect((await read(admin, `User/${other.id}`)).deleted).toBe(false);

  // Both requests work for someone else.
  await ok(await deleteMany(other.id));
  expect((await read(admin, `User/${other.id}`)).deleted).toBe(true);
  await ok(await admin.delete(`User/${user.id}`));
  await expect(await api.get('App/user')).toHaveStatus(401);
});

test('ADM-05.3: other Users cannot delete a User, nor themselves', { tag: '@critical' }, async ({
  actAs,
  admin,
  apiAs,
  createUser,
}) => {
  const target = await createUser();
  const { api: regular, user } = await actAs('userAndTeamReader');
  const portalUser = await createPlainPortalUser(admin);
  const portal = await apiAs(portalUser);
  await ok(await regular.get(`User/${target.id}`));

  for (const [sender, id] of [[regular, target.id], [regular, user.id], [portal, target.id], [portal, portalUser.id]] as const) {
    await expect(await sender.delete(`User/${id}`)).toHaveStatus(403);
    expect((await read(admin, `User/${id}`)).deleted).toBe(false);
  }
  await ok(await admin.delete(`User/${target.id}`));
  expect((await read(admin, `User/${target.id}`)).deleted).toBe(true);
});
