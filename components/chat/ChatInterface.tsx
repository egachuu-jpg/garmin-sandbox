'use client';

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BarChart3, Flag, Footprints, HeartPulse, Square } from 'lucide-react';
import type { MessageRow } from '@/lib/messages';
import type { PlanContext } from '@/lib/training';
import { chicagoToday, RACE } from '@/lib/training';
import { fmtDay } from '@/lib/format';
import { MessageBubble } from './MessageBubble';
import { useCoachChat } from './useCoachChat';

type PlanStatus = PlanContext['status'];

const PROMPTS: Record<PlanStatus, string[]> = {
  before: [
    'How was my sleep and HRV this week?',
    `What should I do before the ${RACE.shortName} plan starts?`,
    'How did my last run go?',
  ],
  active: ['How was my sleep and HRV this week?', `Am I on track for ${RACE.aGoal} at ${RACE.shortName}?`, "Build tomorrow's workout"],
  after: ['How was my sleep and HRV this week?', 'Plan an easy base week for me', 'What race should I build toward next?'],
};

// The old Reports tab as one-tap prompts.
const REPORTS = [
  {
    icon: BarChart3,
    title: 'Weekly summary',
    prompt:
      'Generate a weekly training summary. Include total mileage, average pace, training load, sleep quality, and HRV trends for this week.',
  },
  {
    icon: HeartPulse,
    title: 'Recovery patterns',
    prompt:
      'Analyze my recovery patterns over the past 30 days. Look at body battery trends, stress levels, HRV, and sleep quality. Identify any concerning patterns.',
  },
  {
    icon: Footprints,
    title: 'Gear mileage',
    prompt:
      'Review my gear mileage. Check all tracked shoes and equipment, flag anything approaching replacement thresholds, and advise on rotation strategy given my SI joint condition.',
  },
];

const RACE_REPORT = {
  icon: Flag,
  title: 'Race readiness',
  prompt:
    `Assess my current race readiness for ${RACE.name} (${RACE.aGoal} A-goal, sub-${RACE.bGoal} B-goal). Check VO2max, recent long runs, training load, and project my likely finish time.`,
};

const FITNESS_REPORT = {
  icon: Flag,
  title: 'Fitness check',
  prompt:
    `Assess my current fitness. Check VO2max, recent training load and long runs, and compare my race predictions with where I was at ${RACE.name}.`,
};

type Props = {
  conversationId: string;
  initialMessages: MessageRow[];
  planStatus: PlanStatus;
  /** Sent automatically on arrival (links from Home and Training). */
  seedPrompt?: string;
};

export function ChatInterface({ conversationId, initialMessages, planStatus, seedPrompt }: Props) {
  const { messages, busy, send, stop, retry } = useCoachChat(conversationId, initialMessages);
  const [input, setInput] = useState('');
  const [away, setAway] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Only follow new text while the reader is at the bottom: scrolling up to
  // reread mid-stream must not get yanked back down.
  const pinnedRef = useRef(initialMessages.length > 0);

  const toBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // Covers new text, late layout, and the keyboard resizing the view.
  useLayoutEffect(() => {
    if (pinnedRef.current) toBottom();
    const ro = new ResizeObserver(() => {
      if (pinnedRef.current) toBottom();
    });
    ro.observe(scrollRef.current!);
    ro.observe(contentRef.current!);
    return () => ro.disconnect();
  }, [toBottom]);

  const onScroll = () => {
    const el = scrollRef.current!;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAway(!pinnedRef.current);
  };

  const submit = useCallback(
    (text: string) => {
      if (!text.trim() || busy) return;
      pinnedRef.current = true;
      setInput('');
      // Point the URL at this conversation: a reload then returns here instead
      // of opening an empty chat, or sending the seeded prompt a second time.
      window.history.replaceState(null, '', `/chat?id=${conversationId}`);
      void send(text);
    },
    [busy, conversationId, send]
  );

  const seededRef = useRef(false);
  useEffect(() => {
    if (!seedPrompt || seededRef.current) return;
    seededRef.current = true;
    submit(seedPrompt);
  }, [seedPrompt, submit]);

  // Grow with the text, up to about five lines.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [input]);

  const reports = [...REPORTS, planStatus === 'after' ? FITNESS_REPORT : RACE_REPORT];
  const today = chicagoToday();
  let previousDay = '';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain">
          <div ref={contentRef} className="mx-auto max-w-2xl px-4 py-5">
            {messages.length === 0 && !seedPrompt ? (
              <div className="pt-4">
                <h2 className="font-display text-[28px] leading-tight">What do you want to work on?</h2>
                <ul className="mt-4 divide-y divide-surface-border border-y border-surface-border">
                  {PROMPTS[planStatus].map(prompt => (
                    <li key={prompt}>
                      <button
                        onClick={() => submit(prompt)}
                        className="min-h-[52px] w-full py-3 text-left text-[15px] text-body active:text-primary"
                      >
                        {prompt}
                      </button>
                    </li>
                  ))}
                </ul>

                <h3 className="mb-3 mt-8 text-sm font-medium text-muted">Reports</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {reports.map(({ icon: Icon, title, prompt }) => (
                    <button
                      key={title}
                      onClick={() => submit(prompt)}
                      className="card flex min-h-[84px] flex-col items-start justify-between p-3.5 text-left text-sm font-medium transition-colors active:bg-surface-raised"
                    >
                      <Icon size={20} className="text-primary" aria-hidden />
                      {title}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {messages.map((m, i) => {
                  const day = chicagoToday(new Date(m.createdAt));
                  const newDay = day !== previousDay;
                  previousDay = day;
                  return (
                    <Fragment key={m.id}>
                      {newDay && (
                        <p className="pt-1 text-center text-xs text-muted" suppressHydrationWarning>
                          {fmtDay(day, today)}
                        </p>
                      )}
                      <MessageBubble message={m} onRetry={m.error && i === messages.length - 1 ? retry : undefined} />
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {away && (
          <button
            onClick={() => {
              pinnedRef.current = true;
              scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
            }}
            aria-label="Jump to latest"
            className="absolute bottom-3 left-1/2 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full border border-surface-border bg-surface-raised text-fg shadow-lg shadow-black/40"
          >
            <ArrowDown size={18} />
          </button>
        )}
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          submit(input);
        }}
        className="mx-auto w-full max-w-2xl px-3 pb-3 pt-1"
      >
        <div className="flex items-end gap-1 rounded-3xl border border-surface-border bg-surface-card p-1 pl-4 transition-colors focus-within:border-primary">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              // isComposing: Enter that accepts an IME suggestion isn't a send.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit(input);
              }
            }}
            placeholder="Ask your coach…"
            aria-label="Message"
            enterKeyHint="send"
            rows={1}
            className="flex-1 resize-none bg-transparent py-2.5 text-base leading-6 placeholder:text-muted"
          />
          {busy ? (
            <button
              type="button"
              onClick={stop}
              aria-label="Stop"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-surface-raised active:opacity-80"
            >
              <Square size={14} className="fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send"
              className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-primary text-primary-ink transition-opacity active:opacity-80 disabled:bg-surface-raised disabled:text-faint"
            >
              <ArrowUp size={20} strokeWidth={2.5} />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
