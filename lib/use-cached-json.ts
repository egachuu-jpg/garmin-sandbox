'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

// GET JSON with the last good answer painted immediately while a fresh copy
// loads. Garmin-backed reads take seconds; what they return is usually the same
// as an hour ago. Memory covers tab switches, localStorage covers app launches.

const PREFIX = 'gc1:'; // bump when a cached response shape changes
const memory = new Map<string, unknown>();

function readStored<T>(url: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + url);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function store(url: string, data: unknown, persist: boolean) {
  memory.set(url, data);
  if (!persist) return;
  try {
    localStorage.setItem(PREFIX + url, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the in-memory copy still works.
  }
}

/** fetch + JSON that throws on failure and sends a signed-out user to login. */
export async function fetchJson<T>(url: string, init?: RequestInit): Promise<{ data: T; headers: Headers }> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    window.location.href = '/login';
    throw new Error('Signed out');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data as { error?: string } | null)?.error ?? `Request failed (${res.status})`);
  return { data: data as T, headers: res.headers };
}

export const sendJson = <T>(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown) =>
  fetchJson<T>(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).then(r => r.data);

type Options<T> = {
  /** Reject a cached copy that would mislead, e.g. yesterday's readiness. */
  accept?: (cached: T) => boolean;
  /** False keeps it out of localStorage: for per-item URLs that would pile up. */
  persist?: boolean;
};

export function useCachedJson<T>(url: string, { accept, persist = true }: Options<T> = {}) {
  const acceptRef = useRef(accept);
  acceptRef.current = accept;
  const usable = (d: T | null | undefined): T | null => (d != null && (acceptRef.current?.(d) ?? true) ? d : null);

  const [data, setData] = useState<T | null>(() => usable(memory.get(url) as T | undefined));
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState(false);
  /** Set when the service worker answered from its offline snapshot. */
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const latest = useRef(0);

  // Before first paint, but after hydration so the markup matches the server's.
  useLayoutEffect(() => {
    if (persist && !memory.has(url)) {
      const stored = usable(readStored<T>(url));
      if (stored) setData(stored);
    }
  }, [url, persist]);

  const reload = useCallback(
    async (fresh = false) => {
      const ticket = ++latest.current;
      setRefreshing(true);
      setError(false);
      try {
        const { data: next, headers } = await fetchJson<T>(fresh ? `${url}?refresh=1` : url);
        if (ticket !== latest.current) return;
        store(url, next, persist);
        setData(next);
        setOfflineSince(headers.get('x-sw-fetched-at'));
      } catch {
        if (ticket === latest.current) setError(true);
      } finally {
        if (ticket === latest.current) setRefreshing(false);
      }
    },
    [url, persist]
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, refreshing, error, offlineSince, reload };
}
