#!/usr/bin/env node
/**
 * agent-recap scanner.
 * Walks local agent trace stores and writes a recap-bundle.json
 * that the web app can import (merge bundles from several machines).
 *
 * Usage:
 *   node bin/scan.mjs [--root ~] [--out recap-bundle.json] [--machine NAME] [--merge]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir, hostname, platform } from 'node:os';
import { basename, join } from 'node:path';
import { parseClaudeFiles } from '../shared/parsers/claude.mjs';
import { parseCodexFiles } from '../shared/parsers/codex.mjs';
import { parseContinueSession } from '../shared/parsers/continue.mjs';
import { parseGeminiHistory } from '../shared/parsers/gemini.mjs';
import { makeBundle } from '../shared/model.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);
const roots = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--root' && args[i + 1]) roots.push(args[i + 1]);
if (!roots.length) roots.push(homedir());
const outPath = opt('out', join(process.cwd(), 'recap-bundle.json'));
const machine = opt('machine', defaultMachineName());

function defaultMachineName() {
  if (platform() === 'darwin') {
    try {
      return execFileSync('scutil', ['--get', 'ComputerName'], { encoding: 'utf8' }).trim();
    } catch {
      /* fall through */
    }
  }
  return hostname();
}

function walk(dir, match, acc = [], depth = 0) {
  if (depth > 8) return acc;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      walk(p, match, acc, depth + 1);
    } else if (e.isFile() && match(p)) {
      acc.push(p);
    }
  }
  return acc;
}

let sqliteDriver = null;
async function sqliteJson(db, sql) {
  if (sqliteDriver === null) sqliteDriver = await pickSqlite();
  if (sqliteDriver === 'node') {
    const { DatabaseSync } = await import('node:sqlite');
    const d = new DatabaseSync(db, { readOnly: true });
    try {
      return d.prepare(sql).all();
    } finally {
      d.close();
    }
  }
  if (sqliteDriver === 'cli') {
    const out = execFileSync('sqlite3', ['-json', db, sql], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
    return out.trim() ? JSON.parse(out) : [];
  }
  return [];
}
async function pickSqlite() {
  try {
    await import('node:sqlite');
    return 'node';
  } catch {
    try {
      execFileSync('sqlite3', ['--version'], { stdio: 'ignore' });
      return 'cli';
    } catch {
      return 'none';
    }
  }
}

const sessions = [];
const counts = {};

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

for (const root of roots) {
  // Claude Code
  const claudeDir = join(root, '.claude', 'projects');
  if (existsSync(claudeDir)) {
    const files = walk(claudeDir, (p) => p.endsWith('.jsonl')).map((p) => ({ path: p, text: readText(p) }));
    const parsed = parseClaudeFiles(files);
    sessions.push(...parsed);
    counts.claude = parsed.length;
  }
  // Codex
  const codexDir = join(root, '.codex', 'sessions');
  if (existsSync(codexDir)) {
    const files = walk(codexDir, (p) => p.endsWith('.jsonl'));
    let n = 0;
    for (const p of files) {
      const parsed = parseCodexFiles([{ path: p, text: readText(p) }]);
      sessions.push(...parsed);
      n += parsed.length;
    }
    counts.codex = n;
  }
  // Continue
  const contDir = join(root, '.continue', 'sessions');
  if (existsSync(contDir)) {
    let n = 0;
    for (const name of readdirSync(contDir)) {
      if (!name.endsWith('.json') || name === 'sessions.json') continue;
      const p = join(contDir, name);
      const s = parseContinueSession(readText(p), { path: p, mtime: statSync(p).mtimeMs });
      if (s) {
        sessions.push(s);
        n++;
      }
    }
    counts.continue = n;
  }
  // Gemini / Antigravity CLI history
  const gemHistory = join(root, '.gemini', 'antigravity-cli', 'history.jsonl');
  if (existsSync(gemHistory)) {
    const parsed = parseGeminiHistory(readText(gemHistory));
    sessions.push(...parsed);
    counts.gemini = parsed.length;
  }
  // Gemini / Antigravity conversations (SQLite)
  const gemDb = join(root, '.gemini', 'antigravity', 'conversation_summaries.db');
  if (existsSync(gemDb)) {
    const rows = await sqliteJson(
      gemDb,
      'select conversation_id, title, step_count, last_modified_time, agent_name from conversation_summaries'
    );
    let n = 0;
    for (const r of rows) {
      const t = Date.parse(String(r.last_modified_time || '').replace(' ', 'T'));
      const ts = Number.isFinite(t) && t > 0 ? t : 0;
      sessions.push({
        agent: 'gemini',
        sessionId: r.conversation_id,
        title: r.title || undefined,
        start: ts,
        end: ts,
        userMessages: 0,
        assistantMessages: Number(r.step_count) || 0,
        models: r.agent_name ? { [r.agent_name]: 1 } : {},
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
        tools: {},
        files: [],
      });
      n++;
    }
    counts.gemini = (counts.gemini || 0) + n;
  }
  // OpenCode (SQLite)
  const ocDb = join(root, '.local', 'share', 'opencode', 'opencode.db');
  if (existsSync(ocDb)) {
    const rows = await sqliteJson(
      ocDb,
      `select id, title, agent, model, time_created, time_updated,
              tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write, cost
       from session`
    );
    const toolRows = await sqliteJson(
      ocDb,
      `select session_id as sid, json_extract(data,'$.tool') as tool, count(*) as n
       from part where json_extract(data,'$.type')='tool' and json_extract(data,'$.tool') is not null
       group by 1,2`
    );
    const fileRows = await sqliteJson(
      ocDb,
      `select session_id as sid, json_extract(data,'$.state.input.filePath') as file
       from part
       where json_extract(data,'$.type')='tool'
         and json_extract(data,'$.tool') in ('write','edit','patch','multiedit')
         and json_extract(data,'$.state.input.filePath') is not null`
    );
    const toolsBy = new Map();
    for (const r of toolRows) {
      if (!toolsBy.has(r.sid)) toolsBy.set(r.sid, {});
      toolsBy.get(r.sid)[r.tool] = (toolsBy.get(r.sid)[r.tool] || 0) + Number(r.n);
    }
    const filesBy = new Map();
    for (const r of fileRows) {
      if (!filesBy.has(r.sid)) filesBy.set(r.sid, []);
      filesBy.get(r.sid).push(r.file);
    }
    for (const r of rows) {
      let model = '';
      try {
        const m = r.model ? JSON.parse(r.model) : null;
        model = m && (m.id || m.modelID || m.name) || '';
      } catch {
        model = String(r.model || '');
      }
      sessions.push({
        agent: 'opencode',
        sessionId: r.id,
        title: r.title && !/^New session/.test(r.title) ? r.title : undefined,
        start: Number(r.time_created) || 0,
        end: Number(r.time_updated) || 0,
        userMessages: 0,
        assistantMessages: 0,
        models: model ? { [model]: 1 } : {},
        tokens: {
          input: Number(r.tokens_input) || 0,
          output: Number(r.tokens_output) || 0,
          cacheRead: Number(r.tokens_cache_read) || 0,
          cacheWrite: Number(r.tokens_cache_write) || 0,
          reasoning: Number(r.tokens_reasoning) || 0,
        },
        tools: toolsBy.get(r.id) || {},
        files: filesBy.get(r.id) || [],
      });
    }
    counts.opencode = rows.length;
  }
}

// Merge with an existing bundle if asked.
let all = sessions;
if (flag('merge') && existsSync(outPath)) {
  try {
    const prev = JSON.parse(readFileSync(outPath, 'utf8'));
    const seen = new Set(sessions.map((s) => `${s.agent}|${s.sessionId}`));
    for (const s of prev.sessions || []) {
      if (!seen.has(`${s.agent}|${s.sessionId}`)) all.push(s);
    }
  } catch {
    /* ignore */
  }
}

const bundle = makeBundle(all, machine);
writeFileSync(outPath, JSON.stringify(bundle));

const tok = all.reduce((a, s) => a + s.tokens.input + s.tokens.output + s.tokens.cacheRead + s.tokens.cacheWrite, 0);
console.log(`agent-recap · ${machine}`);
for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(9)} ${v} sessions`);
console.log(`  ${'total'.padEnd(9)} ${all.length} sessions · ${(tok / 1e6).toFixed(1)}M tokens`);
console.log(`\nwrote ${outPath}`);
console.log(`import it at the app: drag the file onto the "Import bundle" card (or keep it next to the app).`);
