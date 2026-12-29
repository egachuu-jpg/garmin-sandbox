import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getGarminGear } from '@/lib/garmin-gear';

type GearRow = {
  id: string;
  garmin_gear_uuid: string | null;
  name: string;
  type: string;
  mileage_offset: string; // NUMERIC arrives as text
  alert_threshold_miles: number;
  notes: string | null;
};

export async function GET() {
  // Garmin being down shouldn't hide the gear, but its mileage is then missing —
  // say so (`synced: false`) instead of passing a low number off as the total.
  const [rows, garmin] = await Promise.all([
    query<GearRow>(
      `SELECT id, garmin_gear_uuid, name, type, mileage_offset, alert_threshold_miles, notes
       FROM gear WHERE retired = FALSE ORDER BY created_at DESC`
    ),
    getGarminGear().catch(err => {
      console.error('[gear] Garmin mileage unavailable:', err);
      return null;
    }),
  ]);
  const miles = new Map(garmin?.map(g => [g.uuid, g.miles]));

  const gear = rows.map(({ garmin_gear_uuid: uuid, mileage_offset, ...row }) => {
    const total = Number(mileage_offset) + (uuid ? miles.get(uuid) ?? 0 : 0);
    return {
      ...row,
      synced: !uuid || miles.has(uuid),
      total_miles: Math.round(total),
      used_pct: Math.round((total / row.alert_threshold_miles) * 100),
    };
  });
  return NextResponse.json({ gear });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { name, type, garmin_gear_uuid, mileage_offset, alert_threshold_miles, notes } = body;

  // Re-linking a Garmin shoe (same UUID) updates the existing row instead of
  // erroring on the UNIQUE(garmin_gear_uuid) constraint. NULL uuids (manual
  // gear) never conflict, so each manual add inserts normally.
  const [gear] = await query(
    `INSERT INTO gear (name, type, garmin_gear_uuid, mileage_offset, alert_threshold_miles, notes)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (garmin_gear_uuid) DO UPDATE SET
       name = EXCLUDED.name,
       type = EXCLUDED.type,
       alert_threshold_miles = EXCLUDED.alert_threshold_miles,
       notes = EXCLUDED.notes,
       retired = FALSE,
       retired_at = NULL
     RETURNING *`,
    [
      name,
      type ?? 'running_shoe',
      garmin_gear_uuid ?? null,
      mileage_offset ?? 0,
      alert_threshold_miles ?? 400,
      notes ?? null,
    ]
  );

  return NextResponse.json(gear, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = await req.json();
  const { id, ...fields } = body;

  const allowed = ['name', 'notes', 'alert_threshold_miles', 'mileage_offset', 'retired'];
  const updates = Object.entries(fields).filter(([k]) => allowed.includes(k));
  if (!updates.length) return NextResponse.json({ error: 'No valid fields' }, { status: 400 });

  const setClauses = updates.map(([k], i) => `${k} = $${i + 2}`).join(', ');
  const values = updates.map(([, v]) => v);

  const [gear] = await query(
    `UPDATE gear SET ${setClauses}${fields.retired ? ', retired_at = NOW()' : ''} WHERE id = $1 RETURNING *`,
    [id, ...values]
  );

  return NextResponse.json(gear);
}
