'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { KindIcon } from '@/components/ui/KindIcon';
import { PLAN_PHASES, PLAN_WEEK_SUMMARY, WORKOUTS_BY_WEEK } from '@/lib/plan-schedule';
import { fmtCalendarDate } from '@/lib/format';
import { getPlanContext, PLAN_WEEKS, RACE } from '@/lib/training';
import { cn } from '@/lib/utils';
import { workoutKind } from '@/lib/workouts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PEAK_MILES = Math.max(...PLAN_WEEK_SUMMARY.map(w => w.miles));

const chatLink = (prompt: string) => `/chat?prompt=${encodeURIComponent(prompt)}`;

export function PlanOverview() {
  const { status, week: currentWeek, daysToRace, daysSinceStart } = getPlanContext();
  const [selected, setSelected] = useState(currentWeek);

  const summary = PLAN_WEEK_SUMMARY[selected - 1];
  const phase = PLAN_PHASES.find(p => selected >= p.from && selected <= p.to)!;
  const isPast = (week: number) => status === 'after' || (status === 'active' && week < currentWeek);

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{RACE.name}, {fmtCalendarDate(RACE.date, { month: 'short', day: 'numeric' })}</p>
          <p className="font-display mt-1 text-2xl leading-tight">
            {status === 'after'
              ? 'Plan complete'
              : status === 'before'
                ? `Starts in ${-daysSinceStart} ${daysSinceStart === -1 ? 'day' : 'days'}`
                : daysToRace > 0
                  ? `${daysToRace} ${daysToRace === 1 ? 'day' : 'days'} to race`
                  : daysToRace === 0
                    ? 'Race day'
                    : 'Race done. Recover.'}
          </p>
        </div>
        {status === 'after' && (
          <Link
            href={chatLink(`The ${RACE.shortName} plan is finished. Look at my recent training and help me decide what to build toward next.`)}
            className="btn-primary flex-shrink-0"
          >
            Plan what’s next
          </Link>
        )}
      </div>

      {/* Volume profile: the shape of the build, and the week picker. */}
      <div className="card mt-4 p-4">
        <p className="mb-3 text-sm text-muted">Planned miles per week</p>
        <div className="flex h-28 items-stretch gap-0.5" role="group" aria-label="Choose a week">
          {PLAN_WEEK_SUMMARY.map(w => (
            <button
              key={w.week}
              onClick={() => setSelected(w.week)}
              aria-pressed={w.week === selected}
              aria-label={`Week ${w.week}: ${w.miles} miles, ${w.focus}`}
              className="group flex flex-1 flex-col items-center justify-end"
            >
              {w.week === selected && (
                <span className="mb-1 text-xs font-semibold tabular-nums text-fg">{w.miles}</span>
              )}
              <span
                className={cn(
                  'w-full max-w-[24px] rounded-t transition-colors',
                  w.week === selected
                    ? 'bg-primary'
                    : isPast(w.week)
                      ? 'bg-faint/60 group-active:bg-faint'
                      : 'bg-kind-easy/45 group-active:bg-kind-easy/70'
                )}
                style={{ height: `${(w.miles / PEAK_MILES) * 80}%` }}
              />
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex gap-0.5 border-t border-surface-border pt-1.5 text-[11px] text-muted" aria-hidden>
          {PLAN_PHASES.map(p => (
            <span
              key={p.label}
              className={cn('truncate', p === phase && 'text-fg')}
              style={{ flex: p.to - p.from + 1 }}
            >
              {p.from}–{p.to}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between">
        <div className="min-w-0">
          <h2 className="font-display text-2xl leading-tight">
            Week {selected}
            {status === 'active' && selected === currentWeek && <span className="text-primary"> · now</span>}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {phase.label} · {selected === PLAN_WEEKS || selected === 14 ? '≈' : ''}
            {summary.miles} mi · {summary.focus}
          </p>
        </div>
        <div className="-mr-2 flex">
          <button
            onClick={() => setSelected(s => s - 1)}
            disabled={selected === 1}
            aria-label="Previous week"
            className="btn-icon"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            onClick={() => setSelected(s => s + 1)}
            disabled={selected === PLAN_WEEKS}
            aria-label="Next week"
            className="btn-icon"
          >
            <ChevronRight size={22} />
          </button>
        </div>
      </div>

      <ul className="card mt-3 divide-y divide-surface-border">
        {DAYS.map(day => {
          const entry = WORKOUTS_BY_WEEK[selected][day];
          const kind = workoutKind({
            name: entry.title,
            sport: null,
            isRestDay: /^(complete )?rest\b|^recovery$/i.test(entry.title),
            isRaceDay: /race day/i.test(entry.title),
          });
          return (
            <li key={day} className="flex gap-3 px-4 py-3">
              <span className="w-9 flex-shrink-0 pt-px text-sm text-muted">{day.slice(0, 3)}</span>
              <KindIcon kind={kind} size={16} className="mt-0.5" />
              <div className="min-w-0">
                <p className={cn('text-[15px] leading-snug', kind === 'rest' ? 'text-muted' : 'font-medium')}>
                  {entry.title}
                </p>
                {kind !== 'rest' && <p className="mt-0.5 text-[13px] text-muted">{entry.detail}</p>}
              </div>
            </li>
          );
        })}
      </ul>

      {status !== 'after' && (
        <Link
          href={chatLink(`What's on the plan for Week ${selected}? Walk me through each day's workout.`)}
          className="btn-quiet mt-3 w-full"
        >
          Ask coach about week {selected}
        </Link>
      )}
    </div>
  );
}
