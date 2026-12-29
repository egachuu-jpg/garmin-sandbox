'use client';

import { useState } from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import { LoadError } from '@/components/ui/controls';
import { Sheet } from '@/components/ui/Sheet';
import { fmtDay } from '@/lib/format';
import { chicagoToday } from '@/lib/training';
import { useCachedJson } from '@/lib/use-cached-json';
import { cn } from '@/lib/utils';

type Conversation = { id: string; title: string | null; updated_at: string };

function HistoryList({ currentId, onPick }: { currentId: string; onPick: () => void }) {
  const { data, error, reload } = useCachedJson<Conversation[]>('/api/conversations');

  if (!data) {
    if (error) return <LoadError message="Couldn’t load your past chats." onRetry={() => reload()} />;
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="skeleton h-14" />
        ))}
      </div>
    );
  }
  if (data.length === 0) return <p className="py-8 text-center text-sm text-muted">Your chats will show up here.</p>;

  const today = chicagoToday();
  return (
    <ul className="divide-y divide-surface-border">
      {data.map(c => (
        <li key={c.id}>
          <Link
            href={`/chat?id=${c.id}`}
            prefetch={false}
            onClick={onPick}
            aria-current={c.id === currentId ? 'true' : undefined}
            className="flex min-h-[56px] items-center justify-between gap-4 py-2.5 active:opacity-70"
          >
            <span className={cn('truncate text-[15px]', c.id === currentId && 'font-medium text-primary')}>
              {c.title || 'Untitled chat'}
            </span>
            <span className="flex-shrink-0 text-xs text-muted">{fmtDay(chicagoToday(new Date(c.updated_at)), today)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HistorySheet({ currentId }: { currentId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label="Past chats" className="btn-icon">
        <History size={20} />
      </button>
      {open && (
        <Sheet title="Past chats" onClose={() => setOpen(false)}>
          <HistoryList currentId={currentId} onPick={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  );
}
