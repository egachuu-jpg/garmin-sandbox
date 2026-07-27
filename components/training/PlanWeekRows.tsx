'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { WORKOUTS_BY_WEEK } from '@/lib/plan-schedule';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/**
 * The week rows inside a phase block. Tapping a week expands it into that
 * week's seven prescribed sessions (from lib/plan-schedule.ts — the same
 * source the home screen reads today's workout from), so the plan is
 * browsable without a trip to chat.
 */
export function PlanWeekRows({
  weeks,
  currentWeek,
  highlights,
}: {
  weeks: number[];
  currentWeek: number;
  highlights: Record<number, string>;
}) {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="divide-y divide-surface-border">
      {weeks.map(w => {
        const isOpen = open === w;
        const days = WORKOUTS_BY_WEEK[w];
        return (
          <div key={w} className={w === currentWeek ? 'bg-primary/5' : ''}>
            <button
              onClick={() => setOpen(isOpen ? null : w)}
              aria-expanded={isOpen}
              aria-controls={`plan-week-${w}`}
              className="flex w-full items-center px-4 py-2.5 gap-3 text-left active:opacity-70 transition-opacity"
            >
              <span className={`text-xs font-bold w-14 ${w === currentWeek ? 'text-primary' : 'text-muted'}`}>
                Wk {w}
                {w === currentWeek && ' ◀'}
              </span>
              <span className="text-xs text-gray-400 flex-1">{highlights[w]}</span>
              <ChevronDown
                size={14}
                className={`text-muted flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isOpen && (
              <div id={`plan-week-${w}`} className="px-4 pb-3 space-y-2">
                {days ? (
                  DAYS.map(day => {
                    const entry = days[day];
                    if (!entry) return null;
                    return (
                      <div key={day} className="flex gap-3">
                        <span className="w-9 flex-shrink-0 text-[11px] text-muted uppercase tracking-wide pt-0.5">
                          {day.slice(0, 3)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium">{entry.title}</p>
                          <p className="text-[11px] text-muted mt-0.5">{entry.detail}</p>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-muted">No daily breakdown for this week yet.</p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
