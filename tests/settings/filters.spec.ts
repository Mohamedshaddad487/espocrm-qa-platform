import { addDays, monthStart, onStableDay, today } from '../../src/dates';
import { expect, test } from '../../src/fixtures';
import { readSettings } from '../../src/settings';
import { createSet, matching } from '../api/filter-support';

// The fiscal year is a system-wide setting. The setting is restored after the test.

test('LIST-08.15: fiscal years and quarters start in the month of the setting', async ({
  admin,
  apiAs,
  createRecord,
  shared,
}) => {
  // The fiscal year starts on 1 February, so its quarters are not the calendar quarters.
  const data = { fiscalYearShift: 1 };
  await expect(await admin.put('Settings', { data })).toHaveStatus(200);
  expect(await readSettings(admin)).toMatchObject(data);
  const user = await apiAs('salespersonA');

  await onStableDay(['UTC'], async () => {
    const [year, month] = today().split('-').map(Number) as [number, number];
    const yearStart = `${month >= 2 ? year : year - 1}-02-01`;
    // Months from the start of the fiscal year to the start of the fiscal quarter of today.
    const inYear = (month + 10) % 12;
    const quarterStart = monthStart(yearStart, inYear - (inYear % 3));

    const finder = async (dates: Record<string, string>) => {
      const records = await createSet(
        createRecord,
        'Opportunity',
        Object.fromEntries(
          Object.entries(dates).map(([key, closeDate]) => [key, { closeDate, teamsIds: [shared.teamAId] }]),
        ),
      );
      return (type: string) =>
        matching(user, 'Opportunity', records, { where: [{ type, attribute: 'closeDate', date: true }] });
    };

    const years = await finder({
      beforeLast: addDays(monthStart(yearStart, -12), -1),
      lastFirst: monthStart(yearStart, -12),
      lastLast: addDays(yearStart, -1),
      currentFirst: yearStart,
      currentLast: addDays(monthStart(yearStart, 12), -1),
      next: monthStart(yearStart, 12),
    });
    expect(await years('currentFiscalYear')).toEqual(['currentFirst', 'currentLast']);
    expect(await years('lastFiscalYear')).toEqual(['lastFirst', 'lastLast']);

    const quarters = await finder({
      beforeLast: addDays(monthStart(quarterStart, -3), -1),
      lastFirst: monthStart(quarterStart, -3),
      lastLast: addDays(quarterStart, -1),
      currentFirst: quarterStart,
      currentLast: addDays(monthStart(quarterStart, 3), -1),
      next: monthStart(quarterStart, 3),
    });
    expect(await quarters('currentFiscalQuarter')).toEqual(['currentFirst', 'currentLast']);
    expect(await quarters('lastFiscalQuarter')).toEqual(['lastFirst', 'lastLast']);
  });
});
