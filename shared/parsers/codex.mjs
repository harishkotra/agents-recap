/**
 * Codex parser.
 * Reads `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`.
 */
import { addTokens, bump, emptyTokens, touch } from '../model.mjs';

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((c) => (c && (c.text || c.input_text || c.output_text)) || '')
    .join('\n')
    .trim();
}

/** @param {string} text */
export function parseCodexRollout(text) {
  /** @type {any} */
  const s = {
    agent: 'codex',
    sessionId: '',
    title: undefined,
    start: 0,
    end: 0,
    userMessages: 0,
    assistantMessages: 0,
    models: {},
    tokens: emptyTokens(),
    tools: {},
    files: [],
  };

  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const t = touch(Date.parse(row.timestamp));
    if (t) {
      if (!s.start || t < s.start) s.start = t;
      if (t > s.end) s.end = t;
    }
    const p = row.payload || {};

    if (row.type === 'session_meta') {
      if (p.id) s.sessionId = p.id;
      continue;
    }
    if (row.type === 'turn_context') {
      if (p.model) bump(s.models, p.model);
      continue;
    }
    if (row.type === 'event_msg' && p.type === 'token_count' && p.info && p.info.total_token_usage) {
      const u = p.info.total_token_usage;
      const cached = u.cached_input_tokens || 0;
      s.tokens = {
        input: Math.max(0, (u.input_tokens || 0) - cached),
        output: u.output_tokens || 0,
        cacheRead: cached,
        cacheWrite: 0,
        reasoning: u.reasoning_output_tokens || 0,
      };
      continue;
    }
    if (row.type === 'response_item') {
      if (p.type === 'message') {
        if (p.role === 'assistant') s.assistantMessages++;
        else if (p.role === 'user') {
          const txt = textOf(p.content);
          if (txt && !txt.startsWith('<')) s.userMessages++;
        }
        continue;
      }
      const toolName = p.name || (p.type === 'local_shell_call' ? 'shell' : p.type);
      if (['function_call', 'custom_tool_call', 'local_shell_call', 'web_search_call'].includes(p.type)) {
        bump(s.tools, toolName);
        const input = typeof p.input === 'string' ? p.input : p.arguments || '';
        for (const m of String(input).matchAll(/\*\*\* (?:Update|Add) File: (.+)/g)) {
          s.files.push(m[1].trim());
        }
      }
    }
  }
  if (!s.sessionId) s.sessionId = 'codex:' + (s.start || '');
  return s;
}

/** @param {Array<{path: string, text: string}>} files */
export function parseCodexFiles(files) {
  return files.map((f) => parseCodexRollout(f.text)).filter((s) => s.start || s.sessionId);
}
