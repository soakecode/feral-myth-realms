import { MORE } from './sounds.js';

// ---- sound design -------------------------------------------------------------------------------------------------------
export type Fn = (t: number, i: number, s: S) => number;
export interface S { sr: number; dur: number; n: () => number; lp: (x: number, f: number, k?: number) => number; hp: (x: number, f: number, k?: number) => number; bp: (x: number, f: number, q: number, k?: number) => number; ph: (f: number, k?: number) => number; v: number; r: number[] }
const render = (sr: number, dur: number, f: Fn, v: number) => {
  const n = Math.floor(sr * dur), d = new Float32Array(n), L: number[] = [], H: number[] = [], B: Array<[number, number]> = [], P: number[] = []; const s: S = { sr, dur, v, r: Array.from({ length: 12 }, Math.random), n: () => Math.random() * 2 - 1, lp: (x, fr, k = 0) => (L[k] = (L[k] ?? 0) + (x - (L[k] ?? 0)) * Math.min(1, (6.283 * fr) / sr)), hp: (x, fr, k = 0) => { H[k] = (H[k] ?? 0) + (x - (H[k] ?? 0)) * Math.min(1, (6.283 * fr) / sr); return x - H[k]; }, bp: (x, fr, q, k = 0) => { const a = (B[k] ??= [0, 0]), w = Math.min(1, (6.283 * fr) / sr); a[0] += w * (x - a[0] / q - a[1]); a[1] += w * a[0]; return a[0]; }, ph: (fr, k = 0) => Math.sin((P[k] = (P[k] ?? 0) + (6.2832 * fr) / sr)) };
  let m = 0; for (let i = 0; i < n; i++) { const t = i / sr; let x = f(t, i, s); if (!Number.isFinite(x)) x = 0; x *= Math.min(1, (dur - t) * 60); d[i] = x; m = Math.max(m, Math.abs(x)); } if (m > 0) for (let i = 0; i < n; i++) d[i] = Math.tanh((d[i] / m) * 1.25) * 0.8; return d;
};
const E = Math.exp, env = (t: number, a: number, d: number) => Math.min(1, t / a) * E(-Math.max(0, t - a) / d), ring = (s: S, t: number, fs: number[], d: number) => fs.reduce((a, f, k) => a + s.ph(f * (1 + s.r[k] * 0.02), k) * E(-t / (d / (1 + k * 0.5))) * (1 / (1 + k * 0.4)), 0);
const chime = (notes: number[], gap: number, d: number): Fn => (t, _i, s) => notes.reduce((a, f, k) => (t < k * gap ? a : a + (s.ph(f, k) + 0.35 * s.ph(f * 2.01, k + 9)) * env(t - k * gap, 0.006, d)), 0);
const MAKE: Record<string, [number, number, Fn]> = {
  swing: [0.3, 3, (t, _i, s) => s.bp(s.n(), 500 + 1500 * Math.sin(Math.min(1, t / 0.26) * 3.14) * (1 - s.v * 0.12), 1.6) * Math.sin(Math.min(1, t / 0.28) * 3.14) ** 2],
  flesh: [0.26, 3, (t, _i, s) => s.lp(s.n(), 900) * E(-t * 32) * 1.6 + s.ph(95 - t * 160) * E(-t * 20) * 0.9 + s.bp(s.n(), 2200, 2) * E(-t * 60) * 0.25],
  stone: [0.4, 2, (t, _i, s) => s.lp(s.n(), 1500) * E(-t * 22) + s.ph(70 - t * 40) * E(-t * 12) + ring(s, t, [310, 517, 890], 0.05) * 0.4],
  block: [0.4, 3, (t, _i, s) => ring(s, t, [410 + s.v * 40, 1130, 1870, 2730], 0.07) * 0.6 + s.hp(s.n(), 1800) * E(-t * 55) * 0.5 + s.ph(120) * E(-t * 26) * 0.6],
  parry: [0.8, 2, (t, _i, s) => ring(s, t, [880, 2210, 3170, 4530], 0.2) * 0.7 + s.hp(s.n(), 2500) * E(-t * 60) * 0.6 + s.ph(150) * E(-t * 24) * 0.5],
  break: [0.5, 1, (t, _i, s) => s.lp(s.n(), 2400) * E(-t * 14) + ring(s, t, [240, 390, 710], 0.09)],
  thud: [0.18, 2, (t, _i, s) => s.lp(s.n(), 700) * E(-t * 45) + s.ph(170 - t * 300) * E(-t * 36)],
  gate: [0.7, 2, (t, _i, s) => s.lp(s.n(), 480) * E(-t * 13) * 1.4 + s.ph(64 - t * 20) * E(-t * 8) + s.bp(s.n(), 1300, 3) * E(-t * 26) * 0.35],
  bow: [0.3, 2, (t, _i, s) => s.ph(190 - t * 150) * E(-t * 26) * 0.7 + s.bp(s.n(), 2600, 1.4) * E(-t * 22) * 0.6],
  cast: [0.55, 2, (t, _i, s) => s.bp(s.n(), 400 + t * 2600, 2.4) * env(t, 0.05, 0.13) + s.ph(220 + t * 420) * env(t, 0.03, 0.12) * 0.35],
  burst: [0.6, 2, (t, _i, s) => s.lp(s.n(), 1700 * E(-t * 7) + 120) * E(-t * 8) + s.ph(82 - t * 60) * E(-t * 9) * 0.8],
  slam: [1, 2, (t, _i, s) => s.lp(s.n(), 1100 * E(-t * 6) + 60) * E(-t * 5) * 1.3 + s.ph(56 - t * 24) * E(-t * 4.6) * 1.2],
  ice: [0.8, 2, (t, _i, s) => ring(s, t, [1870, 2790, 3630, 5210], 0.18) * 0.4 + s.hp(s.n(), 3200) * E(-t * 9) * 0.45 + s.ph(110) * E(-t * 15) * 0.5],
  spark: [0.35, 2, (t, _i, s) => s.hp(s.n(), 1500) * (Math.random() < 0.25 ? 1 : 0.08) * E(-t * 9)],
  blink: [0.45, 1, (t, _i, s) => s.ph(900 - t * 1500) * env(t, 0.02, 0.09) * 0.5 + s.bp(s.n(), 3000 - t * 5000, 3) * env(t, 0.04, 0.1)],
  charge: [0.6, 1, (t, _i, s) => s.lp(s.n(), 300 + t * 2200) * env(t, 0.2, 0.18) + s.ph(60 + t * 50) * env(t, 0.1, 0.2) * 0.5],
  roar: [1.5, 2, (t, _i, s) => { const e = env(t, 0.12, 0.42), f = 92 + 26 * Math.sin(t * 5) - t * 22, x = Math.tanh((s.ph(f) + 0.6 * s.ph(f * 1.51, 1) + s.n() * 0.5) * 3); return (s.bp(x, 430, 1.4) + s.bp(x, 1050, 2.2, 1) * 0.6 + s.lp(x, 200, 2) * 0.6) * e; }],
  bark: [0.34, 3, (t, _i, s) => { const f = (150 + s.v * 22) * (1 + 0.35 * E(-t * 9)), x = Math.tanh(s.ph(f) * 3 + s.n() * 0.5); return (s.bp(x, 640 + s.v * 90, 3) + s.bp(x, 1250, 4, 1) * 0.6) * env(t, 0.02, 0.09); }],
  grunt: [0.5, 3, (t, _i, s) => { const f = (125 + s.v * 18) * (1 - t * 0.7), x = Math.tanh(s.ph(f) * 2.4 + s.n() * 0.9); return (s.bp(x, 520, 2.4) + s.bp(x, 980, 3, 1) * 0.5) * env(t, 0.03, 0.14); }],
  yelp: [0.4, 2, (t, _i, s) => { const f = 760 * (1 + 0.5 * Math.sin(t * 16)) * (1 - t); return s.bp(Math.tanh(s.ph(f) * 2), 1100, 1.6) * env(t, 0.02, 0.1); }],
  warn: [0.4, 1, (t, _i, s) => s.lp(s.n(), 420) * env(t, 0.22, 0.05) * 0.9 + s.ph(150 + t * 120) * env(t, 0.2, 0.06) * 0.35],
  stepG: [0.15, 4, (t, _i, s) => s.lp(s.hp(s.n(), 260), 1700 + s.v * 300) * env(t, 0.012, 0.026)], stepS: [0.13, 4, (t, _i, s) => s.lp(s.n(), 2600) * E(-t * 62) * 0.7 + s.ph(150 + s.v * 14) * E(-t * 55) * 0.6], splash: [0.35, 3, (t, _i, s) => s.bp(s.n(), 1300 - t * 1500, 1) * env(t, 0.02, 0.08)], hoof: [0.13, 4, (t, _i, s) => s.lp(s.n(), 850) * E(-t * 44) + s.ph(120 - t * 200 + s.v * 9) * E(-t * 34)],
  roll: [0.42, 2, (t, _i, s) => s.lp(s.n(), 1100) * env(t, 0.09, 0.09)], slide: [0.7, 1, (t, _i, s) => s.lp(s.hp(s.n(), 300), 1900) * env(t, 0.06, 0.24)], jump: [0.22, 1, (t, _i, s) => s.lp(s.n(), 900) * env(t, 0.03, 0.05)], land: [0.25, 1, (t, _i, s) => s.lp(s.n(), 620) * E(-t * 26) + s.ph(78) * E(-t * 24)], mount: [0.5, 1, (t, _i, s) => s.lp(s.n(), 1300) * (env(t, 0.05, 0.06) + (t > 0.22 ? E(-(t - 0.22) * 28) : 0))],
  heal: [1, 1, chime([523, 659, 784], 0.09, 0.3)], bless: [1.8, 1, chime([392, 523, 659, 988], 0.14, 0.5)], level: [1.5, 1, chime([392, 494, 587, 784], 0.1, 0.42)], perfect: [0.6, 1, chime([988, 1480], 0.05, 0.16)], coin: [0.35, 2, chime([1650, 2210], 0.05, 0.07)], pick: [0.4, 1, chime([523, 784], 0.07, 0.12)], rare: [1.3, 1, chime([523, 784, 1047, 1568], 0.09, 0.36)], order: [0.5, 1, chime([294, 440], 0.1, 0.14)], built: [0.9, 1, chime([330, 415, 494], 0.1, 0.25)], recruit: [0.7, 1, chime([294, 370, 440], 0.09, 0.2)],
  deny: [0.22, 1, (t, _i, s) => s.lp(s.ph(130) + s.ph(98, 1), 500) * env(t, 0.01, 0.06)], ui: [0.09, 1, (t, _i, s) => s.lp(s.n(), 2600) * E(-t * 90) * 0.6 + s.ph(420) * E(-t * 70) * 0.5], drink: [0.6, 1, (t, _i, s) => s.ph(260 + 130 * Math.sin(t * 40)) * env(t % 0.19, 0.03, 0.04) * 0.6 + s.lp(s.n(), 700) * 0.1 * E(-t * 5)], whistle: [0.8, 1, (t, _i, s) => s.ph((t < 0.28 ? 1500 + t * 1900 : 2400 - (t - 0.28) * 1300) + 12 * Math.sin(t * 38)) * env(t % 0.36, 0.04, 0.16) * 0.8 + s.bp(s.n(), 2200, 5) * 0.05],
  chest: [0.9, 1, (t, _i, s) => s.bp(s.n(), 420 + 240 * Math.sin(t * 34), 7) * env(t, 0.1, 0.16) + (t > 0.3 ? chimeAt(s, t - 0.3) : 0) * 0.7], hammer: [0.3, 2, (t, _i, s) => ring(s, t, [720, 1610, 2350], 0.05) * 0.6 + s.lp(s.n(), 1400) * E(-t * 50)], build: [0.8, 1, (t, _i, s) => (s.lp(s.n(), 800) + s.ph(140)) * E(-(t % 0.24) * 34)], drum: [0.7, 1, (t, _i, s) => s.ph(74 * (1 + 0.6 * E(-t * 30))) * E(-t * 7) + s.lp(s.n(), 420) * E(-t * 34) * 0.4],
  horn: [2.4, 1, (t, _i, s) => { const f = t < 0.75 ? 147 : 196, x = s.ph(f) + 0.55 * s.ph(f * 2, 1) + 0.4 * s.ph(f * 3, 2) + 0.2 * s.ph(f * 4, 3); return s.lp(x, 500 + 700 * Math.min(1, t * 3)) * Math.min(1, t / 0.12) * E(-Math.max(0, t - 1.2) * 2.6); }], victory: [2.6, 1, (t, _i, s) => [294, 370, 440, 587].reduce((a, f, k) => (t < k * 0.16 ? a : a + (s.ph(f, k) + 0.4 * s.ph(f * 2, k + 5) + 0.2 * s.ph(f * 3, k + 10)) * env(t - k * 0.16, 0.04, 0.7)), 0)], lost: [2, 1, (t, _i, s) => [294, 233, 196].reduce((a, f, k) => (t < k * 0.3 ? a : a + (s.ph(f, k) + 0.3 * s.ph(f * 2, k + 5)) * env(t - k * 0.3, 0.05, 0.5)), 0)], death: [2, 1, (t, _i, s) => s.ph(110 - t * 26) * env(t, 0.02, 0.6) + s.lp(s.n(), 300) * E(-t * 3) * 0.6],
  bird: [0.9, 4, (t, _i, s) => s.ph(2600 + s.r[0] * 1500 + 700 * Math.sin(t * (30 + s.r[1] * 50)) + 400 * Math.sin(t * 9)) * env(t % (0.12 + s.r[2] * 0.14), 0.02, 0.04) * (t < 0.3 + s.r[3] * 0.5 ? 1 : 0)], owl: [1.3, 2, (t, _i, s) => s.ph(330 + 16 * Math.sin(t * 7)) * (env(t, 0.06, 0.12) + (t > 0.42 ? env(t - 0.42, 0.07, 0.24) : 0))],
};
function chimeAt(s: S, t: number) { return (s.ph(784, 6) + s.ph(1175, 7)) * E(-t * 7); }

/** Six seconds of soft noise that loop without a seam: wind and surf are cut from it. */
const bed = (sr: number) => { const n = sr * 6, d = new Float32Array(n); let a = 0; for (let i = 0; i < n; i++) { a = a * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = a * 5; } for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[n - 4000 + i] * (1 - i / 4000); return d; };
/** Every sound of the game, one at a time. */
export function* sounds(sr: number): Generator<[string, Float32Array<ArrayBuffer>[]]> { const all = { ...MAKE, ...MORE }; for (const n of Object.keys(all)) { const [dur, vars, f] = all[n]; yield [n, Array.from({ length: vars }, (_, v) => render(sr, dur, f, v))]; } yield ['bed', [bed(sr)]]; }
