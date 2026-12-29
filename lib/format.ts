// Shared unit + date formatting. Pure, so both server and client use it.

export const METERS_PER_MILE = 1609.34;

export const toFeet = (meters: number): number => Math.round(meters * 3.281);

export const fmtMiles = (meters: number): string => (meters / METERS_PER_MILE).toFixed(1);

/** 2700 → "45 min", 8100 → "2h 15m" */
export function fmtMinutes(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 90) return `${min} min`;
  const rest = min % 60;
  return `${Math.floor(min / 60)}h${rest ? ` ${rest}m` : ''}`;
}

// Calendar dates (YYYY-MM-DD) have no timezone; do the math and the formatting
// in UTC so they never shift by a day.
const atUTC = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

export function fmtCalendarDate(
  iso: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }
): string {
  return atUTC(iso).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
}

export function addDays(iso: string, days: number): string {
  const d = atUTC(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Today", "Yesterday", or the date. */
export function fmtDay(iso: string, today: string): string {
  if (iso === today) return 'Today';
  if (iso === addDays(today, -1)) return 'Yesterday';
  return fmtCalendarDate(iso);
}

/** Monday of the week containing `iso`. */
export function weekStart(iso: string): string {
  return addDays(iso, -((atUTC(iso).getUTCDay() + 6) % 7));
}
