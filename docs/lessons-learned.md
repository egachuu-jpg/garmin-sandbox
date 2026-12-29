# Lessons Learned

Non-obvious gotchas and decisions that shouldn't be re-litigated. One line each,
grouped by domain, deduped. No obvious advice — only hard-won constraints and real
decisions. Seeded from the Key Constraints already documented in CLAUDE.md.

## Anthropic / Agent Loop
- Model ID lives only in `lib/agent.ts` — never hardcode it elsewhere so a model retirement is a one-line change.
- Prompt caching (system prompt + tool list + last message block marked `cache_control: ephemeral`) is load-bearing: if `cache_read` stays 0 across loop rounds, caching is broken and the ~60-tool schema will hit ITPM rate limits every turn.
- The chat API deliberately does NOT abort the turn on client disconnect — per-round persistence + client polling depend on the turn finishing server-side.
- `raw_content` has two formats: older messages store `ContentBlock[]` (assistant only), newer store `MessageParam[]` (assistant + tool_result pairs). `buildAnthropicMessages()` handles both.

- To tell "the server never got my message" from "it's still working" after a dropped connection, the client picks the message id and looks for it in the saved transcript; comparing text or counting rows breaks on retries.

## MCP
- The Garmin MCP connection is a process-level singleton evicted on transport close, so a crashed subprocess reconnects on the next call instead of poisoning every request.
- To expose a new tool to the coach, add its base name (no prefix) to the `COACH_TOOLS` allowlist — the dashboard/workouts/gear routes bypass this filter by calling `executeTool()` with hardcoded names.
- The MCP reports failures as a plain *string* result (`"Error retrieving workout: …"`, `"No workout found with ID …"`) instead of throwing — routes must treat "parsed result isn't an object" as an error, not as empty data.
- `get_scheduled_workouts` returns three different ids: `workout_id` (library workout), `workout_uuid` (Garmin Coach / training-plan workout), and `scheduled_workout_id` (calendar entry — the one `unschedule_workout` wants). `get_workout_by_id` accepts the first two.
- Garmin stores pace targets as **speed in m/s** (`target_value_low`/`high`); converting to min/mi flips the range, so the faster speed is the *lower* pace bound.

- Anything that caches Garmin reads must be invalidated by the coach's write tools (`invalidate('workouts')` in `lib/mcp-client.ts`), or the Training tab shows yesterday's calendar right after the coach changes it.

## Railway / Deploy
- `curl_cffi` needs `libstdc++.so.6` on `LD_LIBRARY_PATH` at runtime — `start.sh` resolves and exports it; without it the Python MCP subprocess crashes silently and all Garmin tools fail.
- Garmin OAuth tokens cache to a Railway volume (`GARMINTOKENS=/root/.garmin-mcp`); without the mount, tokens are lost on every redeploy and the first request needs an interactive MFA flow.

## Next.js
- `pg` and `@modelcontextprotocol/sdk` must stay server-side — `next.config.ts` marks them `serverExternalPackages` to keep Next from bundling them into the client.

- `instrumentation.ts` is compiled for the edge runtime too: Node-only imports must sit *inside* `if (process.env.NEXT_RUNTIME === 'nodejs')`; an early `return` isn't stripped and breaks the build.
- `loading.tsx` made pages slower, not faster: React keeps a Suspense fallback up for at least 300 ms, so a page that takes 100 ms took 400. Measure before adding one back.
- A `pg` Pool without an `error` listener crashes the whole server when an idle connection drops (e.g. a database restart).

## Map
- MapLibre refuses a `fitBounds` whose padding exceeds the canvas ("cannot fit within canvas") — clamp it to the visible area above the bottom sheet.
- Don't use `position: sticky` inside the sheet over the map: it becomes its own compositor layer and Chromium blanked a same-height strip of the canvas. Use the sheet's `footer` slot.

## PWA / Service Worker
- Playwright's `setOffline` does not apply to fetches made inside a service worker — kill the server to test offline behavior, with `kill -9`: a graceful stop keeps answering on the open connection.
- Never intercept non-GET or `text/event-stream` (the chat SSE turn), never cache redirects (login), and route offline navigation of uncached pages to `/` (Next hydrates against the address bar).
