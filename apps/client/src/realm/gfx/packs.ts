import { CY, CZ, Sculpt, SIZE, type RGB, type V3 } from './faces.js';

/** What a worker carries on the back, sculpted in rest pose and hung from the chest. */
export type Pack = 'wood' | 'iron' | 'gold';
const at = (x: number, y: number, z: number): V3 => [x / SIZE, (y - CY) / SIZE, (z - CZ) / SIZE], tone = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k], rnd = (i: number) => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };
const BARK: RGB = [104, 78, 54], CUT: RGB = [214, 176, 122], ROPE: RGB = [150, 124, 84], SACK: RGB = [128, 106, 78];

export function pack(kind: Pack) {
  const S = new Sculpt();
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
