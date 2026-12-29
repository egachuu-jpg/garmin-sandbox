// Helpers for MCP tool results, which arrive as a content array:
// [{ type: 'text', text: '<json or plain message>' }].

export function toolResultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return content == null ? '' : JSON.stringify(content);
  return content
    .map(c => (typeof (c as { text?: unknown } | null)?.text === 'string' ? (c as { text: string }).text : ''))
    .join('\n');
}

/** Parsed JSON, or the raw text when it isn't JSON (Garmin errors arrive as plain text). */
export function parseToolResult(content: unknown): unknown {
  if (content == null) return null;
  const text = toolResultText(content);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * What the model sees. The MCP pretty-prints its JSON, and stringifying the
 * content array on top escapes every quote; unwrapping and minifying carries
 * the same data in far fewer tokens.
 */
export function compactToolText(content: unknown): string {
  const text = toolResultText(content);
  // JSON.parse would silently round integers past 2^53, so leave those alone.
  if (/\d{17,}/.test(text)) return text;
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return text;
  }
}

/** The MCP reports most failures as an ordinary string result, not a throw. */
export function isToolErrorText(text: string): boolean {
  return /^Error\b/.test(text);
}
