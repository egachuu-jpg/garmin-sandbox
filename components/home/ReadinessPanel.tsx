'use client';

import { useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { LoadError } from '@/components/ui/controls';
import { sendJson, useCachedJson } from '@/lib/use-cached-json';
import { cn } from '@/lib/utils';

type Dashboard = {
  date: string;
  readiness: number | null;
  hrv: number | null;
  sleepScore: number | null;
  bodyBattery: number | null;
  restingHr: number | null;
};

type MetricKey = 'readiness' | 'hrv' | 'sleep' | 'battery' | 'restingHr';

// Bands match Garmin's own. HRV and resting HR stay uncolored on purpose:
// they only mean something against the athlete's own baseline.
function readiness(score: number | null): { label: string; color: string } {
  if (score === null) return { label: 'No reading yet', color: 'text-muted' };
  if (score >= 75) return { label: 'Prime', color: 'text-primary' };
  if (score >= 50) return { label: 'Ready', color: 'text-primary' };
  if (score >= 25) return { label: 'Low', color: 'text-warn' };
  return { label: 'Poor. Recover today.', color: 'text-danger' };
}

const band = (value: number | null, good: number, ok: number): string =>
  value === null ? 'text-muted' : value >= good ? 'text-primary' : value >= ok ? 'text-warn' : 'text-danger';

const show = (v: number | null): string => (v === null ? '–' : String(Math.round(v)));

/** What a number means today, written by the coach on demand. */
function Insight({ text, failed, onRetry }: { text: string | undefined; failed: boolean; onRetry: () => void }) {
  if (failed) {
    return (
      <button onClick={onRetry} className="min-h-[44px] text-sm font-medium text-primary">
        Couldn’t explain that one. Try again
      </button>
    );
  }
  if (text === undefined) {
    return (
      <div className="space-y-2.5" aria-busy="true">
        {[100, 88, 60].map(w => (
          <div key={w} className="skeleton h-3.5" style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  }
  return <p className="text-[15px] leading-relaxed text-body">{text}</p>;
}

export function ReadinessPanel({ today }: { today: string }) {
  const { data, error, refreshing, offlineSince, reload } = useCachedJson<Dashboard>('/api/dashboard', {
    accept: d => d.date === today, // yesterday's readiness would mislead
  });
  const [open, setOpen] = useState<MetricKey | null>(null);
  const [insights, setInsights] = useState<Partial<Record<MetricKey, string>>>({});
  const [failed, setFailed] = useState<MetricKey | null>(null);

  if (!data) {
    if (error) {
      return (
        <div className="card">
          <LoadError message="Couldn’t reach Garmin." onRetry={() => reload(true)} />
        </div>
      );
    }
    return <div className="skeleton h-[216px] rounded-2xl" aria-busy="true" />;
  }

  const explain = async (metric: MetricKey) => {
    setFailed(null);
    try {
      const { insight } = await sendJson<{ insight: string }>('/api/insight', 'POST', { metric, dashboard: data });
      setInsights(prev => ({ ...prev, [metric]: insight }));
    } catch {
      setFailed(metric);
    }
  };

  const toggle = (metric: MetricKey) => {
    if (open === metric) return setOpen(null);
    setOpen(metric);
    if (insights[metric] === undefined) void explain(metric);
  };

  const refresh = () => {
    setOpen(null);
    setInsights({});
    void reload(true);
  };

  const { label, color } = readiness(data.readiness);
  const stats: Array<{ key: MetricKey; label: string; unit?: string; value: number | null; color: string }> = [
    { key: 'hrv', label: 'HRV', unit: 'ms', value: data.hrv, color: '' },
    { key: 'sleep', label: 'Sleep', value: data.sleepScore, color: band(data.sleepScore, 80, 60) },
    { key: 'battery', label: 'Battery', unit: '%', value: data.bodyBattery, color: band(data.bodyBattery, 50, 25) },
    { key: 'restingHr', label: 'Rest HR', value: data.restingHr, color: '' },
  ];
  const insight = open && (
    <Insight text={insights[open]} failed={failed === open} onRetry={() => explain(open)} />
  );

  return (
    <section className="card overflow-hidden" aria-label="Readiness">
      {offlineSince && (
        <p className="border-b border-surface-border px-4 py-2.5 text-[13px] text-warn">
          Offline. Showing data from{' '}
          {new Date(offlineSince).toLocaleString('en-US', {
            timeZone: 'America/Chicago',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })}
          .
        </p>
      )}

      <div className="flex items-start">
        <button
          onClick={() => toggle('readiness')}
          aria-expanded={open === 'readiness'}
          className="flex flex-1 items-end gap-3 p-4 text-left active:opacity-70"
        >
          <span className={cn('font-display text-[76px] leading-[0.78] tabular-nums', color)}>{show(data.readiness)}</span>
          <span>
            <span className="block font-medium">{label}</span>
            <span className="flex items-center gap-1 text-sm text-muted">
              Training readiness
              <ChevronDown
                size={16}
                aria-hidden
                className={cn('text-faint transition-transform', open === 'readiness' && 'rotate-180')}
              />
            </span>
          </span>
        </button>
        <button onClick={refresh} aria-label="Refresh from Garmin" className="btn-icon mr-1 mt-1">
          <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>
      {open === 'readiness' && <div className="px-4 pb-4">{insight}</div>}

      <div className="grid grid-cols-4 divide-x divide-surface-border border-t border-surface-border">
        {stats.map(s => (
          <button
            key={s.key}
            onClick={() => toggle(s.key)}
            aria-expanded={open === s.key}
            className={cn('px-1 py-3 text-center transition-colors', open === s.key && 'bg-surface-raised')}
          >
            <span className={cn('font-display block text-2xl leading-none tabular-nums', s.color)}>
              {show(s.value)}
              {s.unit && s.value !== null && <span className="text-sm text-muted"> {s.unit}</span>}
            </span>
            <span className="mt-1.5 block text-xs text-muted">{s.label}</span>
          </button>
        ))}
      </div>
      {open && open !== 'readiness' && <div className="border-t border-surface-border p-4">{insight}</div>}
    </section>
  );
}
