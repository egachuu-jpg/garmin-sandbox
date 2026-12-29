'use client';

import { LoadError } from '@/components/ui/controls';
import { useCachedJson } from '@/lib/use-cached-json';
import type { WorkoutDetail } from '@/lib/workout-detail';
import { WorkoutSteps } from './WorkoutSteps';

/** A workout's step structure, fetched when its card is opened. */
export function WorkoutDetailPanel({ detailId }: { detailId: string }) {
  const { data, error, reload } = useCachedJson<{ workout: WorkoutDetail }>(
    `/api/workouts/${encodeURIComponent(detailId)}`,
    { persist: false }
  );

  if (data) return <WorkoutSteps workout={data.workout} />;
  if (error) return <LoadError message="Couldn’t load this workout’s steps." onRetry={() => reload()} />;
  return (
    <div className="space-y-3" aria-busy="true">
      {[85, 65, 50].map(w => (
        <div key={w} className="skeleton h-4" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}
