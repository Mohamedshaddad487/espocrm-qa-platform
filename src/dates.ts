// Dates for tests of filters that are relative to "today".

/** The date in a time zone, as `YYYY-MM-DD`. */
export function today(timeZone = 'UTC'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** The first day of the month that is `months` after the month of `date`. */
export function monthStart(date: string, months = 0): string {
  const [year, month] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
}

/** A date and time in UTC, as the API takes it: `YYYY-MM-DD HH:mm:ss`. */
export function utcDateTime(date: string, time: string, offsetHours = 0): string {
  const result = new Date(`${date}T${time}Z`);
  result.setUTCHours(result.getUTCHours() - offsetHours);
  return result.toISOString().slice(0, 19).replace('T', ' ');
}

/**
 * Runs a check that depends on the current date. If the date in one of the time zones changes while it
 * runs, its records no longer fit, so it runs once more with the new date. A failure on an unchanged
 * date is thrown at once.
 */
export async function onStableDay(timeZones: string[], check: () => Promise<void>): Promise<void> {
  const dates = () => timeZones.map((timeZone) => today(timeZone)).join();
  const before = dates();
  try {
    await check();
  } catch (error) {
    if (dates() === before) throw error;
    await check();
  }
}
