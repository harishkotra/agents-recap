/**
 * Share links: a tiny, sanitized summary encoded into the URL fragment.
 * The fragment (#...) is never sent to the server, so nothing is stored.
 */
export const SHARE_VERSION = 1;
const MAX_LEN = 6000;
const MAX_STR = 80;

/**
 * What goes into a share link. Deliberately excludes project paths, prompts,
 * file names, session titles and machine names.
 * @param {any} recap
 */
export function buildSharePayload(recap) {
  const totalTok = Math.max(1, recap.totals.tokensTotal);
  return {
    v: SHARE_VERSION,
    id: Math.random().toString(36).slice(2, 10),
    r: [Math.round(recap.range.start || 0), Math.round(recap.range.end || 0)],
    t: {
      s: recap.totals.sessions,
      m: recap.totals.messages,
      k: recap.totals.tokensTotal,
      d: recap.totals.activeDays,
      st: recap.totals.bestStreak,
    },
    a: recap.agents.slice(0, 4).map((a) => [a.agent, a.sessions, Math.round((a.tokens / totalTok) * 100)]),
    p: {
      t: recap.persona.title,
      e: recap.persona.emoji,
      s: recap.persona.subtitle,
      x: recap.persona.traits.slice(0, 3),
      b: recap.persona.blurb,
    },
    b: recap.busiestDay
      ? [recap.busiestDay.day, recap.busiestDay.sessions, Math.round(recap.busiestDay.tokens)]
      : null,
  };
}

/* ---------------------------- encoding ---------------------------- */

function toB64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function inflate(bytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

/** @param {object} payload @returns {Promise<string>} */
export async function encodePayload(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const z = await deflate(bytes);
  return z ? 'z' + toB64url(z) : 'p' + toB64url(bytes);
}

/** @param {string} str @returns {Promise<object|null>} */
export async function decodePayload(str) {
  if (!str || str.length > MAX_LEN) return null;
  try {
    const flag = str[0];
    const body = str.slice(1);
    if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
    const bytes = fromB64url(body);
    const raw = flag === 'z' ? await inflate(bytes) : flag === 'p' ? bytes : null;
    if (!raw) return null;
    return sanitizePayload(JSON.parse(new TextDecoder().decode(raw)));
  } catch {
    return null;
  }
}

const str = (v, max = MAX_STR) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0);

/** Everything from a URL is hostile input: clamp and reshape it. */
export function sanitizePayload(obj) {
  if (!obj || obj.v !== SHARE_VERSION) return null;
  const t = obj.t || {};
  const p = obj.p || {};
  return {
    v: SHARE_VERSION,
    id: str(obj.id, 16),
    r: [num(obj.r?.[0]), num(obj.r?.[1])],
    t: { s: num(t.s), m: num(t.m), k: num(t.k), d: num(t.d), st: num(t.st) },
    a: Array.isArray(obj.a)
      ? obj.a.slice(0, 6).map((a) => [str(a?.[0], 24), num(a?.[1]), Math.min(100, num(a?.[2]))])
      : [],
    p: {
      t: str(p.t, 60),
      e: str(p.e, 8),
      s: str(p.s, 80),
      x: Array.isArray(p.x) ? p.x.slice(0, 4).map((x) => str(x, 24)) : [],
      b: str(p.b, 200),
    },
    b: Array.isArray(obj.b) ? [str(obj.b[0], 10), num(obj.b[1]), num(obj.b[2])] : null,
  };
}
