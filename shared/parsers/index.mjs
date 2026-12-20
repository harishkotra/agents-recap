/**
 * Path classification + dispatch for trace files.
 * Works in the browser (dropped folders) and in Node (CLI scan).
 */
import { parseClaudeFiles } from './claude.mjs';
import { parseCodexFiles } from './codex.mjs';
import { parseContinueSession } from './continue.mjs';
import { parseGeminiHistory } from './gemini.mjs';
import { BUNDLE_FORMAT } from '../model.mjs';

/** @param {string} path */
export function classifyPath(path) {
  const p = String(path).replace(/\\/g, '/');
  if (/\.claude\/projects\/.*\.jsonl$/i.test(p)) return 'claude';
  if (/\.codex\/sessions\/.*\.jsonl$/i.test(p)) return 'codex';
  if (/\.continue\/sessions\/[^/]+\.json$/i.test(p) && !/sessions\.json$/i.test(p)) return 'continue';
  if (/\.gemini\/antigravity-cli\/history\.jsonl$/i.test(p)) return 'gemini';
  return null;
}

/** Sniff a file's content when its path is not recognizable. */
export function sniffKind(path, text) {
  const p = String(path).toLowerCase();
  if (p.endsWith('.jsonl')) {
    const head = text.slice(0, 4000);
    if (head.includes('"session_meta"') || head.includes('"response_item"')) return 'codex';
    if (head.includes('"sessionId"') || head.includes('"isSidechain"')) return 'claude';
  }
  if (p.endsWith('.json')) {
    try {
      const row = JSON.parse(text);
      if (row && row.format === BUNDLE_FORMAT) return 'bundle';
      if (row && Array.isArray(row.history) && row.sessionId) return 'continue';
    } catch {
      /* ignore */
    }
  }
  return null;
}

/**
 * @param {Array<{path: string, text: string, mtime?: number}>} files
 * @returns {{sessions: import('../model.mjs').AgentSession[], bundles: any[], sources: Record<string, number>, warnings: string[]}}
 */
export function parseTraceFiles(files) {
  const buckets = { claude: [], codex: [], continue: [], gemini: [] };
  const bundles = [];
  const warnings = [];

  for (const f of files) {
    const kind = classifyPath(f.path) || sniffKind(f.path, f.text);
    if (!kind) continue;
    if (kind === 'bundle') {
      try {
        bundles.push(JSON.parse(f.text));
      } catch {
        warnings.push(`Could not read bundle ${f.path}`);
      }
    } else if (kind in buckets) {
      buckets[kind].push(f);
    }
  }

  const sessions = [];
  sessions.push(...parseClaudeFiles(buckets.claude));
  sessions.push(...parseCodexFiles(buckets.codex));
  sessions.push(...parseGeminiHistory(buckets.gemini.map((f) => f.text).join('\n')));
  for (const f of buckets.continue) {
    const s = parseContinueSession(f.text, { path: f.path, mtime: f.mtime });
    if (s) sessions.push(s);
  }

  const sources = {
    claude: buckets.claude.length,
    codex: buckets.codex.length,
    continue: buckets.continue.length,
    gemini: buckets.gemini.length,
    bundles: bundles.length,
  };
  return { sessions, bundles, sources, warnings };
}
