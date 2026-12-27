import type { Fn, S } from './synth.js';

/*
 * Weapons, movement and story sounds. Every one is a transient, a body and a tail.
 * Filter state (lp, hp, bp) and oscillator phase (ph) are kept per index, so each layer uses its own.
 * ring() takes oscillator indices 0 to n-1: other oscillators beside it start at 8.
 */
const E = Math.exp;
const env = (t: number, a: number, d: number) => Math.min(1, t / a) * E(-Math.max(0, t - a) / d);
const ring = (s: S, t: number, fs: number[], d: number) => {
  let x = 0; for (let k = 0; k < fs.length; k++) x += s.ph(fs[k] * (1 + s.r[k] * 0.02), k) * E(-t / (d / (1 + k * 0.5))) * (1 / (1 + k * 0.4)); return x;
};
const chime = (notes: number[], gap: number, d: number): Fn => (t, _i, s) => {
  let x = 0; for (let k = 0; k < notes.length && t >= k * gap; k++) x += (s.ph(notes[k], k) + 0.35 * s.ph(notes[k] * 2.01, k + 9)) * env(t - k * gap, 0.006, d); return x;
};
/** A short filtered-noise knock starting at `at`. */
const knock = (s: S, t: number, at: number, f: number, rate: number, k: number) => (t < at ? 0 : s.lp(s.n(), f, k) * E(-(t - at) * rate));

// chords and bells used by the story cues
const GIFT = chime([440, 554, 659, 880], 0.11, 0.42), MEMORY = chime([784, 932, 1175, 1397], 0.19, 0.55);

/** A plucked string: a burst of noise going round a loop that forgets its highs. */
const pluck = (base: number[]): Fn => { let b = new Float32Array(1), p = 0, w = 0; return (t, i, s) => { if (i === 0) { b = new Float32Array(Math.round(s.sr / base[s.v] - 0.5)); p = 0; w = 0; let l = 0; for (let k = 0; k < b.length; k++) { l += (Math.random() * 2 - 1 - l) * 0.55; b[k] = l - (k > b.length * 0.18 ? 0 : l * 0.5); } } const y = b[p], q = (p + 1) % b.length; b[p] = (y * 0.52 + b[q] * 0.48) * 0.9968; p = q; w += (y - w) * 0.4; return w * 0.8 + s.bp(y, 210, 2.5) * 0.35 + s.bp(y, 480, 3, 1) * 0.2 + s.hp(s.n(), 1800) * E(-t * 260) * 0.05; }; };

export const MORE: Record<string, [number, number, Fn]> = {
  // ---- steel on whatever it finds ----
  corte: [0.38, 4, (t, _i, s) => s.bp(s.n(), 5400 - t * 15000 + s.v * 320, 1.1) * E(-t * 58) * 0.75 + s.lp(s.n(), 1850) * E(-t * 34) * 1.05 + s.ph(50 + 118 * E(-t * 30)) * E(-t * 16) * 1.15 + (t < 0.034 ? 0 : s.bp(s.n(), 780 + s.v * 70, 1.8, 1) * E(-(t - 0.034) * 21) * (0.4 + 0.6 * Math.random()) * 0.85)],
  placa: [0.5, 4, (t, _i, s) => ring(s, t, [318 + s.v * 23, 703, 1290, 2130, 3370], 0.055) * 0.6 + s.hp(s.n(), 2600) * E(-t * 130) * 0.75 + s.ph(58 + 135 * E(-t * 36), 9) * E(-t * 16) * 1.25 + s.lp(s.n(), 880) * E(-t * 31) * 0.95],
  hueso: [0.36, 4, (t, _i, s) => { let x = s.ph(82 + 130 * E(-t * 40), 9) * E(-t * 22) * 0.9 + s.lp(s.n(), 1300) * E(-t * 40) * 0.8; for (let k = 0; k < 4; k++) { const u = t - k * (0.011 + s.r[k] * 0.02); if (u >= 0) x += s.bp(s.n(), 1300 + s.r[k + 4] * 1900, 5, k) * E(-u * 95) * (0.9 - k * 0.15); } return x; }],
  mazo: [0.55, 3, (t, _i, s) => s.ph(38 + 125 * E(-t * 21) + s.v * 4) * E(-t * 9.5) * 1.5 + s.lp(s.n(), 1050) * E(-t * 25) * 1.15 + s.bp(s.n(), 1750, 1.2) * E(-t * 75) * 0.45],
  mandoble: [0.52, 3, (t, _i, s) => { const e = Math.sin(Math.min(1, t / 0.42) * 3.14) ** 2, f = 190 + s.v * 26 + 880 * Math.sin(Math.min(1, t / 0.4) * 3.14); return s.bp(s.n(), f, 1.9) * e + s.bp(s.n(), f * 2.2, 2.6, 1) * e * 0.35 + s.lp(s.n(), 150, 2) * e * 1.3; }],
  // ---- instruments ----
  laud: [2.8, 3, pluck([110, 220, 440])],
  flauta: [3.4, 2, (t, _i, s) => { const f = 440 * (s.v + 1) * (1 + 0.0055 * Math.sin(t * 32) * Math.min(1, Math.max(0, t - 0.35) * 2.5) - 0.02 * E(-t * 40)), a = Math.min(1, t / 0.07); return (s.ph(f) + 0.28 * s.ph(f * 2, 1) + 0.1 * s.ph(f * 3, 2)) * a * (0.94 + 0.06 * Math.sin(t * 32)) + s.bp(s.n(), f * 2, 4) * 0.07 * a + s.hp(s.n(), 2500) * (0.012 + 0.09 * E(-t * 45)); }],
  cuerda: [6.5, 2, (t, _i, s) => { const f = 82.41 * (s.v + 1); let x = 0; for (let v = 0; v < 3; v++) { const d = f * (1 + (v - 1) * 0.0035 + 0.0012 * Math.sin(t * (4.1 + v) + v * 2)); for (let k = 1; k < 7; k++) x += s.ph(d * k, v * 6 + k) / k; } return s.lp(s.lp(x, 760 + 160 * Math.sin(t * 1.3)), 1500, 1); }],
  pandero: [0.45, 3, (t, _i, s) => s.lp(s.n(), 1900) * E(-t * 60) + s.ph(205 + s.v * 14 + 80 * E(-t * 60)) * E(-t * 26) * 0.8 + s.hp(s.n(), 6000) * (0.55 + 0.45 * Math.sin(t * 190)) * E(-t * 15) * 0.4],
  sonaja: [0.13, 4, (t, _i, s) => s.hp(s.n(), 5200) * env(t, 0.014, 0.022)],
  // ---- work ----
  hacha: [0.5, 5, (t, _i, s) => s.hp(s.n(), 1800) * E(-t * 170) * 0.9 + s.lp(s.n(), 1300) * E(-t * 52) * 1.2 + (s.ph(178 + s.v * 13 + 90 * E(-t * 60)) + 0.5 * s.ph(431 + s.v * 21, 1)) * E(-t * 24) * 0.9 + knock(s, t, 0.09, 2600, 45, 2) * 0.16],
  pico: [0.7, 5, (t, _i, s) => ring(s, t, [1740 + s.v * 90, 2911, 4377, 6150], 0.12) * 0.5 + s.hp(s.n(), 2600) * E(-t * 120) + s.lp(s.n(), 900) * E(-t * 48) * 0.9 + (t < 0.1 ? 0 : s.hp(s.n(), 1400, 1) * (Math.random() < 0.05 ? 1.2 : 0) * E(-(t - 0.1) * 9))],
  suelta: [0.7, 3, (t, _i, s) => { let x = 0; for (let k = 0; k < 4; k++) { const a = [0, 0.07, 0.16, 0.23][k] + s.r[k] * 0.02; if (t >= a) x += (s.lp(s.n(), 1200 - k * 150, k) * E(-(t - a) * 46) * 1.2 + s.ph(150 + k * 38 + s.v * 9, k) * E(-(t - a) * 34) * 0.8) * (1 - k * 0.18); } return x; }],
  // ---- the island ----
  // ---- houses: a latch and a hinge that complains, the same door falling to, and boards under a boot
  puerta: [1.05, 4, (t, _i, s) => { const q = Math.max(0, t - 0.1), grip = 0.5 + 0.5 * Math.sin(q * (19 + s.v * 4) + 3 * Math.sin(q * 7)), f = 310 + s.v * 45 + 120 * Math.sin(Math.min(1, q / 0.8) * 3.14) + 26 * Math.sin(q * 31); return knock(s, t, 0, 2400, 130, 0) * 0.7 + knock(s, t, 0.06, 900, 60, 1) * 0.8 + (q > 0 ? s.bp(Math.tanh((s.ph(f, 2) + 0.6 * s.ph(f * 2.02, 3)) * 2.5 + s.n() * 0.3), 900 + s.v * 130, 2.2) * grip ** 2 * Math.min(1, q * 14) * E(-q * 2.8) * 0.42 : 0) + s.lp(s.n(), 260, 4) * env(t, 0.1, 0.24) * 0.5; }],
  portazo: [0.6, 3, (t, _i, s) => s.lp(s.n(), 620) * E(-t * 30) * 1.3 + (s.ph(96 + s.v * 9 + 50 * E(-t * 60)) + 0.4 * s.ph(231 + s.v * 14, 1)) * E(-t * 19) * 0.9 + knock(s, t, 0.045, 2300, 95, 2) * 0.6 + knock(s, t, 0.1, 1300, 80, 3) * 0.3],
  stepT: [0.26, 6, (t, _i, s) => s.lp(s.n(), 1300 + s.v * 150) * E(-t * 95) * 0.9 + (s.ph(128 + s.v * 17 + 40 * E(-t * 70)) + 0.45 * s.ph(287 + s.v * 23, 1)) * E(-t * 36) * 0.8 + (t < 0.07 ? 0 : s.lp(s.n(), 1000, 1) * E(-(t - 0.07) * 80) * 0.5) + (s.r[2] > 0.75 ? s.bp(s.ph(520 + 90 * Math.sin(t * 50), 2) + s.n() * 0.2, 700, 3) * env(t, 0.05, 0.05) * 0.18 : 0)],
  // ---- weather: the tear of a bolt at hand, and the same one rolling between hills
  trallazo: [3.6, 2, (t, _i, s) => s.hp(s.n(), 1500) * (E(-t * 42) * 1.5 + (t < 0.35 ? 0.7 * E(-(t % 0.07) * 60) * E(-t * 9) : 0)) + Math.tanh(s.lp(s.n(), 900 * E(-t * 3) + 130, 0) * 5) * E(-t * 3.4) * 1.1 + Math.tanh(s.lp(s.lp(s.n(), 95, 1), 120, 2) * 26) * Math.min(1, t * 20) * E(-t * 1.25) * (0.7 + 0.3 * Math.sin(t * (7 + s.r[0] * 4)))],
  tronido: [5, 3, (t, _i, s) => { const roll = 0.35 + 0.65 * Math.abs(Math.sin(t * (1.5 + s.r[0] * 1.3) + s.r[1] * 3) * Math.sin(t * (3.7 + s.r[2] * 2) + s.r[3] * 6)); return Math.tanh(s.lp(s.lp(s.n(), 80 + 210 * E(-t * 0.9), 0), 170, 1) * 24) * Math.min(1, t * 5) * E(-t * 0.72) * roll; }],

  graznido: [0.62, 4, (t, _i, s) => { const len = 0.2 + s.r[0] * 0.05, q = t % (len + 0.08), k = Math.floor(t / (len + 0.08)); if (k > (s.v % 2) || q > len) return 0; const f = (470 + s.v * 34) * (1 + 0.12 * Math.sin((q / len) * 3.14) - 0.1 * (q / len)); let x = 0; for (let h = 1; h < 9; h++) x += s.ph(f * h, h) / h ** 0.5; return s.bp(Math.tanh(x * (0.75 + 0.55 * Math.random())), 1500, 1.6) * Math.min(1, q / 0.02) * Math.min(1, (len - q) / 0.05); }],
  // ---- the yard: a hen talking to herself, one put out, and the cock at dawn
  cloqueo: [0.5, 5, (t, _i, s) => { const n = 1 + (s.v % 3), gap = 0.15 + s.r[0] * 0.05, k = Math.floor(t / gap), q = t - k * gap; if (k >= n) return 0; const f = (365 + s.v * 22) * (1 + 0.35 * E(-q * 55) - 0.12 * Math.min(1, q / 0.07)); let x = 0; for (let h = 1; h < 7; h++) x += s.ph(f * h, h) / h ** 0.7; return (s.bp(x, 980, 2.2) + s.bp(x, 2100, 3, 1) * 0.5) * env(q, 0.006, 0.026) * (k ? 0.7 : 1); }],
  cacareo: [1.1, 3, (t, _i, s) => { const cut = [0, 0.13, 0.25, 0.36, 0.5, 1.02], k = cut.findIndex((c, i) => t >= c && t < (cut[i + 1] ?? 9)), q = t - cut[k], last = k === 4, len = last ? 0.5 : 0.085; if (k > 4 || q > len) return 0; const f = (last ? 520 + 330 * Math.sin(Math.min(1, q / 0.3) * 1.9) : 430 + k * 28) * (1 + s.v * 0.05); let x = 0; for (let h = 1; h < 8; h++) x += s.ph(f * h, h) / h ** 0.55; x = Math.tanh(x * (last ? 1.1 : 0.7) + s.n() * 0.12); return (s.bp(x, 1250, 1.8) + s.bp(x, 2700, 2.4, 1) * 0.6) * Math.min(1, q / 0.012) * Math.min(1, (len - q) / (last ? 0.16 : 0.03)); }],
  gallo: [2.1, 3, (t, _i, s) => { const B = [[0, 0.13, 560, 640], [0.19, 0.17, 760, 800], [0.42, 0.24, 880, 930], [0.72, 1.05, 960, 640]], b = B.find((o) => t >= o[0] && t < o[0] + o[1]); if (!b) return 0; const q = (t - b[0]) / b[1], w = b[1] > 1 ? Math.sin(Math.min(1, q * 2.2) * 1.57) * 0.12 - q * q * 0.34 : q * 0.05, f = (b[2] + (b[1] > 1 ? 0 : (b[3] - b[2]) * q)) * (1 + w) * (0.95 + s.v * 0.05); let x = 0; for (let h = 1; h < 8; h++) x += s.ph(f * h, h) / h ** 0.6; x = Math.tanh(x * 0.9 + s.n() * (0.1 + 0.25 * q)); return (s.bp(x, 1500, 1.3) + s.bp(x, 2900, 2, 1) * 0.7) * Math.min(1, q / 0.06) * Math.min(1, (1 - q) / 0.2); }],
  aleteo: [1.5, 2, (t, _i, s) => { let x = 0; for (let k = 0; k < 4; k++) { const q = (t + s.r[k] * 0.1) % (0.085 + k * 0.011); x += s.bp(s.n(), 620 + k * 260, 1.1, k) * E(-q * 46); } return x * Math.min(1, t * 14) * E(-t * 2.1); }],
  gaviota: [1.5, 3, (t, _i, s) => { const len = 0.3 + s.r[0] * 0.08, k = Math.floor(t / len), q = t - k * len; if (k > 2 + (s.v % 2)) return 0; const f = (1050 + s.r[1] * 160) * (1 + 0.32 * Math.sin(Math.min(1, q / (len * 0.8)) * 3.14)), x = Math.tanh((s.ph(f) + 0.7 * s.ph(f * 2, 1) + 0.4 * s.ph(f * 3, 2)) * 1.8 + s.n() * 0.25); return s.bp(x, 2300, 1.6) * env(q, 0.03, len * 0.33); }],
  grillo: [0.9, 4, (t, _i, s) => { const q = t % 0.052, on = t < 0.3 + s.r[0] * 0.5 && t % 0.31 < 0.2; return on ? s.ph(4300 + s.v * 170) * Math.sin(Math.min(1, q / 0.034) * 3.14) ** 2 : 0; }],
  lumbre: [0.3, 8, (t, _i, s) => s.hp(s.n(), 1200 + s.v * 220) * E(-t * (120 + s.r[0] * 120)) + (s.r[1] > 0.5 && t > 0.05 ? s.hp(s.n(), 2400, 1) * E(-(t - 0.05) * 240) * 0.6 : 0) + s.lp(s.n(), 380) * env(t, 0.04, 0.07) * 0.45],
  // ---- guns ----
  colmillo: [0.45, 1, (t, _i, s) => s.hp(s.n(), 2200) * E(-t * 120) * 1.2 + Math.tanh(s.ph(62 + 190 * E(-t * 30), 8) * 2.5) * E(-t * 13) + s.lp(s.n(), 2600 * E(-t * 14) + 180) * E(-t * 11) * 1.1 + ring(s, t, [587, 1471, 2349], 0.09) * 0.22],
  enjambre: [0.16, 4, (t, _i, s) => s.hp(s.n(), 2800) * E(-t * 140) + s.bp(s.n(), 1500 + s.v * 130, 1.6) * E(-t * 38) * 0.8 + s.ph(110 + 260 * E(-t * 55) + s.v * 8) * E(-t * 34) * 0.8 + s.ph(2600 - t * 5000 + s.v * 90, 1) * E(-t * 42) * 0.18],
  trueno: [0.8, 1, (t, _i, s) => s.n() * E(-t * 90) * 0.9 + Math.tanh(s.lp(s.n(), 3200 * E(-t * 10) + 140) * 3) * E(-t * 9) + s.ph(44 + 110 * E(-t * 22)) * E(-t * 6.5) * 1.1 + s.lp(s.n(), 260, 1) * env(t, 0.06, 0.22) * (1 + 0.6 * Math.sin(t * 41)) * 1.4],
  rugido: [0.5, 1, (t, _i, s) => s.ph(58 + 150 * E(-t * 26)) * E(-t * 11) * 1.3 + s.lp(s.n(), 900) * E(-t * 30) + s.bp(s.n(), 380 - t * 420, 3, 1) * env(t, 0.05, 0.12) * 0.7 + s.ph(930, 1) * E(-t * 70) * 0.25],
  ojo: [1.1, 1, (t, _i, s) => s.hp(s.n(), 3000) * E(-t * 75) * 1.4 + s.ph(70 + 300 * E(-t * 38)) * E(-t * 14) + s.bp(s.n(), 2400 * E(-t * 1.6) + 300, 2.5) * env(t, 0.05, 0.3) * 0.5 + (s.ph(1976, 1) + s.ph(1991, 2)) * env(t, 0.04, 0.26) * 0.08],
  aliento: [0.2, 3, (t, _i, s) => { const e = env(t, 0.025, 0.09); return (Math.tanh(s.ph(118 + s.v * 6) * 4) * 0.35 + s.hp(s.n(), 1800) * (Math.random() < 0.12 ? 1.4 : 0.12) + s.bp(s.n(), 3400 + s.v * 350, 4) * 0.35 + s.ph(1244 + 40 * Math.sin(t * 190), 1) * 0.18) * e; }],
  cargaA: [0.25, 1, (t, _i, s) => knock(s, t, 0, 3800, 110, 0) * 0.9 + knock(s, t, 0.07, 1500, 45, 1) * 1.2 + (t < 0.07 ? 0 : s.ph(240 - t * 300) * E(-(t - 0.07) * 30) * 0.6) + s.bp(s.n(), 2600 - t * 4000, 3) * env(t, 0.05, 0.05) * 0.25],
  cargaB: [0.45, 1, (t, _i, s) => knock(s, t, 0, 1800, 50, 0) * 1.2 + knock(s, t, 0.11, 4200, 90, 1) * 0.9 + s.ph(190) * E(-t * 40) * 0.5 + (t < 0.14 ? 0 : (s.ph(523 + (t - 0.14) * 900, 1) + 0.6 * s.ph(1046 + (t - 0.14) * 1800, 2)) * env(t - 0.14, 0.09, 0.09) * 0.35)],
  vacio: [0.09, 1, (t, _i, s) => s.hp(s.n(), 2400) * E(-t * 170) + s.ph(1650) * E(-t * 90) * 0.35 + knock(s, t, 0.035, 2600, 140, 0) * 0.5],
  cambio: [0.32, 1, (t, _i, s) => s.bp(s.n(), 700 + t * 3600, 1.6) * env(t, 0.07, 0.04) * 0.7 + knock(s, t, 0.13, 2800, 60, 0) + (t < 0.13 ? 0 : (s.ph(610) + s.ph(1430, 1) * 0.6) * E(-(t - 0.13) * 34) * 0.3)],
  boomG: [1.4, 1, (t, _i, s) => s.n() * E(-t * 55) * 0.8 + Math.tanh(s.lp(s.n(), 2200 * E(-t * 5) + 70) * 3.5) * E(-t * 3.6) * 1.1 + s.ph(30 + 78 * E(-t * 9)) * E(-t * 3.2) * 1.3 + s.hp(s.n(), 2600, 1) * (Math.random() < 0.04 ? 1.5 : 0) * env(t, 0.15, 0.35)],
  ballesta: [0.4, 1, (t, _i, s) => s.hp(s.n(), 1900) * E(-t * 130) + s.ph(96 + 120 * E(-t * 40)) * E(-t * 17) + s.ph(212 + 16 * Math.sin(t * 160), 1) * E(-t * 13) * 0.45 + s.bp(s.n(), 2400 - t * 3600, 2) * env(t, 0.03, 0.09) * 0.45],
  // ---- hits ----
  rebote: [0.25, 3, (t, _i, s) => s.hp(s.n(), 3000) * E(-t * 130) * 0.8 + s.ph((2900 + s.v * 520) * (1 - t * (1.4 + s.v * 0.3)) + 90 * Math.sin(t * 230)) * env(t, 0.004, 0.06) * 0.7 + s.bp(s.n(), 4200 - t * 9000, 6) * E(-t * 20) * 0.2],
  toque: [0.06, 1, (t, _i, s) => s.hp(s.n(), 3500) * E(-t * 300) * 0.7 + s.ph(1900) * E(-t * 95) + s.ph(820, 1) * E(-t * 120) * 0.5],
  cabeza: [0.18, 1, (t, _i, s) => s.hp(s.n(), 4000) * E(-t * 220) + ring(s, t, [2350, 3520, 5270], 0.055) * 0.7 + s.ph(300, 8) * E(-t * 80) * 0.4],
  baja: [0.25, 1, (t, _i, s) => s.lp(s.n(), 1400) * E(-t * 70) + s.ph(150 + 180 * E(-t * 40)) * E(-t * 24) * 0.9 + (t < 0.06 ? 0 : (s.ph(1175, 1) + 0.5 * s.ph(1760, 2)) * E(-(t - 0.06) * 24) * 0.45)],
  caeEscudo: [0.8, 1, (t, _i, s) => s.hp(s.n(), 2400) * E(-t * 18) * 0.9 + ring(s, t, [1319, 1865, 2637, 3951], 0.2) * 0.35 + s.hp(s.n(), 5000, 1) * (Math.random() < 0.06 ? 2 : 0) * env(t, 0.04, 0.2) + s.ph(60 + 420 * E(-t * 9), 8) * E(-t * 7) * 0.7],
  // ---- movement ----
  gancho: [0.6, 1, (t, _i, s) => s.ph(80 + 130 * E(-t * 30)) * E(-t * 16) + s.bp(s.n(), 900 + t * 2600, 1.5) * env(t, 0.05, 0.16) * 0.6 + (s.bp(s.n(), 3100, 7, 1) + s.ph(1870, 1) * 0.12) * (1 - ((t * 27) % 1)) ** 6 * env(t, 0.04, 0.3) * 1.2],
  engancha: [0.3, 1, (t, _i, s) => s.hp(s.n(), 1700) * E(-t * 140) + s.lp(s.n(), 1100) * E(-t * 40) * 1.2 + s.ph(92 + 140 * E(-t * 50), 8) * E(-t * 24) + ring(s, t, [760, 1980], 0.045) * 0.25],
  aire: [0.4, 1, (t, _i, s) => s.bp(s.n(), 500 + 2800 * Math.sin(Math.min(1, t / 0.34) * 3.14), 1.4) * env(t, 0.06, 0.09) + s.lp(s.n(), 320, 1) * env(t, 0.02, 0.07) * 1.6 + s.ph(880 - t * 1500) * env(t, 0.04, 0.07) * 0.14],
  ala: [0.6, 1, (t, _i, s) => s.lp(s.n(), 750) * (env(t, 0.03, 0.055) + (t > 0.15 ? env(t - 0.15, 0.05, 0.12) * 0.6 : 0)) * 1.5 + s.bp(s.n(), 1900 + t * 900, 2.5, 1) * env(t, 0.22, 0.14) * 0.25 + s.ph(392 + t * 60) * env(t, 0.2, 0.13) * 0.1],
  muro: [0.5, 1, (t, _i, s) => s.bp(s.n(), 1300 + 500 * Math.sin(t * 23), 1.2) * env(t, 0.03, 0.17) * (0.6 + 0.4 * Math.sin(t * 150)) + s.lp(s.n(), 380, 1) * env(t, 0.02, 0.2) + knock(s, t, 0, 1600, 70, 2)],
  // ---- story ----
  portal: [2, 1, (t, _i, s) => { const e = env(t, 0.5, 0.55); return (s.ph(55 + t * 22) * 0.8 + s.ph(110.7 + t * 45, 1) * 0.35 + s.ph(166 + t * 66, 2) * 0.2) * e + s.bp(s.n(), 240 + t * t * 900, 5) * e * 0.8 + s.ph(1480 + 500 * Math.sin(t * 13), 3) * env(t, 0.8, 0.4) * 0.09 + knock(s, t, 0, 700, 7, 1) * 0.7; }],
  oleada: [2, 1, (t, _i, s) => { const h = s.ph(98) + 0.6 * s.ph(196.6, 1) + 0.4 * s.ph(294, 2) + 0.25 * s.ph(392.8, 3), swell = t < 0.9 ? (t / 0.9) ** 3 : E(-(t - 0.9) * 16); return s.lp(h, 280 + 900 * Math.min(1, t * 1.6)) * env(t - Math.min(t, 0.75), 0.12, 0.5) * Math.min(1, Math.max(0, t - 0.75) * 9) * 0.8 + (s.hp(s.n(), 900) * 0.35 + s.ph(220 + t * 260, 4) * 0.25) * swell + knock(s, t, 0.9, 500, 9, 1) * 1.5; }],
  don: [1.4, 1, (t, i, s) => GIFT(t, i, s) * 0.6 + s.ph(110, 5) * env(t, 0.08, 0.45) * 0.7 + s.hp(s.n(), 4500) * env(t, 0.3, 0.3) * 0.12 + knock(s, t, 0, 900, 30, 0) * 0.5],
  mira: [0.8, 1, (t, _i, s) => { const e = (t / 0.8) ** 1.6, f = 620 + 2300 * t * t; return (s.ph(f) * 0.6 + s.ph(f * 1.012, 1) * 0.4 + s.bp(s.n(), f * 1.5, 6) * 0.2) * e * (0.75 + 0.25 * Math.sin(t * t * 140)) + s.hp(s.n(), 3000) * E(-t * 110) * 0.3; }],
  carta: [2.6, 1, (t, _i, s) => ring(s, t, [98, 196.5, 261, 392, 543], 1.1) * env(t, 0.008, 1.4) * 0.6 + knock(s, t, 0, 1200, 35, 0) * 0.7 + s.bp(s.n(), 560 + 240 * Math.sin(t * 2.2), 1.8) * env(Math.max(0, t - 0.25), 0.8, 0.5) * 0.45],
  eco: [2, 1, (t, i, s) => MEMORY(t, i, s) * (0.8 + 0.2 * Math.sin(t * 31)) * 0.5 + s.ph(196, 5) * env(t, 0.35, 0.6) * 0.25 + s.hp(s.n(), 5200) * E(-t * 40) * 0.25 + s.bp(s.n(), 1800 - t * 500, 9) * env(t, 0.6, 0.45) * 0.09],
};
