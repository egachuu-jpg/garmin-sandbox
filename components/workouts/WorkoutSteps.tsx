'use client';

import { Repeat } from 'lucide-react';
import {
  fmtDistance,
  fmtDuration,
  stepEndLabel,
  stepExerciseLabel,
  stepTargetLabel,
  stepTypeColor,
  stepTypeLabel,
  type WorkoutDetail,
  type WorkoutStep,
} from '@/lib/workout-detail';

function StepRow({ step }: { step: WorkoutStep }) {
  // Repeat groups carry their iteration count and the block they repeat.
  if (step.repeatCount != null && step.steps.length > 0) {
    return (
      <div className="rounded-xl border border-surface-border bg-surface/60 p-2.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-purple-400">
          <Repeat size={12} />
          {step.repeatCount}× {step.steps.length === 1 ? '' : `(${step.steps.length} steps)`}
        </p>
        <div className="mt-2 space-y-2 border-l border-surface-border pl-2.5">
          {step.steps.map((s, i) => (
            <StepRow key={i} step={s} />
          ))}
        </div>
      </div>
    );
  }

  const end = stepEndLabel(step);
  const target = stepTargetLabel(step);
  const exercise = stepExerciseLabel(step);

  return (
    <div className="flex items-baseline gap-2.5">
      <span className={`w-[78px] flex-shrink-0 text-[11px] font-semibold uppercase tracking-wide ${stepTypeColor(step.type)}`}>
        {stepTypeLabel(step.type)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {exercise ?? end ?? '—'}
          {exercise && end && <span className="text-muted"> · {end}</span>}
          {target && <span className="text-muted"> @ {target}</span>}
        </p>
        {step.description && <p className="mt-0.5 text-xs text-muted">{step.description}</p>}
      </div>
    </div>
  );
}

export function WorkoutSteps({ workout }: { workout: WorkoutDetail }) {
  const summary = [
    workout.estimatedDistanceMeters ? fmtDistance(workout.estimatedDistanceMeters) : null,
    workout.estimatedDurationSeconds ? fmtDuration(workout.estimatedDurationSeconds) : null,
    workout.trainingEffectLabel?.replace(/_/g, ' ').toLowerCase(),
    workout.workoutType?.replace(/_/g, ' ').toLowerCase(),
  ].filter(Boolean);

  return (
    <div className="space-y-3">
      {workout.description && <p className="text-xs text-muted">{workout.description}</p>}

      {summary.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {summary.map(s => (
            <span
              key={s}
              className="rounded-full border border-surface-border px-2 py-0.5 text-[11px] text-muted"
            >
              {s}
            </span>
          ))}
        </div>
      )}

      {workout.steps.length > 0 ? (
        <div className="space-y-2.5">
          {workout.steps.map((s, i) => (
            <StepRow key={i} step={s} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted">This workout has no structured steps.</p>
      )}
    </div>
  );
}
