'use client';

import { useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { sendJson } from '@/lib/use-cached-json';

export type RouteDraft = {
  name: string;
  body: Record<string, unknown>;
  /** Set when the draft came from a saved route: offer to update it in place. */
  updateId: string | null;
};

export function SaveRouteSheet({
  draft,
  onClose,
  onSaved,
}: {
  draft: RouteDraft;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState(draft.name);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (updateId: string | null) => {
    if (saving || !name.trim()) return;
    setSaving(true);
    setFailed(false);
    const body = { ...draft.body, name: name.trim() };
    try {
      if (updateId) {
        await sendJson(`/api/routes/${updateId}`, 'PUT', body);
        onSaved(updateId);
      } else {
        onSaved((await sendJson<{ id: string }>('/api/routes', 'POST', body)).id);
      }
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <Sheet title="Save route" onClose={onClose}>
      <form
        onSubmit={e => {
          e.preventDefault();
          void save(draft.updateId);
        }}
        className="space-y-3 pt-1"
      >
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          onFocus={e => e.target.select()}
          aria-label="Route name"
          className="field"
        />
        {failed && <p className="text-sm text-danger">Couldn’t save the route. Try again.</p>}
        <button type="submit" disabled={saving || !name.trim()} className="btn-primary w-full">
          {saving ? 'Saving…' : draft.updateId ? 'Update route' : 'Save route'}
        </button>
        {draft.updateId && (
          <button type="button" onClick={() => save(null)} disabled={saving || !name.trim()} className="btn-quiet w-full">
            Save as a new route
          </button>
        )}
      </form>
    </Sheet>
  );
}
