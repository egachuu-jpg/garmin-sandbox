import { query } from './db';

export type ToolCall = { id: string; name: string; status: 'pending' | 'done' | 'error' };

export type MessageRow = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  tool_calls: ToolCall[] | null;
  completed: boolean;
  created_at: string;
};

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (s: string): boolean => UUID_RE.test(s);

// Older rows keep each tool's full Garmin payload in tool_calls — megabytes
// over a long chat. The UI only shows a name and a status, so reduce to that in
// SQL rather than shipping the payloads to the phone.
export function loadMessages(conversationId: string): Promise<MessageRow[]> {
  return query<MessageRow>(
    `SELECT id, role, text, completed,
            to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at,
            CASE WHEN jsonb_typeof(tool_calls) = 'array' THEN (
              SELECT jsonb_agg(jsonb_build_object(
                       'id', t.call->>'id',
                       'name', t.call->>'name',
                       'status', COALESCE(t.call->>'status',
                         CASE WHEN t.call->>'result' LIKE 'Error%' THEN 'error' ELSE 'done' END)
                     ) ORDER BY t.ord)
              FROM jsonb_array_elements(tool_calls) WITH ORDINALITY AS t(call, ord)
            ) END AS tool_calls
     FROM messages
     WHERE conversation_id = $1
     ORDER BY messages.created_at ASC`,
    [conversationId]
  );
}
