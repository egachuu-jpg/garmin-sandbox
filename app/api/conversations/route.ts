import { NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function GET() {
  const conversations = await query(
    `SELECT id, title, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 50`
  );
  return NextResponse.json(conversations);
}
