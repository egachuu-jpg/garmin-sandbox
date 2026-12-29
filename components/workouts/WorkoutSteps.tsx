import { Repeat } from 'lucide-react';
import {
  stepEndLabel,
  stepExerciseLabel,
  stepTargetLabel,
  stepTypeColor,
  stepTypeLabel,
  type WorkoutDetail,
  type WorkoutStep,
} from '@/lib/workout-detail';
import { cn } from '@/lib/utils';

function StepRow({ step }: { step: WorkoutStep }) {
  // Repeat groups carry their iteration count and the block they repeat.
  if (step.repeatCount != null && step.steps.length > 0) {
    return (
      <li className="rounded-xl bg-surface-raised/60 p-3">
        <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold">
          <Repeat size={14} className="text-muted" aria-hidden />
          {step.repeatCount} times
        </p>
        <ol className="space-y-2">
          {step.steps.map((s, i) => (
            <StepRow key={i} step={s} />
          ))}
        </ol>
      </li>
    );
  }

  const end = stepEndLabel(step);
  const target = stepTargetLabel(step);
  const exercise = stepExerciseLabel(step);

  return (
    <li className="flex items-baseline gap-3 text-sm">
      <span className={cn('w-[72px] flex-shrink-0 text-[13px] font-medium', stepTypeColor(step.type))}>
        {stepTypeLabel(step.type)}
      </span>
      <div className="min-w-0 flex-1 tabular-nums">
        <p className="flex flex-wrap justify-between gap-x-3">
          <span>
            {exercise ?? end ?? '—'}
            {exercise && end && <span className="text-muted"> · {end}</span>}
          </span>
          {target && <span className="text-muted">{target}</span>}
        </p>
        {step.description && <p className="mt-0.5 text-[13px] text-muted">{step.description}</p>}
      </div>
    </li>
  );
}

export function WorkoutSteps({ workout }: { workout: WorkoutDetail }) {
  return (
    <div className="space-y-3">
      {workout.description && <p className="text-sm text-body">{workout.description}</p>}
      {workout.steps.length > 0 ? (
        <ol className="space-y-2.5">
          {workout.steps.map((s, i) => (
            <StepRow key={i} step={s} />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">This workout has no structured steps.</p>
      )}
    </div>
  );
}
