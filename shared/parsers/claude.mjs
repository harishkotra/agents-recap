/**
 * Claude Code parser.
 * Reads `~/.claude/projects/<munged-cwd>/*.jsonl` transcripts.
 * Project/workspace paths from the traces are deliberately ignored (privacy).
 */
import { addTokens, bump, emptyTokens, touch } from '../model.mjs';

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

function isRealUserMessage(content) {
  if (typeof content === 'string') {
    const t = content.trim();
    return t.length > 0 && !t.startsWith('<');
  }
  if (Array.isArray(content)) {
    return content.some(
      (b) => b && b.type === 'text' && typeof b.text === 'string' && b.text.trim() && !b.text.trim().startsWith('<')
    );
  }
  return false;
}

/**
 * Parse one Claude transcript file's text.
 * @param {string} text
 * @returns {Map<string, import('../model.mjs').AgentSession>}
 */
export function parseClaudeTranscript(text) {
  /** @type {Map<string, any>} */
  const sessions = new Map();
  let fileSession = '';

  const get = (id) => {
    let s = sessions.get(id);
    if (!s) {
      s = {
        agent: 'claude',
        sessionId: id,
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
      sessions.set(id, s);
    }
    return s;
  };

  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const sid = row.sessionId || fileSession || 'unknown';
    fileSession = sid;
    const s = get(sid);
    const t = touch(Date.parse(row.timestamp));
    if (t) {
      if (!s.start || t < s.start) s.start = t;
      if (t > s.end) s.end = t;
    }

    if (row.type === 'ai-title' && row.aiTitle) {
      s.title = row.aiTitle;
      continue;
    }
    if (row.type === 'user') {
      if (row.isSidechain) continue;
      if (row.message && isRealUserMessage(row.message.content)) s.userMessages++;
      continue;
    }
    if (row.type === 'assistant' && row.message) {
      s.assistantMessages++;
      const m = row.message;
      if (m.model && m.model !== '<synthetic>') bump(s.models, m.model);
      const u = m.usage;
      if (u) {
        addTokens(s.tokens, {
          input: u.input_tokens,
          output: u.output_tokens,
          cacheRead: u.cache_read_input_tokens,
          cacheWrite: u.cache_creation_input_tokens,
        });
      }
      if (Array.isArray(m.content)) {
        for (const block of m.content) {
          if (!block || block.type !== 'tool_use') continue;
          bump(s.tools, block.name);
          if (EDIT_TOOLS.has(block.name) && block.input && block.input.file_path) {
            s.files.push(String(block.input.file_path));
          }
        }
      }
    }
  }
  return sessions;
}

/**
 * @param {Array<{path: string, text: string}>} files
 * @returns {import('../model.mjs').AgentSession[]}
 */
export function parseClaudeFiles(files) {
  /** @type {Map<string, any>} */
  const merged = new Map();
  for (const f of files) {
    const sessions = parseClaudeTranscript(f.text);
    for (const [id, s] of sessions) {
      const prev = merged.get(id);
      if (!prev) {
        merged.set(id, s);
        continue;
      }
      prev.start = prev.start && s.start ? Math.min(prev.start, s.start) : prev.start || s.start;
      prev.end = Math.max(prev.end, s.end);
      prev.userMessages += s.userMessages;
      prev.assistantMessages += s.assistantMessages;
      prev.tokens.input += s.tokens.input;
      prev.tokens.output += s.tokens.output;
      prev.tokens.cacheRead += s.tokens.cacheRead;
      prev.tokens.cacheWrite += s.tokens.cacheWrite;
      for (const [k, v] of Object.entries(s.models)) prev.models[k] = (prev.models[k] || 0) + v;
      for (const [k, v] of Object.entries(s.tools)) prev.tools[k] = (prev.tools[k] || 0) + v;
      prev.files.push(...s.files);
      if (!prev.title && s.title) prev.title = s.title;
    }
  }
  return [...merged.values()];
}
