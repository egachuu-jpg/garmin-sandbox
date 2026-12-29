import { memo, useState } from 'react';
import { Check, ChevronDown, LoaderCircle, RotateCcw, X } from 'lucide-react';
import type { ToolCall } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { Markdown } from './Markdown';
import { toolLabel } from './tool-labels';
import type { Message } from './useCoachChat';

// What the coach looked up, folded to one line: the current lookup while it
// works, then a count that opens into the list.
function ToolActivity({ calls }: { calls: ToolCall[] }) {
  const [open, setOpen] = useState(false);
  const running = calls.filter(c => c.status === 'pending');
  const failed = calls.filter(c => c.status === 'error').length;

  return (
    <div className="text-[13px] text-muted">
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="-my-1.5 flex min-h-[36px] items-center gap-1.5 active:text-fg"
      >
        {running.length > 0 ? (
          <>
            <LoaderCircle size={14} className="animate-spin text-primary" aria-hidden />
            <span>{toolLabel(running[0].name)}…</span>
          </>
        ) : (
          <>
            <Check size={14} className="text-primary" aria-hidden />
            <span>
              {calls.length === 1 ? toolLabel(calls[0].name) : `${calls.length} lookups`}
              {failed > 0 && <span className="text-danger"> · {failed} failed</span>}
            </span>
          </>
        )}
        <ChevronDown size={14} className={cn('transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul className="mb-1 mt-1 space-y-1.5 border-l border-surface-border pl-3">
          {calls.map(c => (
            <li key={c.id} className="flex items-center gap-1.5">
              {c.status === 'pending' ? (
                <LoaderCircle size={12} className="animate-spin" aria-label="Running" />
              ) : c.status === 'error' ? (
                <X size={12} className="text-danger" aria-label="Failed" />
              ) : (
                <Check size={12} className="text-primary" aria-label="Done" />
              )}
              {toolLabel(c.name)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex h-6 items-center gap-1" role="status" aria-label="Coach is thinking">
      {[0, 150, 300].map(delay => (
        <span
          key={delay}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

// Memoized so a streaming reply re-renders one bubble, not the whole transcript.
export const MessageBubble = memo(function MessageBubble({
  message,
  onRetry,
}: {
  message: Message;
  onRetry?: () => void;
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-surface-raised px-4 py-2.5 text-[15px] leading-relaxed">
          {message.text}
        </p>
      </div>
    );
  }

  const working = message.toolCalls.some(c => c.status === 'pending');
  return (
    <div className="space-y-2">
      {message.toolCalls.length > 0 && <ToolActivity calls={message.toolCalls} />}

      {message.text ? (
        <div className={cn('break-words text-[15px] leading-relaxed', message.error ? 'text-muted' : 'text-body')}>
          <Markdown>{message.text}</Markdown>
        </div>
      ) : (
        message.streaming && !working && <TypingDots />
      )}
      {message.stopped && (
        <p className="text-[13px] text-muted">Stopped. The full reply will appear here once it’s ready.</p>
      )}

      {message.error && onRetry && (
        <button onClick={onRetry} className="btn-quiet">
          <RotateCcw size={16} aria-hidden /> Try again
        </button>
      )}
    </div>
  );
});
