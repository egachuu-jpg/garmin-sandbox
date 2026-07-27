// Shared shape + formatting for a single Garmin workout's structure — the
// payload behind the expandable entries on the Training tab.
//
// The Taxuspt MCP's `get_workout_by_id` returns a curated (snake_case) view of
// Garmin's workout DTO: segments → steps, with repeat groups nesting their own
// steps. `normalizeWorkoutDetail()` flattens that into the camelCase tree the
// UI renders; the `fmt*`/`*Label` helpers are pure and are imported by the
// client component.

const MI = 1609.34;

export type WorkoutStep = {
  order: number | null;
  /** warmup | interval | recovery | rest | cooldown | repeat | … */
  type: string | null;
  description: string | null;
  /** time | distance | lap.button | iterations | fixed.rest | … */
  endCondition: string | null;
  /** Seconds for time, meters for distance, iterations for a repeat group. */
  endConditionValue: number | null;
  /** pace.zone | heart.rate.zone | power.zone | power.between | cadence | … */
  targetType: string | null;
  targetLow: number | null;
  targetHigh: number | null;
  targetZone: number | null;
  exerciseName: string | null;
  weightValue: number | null;
  weightUnit: string | null;
  /** Set on repeat groups; `steps` holds the repeated block. */
  repeatCount: number | null;
  steps: WorkoutStep[];
};

export type WorkoutDetail = {
  id: string | null;
  name: string | null;
  sport: string | null;
  description: string | null;
  workoutType: string | null;
  trainingEffectLabel: string | null;
  estimatedDurationSeconds: number | null;
  estimatedDistanceMeters: number | null;
  steps: WorkoutStep[];
};

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const rec = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function normalizeStep(raw: Record<string, unknown>): WorkoutStep {
  const nested = Array.isArray(raw.steps) ? raw.steps : [];
  return {
    order: num(raw.order),
    type: str(raw.type),
    description: str(raw.description),
    endCondition: str(raw.end_condition),
    endConditionValue: num(raw.end_condition_value),
    targetType: str(raw.target_type),
    targetLow: num(raw.target_value_low),
    targetHigh: num(raw.target_value_high),
    targetZone: num(raw.target_zone),
    exerciseName: str(raw.exercise_name),
    weightValue: num(raw.weight_value),
    weightUnit: str(raw.weight_unit),
    repeatCount: num(raw.repeat_count),
    steps: nested.map(s => normalizeStep(rec(s) ?? {})),
  };
}

/**
 * Turn a parsed `get_workout_by_id` payload into a `WorkoutDetail`. Returns
 * null when the MCP handed back an error/"not found" string instead of JSON —
 * callers surface that to the UI rather than rendering an empty card.
 */
export function normalizeWorkoutDetail(parsed: unknown): WorkoutDetail | null {
  const w = rec(parsed);
  if (!w) return null;

  // Multisport workouts have several segments; the athlete reads them as one
  // ordered list, so concatenate rather than nesting another level.
  const segments = Array.isArray(w.segments) ? w.segments : [];
  const steps: WorkoutStep[] = [];
  for (const seg of segments) {
    const s = rec(seg);
    const segSteps = s && Array.isArray(s.steps) ? s.steps : [];
    for (const step of segSteps) steps.push(normalizeStep(rec(step) ?? {}));
  }

  const id = w.id ?? w.uuid;
  return {
    id: typeof id === 'number' ? String(id) : str(id),
    name: str(w.name),
    sport: str(w.sport),
    description: str(w.description),
    workoutType: str(w.workout_type),
    trainingEffectLabel: str(w.training_effect_label),
    estimatedDurationSeconds: num(w.estimated_duration_seconds),
    estimatedDistanceMeters: num(w.estimated_distance_meters),
    steps,
  };
}

/* ---------------------------------------------------------------- formatting */

/** 90 → "1:30", 3720 → "1:02:00". */
export function fmtDuration(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Sub-mile distances read better in meters (400m repeats); above that, miles. */
export function fmtDistance(meters: number): string {
  if (meters < MI) return `${Math.round(meters)} m`;
  const mi = meters / MI;
  return `${mi.toFixed(mi < 10 ? 2 : 1).replace(/\.?0+$/, '')} mi`;
}

/** Speed in m/s → "8:45/mi". */
function fmtPace(metersPerSecond: number): string {
  const secPerMile = MI / metersPerSecond;
  const m = Math.floor(secPerMile / 60);
  const s = Math.round(secPerMile % 60);
  // 8:60 → 9:00
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
}

const STEP_LABELS: Record<string, string> = {
  warmup: 'Warm up',
  cooldown: 'Cool down',
  interval: 'Interval',
  recovery: 'Recovery',
  rest: 'Rest',
  repeat: 'Repeat',
  other: 'Steady',
  main: 'Main set',
};

export function stepTypeLabel(type: string | null): string {
  if (!type) return 'Step';
  return STEP_LABELS[type] ?? type.replace(/[._]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/** Tailwind text colour per step type, so the shape of a session reads at a glance. */
export function stepTypeColor(type: string | null): string {
  switch (type) {
    case 'warmup': return 'text-amber-400';
    case 'cooldown': return 'text-sky-400';
    case 'interval': return 'text-primary';
    case 'recovery': return 'text-emerald-400';
    case 'rest': return 'text-gray-400';
    case 'repeat': return 'text-purple-400';
    default: return 'text-gray-300';
  }
}

/** "10:00", "400 m", "Until lap press" — how the step ends. */
export function stepEndLabel(step: WorkoutStep): string | null {
  const v = step.endConditionValue;
  switch (step.endCondition) {
    case 'time':
      return v ? fmtDuration(v) : null;
    case 'distance':
      return v ? fmtDistance(v) : null;
    case 'lap.button':
      return 'Until lap press';
    case 'iterations':
      return v ? `${v}×` : null;
    case 'reps':
    case 'fixed.repetition':
      return v ? `${v} reps` : null;
    case 'calories':
      return v ? `${v} cal` : null;
    case 'fixed.rest':
      return v ? `${fmtDuration(v)} rest` : 'Rest';
    case null:
    case undefined:
      return null;
    default:
      return v ? `${v} ${step.endCondition.replace(/[._]/g, ' ')}` : `Until ${step.endCondition.replace(/[._]/g, ' ')}`;
  }
}

/** "8:30–9:00/mi", "Zone 2", "140–155 bpm" — the prescription for the step. */
export function stepTargetLabel(step: WorkoutStep): string | null {
  const { targetType, targetLow, targetHigh, targetZone } = step;
  if (!targetType) return null;

  const range = (unit: string) => {
    if (targetLow != null && targetHigh != null) {
      const lo = Math.min(targetLow, targetHigh);
      const hi = Math.max(targetLow, targetHigh);
      return `${Math.round(lo)}–${Math.round(hi)} ${unit}`;
    }
    const one = targetLow ?? targetHigh;
    return one != null ? `${Math.round(one)} ${unit}` : null;
  };

  switch (targetType) {
    case 'pace.zone': {
      // Garmin stores pace targets as speeds in m/s; the faster speed is the
      // quicker pace, so the displayed range flips.
      const speeds = [targetLow, targetHigh].filter((n): n is number => n != null && n > 0);
      if (speeds.length === 2) {
        const [fast, slow] = [Math.max(...speeds), Math.min(...speeds)];
        return `${fmtPace(fast)}–${fmtPace(slow)}/mi`;
      }
      if (speeds.length === 1) return `${fmtPace(speeds[0])}/mi`;
      return targetZone != null ? `Pace zone ${targetZone}` : null;
    }
    case 'heart.rate.zone':
      if (targetZone != null) return `HR zone ${targetZone}`;
      return range('bpm');
    case 'power.zone':
      if (targetZone != null) return `Power zone ${targetZone}`;
      return range('W');
    case 'power.between':
      return range('W');
    case 'cadence':
    case 'cadence.zone':
      return range('spm');
    case 'speed.zone': {
      const speeds = [targetLow, targetHigh].filter((n): n is number => n != null && n > 0);
      if (speeds.length === 0) return null;
      const mph = speeds.map(s => (s * 3600) / MI);
      return speeds.length === 2
        ? `${Math.min(...mph).toFixed(1)}–${Math.max(...mph).toFixed(1)} mph`
        : `${mph[0].toFixed(1)} mph`;
    }
    default:
      return targetZone != null
        ? `${targetType.replace(/[._]/g, ' ')} zone ${targetZone}`
        : range(targetType.replace(/[._]/g, ' '));
  }
}

/** Strength steps: "Goblet Squat · 35 kilogram". */
export function stepExerciseLabel(step: WorkoutStep): string | null {
  if (!step.exerciseName) return null;
  const name = step.exerciseName.replace(/[._]/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  if (step.weightValue == null) return name;
  return `${name} · ${step.weightValue}${step.weightUnit ? ` ${step.weightUnit}` : ''}`;
}
