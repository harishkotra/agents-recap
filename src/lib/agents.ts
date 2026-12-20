import { AGENTS as RAW } from '../../shared/model.mjs';

export interface AgentMeta {
  label: string;
  short: string;
  color: string;
  glyph: string;
}

const META = RAW as Record<string, AgentMeta>;

export function agentMeta(id: string): AgentMeta {
  return (
    META[id] ?? {
      label: id,
      short: id.slice(0, 2).toUpperCase(),
      color: '#9ca3af',
      glyph: '•',
    }
  );
}
