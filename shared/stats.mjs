/**
 * Recap statistics computed from normalized AgentSessions.
 * Pure JS: shared by the web app and the CLI.
 */
import { AGENTS } from './model.mjs';

export const dayKey = (ms) => {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const tokenSum = (t) => (t.input || 0) + (t.output || 0) + (t.cacheRead || 0) + (t.cacheWrite || 0);

const EXT_LANG = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', rs: 'Rust', go: 'Go', sol: 'Solidity', java: 'Java', kt: 'Kotlin', swift: 'Swift',
  c: 'C', h: 'C', cpp: 'C++', hpp: 'C++', cs: 'C#', rb: 'Ruby', php: 'PHP', ex: 'Elixir', exs: 'Elixir',
  md: 'Markdown', mdx: 'Markdown', json: 'JSON', yml: 'YAML', yaml: 'YAML', toml: 'TOML', sql: 'SQL',
  css: 'CSS', scss: 'CSS', html: 'HTML', sh: 'Shell', zsh: 'Shell', bash: 'Shell', vue: 'Vue', svelte: 'Svelte',
};

/**
 * @param {import('./model.mjs').AgentSession[]} sessions
 */
export function computeRecap(sessions) {
  const clean = sessions.filter((s) => s && s.agent);

  const totals = {
    sessions: clean.length,
    messages: 0,
    userMessages: 0,
    assistantMessages: 0,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
    toolCalls: 0,
  };
  const byAgent = new Map();
  const byModel = new Map();
  const byTool = new Map();
  const byDay = new Map(); // day -> {sessions, tokens, messages}
  const hourHist = new Array(24).fill(0);
  const machines = new Set();
  const fileSet = new Set();
  const extCount = new Map();
  let first = Infinity;
  let last = -Infinity;
  let longest = null;
  let durSum = 0;
  let durN = 0;
  let weekend = 0;
  let dated = 0;

  for (const s of clean) {
    const tok = tokenSum(s.tokens);
    const msgs = (s.userMessages || 0) + (s.assistantMessages || 0);
    totals.messages += msgs;
    totals.userMessages += s.userMessages || 0;
    totals.assistantMessages += s.assistantMessages || 0;
    for (const k of Object.keys(totals.tokens)) totals.tokens[k] += (s.tokens && s.tokens[k]) || 0;
    totals.toolCalls += Object.values(s.tools || {}).reduce((a, b) => a + b, 0);

    const a = byAgent.get(s.agent) || { agent: s.agent, sessions: 0, messages: 0, tokens: 0 };
    a.sessions++;
    a.messages += msgs;
    a.tokens += tok;
    byAgent.set(s.agent, a);

    for (const [m, n] of Object.entries(s.models || {})) {
      const cur = byModel.get(m) || { model: m, messages: 0, agents: new Set() };
      cur.messages += n;
      cur.agents.add(s.agent);
      byModel.set(m, cur);
    }
    for (const [name, n] of Object.entries(s.tools || {})) {
      const cur = byTool.get(name) || { tool: name, count: 0 };
      cur.count += n;
      byTool.set(name, cur);
    }
    if (s.machine) machines.add(s.machine);
    for (const f of s.files || []) {
      fileSet.add(f);
      const m = String(f).match(/\.([a-z0-9]+)$/i);
      if (m) extCount.set(m[1].toLowerCase(), (extCount.get(m[1].toLowerCase()) || 0) + 1);
    }
    if (s.start) {
      first = Math.min(first, s.start);
      const end = Math.max(s.end || 0, s.start);
      last = Math.max(last, end);
      hourHist[new Date(s.start).getHours()] += Math.max(1, msgs);
      const key = dayKey(s.start);
      const d = byDay.get(key) || { day: key, sessions: 0, tokens: 0, messages: 0 };
      d.sessions++;
      d.tokens += tok;
      d.messages += msgs;
      byDay.set(key, d);
      const dur = end - s.start;
      durSum += dur;
      durN++;
      dated++;
      const dow = new Date(s.start).getDay();
      if (dow === 0 || dow === 6) weekend++;
      if (!longest || dur > longest.duration) longest = { duration: dur, agent: s.agent, day: key };
    }
  }

  // Streaks over active days.
  const days = [...byDay.keys()].sort();
  let streak = 0;
  let bestStreak = 0;
  let prev = null;
  for (const d of days) {
    const cur = Date.parse(d + 'T00:00:00');
    streak = prev && cur - prev === 86400000 ? streak + 1 : 1;
    bestStreak = Math.max(bestStreak, streak);
    prev = cur;
  }

  const busiestDay = [...byDay.values()].sort((a, b) => b.tokens - a.tokens || b.sessions - a.sessions)[0] || null;
  const busiestHour = hourHist.indexOf(Math.max(...hourHist));

  const agentList = [...byAgent.values()].sort((a, b) => b.tokens - a.tokens || b.sessions - a.sessions);
  const modelList = [...byModel.values()]
    .map((m) => ({ model: m.model, messages: m.messages, agents: [...m.agents] }))
    .sort((a, b) => b.messages - a.messages);
  const toolList = [...byTool.values()].sort((a, b) => b.count - a.count);

  const languages = [...extCount.entries()]
    .map(([ext, count]) => ({ ext, language: EXT_LANG[ext] || ext.toUpperCase(), count }))
    .sort((a, b) => b.count - a.count);

  const totalTok = tokenSum(totals.tokens);
  const cacheHits = totals.tokens.cacheRead;
  const cacheRatio = totalTok ? cacheHits / totalTok : 0;
  const nightShare = (() => {
    const night = hourHist.slice(22).concat(hourHist.slice(0, 5)).reduce((a, b) => a + b, 0);
    const all = hourHist.reduce((a, b) => a + b, 0);
    return all ? night / all : 0;
  })();

  const recap = {
    range: {
      start: Number.isFinite(first) ? first : null,
      end: Number.isFinite(last) ? last : null,
      days: days.length ? Math.round((Date.parse(days.at(-1)) - Date.parse(days[0])) / 86400000) + 1 : 0,
    },
    totals: {
      ...totals,
      tokensTotal: totalTok,
      activeDays: days.length,
      bestStreak,
      filesTouched: fileSet.size,
      toolCalls: totals.toolCalls,
    },
    agents: agentList,
    models: modelList,
    tools: toolList,
    languages,
    days: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)),
    busiestDay,
    busiestHour,
    hourHist,
    longestSession: longest,
    cacheRatio,
    nightShare,
    weekendShare: dated ? weekend / dated : 0,
    avgSessionMs: durN ? durSum / durN : 0,
    topModelShare: modelList.length && totals.messages ? modelList[0].messages / totals.messages : 0,
    machines: [...machines],
    persona: null,
  };
  recap.persona = derivePersona(recap);
  return recap;
}

/** Deterministic-ish persona derived from behavior. */
function derivePersona(r) {
  const t = r.totals;
  const topAgent = r.agents[0];
  const agentCount = r.agents.length;
  const traits = [];
  const push = (id) => {
    if (!traits.includes(id)) traits.push(id);
  };

  if (r.nightShare >= 0.35 || r.busiestHour >= 22 || r.busiestHour < 5) push('night-owl');
  if (agentCount >= 3) push('polyagent');
  if (topAgent && topAgent.sessions / Math.max(1, t.sessions) >= 0.8) push('loyalist');
  if (r.cacheRatio >= 0.7) push('cache-sage');
  if (r.longestSession && r.longestSession.duration >= 3 * 3600e3) push('marathoner');
  if (r.avgSessionMs >= 60 * 60e3) push('deep-diver');
  else if (r.avgSessionMs > 0 && r.avgSessionMs <= 20 * 60e3) push('sprinter');
  if (t.toolCalls / Math.max(1, t.messages) >= 1.2) push('toolsmith');
  if (r.weekendShare >= 0.35) push('weekend-warrior');
  if (r.busiestHour >= 5 && r.busiestHour <= 9) push('early-bird');
  if (t.tokensTotal >= 1e9) push('token-whale');
  else if (t.tokensTotal >= 1e8) push('heavy-hitter');
  if (r.models.length >= 5) push('model-explorer');
  if (r.topModelShare >= 0.7) push('creature-of-habit');
  if (t.messages / Math.max(1, t.sessions) >= 30) push('chatty');
  if (t.bestStreak >= 14) push('streak-keeper');
  if (t.sessions / Math.max(1, t.activeDays) >= 3) push('multi-threader');
  if (!traits.length) push('steady-builder');

  const PERSONAS = {
    'night-owl': { title: 'The Night Owl', emoji: '🦉', blurb: 'Your best agent hours happen when the rest of the world is asleep.' },
    polyagent: { title: 'The Polyagent', emoji: '🎛️', blurb: 'You never met an agent you did not try. Your workflow is an ensemble cast.' },
    loyalist: { title: 'The Loyalist', emoji: '🏰', blurb: 'One agent, endless sessions. You picked a weapon and mastered it.' },
    'cache-sage': { title: 'The Cache Sage', emoji: '🧠', blurb: 'Most of what you send is already known. Efficient, repeatable, cheap.' },
    marathoner: { title: 'The Marathoner', emoji: '🏃', blurb: 'Your sessions do not end, they evolve — one of them ran for hours.' },
    'deep-diver': { title: 'The Deep Diver', emoji: '🤿', blurb: 'You give every problem a long, uninterrupted stretch of attention.' },
    sprinter: { title: 'The Sprinter', emoji: '⚡', blurb: 'Short bursts, many of them. In and out before the context gets cold.' },
    toolsmith: { title: 'The Toolsmith', emoji: '🔨', blurb: 'You drive agents through tools more than chat. Read, edit, run, repeat.' },
    'weekend-warrior': { title: 'The Weekend Warrior', emoji: '🎒', blurb: 'Saturday and Sunday are when your best ideas get shipped.' },
    'early-bird': { title: 'The Early Bird', emoji: '🌅', blurb: 'Your agents warm up before your coffee does.' },
    'token-whale': { title: 'The Token Whale', emoji: '🐋', blurb: 'You have processed an ocean of context. Nothing scares you.' },
    'heavy-hitter': { title: 'The Heavy Hitter', emoji: '🐘', blurb: 'Hundreds of millions of tokens in, and you are just warming up.' },
    'model-explorer': { title: 'The Model Explorer', emoji: '🧭', blurb: 'A new model drops, you are already running it on something real.' },
    'creature-of-habit': { title: 'The Creature of Habit', emoji: '🔁', blurb: 'One model, over and over. You know exactly what works.' },
    chatty: { title: 'The Chatty One', emoji: '💬', blurb: 'Long conversations, fully explored. You type more than most people read.' },
    'streak-keeper': { title: 'The Streak Keeper', emoji: '🔥', blurb: 'Two weeks straight is nothing to you. Showing up is the whole trick.' },
    'multi-threader': { title: 'The Multi-threader', emoji: '🧵', blurb: 'Several sessions a day, every day. Parallel is your default mode.' },
    'steady-builder': { title: 'The Steady Builder', emoji: '🧱', blurb: 'Consistent, deliberate, always shipping. The quiet backbone of the agent era.' },
  };

  const primary = PERSONAS[traits[0]] || PERSONAS['steady-builder'];
  const secondary = traits[1] ? PERSONAS[traits[1]] : null;
  return {
    id: traits[0],
    title: primary.title,
    emoji: primary.emoji,
    blurb: primary.blurb,
    subtitle: secondary ? `with a streak of ${secondary.title.replace(/^The /, '')}` : '',
    traits,
  };
}

/** Merge bundles from several machines. */
export function mergeBundles(bundles) {
  const sessions = [];
  const machines = [];
  for (const b of bundles) {
    if (!b || !Array.isArray(b.sessions)) continue;
    const machine = b.machine || 'unknown';
    machines.push(machine);
    for (const s of b.sessions) sessions.push({ ...s, machine: s.machine || machine });
  }
  return { sessions, machines: [...new Set(machines)] };
}

export { AGENTS };
