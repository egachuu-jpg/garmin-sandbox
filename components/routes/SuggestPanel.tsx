'use client';

import { useState } from 'react';
import { ArrowUp, ChevronDown, Minus, Pencil, Plus, SlidersHorizontal } from 'lucide-react';
import { Chip, Segmented } from '@/components/ui/controls';
import { KindIcon } from '@/components/ui/KindIcon';
import { fmtCalendarDate, fmtMiles, toFeet } from '@/lib/format';
import { cn } from '@/lib/utils';
import { workoutKind, type ScheduledWorkout } from '@/lib/workouts';
import { RouteShape } from './RouteShape';
import type { Candidate, RoutePrefs, Sport, SportPrefs, SuggestResponse } from './types';

const SPORTS = [['running', 'Run'], ['cycling', 'Ride']] as const;
const SHAPES = [['loop', 'Loop'], ['out_and_back', 'Out and back']] as const;
const SURFACES = [['trails', 'Trails'], ['mixed', 'Mixed'], ['roads', 'Roads']] as const;
const ELEVATIONS = [['flat', 'Flat'], ['any', 'Any'], ['hilly', 'Hilly']] as const;

const labelOf = <T extends string>(options: ReadonlyArray<readonly [T, string]>, value: T) =>
  options.find(([v]) => v === value)![1];

export function SportToggle({ sport, onChange }: { sport: Sport; onChange: (s: Sport) => void }) {
  return <Segmented label="Sport" options={SPORTS} value={sport} onChange={onChange} />;
}

export type RouteRequest = SportPrefs & { distanceMi: string; date: string };

type FormProps = {
  request: RouteRequest;
  onChange: (patch: Partial<RouteRequest>) => void;
  workouts: ScheduledWorkout[];
  selectedWorkout: ScheduledWorkout | null;
  onSelectWorkout: (w: ScheduledWorkout | null) => void;
  startPicker: React.ReactNode;
};

export function SuggestForm({
  request: { sport, distanceMi, date, prefs },
  onChange,
  workouts,
  selectedWorkout,
  onSelectWorkout,
  startPicker,
}: FormProps) {
  const [showPrefs, setShowPrefs] = useState(false);
  const setPrefs = (patch: Partial<RoutePrefs>) => onChange({ prefs: { ...prefs, ...patch } });
  const nudge = (by: number) =>
    onChange({ distanceMi: Math.max(0.5, Math.round(((parseFloat(distanceMi) || 0) + by) * 2) / 2).toFixed(1) });

  return (
    <div className="space-y-5">
      {workouts.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-muted">Match a workout</p>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {workouts.slice(0, 10).map(w => (
              <Chip
                key={`${w.date}:${w.detailId}`}
                active={w === selectedWorkout}
                onClick={() => onSelectWorkout(w === selectedWorkout ? null : w)}
              >
                <KindIcon kind={workoutKind(w)} size={15} />
                {fmtCalendarDate(w.date, { weekday: 'short' })} · {w.name ?? 'Workout'}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <div className="w-36">
          <SportToggle sport={sport} onChange={s => onChange({ sport: s })} />
        </div>
        <div className="flex items-center">
          <button type="button" onClick={() => nudge(-0.5)} aria-label="Shorter" className="btn-icon">
            <Minus size={20} />
          </button>
          <label className="flex items-baseline gap-1">
            <span className="sr-only">Distance in miles</span>
            <input
              value={distanceMi}
              onChange={e => onChange({ distanceMi: e.target.value })}
              onFocus={e => e.target.select()}
              inputMode="decimal"
              className="font-display w-[3.25rem] rounded-md bg-transparent text-right text-[32px] leading-none tabular-nums"
            />
            <span className="text-sm text-muted">mi</span>
          </label>
          <button type="button" onClick={() => nudge(0.5)} aria-label="Longer" className="btn-icon">
            <Plus size={20} />
          </button>
        </div>
      </div>

      {startPicker}

      <div>
        <button
          type="button"
          onClick={() => setShowPrefs(s => !s)}
          aria-expanded={showPrefs}
          className="flex min-h-[44px] w-full items-center gap-2 text-left text-sm active:opacity-70"
        >
          <SlidersHorizontal size={16} className="text-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-body">
            {[
              fmtCalendarDate(date),
              labelOf(SHAPES, prefs.shape),
              labelOf(SURFACES, prefs.surface).toLowerCase(),
              prefs.elevation !== 'any' && labelOf(ELEVATIONS, prefs.elevation).toLowerCase(),
              prefs.avoidBusyRoads && 'quiet roads',
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
          <ChevronDown size={18} aria-hidden className={cn('text-faint transition-transform', showPrefs && 'rotate-180')} />
        </button>
        {showPrefs && (
          <div className="space-y-3 pt-2">
            <Segmented label="Shape" options={SHAPES} value={prefs.shape} onChange={shape => setPrefs({ shape })} />
            <Segmented label="Surface" options={SURFACES} value={prefs.surface} onChange={surface => setPrefs({ surface })} />
            <Segmented
              label="Hills"
              options={ELEVATIONS.map(([v, l]) => [v, v === 'any' ? 'Any hills' : l] as const)}
              value={prefs.elevation}
              onChange={elevation => setPrefs({ elevation })}
            />
            <div className="flex items-center gap-3">
              <input
                type="date"
                aria-label="Date, for the wind forecast"
                value={date}
                onChange={e => e.target.value && onChange({ date: e.target.value })}
                className="field flex-1"
              />
              <Chip active={prefs.avoidBusyRoads} onClick={() => setPrefs({ avoidBusyRoads: !prefs.avoidBusyRoads })}>
                Quiet roads
              </Chip>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

type ActionProps = { disabled: boolean; loading: boolean; error: string; onGenerate: () => void };

/** The form's submit, in the sheet's footer so it's always one tap away. */
export function SuggestAction({ disabled, loading, error, onGenerate }: ActionProps) {
  return (
    <>
      {error && <p className="mb-2 text-sm text-danger">{error}</p>}
      <button type="button" onClick={onGenerate} disabled={disabled || loading} className="btn-primary w-full">
        {loading ? 'Building routes…' : 'Suggest routes'}
      </button>
    </>
  );
}

function WindSummary({ wind, windy }: Pick<SuggestResponse, 'wind' | 'windy'>) {
  if (!wind) return <p className="text-sm text-muted">No wind forecast for that date yet. They reach about 16 days out.</p>;
  return (
    <p className="flex items-center gap-2.5 text-sm">
      <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-surface-raised">
        {/* The forecast gives where wind comes from; the arrow shows where it pushes you. */}
        <ArrowUp
          size={18}
          aria-hidden
          className={windy ? 'text-warn' : 'text-muted'}
          style={{ transform: `rotate(${wind.directionDeg + 180}deg)` }}
        />
      </span>
      <span>
        {wind.speedMph} mph from the {wind.directionLabel}
        <span className="text-muted">, gusts {wind.gustMph}.</span>
        {windy && <span className="text-warn"> Routes shaped around it.</span>}
      </span>
    </p>
  );
}

type ResultProps = {
  request: RouteRequest;
  startName: string;
  result: SuggestResponse;
  selected: number;
  colorOf: (index: number) => string;
  onSelect: (index: number) => void;
  onEditRequest: () => void;
  onEdit: (c: Candidate) => void;
  onSave: (c: Candidate) => void;
};

export function SuggestResults({
  request,
  startName,
  result,
  selected,
  colorOf,
  onSelect,
  onEditRequest,
  onEdit,
  onSave,
}: ResultProps) {
  return (
    <div className="space-y-3">
      <button onClick={onEditRequest} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left">
        <span className="min-w-0 truncate text-[15px] font-medium">
          {request.distanceMi} mi {request.sport === 'running' ? 'run' : 'ride'}
          <span className="font-normal text-muted">
            {' '}
            from {startName}, {fmtCalendarDate(request.date)}
          </span>
        </span>
        <span className="flex-shrink-0 text-sm font-medium text-primary">Change</span>
      </button>

      <WindSummary wind={result.wind} windy={result.windy} />

      <ul className="space-y-2.5">
        {result.candidates.map((c, i) => {
          const active = i === selected;
          return (
            <li
              key={c.name}
              className={cn('rounded-2xl border transition-colors', active ? 'border-primary' : 'border-surface-border')}
            >
              <button
                onClick={() => onSelect(i)}
                aria-pressed={active}
                className="flex w-full items-center gap-3 p-3 text-left"
              >
                <span style={{ color: colorOf(i) }}>
                  <RouteShape coordinates={c.geojson.coordinates} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">{c.name}</span>
                    <span className="flex-shrink-0 text-sm tabular-nums">
                      {fmtMiles(c.distanceMeters)} mi
                      <span className="text-muted"> · {toFeet(c.ascentMeters)} ft</span>
                    </span>
                  </span>
                  {active && <span className="mt-1 block text-[13px] leading-snug text-muted">{c.explanation}</span>}
                </span>
              </button>
              {active && (
                <div className="flex gap-2.5 px-3 pb-3">
                  <button onClick={() => onEdit(c)} className="btn-quiet flex-1">
                    <Pencil size={16} aria-hidden /> Adjust
                  </button>
                  <button onClick={() => onSave(c)} className="btn-primary flex-1">
                    Save route
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
