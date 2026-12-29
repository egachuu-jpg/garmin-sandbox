import { NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';

type Row = {
  id: string;
  name: string;
  sport: 'running' | 'cycling';
  workout_date: string | null;
  distance_meters: number;
  ascent_meters: number | null;
  source: 'suggested' | 'manual';
  coordinates: number[][];
};

// The list carries only a coarse outline of each route, for its thumbnail. Full
// geometry runs to tens of KB per route and is fetched when one is opened.
const PREVIEW_POINTS = 48;

function preview(coords: number[][]): number[][] {
  const step = Math.max(1, (coords.length - 1) / (PREVIEW_POINTS - 1));
  const out: number[][] = [];
  for (let i = 0; i < coords.length - 1; i += step) out.push(coords[Math.floor(i)]);
  out.push(coords[coords.length - 1]);
  return out.map(([lng, lat]) => [+lng.toFixed(4), +lat.toFixed(4)]);
}

export async function GET() {
  const rows = await query<Row>(
    `SELECT id, name, sport, workout_date::text, distance_meters::float, ascent_meters::float, source,
            geojson->'coordinates' AS coordinates
     FROM routes ORDER BY created_at DESC LIMIT 50`
  );
  return NextResponse.json({
    routes: rows.map(({ coordinates, ...r }) => ({ ...r, preview: preview(coordinates) })),
  });
}

export async function POST(req: Request) {
  const b = await req.json();
  const coords = b?.geojson?.coordinates;
  if (
    typeof b?.name !== 'string' || !b.name.trim() ||
    (b?.sport !== 'running' && b?.sport !== 'cycling') ||
    typeof b?.distanceMeters !== 'number' ||
    !Array.isArray(coords) || coords.length < 2
  ) {
    return NextResponse.json({ error: 'name, sport, distanceMeters, geojson required' }, { status: 400 });
  }

  const route = await queryOne<{ id: string }>(
    `INSERT INTO routes (name, sport, workout_date, distance_meters, ascent_meters, geojson, waypoints, prefs, wind, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      b.name.trim(),
      b.sport,
      typeof b.workoutDate === 'string' ? b.workoutDate : null,
      b.distanceMeters,
      typeof b.ascentMeters === 'number' ? b.ascentMeters : null,
      JSON.stringify(b.geojson),
      b.waypoints ? JSON.stringify(b.waypoints) : null,
      b.prefs ? JSON.stringify(b.prefs) : null,
      b.wind ? JSON.stringify(b.wind) : null,
      b.source === 'suggested' ? 'suggested' : 'manual',
    ]
  );
  return NextResponse.json({ id: route?.id });
}
