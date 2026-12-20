import type { Recap } from '../types';
import { agentMeta } from '../lib/agents';
import { compact, dateRange, dayLabel, full } from '../lib/format';

/** Fixed 1080×1920 card, used for PNG export and the in-app preview. */
export function ShareCard({ recap, innerRef }: { recap: Recap; innerRef?: React.Ref<HTMLDivElement> }) {
  const { totals, persona, agents, busiestDay, machines } = recap;
  const topAgents = agents.slice(0, 4);
  const maxAgent = topAgents[0]?.tokens || 1;
  return (
    <div className="share-card" ref={innerRef}>
      <div className="sc-glow" aria-hidden />
      <header className="sc-head">
        <span className="sc-mark">
          agent<span>recap</span>
        </span>
        <span className="sc-range">{dateRange(recap.range.start, recap.range.end)}</span>
      </header>

      <div className="sc-persona">
        <span className="sc-emoji">{persona.emoji}</span>
        <span className="sc-you">YOU ARE</span>
        <h1 className="sc-title">{persona.title}</h1>
      </div>

      <div className="sc-grid">
        <div className="sc-stat">
          <span className="sc-n">{full(totals.sessions)}</span>
          <span className="sc-l">sessions</span>
        </div>
        <div className="sc-stat">
          <span className="sc-n">{compact(totals.messages)}</span>
          <span className="sc-l">messages</span>
        </div>
        <div className="sc-stat">
          <span className="sc-n">{compact(totals.tokensTotal)}</span>
          <span className="sc-l">tokens processed</span>
        </div>
        <div className="sc-stat">
          <span className="sc-n">{full(totals.activeDays)}</span>
          <span className="sc-l">active days</span>
        </div>
      </div>

      <div className="sc-agents">
        {topAgents.map((a) => {
          const meta = agentMeta(a.agent);
          return (
            <div className="sc-agent" key={a.agent}>
              <span className="sc-agent-name">
                <i style={{ background: meta.color }}>{meta.glyph}</i>
                {meta.label}
              </span>
              <span className="sc-agent-bar">
                <span style={{ width: `${Math.max(4, (a.tokens / maxAgent) * 100)}%`, background: meta.color }} />
              </span>
              <span className="sc-agent-pct">{Math.round((a.tokens / Math.max(1, totals.tokensTotal)) * 100)}%</span>
            </div>
          );
        })}
      </div>

      <div className="sc-lines">
        <p>
          <span>biggest day</span>{' '}
          {busiestDay
            ? `${dayLabel(busiestDay.day)} · ${
                busiestDay.tokens
                  ? `${compact(busiestDay.tokens)} tokens`
                  : `${busiestDay.sessions} session${busiestDay.sessions === 1 ? '' : 's'}`
              }`
            : '—'}
        </p>
        <p>
          <span>best streak</span> {totals.bestStreak} days {totals.bestStreak >= 7 ? '🔥' : ''}
        </p>
        {machines.length > 1 && (
          <p>
            <span>across</span> {machines.length} machines
          </p>
        )}
      </div>

      <footer className="sc-foot">
        generated locally · nothing uploaded
        <span className="sc-foot-mark">◒</span>
      </footer>
    </div>
  );
}
