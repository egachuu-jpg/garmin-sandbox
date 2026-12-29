'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// Modal bottom sheet on a native <dialog>: the browser supplies the focus trap,
// Escape, the inert background and the top layer. Mount it to open it.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="sheet"
      onClose={onClose}
      onClick={e => {
        if (e.target === e.currentTarget) onClose(); // the backdrop
      }}
    >
      <div className="flex max-h-[inherit] flex-col rounded-t-3xl border-t border-surface-border bg-surface-card pb-[max(env(safe-area-inset-bottom),1.25rem)]">
        <div className="flex items-center justify-between pl-5 pr-2 pt-2">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="btn-icon">
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-1">{children}</div>
      </div>
    </dialog>
  );
}
