import { CY, CZ, hash, mix, noise, Sculpt, ss, unit, type RGB, type V3 } from './faces.js';

/** Pelts worn over the shoulders: hundreds of locks, each lying on the next, combed from the neck outwards. */
export type Pelt = 'wolf' | 'bear' | /** The skin of a bear's head, over the wearer's. */ 'hood' | /** A crest of wolf hair along a helmet. */ 'mane';
/** From the neck to the hem at one place round it, in the rest pose: the first down the spine, the last beside the clasp. The other half is its mirror. */
type Rib = V3[];
const WOLF: Rib[] = [
  [[0, 1.588, -0.086], [0, 1.556, -0.139], [0, 1.468, -0.176], [0, 1.352, -0.186]],
  [[0.055, 1.586, -0.076], [0.084, 1.562, -0.13], [0.112, 1.484, -0.167], [0.12, 1.374, -0.176]],
  [[0.085, 1.58, -0.048], [0.138, 1.574, -0.09], [0.198, 1.54, -0.128], [0.236, 1.452, -0.134]],
  [[0.092, 1.57, -0.01], [0.152, 1.588, -0.014], [0.228, 1.588, -0.016], [0.3, 1.528, -0.012]],
  [[0.088, 1.546, 0.03], [0.138, 1.566, 0.046], [0.196, 1.556, 0.084], [0.246, 1.484, 0.102]],
  [[0.074, 1.504, 0.06], [0.106, 1.51, 0.078], [0.136, 1.49, 0.096], [0.152, 1.436, 0.096]],
];
const BEAR: Rib[] = [
  [[0, 1.578, -0.09], [0, 1.548, -0.158], [0, 1.42, -0.196], [0, 1.2, -0.182]],
  [[0.056, 1.576, -0.082], [0.094, 1.556, -0.15], [0.128, 1.43, -0.182], [0.13, 1.23, -0.162]],
  [[0.09, 1.574, -0.054], [0.154, 1.578, -0.108], [0.224, 1.528, -0.142], [0.258, 1.39, -0.132]],
  [[0.1, 1.566, -0.012], [0.166, 1.6, -0.016], [0.25, 1.592, -0.018], [0.338, 1.494, -0.012]],
  [[0.092, 1.546, 0.034], [0.148, 1.578, 0.06], [0.212, 1.552, 0.108], [0.262, 1.436, 0.112]],
  [[0.072, 1.506, 0.066], [0.104, 1.508, 0.098], [0.122, 1.456, 0.134], [0.108, 1.35, 0.146]],
];
/** From the bear's brow over the crown and down the nape, the first along the middle and the last beside the face. */
const HOOD: Rib[] = [
  [[0, 1.902, 0.105], [0, 1.931, 0.04], [0, 1.904, -0.045], [0, 1.835, -0.112], [0, 1.73, -0.153], [0, 1.62, -0.156], [0, 1.505, -0.176]],
  [[0.04, 1.897, 0.1], [0.05, 1.92, 0.035], [0.055, 1.89, -0.045], [0.058, 1.822, -0.1], [0.06, 1.73, -0.134], [0.06, 1.62, -0.137], [0.064, 1.5, -0.157]],
  [[0.072, 1.868, 0.085], [0.092, 1.882, 0.025], [0.1, 1.836, -0.035], [0.105, 1.768, -0.076], [0.102, 1.71, -0.094], [0.101, 1.62, -0.1], [0.108, 1.5, -0.104]],
  [[0.088, 1.82, 0.075], [0.109, 1.822, 0.03], [0.12, 1.788, -0.01], [0.125, 1.74, -0.026], [0.123, 1.68, -0.034], [0.124, 1.61, -0.036], [0.128, 1.5, -0.048]],
  [[0.09, 1.77, 0.078], [0.11, 1.762, 0.05], [0.12, 1.73, 0.03], [0.121, 1.69, 0.02], [0.12, 1.64, 0.02], [0.12, 1.58, 0.022], [0.124, 1.5, 0.02]],
];
const MANE: Rib[] = [
  [[0, 1.856, 0.045], [0, 1.873, -0.02], [0, 1.852, -0.08], [0, 1.785, -0.127], [0, 1.69, -0.142], [0, 1.6, -0.146], [0, 1.52, -0.168]],
  [[0.01, 1.852, 0.045], [0.0125, 1.868, -0.02], [0.014, 1.847, -0.078], [0.0145, 1.782, -0.124], [0.015, 1.69, -0.139], [0.016, 1.6, -0.143], [0.018, 1.52, -0.165]],
  [[0.017, 1.843, 0.045], [0.023, 1.856, -0.02], [0.027, 1.835, -0.073], [0.028, 1.775, -0.114], [0.03, 1.69, -0.129], [0.032, 1.6, -0.134], [0.036, 1.52, -0.156]],
];
const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** A place on the cloth of points: `u` from one clasp through the back to the other, -1 to 1; `v` from the neck to the hem, and past it. */
const spread = (ribs: Rib[], u: number, v: number): V3 => {
  const n = ribs.length - 1, e = ribs[0].length - 1, q = Math.min(n - 1e-4, Math.abs(u) * n), i = Math.floor(q), s = u < 0 ? -1 : 1, w = Math.min(e - 1e-4, Math.max(0, v * e)), j = Math.floor(w), over = Math.max(0, v * e - e), out: V3 = [0, 0, 0];
  const at = (k: number, c: number) => { const m = k < 0 && c === 0 ? -1 : 1, r = ribs[Math.min(n, Math.abs(k))], g = (h: number) => (h < 0 ? 2 * r[0][c] - r[1][c] : h > e ? 2 * r[e][c] - r[e - 1][c] : r[h][c]); return m * (curve(g(j - 1), g(j), g(j + 1), g(j + 2), w - j) + over * (r[e][c] - r[e - 1][c])); };
  for (let c = 0; c < 3; c++) out[c] = curve(at(i - 1, c), at(i, c), at(i + 1, c), i + 2 > n ? 2 * at(n, c) - at(n - 1, c) : at(i + 2, c), q - i);
  out[0] *= s; return out;
};
const less = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
interface Coat { ribs: Rib[]; /** Locks across, row by row. */ rows: number[]; long: number; /** How long the first row is against the last. */ young?: number; wide: number; lift: number; dark: RGB; pale: RGB; tip: RGB }
const COATS: Record<Pelt, Coat> = {
  wolf: { ribs: WOLF, rows: [30, 34, 38, 42, 44, 46, 44, 40], long: 0.112, wide: 0.0112, lift: 0.0125, dark: [66, 61, 58], pale: [158, 148, 134], tip: [196, 186, 170] },
  bear: { ribs: BEAR, rows: [28, 32, 36, 40, 44, 46, 46, 44, 38], long: 0.138, wide: 0.0128, lift: 0.0155, dark: [48, 34, 25], pale: [104, 76, 52], tip: [150, 116, 80] },
  hood: { ribs: HOOD, rows: [14, 17, 20, 22, 24, 25, 26, 27, 28, 28, 28, 27], long: 0.104, young: 0.42, wide: 0.0104, lift: 0.0095, dark: [58, 41, 29], pale: [112, 82, 56], tip: [150, 116, 80] },
  mane: { ribs: MANE, rows: [7, 9, 10, 11, 12, 12, 13, 13, 13, 12, 11], long: 0.122, young: 0.5, wide: 0.0098, lift: 0.0125, dark: [66, 61, 58], pale: [150, 141, 128], tip: [190, 181, 166] },
};
export function pelt(kind: Pelt) {
  const S = new Sculpt(), C = COATS[kind], n = C.rows.length; S.size = 1; S.bone = 2; if (kind === 'hood' || kind === 'mane') S.bind = (y) => [3, 2, 0.7 * ss(1.62, 1.5, y)];
  C.rows.forEach((count, j) => {
    for (let i = 0; i < count; i++) {
      const id = i + j * 57, r = hash(id, 1), h = hash(id, 2), u0 = Math.max(-0.985, Math.min(0.985, -1 + (2 * (i + 0.25 + 0.5 * (j % 2) + (r - 0.5) * 0.7)) / count)), v0 = (0.86 * (j + (h - 0.5) * 0.7 * (j ? 1 : 0))) / (n - 1), a = spread(C.ribs, u0, v0), b = spread(C.ribs, u0, v0 + 0.1), rail = Math.hypot(...less(b, a)) * 10;
      const L = (C.long * (0.72 + 0.56 * h) * mix(C.young ?? 0.85, 1, Math.min(1, (j * 1.6) / n))) / rail, W = C.wide * (0.6 + 0.8 * r), lift = C.lift * (0.5 + 0.9 * hash(id, 3)), sway = (hash(id, 4) - 0.5) * 0.17, back = 1 - ss(0.05, 0.42, Math.abs(u0) + 0.12 * (noise(u0 * 9, v0 * 5) - 0.5)), tone = 0.25 + 0.75 * noise(u0 * 11 + 40, v0 * 6 + 3), base = [0, 1, 2].map((c) => mix(C.dark[c], C.pale[c], (1 - 0.72 * back) * tone)) as RGB, s0 = hash(id, 5) * 0.74, t0 = hash(id, 6) * 0.3;
      S.sheet(3, 6, (x, t) => {
        const e = x * 2 - 1, v = v0 + L * t, u = Math.max(-0.975, Math.min(0.975, u0 + sway * t * t)), p = spread(C.ribs, u, v), along = less(spread(C.ribs, u + sway * 0.02, v + 0.02), p), side = less(spread(C.ribs, u + 0.02, v), spread(C.ribs, u - 0.02, v)), N = unit(cross(side, along)), B = unit(cross(along, N));
        // a clump swells from the root, lies down on the ones below and ends in a point
        const w = W * (0.62 + 0.38 * Math.sin(Math.min(1, t * 1.9) * Math.PI * 0.5)) * (1 - ss(0.38, 1.04, t) * 0.93), up = 0.002 + lift * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) + (1 - Math.abs(e)) * W * 0.55 * (1 - 0.7 * t), k = 0.42 + 0.7 * ss(0, 0.55, t);
        const c = [0, 1, 2].map((q) => mix(base[q] * k, C.tip[q] * (0.5 + 0.5 * tone), ss(0.5, 1, t) * (0.62 - 0.42 * back))) as RGB;
        return { p: [p[0] + N[0] * up + B[0] * e * w, p[1] + N[1] * up + B[1] * e * w - CY, p[2] + N[2] * up + B[2] * e * w - CZ], c, ao: (0.34 + 0.66 * ss(0, 0.5, t)) * (1 - 0.22 * Math.abs(e)), tint: 255 * (1 - 0.95 * ss(0.42, 1, t)) * (1 - 0.5 * Math.abs(e)), st: [s0 + x * 0.25, t0 + t * 0.7] };
      }, { m: 9, way: 9, lu: 2, lv: 2, flip: true, far: (i + j) % 2 === 1 });
    }
  });
  return S.build();
}
