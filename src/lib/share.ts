import type { Recap, SharePayload } from '../types';

/**
 * Rebuild a Recap-shaped object (just enough for the ShareCard) from a share link.
 * No paths, titles or machine names exist in the payload by construction.
 */
export function inflateShare(p: SharePayload): Recap {
  const tokenTotal = Math.max(0, p.t.k);
  return {
    range: { start: p.r[0] || null, end: p.r[1] || null, days: 0 },
    totals: {
      sessions: p.t.s,
      messages: p.t.m,
      userMessages: 0,
      assistantMessages: 0,
      tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
      tokensTotal: tokenTotal,
      toolCalls: 0,
      activeDays: p.t.d,
      bestStreak: p.t.st,
      filesTouched: 0,
    },
    agents: p.a.map(([agent, sessions, pct]) => ({
      agent,
      sessions,
      messages: 0,
      tokens: tokenTotal ? Math.round((pct / 100) * tokenTotal) : pct,
    })),
    models: [],
    tools: [],
    languages: [],
    days: [],
    busiestDay: p.b ? { day: p.b[0], sessions: p.b[1], tokens: p.b[2] || 0, messages: 0 } : null,
    busiestHour: 0,
    hourHist: [],
    longestSession: null,
    cacheRatio: 0,
    nightShare: 0,
    weekendShare: 0,
    avgSessionMs: 0,
    topModelShare: 0,
    machines: [],
    persona: {
      id: 'shared',
      title: p.p.t,
      emoji: p.p.e,
      blurb: p.p.b,
      subtitle: p.p.s,
      traits: p.p.x,
    },
  };
}
