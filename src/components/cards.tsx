import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Recap } from '../types';
import { agentMeta } from '../lib/agents';
import { compact, dateRange, dayLabel, duration, full, hourLabel } from '../lib/format';
import { useCountUp } from '../lib/useCountUp';
import { capturePng, shareOrDownload, downloadBlob } from '../lib/exportImage';
import { buildSharePayload, encodePayload } from '../../shared/share.mjs';
import { ShareCard } from './ShareCard';

const fmtFull = (n: number) => full(n);
const fmtCompact = (n: number) => compact(n);

function Big({ value, fmt = fmtFull, className = '' }: { value: number; fmt?: (n: number) => string; className?: string }) {
  const v = useCountUp(value);
  return <span className={`big-num ${className}`}>{fmt(v)}</span>;
}

function Stat({ label, value, fmt }: { label: string; value: number; fmt?: (n: number) => string }) {
  const v = useCountUp(value, 1200, 260);
  return (
    <div className="stat">
      <span className="stat-n">{(fmt || fmtFull)(v)}</span>
      <span className="stat-l">{label}</span>
    </div>
  );
}

/* ---------------------------------- 01 cover ---------------------------------- */

export function CoverSlide({ recap }: { recap: Recap }) {
  const { totals, agents, machines } = recap;
  return (
    <div className="slide slide-center cover">
      <p className="kicker">AGENT RECAP</p>
      <h1 className="cover-title">
        Your year
        <br />
        in <em>agents</em>
      </h1>
      <p className="cover-range">{dateRange(recap.range.start, recap.range.end)}</p>
      <div className="chips">
        <span>{totals.activeDays} active days</span>
        <span>{agents.length} agents</span>
        {machines.length > 1 ? <span>{machines.length} machines</span> : <span>{compact(totals.messages)} messages</span>}
      </div>
      {machines.length > 1 && <p className="cover-machines">{machines.join(' · ')}</p>}
    </div>
  );
}

/* ---------------------------------- 02 tally ---------------------------------- */

export function TotalsSlide({ recap }: { recap: Recap }) {
  const { totals } = recap;
  return (
    <div className="slide">
      <p className="kicker">THE TALLY</p>
      <div className="hero-line">
        <Big value={totals.sessions} />
        <span className="hero-unit">sessions</span>
      </div>
      <p className="lede">with your agents.</p>
      <div className="stat-grid">
        <Stat label="messages" value={totals.messages} />
        <Stat label="tokens processed" value={totals.tokensTotal} fmt={fmtCompact} />
        <Stat label="active days" value={totals.activeDays} />
        <Stat label="tool calls" value={totals.toolCalls} />
      </div>
    </div>
  );
}

/* ---------------------------------- 03 agents --------------------------------- */

export function AgentsSlide({ recap }: { recap: Recap }) {
  const { agents, totals } = recap;
  const max = agents[0]?.tokens || 1;
  return (
    <div className="slide">
      <p className="kicker">YOUR ENSEMBLE</p>
      <h2 className="h2">
        {agents.length} agent{agents.length === 1 ? '' : 's'} on rotation.
      </h2>
      <div className="agent-list">
        {agents.map((a, i) => {
          const meta = agentMeta(a.agent);
          return (
            <div className="agent-row" key={a.agent} style={{ animationDelay: `${i * 90}ms` }}>
              <span className="agent-badge" style={{ background: meta.color }}>
                {meta.glyph}
              </span>
              <span className="agent-name">{meta.label}</span>
              <span className="agent-bar">
                <span style={{ width: `${Math.max(3, (a.tokens / max) * 100)}%`, background: meta.color }} />
              </span>
              <span className="agent-pct">{Math.round((a.tokens / Math.max(1, totals.tokensTotal)) * 100)}%</span>
            </div>
          );
        })}
      </div>
      {agents[0] && (
        <p className="footnote">
          {agentMeta(agents[0].agent).label} processed the most tokens across {agents[0].sessions} sessions.
        </p>
      )}
    </div>
  );
}

/* ---------------------------------- 04 models --------------------------------- */

export function ModelsSlide({ recap }: { recap: Recap }) {
  const models = recap.models.slice(0, 5);
  const top = models[0];
  const max = top?.messages || 1;
  return (
    <div className="slide">
      <p className="kicker">MODEL MIX</p>
      <h2 className="h2">You ran the whole roster.</h2>
      <p className="model-top">{top?.model}</p>
      <div className="model-list">
        {models.map((m, i) => (
          <div className="model-row" key={m.model} style={{ animationDelay: `${i * 80}ms` }}>
            <span className="model-name">{m.model}</span>
            <span className="model-bar">
              <span style={{ width: `${Math.max(4, (m.messages / max) * 100)}%` }} />
            </span>
          </div>
        ))}
      </div>
      <p className="footnote">across {recap.totals.messages.toLocaleString('en-US')} messages</p>
    </div>
  );
}

/* ---------------------------------- 06 tokens --------------------------------- */

export function TokensSlide({ recap }: { recap: Recap }) {
  const t = recap.totals.tokens;
  const total = recap.totals.tokensTotal || 1;
  const parts = [
    { key: 'cacheRead', label: 'context re-read', value: t.cacheRead, cls: 'p-cache' },
    { key: 'input', label: 'fresh input', value: t.input, cls: 'p-in' },
    { key: 'output', label: 'written out', value: t.output, cls: 'p-out' },
    { key: 'cacheWrite', label: 'cache writes', value: t.cacheWrite, cls: 'p-cw' },
  ].filter((p) => p.value > 0);
  return (
    <div className="slide">
      <p className="kicker">TOKENS PROCESSED</p>
      <div className="hero-line">
        <Big value={recap.totals.tokensTotal} fmt={fmtCompact} />
      </div>
      <p className="lede">tokens of context across every call.</p>
      <div className="stack">
        {parts.map((p) => (
          <span key={p.key} className={p.cls} style={{ flexGrow: Math.max(p.value / total, 0.01) }} />
        ))}
      </div>
      <ul className="legend">
        {parts.map((p) => (
          <li key={p.key}>
            <i className={p.cls} /> {p.label}
            <b>{compact(p.value)}</b>
          </li>
        ))}
      </ul>
      <p className="footnote">
        ≈ {Math.max(1, Math.round(recap.totals.tokensTotal / 100000))} novels of context. Agents re-read a lot of
        history; caches make it cheap.
      </p>
    </div>
  );
}

/* --------------------------------- 07 activity -------------------------------- */

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function buildWeeks(days: Recap['days']) {
  if (!days.length) return [];
  const byKey = new Map(days.map((d) => [d.day, d]));
  const first = new Date(days[0].day + 'T00:00:00');
  const last = new Date(days[days.length - 1].day + 'T00:00:00');
  const cur = new Date(first);
  cur.setDate(cur.getDate() - cur.getDay());
  const weeks: ({ day: string; tokens: number; sessions?: number } | null)[][] = [];
  while (cur <= last) {
    const week: ({ day: string; tokens: number } | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const d = byKey.get(localDay(cur));
      week.push(cur <= last ? d ?? { day: localDay(cur), tokens: 0 } : null);
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

export function ActivitySlide({ recap }: { recap: Recap }) {
  const weeks = buildWeeks(recap.days);
  const max = Math.max(1, ...recap.days.map((d) => d.tokens));
  const heatRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = heatRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  // Log scale: one huge day should not flatten every other day into black.
  const level = (d: { tokens: number; sessions?: number }) => {
    if (d.tokens > 0) return Math.log1p(d.tokens) / Math.log1p(max);
    return d.sessions ? 0.22 : 0;
  };
  const peak = recap.busiestDay?.day;
  return (
    <div className="slide slide-wide">
      <p className="kicker">ACTIVITY</p>
      <h2 className="h2">
        {recap.busiestDay ? (
          <>
            Your biggest day was <span className="accent">{dayLabel(recap.busiestDay.day)}</span>.
          </>
        ) : (
          'Every day you showed up.'
        )}
      </h2>
      <div className="heatmap" ref={heatRef} aria-label="Activity by day">
        {weeks.map((week, wi) => (
          <div className="heat-col" key={wi}>
            {week.map(
              (d, di) =>
                d && (
                  <span
                    key={di}
                    className={`heat-cell ${peak === d.day ? 'is-peak' : ''}`}
                    style={{ opacity: d.tokens || d.sessions ? 0.18 + level(d) * 0.82 : 0.08 }}
                    title={d.tokens ? `${d.day} · ${compact(d.tokens)} tokens` : d.day}
                  />
                )
            )}
          </div>
        ))}
      </div>
      <div className="heat-legend" aria-hidden>
        <span>less</span>
        {[0.2, 0.4, 0.6, 0.85, 1].map((o) => (
          <i key={o} style={{ opacity: o }} />
        ))}
        <span>more</span>
      </div>
      <div className="mini-stats">
        <div>
          <b>{recap.totals.bestStreak}</b>
          <span>day streak 🔥</span>
        </div>
        <div>
          <b>{hourLabel(recap.busiestHour)}</b>
          <span>peak hour</span>
        </div>
        <div>
          <b>{compact(recap.busiestDay ? recap.busiestDay.tokens : 0)}</b>
          <span>tokens on the big day</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------- 08 tools ---------------------------------- */

export function ToolsSlide({ recap }: { recap: Recap }) {
  const tools = recap.tools.slice(0, 6);
  const max = tools[0]?.count || 1;
  const langs = recap.languages.slice(0, 4);
  return (
    <div className="slide">
      <p className="kicker">THE TOOLBELT</p>
      <h2 className="h2">{recap.totals.toolCalls.toLocaleString('en-US')} tool calls.</h2>
      <div className="tool-list">
        {tools.map((t, i) => (
          <div className="tool-row" key={t.tool} style={{ animationDelay: `${i * 70}ms` }}>
            <span className="tool-name">{t.tool}</span>
            <span className="tool-bar">
              <span style={{ width: `${Math.max(4, (t.count / max) * 100)}%` }} />
            </span>
            <span className="tool-n">{compact(t.count)}</span>
          </div>
        ))}
      </div>
      <div className="chips chips-left">
        <span>{recap.totals.filesTouched} files touched</span>
        {langs.map((l) => (
          <span key={l.ext}>
            {l.language} × {l.count}
          </span>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------- 09 records --------------------------------- */

export function RecordsSlide({ recap }: { recap: Recap }) {
  const ls = recap.longestSession;
  return (
    <div className="slide">
      <p className="kicker">PERSONAL BESTS</p>
      <h2 className="h2">A few records fell along the way.</h2>
      <div className="records">
        <div className="record">
          <span className="record-l">longest session</span>
          <span className="record-v">{ls ? duration(ls.duration) : '—'}</span>
          <span className="record-s">{ls ? agentMeta(ls.agent).label : ''}</span>
        </div>
        <div className="record">
          <span className="record-l">biggest day</span>
          <span className="record-v">{recap.busiestDay ? dayLabel(recap.busiestDay.day) : '—'}</span>
          <span className="record-s">{recap.busiestDay ? `${compact(recap.busiestDay.tokens)} tokens` : ''}</span>
        </div>
        <div className="record">
          <span className="record-l">from cache</span>
          <span className="record-v">{Math.round(recap.cacheRatio * 100)}%</span>
          <span className="record-s">of everything you processed</span>
        </div>
        <div className="record">
          <span className="record-l">after midnight</span>
          <span className="record-v">{Math.round(recap.nightShare * 100)}%</span>
          <span className="record-s">of your agent hours</span>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- 10 persona --------------------------------- */

const TRAIT_LABEL: Record<string, string> = {
  'night-owl': 'night owl',
  polyagent: 'polyagent',
  loyalist: 'loyalist',
  'cache-sage': 'cache sage',
  marathoner: 'marathoner',
  toolsmith: 'toolsmith',
  'serial-shipper': 'serial shipper',
  'token-whale': 'token whale',
  'early-bird': 'early bird',
  'steady-builder': 'steady builder',
};

export function PersonaSlide({ recap }: { recap: Recap }) {
  const p = recap.persona;
  // Scale the display type to the longest unbreakable word so it never overflows.
  const longestWord = Math.max(...p.title.split(/[\s-]+/).map((w) => w.length), 4);
  const titleSize = `min(88px, ${(92 / longestWord).toFixed(1)}vw)`;
  return (
    <div className="slide slide-center">
      <p className="kicker">YOUR AGENT PERSONA</p>
      <span className="persona-emoji">{p.emoji}</span>
      <p className="persona-you">YOU ARE</p>
      <h2 className="persona-title" style={{ fontSize: titleSize }}>
        {p.title}
      </h2>
      {p.subtitle && <p className="persona-sub">{p.subtitle}</p>}
      <p className="persona-blurb">{p.blurb}</p>
      <div className="chips chips-center">
        {p.traits.slice(0, 3).map((t) => (
          <span key={t}>{TRAIT_LABEL[t] || t}</span>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------- 11 share ---------------------------------- */

export function ShareSlide({ recap, onRestart }: { recap: Recap; onRestart: () => void }) {
  const exportRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('');
  const [link, setLink] = useState('');

  const capture = async () => {
    if (!exportRef.current) return null;
    setStatus('rendering…');
    try {
      return await capturePng(exportRef.current);
    } catch {
      setStatus('Could not render the card in this browser.');
      return null;
    }
  };

  const makeLink = async () => {
    const encoded = await encodePayload(buildSharePayload(recap));
    const url = `${window.location.origin}${window.location.pathname}#r=${encoded}`;
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setStatus('share link copied ✓');
    } catch {
      setStatus('share link ready below');
    }
    return url;
  };

  return (
    <div className="slide share-slide">
      <p className="kicker">THAT&apos;S A WRAP</p>
      <h2 className="h2">Your recap is ready.</h2>
      <div className="share-preview" aria-hidden>
        <div className="share-preview-inner">
          <ShareCard recap={recap} />
        </div>
      </div>
      <div className="share-actions">
        <button
          className="btn btn-primary"
          onClick={async () => {
            const blob = await capture();
            if (blob) {
              downloadBlob(blob, 'agent-recap.png');
              setStatus('saved ✓');
            }
          }}
        >
          Download PNG
        </button>
        <button className="btn btn-ghost" onClick={() => void makeLink()}>
          Copy share link
        </button>
        <button
          className="btn btn-ghost"
          onClick={async () => {
            const blob = await capture();
            if (blob) setStatus((await shareOrDownload(blob, 'agent-recap.png')) === 'shared' ? 'shared ✓' : 'saved ✓');
          }}
        >
          Share image
        </button>
        <button className="btn btn-link" onClick={onRestart}>
          Start over
        </button>
      </div>
      {link && (
        <div className="share-link">
          <code
            title={link}
            onClick={() => {
              void navigator.clipboard.writeText(link);
              setStatus('copied ✓');
            }}
          >
            {link}
          </code>
        </div>
      )}
      {status && <p className="share-status">{status}</p>}
      <p className="share-privacy">
        Share links contain only your totals, agent mix, persona and date range. Never prompts, file names, project
        paths or machine names. Nothing is stored on a server: the summary lives in the URL itself.
      </p>
      <div className="export-stage" aria-hidden>
        <ShareCard recap={recap} innerRef={exportRef} />
      </div>
    </div>
  );
}

/* --------------------------------- card list --------------------------------- */

export interface CardDef {
  key: string;
  accent: [string, string];
  duration: number;
  node: ReactNode;
}

export function buildCards(recap: Recap, onRestart: () => void): CardDef[] {
  return [
    { key: 'cover', accent: ['#ff6a3d', '#ffb86b'], duration: 5600, node: <CoverSlide recap={recap} /> },
    { key: 'totals', accent: ['#38bdf8', '#a78bfa'], duration: 6800, node: <TotalsSlide recap={recap} /> },
    { key: 'agents', accent: ['#f472b6', '#fb923c'], duration: 6800, node: <AgentsSlide recap={recap} /> },
    { key: 'models', accent: ['#facc15', '#fb7185'], duration: 6600, node: <ModelsSlide recap={recap} /> },
    { key: 'tokens', accent: ['#a78bfa', '#38bdf8'], duration: 7000, node: <TokensSlide recap={recap} /> },
    { key: 'activity', accent: ['#f472b6', '#facc15'], duration: 7000, node: <ActivitySlide recap={recap} /> },
    { key: 'tools', accent: ['#4ade80', '#a3e635'], duration: 6600, node: <ToolsSlide recap={recap} /> },
    { key: 'records', accent: ['#fb7185', '#fbbf24'], duration: 6800, node: <RecordsSlide recap={recap} /> },
    { key: 'persona', accent: ['#e879f9', '#818cf8'], duration: 7200, node: <PersonaSlide recap={recap} /> },
    { key: 'share', accent: ['#a1a1aa', '#e4e4e7'], duration: 0, node: <ShareSlide recap={recap} onRestart={onRestart} /> },
  ];
}
