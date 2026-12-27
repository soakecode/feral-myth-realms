import { CY, CZ, Sculpt, SIZE, type RGB, type V3 } from './faces.js';

/** What a worker carries on the back or before the chest, and what is held in the right hand; all of it sculpted in the rest pose. */
export type Pack = 'wood' | 'iron' | 'gold' | 'basket' | 'string' | Tool | `${Taste}L`; /** What goes to the lips; with an L after it, in the left hand. */ export type Taste = 'flask' | 'loaf' | 'horn';
/** On a bow at rest, from the middle of the closed left hand: where the string takes the arrow, and where the arrow lies on the fist. */ export const NOCK: V3 = [-0.1434, 0, 0.03], SHELF: V3 = [0, 0.021, 0.048];
export type Tool = 'hammer' | 'pick' | 'broom' | 'ladle' | 'mug' | Taste;
const at = (x: number, y: number, z: number): V3 => [x / SIZE, (y - CY) / SIZE, (z - CZ) / SIZE], tone = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k], rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };
const BARK: RGB = [104, 78, 54], CUT: RGB = [214, 176, 122], ROPE: RGB = [150, 124, 84], SACK: RGB = [128, 106, 78];

const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit3 = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const HAFT: RGB = [138, 104, 68], IRON: RGB = [128, 128, 132], STRAW: RGB = [188, 156, 92], CRUST: RGB = [186, 126, 66];
function tool(kind: Tool, side = 1) {
  /** From the middle of the closed right hand: the haft runs along z and the knuckles look towards -x. */ const held = (x: number, y: number, z: number): V3 => at((-0.8 + x) * side, 1.434 + y, z);
  const S = new Sculpt(); S.bone = side > 0 ? 11 : 7; const shut = (t: number) => t < 0.001 || t > 0.999, haft = (a: number, b: number, r = 0.0145) => S.lock([held(0, 0, a), held(0, 0, (a + b) / 2), held(0, 0, b)], (t) => (shut(t) ? 0.0004 : r / SIZE), (t, q) => tone(HAFT, 0.78 + 0.3 * rnd(Math.floor(t * 5) + Math.floor(q * 3) * 7)), { m: 1, flat: 1, sides: 8, rows: 7 });
  if (kind === 'hammer') { haft(-0.1, 0.27); S.lock([held(-0.085, 0, 0.255), held(0, 0, 0.26), held(0.065, 0, 0.255)], (t) => (shut(t) ? 0.0004 : (t < 0.45 ? 0.029 : 0.024) / SIZE), () => IRON, { m: 2, flat: 1, sides: 6, rows: 9 }); }
  else if (kind === 'pick') { haft(-0.34, 0.5, 0.0165); S.lock([held(-0.25, 0, 0.415), held(-0.14, 0, 0.462), held(0, 0, 0.478), held(0.13, 0, 0.464), held(0.225, 0, 0.424)], (t) => (0.005 + 0.027 * Math.sin(Math.PI * t) ** 0.7) / SIZE, (t) => tone(IRON, 0.8 + 0.4 * Math.abs(t - 0.5)), { m: 2, flat: 0.8, sides: 7, rows: 13 }); }
  else if (kind === 'broom') { haft(0.34, -0.92, 0.0135); S.lock([held(0, 0, -0.84), held(0, 0, -0.93), held(0.005, 0, -1.08), held(0.012, 0, -1.22)], (t) => (t > 0.999 ? 0.0004 : mix3(0.016, 0.034, 0.078, t)) / SIZE, (t, q) => tone(STRAW, (t > 0.2 && t < 0.3 ? 0.45 : 0.72) + 0.45 * rnd(Math.floor(q * 7) + Math.floor(t * 3) * 11)), { m: 0, flat: 0.42, sides: 14, rows: 9 }); }
  else if (kind === 'ladle') { haft(0.13, -0.34, 0.0085); S.sheet(12, 7, (u, v) => { const a = u * Math.PI * 2, t = Math.PI * v, r = 0.038; return { p: held(Math.cos(a) * Math.sin(t) * r, Math.sin(a) * Math.sin(t) * r, -0.37 + Math.cos(t) * r * 0.75), c: tone(HAFT, 0.8 + 0.2 * v) }; }, { m: 1, ring: true, lu: 3, lv: 2 }); }
  else if (kind === 'mug') { const prof: Array<[number, number]> = [[0.0004, -0.05], [0.036, -0.05], [0.039, -0.02], [0.04, 0.03], [0.041, 0.055], [0.036, 0.057], [0.034, 0.03], [0.0004, 0.028]]; S.sheet(14, prof.length, (u, v) => { const j = Math.round(v * (prof.length - 1)), a = u * Math.PI * 2, [r, z] = prof[j]; return { p: held(-0.004 + Math.cos(a) * r, -0.036 + Math.sin(a) * r, z), c: j > 6 ? [226, 178, 92] : tone(HAFT, j === 2 || j === 4 ? 0.62 : 0.8 + 0.3 * rnd(Math.floor(u * 7))), ao: j > 5 ? 0.6 : 1 }; }, { m: 1, ring: true, lu: 3, lv: 2, flip: true }); }
  else if (kind === 'flask') {
    // held by the neck, the belly of it under the hand
    const turn = (prof: Array<[number, number, RGB]>, m: number) => S.sheet(18, prof.length, (u, v) => { const a = u * Math.PI * 2 * side, [r, z, c] = prof[Math.round(v * (prof.length - 1))]; return { p: held(Math.cos(a) * r, Math.sin(a) * r, z), c: tone(c, 0.9 + 0.2 * rnd(Math.floor(u * 6))) }; }, { m, ring: true, lu: 3, lv: 2, flip: true });
    const wine: RGB = [168, 26, 30], deep: RGB = [112, 14, 20], glass: RGB = [168, 150, 138]; turn([[0.0004, -0.122, deep], [0.022, -0.121, deep], [0.034, -0.108, wine], [0.039, -0.088, wine], [0.036, -0.068, wine], [0.026, -0.052, deep], [0.0155, -0.042, deep]], 2);
    turn([[0.0165, -0.045, glass], [0.0145, -0.02, glass], [0.0138, 0.03, glass], [0.0142, 0.058, glass], [0.0185, 0.064, glass], [0.0185, 0.071, glass], [0.0118, 0.071, deep], [0.0105, 0.05, deep]], 4); turn([[0.0168, -0.0435, [190, 144, 62]], [0.0198, -0.041, [190, 144, 62]], [0.0192, -0.036, [190, 144, 62]], [0.0156, -0.033, [190, 144, 62]]], 2);
  }
  else if (kind === 'horn') {
    // the mouthpiece looks out past the thumb; the bell opens over the knuckles
    const path = [held(0, 0, 0.073), held(0, 0, 0.03), held(-0.003, 0, -0.045), held(-0.028, 0, -0.125), held(-0.085, 0, -0.19), held(-0.17, 0, -0.222)], wide = (t: number) => 0.0058 + 0.0335 * t ** 1.45, pale: RGB = [176, 146, 104], tip: RGB = [58, 42, 32], brass: RGB = [170, 126, 58], dark: RGB = [16, 12, 10];
    S.lock(path, (t) => (shut(t) ? 0.0004 : wide(t)) / SIZE, (t, q) => (t > 0.97 ? dark : tone([0, 1, 2].map((i) => tip[i] + (pale[i] - tip[i]) * Math.min(1, t * 1.9)) as RGB, 0.78 + 0.3 * rnd(Math.floor(q * 3) + Math.floor(t * 9) * 5))), { m: 5, flat: 1, sides: 14, rows: 30 });
    for (const [a, b] of [[0.02, 0.07], [0.5, 0.53], [0.93, 0.985]]) { const cut = [0, 1, 2, 3, 4].map((i) => { const t = (a + ((b - a) * i) / 4) * 5, k = Math.min(4, Math.floor(t)), f = t - k; return path[k].map((v, c) => v + (path[k + 1][c] - v) * f) as V3; }); S.lock(cut, (t) => (wide(a + (b - a) * t) + (shut(t) ? 0.0004 : 0.0022)) / SIZE, () => brass, { m: 2, flat: 1, sides: 14, rows: 5 }); }
  }
  else S.sheet(14, 9, (u, v) => { const a = u * Math.PI * 2 * side, t = Math.PI * v; return { p: held(-0.01 + Math.cos(a) * Math.sin(t) * 0.036, -0.032 + Math.sin(a) * Math.sin(t) * 0.032, Math.cos(t) * 0.066), c: tone(CRUST, 0.75 + 0.5 * rnd(Math.floor(u * 6) + Math.floor(v * 5) * 9)) }; }, { m: 0, ring: true, lu: 3, lv: 2 });
  return S.build();
}
/** What goes with a bow: the string, whose middle hangs from bone 20, the arrow that waits on it, from bone 21, and a quiver on the hip. */
function string() {
  const S = new Sculpt(); let now: [number, number, number] = [7, 20, 0]; S.bind = () => now; const spot = (x: number, y: number, z: number) => at(0.8 + NOCK[0] + x, 1.434 + y, z), flax: RGB = [196, 184, 156], shaft: RGB = [186, 150, 102], vane: RGB = [214, 208, 196];
  for (const s of [-1, 1]) S.sheet(5, 3, (u, v) => { const a = u * Math.PI * 2 * s, r = 0.0019; now = [7, 20, 0.3 + 0.7 * v]; return { p: spot(Math.cos(a) * r, Math.sin(a) * r, s * 0.735 * (1 - v) + NOCK[2] * v), c: tone(flax, v > 0.9 ? 0.7 : 1) }; }, { m: 0, ring: true, lu: 1, lv: 2 });
  const turn = (prof: Array<[number, number, RGB]>, m: number, n = 7) => S.sheet(n, prof.length, (u, v) => { const [x, r, c] = prof[Math.round(v * (prof.length - 1))], a = -u * Math.PI * 2; now = [21, 21, 0]; return { p: spot(x, Math.cos(a) * r, NOCK[2] + Math.sin(a) * r), c }; }, { m, ring: true, lu: 1, lv: 1 });
  turn([[-0.006, 0.0004, shaft], [-0.006, 0.0042, tone(shaft, 0.7)], [0.02, 0.0042, shaft], [0.72, 0.0042, shaft], [0.735, 0.0042, tone(shaft, 0.6)]], 5); turn([[0.72, 0.0004, IRON], [0.722, 0.0054, IRON], [0.75, 0.0058, IRON], [0.756, 0.0105, IRON], [0.805, 0.0004, IRON]], 2, 6);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.PI / 2; S.sheet(5, 2, (u, v) => { now = [21, 21, 0]; const r = 0.004 + v * 0.0135 * Math.min(1, (1 - u) * 5) * (0.5 + 0.5 * Math.min(1, u * 3)); return { p: spot(0.022 + u * 0.115 + (1 - v) * 0.012 * (1 - u), Math.cos(a) * r, NOCK[2] + Math.sin(a) * r), c: tone(vane, 0.72 + 0.28 * v) }; }, { m: 0, lu: 1, lv: 1 }); }
  // the quiver leans back along the thigh, clear of the elbow; what sticks out of it is all feather
  const low: V3 = [-0.262, 0.6, -0.03], top: V3 = [-0.172, 1.035, -0.135], A = sub3(top, low), L = Math.hypot(...A), ax: V3 = [A[0] / L, A[1] / L, A[2] / L], U = unit3([ax[1], -ax[0], 0]), V: V3 = [ax[1] * U[2] - ax[2] * U[1], ax[2] * U[0] - ax[0] * U[2], ax[0] * U[1] - ax[1] * U[0]], along = (h: number, x: number, y: number): V3 => at(low[0] + ax[0] * h + U[0] * x + V[0] * y, low[1] + ax[1] * h + U[1] * x + V[1] * y, low[2] + ax[2] * h + U[2] * x + V[2] * y); now = [0, 0, 0];
  const tube = (prof: Array<[number, number, RGB]>, n: number, m: number, x = 0, y = 0, sx = 0, sy = 0, flat = 1) => S.sheet(n, prof.length, (u, v) => { const [h, r, c] = prof[Math.round(v * (prof.length - 1))], a = -u * Math.PI * 2; return { p: along(h, x + sx * h + Math.cos(a) * r, y + sy * h + Math.sin(a) * r * flat), c: tone(c, 0.88 + 0.24 * rnd(Math.floor(u * 9) + Math.round(h * 90))) }; }, { m, ring: true, lu: 3, lv: 4 });
  const hide: RGB = [112, 74, 46], worn: RGB = [84, 54, 34], dark: RGB = [26, 18, 13]; tube([[0, 0.0004, worn], [0.002, 0.026, worn], [0.02, 0.031, worn], [0.05, 0.0325, worn], [0.052, 0.0312, hide], [0.2, 0.035, hide], [0.33, 0.0385, hide], [0.335, 0.041, worn], [0.36, 0.0412, worn], [0.365, 0.039, hide], [0.425, 0.0405, hide], [0.43, 0.0445, worn], [L, 0.0452, worn], [L + 0.001, 0.0392, worn], [L - 0.03, 0.037, dark], [L - 0.031, 0.0004, dark]], 16, 1, 0, 0, 0, 0, 0.84);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.0265 * Math.sqrt((i + 0.4) / 9), x = Math.cos(a) * r, y = Math.sin(a) * r * 0.84, sx = Math.cos(a) * 0.05, sy = Math.sin(a) * 0.05, out = L + 0.12 + 0.045 * rnd(i * 3), foot = L - 0.02, spin = rnd(i) * 6; const X = (h: number) => x + sx * (h - foot), Y = (h: number) => y + sy * (h - foot), c: RGB = i % 3 ? vane : [150, 52, 38];
    S.sheet(4, 3, (u, v) => { const h = [foot, out, out + 0.001][Math.round(v * 2)], q = -u * Math.PI * 2, w = v > 0.9 ? 0.0004 : 0.004; return { p: along(h, X(h) + Math.cos(q) * w, Y(h) + Math.sin(q) * w), c: tone(shaft, 0.8) }; }, { m: 5, ring: true, lu: 1, lv: 1 });
    for (let k = 0; k < 3; k++) { const q = spin + (k / 3) * Math.PI * 2; S.sheet(4, 2, (u, v) => { const h = out - 0.012 - u * 0.092 + (1 - v) * 0.01, w = 0.0035 + v * 0.0135 * Math.min(1, (1 - u) * 4) * (0.55 + 0.45 * Math.min(1, u * 3)); return { p: along(h, X(h) + Math.cos(q) * w, Y(h) + Math.sin(q) * w), c: tone(c, 0.7 + 0.3 * v) }; }, { m: 0, lu: 1, lv: 1 }); }
  }
  // two thongs up to the belt
  for (const [h, X, Y, Z] of [[0.4, -0.158, 1.045, -0.075], [0.27, -0.176, 1.035, -0.02]] as const) { const p = along(h, 0, 0), q = at(X, Y, Z), side: V3 = unit3([ax[1] * (q[2] - p[2]) - ax[2] * (q[1] - p[1]), ax[2] * (q[0] - p[0]) - ax[0] * (q[2] - p[2]), ax[0] * (q[1] - p[1]) - ax[1] * (q[0] - p[0])]); S.lock([p, [(p[0] + q[0]) / 2 + side[0] * 0.02, (p[1] + q[1]) / 2 + side[1] * 0.02, (p[2] + q[2]) / 2 + side[2] * 0.02], q], () => 0.0085 / SIZE, () => worn, { m: 1, flat: 0.35, sides: 6, rows: 5 }); }
  return S.build();
}
const mix3 = (a: number, b: number, c: number, t: number) => (t < 0.35 ? a + ((b - a) * t) / 0.35 : b + ((c - b) * (t - 0.35)) / 0.65);

export function pack(kind: Pack) {
  if (kind === 'string') return string(); if (kind === 'flaskL' || kind === 'loafL' || kind === 'hornL') return tool(kind.slice(0, -1) as Taste, -1);
  if (kind !== 'wood' && kind !== 'iron' && kind !== 'gold' && kind !== 'basket') return tool(kind);
  const S = new Sculpt();
  if (kind === 'basket') {
    // wicker, held before the belly with both hands
    S.bone = 2; const prof: Array<[number, number]> = [[0.02, 1.085], [0.82, 1.085], [0.9, 1.13], [0.96, 1.18], [1, 1.225], [1.04, 1.24], [0.93, 1.24], [0.88, 1.19], [0.02, 1.185]];
    S.sheet(30, prof.length, (u, v) => { const j = Math.round(v * (prof.length - 1)), a = u * Math.PI * 2, [k, y] = prof[j], c = Math.cos(a), s = Math.sin(a), q = (Math.abs(c) ** 3.2 + Math.abs(s) ** 3.2) ** (-1 / 3.2); return { p: at(c * q * 0.175 * k, y, 0.335 + s * q * 0.115 * k), c: tone(STRAW, (j === 5 ? 0.62 : (Math.round(u * 30) + j) % 2 ? 0.66 : 0.92) * (j > 5 ? 0.6 : 1)), ao: j > 6 ? 0.45 : 0.95 }; }, { m: 0, ring: true, lu: 3, lv: 2 });
    for (let k = 0; k < 8; k++) { const x = -0.105 + (k % 4) * 0.07, z = 0.295 + Math.floor(k / 4) * 0.075, r = 0.036 + 0.008 * rnd(k), bread = k % 3 === 0, col: RGB = bread ? CRUST : k % 2 ? [176, 62, 40] : [150, 158, 62]; S.sheet(9, 6, (u, v) => { const a = u * Math.PI * 2, t = Math.PI * v; return { p: at(x + Math.cos(a) * Math.sin(t) * r * (bread ? 1.35 : 1), 1.225 + 0.018 * rnd(k + 3) + Math.cos(t) * r * 0.9, z + Math.sin(a) * Math.sin(t) * r), c: tone(col, 0.8 + 0.3 * rnd(Math.floor(u * 5) + k)) }; }, { m: 0, ring: true, lu: 2, lv: 1 }); }
    return S.build();
  }
  if (kind === 'wood') {
    [[1.13, -0.27], [1.12, -0.41], [1.26, -0.28], [1.25, -0.42], [1.38, -0.34], [1.02, -0.33]].forEach(([y, z], i) => {
      const l = 0.34 + rnd(i) * 0.07, o = (rnd(i + 9) - 0.5) * 0.08, r = (0.058 + rnd(i + 4) * 0.014) / SIZE, tilt = (rnd(i + 2) - 0.5) * 0.05;
      // flat ends: the first and last rows close the cut
      S.lock([at(o - l, y - tilt, z), at(o, y, z), at(o + l, y + tilt, z)], (t) => (t < 0.001 || t > 0.999 ? 0.0005 : r), (t, a) => (t < 0.13 || t > 0.87 ? tone(CUT, t < 0.001 || t > 0.999 ? 0.8 : 1) : tone(BARK, 0.7 + 0.5 * rnd(Math.floor(a * 3) + i * 7))), { m: 1, flat: 1, sides: 9, rows: 9, fall: true });
    });
    for (const s of [-1, 1]) S.lock([at(s * 0.17, 0.95, -0.33), at(s * 0.17, 1.1, -0.5), at(s * 0.17, 1.32, -0.5), at(s * 0.17, 1.46, -0.35), at(s * 0.17, 1.3, -0.2), at(s * 0.17, 1.05, -0.2), at(s * 0.17, 0.95, -0.33)], () => 0.011, () => ROPE, { m: 0, flat: 1, rows: 19, fall: true, far: true });
  } else {
    S.sheet(18, 12, (u, v) => { const a = u * Math.PI * 2, t = v * Math.PI, w = 1 + 0.07 * Math.sin(a * 5 + t * 3), r = Math.sin(t), sag = v > 0.5 ? 1.12 : 0.94; return { p: at(Math.sin(a) * r * 0.21 * w * sag, 1.2 + Math.cos(t) * 0.24, -0.35 + Math.cos(a) * r * 0.155 * w * sag), c: tone(SACK, 0.78 + 0.3 * rnd(Math.floor(u * 18) + Math.floor(v * 12) * 19)), ao: 0.75 + 0.25 * r }; }, { m: 0, ring: true, lu: 3, lv: 2, fall: true });
    // the ore shows over the mouth of the sack
    for (let k = 0; k < 9; k++) { const a = k * 2.4, d = k < 1 ? 0 : 0.05 + 0.075 * rnd(k), r = 0.05 + 0.028 * rnd(k + 5), bright = kind === 'gold' && k % 3 !== 1, c: RGB = bright ? [236, 176, 58] : kind === 'gold' ? [122, 110, 98] : k % 2 ? [132, 92, 74] : [104, 100, 100]; S.sheet(6, 5, (u, v) => { const b = u * Math.PI * 2 + k, t = v * Math.PI, q = r * (0.82 + 0.36 * rnd(k * 31 + Math.floor(u * 6) + Math.floor(v * 5) * 7)); return { p: at(Math.sin(a) * d * 1.2 + Math.sin(b) * Math.sin(t) * q, 1.42 + (0.1 - d) * 0.5 + Math.cos(t) * q, -0.35 + Math.cos(a) * d + Math.cos(b) * Math.sin(t) * q), c: tone(c, 0.75 + 0.5 * rnd(k + Math.floor(u * 6))) }; }, { m: bright ? 2 : 1, ring: true, lu: 1, lv: 1, fall: true }); }
    for (const s of [-1, 1]) S.lock([at(s * 0.1, 1.42, -0.24), at(s * 0.14, 1.52, -0.08), at(s * 0.15, 1.4, 0.13), at(s * 0.13, 1.15, 0.16)], () => 0.016, () => tone(ROPE, 0.8), { m: 1, flat: 0.35, rows: 9, fall: true, far: true });
  }
  return S.build();
}
