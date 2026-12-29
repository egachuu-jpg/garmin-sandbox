# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**garmin-coach** is a mobile-first AI fitness coaching PWA built with Next.js 15 / React 19 / TypeScript. It connects Claude (model ID configured in `lib/agent.ts` — never hardcode it elsewhere; a model retirement should be a one-line change) to Garmin Connect data via a Python MCP server and persists conversations + coach memory in PostgreSQL. The app is deployed on Railway. There is one user (the athlete) and login is a simple shared passphrase cookie (`APP_PASSPHRASE`).

## Commands

```bash
# Install dependencies
npm install

# Local development (http://localhost:3000)
npm run dev

# Type-check only (no separate lint/test tooling exists)
npx tsc --noEmit

# Apply DB schema (idempotent — safe to re-run)
npm run db:migrate

# Production build
npm run build
npm start
```

**No test suite or ESLint config exists.** TypeScript strict mode (`tsconfig.json`) is the primary correctness check.

## Environment Variables

Copy `.env.example` to `.env` for local development:

| Variable | Purpose |
|---|---|
| `APP_PASSPHRASE` | Login password (session cookie value) |
| `DATABASE_URL` | PostgreSQL connection string |
| `GARMIN_EMAIL` / `GARMIN_PASSWORD` | Garmin Connect credentials |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `PYTHON_BIN` | Path to Python with `garmin_mcp` installed (defaults to `python`; Railway uses `/opt/venv/bin/python`) |
| `ORS_API_KEY` | OpenRouteService key for the route builder (free at openrouteservice.org) |
| `GARMINTOKENS` | Volume path for Garmin OAuth token cache (Railway only: `/root/.garmin-mcp`) |

## Architecture

### Request Flow

```
Browser → middleware.ts (session auth)
       → Next.js App Router pages (app/)
       → API routes (app/api/)
         ├── /api/chat      → Anthropic agentic loop (SSE stream)
         ├── /api/dashboard → Garmin readiness snapshot
         ├── /api/workouts  → Garmin scheduled workouts
         ├── /api/gear      → Shoe mileage tracking (DB + Garmin)
         ├── /api/routes    → Route builder: CRUD + /suggest + /directions (OpenRouteService)
         ├── /api/places    → Saved start points for route suggestions
         └── /api/insight   → One-paragraph explanation of a readiness metric
       → lib/mcp-client.ts (singleton MCP client → Python garmin_mcp subprocess)
       → lib/db.ts          (PostgreSQL pool)
```

### Agentic Loop (`lib/agent.ts`, SSE wrapper in `app/api/chat/route.ts`)

This is the core of the app. `runCoachTurn()` in `lib/agent.ts` runs a loop (capped at 25 rounds) that:
1. Calls `anthropic.messages.stream(...)` with the full history + tools
2. Streams text chunks and tool events via a `send` callback; the API route forwards them to the client as SSE (`data: <json>\n\n`)
3. If `stop_reason === 'tool_use'`, executes all tool calls in parallel (synthetic tools from `lib/coach-tools.ts` first, else `executeTool()`), appends `tool_result` messages, and loops again
4. Exits when Claude returns without tool calls

**Per-round persistence**: a placeholder assistant row (`completed = FALSE`) is inserted before the first model call and UPDATEd after every stream round and tool batch, then flipped to `completed = TRUE` at the end. A crash mid-turn leaves a visible partial turn rather than hiding committed side effects; `repairToolPairing()` patches placeholder tool_results for any dangling tool_use on replay. The client polls `/api/messages/[id]` until the last assistant row is `completed` (used after Stop and after navigating away mid-turn) — **the API route deliberately does NOT abort the turn on client disconnect** for this reason.

**Synthetic tools** (`lib/coach-tools.ts`): app-implemented tools (`remember`, `suggest_route`) registered in `SYNTHETIC_TOOLS`; add an entry there to give the coach a new non-MCP tool.

**Prompt caching**: the system prompt, the tool list, and the last message block are all marked `cache_control: { type: 'ephemeral' }`, so loop rounds re-read the schemas *and* conversation history from cache. This is critical — the ~60-tool schema list is large enough to hit Anthropic ITPM rate limits on every turn if uncached. The per-round usage log prints `cache_read`/`cache_write`; if `cache_read` stays 0 across rounds, caching is broken.

**Tool-result elision**: on replay, tool_result *content* older than the 3 most recent assistant turns is replaced with a placeholder (blocks are kept so pairing stays valid) — old raw Garmin payloads dominate token volume but carry no durable value (that's what coach memory is for).

**Message ids come from the client**: the question's row uses the id the browser sent, so after a dropped connection `useCoachChat` can tell "the server never got it" (offer a retry) from "it's still working" (poll). Don't let a poll result that lacks that id replace the on-screen transcript.

### Caching & Speed

- `lib/server-cache.ts` — in-process TTL cache with in-flight dedupe for Garmin reads. `?refresh=1` on `/api/dashboard` and `/api/workouts` bypasses it; `/api/gear/garmin` always does. Calendar-writing tools in `lib/mcp-client.ts` call `invalidate('workouts')`; a new tool that writes to Garmin must invalidate what it changes.
- `instrumentation.ts` — spawns the MCP at boot so the first screen after a deploy doesn't wait for it.
- `lib/use-cached-json.ts` — client hook for all GETs: paints the last answer (memory, then localStorage) while a fresh one loads. Bump its `PREFIX` when a cached response shape changes; pass `accept` when an old copy would mislead (readiness is only valid for today).
- `lib/messages.ts` / `/api/routes` GET deliberately strip heavy columns (tool payloads, full geometry). List endpoints send summaries; `/api/routes/[id]` has the full line.
- `BottomNav` fully prefetches every tab except Coach, whose transcript would go stale. There are no `loading.tsx` files on purpose: React holds a fallback for at least 300 ms, longer than the pages take.

### MCP Client (`lib/mcp-client.ts`)

The Garmin MCP is a Python subprocess (`python -m garmin_mcp`) launched via `StdioClientTransport`. The connection promise is a **process-level singleton** (stored in a `Map`) — concurrent cold-start requests share one spawn, and the entry is **evicted on transport close** so a crashed subprocess reconnects on the next call instead of poisoning every request until restart.

Tool names follow the pattern `{serverId}__{toolName}` (e.g. `taxuspt__get_activities`). `executeTool()` splits on `__` to route to the right server.

**`COACH_TOOLS` allowlist**: The MCP exposes ~110 tools but the coach only receives ~60. This keeps the token count manageable. The dashboard/workouts/gear API routes call `executeTool()` directly with hardcoded tool names and bypass this filter. To expose a new tool to the coach, add its base name (no prefix) to the `COACH_TOOLS` set.

### Database Schema (`db/schema.sql`)

Tables (see `db/schema.sql` for the authoritative list):
- **conversations** — chat sessions (UUID, title, timestamps)
- **messages** — individual turns; `raw_content` (JSONB) holds the full `MessageParam[]` array including interleaved `tool_result` messages so the conversation can be replayed to Anthropic without breaking tool-use pairing. `tool_calls` (JSONB) is a UI-facing summary only. `completed` is FALSE while an assistant turn is still being persisted round by round (clients poll on it).
- **gear** — running shoes with `mileage_offset` and `alert_threshold_miles` (default 400)
- **activity_gear** — links Garmin activity IDs to gear rows
- **coach_memory** — durable subjective notes (injuries, preferences, decisions) the coach saves via the synthetic `remember` tool
- **saved_places** — named start points for the route builder (one `is_default` home base)
- **routes** — saved routes: GeoJSON LineString + editable waypoints, stats, prefs, and a wind-forecast snapshot; `source` is `suggested` or `manual`

### Offline Shell (`public/sw.js`)

A hand-rolled service worker (registered by `components/pwa/RegisterSW.tsx`, production only) caches the app shell for offline launches: pages are network-first (deploys always win), `/_next/static` is cache-first (content-hashed), and `/api/dashboard` responses are snapshotted with an `x-sw-fetched-at` header that `ReadinessPanel` renders as an offline banner. Invariants documented in the file: never intercept non-GET or `text/event-stream` (the chat SSE turn), never cache redirects (login), and offline navigation to an uncached page redirects to `/` rather than serving home HTML under a foreign URL (Next hydrates against the address bar). `/sw.js` is excluded from the auth middleware so the browser's SW update checks survive cookie expiry. Note when testing: Playwright's `setOffline` does not apply to fetches made *inside* a service worker — kill the server to test offline behavior.

### Pages & Navigation

Design tokens (colors, type, workout-kind hues) are in `tailwind.config.ts`; shared classes (`card`, `field`, `btn-*`, `skeleton`, `dialog.sheet`) are in `app/globals.css`; shared controls are in `components/ui/`. Use those rather than raw Tailwind grays. The four `kind` hues were picked to stay distinguishable for color-blind readers *with* an icon or label beside them, so never use them alone.

Signed-in pages live in the `app/(app)/` route group, whose layout renders the shared `BottomNav` (four tabs: Home `/`, Coach `/chat`, Training `/training`, Routes `/routes`). `/training` merges the old Workouts and Plan tabs (Schedule / Plan / Gear segments); the old Reports tab became one-tap report prompts in the chat empty state. `/plan`, `/workouts`, and `/reports` remain as redirect stubs. UX/architecture backlog lives in `TODO.md`.

### Route Builder (`app/(app)/routes`, `lib/route-suggest.ts`)

The Routes tab suggests wind-aware run/ride routes and lets the athlete draw them by hand. Server pieces: `lib/ors.ts` (OpenRouteService client — profiles, round-trip loops, green/quiet weightings), `lib/wind.ts` (Open-Meteo daily forecast, keyless), `lib/geo.ts` (bearing/headwind-exposure math), `lib/route-suggest.ts` (candidate generation + scoring + explanations). Wind only reshapes routes when sustained wind ≥ 12 mph (`WINDY_THRESHOLD_MPH`): out-and-backs point into the wind, foot profiles get ORS `green` weighting as a tree-shelter proxy, and loops are ranked by late-route headwind exposure. The map is MapLibre GL over free OSM raster tiles (`components/routes/RouteMap.tsx`), client-only (`ssr: false`), darkened with raster paint properties and switchable to light. `RouteBuilder.tsx` holds the state; the Suggest / Draw / Saved panels are separate components. The chat coach has a synthetic `suggest_route` tool that runs the same engine from the default saved place and saves the best candidate.

### Coach System Prompt (`lib/coach-prompt.ts`)

The system prompt is assembled fresh on every request from three parts:
1. **Static athlete profile** — goal, zones, SI joint protocol, schedule
2. **Live training context** — today's date in `America/Chicago` + current week/day within the 17-week plan (Week 1 Day 1 = Monday, February 22, 2027; race = Grandma's Marathon, Saturday, June 19, 2027)
3. **Coach memory** — all rows from `coach_memory`, prepended as known history

The race (`RACE`), plan start and date math live in `lib/training.ts` and always use Chicago timezone. For a new race, change them there, then the course/season notes in `lib/coach-prompt.ts` and race week in `lib/plan-schedule.ts`.

### SSE Event Types

The chat API streams newline-delimited `data:` events. The client in `components/chat/ChatInterface.tsx` handles:
- `{ type: 'text', content }` — append to current assistant bubble
- `{ type: 'tool_start', name, id }` — show tool spinner
- `{ type: 'tool_done', name, id }` — mark tool complete
- `{ type: 'tool_error', name, id }` — mark tool failed
- `{ type: 'done' }` — finalize the turn
- `{ type: 'error', message }` — surface error in UI

### Auth

`middleware.ts` checks that the `session` cookie equals `APP_PASSPHRASE` for every route except `/login` and `/api/auth`. There is no user table or token expiry.

## Key Constraints

- **`pg` and `@modelcontextprotocol/sdk` must remain server-side only.** `next.config.ts` marks them as `serverExternalPackages` to prevent Next.js from bundling them into the client.
- **`curl_cffi` requires `libstdc++.so.6` on `LD_LIBRARY_PATH` at runtime.** `start.sh` resolves this path via `find` and exports it before starting Next. Without it, the Python MCP subprocess crashes silently and all Garmin tools fail.
- **Garmin OAuth tokens are cached to a Railway volume** (`GARMINTOKENS=/root/.garmin-mcp`). After a fresh deploy, the first request triggers an interactive MFA flow in the Railway shell (`railway run python -m garmin_mcp`). Without the volume mount, tokens are lost on each redeploy.
- **`raw_content` format changed**: older messages stored `ContentBlock[]` (assistant only); newer messages store `MessageParam[]` (assistant + tool_result pairs). `buildAnthropicMessages()` in `lib/agent.ts` handles both formats.

## Deployment (Railway)

Railway builds with Nixpacks (`nixpacks.toml`): installs Python 3.11 venv with `garmin_mcp` and `curl_cffi`, then runs the Node build. The start command is `start.sh` (not `npm start` directly) to set `LD_LIBRARY_PATH`. See `DEPLOY.md` for the full Railway setup walkthrough including the MFA token-capture step.

## Pointers

- **Lessons learned:** `docs/lessons-learned.md` — non-obvious gotchas and decisions that shouldn't be re-litigated. Add a one-line entry (deduped, under a domain heading) whenever something goes wrong, needs a workaround, or reveals a hidden constraint.
- **Session history:** `SESSION_LOG.md`
- **Backlog:** `TODO.md`

## Session Wrap-Up

When the user says **"donezo"** or **"wrap up"**, run the `/session-end` command: append a dated, factual bullet entry to `SESSION_LOG.md`, extract any new non-obvious lessons to `docs/lessons-learned.md`, then commit both with `docs: session wrap-up YYYY-MM-DD`.
