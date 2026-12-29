'use client';

import { useState } from 'react';
import { Locate, MapPin, Plus, Star } from 'lucide-react';
import { Chip, ConfirmButton } from '@/components/ui/controls';
import { sendJson } from '@/lib/use-cached-json';
import type { MapPoint, Place } from './types';

type Props = {
  places: Place[];
  selected: Place | null;
  customStart: MapPoint | null;
  picking: boolean;
  onSelect: (place: Place) => void;
  onPickOnMap: () => void;
  onAdd: () => void;
  onChanged: () => void;
};

/** Where the route starts: a saved place, or a one-off pin. */
export function StartPicker({ places, selected, customStart, picking, onSelect, onPickOnMap, onAdd, onChanged }: Props) {
  const usingPlace = !customStart && !picking ? selected : null;
  const [failed, setFailed] = useState(false);
  const change = (request: Promise<unknown>) => {
    setFailed(false);
    request.then(onChanged).catch(() => setFailed(true));
  };

  return (
    <div>
      <p className="mb-2 text-sm text-muted">Start from</p>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {places.map(p => (
          <Chip key={p.id} active={usingPlace?.id === p.id} onClick={() => onSelect(p)}>
            {p.is_default && <Star size={13} className="fill-current" aria-label="Default" />}
            {p.name}
          </Chip>
        ))}
        <Chip active={!!customStart || picking} onClick={onPickOnMap}>
          <MapPin size={14} aria-hidden /> {picking ? 'Tap the map' : customStart ? 'Dropped pin' : 'Drop a pin'}
        </Chip>
        <Chip active={false} onClick={onAdd}>
          <Plus size={14} aria-hidden /> Save a place
        </Chip>
      </div>
      {places.length === 0 && !customStart && (
        <p className="mt-2 text-[13px] text-warn">Save your home base first. Routes start from it.</p>
      )}
      {usingPlace && !usingPlace.is_default && (
        <div className="-mb-2 flex gap-4 text-[13px] font-medium text-muted">
          <button
            type="button"
            onClick={() => change(sendJson('/api/places', 'PUT', { id: usingPlace.id }))}
            className="min-h-[44px] active:text-fg"
          >
            Make default
          </button>
          <ConfirmButton
            key={usingPlace.id}
            onConfirm={() => change(sendJson(`/api/places?id=${usingPlace.id}`, 'DELETE'))}
            confirmLabel="Tap to confirm"
            className="min-h-[44px]"
          >
            Remove {usingPlace.name}
          </ConfirmButton>
        </div>
      )}
      {failed && <p className="mt-1 text-[13px] text-danger">That didn’t save. Try again.</p>}
    </div>
  );
}

type AddPlaceProps = {
  pin: MapPoint | null;
  onPin: (p: MapPoint) => void;
  onCancel: () => void;
  onSaved: () => void;
};

/** Takes over the panel while a new place is being pinned and named. */
export function AddPlace({ pin, onPin, onCancel, onSaved }: AddPlaceProps) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');

  const locate = () => {
    setMessage('');
    navigator.geolocation?.getCurrentPosition(
      pos => onPin({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setMessage('Couldn’t get your location. Tap the map instead.')
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin || !name.trim()) return;
    try {
      await sendJson('/api/places', 'POST', { name: name.trim(), ...pin });
      onSaved();
    } catch {
      setMessage('Couldn’t save that place. Try again.');
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-body">{pin ? 'Pin dropped. Name it to save.' : 'Tap the map where the place is.'}</p>
        <button type="button" onClick={locate} className="btn-quiet flex-shrink-0">
          <Locate size={16} aria-hidden /> Use mine
        </button>
      </div>
      <input
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Home, trailhead…"
        aria-label="Place name"
        className="field"
      />
      {message && <p className="text-[13px] text-danger">{message}</p>}
      <div className="flex gap-2.5">
        <button type="button" onClick={onCancel} className="btn-quiet flex-1">
          Cancel
        </button>
        <button type="submit" disabled={!pin || !name.trim()} className="btn-primary flex-1">
          Save place
        </button>
      </div>
    </form>
  );
}
