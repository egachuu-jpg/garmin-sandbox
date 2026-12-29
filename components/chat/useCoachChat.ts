'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentEvent } from '@/lib/agent';
import type { MessageRow, ToolCall } from '@/lib/messages';
import { fetchJson } from '@/lib/use-cached-json';

export type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  toolCalls: ToolCall[];
  streaming?: boolean;
  /** Failed turn: render the retry affordance. */
  error?: boolean;
  /** Stopped here; the finished reply replaces this when it's ready. */
  stopped?: boolean;
};

const PENDING_ID = '__pending_reply__';
const FAILED_TEXT = 'The coach hit a problem finishing this reply.';
const UNSENT_TEXT = 'That didn’t send. Check your connection.';

// Tokens arrive far faster than anyone reads. Painting them in small batches
// keeps markdown parsing off the critical path while scrolling.
const FLUSH_MS = 50;

const POLL_MS = 2000;
// Give up when the saved turn stops changing for this long. Turns are persisted
// after every model round and tool batch, so a live one keeps moving.
const STALLED_MS = 120_000;
// No assistant row at all: the turn died before its first model call.
const NEVER_STARTED_MS = 45_000;
// The server answers, but doesn't have the question: the request never got there.
const NOT_RECEIVED_MS = 6_000;
// A turn still marked incomplete after this long was cut off by a restart.
const ABANDONED_MS = 15 * 60_000;

const fromRow = (r: MessageRow): Message => ({
  id: r.id,
  role: r.role,
  text: r.text,
  createdAt: r.created_at,
  toolCalls: r.tool_calls ?? [],
  streaming: !r.completed,
});

const pendingReply = (): Message => ({
  id: PENDING_ID,
  role: 'assistant',
  text: '',
  createdAt: new Date().toISOString(),
  toolCalls: [],
  streaming: true,
});

/** The server is (or was) still working on the last message in the transcript. */
const isUnfinished = (rows: MessageRow[]): boolean => {
  const last = rows[rows.length - 1];
  return !!last && (last.role === 'user' || !last.completed);
};

/** Rows → UI messages, with a placeholder bubble while the reply has no row yet. */
const toTranscript = (rows: MessageRow[]): Message[] => {
  const messages = rows.map(fromRow);
  if (rows[rows.length - 1]?.role === 'user') messages.push(pendingReply());
  return messages;
};

const failLast = (messages: Message[], reason = FAILED_TEXT): Message[] =>
  messages.map((m, i) =>
    i === messages.length - 1 && m.role === 'assistant'
      ? { ...m, text: m.text || reason, streaming: false, stopped: false, error: true }
      : m
  );

/**
 * One conversation's transcript and turn lifecycle.
 *
 * The server finishes every turn and saves it round by round whether or not
 * anyone is listening. So whenever the live stream isn't available — Stop, a
 * dropped connection, the app backgrounded, coming back mid-turn — this falls
 * back to polling the saved transcript until the turn is complete.
 */
export function useCoachChat(conversationId: string, initialRows: MessageRow[]) {
  const [messages, setMessages] = useState<Message[]>(() => toTranscript(initialRows));
  const [busy, setBusy] = useState(() => isUnfinished(initialRows));
  const abortRef = useRef<AbortController | null>(null);
  const stopPollingRef = useRef<(() => void) | null>(null);
  // After Stop: leave the composer free and the partial reply still, and swap
  // the finished reply in once the server is done with it.
  const quietRef = useRef(false);

  /** `questionId`: the message just sent, if it isn't certain the server got it. */
  const startPolling = useCallback((questionId?: string) => {
    stopPollingRef.current?.();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let lastSeen = '';
    let lastChange = Date.now();

    const finish = () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      stopPollingRef.current = null;
    };

    const giveUp = (reason: string) => {
      finish();
      setMessages(prev => failLast(prev, reason));
      setBusy(false);
    };

    const poll = async () => {
      clearTimeout(timer);
      let hasReplyRow = false;
      let missing = false;
      try {
        const { data: rows } = await fetchJson<MessageRow[]>(`/api/messages/${conversationId}`);
        if (stopped) return;
        // Until the question shows up there, the saved transcript is older than
        // what's on screen and must not replace it.
        missing = !!questionId && !rows.some(r => r.id === questionId);
        if (rows.length > 0 && !missing) {
          const last = rows[rows.length - 1];
          hasReplyRow = last.role === 'assistant';
          const seen = `${rows.length}:${last.id}:${last.text.length}:${last.tool_calls?.length ?? 0}:${last.completed}`;
          if (seen !== lastSeen) {
            lastSeen = seen;
            lastChange = Date.now();
            if (!quietRef.current || !isUnfinished(rows)) setMessages(toTranscript(rows));
          }
          if (!isUnfinished(rows)) {
            finish();
            setBusy(false);
            return;
          }
        }
      } catch {
        // Transient network error: the timeouts below still bound it.
        if (stopped) return;
      }
      const quietFor = Date.now() - lastChange;
      if (missing && quietFor > NOT_RECEIVED_MS) return giveUp(UNSENT_TEXT);
      if (quietFor > (hasReplyRow ? STALLED_MS : NEVER_STARTED_MS)) {
        return giveUp(lastSeen ? FAILED_TEXT : UNSENT_TEXT);
      }
      timer = setTimeout(poll, POLL_MS);
    };

    // Phones freeze timers in the background; catch up right away on return.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      lastChange = Date.now();
      void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    stopPollingRef.current = finish;
    void poll();
  }, [conversationId]);

  // Opened mid-turn: pick the reply up from the database, or call it if the
  // turn is far too old to still be running.
  useEffect(() => {
    if (isUnfinished(initialRows)) {
      const last = initialRows[initialRows.length - 1];
      if (Date.now() - new Date(last.created_at).getTime() > ABANDONED_MS) {
        setMessages(prev => failLast(prev));
        setBusy(false);
      } else {
        startPolling();
      }
    }
    return () => stopPollingRef.current?.();
    // initialRows is only meaningful at mount; the page remounts per conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startPolling]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      stopPollingRef.current?.();
      quietRef.current = false;

      const questionId = crypto.randomUUID();
      const replyId = crypto.randomUUID();
      const now = new Date().toISOString();
      setMessages(prev => [
        ...prev.filter(m => m.id !== PENDING_ID),
        { id: questionId, role: 'user', text, createdAt: now, toolCalls: [] },
        { ...pendingReply(), id: replyId },
      ]);
      setBusy(true);

      const patch = (fn: (m: Message) => Message) =>
        setMessages(prev => prev.map(m => (m.id === replyId ? fn(m) : m)));

      let buffered = '';
      let flushTimer: ReturnType<typeof setTimeout> | undefined;
      const flush = () => {
        clearTimeout(flushTimer);
        flushTimer = undefined;
        if (!buffered) return;
        const chunk = buffered;
        buffered = '';
        patch(m => ({ ...m, text: m.text + chunk }));
      };

      const setTool = (id: string, status: ToolCall['status']) =>
        patch(m => ({ ...m, toolCalls: m.toolCalls.map(t => (t.id === id ? { ...t, status } : t)) }));

      let settled = false; // saw the server's own done/error event
      const handle = (event: AgentEvent) => {
        if (event.type === 'text') {
          buffered += event.content;
          flushTimer ??= setTimeout(flush, FLUSH_MS);
          return;
        }
        flush();
        switch (event.type) {
          case 'tool_start':
            patch(m => ({ ...m, toolCalls: [...m.toolCalls, { id: event.id, name: event.name, status: 'pending' }] }));
            break;
          case 'tool_done':
            setTool(event.id, 'done');
            break;
          case 'tool_error':
            setTool(event.id, 'error');
            break;
          case 'done':
            settled = true;
            patch(m => ({ ...m, streaming: false }));
            break;
          case 'error':
            settled = true;
            patch(m => ({ ...m, text: m.text || FAILED_TEXT, streaming: false, error: true }));
            break;
        }
      };

      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, conversationId, messageId: questionId }),
          signal: controller.signal,
        });
        if (res.status === 401) {
          window.location.href = '/login';
          return;
        }
        if (!res.ok || !res.body) throw new Error(`Chat request failed (${res.status})`);

        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let pending = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const lines = (pending + value).split('\n');
          pending = lines.pop() ?? '';
          for (const line of lines) {
            if (line.startsWith('data: ')) handle(JSON.parse(line.slice(6)) as AgentEvent);
          }
        }
      } catch {
        // Stop, or the connection dropped. Reconciled below either way.
      }
      flush();
      abortRef.current = null;
      if (settled) {
        setBusy(false);
      } else {
        // The turn is still running on the server; follow it there.
        startPolling(questionId);
      }
    },
    [busy, conversationId, startPolling]
  );

  const stop = useCallback(() => {
    quietRef.current = true;
    abortRef.current?.abort();
    setMessages(prev => prev.map(m => (m.streaming ? { ...m, streaming: false, stopped: true } : m)));
    setBusy(false);
  }, []);

  // Resend the question the failed reply was answering. Dropping both bubbles
  // first shows the exchange once; the database keeps the failed attempt.
  const retry = useCallback(() => {
    const failed = messages[messages.length - 1];
    const question = messages[messages.length - 2];
    if (!failed?.error || question?.role !== 'user') return;
    setMessages(prev => prev.slice(0, -2));
    void send(question.text);
  }, [messages, send]);

  return { messages, busy, send, stop, retry };
}
