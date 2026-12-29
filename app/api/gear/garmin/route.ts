import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getGarminGear } from '@/lib/garmin-gear';

// Lists the athlete's active Garmin gear so the UI can pick one to link.
export async function GET() {
  const linkedRows = await query<{ garmin_gear_uuid: string }>(
    `SELECT garmin_gear_uuid FROM gear WHERE garmin_gear_uuid IS NOT NULL AND retired = FALSE`
  );
  const linked = new Set(linkedRows.map(r => r.garmin_gear_uuid));

  try {
    // Always fresh: the user is here because they just added something in Garmin.
    const gear = (await getGarminGear(true))
      .filter(g => g.active)
      .map(({ uuid, name, type, miles }) => ({ uuid, name, type, miles: Math.round(miles), linked: linked.has(uuid) }));
    return NextResponse.json({ gear });
  } catch (err) {
    console.error('[gear/garmin] failed:', err);
    return NextResponse.json({ error: 'Failed to sync gear from Garmin' }, { status: 502 });
  }
}
