import { executeTool } from './mcp-client';
import { parseToolResult } from './mcp-result';
import { cached } from './server-cache';

export type GarminGear = { uuid: string; name: string; type: string; active: boolean; miles: number };

const TTL = 10 * 60 * 1000;
const KM_TO_MI = 0.621371;

// Map Garmin's gear type label to our app's type enum.
function mapType(garminType: string): string {
  const t = garminType.toLowerCase();
  if (t.includes('bike') || t.includes('cycl')) return 'road_bike';
  if (t.includes('trail')) return 'trail_shoe';
  return 'running_shoe';
}

/** All Garmin gear with lifetime mileage. Throws when Garmin can't be reached. */
export function getGarminGear(refresh = false): Promise<GarminGear[]> {
  return cached('gear', fetchGear, { ttlMs: TTL, refresh });
}

async function fetchGear(): Promise<GarminGear[]> {
  const parsed = parseToolResult(await executeTool('taxuspt__get_gear', { include_stats: true }));
  const list = (parsed as { gear?: unknown } | null)?.gear;
  if (!Array.isArray(list)) throw new Error(`Unexpected gear payload: ${String(parsed).slice(0, 200)}`);

  return (list as Record<string, unknown>[]).flatMap(g => {
    if (typeof g.uuid !== 'string' || !g.uuid) return [];
    const km = (g.stats as { total_distance_km?: unknown } | undefined)?.total_distance_km;
    const name = [g.name, g.full_name].find(n => typeof n === 'string' && n) as string | undefined;
    return [{
      uuid: g.uuid,
      name: name ?? 'Unnamed gear',
      type: mapType(typeof g.type === 'string' ? g.type : ''),
      active: typeof g.status === 'string' ? g.status === 'active' : true,
      miles: typeof km === 'number' ? km * KM_TO_MI : 0,
    }];
  });
}
