# agent-recap

> **Your year in agents.** A Spotify-Wrapped-style recap generated from the AI coding agent traces already on your machine - rendered in the browser, shareable as a card or a link. Nothing is uploaded.

You have been running Claude Code, Codex, OpenCode, Gemini and friends for months. Their traces are sitting in `~/.claude`, `~/.codex`, `~/.local/share/opencode` and so on. `agent-recap` reads those local stores, normalizes them into one session model, and turns them into an animated 10-slide recap: your agent ensemble, model mix, tokens processed, activity heatmap, toolbelt, personal bests and a generated agent persona - plus a 1080x1920 share card and a zero-storage share link.

---

## Features

- **Local-first by design** - parsing and rendering happen entirely in your browser. No backend, no uploads, no accounts.
- **Multi-agent** - Claude Code, Codex, OpenCode, Gemini/Antigravity, Continue (and more via a small parser interface).
- **Multi-machine** - a dependency-free Node CLI scans each machine and emits a portable `recap-bundle.json`; import several bundles and the recap merges them ("across 3 machines").
- **Story-style recap** - 10 animated slides with autoplay, progress segments, keyboard/tap navigation and hold-to-pause.
- **Agent persona engine** - 18 archetypes (Night Owl, Cache Sage, Marathoner, Token Whale ...) combined into compound titles like *"The Polyagent - with a streak of Cache Sage"*.
- **Shareable output** - export a 1080x1920 PNG, use the native share sheet, or copy a share link whose payload lives in the URL fragment (never sent to a server).
- **Privacy-conscious data model** - project paths, prompts, file contents, session titles and machine names are never collected from traces.

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19 + TypeScript |
| Build | Vite 8 |
| Styling | Hand-written CSS (design tokens, no framework) |
| Image export | `html-to-image` (DOM → SVG foreignObject → PNG) |
| Parsers/stats | Plain ES modules in `shared/`, reused by browser **and** Node |
| CLI scanner | Node 22+ (`node:sqlite`, with `sqlite3` CLI fallback) |
| Sharing | `CompressionStream` + base64url in the URL fragment |

No database, no API, no server storage. The app is a static bundle you can host anywhere (Vercel, Netlify, GitHub Pages, `vite preview`).

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    A["Trace files<br/>(drag & drop / folder picker)"] --> P["Parsers<br/>shared/parsers/*.mjs"]
    B["recap-bundle.json"] --> M["mergeBundles()"]
    P --> S["Normalized AgentSession[]"]
    M --> S
    S --> ST["computeRecap()<br/>shared/stats.mjs"]
    ST --> D["Recap deck<br/>10 animated slides"]
    ST --> C["Share card<br/>1080×1920"]
    C --> PNG["PNG export / Web Share"]
    ST --> L["Share link<br/>#r=z-eyJ2Ijox..."
  end

  subgraph "Node CLI (per machine)"
    T[("~/.claude · ~/.codex<br/>opencode.db · gemini.db")] --> SC["bin/scan.mjs"]
    SC --> B
  end
```

Two entry points, one core:

1. **Web app** - reads files the user explicitly hands it (folder picker, drag & drop, file input), parses them with the shared parsers, computes stats, renders the deck.
2. **CLI scanner** - walks a home directory on each machine (including SQLite stores a browser cannot open), writes a bundle. Bundles are imported into the same pipeline.

Everything after "normalized sessions" is shared code, so the browser and the CLI always agree.

## Supported data sources

| Agent | Where | Read by |
| --- | --- | --- |
| Claude Code | `~/.claude/projects/**/*.jsonl` | browser + CLI |
| Codex | `~/.codex/sessions/**/rollout-*.jsonl` | browser + CLI |
| Continue | `~/.continue/sessions/*.json` | browser + CLI |
| Gemini / Antigravity | `~/.gemini/antigravity-cli/history.jsonl` | browser + CLI |
| Gemini / Antigravity | `~/.gemini/antigravity/conversation_summaries.db` (SQLite) | CLI only |
| OpenCode | `~/.local/share/opencode/opencode.db` (SQLite) | CLI only |

SQLite is the reason the CLI exists: browsers cannot open SQLite files without shipping a WASM build, and the CLI also lets you aggregate machines you cannot browse from.

## Quick start

```bash
git clone https://github.com/harishkotra/agents-recap
cd agents-recap
npm install
npm run dev          # http://localhost:5173
```

Then in the app:

- **Open my traces** - pick your home folder (Chrome/Edge use the File System Access API; Safari/Firefox get a folder input).
- **Drag & drop** your `.claude` / `.codex` / `.continue` folders anywhere on the page.
- **Try the demo** - deterministic synthetic data, no files needed.

Production build:

```bash
npm run build        # tsc -b && vite build -> dist/
npm run preview      # serve dist/ locally
```

Deploy `dist/` to Vercel (framework preset: Vite, output: `dist`) or any static host. No environment variables, no functions.

## The scanner (and multiple machines)

```bash
# scan this machine's home dir, write a bundle next to the app
npm run scan -- --out recap-bundle.json

# explicit machine name + merge into an existing bundle
node bin/scan.mjs --machine m4-macmini --out m4-macmini.json --merge

# scan a staging directory (e.g. traces rsynced from another machine)
node bin/scan.mjs --root ~/staging/mini-home --machine mini --out mini.json
```

Options: `--root` (repeatable, defaults to `$HOME`), `--out`, `--machine` (defaults to your ComputerName/hostname), `--merge`.

Then drag all bundles into the web app. Machines are tracked per session, so the cover reads `macbook · mac-mini · work-laptop` and the share card says "across 3 machines".

> Tip: the bundle contains only aggregates (counts, tokens, tool names, agent ids, extension-level file info). Review it before sharing it anywhere.

## Sharing & privacy

The last slide can **Copy share link**. The link looks like:

```
https://your-deploy.example/#r=zeJxNjk1OwzAUhK_yNOvXKnacOPGWCyDBpoqycBO3jZrExXH_hHoFOAALrsGt4AgoZcPqab6ZN5pXnGAEo2thkIf1cN28JG...
```

The payload is a tiny JSON summary, deflated and base64url-encoded into the **URL fragment**:

```js
// shared/share.mjs (abridged)
export function buildSharePayload(recap) {
  return {
    v: 1,
    id: Math.random().toString(36).slice(2, 10),   // makes every link unique
    r: [recap.range.start, recap.range.end],
    t: { s: sessions, m: messages, k: tokens, d: activeDays, st: streak },
    a: agents.map(a => [a.agent, a.sessions, pct(a.tokens)]),
    p: { t: persona.title, e: persona.emoji, s: persona.subtitle, x: persona.traits, b: persona.blurb },
    b: [biggestDay.day, biggestDay.sessions, biggestDay.tokens],
  };
}
```

Why a fragment? Browsers **never send the part after `#` to the server**. There is no database, no API, nothing to breach or leak - the link *is* the data. Opening it renders a read-only summary card. Paths, prompts, file names, session titles and machine names are excluded by construction, and the decoder treats the payload as hostile input (length caps, schema validation, string clamping).

The same principle covers the rest of the app: traces are read locally, parsed locally, and never leave the tab.

## How it works

### 1. One normalized session model

Every parser produces the same shape (`shared/model.mjs`), so downstream code never cares which agent it came from:

```js
{
  agent: 'codex',
  sessionId: '01a21d85-...',
  start: 1764259218521, end: 1764263418000,
  userMessages: 25, assistantMessages: 66,
  models: { 'gpt-6.2-sol': 66 },
  tokens: { input, output, cacheRead, cacheWrite, reasoning },
  tools: { exec: 358, wait: 103 },
  files: ['/Users/.../src/app.tsx'],   // only used for counts/languages
}
```

### 2. Parsers are line-oriented and forgiving

Agent logs are JSONL, schema-shifting and sometimes truncated. Each parser keeps what it recognizes and skips broken lines. Codex, for example, reports *cumulative* token usage - so the last `token_count` event wins instead of summing:

```js
// shared/parsers/codex.mjs (abridged)
if (row.type === 'event_msg' && p.type === 'token_count' && p.info?.total_token_usage) {
  const u = p.info.total_token_usage;
  const cached = u.cached_input_tokens || 0;
  s.tokens = {
    input: Math.max(0, u.input_tokens - cached),
    output: u.output_tokens,
    cacheRead: cached,
    cacheWrite: 0,
    reasoning: u.reasoning_output_tokens,
  };
}
```

Claude Code writes *subagent* transcripts as separate files that reuse the parent `sessionId`; the file-level merger in `parseClaudeFiles()` sums them back into one session.

### 3. Stats + persona

`computeRecap()` folds sessions into totals, per-agent/model/tool aggregates, a day map (for streaks and the heatmap), an hour histogram and superlatives. The persona is a priority-ordered rule list over those aggregates:

```js
if (nightShare >= 0.35 || busiestHour >= 22 || busiestHour < 5) push('night-owl');
if (agents.length >= 3) push('polyagent');
if (cacheRatio >= 0.7) push('cache-sage');
if (avgSessionMs >= 60 * 60e3) push('deep-diver');
// ...18 archetypes, compound title from the top two
```

### 4. The heatmap uses a log scale

One 1.4B-token day must not flatten every other day to black. Intensity is `log1p(tokens) / log1p(max)` with a floor for active days that have no token data:

```tsx
const level = (d) => (d.tokens > 0 ? Math.log1p(d.tokens) / Math.log1p(max) : d.sessions ? 0.22 : 0);
<span className="heat-cell" style={{ opacity: 0.18 + level(d) * 0.82 }} />
```

### 5. Share card export

The final card is a fixed 1080x1920 DOM node rendered off-screen. `html-to-image` serializes it to SVG, rasterizes it to PNG, and the result is either downloaded or handed to `navigator.share({ files })`.

## Project structure

```
agents-recap/
├── bin/
│   └── scan.mjs              # Node scanner -> recap-bundle.json
├── shared/                   # plain JS, runs in browser AND Node
│   ├── model.mjs             # normalized session model, agent metadata
│   ├── stats.mjs             # aggregates, streaks, heatmap data, persona engine
│   ├── share.mjs             # sanitized share payload + encode/decode
│   └── parsers/
│       ├── index.mjs         # path classification + dispatch
│       ├── claude.mjs  codex.mjs  gemini.mjs  continue.mjs
├── src/
│   ├── App.tsx               # phases: landing / recap / shared link
│   ├── components/
│   │   ├── Landing.tsx       # import screen
│   │   ├── Recap.tsx         # story deck (autoplay, segments, keyboard)
│   │   ├── cards.tsx         # the 10 slides
│   │   ├── ShareCard.tsx     # 1080x1920 export card
│   │   └── SharedPage.tsx    # read-only page for share links
│   ├── lib/                  # fs access, formatting, export, demo data, count-up
│   └── styles.css            # the whole design system
└── index.html
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm run lint` | oxlint |
| `npm run scan` | Run the CLI scanner |

## Contributing

1. **Fork** the repo and clone your fork.
2. `npm install && npm run dev`.
3. Create a branch: `git checkout -b feat/browser-sqlite`.
4. Make the change, then verify: `npm run build` must pass (it type-checks), and click through `?demo` plus a real import.
5. Open a PR with a short description and a screenshot/GIF for UI changes.

### Adding a new agent parser

The parser interface is intentionally tiny - add one file and register it:

```js
// shared/parsers/aider.mjs
import { emptyTokens } from '../model.mjs';

export function parseAiderFiles(files) {
  return files.map((f) => {
    const s = { agent: 'aider', sessionId: f.path, start: 0, end: 0,
      userMessages: 0, assistantMessages: 0, models: {}, tokens: emptyTokens(),
      tools: {}, files: [] };
    for (const line of f.text.split('\n')) {
      // ...recognize aider's format, fill in s...
    }
    return s;
  });
}
```

Then:

```js
// shared/parsers/index.mjs
import { parseAiderFiles } from './aider.mjs';

export function classifyPath(path) {
  // ...
  if (/\.aider\.chat\.history\.md$/i.test(path)) return 'aider';
}

// in parseTraceFiles(): sessions.push(...parseAiderFiles(buckets.aider));
```

Rules of the house:

- Never collect project paths, prompts, message bodies or machine names. Counts, model ids, tool names, timestamps and token usage only.
- Treat every trace line as untrusted: `try { JSON.parse } catch { continue }`.
- Keep the parser dependency-free and runnable in both Node and the browser.
- Add the source to the table in this README and to the CLI if it needs filesystem/sqlite access.

### Feature ideas

- In-browser SQLite parsing (`sql.js`) so OpenCode/Gemini work without the CLI
- Aider, Cursor, Windsurf, Copilot Chat parsers
- Date-range filter (this year vs all time) on the landing screen
- OG preview images for share links (edge function or pre-rendered)
- Optional short share IDs backed by KV - explicit opt-in, sanitized payload only
- Video export of the deck (canvas capture → WebM)
- Themes / light mode, i18n
- Vitest coverage for parsers and the persona engine
- A GitHub Action that builds and deploys the demo to Pages

## Privacy notes

- The web app never uploads anything: all parsing and rendering is client-side.
- The scanner runs locally and writes only the bundle file you ask for.
- Bundles contain aggregates (counts, tokens, models, tool names) - not prompts and not source code. Edited-file paths are included today and used only for "files touched" and language counts; they are never displayed as paths.
- Share links contain a sanitized summary in the URL fragment, which is never transmitted to a server.
- Don't commit `.remote/`, `local-bundles/`, `recap-bundle.json` or drafts - `.gitignore` already covers them.
