/**
 * Continue parser.
 * Reads `~/.continue/sessions/*.json` (skips the sessions.json index).
 */
import { emptyTokens, touch } from '../model.mjs';

/** @param {string} text @param {{path?: string, mtime?: number}} [meta] */
export function parseContinueSession(text, meta = {}) {
  let row;
  try {
    row = JSON.parse(text);
  } catch {
    return null;
  }
  if (!row || !Array.isArray(row.history)) return null;
  let userMessages = 0;
  let assistantMessages = 0;
  for (const item of row.history) {
    const role = item && item.message && item.message.role;
    if (role === 'user') userMessages++;
    else if (role === 'assistant') assistantMessages++;
  }
  const t = touch(meta.mtime);
  return {
    agent: 'continue',
    sessionId: row.sessionId || meta.path || '',
    title: row.title || undefined,
    start: t,
    end: t,
    userMessages,
    assistantMessages,
    models: {},
    tokens: emptyTokens(),
    tools: {},
    files: [],
  };
}
