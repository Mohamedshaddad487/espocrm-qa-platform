import type { APIRequestContext } from '@playwright/test';
import { createRecord } from '../../src/api';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { expectInvalid, idsStarting, ok, read, test } from './rest-support';
import { createPlainPortalUser } from './user-support';

const createTeam = (admin: APIRequestContext, data: Record<string, unknown> = {}) =>
  createRecord(admin, 'Team', { name: `Team ${randomSuffix()}`, ...data });

test('ADM-06.1: a team keeps its name, roles, positions, layout set and working time calendar', async ({
  admin,
  uniqueName,
}) => {
  const name = uniqueName('ADM-06');
  const layoutSet = await createRecord(admin, 'LayoutSet', { name });
  const calendar = await createRecord(admin, 'WorkingTimeCalendar', { name });
  const data = {
    name,
    rolesIds: [extraRoleId('accountReader')],
    positionList: ['Lead', 'Member'],
    layoutSetId: layoutSet.id,
    workingTimeCalendarId: calendar.id,
    description: 'First line\nSecond line',
  };
  const { id } = await ok(await admin.post('Team', { data }));
  expect(await read(admin, `Team/${id}`)).toMatchObject(data);

  const change = { name: `${name} changed`, positionList: ['Member'], layoutSetId: null, workingTimeCalendarId: null };
  await ok(await admin.put(`Team/${id}`, { data: change }));
  expect(await read(admin, `Team/${id}`)).toMatchObject({ ...data, ...change });
});

test('ADM-06.2: name and positions have at most 100 characters, and linked records must exist', async ({ admin }) => {
  const prefix = `ADM-06 ${randomSuffix()} `;
  // Two bytes each: the limit counts characters.
  const longest = { name: prefix.padEnd(100, 'é'), positionList: ['é'.repeat(100)] };
  const { id } = await ok(await admin.post('Team', { data: longest }));
  const path = `Team/${id}`;
  const before = await read(admin, path);
  expect(before).toMatchObject(longest);

  for (const [field, value, rule] of [
    ['name', `${longest.name}é`, 'maxLength'],
    ['name', `${prefix}<b>`, 'pattern'],
    ['positionList', ['é'.repeat(101)], 'maxItemLength'],
    ['positionList', ['Lead', ''], 'noEmptyString'],
    ['positionList', 'Lead', 'array'],
  ] as const) {
    const data = { name: `${prefix}2`, [field]: value };
    await expectInvalid(await admin.post('Team', { data }), field, rule);
    await expectInvalid(await admin.put(path, { data: { [field]: value } }), field, rule);
  }
  for (const link of [{ rolesIds: ['no-such-id'] }, { layoutSetId: 'no-such-id' }, { workingTimeCalendarId: 'no-such-id' }]) {
    await expect(await admin.post('Team', { data: { name: `${prefix}2`, ...link } })).toHaveStatus(403);
    await expect(await admin.put(path, { data: link })).toHaveStatus(403);
  }
  expect(await idsStarting(admin, 'Team', 'name', prefix)).toEqual([id]);
  expect(await read(admin, path)).toEqual(before);
});

test('ADM-06.3: a User has the role of a team only while they are in it', { tag: '@critical' }, async ({
  admin,
  apiAs,
  createRecord: createSalesRecord,
  createUser,
}) => {
  const account = await createSalesRecord('Account');
  const team = await createTeam(admin, { rolesIds: [extraRoleId('accountReader')] });
  const other = await createTeam(admin);
  const user = await createUser({ teamsIds: [other.id] });
  const api = await apiAs(user);

  await expect(await api.get(`Account/${account.id}`)).toHaveStatus(403);
  for (const [teamsIds, status] of [[[other.id, team.id], 200], [[other.id], 403]] as const) {
    await ok(await admin.put(`User/${user.id}`, { data: { teamsIds } }));
    await expect(await api.get(`Account/${account.id}`)).toHaveStatus(status);
  }
});

test('ADM-07.1: a member gets one of the positions of the team or none', async ({ admin, createUser }) => {
  const team = await createTeam(admin, { positionList: ['Lead', 'Member'] });
  const other = await createTeam(admin, { positionList: ['Guest'] });
  const user = await createUser({ teamsIds: [team.id, other.id] });
  const setPosition = (position: unknown) => admin.put(`Team/${team.id}/userPosition`, { data: { id: user.id, position } });
  const positions = async () => (await read(admin, `User/${user.id}`)).teamsColumns;
  const none = { [other.id]: { role: null } };

  for (const position of ['Lead', 'Member', null, 'Lead']) {
    await ok(await setPosition(position));
    expect(await positions()).toEqual({ ...none, [team.id]: { role: position } });
  }
  // Unknown, the wrong letter case, of another team, empty and not a text.
  for (const position of ['Boss', 'lead', 'Guest', '', 5]) {
    await expect(await setPosition(position)).toHaveStatus(400);
    expect(await positions()).toEqual({ ...none, [team.id]: { role: 'Lead' } });
  }
});

test('ADM-07.2: only an administrator sets a position', async ({ admin, apiAs, createUser }) => {
  const team = await createTeam(admin, { positionList: ['Lead', 'Member'] });
  const user = await createUser({ rolesIds: [extraRoleId('userAndTeamReader')], teamsIds: [team.id] });
  const path = `Team/${team.id}/userPosition`;
  const member = await apiAs(user);
  await ok(await member.get(`Team/${team.id}`));

  const data = { id: user.id, position: 'Lead' };
  for (const sender of [member, await apiAs(await createPlainPortalUser(admin))]) {
    await expect(await sender.put(path, { data })).toHaveStatus(403);
  }
  expect((await read(admin, `User/${user.id}`)).teamsColumns).toEqual({ [team.id]: { role: null } });
  await ok(await admin.put(path, { data }));
  expect((await read(admin, `User/${user.id}`)).teamsColumns).toEqual({ [team.id]: { role: 'Lead' } });
});

test('ADM-08.1: records of a User who cannot choose teams get the default team', async ({
  admin,
  apiAs,
  createUser,
  uniqueName,
}) => {
  const team = await createTeam(admin);
  const second = await createTeam(admin);
  const foreign = await createTeam(admin);
  const member = async (role: ExtraRole, defaultTeamId: string | null) =>
    apiAs(await createUser({ rolesIds: [extraRoleId(role)], teamsIds: [team.id, second.id], defaultTeamId }));
  const teamsOf = async (sender: APIRequestContext, data: Record<string, unknown> = {}) => {
    const { id } = await ok(await sender.post('Account', { data: { name: uniqueName('ADM-08'), ...data } }));
    return (await read(admin, `Account/${id}`)).teamsIds;
  };
  const assignsNobody = await member('accountAssignsNobody', team.id);
  const teamsLocked = await member('accountTeamsLocked', team.id);

  for (const sender of [assignsNobody, teamsLocked]) {
    for (const data of [{}, { teamsIds: [] }, { teamsIds: [team.id] }]) {
      expect(await teamsOf(sender, data)).toEqual([team.id]);
    }
  }
  for (const role of ['accountAssignsNobody', 'accountTeamsLocked'] as const) {
    expect(await teamsOf(await member(role, null)), `${role} without a default team`).toEqual([]);
  }

  // A team that the User is not in: refused, or ignored where the field is read-only.
  const refused = { name: uniqueName('ADM-08 refused'), teamsIds: [foreign.id] };
  await expect(await assignsNobody.post('Account', { data: refused })).toHaveStatus(403);
  expect(await idsStarting(admin, 'Account', 'name', refused.name)).toEqual([]);
  expect(await teamsOf(teamsLocked, refused)).toEqual([team.id]);
  expect(await idsStarting(admin, 'Account', 'name', refused.name)).toHaveLength(1);
});

test('ADM-08.2: through the API, a User who can choose teams gets exactly the teams of the request', async ({
  admin,
  apiAs,
  createUser,
  uniqueName,
}) => {
  const team = await createTeam(admin);
  const other = await createTeam(admin);
  const user = await createUser({
    rolesIds: [extraRoleId('accountAssignsAnyone')],
    teamsIds: [team.id],
    defaultTeamId: team.id,
  });
  const api = await apiAs(user);
  for (const [data, expected] of [
    [{}, []],
    [{ teamsIds: [other.id] }, [other.id]],
    [{ teamsIds: [team.id] }, [team.id]],
  ] as const) {
    const { id } = await ok(await api.post('Account', { data: { name: uniqueName('ADM-08'), ...data } }));
    expect((await read(admin, `Account/${id}`)).teamsIds).toEqual(expected);
  }
});

test('ADM-08.3: the default team is one of the teams of the User', async ({ admin }) => {
  const suffix = randomSuffix();
  const [team, second, foreign] = [await createTeam(admin), await createTeam(admin), await createTeam(admin)];
  const data = { userName: `adm.${suffix}`, lastName: suffix, teamsIds: [team.id, second.id] };
  const refused = [foreign.id, 'no-such-id'];

  for (const defaultTeamId of refused) {
    await expectInvalid(await admin.post('User', { data: { ...data, defaultTeamId } }), 'defaultTeam', 'isUserTeam');
  }
  const noTeams = { ...data, teamsIds: [], defaultTeamId: team.id };
  await expectInvalid(await admin.post('User', { data: noTeams }), 'defaultTeam', 'isUserTeam');
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([]);

  const { id } = await ok(await admin.post('User', { data: { ...data, defaultTeamId: team.id } }));
  expect(await idsStarting(admin, 'User', 'lastName', suffix)).toEqual([id]);
  const path = `User/${id}`;
  for (const defaultTeamId of refused) {
    await expectInvalid(await admin.put(path, { data: { defaultTeamId } }), 'defaultTeam', 'isUserTeam');
    expect((await read(admin, path)).defaultTeamId).toBe(team.id);
  }
  for (const defaultTeamId of [second.id, null]) {
    await ok(await admin.put(path, { data: { defaultTeamId } }));
    expect((await read(admin, path)).defaultTeamId).toBe(defaultTeamId);
  }
});
