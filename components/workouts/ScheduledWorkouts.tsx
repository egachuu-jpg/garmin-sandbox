'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, RefreshCw } from 'lucide-react';
import { EmptyState, LoadError } from '@/components/ui/controls';
import { kindMeta } from '@/components/ui/KindIcon';
import { addDays, fmtCalendarDate, fmtMiles, weekStart } from '@/lib/format';
import { useCachedJson } from '@/lib/use-cached-json';
import { cn } from '@/lib/utils';
import { workoutKind, type ScheduledWorkout } from '@/lib/workouts';
import { WorkoutRow } from './WorkoutRow';

const SCHEDULE_LINK = `/chat?prompt=${encodeURIComponent(
  "Look at my recent training and schedule this week's workouts on my Garmin calendar"
)}`;

const rowKey = (w: ScheduledWorkout, i: number) => `${w.date}:${w.detailId ?? 'none'}:${i}`;

/** Running miles only: the number that matters for load, and what the plan counts. */
const runMeters = (list: ScheduledWorkout[]) =>
  list.reduce((sum, w) => sum + (workoutKind(w) === 'ride' ? 0 : w.distanceMeters ?? 0), 0);

// The current week at a glance: seven days, what each one holds, what's done.
function WeekStrip({ monday, today, workouts }: { monday: string; today: string; workouts: ScheduledWorkout[] }) {
  const total = runMeters(workouts);
  const done = runMeters(workouts.filter(w => w.completed));

  return (
    <section className="card p-4" aria-label="This week">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-[28px] leading-none tabular-nums">
          {fmtMiles(done)}
          <span className="text-lg text-muted"> / {fmtMiles(total)} mi</span>
        </p>
        <p className="text-sm text-muted">This week</p>
      </div>

      <ol className="mt-4 grid grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => {
          const date = addDays(monday, i);
          const sessions = workouts.filter(w => w.date === date);
          const main = sessions.find(w => !w.isRestDay) ?? sessions[0];
          const kind = main ? workoutKind(main) : null;
          const isToday = date === today;
          const active = kind !== null && kind !== 'rest';
          const label = kind ? kindMeta(kind).label : 'Nothing scheduled';
          return (
            <li
              key={date}
              aria-label={`${fmtCalendarDate(date)}: ${label}${main?.completed ? ', done' : ''}`}
              className="flex flex-col items-center gap-2"
            >
              <span className={cn('text-xs', isToday ? 'font-semibold text-primary' : 'text-muted')}>
                {fmtCalendarDate(date, { weekday: 'narrow' })}
              </span>
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full',
                  isToday && 'ring-2 ring-primary ring-offset-2 ring-offset-surface-card',
                  main?.completed ? 'bg-primary text-primary-ink' : active ? 'bg-surface-raised' : ''
                )}
              >
                {main?.completed ? (
                  <Check size={16} strokeWidth={3} aria-hidden />
                ) : (
                  <span className={cn('rounded-full', active ? `h-2.5 w-2.5 ${kindMeta(kind).bg}` : 'h-1 w-1 bg-faint')} />
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function weekTitle(monday: string, thisMonday: string): string {
  if (monday === thisMonday) return 'This week';
  if (monday === addDays(thisMonday, 7)) return 'Next week';
  const short = { month: 'short', day: 'numeric' } as const;
  return `${fmtCalendarDate(monday, short)} – ${fmtCalendarDate(addDays(monday, 6), short)}`;
}

export function ScheduledWorkouts({ today }: { today: string }) {
  const { data, error, refreshing, reload } = useCachedJson<{ workouts: ScheduledWorkout[] }>('/api/workouts');
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [showEarlier, setShowEarlier] = useState(false);

  const thisMonday = weekStart(today);
  const weeks = useMemo(() => {
    const byWeek = new Map<string, ScheduledWorkout[]>();
    for (const w of data?.workouts ?? []) {
      const monday = weekStart(w.date);
      if (monday < thisMonday) continue; // cached copy from an earlier week
      byWeek.set(monday, [...(byWeek.get(monday) ?? []), w]);
    }
    return [...byWeek];
  }, [data, thisMonday]);

  if (!data) {
    if (error) return <LoadError message="Couldn’t load your schedule from Garmin." onRetry={() => reload(true)} />;
    return (
      <div aria-busy="true">
        <div className="skeleton h-36 rounded-2xl" />
        <div className="skeleton mt-6 h-64 rounded-2xl" />
      </div>
    );
  }

  if (weeks.length === 0) {
    return (
      <EmptyState title="Nothing scheduled" detail="Your coach can build the week and put it on your Garmin calendar.">
        <Link href={SCHEDULE_LINK} className="btn-primary">
          Schedule my week
        </Link>
      </EmptyState>
    );
  }

  const current = weeks.find(([monday]) => monday === thisMonday)?.[1] ?? [];
  const earlier = current.filter(w => w.date < today).length;

  return (
    <div className="space-y-6">
      <WeekStrip monday={thisMonday} today={today} workouts={current} />

      {error && (
        <p className="text-sm text-warn" role="status">
          Couldn’t reach Garmin. Showing the last saved schedule.
        </p>
      )}

      {weeks.map(([monday, list], index) => {
        const isCurrent = monday === thisMonday;
        const visible = isCurrent && !showEarlier ? list.filter(w => w.date >= today) : list;
        return (
          <section key={monday}>
            <div className="mb-2 flex min-h-[44px] items-center justify-between">
              <h2 className="font-display text-xl">{weekTitle(monday, thisMonday)}</h2>
              <div className="flex items-center gap-1">
                {isCurrent && earlier > 0 && (
                  <button
                    onClick={() => setShowEarlier(s => !s)}
                    className="min-h-[44px] px-2 text-sm font-medium text-primary active:opacity-70"
                  >
                    {showEarlier ? 'Hide earlier' : 'Show earlier'}
                  </button>
                )}
                {!isCurrent && runMeters(list) > 0 && (
                  <span className="text-sm tabular-nums text-muted">{fmtMiles(runMeters(list))} mi</span>
                )}
                {index === 0 && (
                  <button onClick={() => reload(true)} aria-label="Refresh from Garmin" className="btn-icon -mr-2">
                    <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
                  </button>
                )}
              </div>
            </div>
            <div className="card divide-y divide-surface-border overflow-hidden">
              {visible.map(w => {
                const key = rowKey(w, list.indexOf(w));
                // Today's session opens by itself: it's what the tab is usually for.
                const open = toggled[key] ?? (w.date === today && !w.completed);
                return (
                  <WorkoutRow
                    key={key}
                    workout={w}
                    isToday={w.date === today}
                    open={open}
                    onToggle={() => setToggled(t => ({ ...t, [key]: !open }))}
                  />
                );
              })}
              {visible.length === 0 && <p className="px-4 py-4 text-sm text-muted">Nothing left this week.</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
