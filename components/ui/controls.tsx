'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<readonly [value: T, label: string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl border border-surface-border bg-surface p-1">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={cn(
            'min-h-[36px] flex-1 rounded-lg px-3 text-sm font-medium transition-colors',
            v === value ? 'bg-surface-raised text-fg' : 'text-muted'
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-[40px] flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-medium transition-colors',
        active ? 'border-primary bg-primary-dim text-primary' : 'border-surface-border text-body active:bg-surface-raised'
      )}
    >
      {children}
    </button>
  );
}

/** Two-tap destructive action: the first tap arms it, and it disarms by itself. */
export function ConfirmButton({
  onConfirm,
  confirmLabel,
  className,
  children,
}: {
  onConfirm: () => void;
  confirmLabel: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
      className={cn(className, armed && '!border-danger/50 !text-danger')}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted">{message}</p>
      <button onClick={onRetry} className="btn-quiet">
        Try again
      </button>
    </div>
  );
}

export function EmptyState({ title, detail, children }: { title: string; detail: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <p className="font-medium">{title}</p>
      <p className="mb-5 mt-1 max-w-[34ch] text-sm text-muted">{detail}</p>
      {children}
    </div>
  );
}
