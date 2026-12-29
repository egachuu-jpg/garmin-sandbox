// A calendar entry from Garmin's schedule, plus the "what kind of session is
// this" classification that colors it across Home, Training and Routes.

export type ScheduledWorkout = {
  date: string; // YYYY-MM-DD
  /** Key for /api/workouts/[id]; null for rest days and race markers. */
  detailId: string | null;
  name: string | null;
  sport: string | null;
  completed: boolean;
  isRestDay: boolean;
  isRaceDay: boolean;
  distanceMeters: number | null;
  durationSeconds: number | null;
};

export type WorkoutKind = 'easy' | 'quality' | 'long' | 'ride' | 'strength' | 'rest' | 'race';

type KindSource = Pick<ScheduledWorkout, 'name' | 'sport' | 'isRestDay' | 'isRaceDay'>;

export function workoutKind(w: KindSource): WorkoutKind {
  if (w.isRaceDay) return 'race';
  if (w.isRestDay) return 'rest';
  const s = `${w.sport ?? ''} ${w.name ?? ''}`.toLowerCase();
  if (/cycl|bike|\bride\b|\bspin\b/.test(s)) return 'ride';
  if (/interval|tempo|threshold|speed|\bmgp\b|marathon pace|hill|fartlek|\d\s?[x×]\s?\d/.test(s)) return 'quality';
  if (/\blong\b/.test(s)) return 'long';
  if (/strength|\bcore\b|mobility|yoga/.test(s) && !/run/.test(s)) return 'strength';
  return 'easy';
}

/** The sport to route for, or null when the session isn't a run or a ride. */
export function routableSport(w: KindSource): 'running' | 'cycling' | null {
  const kind = workoutKind(w);
  if (kind === 'ride') return 'cycling';
  if (kind === 'rest' || kind === 'strength' || kind === 'race') return null;
  return /run|jog|interval|tempo|stride/.test(`${w.sport ?? ''} ${w.name ?? ''}`.toLowerCase()) ? 'running' : null;
}
