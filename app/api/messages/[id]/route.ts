import { NextResponse } from 'next/server';
import { isUuid, loadMessages } from '@/lib/messages';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: 'Invalid conversation id' }, { status: 400 });
  return NextResponse.json(await loadMessages(id));
}
