import Link from 'next/link';
import { SquarePen } from 'lucide-react';
import { query } from '@/lib/db';
import { isUuid, loadMessages, type MessageRow } from '@/lib/messages';
import { getPlanContext } from '@/lib/training';
import { ChatInterface } from '@/components/chat/ChatInterface';
import { HistorySheet } from '@/components/chat/HistorySheet';

export const dynamic = 'force-dynamic';

type SearchParams = { id?: string; prompt?: string; new?: string };

// Which conversation to show:
//  - ?id=              → that conversation
//  - ?new=1 or ?prompt → a fresh one (a seeded prompt always starts clean)
//  - otherwise         → resume today's chat if there is one, else fresh
async function resolveConversation({ id, prompt, new: fresh }: SearchParams): Promise<{ id: string; messages: MessageRow[] }> {
  if (id && isUuid(id)) return { id, messages: await loadMessages(id) };
  if (!fresh && !prompt) {
    const [todays] = await query<{ id: string }>(
      `SELECT id FROM conversations WHERE updated_at >= $1 ORDER BY updated_at DESC LIMIT 1`,
      [getPlanContext().startOfToday]
    );
    if (todays) return { id: todays.id, messages: await loadMessages(todays.id) };
  }
  return { id: crypto.randomUUID(), messages: [] };
}

export default async function ChatPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const conversation = await resolveConversation(params);

  return (
    <main className="flex h-[var(--app-h)] flex-col pb-[var(--nav-h)]">
      <header className="flex items-center justify-between border-b border-surface-border pb-1 pl-4 pr-2 pt-[calc(env(safe-area-inset-top)+0.25rem)]">
        <h1 className="font-display text-2xl">Coach</h1>
        <div className="flex">
          <HistorySheet currentId={conversation.id} />
          <Link href="/chat?new=1" prefetch={false} aria-label="New chat" className="btn-icon">
            <SquarePen size={20} />
          </Link>
        </div>
      </header>

      {/* Keyed: moving between chats must not carry the old transcript along. */}
      <ChatInterface
        key={conversation.id}
        conversationId={conversation.id}
        initialMessages={conversation.messages}
        planStatus={getPlanContext().status}
        seedPrompt={params.prompt}
      />
    </main>
  );
}
