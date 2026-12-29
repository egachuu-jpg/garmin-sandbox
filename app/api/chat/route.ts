import { runCoachTurn, type AgentEvent } from '@/lib/agent';
import { isUuid } from '@/lib/messages';

// SSE wrapper around the agentic loop (lib/agent.ts). Deliberately does NOT
// abort the turn when the client disconnects (Stop button, navigation, flaky
// mobile network): the loop runs to completion and persists per round, and
// the client reconciles by polling /api/messages for the completed row. The
// round cap in lib/agent.ts bounds runaway cost instead.
export async function POST(req: Request) {
  // messageId is chosen by the client, so after a dropped connection it can tell
  // from the saved transcript whether this question ever arrived. Optional: an
  // app left open across a deploy still runs the version that didn't send it.
  const { text, conversationId, messageId } = await req.json();
  if (typeof text !== 'string' || !text.trim() || !isUuid(conversationId)) {
    return Response.json({ error: 'text and conversationId are required' }, { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let clientGone = false;

      const send = (event: AgentEvent) => {
        if (clientGone) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // Client disconnected mid-stream — keep the turn running, stop sending.
          clientGone = true;
        }
      };

      try {
        await runCoachTurn(
          { conversationId, messageId: isUuid(messageId) ? messageId : crypto.randomUUID(), text },
          send
        );
      } catch (err) {
        console.error('[chat] turn failed:', err);
        send({ type: 'error', message: 'The coach hit a problem finishing this reply.' });
      } finally {
        if (!clientGone) {
          try {
            controller.close();
          } catch {
            // already closed by cancel()
          }
        }
      }
    },
    cancel() {
      // Reader went away; runCoachTurn keeps going (see note above).
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      // no-transform keeps gzip away from the stream — a compressor buffers
      // tokens and they arrive in clumps.
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
