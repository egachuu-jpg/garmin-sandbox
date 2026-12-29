'use client';

import Link from 'next/link';
import { Check, ChevronDown, MapPin, MessageCircle } from 'lucide-react';
import { KindIcon, kindMeta } from '@/components/ui/KindIcon';
import { fmtCalendarDate, fmtMiles, fmtMinutes } from '@/lib/format';
import { cn } from '@/lib/utils';
import { routableSport, workoutKind, type ScheduledWorkout } from '@/lib/workouts';
import { WorkoutDetailPanel } from './WorkoutDetailPanel';

function workoutMeta(w: ScheduledWorkout): string {
  return [
    w.distanceMeters ? `${fmtMiles(w.distanceMeters)} mi` : null,
    w.durationSeconds ? fmtMinutes(w.durationSeconds) : null,
    kindMeta(workoutKind(w)).label,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function WorkoutRow({
  workout: w,
  isToday,
  open,
  onToggle,
}: {
  workout: ScheduledWorkout;
  isToday: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const kind = workoutKind(w);
  const quiet = kind === 'rest' || w.completed;
  const title = w.name || (w.isRestDay ? 'Rest day' : 'Workout');

  const summary = (
    <>
      <span className={cn('w-9 flex-shrink-0 text-center', isToday ? 'text-primary' : 'text-muted')}>
        <span className="block text-xs">{fmtCalendarDate(w.date, { weekday: 'short' })}</span>
        <span className={cn('font-display block text-xl leading-none', !isToday && !quiet && 'text-fg')}>
          {Number(w.date.slice(8))}
        </span>
      </span>
      <KindIcon kind={kind} />
      <span className="min-w-0 flex-1 text-left">
        <span className={cn('block text-[15px] leading-snug', quiet ? 'text-muted' : 'font-medium')}>{title}</span>
        {kind !== 'rest' && <span className="mt-0.5 block text-[13px] tabular-nums text-muted">{workoutMeta(w)}</span>}
      </span>
      {w.completed && <Check size={18} className="flex-shrink-0 text-primary" aria-label="Done" />}
    </>
  );

  // Rest days and race markers have no workout behind them, so nothing to open.
  if (!w.detailId) return <div className="flex min-h-[56px] items-center gap-3 px-4 py-2.5">{summary}</div>;

  const panelId = `workout-${w.date}-${w.detailId}`;
  const sport = routableSport(w);
  return (
    <div>
      <button
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 transition-colors active:bg-surface-raised"
      >
        {summary}
        <ChevronDown
          size={18}
          aria-hidden
          className={cn('flex-shrink-0 text-faint transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div id={panelId} className="px-4 pb-4 pt-1">
          <WorkoutDetailPanel detailId={w.detailId} />
          {!w.completed && (
            <div className="mt-4 flex gap-2.5">
              <Link
                href={`/chat?prompt=${encodeURIComponent(
                  `Walk me through "${title}" on ${fmtCalendarDate(w.date)}. Should I change anything given how I'm recovering?`
                )}`}
                className="btn-quiet flex-1"
              >
                <MessageCircle size={16} aria-hidden /> Ask coach
              </Link>
              {sport && (
                <Link href={`/routes?date=${w.date}`} className="btn-quiet flex-1">
                  <MapPin size={16} aria-hidden /> Find a route
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
