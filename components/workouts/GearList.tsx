'use client';

import { useEffect, useState } from 'react';
import { Plus, TriangleAlert } from 'lucide-react';
import { ConfirmButton, EmptyState, LoadError, Segmented } from '@/components/ui/controls';
import { Sheet } from '@/components/ui/Sheet';
import { fetchJson, sendJson, useCachedJson } from '@/lib/use-cached-json';
import { cn } from '@/lib/utils';

type GearItem = {
  id: string;
  name: string;
  type: string;
  total_miles: number;
  alert_threshold_miles: number;
  used_pct: number;
  notes: string | null;
  /** False when Garmin couldn't be reached, so total_miles is missing its share. */
  synced: boolean;
};

type GarminGear = { uuid: string; name: string; type: string; miles: number; linked: boolean };

const TYPES: Record<string, string> = {
  running_shoe: 'Running shoe',
  trail_shoe: 'Trail shoe',
  road_bike: 'Road bike',
  other: 'Other',
};

function GarminPicker({ selected, onSelect }: { selected: string | null; onSelect: (g: GarminGear) => void }) {
  const [gear, setGear] = useState<GarminGear[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchJson<{ gear: GarminGear[] }>('/api/gear/garmin')
      .then(r => setGear(r.data.gear))
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="py-3 text-sm text-danger">Couldn’t reach Garmin. Try again, or add it by hand.</p>;
  if (!gear) return <div className="skeleton h-32" aria-busy="true" />;
  if (gear.length === 0) {
    return <p className="py-3 text-sm text-muted">No active gear in Garmin Connect. Add your shoes there first.</p>;
  }
  return (
    <div className="space-y-2">
      {gear.map(g => (
        <button
          type="button"
          key={g.uuid}
          disabled={g.linked}
          aria-pressed={selected === g.uuid}
          onClick={() => onSelect(g)}
          className={cn(
            'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-2 text-left transition-colors disabled:opacity-50',
            selected === g.uuid ? 'border-primary bg-primary-dim' : 'border-surface-border'
          )}
        >
          <span className="truncate text-[15px] font-medium">{g.name}</span>
          <span className="flex-shrink-0 text-[13px] tabular-nums text-muted">{g.linked ? 'Added' : `${g.miles} mi`}</span>
        </button>
      ))}
    </div>
  );
}

function AddGearSheet({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [mode, setMode] = useState<'garmin' | 'manual'>('garmin');
  const [picked, setPicked] = useState<GarminGear | null>(null);
  const [manual, setManual] = useState({ name: '', type: 'running_shoe', miles: '' });
  const [threshold, setThreshold] = useState('400');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const ready = mode === 'garmin' ? !!picked : !!manual.name.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || !ready) return;
    setSaving(true);
    setFailed(false);
    const source =
      mode === 'garmin' && picked
        ? // Garmin already counts every mile on the shoe, so no offset.
          { name: picked.name, type: picked.type, garmin_gear_uuid: picked.uuid, mileage_offset: 0 }
        : { name: manual.name.trim(), type: manual.type, mileage_offset: Number(manual.miles) || 0 };
    try {
      await sendJson('/api/gear', 'POST', { ...source, alert_threshold_miles: Number(threshold) || 400, notes });
      onAdded();
      onClose();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  }

  return (
    <Sheet title="Add gear" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 pt-1">
        <Segmented
          label="Where the gear comes from"
          options={[['garmin', 'From Garmin'], ['manual', 'By hand']] as const}
          value={mode}
          onChange={setMode}
        />

        {mode === 'garmin' ? (
          <GarminPicker selected={picked?.uuid ?? null} onSelect={setPicked} />
        ) : (
          <>
            <label className="block text-sm text-muted">
              Name
              <input
                value={manual.name}
                onChange={e => setManual(f => ({ ...f, name: e.target.value }))}
                placeholder="Nike Vomero 17"
                className="field mt-1.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm text-muted">
                Type
                <select
                  value={manual.type}
                  onChange={e => setManual(f => ({ ...f, type: e.target.value }))}
                  className="field mt-1.5"
                >
                  {Object.entries(TYPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm text-muted">
                Miles so far
                <input
                  inputMode="decimal"
                  value={manual.miles}
                  onChange={e => setManual(f => ({ ...f, miles: e.target.value }))}
                  placeholder="0"
                  className="field mt-1.5"
                />
              </label>
            </div>
            <p className="text-[13px] text-muted">Gear added by hand doesn’t pick up miles from Garmin.</p>
          </>
        )}

        <label className="block text-sm text-muted">
          Replace after (miles)
          <input
            inputMode="numeric"
            value={threshold}
            onChange={e => setThreshold(e.target.value)}
            className="field mt-1.5"
          />
        </label>
        <label className="block text-sm text-muted">
          Notes
          <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" className="field mt-1.5" />
        </label>

        {failed && <p className="text-sm text-danger">Couldn’t save that. Try again.</p>}
        <button type="submit" disabled={!ready || saving} className="btn-primary w-full">
          {saving ? 'Adding…' : 'Add gear'}
        </button>
      </form>
    </Sheet>
  );
}

function GearCard({ item, onRetire }: { item: GearItem; onRetire: () => void }) {
  const { used_pct: pct } = item;
  const left = item.alert_threshold_miles - item.total_miles;
  const worn = pct >= 100;
  const wearing = pct >= 80;
  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{item.name}</p>
          <p className="mt-0.5 truncate text-[13px] text-muted">
            {[TYPES[item.type] ?? item.type, item.notes].filter(Boolean).join(' · ')}
          </p>
        </div>
        <p className="font-display flex-shrink-0 text-[28px] leading-none tabular-nums">
          {item.total_miles}
          <span className="text-base text-muted"> mi</span>
        </p>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-raised">
        <div
          className={cn('h-full rounded-full', worn ? 'bg-danger' : wearing ? 'bg-warn' : 'bg-primary')}
          style={{ width: `${Math.min(pct, 100)}%` }}
        />
      </div>

      <div className="-mb-2 mt-1 flex items-center justify-between">
        <p className={cn('flex items-center gap-1.5 text-[13px]', worn ? 'text-danger' : wearing ? 'text-warn' : 'text-muted')}>
          {(wearing || !item.synced) && <TriangleAlert size={14} aria-hidden />}
          {!item.synced
            ? 'Garmin miles missing'
            : worn
              ? `${-left} mi over. Time to replace.`
              : `${left} mi left of ${item.alert_threshold_miles}`}
        </p>
        <ConfirmButton
          onConfirm={onRetire}
          confirmLabel="Tap to confirm"
          className="-mr-2 min-h-[44px] px-2 text-[13px] font-medium text-muted"
        >
          Retire
        </ConfirmButton>
      </div>
    </li>
  );
}

export function GearList() {
  const { data, error, reload } = useCachedJson<{ gear: GearItem[] }>('/api/gear');
  const [adding, setAdding] = useState(false);
  const [retireFailed, setRetireFailed] = useState(false);

  const retire = async (id: string) => {
    setRetireFailed(false);
    try {
      await sendJson('/api/gear', 'PATCH', { id, retired: true });
      await reload();
    } catch {
      setRetireFailed(true);
    }
  };

  const addButton = (
    <button onClick={() => setAdding(true)} className="btn-primary">
      <Plus size={18} aria-hidden /> Add gear
    </button>
  );

  return (
    <>
      {data ? (
        data.gear.length > 0 ? (
          <>
            <ul className="space-y-3">
              {data.gear.map(item => (
                <GearCard key={item.id} item={item} onRetire={() => retire(item.id)} />
              ))}
            </ul>
            {retireFailed && <p className="mt-3 text-sm text-danger">Couldn’t retire that. Try again.</p>}
            <div className="mt-5 flex justify-center">{addButton}</div>
          </>
        ) : (
          <EmptyState title="No gear yet" detail="Add your shoes to track their miles and know when to replace them.">
            {addButton}
          </EmptyState>
        )
      ) : error ? (
        <LoadError message="Couldn’t load your gear." onRetry={() => reload()} />
      ) : (
        <div className="space-y-3" aria-busy="true">
          <div className="skeleton h-[118px] rounded-2xl" />
          <div className="skeleton h-[118px] rounded-2xl" />
        </div>
      )}
      {adding && <AddGearSheet onClose={() => setAdding(false)} onAdded={() => reload()} />}
    </>
  );
}
