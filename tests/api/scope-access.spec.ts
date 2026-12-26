import type { APIRequestContext } from '@playwright/test';
import { createRecord as create } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { read, where } from './rest-support';

// Every request under test is sent as a regular User. The API User and the administrator only
// prepare records, teams and Users and read the result.

test.describe('ROLE-07: a disabled scope or no role', { tag: '@critical' }, () => {
  const withoutAccounts: { label: string; rolesIds: () => string[] }[] = [
    { label: 'a role that disables accounts', rolesIds: () => [extraRoleId('accountDisabled')] },
    { label: 'a role that does not list accounts', rolesIds: () => [extraRoleId('accountNotListed')] },
    { label: 'no role', rolesIds: () => [] },
  ];

  for (const { label, rolesIds } of withoutAccounts) {
    test(`ROLE-07.1: with ${label}, reading and changing accounts is refused`, async ({
      createUser,
      apiAs,
      createRecord,
      api,
      admin,
      uniqueName,
    }) => {
      const user = await createUser({ rolesIds: rolesIds() });
      const control = await createUser({ rolesIds: [extraRoleId('accountAllActions')] });
      const [refused, allowed] = [await apiAs(user), await apiAs(control)];
      // Assigned to the refused User, so that owning the record is not enough.
      const { id } = await createRecord('Account', { assignedUserId: user.id });
      const contact = await createRecord('Contact');
      const name = uniqueName('ROLE-07');
      const data = { description: name };
      const path = `Account/${id}`;

      const calls: [string, (client: APIRequestContext) => ReturnType<APIRequestContext['get']>][] = [
        ['list', (client) => client.get('Account')],
        ['read', (client) => client.get(path)],
        ['create', (client) => client.post('Account', { data: { name, assignedUserId: user.id } })],
        ['edit', (client) => client.put(path, { data })],
        ['stream', (client) => client.get(`${path}/stream`)],
        ['follow', (client) => client.put(`${path}/subscription`)],
        ['related list', (client) => client.get(`${path}/contacts`)],
        ['link', (client) => client.post(`${path}/contacts`, { data: { id: contact.id } })],
        ['delete', (client) => client.delete(path)],
      ];
      const state = async () => ({
        account: await read(api, path),
        contacts: await read(api, `${path}/contacts`),
        created: await read<{ total: number }>(admin, `Account?${where('equals', 'name', name)}`),
      });
      const before = await state();
      expect(before.created.total).toBe(0);

      for (const [call, send] of calls) await expect(await send(refused), call).toHaveStatus(403);
      expect(await state()).toEqual(before);

      // The same calls work for a User whose role allows them, so each refusal is about the role.
      for (const [call, send] of calls) await expect(await send(allowed), call).toHaveStatus(200);
    });
  }
});

/** Where a User gets a role from. */
type Source = 'User' | 'team';

test.describe('ROLE-08: several roles', { tag: '@critical' }, () => {
  const sources: [Source, Source][] = [
    ['User', 'User'],
    ['User', 'team'],
    ['team', 'User'],
    ['team', 'team'],
  ];

  interface Helpers {
    admin: APIRequestContext;
    createUser: (data: Record<string, unknown>) => Promise<TestUser>;
    uniqueName: (prefix: string) => string;
  }

  /** A new User with these roles, each given to the User or to a new team of the User. */
  async function userWith(roles: [ExtraRole, Source][], { admin, createUser, uniqueName }: Helpers) {
    const rolesIds: string[] = [];
    const teamsIds: string[] = [];
    for (const [role, source] of roles) {
      const roleId = extraRoleId(role);
      if (source === 'User') rolesIds.push(roleId);
      else teamsIds.push((await create(admin, 'Team', { name: uniqueName('Team'), rolesIds: [roleId] })).id);
    }
    return { user: await createUser({ rolesIds, teamsIds }), teamsIds };
  }

  for (const [readsFrom, editsFrom] of sources) {
    test(`ROLE-08.1: the higher level wins, with one role from the ${readsFrom} and one from the ${editsFrom}`, async ({
      admin,
      createUser,
      apiAs,
      createRecord,
      api,
      shared,
      uniqueName,
    }) => {
      const { user } = await userWith(
        [
          ['mergeReads', readsFrom],
          ['mergeEdits', editsFrom],
        ],
        { admin, createUser, uniqueName },
      );
      const client = await apiAs(user);
      // Of another User and another team, so that only the level `all` reaches them.
      const owner = { assignedUserId: shared.users.salespersonB.id, teamsIds: [shared.teamBId] };
      const account = await createRecord('Account', owner);
      const contact = await createRecord('Contact', owner);
      const data = { description: uniqueName('ROLE-08') };

      await expect(await client.get(`Account/${account.id}`), 'read').toHaveStatus(200);
      await expect(await client.put(`Account/${account.id}`, { data }), 'edit').toHaveStatus(200);
      await expect(await client.get(`Contact/${contact.id}`), 'a scope one role disables').toHaveStatus(200);

      // Neither role may delete, so two roles give no more than the higher of them.
      const before = await read(api, `Account/${account.id}`);
      expect(before).toMatchObject(data);
      await expect(await client.delete(`Account/${account.id}`), 'delete').toHaveStatus(403);
      expect(await read(api, `Account/${account.id}`)).toEqual(before);
    });
  }

  for (const source of ['User', 'team'] as const) {
    test(`ROLE-08.2: each of the two roles alone, from the ${source}, gives only its own part`, async ({
      admin,
      createUser,
      apiAs,
      createRecord,
      api,
      shared,
      uniqueName,
    }) => {
      const helpers = { admin, createUser, uniqueName };
      const reader = await apiAs((await userWith([['mergeReads', source]], helpers)).user);
      const editor = await apiAs((await userWith([['mergeEdits', source]], helpers)).user);
      const owner = { assignedUserId: shared.users.salespersonB.id, teamsIds: [shared.teamBId] };
      const account = await createRecord('Account', owner);
      const contact = await createRecord('Contact', owner);
      const before = await read(api, `Account/${account.id}`);
      const data = { description: uniqueName('ROLE-08') };

      await expect(await reader.get(`Account/${account.id}`)).toHaveStatus(200);
      await expect(await reader.put(`Account/${account.id}`, { data })).toHaveStatus(403);
      await expect(await reader.get(`Contact/${contact.id}`)).toHaveStatus(403);
      await expect(await editor.get(`Account/${account.id}`)).toHaveStatus(403);
      await expect(await editor.get(`Contact/${contact.id}`)).toHaveStatus(200);
      expect(await read(api, `Account/${account.id}`)).toEqual(before);
    });
  }

  test('ROLE-08.3: of the levels own and team, team wins', async ({
    admin,
    createUser,
    apiAs,
    createRecord,
    api,
    shared,
    uniqueName,
  }) => {
    const { user, teamsIds } = await userWith(
      [
        ['accountOwnReader', 'User'],
        ['accountTeamReader', 'team'],
      ],
      { admin, createUser, uniqueName },
    );
    const client = await apiAs(user);
    const assignedUserId = shared.users.salespersonB.id;
    const inTeam = await createRecord('Account', { assignedUserId, teamsIds });
    const outside = await createRecord('Account', { assignedUserId, teamsIds: [shared.teamBId] });
    const before = await read(api, `Account/${outside.id}`);

    await expect(await client.get(`Account/${inTeam.id}`)).toHaveStatus(200);
    await expect(await client.get(`Account/${outside.id}`)).toHaveStatus(403);
    expect(await read(api, `Account/${outside.id}`)).toEqual(before);
  });
});

test('ROLE-10.1: as installed, a User cannot delete a record that they have just created', { tag: '@critical' }, async ({
  apiAs,
  api,
  shared,
  uniqueName,
}) => {
  const salesperson = await apiAs('salespersonA');
  const salesManager = await apiAs('salesManagerA');
  const { id } = await create(salesperson, 'Lead', {
    lastName: uniqueName('ROLE-10'),
    assignedUserId: shared.users.salespersonA.id,
    teamsIds: [shared.teamAId],
  });
  const before = await read(api, `Lead/${id}`);
  expect(before).toMatchObject({ createdById: shared.users.salespersonA.id });

  await expect(await salesperson.delete(`Lead/${id}`)).toHaveStatus(403);
  expect(await read(api, `Lead/${id}`)).toEqual(before);

  await expect(await salesManager.delete(`Lead/${id}`)).toHaveStatus(200);
});
