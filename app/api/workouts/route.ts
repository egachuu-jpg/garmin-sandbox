import { NextResponse } from 'next/server';
import { addDays, weekStart } from '@/lib/format';
import { executeTool } from '@/lib/mcp-client';
import { parseToolResult } from '@/lib/mcp-result';
import { cached } from '@/lib/server-cache';
import { chicagoToday } from '@/lib/training';
import type { ScheduledWorkout } from '@/lib/workouts';

// Scheduled workouts change rarely, and lib/mcp-client.ts drops this cache when
// the coach edits the calendar, so the TTL only covers edits made in Garmin.
const TTL = 5 * 60 * 1000;
const WINDOW_DAYS = 21;

// The tool returns either an array of summaries or an object wrapping one.
function extractList(parsed: unknown): Record<string, unknown>[] {
  if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
  if (parsed && typeof parsed === 'object') {
    for (const v of Object.values(parsed)) {
      if (Array.isArray(v) && v.every(x => x && typeof x === 'object')) return v as Record<string, unknown>[];
    }
  }
  return [];
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const id = (v: unknown): string | null => (typeof v === 'number' ? String(v) : str(v));

async function loadSchedule(from: string, to: string): Promise<ScheduledWorkout[]> {
  const parsed = parseToolResult(
    await executeTool('taxuspt__get_scheduled_workouts', { start_date: from, end_date: to })
  );
  // "No workouts scheduled…" is a legitimate empty answer; an error string isn't.
  if (typeof parsed === 'string' && /error/i.test(parsed)) throw new Error(parsed.slice(0, 300));

  return extractList(parsed)
    .flatMap(w => {
      const date = str(w.date);
      if (!date) return [];
      return [{
        date,
        // Numeric library id, or a UUID for Garmin Coach / training-plan
        // workouts. get_workout_by_id accepts either.
        detailId: id(w.workout_id) ?? str(w.workout_uuid),
        name: str(w.name),
        sport: str(w.sport),
        completed: w.completed === true,
        isRestDay: w.is_rest_day === true,
        isRaceDay: w.is_race_day === true,
        distanceMeters: num(w.estimated_distance_meters),
        durationSeconds: num(w.estimated_duration_seconds),
      }];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Monday of this week through three weeks out, so the UI can show the whole
// current week including what's already done.
export async function GET(req: Request) {
  const today = chicagoToday();
  const from = weekStart(today);
  try {
    const workouts = await cached(`workouts:${today}`, () => loadSchedule(from, addDays(today, WINDOW_DAYS)), {
      ttlMs: TTL,
      refresh: new URL(req.url).searchParams.has('refresh'),
    });
    return NextResponse.json({ workouts });
  } catch (err) {
    console.error('[workouts] failed:', err);
    return NextResponse.json({ error: 'Failed to load scheduled workouts' }, { status: 502 });
  }
}
