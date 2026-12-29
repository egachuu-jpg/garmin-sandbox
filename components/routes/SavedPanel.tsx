'use client';

import { Bike, Footprints, Pencil, Trash2 } from 'lucide-react';
import { ConfirmButton, EmptyState, LoadError } from '@/components/ui/controls';
import { fmtCalendarDate, fmtMiles, toFeet } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RouteShape } from './RouteShape';
import type { SavedRoute } from './types';

type Props = {
  routes: SavedRoute[] | null;
  loadFailed: boolean;
  onRetry: () => void;
  selectedId: string | null;
  /** The selected route's full geometry has arrived, so it can be edited. */
  editable: boolean;
  deleteFailed: boolean;
  onSelect: (id: string) => void;
  onEdit: (route: SavedRoute) => void;
  onDelete: (route: SavedRoute) => void;
};

export function SavedPanel({
  routes,
  loadFailed,
  onRetry,
  selectedId,
  editable,
  deleteFailed,
  onSelect,
  onEdit,
  onDelete,
}: Props) {
  if (!routes) {
    if (loadFailed) return <LoadError message="Couldn’t load your saved routes." onRetry={onRetry} />;
    return (
      <div className="space-y-2.5" aria-busy="true">
        {[0, 1, 2].map(i => (
          <div key={i} className="skeleton h-[74px] rounded-2xl" />
        ))}
      </div>
    );
  }
  if (routes.length === 0) {
    return <EmptyState title="No saved routes" detail="Save a suggestion or draw your own and it will show up here." />;
  }

  return (
    <ul className="space-y-2.5">
      {routes.map(r => {
        const active = r.id === selectedId;
        const SportIcon = r.sport === 'running' ? Footprints : Bike;
        return (
          <li
            key={r.id}
            className={cn('rounded-2xl border transition-colors', active ? 'border-primary' : 'border-surface-border')}
          >
            <button
              onClick={() => onSelect(r.id)}
              aria-pressed={active}
              className="flex w-full items-center gap-3 p-3 text-left"
            >
              <RouteShape coordinates={r.preview} className={active ? 'text-primary' : 'text-muted'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[13px] tabular-nums text-muted">
                  <SportIcon size={14} aria-label={r.sport === 'running' ? 'Run' : 'Ride'} />
                  {[
                    `${fmtMiles(r.distance_meters)} mi`,
                    r.ascent_meters != null && `${toFeet(r.ascent_meters)} ft`,
                    r.workout_date && fmtCalendarDate(r.workout_date),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
            </button>
            {active && (
              <div className="flex gap-2.5 px-3 pb-3">
                <button onClick={() => onEdit(r)} disabled={!editable} className="btn-quiet flex-1">
                  <Pencil size={16} aria-hidden /> Edit
                </button>
                <ConfirmButton onConfirm={() => onDelete(r)} confirmLabel="Tap to delete" className="btn-quiet flex-1">
                  <Trash2 size={16} aria-hidden /> Delete
                </ConfirmButton>
              </div>
            )}
            {active && deleteFailed && (
              <p className="px-3 pb-3 text-[13px] text-danger">Couldn’t delete that route. Try again.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
