/**
 * Shared data model for agent-recap.
 * These modules run unmodified in Node (CLI scanner) and in the browser (web app).
 *
 * @typedef {Object} TokenUsage
 * @property {number} input        uncached input tokens
 * @property {number} output       output tokens
 * @property {number} cacheRead    tokens served from cache
 * @property {number} cacheWrite   tokens written to cache
 * @property {number} reasoning    reasoning tokens (subset of output where reported)
 *
 * @typedef {Object} AgentSession
 * @property {AgentId} agent
 * @property {string} sessionId
 * @property {string} [title]
 * @property {number} start            epoch ms
 * @property {number} end              epoch ms
 * @property {number} userMessages
 * @property {number} assistantMessages
 * @property {Record<string, number>} models   model -> assistant messages
 * @property {TokenUsage} tokens
 * @property {Record<string, number>} tools    tool name -> calls
 * @property {string[]} files          files touched by edit/write tools
 * @property {string} [machine]        machine name (added by the CLI)
 *
 * @typedef {'claude'|'codex'|'opencode'|'gemini'|'continue'|'cursor'} AgentId
 */

/** @type {Record<string, {label: string, short: string, color: string, glyph: string}>} */
export const AGENTS = {
  claude:   { label: 'Claude Code', short: 'CC', color: '#E8875A', glyph: '✳' },
  codex:    { label: 'Codex',       short: 'CX', color: '#EDEDED', glyph: '⌘' },
  opencode: { label: 'OpenCode',    short: 'OC', color: '#A78BFA', glyph: '◒' },
  gemini:   { label: 'Gemini',      short: 'GM', color: '#6C9CFF', glyph: '✦' },
  continue: { label: 'Continue',    short: 'CN', color: '#FF7A7A', glyph: '→' },
  cursor:   { label: 'Cursor',      short: 'CU', color: '#9CA3AF', glyph: '▲' },
};

export const emptyTokens = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 });

/**
 * @param {Partial<import('./model.mjs').AgentSession>} seed
 * @returns {AgentSession}
 */
export function newSession(seed) {
  return {
    agent: 'claude',
    sessionId: '',
    start: 0,
    end: 0,
    userMessages: 0,
    assistantMessages: 0,
    models: {},
    tokens: emptyTokens(),
    tools: {},
    files: [],
    ...seed,
  };
}

export function addTokens(target, usage) {
  if (!usage) return target;
  target.input += usage.input || 0;
  target.output += usage.output || 0;
  target.cacheRead += usage.cacheRead || 0;
  target.cacheWrite += usage.cacheWrite || 0;
  target.reasoning += usage.reasoning || 0;
  return target;
}

export function bump(record, key) {
  if (!key) return;
  record[key] = (record[key] || 0) + 1;
}

export function touch(ms) {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export const BUNDLE_FORMAT = 'agent-recap-bundle';
export const BUNDLE_VERSION = 1;

/** @param {AgentSession[]} sessions @param {string} [machine] */
export function makeBundle(sessions, machine) {
  return {
    format: BUNDLE_FORMAT,
    version: BUNDLE_VERSION,
    generatedAt: new Date().toISOString(),
    machine: machine || 'unknown',
    sessions,
  };
}
