# agent-recap

Your year in agents: a Spotify-Wrapped-style recap generated from the AI coding
agent traces already on your machine. Everything runs locally, nothing is uploaded.

## Quick start

```bash
npm install
npm run dev          # web app at http://localhost:5173
```

Then open the app and either **Open my traces** (pick your home folder) or drop
your `.claude` / `.codex` / `.continue` folders onto the page.

## What it reads

| Source | Where | How |
| --- | --- | --- |
| Claude Code | `~/.claude/projects/**/*.jsonl` | sessions, messages, models, tokens, tools, edited files |
| Codex | `~/.codex/sessions/**/rollout-*.jsonl` | sessions, models, tokens (cumulative), tools |
| OpenCode | `~/.local/share/opencode/opencode.db` | sessions, models, tokens, tools, edited files (SQLite) |
| Gemini / Antigravity | `~/.gemini/antigravity-cli/history.jsonl`, `~/.gemini/antigravity/conversation_summaries.db` | conversations, steps, workspace |
| Continue | `~/.continue/sessions/*.json` | sessions, messages |
| Recap bundles | `recap-bundle.json` | produced by the scanner, import & merge many |

The web app parses JSONL/JSON directly in the browser. SQLite stores are read by
the CLI scanner (Node), because browsers can't open SQLite files.

## Multiple machines

`bin/scan.mjs` walks a home directory and writes a portable bundle:

```bash
npm run scan -- --out recap-bundle.json
# or point it somewhere else / name the machine explicitly:
node bin/scan.mjs --root ~ --machine m4-macmini --out m4-macmini.json --merge
```

Run it on every machine (over SSH, or just copy it over), then drag all the
`*.json` bundles into the web app. Bundles are merged by machine, and the recap
shows how many machines it spans. The scanner needs no dependencies.

## The recap

Ten animated slides: the tally, your agent ensemble, model mix,
tokens processed, activity heatmap, toolbelt, personal bests, your agent persona,
and a 1080×1920 share card you can export as PNG (or share with the native share
sheet).

## Privacy

- The web app never uploads anything: all parsing and rendering happens in your browser.
- The scanner runs locally and only writes the bundle file you ask for.
- Bundles contain aggregate metadata (counts, tokens, tool names, models) and
  edited file paths – not prompts or source code. Review a bundle before sharing it.

## Project layout

```
bin/scan.mjs              Node scanner → recap-bundle.json
shared/                   parsers + stats, shared by CLI and web app (plain JS)
src/components/           landing, recap deck, slides, share card
src/lib/                  file access, export, formatting, demo data
```

## Sharing

The last slide can create a share link. The link carries a tiny, sanitized summary
(totals, agent mix, persona, date range) in the URL fragment (`#r=...`). Fragments
are never sent to the server, so nothing is stored anywhere and there is no
database of recaps to leak. Project paths, prompts, file names, session titles
and machine names are never included. Anyone with the link sees a read-only
summary card - never your traces.
