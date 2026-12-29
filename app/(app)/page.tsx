import Link from 'next/link';
import { ArrowUp } from 'lucide-react';
import { ReadinessPanel } from '@/components/home/ReadinessPanel';
import { TodayCard } from '@/components/home/TodayCard';
import { getDayWorkout } from '@/lib/plan-schedule';
import { getPlanContext, PLAN_WEEKS, RACE } from '@/lib/training';

// Date-sensitive — never statically cache a stale "today".
export const dynamic = 'force-dynamic';

export default function HomePage() {
  const { todayLabel, todayISO, dayName, status, week, daysToRace } = getPlanContext();

  return (
    <main className="page-top mx-auto min-h-dvh max-w-2xl px-4 pb-[calc(var(--nav-h)+1.5rem)]">
      <h1 className="font-display text-[32px] leading-none">{todayLabel}</h1>
      {status !== 'after' && (
        <p className="mt-1.5 text-sm text-muted">
          {status === 'active' && `Week ${week} of ${PLAN_WEEKS}`}
          {status === 'active' && daysToRace > 0 && ' · '}
          {daysToRace > 0 && `${daysToRace} ${daysToRace === 1 ? 'day' : 'days'} to ${RACE.shortName}`}
          {daysToRace === 0 && ' · Race day'}
        </p>
      )}

      <div className="mt-5">
        <ReadinessPanel today={todayISO} />
      </div>

      <div className="mb-2.5 mt-7 flex items-center justify-between">
        <h2 className="font-display text-xl">Today</h2>
        <Link href="/training" className="-my-3 flex min-h-[44px] items-center text-sm font-medium text-primary">
          Full schedule
        </Link>
      </div>
      <TodayCard today={todayISO} planned={status === 'active' ? getDayWorkout(week, dayName) : null} />

      <Link
        href="/chat"
        prefetch={false}
        className="mt-7 flex items-center justify-between rounded-3xl border border-surface-border bg-surface-card p-1 pl-4 active:bg-surface-raised"
      >
        <span className="text-base text-muted">Ask your coach…</span>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-ink">
          <ArrowUp size={20} strokeWidth={2.5} aria-hidden />
        </span>
      </Link>
    </main>
  );
}
