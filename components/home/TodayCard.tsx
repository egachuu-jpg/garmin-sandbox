'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { WorkoutRow } from '@/components/workouts/WorkoutRow';
import { useCachedJson } from '@/lib/use-cached-json';
import type { ScheduledWorkout } from '@/lib/workouts';

type Props = {
  today: string;
  /** The transcribed plan's entry for today, or null outside the plan. */
  planned: { title: string; detail: string } | null;
};

/**
 * Today's session as it stands on the Garmin calendar, since the coach adapts
 * workouts there. Falls back to the written plan when nothing is scheduled.
 */
export function TodayCard({ today, planned }: Props) {
  const { data, error } = useCachedJson<{ workouts: ScheduledWorkout[] }>('/api/workouts');
  const [open, setOpen] = useState<string | null>(null);

  if (!data && !error) return <div className="skeleton h-[76px] rounded-2xl" aria-busy="true" />;

  const sessions = data?.workouts.filter(w => w.date === today) ?? [];
  if (sessions.length > 0) {
    return (
      <div className="card divide-y divide-surface-border overflow-hidden">
        {sessions.map((w, i) => {
          const key = `${w.detailId}:${i}`;
          return (
            <WorkoutRow
              key={key}
              workout={w}
              isToday
              open={open === key}
              onToggle={() => setOpen(open === key ? null : key)}
            />
          );
        })}
      </div>
    );
  }

  if (planned) {
    return (
      <div className="card p-4">
        <p className="font-medium">{planned.title}</p>
        <p className="mt-1 text-sm text-muted">{planned.detail}</p>
        <p className="mt-3 text-[13px] text-muted">From the written plan. Nothing is on your Garmin calendar today.</p>
      </div>
    );
  }

  return (
    <Link
      href={`/chat?prompt=${encodeURIComponent('What should I do for training today, given how I’m recovering?')}`}
      className="card flex min-h-[72px] items-center justify-between gap-3 p-4 active:bg-surface-raised"
    >
      <span>
        <span className="block font-medium">
          {error && !data ? 'Couldn’t load today’s workout' : 'Nothing scheduled today'}
        </span>
        <span className="mt-0.5 block text-sm text-muted">Ask your coach what to do</span>
      </span>
      <ChevronRight size={20} className="flex-shrink-0 text-faint" aria-hidden />
    </Link>
  );
}
