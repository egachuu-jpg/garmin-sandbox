import { NextResponse } from 'next/server';
import { executeTool } from '@/lib/mcp-client';
import { normalizeWorkoutDetail, type WorkoutDetail } from '@/lib/workout-detail';

// A workout's step structure never changes once scheduled (edits create a new
// version), so cache aggressively — the Training tab refetches on every expand
// otherwise. Bounded so a long-lived process can't grow unbounded.
const TTL = 30 * 60 * 1000;
const MAX_ENTRIES = 50;
const cache = new Map<string, { at: number; data: WorkoutDetail }>();

// Numeric workout ids and training-plan UUIDs both come from
// /api/workouts (workout_id / workout_uuid).
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

function parseToolResult(content: unknown): unknown {
  let text = '';
  if (Array.isArray(content)) {
    text = content
      .map(c => (c && typeof (c as { text?: unknown }).text === 'string' ? (c as { text: string }).text : ''))
      .join('\n');
  } else if (typeof content === 'string') {
    text = content;
  } else {
    return content ?? null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_RE.test(id)) {
    return NextResponse.json({ error: 'Invalid workout id' }, { status: 400 });
  }

  const fresh = new URL(req.url).searchParams.has('refresh');
  const hit = cache.get(id);
  if (!fresh && hit && Date.now() - hit.at < TTL) {
    return NextResponse.json({ workout: hit.data, cached: true });
  }

  try {
    const raw = await executeTool('taxuspt__get_workout_by_id', { workout_id: id });
    const parsed = parseToolResult(raw);
    const workout = normalizeWorkoutDetail(parsed);

    // The MCP reports failures as a plain string ("Error retrieving workout: …",
    // "No workout found with ID …") rather than throwing.
    if (!workout) {
      const message = typeof parsed === 'string' ? parsed : 'Workout details unavailable';
      return NextResponse.json({ workout: null, error: message }, { status: 200 });
    }

    if (cache.size >= MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(id, { at: Date.now(), data: workout });
    return NextResponse.json({ workout, cached: false });
  } catch (err) {
    console.error('[workouts/detail] failed:', err);
    return NextResponse.json(
      { workout: null, error: 'Failed to load workout details' },
      { status: 200 }
    );
  }
}
