import { NextResponse } from 'next/server';
import { executeTool } from '@/lib/mcp-client';
import { parseToolResult } from '@/lib/mcp-result';
import { cached } from '@/lib/server-cache';
import { normalizeWorkoutDetail } from '@/lib/workout-detail';

// A workout's step structure rarely changes once scheduled, so cache
// aggressively. Shares the `workouts` prefix so calendar edits clear it too.
const TTL = 30 * 60 * 1000;

// Numeric workout ids and training-plan UUIDs both come from /api/workouts.
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Invalid workout id' }, { status: 400 });

  try {
    const workout = await cached(
      `workouts/detail:${id}`,
      async () => {
        const parsed = parseToolResult(await executeTool('taxuspt__get_workout_by_id', { workout_id: id }));
        const detail = normalizeWorkoutDetail(parsed);
        // The MCP reports failures as a plain string ("Error retrieving
        // workout: …", "No workout found with ID …") rather than throwing.
        if (!detail) throw new Error(`No usable detail for ${id}: ${String(parsed).slice(0, 300)}`);
        return detail;
      },
      { ttlMs: TTL }
    );
    return NextResponse.json({ workout });
  } catch (err) {
    console.error('[workouts/detail] failed:', err);
    return NextResponse.json({ error: "Couldn't load this workout's steps" }, { status: 502 });
  }
}
