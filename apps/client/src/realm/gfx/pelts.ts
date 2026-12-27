import type { V3 } from './faces.js';

/** From the neck to the hem at one place round a pelt, in the rest pose: the first down the spine, the last beside the clasp. The other half is its mirror. */
type Rib = V3[];
/** A wolf skin over the shoulders, a finger above the armour and the cape. */
export const WOLF: Rib[] = [
  [[0, 1.553, -0.071], [0, 1.523, -0.118], [0, 1.468, -0.161], [0, 1.352, -0.176]],
  [[0.052, 1.554, -0.064], [0.081, 1.534, -0.111], [0.11, 1.481, -0.147], [0.119, 1.374, -0.165]],
  [[0.082, 1.557, -0.045], [0.132, 1.547, -0.077], [0.182, 1.522, -0.105], [0.222, 1.452, -0.118]],
  [[0.09, 1.558, -0.01], [0.143, 1.556, -0.014], [0.213, 1.563, -0.016], [0.296, 1.55, -0.012]],
  [[0.086, 1.538, 0.03], [0.13, 1.532, 0.046], [0.179, 1.526, 0.064], [0.232, 1.482, 0.085]],
  [[0.074, 1.504, 0.06], [0.104, 1.499, 0.068], [0.132, 1.486, 0.079], [0.152, 1.436, 0.096]],
];
/** Along the top of a helmet and down the nape: the middle, and either side of it. */
export const MANE: Rib[] = [
  [[0, 1.856, 0.045], [0, 1.873, -0.02], [0, 1.852, -0.08], [0, 1.785, -0.127], [0, 1.69, -0.142], [0, 1.6, -0.146], [0, 1.52, -0.168]],
  [[0.01, 1.852, 0.045], [0.0125, 1.868, -0.02], [0.014, 1.847, -0.078], [0.0145, 1.782, -0.124], [0.015, 1.69, -0.139], [0.016, 1.6, -0.143], [0.018, 1.52, -0.165]],
  [[0.017, 1.843, 0.045], [0.023, 1.856, -0.02], [0.027, 1.835, -0.073], [0.028, 1.775, -0.114], [0.03, 1.69, -0.129], [0.032, 1.6, -0.134], [0.036, 1.52, -0.156]],
];
const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** A place on the cloth of points: `u` from one clasp through the back to the other, -1 to 1; `v` from the neck to the hem, and past it. */
export const spread = (ribs: Rib[], u: number, v: number): V3 => {
  const n = ribs.length - 1, e = ribs[0].length - 1, q = Math.min(n - 1e-4, Math.abs(u) * n), i = Math.floor(q), s = u < 0 ? -1 : 1, w = Math.min(e - 1e-4, Math.max(0, v * e)), j = Math.floor(w), over = Math.max(0, v * e - e), out: V3 = [0, 0, 0];
  const at = (k: number, c: number) => { const m = k < 0 && c === 0 ? -1 : 1, r = ribs[Math.min(n, Math.abs(k))], g = (h: number) => (h < 0 ? 2 * r[0][c] - r[1][c] : h > e ? 2 * r[e][c] - r[e - 1][c] : r[h][c]); return m * (curve(g(j - 1), g(j), g(j + 1), g(j + 2), w - j) + over * (r[e][c] - r[e - 1][c])); };
  for (let c = 0; c < 3; c++) out[c] = curve(at(i - 1, c), at(i, c), at(i + 1, c), i + 2 > n ? 2 * at(n, c) - at(n - 1, c) : at(i + 2, c), q - i);
  out[0] *= s; return out;
};
