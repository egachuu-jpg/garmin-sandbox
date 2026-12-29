// Shared training-plan date math. All "today" calculations are done in the
// athlete's timezone (America/Chicago) so the server's UTC clock can't shift the
// date — e.g. 7pm CT must not read as "tomorrow".

const TZ = 'America/Chicago';
const DAY = 86_400_000;
const PLAN_START_UTC = new Date('2026-06-22T00:00:00Z'); // Week 1, Day 1 (Monday)
export const PLAN_WEEKS = 17;
const RACE_DAY_UTC = new Date('2026-10-17T00:00:00Z');

const isoDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar date in Chicago, YYYY-MM-DD. Defaults to today. */
export function chicagoToday(now: Date = new Date()): string {
  return isoDate.format(now);
}

// The instant Chicago's current day began. Chicago is UTC−5 or UTC−6, so it is
// whichever of the two candidates still reads as today with the hour at zero.
function startOfChicagoDay(todayISO: string): Date {
  const cdt = new Date(`${todayISO}T05:00:00Z`);
  return chicagoToday(cdt) === todayISO ? cdt : new Date(`${todayISO}T06:00:00Z`);
}

export type PlanContext = {
  /** e.g. "Tuesday, June 23" */
  todayLabel: string;
  /** e.g. "Tuesday" */
  dayName: string;
  /** Today's Chicago date, YYYY-MM-DD */
  todayISO: string;
  /** 'after' starts the Monday following race week. */
  status: 'before' | 'active' | 'after';
  /** Clamped to 1..17 for display — check `status` before presenting it as current */
  week: number;
  /** Raw (can be negative before the plan / >17 weeks after) */
  daysSinceStart: number;
  /** Raw (negative after race day) */
  daysToRace: number;
  /** The moment today began in Chicago — for DB "today" filters */
  startOfToday: Date;
};

export function getPlanContext(now: Date = new Date()): PlanContext {
  const todayISO = chicagoToday(now);
  const today = new Date(`${todayISO}T00:00:00Z`); // UTC midnight, for whole-day math
  const daysSinceStart = Math.round((today.getTime() - PLAN_START_UTC.getTime()) / DAY);
  const daysToRace = Math.round((RACE_DAY_UTC.getTime() - today.getTime()) / DAY);
  const week = Math.max(1, Math.min(PLAN_WEEKS, Math.floor(daysSinceStart / 7) + 1));
  const status = daysSinceStart < 0 ? 'before' : daysSinceStart >= PLAN_WEEKS * 7 ? 'after' : 'active';

  const todayLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(now);
  const dayName = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    weekday: 'long',
  }).format(now);

  return {
    todayLabel,
    dayName,
    todayISO,
    status,
    week,
    daysSinceStart,
    daysToRace,
    startOfToday: startOfChicagoDay(todayISO),
  };
}
