// Small in-process TTL cache for slow upstream reads (Garmin, mostly).
//  - concurrent misses share one in-flight load instead of each hitting Garmin
//  - invalidate() drops an entry AND detaches any in-flight load for it, so a
//    read that started before a write can't repopulate the cache with old data
//
// Lives on globalThis because Next bundles instrumentation, pages and route
// handlers separately; a plain module variable isn't guaranteed to be shared.

type Entry = { at: number; hasData: boolean; data?: unknown; inflight?: Promise<unknown> };

const g = globalThis as typeof globalThis & { __serverCache?: Map<string, Entry> };
const store = (g.__serverCache ??= new Map());

const MAX_ENTRIES = 200;

type Options<T> = {
  ttlMs: number;
  /** Skip the cached value (but still share a load that is already running). */
  refresh?: boolean;
  /** Return false for results not worth keeping (e.g. every metric came back empty). */
  shouldCache?: (data: T) => boolean;
};

export async function cached<T>(key: string, load: () => Promise<T>, opts: Options<T>): Promise<T> {
  const hit = store.get(key);
  if (hit?.inflight) return hit.inflight as Promise<T>;
  if (hit?.hasData && !opts.refresh && Date.now() - hit.at < opts.ttlMs) return hit.data as T;

  const entry: Entry = hit ?? { at: 0, hasData: false };
  const run = (async () => {
    try {
      const data = await load();
      if (!opts.shouldCache || opts.shouldCache(data)) {
        entry.data = data;
        entry.hasData = true;
        entry.at = Date.now();
      }
      return data;
    } finally {
      entry.inflight = undefined;
      if (!entry.hasData && store.get(key) === entry) store.delete(key);
    }
  })();
  entry.inflight = run;

  store.delete(key); // re-insert so Map order tracks recency for eviction
  store.set(key, entry);
  if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value!);
  return run;
}

/** Drop every entry whose key starts with `prefix`. */
export function invalidate(prefix: string): void {
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}
