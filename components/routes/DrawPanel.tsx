'use client';

import { Repeat, Trash2, Undo2 } from 'lucide-react';
import { fmtMiles, toFeet } from '@/lib/format';
import { SportToggle } from './SuggestPanel';
import type { Snapped, Sport } from './types';

type HeaderProps = {
  snapped: Snapped | null;
  snapping: boolean;
  /** False while the line on screen lags behind the points. */
  canSave: boolean;
  pointCount: number;
  onUndo: () => void;
  onSave: () => void;
};

/** Stays visible while the sheet is down, so drawing never needs it raised. */
export function DrawHeader({ snapped, snapping, canSave, pointCount, onUndo, onSave }: HeaderProps) {
  return (
    <div className="flex items-center gap-2">
      <p className="font-display flex-1 text-[28px] leading-none tabular-nums" aria-live="polite">
        {snapped ? fmtMiles(snapped.distanceMeters) : '0.0'}
        <span className="text-base text-muted">
          {' '}
          mi
          {snapping ? ' · finding path…' : snapped ? ` · ${toFeet(snapped.ascentMeters)} ft` : ''}
        </span>
      </p>
      <button onClick={onUndo} disabled={pointCount === 0} aria-label="Undo last point" className="btn-icon">
        <Undo2 size={20} />
      </button>
      <button onClick={onSave} disabled={!canSave} className="btn-primary">
        Save
      </button>
    </div>
  );
}

type Props = {
  sport: Sport;
  onSport: (s: Sport) => void;
  editingName: string | null;
  pointCount: number;
  error: string;
  onClear: () => void;
  onCloseLoop: () => void;
};

export function DrawPanel({ sport, onSport, editingName, pointCount, error, onClear, onCloseLoop }: Props) {
  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-danger">{error}</p>}
      <p className="text-sm text-muted">
        {editingName && <span className="text-body">Editing {editingName}. </span>}
        Tap the map to add points and the route follows {sport === 'running' ? 'paths' : 'roads'} between them. Drag a
        point to move it, tap it to remove it.
      </p>
      <SportToggle sport={sport} onChange={onSport} />
      <div className="flex gap-2.5">
        <button onClick={onCloseLoop} disabled={pointCount < 2} className="btn-quiet flex-1">
          <Repeat size={16} aria-hidden /> Back to start
        </button>
        <button onClick={onClear} disabled={pointCount === 0} className="btn-quiet flex-1">
          <Trash2 size={16} aria-hidden /> Clear
        </button>
      </div>
    </div>
  );
}
