import type { APIRequestContext } from '@playwright/test';
import {
  actionLevels,
  categoryActionLevels,
  categoryLevels,
  categoryTypes,
  levels,
  reaches,
  type Level,
  type Ownership,
} from '../../src/access-levels';
import { createRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { extraRoleId, type ExtraRole } from '../../src/extra-roles';
import { expect, test as base } from '../../src/fixtures';
import { ok, read } from './rest-support';

// Every request under test is sent as a regular User with one role. The API User and the
// administrator only prepare records and read the result.

const test = base.extend<{
  /** A new regular User of team A with one of the roles of `src/extra-roles.ts`. */
  member: (role: ExtraRole) => Promise<{ user: TestUser; api: APIRequestContext }>;
}>({
  member: async ({ createUser, apiAs, shared }, use) => {
    await use(async (role) => {
      const user = await createUser({ rolesIds: [extraRoleId(role)], teamsIds: [shared.teamAId] });
      return { user, api: await apiAs(user) };
    });
  },
});

const status = (allowed: boolean) => (allowed ? 200 : 403);
const answer = (allowed: boolean) => (allowed ? 'allowed' : 'refused');

/** The answers of one row of the table, for a test title. */
function row(level: Level, ownerships: readonly Ownership[]): string {
  return ownerships.map((ownership) => `${ownership} ${answer(reaches[level][ownership])}`).join(', ');
}

const accountOwnerships = ['own', 'team', 'other'] as const;

/** A new account of each ownership, for this User. */
const accountData = (ownership: Ownership, userId: string, shared: { teamAId: string; teamBId: string; users: Record<string, TestUser> }) =>
  ({
    own: { assignedUserId: userId },
    team: { assignedUserId: shared.users.salesManagerA!.id, teamsIds: [shared.teamAId] },
    other: { assignedUserId: shared.users.salespersonB!.id, teamsIds: [shared.teamBId] },
  })[ownership];

const readRoles: Record<Level, ExtraRole> = {
  all: 'accountReader',
  team: 'accountTeamReader',
  own: 'accountOwnReader',
  no: 'accountUnreadable',
};

test.describe('ROLE-05: read level by ownership', () => {
  for (const level of levels) {
    test(`ROLE-05.1: read ${level}: ${row(level, accountOwnerships)}`, async ({ member, createRecord, shared, api }) => {
      const actor = await member(readRoles[level]);
      for (const ownership of accountOwnerships) {
        const { id } = await createRecord('Account', accountData(ownership, actor.user.id, shared));
        const before = await read(api, `Account/${id}`);

        await expect(await actor.api.get(`Account/${id}`), ownership).toHaveStatus(status(reaches[level][ownership]));
        expect(await read(api, `Account/${id}`)).toEqual(before);
      }
    });
  }
});

const actRoles = Object.keys(actionLevels) as (keyof typeof actionLevels)[];

/** The roles for the actions, ordered by the level that one of the actions has in them. */
function byLevel(action: 'edit' | 'delete' | 'stream') {
  return levels.map((level) => ({ level, role: actRoles.find((role) => actionLevels[role][action] === level)! }));
}

test.describe('ROLE-05: edit, delete and stream level by ownership', () => {
  for (const { level, role } of byLevel('edit')) {
    test(`ROLE-05.2: edit ${level}: ${row(level, accountOwnerships)}`, async ({
      member,
      createRecord,
      shared,
      api,
      uniqueName,
    }) => {
      const actor = await member(role);
      for (const ownership of accountOwnerships) {
        const allowed = reaches[level][ownership];
        const { id } = await createRecord('Account', accountData(ownership, actor.user.id, shared));
        const before = await read(actor.api, `Account/${id}`);
        const data = { description: uniqueName('ROLE-05') };

        await expect(await actor.api.put(`Account/${id}`, { data }), ownership).toHaveStatus(status(allowed));
        const after = await read(api, `Account/${id}`);
        if (allowed) expect(after).toMatchObject(data);
        else expect(await read(actor.api, `Account/${id}`)).toEqual(before);
      }
    });
  }

  for (const { level, role } of byLevel('delete')) {
    test(`ROLE-05.3: delete ${level}: ${row(level, accountOwnerships)}`, async ({ member, createRecord, shared, api }) => {
      const actor = await member(role);
      for (const ownership of accountOwnerships) {
        const allowed = reaches[level][ownership];
        const { id } = await createRecord('Account', accountData(ownership, actor.user.id, shared));
        const before = await read(actor.api, `Account/${id}`);

        await expect(await actor.api.delete(`Account/${id}`), ownership).toHaveStatus(status(allowed));
        if (allowed) await expect(await api.get(`Account/${id}`)).toHaveStatus(404);
        else expect(await read(actor.api, `Account/${id}`)).toEqual(before);
      }
    });
  }

  for (const { level, role } of byLevel('stream')) {
    test(`ROLE-05.4: stream ${level}: ${row(level, accountOwnerships)}`, async ({ member, createRecord, shared }) => {
      const actor = await member(role);
      for (const ownership of accountOwnerships) {
        const { id } = await createRecord('Account', accountData(ownership, actor.user.id, shared));
        const before = await read(actor.api, `Account/${id}`);

        await expect(await actor.api.get(`Account/${id}/stream`), ownership).toHaveStatus(
          status(reaches[level][ownership]),
        );
        expect(await read(actor.api, `Account/${id}`)).toEqual(before);
      }
    });
  }
});

/** The records of a type with this name, as the administrator. */
async function named(admin: APIRequestContext, entityType: string, name: string): Promise<{ id: string }[]> {
  const params = { 'whereGroup[0][type]': 'equals', 'whereGroup[0][attribute]': 'name', 'whereGroup[0][value]': name };
  return (await ok<{ list: { id: string }[] }>(await admin.get(entityType, { params }))).list;
}

test.describe('ROLE-05: create is yes or no', () => {
  for (const { role, allowed } of [
    { role: 'accountFull', allowed: true },
    { role: 'accountNoCreate', allowed: false },
  ] as const) {
    test(`ROLE-05.5: create ${allowed ? 'yes' : 'no'}: ${answer(allowed)}`, async ({ member, admin, uniqueName }) => {
      const actor = await member(role);
      const name = uniqueName('ROLE-05');

      const data = { name, assignedUserId: actor.user.id };
      await expect(await actor.api.post('Account', { data })).toHaveStatus(status(allowed));
      expect(await named(admin, 'Account', name)).toHaveLength(allowed ? 1 : 0);
    });
  }
});

const categoryOwnerships = ['team', 'other'] as const;
const categoryReadRoles = { all: 'categoryReadAll', team: 'categoryReadTeam', no: 'categoryReadNo' } as const;
const categoryActRoles = Object.keys(categoryActionLevels) as (keyof typeof categoryActionLevels)[];

/** A new category or folder of team A or B, created by the administrator. */
async function createCategory(admin: APIRequestContext, entityType: string, name: string, teamId: string) {
  return createRecord(admin, entityType, { name, teamsIds: [teamId] });
}

for (const type of categoryTypes) {
  test.describe(`ROLE-11: ${type}`, () => {
    for (const level of categoryLevels) {
      test(`ROLE-11.1: ${type} read ${level}: ${row(level, categoryOwnerships)}`, async ({
        member,
        admin,
        shared,
        uniqueName,
      }) => {
        const actor = await member(categoryReadRoles[level]);
        const teams = { team: shared.teamAId, other: shared.teamBId };
        for (const ownership of categoryOwnerships) {
          const { id } = await createCategory(admin, type, uniqueName('ROLE-11'), teams[ownership]);
          const before = await read(admin, `${type}/${id}`);

          await expect(await actor.api.get(`${type}/${id}`), ownership).toHaveStatus(status(reaches[level][ownership]));
          expect(await read(admin, `${type}/${id}`)).toEqual(before);
        }
      });
    }

    for (const action of ['edit', 'delete'] as const) {
      const caseId = action === 'edit' ? 'ROLE-11.2' : 'ROLE-11.3';
      for (const role of categoryActRoles) {
        const level = categoryActionLevels[role][action];
        test(`${caseId}: ${type} ${action} ${level}: ${row(level, categoryOwnerships)}`, async ({
          member,
          admin,
          shared,
          uniqueName,
        }) => {
          const actor = await member(role);
          const teams = { team: shared.teamAId, other: shared.teamBId };
          for (const ownership of categoryOwnerships) {
            const allowed = reaches[level][ownership];
            const { id, name } = await createCategory(admin, type, uniqueName('ROLE-11'), teams[ownership]);
            const before = await read(actor.api, `${type}/${id}`);
            const data = { description: uniqueName('ROLE-11') };

            const response =
              action === 'edit'
                ? await actor.api.put(`${type}/${id}`, { data })
                : await actor.api.delete(`${type}/${id}`);

            await expect(response, ownership).toHaveStatus(status(allowed));
            if (!allowed) expect(await read(actor.api, `${type}/${id}`)).toEqual(before);
            else if (action === 'edit') expect(await read(admin, `${type}/${id}`)).toMatchObject(data);
            else expect(await named(admin, type, name)).toHaveLength(0);
          }
        });
      }
    }

    for (const { role, allowed } of [
      { role: 'categoryActsA', allowed: true },
      { role: 'categoryReadAll', allowed: false },
    ] as const) {
      test(`ROLE-11.4: ${type} create ${allowed ? 'yes' : 'no'}: ${answer(allowed)}`, async ({
        member,
        admin,
        uniqueName,
      }) => {
        const actor = await member(role);
        const name = uniqueName('ROLE-11');

        await expect(await actor.api.post(type, { data: { name } })).toHaveStatus(status(allowed));
        expect(await named(admin, type, name)).toHaveLength(allowed ? 1 : 0);
      });
    }
  });
}

test('ROLE-11.5: access to articles and documents gives no access to their categories and folders', async ({
  member,
  admin,
  shared,
  uniqueName,
}) => {
  const records = await member('allDocumentsAndArticles');
  const categories = await member('categoryReadAll');
  for (const type of ['KnowledgeBaseCategory', 'DocumentFolder']) {
    const { id } = await createCategory(admin, type, uniqueName('ROLE-11'), shared.teamAId);
    const before = await read(admin, `${type}/${id}`);

    await expect(await records.api.get(`${type}/${id}`), type).toHaveStatus(403);
    await expect(await records.api.put(`${type}/${id}`, { data: { description: 'changed' } })).toHaveStatus(403);
    await expect(await categories.api.get(`${type}/${id}`)).toHaveStatus(200);
    expect(await read(admin, `${type}/${id}`)).toEqual(before);
  }
});
