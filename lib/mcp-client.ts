import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { toolResultText } from './mcp-result';
import { invalidate } from './server-cache';

// Singleton map — persists across requests within the same Node.js process.
// Caches the connection *promise* (not the client) so concurrent cold-start
// requests share one subprocess spawn instead of racing to create several.
// On globalThis so the boot-time warm-up (instrumentation.ts, bundled
// separately from the route handlers) and the routes share one subprocess.
const g = globalThis as typeof globalThis & { __mcpClients?: Map<string, Promise<Client | null>> };
const clients = (g.__mcpClients ??= new Map());

// The coach's tool list can't change while a subprocess is alive, so it is
// resolved once per connection instead of re-listed on every chat turn.
const toolLists = new WeakMap<Client, Promise<AnthropicTool[]>>();

const MCP_SERVERS = [
  {
    id: 'taxuspt',
    // Installed from git into a venv (see nixpacks.toml). PYTHON_BIN points at
    // that venv's interpreter in production; falls back to system python locally.
    // This is the only Garmin MCP: 110+ tools (health reads + workout writes).
    // The Node @nicolasvegam MCP was dropped — it uses garth OAuth1/OAuth2 tokens,
    // incompatible with this lib's DI-OAuth2 tokens, so it couldn't share auth.
    command: process.env.PYTHON_BIN || 'python',
    args: ['-m', 'garmin_mcp'],
  },
] as const;

async function connect(server: (typeof MCP_SERVERS)[number]): Promise<Client | null> {
  try {
    const env: Record<string, string> = {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([, v]) => v !== undefined) as [string, string][]
      ),
      GARMIN_EMAIL: process.env.GARMIN_EMAIL!,
      GARMIN_PASSWORD: process.env.GARMIN_PASSWORD!,
    };

    const transport = new StdioClientTransport({
      command: server.command,
      args: [...server.args],
      env,
    });

    const client = new Client(
      { name: `coach-${server.id}`, version: '1.0.0' },
      { capabilities: {} }
    );

    await client.connect(transport);

    // If the Python subprocess dies (crash, OOM, the curl_cffi/libstdc++
    // failure mode), evict the cached connection so the next call reconnects
    // instead of every Garmin tool failing until a full restart.
    client.onclose = () => {
      console.warn(`[MCP] Connection closed: ${server.id} — evicting; next call reconnects.`);
      clients.delete(server.id);
    };
    client.onerror = err => {
      console.error(`[MCP] Connection error on ${server.id}:`, err);
    };

    console.log(`[MCP] Connected: ${server.id}`);
    return client;
  } catch (err) {
    console.error(`[MCP] Failed to connect to ${server.id}:`, err);
    return null;
  }
}

async function getClient(server: (typeof MCP_SERVERS)[number]): Promise<Client | null> {
  const cached = clients.get(server.id);
  if (cached) return cached;

  const pending = connect(server);
  clients.set(server.id, pending);

  const client = await pending;
  // Don't cache a failed connect — let the next request retry.
  if (client === null && clients.get(server.id) === pending) {
    clients.delete(server.id);
  }
  return client;
}

/** Connect ahead of the first request and resolve the coach's tool list. */
export async function warmMcp(): Promise<void> {
  await getAllTools();
}

export type AnthropicTool = {
  name: string;
  description: string;
  input_schema: object;
};

// The Garmin MCP exposes ~110 tools. Sending all of them as tool schemas on
// every turn of the agentic loop is the main driver of input-token volume —
// enough that a single coaching turn can blow the Anthropic ITPM rate limit
// (429 rate_limit_error). This allowlist trims the coach to the subset that's
// actually useful for training analysis, workout creation, and logging how a
// session felt. Names are the MCP's base tool names (no `taxuspt__` prefix).
//
// Scope note: this filters ONLY the coach's tool list (getAllTools). The
// dashboard/gear/workouts routes call executeTool() directly with hardcoded
// names and are unaffected — they keep working even for tools omitted here.
// To give the coach a tool back, add its base name below.
const COACH_TOOLS = new Set<string>([
  // Activities — read + analysis
  'get_activities',
  'get_activities_by_date',
  'get_activity',
  'get_activity_splits',
  'get_activity_weather',
  'get_activity_hr_in_timezones',
  'get_activity_exercise_sets',
  'get_activity_gear',
  'get_activity_types',
  'get_training_effect',
  // Activity feedback — "how did it feel" logging
  'set_perceived_effort',
  'set_activity_feel',
  'set_activity_name',
  'set_activity_description',
  // Training metrics
  'get_training_readiness',
  'get_morning_training_readiness',
  'get_training_status',
  'get_hrv_data',
  'get_hrv_trend',
  'get_vo2max_trend',
  'get_training_load_trend',
  'get_endurance_score',
  'get_hill_score',
  'get_cycling_ftp',
  'get_lactate_threshold',
  'get_progress_summary_between_dates',
  'get_fitnessage_data',
  'get_race_predictions',
  'get_personal_record',
  // Recovery / wellness
  'get_sleep_data',
  'get_sleep_summary',
  'get_body_battery',
  'get_rhr_day',
  'get_heart_rates_summary',
  'get_stress_summary',
  'get_stats',
  'get_user_summary',
  'get_steps_data',
  'get_spo2_data',
  // Workouts — create / schedule / manage
  'get_workouts',
  'get_workout_by_id',
  'upload_workout',
  'delete_workout',
  'schedule_workout',
  'unschedule_workout',
  'get_scheduled_workouts',
  'get_training_plan_workouts',
  // Gear / profile / weight
  'get_gear',
  'get_user_profile',
  'get_unit_system',
  'get_daily_weigh_ins',
  'add_weigh_in',
]);

async function listCoachTools(serverId: string, client: Client): Promise<AnthropicTool[]> {
  const { tools: mcpTools } = await client.listTools();
  const all = mcpTools.map(tool => ({
    name: `${serverId}__${tool.name}`,
    description: tool.description ?? '',
    input_schema: tool.inputSchema as object,
  }));
  const filtered = all.filter((_, i) => COACH_TOOLS.has(mcpTools[i].name));

  // Typo guard: allowlist entries that don't match any live tool likely mean a
  // rename upstream or a typo here — surface them rather than silently dropping.
  const live = new Set(mcpTools.map(t => t.name));
  const unknown = [...COACH_TOOLS].filter(n => !live.has(n));
  if (unknown.length) {
    console.warn(`[MCP] COACH_TOOLS not found in live tool set (renamed/typo?): ${unknown.join(', ')}`);
  }

  // Safety net: if the allowlist matched nothing (e.g. a wholesale upstream
  // rename), fall back to the full set so the coach stays functional — bloated
  // beats toolless.
  if (filtered.length === 0) {
    console.warn('[MCP] Tool allowlist matched 0 tools; sending full set as fallback.');
    return all;
  }

  console.log(`[MCP] Coach tools: ${filtered.length}/${all.length} sent (trimmed ${all.length - filtered.length}).`);
  return filtered;
}

export async function getAllTools(): Promise<AnthropicTool[]> {
  const lists = await Promise.all(
    MCP_SERVERS.map(async server => {
      const client = await getClient(server);
      if (!client) return [];
      let list = toolLists.get(client);
      if (!list) {
        list = listCoachTools(server.id, client);
        toolLists.set(client, list);
      }
      try {
        return await list;
      } catch (err) {
        toolLists.delete(client); // retry on the next turn
        console.error(`[MCP] Failed to list tools for ${server.id}:`, err);
        return [];
      }
    })
  );
  return lists.flat();
}

// Calendar writes make the cached schedule stale, whoever makes them — without
// this, a workout the coach just scheduled is missing from the Training tab.
const SCHEDULE_WRITES = new Set(['upload_workout', 'delete_workout', 'schedule_workout', 'unschedule_workout']);

/** The tool ran and reported a failure — as opposed to the connection dying. */
class ToolError extends Error {}

// A dead subprocess surfaces as "Connection closed" (MCP -32000) on the next
// call. onclose eviction usually beats us to the map, but either way the right
// move is the same: reconnect once and retry.
function isConnectionClosed(err: unknown): boolean {
  if (err instanceof ToolError) return false;
  const s = String(err);
  return s.includes('Connection closed') || s.includes('Not connected');
}

export async function executeTool(
  fullName: string,
  input: Record<string, unknown>
): Promise<unknown> {
  const sep = fullName.indexOf('__');
  if (sep === -1) throw new Error(`Invalid tool name: ${fullName}`);

  const serverId = fullName.slice(0, sep);
  const toolName = fullName.slice(sep + 2);

  const server = MCP_SERVERS.find(s => s.id === serverId);
  if (!server) throw new Error(`Unknown MCP server: ${serverId}`);

  const callOnce = async () => {
    const client = await getClient(server);
    if (!client) throw new Error(`MCP server ${serverId} is not available`);
    const result = await client.callTool({ name: toolName, arguments: input });
    if (result.isError) throw new ToolError(toolResultText(result.content) || `${toolName} failed`);
    return result.content;
  };

  try {
    return await callOnce();
  } catch (err) {
    if (!isConnectionClosed(err)) throw err;
    console.warn(`[MCP] ${toolName}: connection was dead, retrying on a fresh subprocess.`);
    clients.delete(serverId);
    return await callOnce();
  } finally {
    if (SCHEDULE_WRITES.has(toolName)) invalidate('workouts');
  }
}
