import type { APIRequestContext } from '@playwright/test';
import { addDays, monthStart, onStableDay, today, utcDateTime } from '../../src/dates';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { createSet, matching, search, type Condition } from './filter-support';

// Every test computes its records from the date of the run. See "Data" in docs/test-cases/filters.md.

type Create = Parameters<typeof createSet>[0];

/** Zones without daylight saving time. */
const kiritimati = 'Pacific/Kiritimati'; // UTC+14
const honolulu = 'Pacific/Honolulu'; // UTC-10
const dateLineWest = 'Etc/GMT+12'; // UTC-12, always a day or two behind Kiritimati

const close = (type: string, value?: unknown): Condition => ({ type, attribute: 'closeDate', value, date: true });

/** Opportunities of team A by their close date. */
function closing<Key extends string>(createRecord: Create, teamId: string, dates: Record<Key, string>) {
  const data = Object.fromEntries(
    Object.entries(dates).map(([key, closeDate]) => [key, { closeDate, teamsIds: [teamId] }]),
  ) as unknown as Record<Key, Record<string, unknown>>;
  return createSet(createRecord, 'Opportunity', data);
}

/** The keys that the date condition finds, for the records of `closing`. */
function finder<Key extends string>(client: APIRequestContext, records: Record<Key, { id: string }>) {
  return (type: string, value?: unknown) =>
    matching(client, 'Opportunity', records, { where: [{ ...close(type, value), timeZone: 'UTC' }] });
}

test('LIST-08.1: today, past and future on a date field', async ({ apiAs, createRecord, shared }) => {
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const day = today();
    const found = finder(
      user,
      await closing(createRecord, shared.teamAId, { yesterday: addDays(day, -1), today: day, tomorrow: addDays(day, 1) }),
    );

    expect(await found('today')).toEqual(['today']);
    expect(await found('past')).toEqual(['yesterday']);
    expect(await found('future')).toEqual(['tomorrow']);
  });
});

test('LIST-08.2: last 7 days, last X days and next X days include today and the last day', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const day = today();
    const offsets = { m8: -8, m7: -7, m4: -4, m3: -3, m1: -1, d0: 0, p1: 1, p3: 3, p4: 4 };
    const dates = Object.fromEntries(
      Object.entries(offsets).map(([key, offset]) => [key, addDays(day, offset)]),
    ) as Record<keyof typeof offsets, string>;
    const found = finder(user, await closing(createRecord, shared.teamAId, dates));

    expect(await found('lastSevenDays')).toEqual(['d0', 'm1', 'm3', 'm4', 'm7']);
    expect(await found('lastXDays', 3)).toEqual(['d0', 'm1', 'm3']);
    expect(await found('nextXDays', 3)).toEqual(['d0', 'p1', 'p3']);
    expect(await found('lastXDays', 0)).toEqual(['d0']);
  });
});

test('LIST-08.3: older than X days and after X days leave out the day X itself', async ({
  apiAs,
  createRecord,
  shared,
}) => {
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const day = today();
    const records = await closing(createRecord, shared.teamAId, {
      older: addDays(day, -6),
      atPast: addDays(day, -5),
      today: day,
      atFuture: addDays(day, 5),
      later: addDays(day, 6),
    });
    const found = finder(user, records);

    expect(await found('olderThanXDays', 5)).toEqual(['older']);
    expect(await found('afterXDays', 5)).toEqual(['later']);
  });
});

test('LIST-08.4: on, before, after and between with given dates', async ({ apiAs, createRecord, shared }) => {
  const user = await apiAs('salespersonA');
  const found = finder(
    user,
    await closing(createRecord, shared.teamAId, { d09: '2030-03-09', d10: '2030-03-10', d11: '2030-03-11' }),
  );

  expect(await found('on', '2030-03-10')).toEqual(['d10']);
  expect(await found('notOn', '2030-03-10')).toEqual(['d09', 'd11']);
  expect(await found('before', '2030-03-10')).toEqual(['d09']);
  expect(await found('after', '2030-03-10')).toEqual(['d11']);
  expect(await found('between', ['2030-03-09', '2030-03-10'])).toEqual(['d09', 'd10']);
});

test('LIST-08.5: current, last and next month', async ({ apiAs, createRecord, shared }) => {
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const day = today();
    const first = (months: number) => monthStart(day, months);
    const last = (months: number) => addDays(monthStart(day, months + 1), -1);
    const found = finder(
      user,
      await closing(createRecord, shared.teamAId, {
        beforeLast: last(-2),
        lastFirst: first(-1),
        lastLast: last(-1),
        currentFirst: first(0),
        currentLast: last(0),
        nextFirst: first(1),
        nextLast: last(1),
        afterNext: first(2),
      }),
    );

    expect(await found('currentMonth')).toEqual(['currentFirst', 'currentLast']);
    expect(await found('lastMonth')).toEqual(['lastFirst', 'lastLast']);
    expect(await found('nextMonth')).toEqual(['nextFirst', 'nextLast']);
  });
});

test('LIST-08.6: current and last quarter', async ({ apiAs, createRecord, shared }) => {
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const day = today();
    const month = Number(day.slice(5, 7));
    // The first day of the quarter of today.
    const start = monthStart(day, -((month - 1) % 3));
    const found = finder(
      user,
      await closing(createRecord, shared.teamAId, {
        beforeLast: addDays(monthStart(start, -3), -1),
        lastFirst: monthStart(start, -3),
        lastLast: addDays(start, -1),
        currentFirst: start,
        currentLast: addDays(monthStart(start, 3), -1),
        next: monthStart(start, 3),
      }),
    );

    expect(await found('currentQuarter')).toEqual(['currentFirst', 'currentLast']);
    expect(await found('lastQuarter')).toEqual(['lastFirst', 'lastLast']);
  });
});

test('LIST-08.7: current and last year', async ({ apiAs, createRecord, shared }) => {
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const year = Number(today().slice(0, 4));
    const found = finder(
      user,
      await closing(createRecord, shared.teamAId, {
        beforeLast: `${year - 2}-12-31`,
        lastFirst: `${year - 1}-01-01`,
        lastLast: `${year - 1}-12-31`,
        currentFirst: `${year}-01-01`,
        currentLast: `${year}-12-31`,
        next: `${year + 1}-01-01`,
      }),
    );

    expect(await found('currentYear')).toEqual(['currentFirst', 'currentLast']);
    expect(await found('lastYear')).toEqual(['lastFirst', 'lastLast']);
  });
});

/** Meetings by their start, in UTC. */
function meetings<Key extends string>(createRecord: Create, starts: Record<Key, string>) {
  const data = Object.fromEntries(
    Object.entries<string>(starts).map(([key, dateStart]) => [key, { dateStart, dateEnd: dateStart }]),
  ) as unknown as Record<Key, Record<string, unknown>>;
  return createSet(createRecord, 'Meeting', data);
}

const start = (type: string, timeZone: string, value?: unknown): Condition => ({
  type,
  attribute: 'dateStart',
  value,
  dateTime: true,
  timeZone,
});

test('LIST-08.8: a given day is the day of the time zone', async ({ apiAs, createRecord, createUser }) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('meetingReader')] }));
  // 15 January starts at 10:00 on the 14th in Kiritimati, and at 10:00 on the 15th in Honolulu, in UTC.
  const records = await meetings(createRecord, {
    jan13: '2030-01-13 11:00:00',
    jan14: '2030-01-14 11:00:00',
    jan15: '2030-01-15 11:00:00',
    jan16: '2030-01-16 11:00:00',
  });
  const found = (type: string, timeZone: string, value: unknown) =>
    matching(user, 'Meeting', records, { where: [start(type, timeZone, value)] });

  expect(await found('on', kiritimati, '2030-01-15')).toEqual(['jan14']);
  expect(await found('on', 'UTC', '2030-01-15')).toEqual(['jan15']);
  expect(await found('on', honolulu, '2030-01-15')).toEqual(['jan15']);
  expect(await found('before', kiritimati, '2030-01-15')).toEqual(['jan13']);
  expect(await found('before', 'UTC', '2030-01-15')).toEqual(['jan13', 'jan14']);
  expect(await found('after', kiritimati, '2030-01-15')).toEqual(['jan15', 'jan16']);
  expect(await found('after', 'UTC', '2030-01-15')).toEqual(['jan16']);
  expect(await found('between', kiritimati, ['2030-01-15', '2030-01-16'])).toEqual(['jan14', 'jan15']);
  expect(await found('between', honolulu, ['2030-01-15', '2030-01-16'])).toEqual(['jan15', 'jan16']);
});

test('LIST-08.9: relative dates and times follow the time zone', async ({ apiAs, createRecord, createUser }) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('meetingReader')] }));

  await onStableDay([kiritimati, 'UTC'], async () => {
    const day = today(kiritimati);
    const month = monthStart(day);
    // Midnight in Kiritimati is 10:00 of the day before in UTC.
    const records = await meetings(createRecord, {
      dayBefore: utcDateTime(addDays(day, -1), '23:59:59', 14),
      dayStart: utcDateTime(day, '00:00:00', 14),
      dayEnd: utcDateTime(day, '23:59:59', 14),
      dayAfter: utcDateTime(addDays(day, 1), '00:00:00', 14),
      monthBefore: utcDateTime(addDays(month, -1), '23:59:59', 14),
      monthStart: utcDateTime(month, '00:00:00', 14),
      monthEnd: utcDateTime(addDays(monthStart(day, 1), -1), '23:59:59', 14),
      monthAfter: utcDateTime(monthStart(day, 1), '00:00:00', 14),
    });
    const found = (type: string) =>
      matching(user, 'Meeting', records, { where: [start(type, kiritimati)] });

    const onToday = await found('today');
    expect(onToday).toContain('dayStart');
    expect(onToday).toContain('dayEnd');
    expect(onToday).not.toContain('dayBefore');
    expect(onToday).not.toContain('dayAfter');

    const thisMonth = await found('currentMonth');
    expect(thisMonth).toContain('monthStart');
    expect(thisMonth).toContain('monthEnd');
    expect(thisMonth).not.toContain('monthBefore');
    expect(thisMonth).not.toContain('monthAfter');
    // The control: the start of the month in Kiritimati is still the month before in UTC.
    const inUtc = await matching(user, 'Meeting', records, { where: [start('on', 'UTC', addDays(month, -1))] });
    expect(inUtc).toContain('monthStart');
  });
});

test('LIST-08.10: today on a date field is the date in the time zone', async ({ apiAs, createRecord, shared }) => {
  const user = await apiAs('salespersonA');

  await onStableDay([kiritimati, dateLineWest], async () => {
    const east = today(kiritimati);
    const west = today(dateLineWest);
    const records = await closing(createRecord, shared.teamAId, { east, west });
    const found = (timeZone: string) =>
      matching(user, 'Opportunity', records, { where: [{ ...close('today'), timeZone }] });

    expect(await found(kiritimati)).toEqual(['east']);
    expect(await found(dateLineWest)).toEqual(['west']);
  });
});

test('LIST-08.11: an unknown time zone or a wrong date and time is refused', async ({
  apiAs,
  createRecord,
  createUser,
}) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('meetingReader')] }));
  const records = await meetings(createRecord, { one: '2030-01-15 11:00:00', other: '2030-01-16 11:00:00' });

  for (const condition of [start('on', 'Nowhere/Nothing', '2030-01-15'), start('on', 'UTC', 'soon')]) {
    await expect(await search(user, 'Meeting', { where: [condition] })).toHaveStatus(400);
  }
  expect(await matching(user, 'Meeting', records, { where: [start('on', 'UTC', '2030-01-15')] })).toEqual(['one']);
});

test('LIST-08.12: a date filter does not show a record that the User may not read', { tag: '@critical' }, async ({
  api,
  apiAs,
  createRecord,
  shared,
}) => {
  const data = { closeDate: '2030-03-10' };
  const records = await createSet(createRecord, 'Opportunity', {
    own: { ...data, teamsIds: [shared.teamAId] },
    other: { ...data, teamsIds: [shared.teamBId] },
    unmatched: { closeDate: '2030-03-11', teamsIds: [shared.teamAId] },
  });
  const where = [close('on', '2030-03-10')];

  expect(await matching(await apiAs('salespersonA'), 'Opportunity', records, { where })).toEqual(['own']);
  expect(await matching(api, 'Opportunity', records, { where })).toEqual(['other', 'own']);
});

test('LIST-08.16: past, future and X days on a date and time count from now', async ({
  apiAs,
  createRecord,
  createUser,
}) => {
  const user = await apiAs(await createUser({ rolesIds: [extraRoleId('meetingReader')] }));

  await onStableDay(['UTC'], async () => {
    const day = today();
    const fromNow = (hours: number) =>
      new Date(Date.now() + hours * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
    const records = await meetings(createRecord, {
      tooOld: utcDateTime(addDays(day, -4), '23:59:59'),
      oldest: utcDateTime(addDays(day, -3), '00:00:00'),
      hourAgo: fromNow(-1),
      hourAhead: fromNow(1),
      latest: utcDateTime(addDays(day, 3), '23:59:59'),
      tooLate: utcDateTime(addDays(day, 4), '00:00:00'),
    });
    const found = (type: string, value?: number) =>
      matching(user, 'Meeting', records, { where: [start(type, 'UTC', value)] });

    expect(await found('past')).toEqual(['hourAgo', 'oldest', 'tooOld']);
    expect(await found('future')).toEqual(['hourAhead', 'latest', 'tooLate']);
    expect(await found('lastXDays', 3)).toEqual(['hourAgo', 'oldest']);
    expect(await found('nextXDays', 3)).toEqual(['hourAhead', 'latest']);
  });
});
