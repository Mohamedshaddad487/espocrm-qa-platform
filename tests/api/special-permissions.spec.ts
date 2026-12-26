import type { APIRequestContext } from '@playwright/test';
import { createRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { permits, rolesByLevel, targets, type PermissionLevel } from '../../src/special-permissions';
import { ok, read, where, type Page } from './rest-support';
import { test, type Scene } from './special-support';

// Every request under test is sent as a regular User with one role of src/extra-roles.ts. The
// administrator and the API User only prepare records and read the result. The case file
// docs/test-cases/special-permissions.md has the levels of each role.

const status = (allowed: boolean) => (allowed ? 200 : 403);
const answer = (allowed: boolean) => (allowed ? 'allowed' : 'refused');

/** The answers of one row of the table, for a test title. */
const row = (level: PermissionLevel) =>
  targets.map((target) => `${target} ${answer(permits(level, target))}`).join(', ');

const assignmentFailure = { 'x-status-reason': expect.stringContaining('Assignment failure') };

test.describe('ROLE-12: assignment permission', { tag: '@critical' }, () => {
  /** At `no` and `not-set`, EspoCRM accepts a new record for someone else and assigns it to its creator. */
  const replacesOthers = (level: PermissionLevel) => level === 'no' || level === 'not-set';
  const createRow = (level: PermissionLevel) =>
    replacesOthers(level) ? 'self kept, mate, both and other replaced by the creator' : row(level);

  for (const { level, role } of rolesByLevel('assignment')) {
    test(`ROLE-12.1: create at ${level}: ${createRow(level)}`, async ({ scene, admin, uniqueName }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const assignedUserId = scene.userId(target, actor);
        const name = uniqueName(`ROLE-12 ${target}`);
        const response = await actor.api.post('Account', { data: { name, assignedUserId } });
        const allowed = permits(level, target) || replacesOthers(level);

        await expect(response, target).toHaveStatus(status(allowed));
        if (allowed) {
          const saved = permits(level, target) ? assignedUserId : actor.user.id;
          const { id } = (await response.json()) as { id: string };
          expect(await read(admin, `Account/${id}`), target).toMatchObject({ assignedUserId: saved });
        } else {
          expect(response.headers(), target).toMatchObject(assignmentFailure);
          expect(await named(admin, 'Account', 'name', name), target).toEqual([]);
        }
      }
    });

    test(`ROLE-12.2: reassign an own record at ${level}: ${row(level)}`, async ({ scene, admin, api, uniqueName }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const data = { name: uniqueName('ROLE-12'), assignedUserId: actor.user.id, teamsIds: [scene.ownTeamId] };
        const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
        const before = await read(api, path);
        const assignedUserId = scene.userId(target, actor);
        const response = await actor.api.put(path, { data: { assignedUserId } });

        await expect(response, target).toHaveStatus(status(permits(level, target)));
        if (permits(level, target)) {
          expect(await read(api, path), target).toMatchObject({ assignedUserId });
        } else {
          expect(response.headers(), target).toMatchObject(assignmentFailure);
          expect(await read(api, path), target).toEqual(before);
        }
      }
    });
  }

  const nobody: Record<PermissionLevel, { create: 'unassigned' | 'refused' | 'self'; clear: boolean }> = {
    all: { create: 'unassigned', clear: true },
    team: { create: 'refused', clear: true },
    no: { create: 'self', clear: false },
    'not-set': { create: 'self', clear: false },
  };

  for (const { level, role } of rolesByLevel('assignment')) {
    const expected = nobody[level];
    const clear = answer(expected.clear);
    test(`ROLE-12.3: no assigned User at ${level}: create ${expected.create}, clearing ${clear}`, async ({
      scene,
      admin,
      api,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      const name = uniqueName('ROLE-12 nobody');
      const created = await actor.api.post('Account', { data: { name, assignedUserId: null } });

      await expect(created).toHaveStatus(status(expected.create !== 'refused'));
      if (expected.create === 'refused') {
        expect(created.headers()).toMatchObject(assignmentFailure);
        expect(await named(admin, 'Account', 'name', name)).toEqual([]);
      } else {
        const assignedUserId = expected.create === 'self' ? actor.user.id : null;
        expect(await created.json()).toMatchObject({ assignedUserId });
      }

      // The record has a team, so that it is not left without a team and without an assigned User.
      const data = { name: uniqueName('ROLE-12'), assignedUserId: actor.user.id, teamsIds: [scene.ownTeamId] };
      const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
      const before = await read(api, path);
      const cleared = await actor.api.put(path, { data: { assignedUserId: null } });

      await expect(cleared).toHaveStatus(status(expected.clear));
      if (expected.clear) {
        expect(await read(api, path)).toMatchObject({ assignedUserId: null });
      } else {
        expect(cleared.headers()).toMatchObject(assignmentFailure);
        expect(await read(api, path)).toEqual(before);
      }
    });
  }

  test('ROLE-12.4: a Sales Manager reassigns within the team, a Salesperson cannot', async ({
    apiAs,
    api,
    createRecord,
    shared,
    uniqueName,
  }) => {
    const { salespersonA, salesManagerA, salespersonB } = shared.users;
    const { id } = await createRecord('Account', { assignedUserId: salespersonA.id, teamsIds: [shared.teamAId] });
    const path = `Account/${id}`;
    const salesperson = await apiAs('salespersonA');
    const salesManager = await apiAs('salesManagerA');
    // The control: the Salesperson may edit this record.
    await ok(await salesperson.put(path, { data: { description: uniqueName('ROLE-12') } }));
    const before = await read(api, path);

    for (const [user, target] of [
      [salesperson, salesManagerA.id],
      [salesManager, salespersonB.id],
    ] as const) {
      const response = await user.put(path, { data: { assignedUserId: target } });
      await expect(response).toHaveStatus(403);
      expect(response.headers()).toMatchObject(assignmentFailure);
      expect(await read(api, path)).toEqual(before);
    }

    await ok(await salesManager.put(path, { data: { assignedUserId: salesManagerA.id } }));
    expect(await read(api, path)).toMatchObject({ assignedUserId: salesManagerA.id });
  });
});

/** The teams that a User of one team adds, and whether a level below `all` allows it. */
const teamSets = [
  { label: 'the own team', ids: (scene: Scene) => [scene.ownTeamId], foreign: false },
  { label: 'another team', ids: (scene: Scene) => [scene.otherTeamId], foreign: true },
  { label: 'the own and another team', ids: (scene: Scene) => [scene.ownTeamId, scene.otherTeamId], foreign: true },
];

test.describe('ROLE-13: setting teams on a record', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('assignment')) {
    const foreign = answer(level === 'all');

    test(`ROLE-13.1: add teams at ${level}: own allowed, another ${foreign}`, async ({
      scene,
      admin,
      api,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const allowed = level === 'all' || !foreign;
        const data = { name: uniqueName('ROLE-13'), assignedUserId: actor.user.id };
        const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
        const before = await read(api, path);
        const teamsIds = ids(scene);
        const response = await actor.api.put(path, { data: { teamsIds } });

        await expect(response, label).toHaveStatus(status(allowed));
        if (allowed) {
          expect(await teamsOf(api, path), label).toEqual([...teamsIds].sort());
        } else {
          expect(response.headers(), label).toMatchObject(assignmentFailure);
          expect(await read(api, path), label).toEqual(before);
        }
      }
    });

    test(`ROLE-13.2: create with teams at ${level}: own allowed, another ${foreign}`, async ({
      scene,
      admin,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const allowed = level === 'all' || !foreign;
        const name = uniqueName('ROLE-13');
        const data = { name, assignedUserId: actor.user.id, teamsIds: ids(scene) };
        const response = await actor.api.post('Account', { data });

        await expect(response, label).toHaveStatus(status(allowed));
        if (allowed) {
          const { id } = (await response.json()) as { id: string };
          expect(await teamsOf(admin, `Account/${id}`), label).toEqual([...data.teamsIds].sort());
        } else {
          expect(response.headers(), label).toMatchObject(assignmentFailure);
          expect(await named(admin, 'Account', 'name', name), label).toEqual([]);
        }
      }
    });

    test(`ROLE-13.3: a team that the record already has can stay at ${level}`, async ({
      scene,
      admin,
      api,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      const data = { name: uniqueName('ROLE-13'), assignedUserId: actor.user.id, teamsIds: [scene.otherTeamId] };
      const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
      const teamsIds = [scene.otherTeamId, scene.ownTeamId];

      await ok(await actor.api.put(path, { data: { teamsIds } }));
      expect(await teamsOf(api, path)).toEqual([...teamsIds].sort());
    });
  }
});

test.describe('ROLE-14: user permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('user')) {
    test(`ROLE-14.1: stream of a User at ${level}: ${row(level)}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const id = scene.userId(target, actor);
        const post = `ROLE-14 ${target} ${randomSuffix()}`;
        await createRecord(admin, 'Note', { type: 'Post', targetType: 'users', usersIds: [id], post });

        for (const path of [`User/${id}/stream`, `User/${id}/stream/own`]) {
          const response = await actor.api.get(path);
          await expect(response, `${target} ${path}`).toHaveStatus(status(permits(level, target)));
          // The post is in the stream of its target, and among the own posts of its author only.
          if (permits(level, target) && !path.endsWith('own')) {
            const { list } = (await response.json()) as Page<{ post: string }>;
            expect(list.map((note) => note.post), target).toContain(post);
          }
          if (!permits(level, target)) expect(await response.text(), target).not.toContain(post);
        }
      }
    });

    test(`ROLE-14.2: who can access a record at ${level}`, async ({ scene, createRecord }) => {
      const actor = await scene.actAs(role);
      const { id } = await createRecord('Account');
      const ids = targets.map((target) => scene.userId(target, actor));
      const params = new URLSearchParams({ 'where[0][type]': 'in', 'where[0][attribute]': 'id' });
      for (const userId of ids) params.append('where[0][value][]', userId);
      const response = await actor.api.get(`Account/${id}/usersAccess?${params}`);

      if (level === 'all' || level === 'team') {
        const { list } = await ok<Page<{ id: string; recordAccessLevels: object }>>(response);
        const listed = targets.filter((target) => permits(level, target));
        expect(list.map((user) => user.id).sort()).toEqual(listed.map((target) => scene.userId(target, actor)).sort());
        expect(list.find((user) => user.id === scene.userId('mate', actor))?.recordAccessLevels).toEqual({
          read: true,
          edit: false,
          delete: false,
          stream: true,
        });
      } else {
        // The control is this request at the levels all and team.
        await expect(response).toHaveStatus(403);
      }
    });
  }
});

test.describe('ROLE-15: message permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('message')) {
    test(`ROLE-15.1: post to a User at ${level}: ${row(level)}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const usersIds = [scene.userId(target, actor)];
        await expectPost(actor.api, admin, { targetType: 'users', usersIds }, permits(level, target), target);
      }
      // One User outside the team is enough to refuse a post to two.
      const usersIds = [scene.userId('mate', actor), scene.userId('other', actor)];
      await expectPost(actor.api, admin, { targetType: 'users', usersIds }, permits(level, 'other'), 'mate and other');
    });

    const toAll = answer(level === 'all');
    test(`ROLE-15.2: post to teams and to all Users at ${level}: all Users ${toAll}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const allowed = level === 'all' || (level === 'team' && !foreign);
        await expectPost(actor.api, admin, { targetType: 'teams', teamsIds: ids(scene) }, allowed, label);
      }
      await expectPost(actor.api, admin, { targetType: 'all' }, level === 'all', 'all Users');
    });
  }

  for (const { level, role } of rolesByLevel('assignment').filter(({ level }) => level !== 'all')) {
    test(`ROLE-15.3: assignment ${level} and message all: a post to another team is refused`, async ({
      scene,
      admin,
    }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        await expectPost(actor.api, admin, { targetType: 'teams', teamsIds: ids(scene) }, !foreign, label);
      }
    });
  }

  test('ROLE-15.4: a post without a target User or team is refused', async ({ scene, admin }) => {
    const actor = await scene.actAs('specialA');
    for (const [targetType, field] of [
      ['users', 'usersIds'],
      ['teams', 'teamsIds'],
    ] as const) {
      const post = `ROLE-15 ${randomSuffix()}`;
      await expect(await actor.api.post('Note', { data: { type: 'Post', targetType, [field]: [], post } })).toHaveStatus(
        400,
      );
      expect(await named(admin, 'Note', 'post', post)).toEqual([]);
    }
  });
});

test.describe('ROLE-16: mention permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('mention')) {
    test(`ROLE-16.1: mention at ${level}: ${row(level)}`, async ({ scene, createRecord, apiAs }) => {
      const actor = await scene.actAs(role);
      const { id: parentId } = await createRecord('Account');
      const users = targets.map((target) => [target, scene.user(target, actor)] as const);
      const names = users.map(([, user]) => `@${user.userName}`);
      const unknown = `@nobody.${randomSuffix()}`;
      const post = `ROLE-16 ${[...names, unknown].join(' ')}`;

      const note = await ok<{ id: string; data: { mentions?: object } }>(
        await actor.api.post('Note', { data: { type: 'Post', parentType: 'Account', parentId, post } }),
      );

      const mentioned = users.filter(([target]) => permits(level, target)).map(([, user]) => `@${user.userName}`);
      expect(Object.keys(note.data.mentions ?? {}).sort()).toEqual(mentioned.sort());

      // EspoCRM notifies every mentioned User but the author, while it saves the post.
      for (const [target, user] of users.filter(([target]) => target !== 'self')) {
        const { list } = await read<Page<{ type: string; relatedId: string }>>(await apiAs(user), 'Notification');
        const notified = list.some((item) => item.type === 'MentionInPost' && item.relatedId === note.id);
        expect(notified, target).toBe(permits(level, target));
      }
    });
  }
});

const day = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** A meeting of this User in three days. */
async function createMeeting(admin: APIRequestContext, user: TestUser) {
  const dateStart = `${day(3)} 10:00:00`;
  const data = {
    name: `ROLE-17 ${randomSuffix()}`,
    dateStart,
    dateEnd: `${day(3)} 11:00:00`,
    assignedUserId: user.id,
    usersIds: [user.id],
  };
  return { id: (await createRecord(admin, 'Meeting', data)).id, dateStart };
}

const range = () => ({ from: `${day(1)} 00:00:00`, to: `${day(6)} 00:00:00` });

test.describe('ROLE-17: user calendar permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('userCalendar')) {
    test(`ROLE-17.1: calendar and activities of a User at ${level}: ${row(level)}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const user = scene.user(target, actor);
        const meeting = await createMeeting(admin, user);
        const calendar = new URLSearchParams({ ...range(), userId: user.id, scopeList: 'Meeting' });
        // Each request, and whether its answer holds the meeting.
        for (const [path, holdsMeeting] of [
          [`Activities?${calendar}`, true],
          [`Activities/User/${user.id}/activities`, true],
          [`Activities/User/${user.id}/activities/list/Meeting`, true],
          [`Activities/User/${user.id}/history`, false],
          [`Activities/upcoming?userId=${user.id}`, false],
        ] as const) {
          const response = await actor.api.get(path);
          await expect(response, `${target} ${path}`).toHaveStatus(status(permits(level, target)));
          if (permits(level, target) && holdsMeeting) expect(await response.text(), path).toContain(meeting.id);
          if (!permits(level, target)) expect(await response.text(), path).not.toContain(meeting.id);
        }
      }
    });

    test(`ROLE-17.2: the calendar of several Users and the timeline at ${level}: ${row(level)}`, async ({
      scene,
      admin,
    }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const user = scene.user(target, actor);
        const meeting = await createMeeting(admin, user);
        const params = new URLSearchParams({ ...range(), userIdList: user.id, scopeList: 'Meeting' });
        const allowed = permits(level, target);

        const events = await read<{ id: string }[]>(actor.api, `Activities?${params}`);
        expect(events.map((event) => event.id), target).toEqual(allowed ? [meeting.id] : []);

        // The timeline takes its times without seconds.
        const { from, to } = range();
        const timeline = new URLSearchParams({ from: from.slice(0, 16), to: to.slice(0, 16), userIdList: user.id });
        for (const path of [`Timeline?${timeline}&scopeList=Meeting`, `Timeline/busyRanges?${params}`]) {
          const answered = await read<Record<string, { dateStart: string }[]>>(actor.api, path);
          const starts = (answered[user.id] ?? []).map((item) => item.dateStart);
          expect(starts, `${target} ${path}`).toEqual(allowed ? [meeting.dateStart] : []);
        }
      }
    });

    test(`ROLE-17.3: the calendar of a team at ${level}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      const mate = await createMeeting(admin, scene.user('mate', actor));
      const other = await createMeeting(admin, scene.user('other', actor));

      for (const { label, ids, foreign } of teamSets) {
        const allowed = level === 'all' || (level === 'team' && !foreign);
        const teamIdList = ids(scene).join(',');
        const params = new URLSearchParams({ ...range(), teamIdList, scopeList: 'Meeting' });
        const response = await actor.api.get(`Activities?${params}`);

        await expect(response, label).toHaveStatus(status(allowed));
        if (!allowed) continue;
        const listed = ((await response.json()) as { id: string }[]).map((event) => event.id);
        expect(listed.includes(mate.id), label).toBe(ids(scene).includes(scene.ownTeamId));
        expect(listed.includes(other.id), label).toBe(ids(scene).includes(scene.otherTeamId));
      }
    });
  }
});

/** The records with this value, as the administrator. */
async function named(admin: APIRequestContext, entityType: string, attribute: string, value: string) {
  return (await read<Page>(admin, `${entityType}?${where('equals', attribute, value)}`)).list;
}

async function teamsOf(client: APIRequestContext, path: string): Promise<string[]> {
  return [...(await read<{ id: string; name: string; teamsIds: string[] }>(client, path)).teamsIds].sort();
}

/** Sends a post. An allowed one is saved. A refused one is nowhere. */
async function expectPost(
  user: APIRequestContext,
  admin: APIRequestContext,
  target: Record<string, unknown>,
  allowed: boolean,
  label: string,
): Promise<void> {
  const post = `Post ${randomSuffix()}`;
  const response = await user.post('Note', { data: { type: 'Post', post, ...target } });

  await expect(response, label).toHaveStatus(status(allowed));
  expect(await named(admin, 'Note', 'post', post), label).toHaveLength(allowed ? 1 : 0);
}
