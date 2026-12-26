import type { APIRequestContext } from '@playwright/test';
import { createRecord } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { permits, rolesByLevel, targets, type PermissionLevel, type Target } from '../../src/special-permissions';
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

const assignmentFailure = expect.stringContaining('Assignment failure') as unknown as string;

/** A record as it is compared: the order of its teams does not matter. */
async function stored(client: APIRequestContext, path: string) {
  const record = await read<Record<string, unknown> & { teamsIds: string[] }>(client, path);
  return { ...record, teamsIds: [...record.teamsIds].sort() };
}

type Stored = Awaited<ReturnType<typeof stored>>;

/** Sends a change, and reads the record afterwards. */
async function change(user: APIRequestContext, reader: APIRequestContext, path: string, data: Record<string, unknown>) {
  const response = await user.put(path, { data });
  return { status: response.status(), reason: response.headers()['x-status-reason'], after: await stored(reader, path) };
}

/** What `change` returns for a saved change, or for one that the assignment permission refuses. */
function changed(allowed: boolean, before: Stored, data: Record<string, unknown>) {
  return allowed
    ? { status: 200, reason: undefined, after: expect.objectContaining(data) as Stored }
    : { status: 403, reason: assignmentFailure, after: before };
}

/** Sends a new account, and reads the accounts that have its name afterwards. */
async function create(user: APIRequestContext, admin: APIRequestContext, data: { name: string; [field: string]: unknown }) {
  const response = await user.post('Account', { data });
  const records: Stored[] = [];
  for (const { id } of await named(admin, 'Account', 'name', data.name)) records.push(await stored(admin, `Account/${id}`));
  return { status: response.status(), reason: response.headers()['x-status-reason'], records };
}

/** What `create` returns. `saved` are fields of the new account, or null for a refused one. */
function created(saved: Record<string, unknown> | null) {
  return saved
    ? { status: 200, reason: undefined, records: [expect.objectContaining(saved) as Stored] }
    : { status: 403, reason: assignmentFailure, records: [] };
}

test.describe('ROLE-12: assignment permission', { tag: '@critical' }, () => {
  /** At `no` and `not-set`, EspoCRM accepts a new record for someone else and assigns it to its creator. */
  const replacesOthers = (level: PermissionLevel) => level === 'no' || level === 'not-set';
  const createRow = (level: PermissionLevel) =>
    replacesOthers(level) ? 'self kept, mate, both and other replaced by the creator' : row(level);

  /** Whom a new account is assigned to, or null if it is refused. */
  const savedFor = (level: PermissionLevel, target: Target, named: string, creator: string) => {
    if (permits(level, target)) return { assignedUserId: named };
    return replacesOthers(level) ? { assignedUserId: creator } : null;
  };

  for (const { level, role } of rolesByLevel('assignment')) {
    test(`ROLE-12.1: create at ${level}: ${createRow(level)}`, async ({ scene, admin, uniqueName }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const assignedUserId = scene.userId(target, actor);
        const data = { name: uniqueName(`ROLE-12 ${target}`), assignedUserId };

        expect(await create(actor.api, admin, data), target).toEqual(
          created(savedFor(level, target, assignedUserId, actor.user.id)),
        );
      }
    });

    test(`ROLE-12.2: reassign an own record at ${level}: ${row(level)}`, async ({ scene, admin, api, uniqueName }) => {
      const actor = await scene.actAs(role);
      // For self, the record starts with the mate, so that the request changes it.
      const holders: Record<Target, string> = {
        self: scene.userId('mate', actor),
        mate: actor.user.id,
        both: actor.user.id,
        other: actor.user.id,
      };
      for (const target of targets) {
        const data = { name: uniqueName('ROLE-12'), assignedUserId: holders[target], teamsIds: [scene.ownTeamId] };
        const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
        const before = await stored(api, path);
        const assignedUserId = scene.userId(target, actor);

        expect(await change(actor.api, api, path, { assignedUserId }), target).toEqual(
          changed(permits(level, target), before, { assignedUserId }),
        );
      }
    });
  }

  const nobody: Record<PermissionLevel, { create: 'unassigned' | 'refused' | 'self'; clear: boolean }> = {
    all: { create: 'unassigned', clear: true },
    team: { create: 'refused', clear: true },
    no: { create: 'self', clear: false },
    'not-set': { create: 'self', clear: false },
  };
  const savedForNobody = (create: 'unassigned' | 'refused' | 'self', creator: string) =>
    ({ unassigned: { assignedUserId: null }, refused: null, self: { assignedUserId: creator } })[create];

  for (const { level, role } of rolesByLevel('assignment')) {
    const expected = nobody[level];
    const title = `create ${expected.create}, clearing ${answer(expected.clear)}`;

    test(`ROLE-12.3: no assigned User at ${level}: ${title}`, async ({ scene, admin, api, uniqueName }) => {
      const actor = await scene.actAs(role);
      const unassigned = { name: uniqueName('ROLE-12 nobody'), assignedUserId: null };

      expect(await create(actor.api, admin, unassigned)).toEqual(
        created(savedForNobody(expected.create, actor.user.id)),
      );

      // The record has a team, so that it is not left without a team and without an assigned User.
      const data = { name: uniqueName('ROLE-12'), assignedUserId: actor.user.id, teamsIds: [scene.ownTeamId] };
      const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
      const before = await stored(api, path);

      expect(await change(actor.api, api, path, { assignedUserId: null })).toEqual(
        changed(expected.clear, before, { assignedUserId: null }),
      );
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
    const before = await stored(api, path);

    for (const [user, assignedUserId] of [
      [salesperson, salesManagerA.id],
      [salesManager, salespersonB.id],
    ] as const) {
      expect(await change(user, api, path, { assignedUserId })).toEqual(changed(false, before, { assignedUserId }));
    }

    const assignedUserId = salesManagerA.id;
    expect(await change(salesManager, api, path, { assignedUserId })).toEqual(changed(true, before, { assignedUserId }));
  });
});

/** The teams that a User of one team adds, and whether they include a team that is not theirs. */
const teamSets = [
  { label: 'the own team', ids: (scene: Scene) => [scene.ownTeamId], foreign: false },
  { label: 'another team', ids: (scene: Scene) => [scene.otherTeamId], foreign: true },
  { label: 'the own and another team', ids: (scene: Scene) => [scene.ownTeamId, scene.otherTeamId], foreign: true },
];

const mayAddTeams = (level: PermissionLevel, foreign: boolean) => level === 'all' || !foreign;

const teamsIfAllowed = (level: PermissionLevel, foreign: boolean, teamsIds: string[]) =>
  mayAddTeams(level, foreign) ? { teamsIds } : null;

test.describe('ROLE-13: setting teams on a record', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('assignment')) {
    const another = answer(mayAddTeams(level, true));

    test(`ROLE-13.1: add teams at ${level}: own allowed, another ${another}`, async ({
      scene,
      admin,
      api,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const data = { name: uniqueName('ROLE-13'), assignedUserId: actor.user.id };
        const path = `Account/${(await createRecord(admin, 'Account', data)).id}`;
        const before = await stored(api, path);
        const teamsIds = ids(scene).sort();

        expect(await change(actor.api, api, path, { teamsIds }), label).toEqual(
          changed(mayAddTeams(level, foreign), before, { teamsIds }),
        );
      }
    });

    test(`ROLE-13.2: create with teams at ${level}: own allowed, another ${another}`, async ({
      scene,
      admin,
      uniqueName,
    }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const teamsIds = ids(scene).sort();
        const data = { name: uniqueName('ROLE-13'), assignedUserId: actor.user.id, teamsIds };
        expect(await create(actor.api, admin, data), label).toEqual(
          created(teamsIfAllowed(level, foreign, teamsIds)),
        );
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
      const before = await stored(api, path);
      const teamsIds = [scene.otherTeamId, scene.ownTeamId].sort();

      expect(await change(actor.api, api, path, { teamsIds })).toEqual(changed(true, before, { teamsIds }));
    });
  }
});

/** The status of a stream, and whether it holds this post. */
async function streamOf(user: APIRequestContext, path: string, post: string) {
  const response = await user.get(path);
  return { status: response.status(), holdsPost: (await response.text()).includes(post) };
}

/** Who can access the record, as far as the four targets go. */
async function usersAccess(user: APIRequestContext, id: string, userIds: string[]) {
  const params = new URLSearchParams({ 'where[0][type]': 'in', 'where[0][attribute]': 'id' });
  for (const userId of userIds) params.append('where[0][value][]', userId);
  const response = await user.get(`Account/${id}/usersAccess?${params}`);
  const { list = [] } = response.ok() ? ((await response.json()) as Partial<Page>) : {};
  return { status: response.status(), list };
}

test.describe('ROLE-14: user permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('user')) {
    test(`ROLE-14.1: stream of a User at ${level}: ${row(level)}`, async ({ scene, admin, apiAs }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const id = scene.userId(target, actor);
        const sentTo = `ROLE-14 to ${target} ${randomSuffix()}`;
        const writtenBy = `ROLE-14 by ${target} ${randomSuffix()}`;
        await createRecord(admin, 'Note', { type: 'Post', targetType: 'users', usersIds: [id], post: sentTo });
        const author = await apiAs(scene.user(target, actor));
        await createRecord(author, 'Note', { type: 'Post', targetType: 'self', post: writtenBy });

        for (const [path, post] of [
          [`User/${id}/stream`, sentTo],
          [`User/${id}/stream/own`, writtenBy],
        ] as const) {
          const allowed = permits(level, target);
          expect(await streamOf(actor.api, path, post), `${target} ${path}`).toEqual({
            status: status(allowed),
            holdsPost: allowed,
          });
        }
      }
    });
  }

  /** At `all` and `team` the list holds the allowed targets. At the other levels the request is refused. */
  const access: Record<PermissionLevel, { status: number; listed: readonly Target[] }> = {
    all: { status: 200, listed: targets },
    team: { status: 200, listed: ['self', 'mate', 'both'] },
    no: { status: 403, listed: [] },
    'not-set': { status: 403, listed: [] },
  };

  for (const { level, role } of rolesByLevel('user')) {
    test(`ROLE-14.2: who can access a record at ${level}`, async ({ scene, createRecord }) => {
      const actor = await scene.actAs(role);
      const { id } = await createRecord('Account');
      const ids = targets.map((target) => scene.userId(target, actor));
      const answered = await usersAccess(actor.api, id, ids);

      expect(answered.status).toBe(access[level].status);
      const listed = access[level].listed.map((target) => scene.userId(target, actor));
      expect(answered.list.map((user) => user.id).sort()).toEqual(listed.sort());
      // The mate has the role of `scene`, which reads accounts and their stream only.
      const mate = answered.list.filter((user) => user.id === scene.userId('mate', actor));
      expect(mate.map((user) => user.recordAccessLevels)).toEqual(
        mate.map(() => ({ read: true, edit: false, delete: false, stream: true })),
      );
    });
  }
});

/** Sends a post. Returns the status, and how many posts with this text there are afterwards. */
async function send(user: APIRequestContext, admin: APIRequestContext, target: Record<string, unknown>) {
  const post = `Post ${randomSuffix()}`;
  const response = await user.post('Note', { data: { type: 'Post', post, ...target } });
  return { status: response.status(), saved: (await named(admin, 'Note', 'post', post)).length };
}

/** What `send` returns: an allowed post is saved, a refused one is nowhere. */
const sent = (allowed: boolean) => ({ status: status(allowed), saved: allowed ? 1 : 0 });

const teamsAllowed = (level: PermissionLevel, foreign: boolean) =>
  level === 'all' || (level === 'team' && !foreign);

test.describe('ROLE-15: message permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('message')) {
    test(`ROLE-15.1: post to a User at ${level}: ${row(level)}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const post = { targetType: 'users', usersIds: [scene.userId(target, actor)] };
        expect(await send(actor.api, admin, post), target).toEqual(sent(permits(level, target)));
      }
      // One User outside the team is enough to refuse a post to two.
      const usersIds = [scene.userId('mate', actor), scene.userId('other', actor)];
      expect(await send(actor.api, admin, { targetType: 'users', usersIds }), 'mate and other').toEqual(
        sent(permits(level, 'other')),
      );
    });

    const toAll = answer(level === 'all');

    test(`ROLE-15.2: post to teams and to all Users at ${level}: all Users ${toAll}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const post = { targetType: 'teams', teamsIds: ids(scene) };
        expect(await send(actor.api, admin, post), label).toEqual(sent(teamsAllowed(level, foreign)));
      }
      expect(await send(actor.api, admin, { targetType: 'all' }), 'all Users').toEqual(sent(level === 'all'));
    });
  }

  for (const { level, role } of rolesByLevel('assignment').filter(({ level }) => level !== 'all')) {
    test(`ROLE-15.3: assignment ${level} and message all: a post to another team is refused`, async ({
      scene,
      admin,
    }) => {
      const actor = await scene.actAs(role);
      for (const { label, ids, foreign } of teamSets) {
        const post = { targetType: 'teams', teamsIds: ids(scene) };
        expect(await send(actor.api, admin, post), label).toEqual(sent(!foreign));
      }
    });
  }

  test('ROLE-15.4: a post without a target User or team is refused', async ({ scene, admin }) => {
    const actor = await scene.actAs('specialA');
    for (const [targetType, field, id] of [
      ['users', 'usersIds', actor.user.id],
      ['teams', 'teamsIds', scene.ownTeamId],
    ] as const) {
      expect(await send(actor.api, admin, { targetType, [field]: [] })).toEqual({ status: 400, saved: 0 });
      // The control: the same post with a target.
      expect(await send(actor.api, admin, { targetType, [field]: [id] })).toEqual(sent(true));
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

/** The status of a request, and whether its answer names the meeting. */
async function seen(user: APIRequestContext, path: string, meetingId: string) {
  const response = await user.get(path);
  return { status: response.status(), holdsMeeting: (await response.text()).includes(meetingId) };
}

/** The events, the timeline and the busy ranges of one User: the meeting, or its time, in each. */
async function seenInLists(user: APIRequestContext, userId: string) {
  const params = new URLSearchParams({ ...range(), userIdList: userId, scopeList: 'Meeting' });
  const events = await read<{ id: string }[]>(user, `Activities?${params}`);
  // The timeline takes its times without seconds.
  const { from, to } = range();
  const timeline = new URLSearchParams({ from: from.slice(0, 16), to: to.slice(0, 16), userIdList: userId });
  const startsOf = async (path: string) => {
    const answered = await read<Record<string, { dateStart: string }[]>>(user, path);
    return (answered[userId] ?? []).map((item) => item.dateStart);
  };
  return {
    calendar: events.map((event) => event.id),
    timeline: await startsOf(`Timeline?${timeline}&scopeList=Meeting`),
    busyRanges: await startsOf(`Timeline/busyRanges?${params}`),
  };
}

function inLists(allowed: boolean, meeting: { id: string; dateStart: string }) {
  const times = allowed ? [meeting.dateStart] : [];
  return { calendar: allowed ? [meeting.id] : [], timeline: times, busyRanges: times };
}

/** The calendar of these teams: the status, and which of the two meetings it holds. */
async function teamCalendar(user: APIRequestContext, teamIds: string[], meetingIds: string[]) {
  const params = new URLSearchParams({ ...range(), teamIdList: teamIds.join(','), scopeList: 'Meeting' });
  const response = await user.get(`Activities?${params}`);
  const events = response.ok() ? ((await response.json()) as { id: string }[]) : [];
  return { status: response.status(), holds: meetingIds.map((id) => events.some((event) => event.id === id)) };
}

test.describe('ROLE-17: user calendar permission', { tag: '@critical' }, () => {
  for (const { level, role } of rolesByLevel('userCalendar')) {
    test(`ROLE-17.1: calendar and activities of a User at ${level}: ${row(level)}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      for (const target of targets) {
        const user = scene.user(target, actor);
        const meeting = await createMeeting(admin, user);
        const calendar = new URLSearchParams({ ...range(), userId: user.id, scopeList: 'Meeting' });
        const allowed = permits(level, target);
        // Each request, and whether an allowed answer holds a planned meeting.
        for (const [path, listsIt] of [
          [`Activities?${calendar}`, true],
          [`Activities/User/${user.id}/activities`, true],
          [`Activities/User/${user.id}/activities/list/Meeting`, true],
          [`Activities/User/${user.id}/history`, false],
          [`Activities/upcoming?userId=${user.id}`, false],
        ] as const) {
          expect(await seen(actor.api, path, meeting.id), `${target} ${path}`).toEqual({
            status: status(allowed),
            holdsMeeting: allowed && listsIt,
          });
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

        expect(await seenInLists(actor.api, user.id), target).toEqual(inLists(permits(level, target), meeting));
      }
    });

    test(`ROLE-17.3: the calendar of a team at ${level}`, async ({ scene, admin }) => {
      const actor = await scene.actAs(role);
      const mate = await createMeeting(admin, scene.user('mate', actor));
      const other = await createMeeting(admin, scene.user('other', actor));

      for (const { label, ids, foreign } of teamSets) {
        const allowed = teamsAllowed(level, foreign);
        const teamIds = ids(scene);
        const holds = [scene.ownTeamId, scene.otherTeamId].map((id) => allowed && teamIds.includes(id));

        expect(await teamCalendar(actor.api, teamIds, [mate.id, other.id]), label).toEqual({
          status: status(allowed),
          holds,
        });
      }
    });
  }
});

/** The records with this value, as the administrator. */
async function named(admin: APIRequestContext, entityType: string, attribute: string, value: string) {
  return (await read<Page>(admin, `${entityType}?${where('equals', attribute, value)}`)).list;
}
