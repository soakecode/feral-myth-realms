import type { Mood } from './tale.js';
import INDEX from './voices.json';

/** A line as it was recorded: how long it is, where each sentence starts and ends, and what the mouth is at every fiftieth of a second, with how strongly. */
export interface Take { secs: number; cut: number[]; lips: Uint8Array; file: Uint8Array<ArrayBuffer> }

const HOME = 'realm/voces/', FILES = INDEX as unknown as Record<string, [string, string]>, WHERE = new Map<string, string>();
for (const pack in FILES) for (const k of FILES[pack][1].split(' ')) WHERE.set(k, pack);

/** What a line is called among the recordings. */
export function named(voice: string, text: string, mood?: Mood) { const s = `${voice}|${mood ?? ''}|${text}`; let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); }
/** Whether anybody ever recorded it. */
export const recorded = (key: string) => WHERE.has(key);

/** A handful of lines out of its file: a table first, then lips and sound one after another. */
export function unpack(d: ArrayBuffer): Map<string, Take> {
  const n = new DataView(d).getUint32(0, true), out = new Map<string, Take>(); let p = 4 + n;
  for (const [k, secs, cut, lips, file] of JSON.parse(new TextDecoder().decode(new Uint8Array(d, 4, n))) as Array<[string, number, number[], number, number]>) { out.set(k, { secs, cut, lips: new Uint8Array(d, p, lips), file: new Uint8Array(d, p + lips, file) }); p += lips + file; }
  return out;
}

/** The recordings, fetched by the handful when somebody is about to need them. Only the last few are kept ready to be heard. */
export class Reel {
  private readonly packs = new Map<string, Promise<void>>(); private readonly got = new Map<string, Take>(); private readonly ready = new Map<string, Promise<AudioBuffer | null>>(); /** Seconds of sound kept ready. */ private secs = 0;
  constructor(private readonly ctx: () => AudioContext | null) {}

  private bring(pack: string): Promise<void> {
    const known = this.packs.get(pack); if (known) return known;
    const p = fetch(HOME + FILES[pack][0]).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((d) => { for (const [k, t] of unpack(d)) this.got.set(k, t); }).catch(() => { this.packs.delete(pack); }); // it is asked for again next time
    this.packs.set(pack, p); return p;
  }
  /** Fetches whatever these lines need, ahead of time. */
  prepare(keys: Iterable<string>) { for (const k of keys) { const p = WHERE.get(k); if (p) void this.bring(p); } }
  /** The line, if it is already here. */
  at(key: string) { return this.got.get(key); }
  async want(key: string): Promise<Take | null> { const p = WHERE.get(key); if (!p) return null; if (!this.got.has(key)) await this.bring(p); return this.got.get(key) ?? null; }
  /** Its sound; null when this browser can make nothing of it. */
  sound(key: string, t: Take): Promise<AudioBuffer | null> {
    const known = this.ready.get(key); if (known) { this.ready.delete(key); this.ready.set(key, known); return known; } const c = this.ctx(); if (!c) return Promise.resolve(null);
    const p = c.decodeAudioData(t.file.slice().buffer).catch(() => c.decodeAudioData(caf(t.file))).catch(() => null); this.ready.set(key, p); this.secs += t.secs; for (const k of this.ready.keys()) { if (this.secs < 100 || k === key) break; this.ready.delete(k); this.secs -= this.got.get(k)?.secs ?? 0; } return p;
  }
}

/** The same sound in the only wrapping that older Safaris open: the packets are taken out of their pages and laid in a row. */
export function caf(ogg: Uint8Array): ArrayBuffer {
  const packets: Uint8Array[] = []; let rest: Uint8Array[] = [], p = 0;
  while (p + 27 <= ogg.length && ogg[p] === 79) { const n = ogg[p + 26]; let q = p + 27 + n, size = 0; for (let i = 0; i < n; i++) { const s = ogg[p + 27 + i]; size += s; if (s < 255) { const cut = ogg.subarray(q, q + size), all = rest.length ? join([...rest, cut]) : cut; packets.push(all); rest = []; q += size; size = 0; } } if (size) { rest.push(ogg.subarray(q, q + size)); q += size; } p = q; }
  const head = packets[0], skip = head[10] | (head[11] << 8), body = packets.slice(2), per = span(body[0]), sizes: number[] = []; for (const b of body) { const l = b.length; if (l > 127) sizes.push(128 | (l >> 7)); sizes.push(l & 127); }
  const bytes = body.reduce((s, b) => s + b.length, 0), out = new ArrayBuffer(8 + 12 + 32 + 12 + 12 + 12 + 24 + sizes.length + 12 + 4 + bytes), v = new DataView(out), o = new Uint8Array(out); let at = 0;
  const word = (s: string) => { for (const c of s) o[at++] = c.charCodeAt(0); }, chunk = (s: string, n: number) => { word(s); v.setUint32(at + 4, n); at += 8; }; word('caff'); v.setUint16(at, 1); at += 4;
  chunk('desc', 32); v.setFloat64(at, 48000); at += 8; word('opus'); at += 8; v.setUint32(at, per); v.setUint32(at + 4, 1); at += 12; chunk('chan', 12); v.setUint32(at, (100 << 16) | 1); at += 12;
  chunk('pakt', 24 + sizes.length); v.setUint32(at + 4, body.length); v.setUint32(at + 12, body.length * per - skip); v.setUint32(at + 16, skip); at += 24; o.set(sizes, at); at += sizes.length; chunk('data', 4 + bytes); at += 4; for (const b of body) { o.set(b, at); at += b.length; } return out;
}
const join = (l: Uint8Array[]) => { const o = new Uint8Array(l.reduce((s, b) => s + b.length, 0)); let p = 0; for (const b of l) { o.set(b, p); p += b.length; } return o; };
/** Samples in a packet, from its first byte. */
const span = (b: Uint8Array) => { const c = b[0] >> 3, one = c < 12 ? [480, 960, 1920, 2880][c & 3] : c < 16 ? [480, 960][c & 1] : [120, 240, 480, 960][c & 3], k = b[0] & 3; return one * (k === 0 ? 1 : k < 3 ? 2 : b[1] & 63); };

/** What the mouth does with each sound: open, stretched, round, closed, the lip under the teeth. Silence, five vowels, and the ways of closing in on a consonant. */
const MOUTH = [[0, 0, 0, 0, 0], [0.92, 0.14, 0, 0, 0], [0.52, 0.5, 0, 0, 0], [0.26, 0.78, 0, 0, 0], [0.58, 0, 0.7, 0, 0], [0.26, 0, 0.98, 0, 0], [0, 0, 0.06, 1, 0], [0.1, 0.1, 0, 0, 0.95], [0.26, 0.2, 0, 0, 0], [0.12, 0.42, 0, 0, 0], [0.36, 0.16, 0, 0, 0], [0.18, 0, 0.44, 0, 0], [0.28, 0.1, 0.14, 0, 0]];
/** Shapes the mouth `t` seconds into a recording: vowels are on their way before they are heard, and lips that close do close. False once it is over. */
export function shaped(lips: Uint8Array, t: number, out: Float32Array): boolean {
  const f = t * 50 + 1.6, i = Math.floor(f), u = f - i; out.fill(0); if (i >= lips.length + 2) return false; let shut = 0;
  for (let k = 0; k < 4; k++) { const b = lips[Math.max(0, i + k)]; if (b === undefined) continue; const m = MOUTH[b >> 4] ?? MOUTH[0], loud = Math.sqrt((b & 15) / 15), w = (k === 0 ? (1 - u) * 0.42 : k === 3 ? u * 0.18 : k === 1 ? 0.42 - 0.02 * u : 0.2 + 0.2 * u) / (1.04 - 0.06 * u), v = 0.35 + 0.65 * loud; out[0] += m[0] * w * loud; out[1] += m[1] * w * v; out[2] += m[2] * w * v; out[4] += m[4] * w; if (k < 2) shut = Math.max(shut, m[3]); }
  if (shut) { out[3] = shut; out[0] *= 0.12; out[1] *= 0.4; } return true;
}
