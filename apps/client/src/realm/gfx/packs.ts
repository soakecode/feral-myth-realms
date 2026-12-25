import { CY, CZ, Sculpt, SIZE, type RGB, type V3 } from './faces.js';
import { pelt, type Pelt } from './pelts.js';

/** What a worker carries on the back or before the chest, and what is held in the right hand; all of it sculpted in the rest pose. */
export type Pack = 'wood' | 'iron' | 'gold' | 'basket' | Tool | Pelt;
export type Tool = 'hammer' | 'pick' | 'broom' | 'ladle' | 'mug' | 'loaf' | 'flask';
const at = (x: number, y: number, z: number): V3 => [x / SIZE, (y - CY) / SIZE, (z - CZ) / SIZE], tone = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k], rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };
/** From the middle of the closed right hand: the haft runs along z and the knuckles look towards -x. */ const held = (x: number, y: number, z: number): V3 => at(-0.8 + x, 1.434 + y, z);
const BARK: RGB = [104, 78, 54], CUT: RGB = [214, 176, 122], ROPE: RGB = [150, 124, 84], SACK: RGB = [128, 106, 78];

const HAFT: RGB = [138, 104, 68], IRON: RGB = [128, 128, 132], STRAW: RGB = [188, 156, 92], CRUST: RGB = [186, 126, 66];
function tool(kind: Tool) {
  const S = new Sculpt(); S.bone = 11; const shut = (t: number) => t < 0.001 || t > 0.999, haft = (a: number, b: number, r = 0.0145) => S.lock([held(0, 0, a), held(0, 0, (a + b) / 2), held(0, 0, b)], (t) => (shut(t) ? 0.0004 : r / SIZE), (t, q) => tone(HAFT, 0.78 + 0.3 * rnd(Math.floor(t * 5) + Math.floor(q * 3) * 7)), { m: 1, flat: 1, sides: 8, rows: 7 });
  if (kind === 'hammer') { haft(-0.1, 0.27); S.lock([held(-0.085, 0, 0.255), held(0, 0, 0.26), held(0.065, 0, 0.255)], (t) => (shut(t) ? 0.0004 : (t < 0.45 ? 0.029 : 0.024) / SIZE), () => IRON, { m: 2, flat: 1, sides: 6, rows: 9 }); }
  else if (kind === 'pick') { haft(-0.34, 0.5, 0.0165); S.lock([held(-0.25, 0, 0.415), held(-0.14, 0, 0.462), held(0, 0, 0.478), held(0.13, 0, 0.464), held(0.225, 0, 0.424)], (t) => (0.005 + 0.027 * Math.sin(Math.PI * t) ** 0.7) / SIZE, (t) => tone(IRON, 0.8 + 0.4 * Math.abs(t - 0.5)), { m: 2, flat: 0.8, sides: 7, rows: 13 }); }
  else if (kind === 'broom') { haft(0.34, -0.92, 0.0135); S.lock([held(0, 0, -0.84), held(0, 0, -0.93), held(0.005, 0, -1.08), held(0.012, 0, -1.22)], (t) => (t > 0.999 ? 0.0004 : mix3(0.016, 0.034, 0.078, t)) / SIZE, (t, q) => tone(STRAW, (t > 0.2 && t < 0.3 ? 0.45 : 0.72) + 0.45 * rnd(Math.floor(q * 7) + Math.floor(t * 3) * 11)), { m: 0, flat: 0.42, sides: 14, rows: 9 }); }
  else if (kind === 'ladle') { haft(0.13, -0.34, 0.0085); S.sheet(12, 7, (u, v) => { const a = u * Math.PI * 2, t = Math.PI * v, r = 0.038; return { p: held(Math.cos(a) * Math.sin(t) * r, Math.sin(a) * Math.sin(t) * r, -0.37 + Math.cos(t) * r * 0.75), c: tone(HAFT, 0.8 + 0.2 * v) }; }, { m: 1, ring: true, lu: 3, lv: 2 }); }
  else if (kind === 'mug') { const prof: Array<[number, number]> = [[0.0004, -0.05], [0.036, -0.05], [0.039, -0.02], [0.04, 0.03], [0.041, 0.055], [0.036, 0.057], [0.034, 0.03], [0.0004, 0.028]]; S.sheet(14, prof.length, (u, v) => { const j = Math.round(v * (prof.length - 1)), a = u * Math.PI * 2, [r, z] = prof[j]; return { p: held(-0.004 + Math.cos(a) * r, -0.036 + Math.sin(a) * r, z), c: j > 6 ? [226, 178, 92] : tone(HAFT, j === 2 || j === 4 ? 0.62 : 0.8 + 0.3 * rnd(Math.floor(u * 7))), ao: j > 5 ? 0.6 : 1 }; }, { m: 1, ring: true, lu: 3, lv: 2, flip: true }); }
  else if (kind === 'flask') {
    // held by the neck, the belly of it under the hand
    const turn = (prof: Array<[number, number, RGB]>, m: number) => S.sheet(18, prof.length, (u, v) => { const a = u * Math.PI * 2, [r, z, c] = prof[Math.round(v * (prof.length - 1))]; return { p: held(Math.cos(a) * r, Math.sin(a) * r, z), c: tone(c, 0.9 + 0.2 * rnd(Math.floor(u * 6))) }; }, { m, ring: true, lu: 3, lv: 2, flip: true });
    const wine: RGB = [168, 26, 30], deep: RGB = [112, 14, 20], glass: RGB = [168, 150, 138]; turn([[0.0004, -0.122, deep], [0.022, -0.121, deep], [0.034, -0.108, wine], [0.039, -0.088, wine], [0.036, -0.068, wine], [0.026, -0.052, deep], [0.0155, -0.042, deep]], 2);
    turn([[0.0165, -0.045, glass], [0.0145, -0.02, glass], [0.0138, 0.03, glass], [0.0142, 0.058, glass], [0.0185, 0.064, glass], [0.0185, 0.071, glass], [0.0118, 0.071, deep], [0.0105, 0.05, deep]], 4); turn([[0.0168, -0.0435, [190, 144, 62]], [0.0198, -0.041, [190, 144, 62]], [0.0192, -0.036, [190, 144, 62]], [0.0156, -0.033, [190, 144, 62]]], 2);
  }
  else S.sheet(14, 9, (u, v) => { const a = u * Math.PI * 2, t = Math.PI * v; return { p: held(-0.01 + Math.cos(a) * Math.sin(t) * 0.036, -0.032 + Math.sin(a) * Math.sin(t) * 0.032, Math.cos(t) * 0.066), c: tone(CRUST, 0.75 + 0.5 * rnd(Math.floor(u * 6) + Math.floor(v * 5) * 9)) }; }, { m: 0, ring: true, lu: 3, lv: 2 });
  return S.build();
}
const mix3 = (a: number, b: number, c: number, t: number) => (t < 0.35 ? a + ((b - a) * t) / 0.35 : b + ((c - b) * (t - 0.35)) / 0.65);

export function pack(kind: Pack) {
  if (kind === 'wolf' || kind === 'bear' || kind === 'hood' || kind === 'mane') return pelt(kind);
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
