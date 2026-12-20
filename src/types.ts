export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
}

export interface AgentSession {
  agent: string;
  sessionId: string;
  title?: string;
  start: number;
  end: number;
  userMessages: number;
  assistantMessages: number;
  models: Record<string, number>;
  tokens: TokenUsage;
  tools: Record<string, number>;
  files: string[];
  machine?: string;
}

export interface AgentStat {
  agent: string;
  sessions: number;
  messages: number;
  tokens: number;
}

export interface ModelStat {
  model: string;
  messages: number;
  agents: string[];
}

export interface Persona {
  id: string;
  title: string;
  emoji: string;
  blurb: string;
  subtitle: string;
  traits: string[];
}

export interface Recap {
  range: { start: number | null; end: number | null; days: number };
  totals: {
    sessions: number;
    messages: number;
    userMessages: number;
    assistantMessages: number;
    tokens: TokenUsage;
    tokensTotal: number;
    toolCalls: number;
    activeDays: number;
    bestStreak: number;
    filesTouched: number;
  };
  agents: AgentStat[];
  models: ModelStat[];
  tools: { tool: string; count: number }[];
  languages: { ext: string; language: string; count: number }[];
  days: { day: string; sessions: number; tokens: number; messages: number }[];
  busiestDay: { day: string; sessions: number; tokens: number; messages: number } | null;
  busiestHour: number;
  hourHist: number[];
  longestSession: { duration: number; agent: string; day: string } | null;
  cacheRatio: number;
  nightShare: number;
  weekendShare: number;
  avgSessionMs: number;
  topModelShare: number;
  machines: string[];
  persona: Persona;
}

export interface TraceFile {
  path: string;
  text: string;
  mtime?: number;
}

/** Sanitized summary embedded in a share link (see shared/share.mjs). */
export interface SharePayload {
  v: number;
  id: string;
  r: [number, number];
  t: { s: number; m: number; k: number; d: number; st: number };
  a: [string, number, number][];
  p: { t: string; e: string; s: string; x: string[]; b: string };
  b: [string, number, number] | null;
}
