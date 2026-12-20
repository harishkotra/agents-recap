/**
 * Gemini / Antigravity parser (JSONL history; the SQLite summaries are handled by the CLI).
 */
import { emptyTokens, touch } from '../model.mjs';

/** @param {string} text @param {{source?: string}} [opts] */
export function parseGeminiHistory(text, opts = {}) {
  /** @type {Map<string, any>} */
  const sessions = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const t = touch(row.timestamp);
    const day = t ? new Date(t).toISOString().slice(0, 10) : 'unknown';
    const id = row.conversationId || `gemini:${day}`;
    let s = sessions.get(id);
    if (!s) {
      s = {
        agent: 'gemini',
        sessionId: id,
        start: 0,
        end: 0,
        userMessages: 0,
        assistantMessages: 0,
        models: {},
        tokens: emptyTokens(),
        tools: {},
        files: [],
      };
      sessions.set(id, s);
    }
    if (t) {
      if (!s.start || t < s.start) s.start = t;
      if (t > s.end) s.end = t;
    }
    if (row.display && row.type !== 'slash_command' && !String(row.display).startsWith('/')) s.userMessages++;
  }
  return [...sessions.values()];
}
