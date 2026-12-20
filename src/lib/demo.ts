import type { AgentSession } from '../types';

/** Deterministic PRNG so the demo looks the same every time. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AGENTS: { agent: string; w: number; models: string[]; tools: Record<string, [number, number]> }[] = [
  {
    agent: 'claude',
    w: 0.42,
    models: ['claude-sonnet-5', 'claude-opus-4-8', 'claude-haiku-4-5'],
    tools: { Read: [10, 30], Edit: [6, 20], Bash: [4, 14], Grep: [2, 9], Write: [1, 5], Glob: [1, 4] },
  },
  { agent: 'codex', w: 0.3, models: ['gpt-6.2-sol'], tools: { exec: [3, 12], wait: [0, 3] } },
  { agent: 'opencode', w: 0.16, models: ['qwen-4-coder', 'subq-savant-1.4'], tools: { read: [3, 9], edit: [2, 7], bash: [1, 5] } },
  { agent: 'gemini', w: 0.12, models: ['gemini-3-pro'], tools: { search: [1, 4], code: [1, 3] } },
];

const EXTENSIONS = ['ts', 'tsx', 'py', 'rs', 'sol', 'md', 'go', 'swift', 'css'];

export function demoBundles() {
  const rnd = mulberry32(20261219);
  const machines = ['macbook-m1pro', 'm4-macmini', 's24-ultra'];
  const sessions: AgentSession[] = [];
  const end = Date.now();
  const days = 420;

  for (let d = 0; d < days; d++) {
    const day = end - d * 86400000;
    const dow = new Date(day).getDay();
    const weekendBias = dow === 0 || dow === 6 ? 0.55 : 1;
    const n = Math.floor(rnd() * 3 * weekendBias + (rnd() < 0.5 ? 1 : 0));
    for (let k = 0; k < n; k++) {
      const roll = rnd();
      let acc = 0;
      const a = AGENTS.find((x) => (acc += x.w) >= roll) || AGENTS[0];
      // evening-heavy hours
      const hourPool = [9, 10, 11, 13, 14, 15, 16, 17, 20, 21, 22, 23, 0, 1];
      const hour = hourPool[Math.floor(rnd() * hourPool.length)];
      const start = day - (new Date(day).getHours() - hour) * 3600000 + Math.floor(rnd() * 3000000);
      const dur = Math.floor((20 + rnd() * 150) * 60000);
      const cacheRead = Math.floor((20000 + rnd() * rnd() * 2500000) / 1000) * 1000;
      const input = Math.floor(cacheRead * (0.01 + rnd() * 0.03));
      const output = Math.floor(400 + rnd() * rnd() * 24000);
      const tools: Record<string, number> = {};
      for (const [name, [lo, hi]] of Object.entries(a.tools)) {
        const c = lo + Math.floor(rnd() * (hi - lo + 1));
        if (c > 0) tools[name] = c;
      }
      const files = Array.from({ length: Math.floor(rnd() * 4) }, (_, i) => {
        const ext = EXTENSIONS[Math.floor(rnd() * EXTENSIONS.length)];
        return `/Users/you/experiments/x/src/file${i}.${ext}`;
      });
      sessions.push({
        agent: a.agent,
        sessionId: `demo-${d}-${k}`,
        start,
        end: start + dur,
        userMessages: 3 + Math.floor(rnd() * 25),
        assistantMessages: 8 + Math.floor(rnd() * 60),
        models: { [a.models[Math.floor(rnd() * a.models.length)]]: 1 },
        tokens: { input, output, cacheRead, cacheWrite: Math.floor(input * 0.3), reasoning: Math.floor(output * 0.2) },
        tools,
        files,
        machine: machines[Math.floor(rnd() * machines.length)],
      });
    }
  }

  return [
    {
      format: 'agent-recap-bundle',
      version: 1,
      machine: 'demo-fleet',
      sessions,
    },
  ];
}
