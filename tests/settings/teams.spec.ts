import type { APIRequestContext } from '@playwright/test';
import { createRecord } from '../../src/api';
import { env } from '../../src/env';
import { extraRoleId } from '../../src/extra-roles';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { LoginPage } from '../../src/pages/login-page';
import { TeamPage } from '../../src/pages/team-page';
import { idsStarting, linkedIds, ok, read, test } from '../api/rest-support';

// EspoCRM writes its configuration when a team gets a member through the team, changes its roles or is
// deleted. So these tests are here, where no other test runs at the same time.

const createTeam = (admin: APIRequestContext, data: Record<string, unknown> = {}) =>
  createRecord(admin, 'Team', { name: `Team ${randomSuffix()}`, ...data });

test('ADM-06.4: a role of the team ends when the team loses the role or the member', async ({
  admin,
  apiAs,
  createRecord: createSalesRecord,
  createUser,
}) => {
  const account = await createSalesRecord('Account');
  const rolesIds = [extraRoleId('accountReader')];
  const team = await createTeam(admin, { rolesIds });
  const user = await createUser();
  const api = await apiAs(user);
  const members = `Team/${team.id}/users`;
  const data = { id: user.id };

  await expect(await api.get(`Account/${account.id}`)).toHaveStatus(403);
  for (const [change, status] of [
    [() => admin.post(members, { data }), 200],
    [() => admin.put(`Team/${team.id}`, { data: { rolesIds: [] } }), 403],
    [() => admin.put(`Team/${team.id}`, { data: { rolesIds } }), 200],
    [() => admin.delete(members, { data }), 403],
  ] as const) {
    await ok(await change());
    await expect(await api.get(`Account/${account.id}`)).toHaveStatus(status);
  }
});

test('ADM-06.5: only an administrator creates, changes and deletes teams and their members', async ({
  admin,
  apiAs,
  createPortalUser,
  createUser,
}) => {
  const member = await createUser();
  const team = await createTeam(admin);
  await ok(await admin.post(`Team/${team.id}/users`, { data: { id: member.id } }));
  const user = await createUser({ rolesIds: [extraRoleId('userAndTeamReader')] });
  const regular = await apiAs(user);
  const portal = await apiAs(await createPortalUser({}));
  const path = `Team/${team.id}`;
  // The User may read the team, so the refusals are about the changes.
  await ok(await regular.get(path));
  const before = await read(admin, path);
  const name = `ADM-06 ${randomSuffix()}`;
  const empty = await createTeam(admin);

  const requests = (sender: APIRequestContext) => [
    () => sender.post('Team', { data: { name } }),
    () => sender.put(path, { data: { name: `${team.name} changed`, rolesIds: [extraRoleId('accountFull')] } }),
    () => sender.post(`${path}/users`, { data: { id: user.id } }),
    () => sender.delete(`${path}/users`, { data: { id: member.id } }),
    () => sender.delete(`Team/${empty.id}`),
  ];
  for (const sender of [regular, portal]) {
    for (const send of requests(sender)) await expect(await send()).toHaveStatus(403);
  }
  expect(await idsStarting(admin, 'Team', 'name', name)).toEqual([]);
  expect(await read(admin, path)).toEqual(before);
  expect(await linkedIds(admin, `${path}/users`)).toEqual([member.id]);
  expect((await read(admin, `Team/${empty.id}`)).deleted).toBe(false);

  for (const send of requests(admin)) await ok(await send());
  expect(await idsStarting(admin, 'Team', 'name', name)).toHaveLength(1);
  expect((await read(admin, path)).name).toBe(`${team.name} changed`);
  expect(await linkedIds(admin, `${path}/users`)).toEqual([user.id]);
  expect((await read(admin, `Team/${empty.id}`)).deleted).toBe(true);
});

test('ADM-07.3: a team cannot be deleted while it has a member, active or not', async ({ admin, createUser }) => {
  const team = await createTeam(admin);
  const path = `Team/${team.id}`;
  const [first, second] = [await createUser({ teamsIds: [team.id] }), await createUser({ teamsIds: [team.id] })];
  const expectRefused = async () => {
    await expect(await admin.delete(path)).toHaveStatus(409);
    expect((await read(admin, path)).deleted).toBe(false);
  };

  await expectRefused();
  await ok(await admin.delete(`${path}/users`, { data: { id: first.id } }));
  await ok(await admin.put(`User/${second.id}`, { data: { isActive: false } }));
  await expectRefused();

  // The mass action deletes the teams without members only.
  const empty = await createTeam(admin);
  const params = { ids: [team.id, empty.id] };
  const result = await ok(await admin.post('MassAction', { data: { entityType: 'Team', action: 'delete', params, data: {} } }));
  expect(result).toMatchObject({ count: 1, ids: [empty.id] });
  expect((await read(admin, path)).deleted).toBe(false);

  await ok(await admin.put(`User/${second.id}`, { data: { teamsIds: [] } }));
  await ok(await admin.delete(path));
  expect((await read(admin, path)).deleted).toBe(true);
});

test('ADM-07.4: a portal User cannot be a member of a team', async ({ admin, createPortalUser, createUser }) => {
  const team = await createTeam(admin);
  const portalUser = await createPortalUser({});
  const regular = await createUser();
  const members = `Team/${team.id}/users`;

  await expect(await admin.post(members, { data: { id: portalUser.id } })).toHaveStatus(403);
  // On the record of the User, EspoCRM ignores the team.
  await ok(await admin.put(`User/${portalUser.id}`, { data: { teamsIds: [team.id] } }));
  expect(await linkedIds(admin, members)).toEqual([]);

  await ok(await admin.post(members, { data: { id: regular.id } }));
  expect(await linkedIds(admin, members)).toEqual([regular.id]);
});

test('ADM-07.6: the page of a team refuses to remove it until it has no member', async ({ page, admin, createUser }) => {
  const team = await createTeam(admin);
  const user = await createUser({ teamsIds: [team.id] });
  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.logIn(env.adminUserName, env.adminPassword);
  await expect(loginPage.userMenu).toBeVisible();
  const teamPage = new TeamPage(page);

  await teamPage.goto(team.id);
  await expect(teamPage.member(user.id)).toBeVisible();
  await teamPage.remove();
  await expect(teamPage.hasUsersMessage).toBeVisible();
  expect((await read(admin, `Team/${team.id}`)).deleted).toBe(false);

  await page.reload();
  await teamPage.chooseMemberAction(user.id, 'Unlink');
  await page.getByRole('dialog').getByRole('button', { name: 'Unlink' }).click();
  await expect(teamPage.member(user.id)).toBeHidden();
  await teamPage.remove();
  await expect(page).toHaveURL(/#Team$/);
  expect((await read(admin, `Team/${team.id}`)).deleted).toBe(true);
});

test('ADM-08.4: a User who leaves the default team through the team has no default team', async ({
  admin,
  createUser,
}) => {
  const [team, other] = [await createTeam(admin), await createTeam(admin)];
  const user = await createUser({ teamsIds: [team.id, other.id], defaultTeamId: team.id });
  for (const [left, defaultTeamId] of [[other, team.id], [team, null]] as const) {
    await ok(await admin.delete(`Team/${left.id}/users`, { data: { id: user.id } }));
    expect((await read(admin, `User/${user.id}`)).defaultTeamId).toBe(defaultTeamId);
  }
});
