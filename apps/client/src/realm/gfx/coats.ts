import type * as T from 'three';
import { CY, CZ, hash, mix, noise, Sculpt, ss, unit, type RGB, type V3 } from './faces.js';

/** Hair of the animals, lock by lock over their sculpted bodies. */
export type Hair = /** Mane, forelock and tail of a horse. */ 'crin' | /** Winter coat of a wolf. */ 'lobo' | /** The ruff of a stag. */ 'gola';
/** The body each of them grows on. */
export const UNDER: Record<Hair, 'horse' | 'wolf' | 'deer'> = { crin: 'horse', lobo: 'wolf', gola: 'deer' };
const CELL = 0.06, key = (x: number, y: number, z: number) => (Math.floor(x / CELL) + 64) * 65536 + (Math.floor(y / CELL) + 64) * 256 + Math.floor(z / CELL) + 64, dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Which two bones pull at a point, and how much of the second. */ type Pull = [number, number, number];

/** A body as hair sees it: where its skin is, which way it faces and what moves it. */
class Skin {
  private readonly p: Float32Array; private readonly n: Float32Array; private readonly ix: ArrayLike<number>; private readonly cells = new Map<number, number[]>(); private readonly bi: ArrayLike<number>; private readonly bw: ArrayLike<number>;
  constructor(g: T.BufferGeometry) {
    const q = g.getAttribute('position').array, { o, s } = g.userData as { o: number[]; s: number }, N = q.length / 4, p = (this.p = new Float32Array(N * 3)), n = (this.n = new Float32Array(N * 3)), ix = (this.ix = g.getIndex()!.array), same = new Map<string, number>(), to = new Int32Array(N); this.bi = g.getAttribute('aB').array; this.bw = g.getAttribute('aW').array;
    for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = o[k] + (q[i * 4 + k] / 65535) * s; const w = `${q[i * 4]},${q[i * 4 + 1]},${q[i * 4 + 2]}`; to[i] = same.get(w) ?? (same.set(w, i), i); }
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, m = cross([p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]); for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) n[to[ix[i + e]] * 3 + k] += m[k]; }
    for (let i = 0; i < N; i++) if (to[i] === i) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) n[i * 3 + k] /= l; const c = key(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), L = this.cells.get(c); if (L) L.push(i); else this.cells.set(c, [i]); }
    for (let i = 0; i < N; i++) if (to[i] !== i) for (let k = 0; k < 3; k++) n[i * 3 + k] = n[to[i] * 3 + k];
  }
  /** How far a point is from the skin, which way that part of it faces and what moves it. Too far away, `d` is 1. */
  at(x: V3, on: (i: number) => boolean = () => true): { d: number; n: V3; pull: Pull } {
    const n: V3 = [0, 0, 0]; let w = 0, d = 0, best = 9, near = -1; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const v of this.cells.get(key(x[0] + i * CELL, x[1] + j * CELL, x[2] + k * CELL)) ?? []) { if (!on(v)) continue; const a = x[0] - this.p[v * 3], b = x[1] - this.p[v * 3 + 1], c = x[2] - this.p[v * 3 + 2], r = a * a + b * b + c * c, e = Math.exp(-r / 0.0011); if (r < best) { best = r; near = v; } w += e; d += e * (a * this.n[v * 3] + b * this.n[v * 3 + 1] + c * this.n[v * 3 + 2]); for (let q = 0; q < 3; q++) n[q] += e * this.n[v * 3 + q]; }
    return near < 0 || w < 1e-5 ? { d: 1, n: [0, 1, 0], pull: [0, 0, 0] } : { d: d / w, n: unit(n), pull: this.pull(near) };
  }
  pull(v: number): Pull { let a = 0, b = 0; for (let k = 1; k < 4; k++) if (this.bw[v * 4 + k] > this.bw[v * 4 + a]) a = k; for (let k = 0; k < 4; k++) if (k !== a && (b === a || this.bw[v * 4 + k] > this.bw[v * 4 + b])) b = k; const s = this.bw[v * 4 + a] + this.bw[v * 4 + b]; return [this.bi[v * 4 + a], this.bi[v * 4 + b], this.bw[v * 4 + b] / s]; }
  head(v: number) { return this.bi[v * 4] < 23; }
  /** Roots spread evenly over the skin, `much` of them to the square metre at each place. */
  sow(much: (p: V3, n: V3) => number, f: (p: V3, n: V3, id: number) => void) {
    let sum = 0, id = 0, next = 0.5; for (let t = 0; t < this.ix.length; t += 3) {
      const [a, b, c] = [this.ix[t] * 3, this.ix[t + 1] * 3, this.ix[t + 2] * 3], A: V3 = [this.p[a], this.p[a + 1], this.p[a + 2]], u: V3 = [this.p[b] - A[0], this.p[b + 1] - A[1], this.p[b + 2] - A[2]], v: V3 = [this.p[c] - A[0], this.p[c + 1] - A[1], this.p[c + 2] - A[2]], m = cross(u, v), area = Math.hypot(...m) / 2; if (area < 1e-9) continue; const n = m.map((q) => q / area / 2) as V3; sum += area * much([A[0] + (u[0] + v[0]) / 3, A[1] + (u[1] + v[1]) / 3, A[2] + (u[2] + v[2]) / 3], n);
      while (sum > next) { let r = hash(id, 11), s = hash(id, 12); if (r + s > 1) { r = 1 - r; s = 1 - s; } f([A[0] + u[0] * r + v[0] * s, A[1] + u[1] * r + v[1] * s, A[2] + u[2] * r + v[2] * s], n, id++); next++; }
    }
  }
}
interface Lock { long: number; wide: number; rows: number; /** Which way it is combed from a place on. */ comb: (p: V3) => V3; /** How much of its own weight it feels at every step. */ fall: number; /** How far it lifts from the skin. */ lift: number; /** How far it may hang away from it. */ free: number; root: V3; tip: V3; pull?: (p: V3) => Pull; /** Hardly told apart from the ones beside it. */ even?: boolean; far: boolean; on?: (i: number) => boolean }

export function hair(kind: Hair, body: T.BufferGeometry) {
  const S = new Sculpt(), K = new Skin(body); S.size = 1; let now: Pull = [0, 0, 0]; S.bind = () => now; const paint = (c: V3, k: number): RGB => c.map((q) => Math.sqrt(Math.min(1, Math.max(0, q * k))) * 255) as RGB;
  /** One lock: it leaves the root, bends with the body under it and ends in a point. */
  const grow = (from: V3, id: number, o: Lock) => {
    const n = o.rows, P: V3[] = [], N: V3[] = [], D: V3[] = [], W: Pull[] = [], h = o.long / (n - 1); let p = from, d = unit(o.comb(from)), a = K.at(p, o.on), side: V3 = [1, 0, 0], last = a.n;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), up = 0.0015 + o.lift * Math.sin(Math.min(1, t * 1.15 + 0.06) * Math.PI) * (0.6 + 0.6 * hash(id, 3)); if (i) { const c = o.comb(p), f = o.fall; d = unit([d[0] * (1 - f) + c[0] * f, d[1] * (1 - f) + c[1] * f, d[2] * (1 - f) + c[2] * f]); if (a.d < 0.6) { const k = dot(d, a.n); if (a.d < up + 0.004 || o.free < 0.01) d = unit([d[0] - a.n[0] * k, d[1] - a.n[1] * k, d[2] - a.n[2] * k]); } p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h]; a = K.at(p, o.on); }
      if (a.d < 0.6) { const over = a.d < up ? up - a.d : a.d > up + o.free ? up + o.free - a.d : 0; p = [p[0] + a.n[0] * over, p[1] + a.n[1] * over, p[2] + a.n[2] * over]; last = unit([mix(last[0], a.n[0], 0.6), mix(last[1], a.n[1], 0.6), mix(last[2], a.n[2], 0.6)]); } P.push(p); W.push(o.pull ? o.pull(p) : a.d < 0.6 ? a.pull : W[W.length - 1] ?? [0, 0, 0]); D.push(d); N.push(last);
    }
    const s0 = hash(id, 5) * 0.74, t0 = hash(id, 6) * 0.3, tone = o.even ? 0.86 + 0.28 * hash(id, 7) : 0.62 + 0.76 * hash(id, 7), wide = o.wide * (0.65 + 0.7 * hash(id, 8)), sway = (hash(id, 9) - 0.5) * 0.16 * o.long;
    S.sheet(3, n, (x, t) => {
      const i = Math.round(t * (n - 1)), e = x * 2 - 1, q = P[i], B = unit(cross(D[i], N[i])), M = unit(cross(B, D[i])); side = B; now = W[i]; const w = wide * (0.62 + 0.38 * Math.sin(Math.min(1, t * 1.9) * Math.PI * 0.5)) * (1 - ss(0.45, 1.04, t) * 0.92), r = (1 - Math.abs(e)) * wide * 0.5 * (1 - 0.7 * t), g = sway * t * t, k = o.even ? 0.82 + 0.18 * ss(0, 0.4, t) : 0.5 + 0.5 * ss(0, 0.4, t), u = ss(0.4, 1, t);
      return { p: [q[0] + side[0] * (e * w + g) + M[0] * r, q[1] + side[1] * (e * w + g) + M[1] * r - CY, q[2] + side[2] * (e * w + g) + M[2] * r - CZ], c: paint([mix(o.root[0], o.tip[0], u), mix(o.root[1], o.tip[1], u), mix(o.root[2], o.tip[2], u)], tone * k), ao: (0.42 + 0.58 * ss(0, 0.45, t)) * (1 - 0.2 * Math.abs(e)), tint: 255 * (1 - 0.95 * ss(0.5, 1, t)) * (1 - 0.45 * Math.abs(e)), st: [s0 + x * 0.25, t0 + t * 0.7] };
    }, { m: 9, way: kind === 'crin' ? 9 : 10, lu: 2, lv: 2, flip: true, far: o.far });
  };
  if (kind === 'lobo') {
    // along the back it is dark and long, about the neck it stands out, on the brush it is thickest
    const neck = (p: V3) => { const u = ((p[1] - 0.66) * 0.5 + (p[2] - 0.26) * 0.86) / 0.36; return ss(-0.35, 0.05, u) * ss(0.98, 0.8, u) * ss(0.42, 0.52, p[1]); }, brush = (p: V3) => ss(-0.45, -0.5, p[2]) * ss(0.72, 0.68, p[1]), back = (p: V3) => ss(0.62, 0.72, p[1] - 0.1 * ss(0.25, 0.5, p[2])) * ss(0.12, 0.03, Math.abs(p[0]));
    K.sow((p) => ((p[1] < 0.37 && p[2] > -0.5) || (p[1] > 0.916 && p[2] > 0.5) ? 0 : p[2] > 0.5 && (p[2] - 0.555) * 0.98 - (p[1] - 0.875) * 0.2 > -0.045 ? 0 : 640 + 420 * neck(p) + 1700 * brush(p) + 260 * back(p)) * ss(0.36, 0.48, p[1] + (p[2] < -0.5 ? 1 : 0)), (p, _, id) => {
      const a = neck(p), b = brush(p), r = back(p), low = ss(0.58, 0.46, p[1]) * (1 - b), f = noise(p[2] * 9 + 40, p[1] * 9) - 0.5, root: V3 = [mix(mix(0.24, 0.07, r), 0.42, low), mix(mix(0.21, 0.063, r), 0.37, low), mix(mix(0.17, 0.06, r), 0.29, low)], tip: V3 = [mix(mix(0.4, 0.13, r * 0.8), 0.54, low), mix(mix(0.355, 0.115, r * 0.8), 0.48, low), mix(mix(0.29, 0.105, r * 0.8), 0.385, low)], dark = b * ss(0.42, 0.3, p[1]);
      grow(p, id, { long: (0.054 + 0.034 * a + 0.046 * b + 0.014 * r) * (0.75 + 0.5 * hash(id, 2)), wide: 0.0082 + 0.0025 * b, rows: 6, even: true, comb: (q) => (b > 0.4 ? (q[1] > 0.5 ? [q[0] * 2, -0.75, -0.66] : [0, -0.97, -0.25]) : [q[0] * 1.2, -0.5 - low * 1.1 - a * 0.35 + f * 0.5, -1 + low * 0.6]), fall: 0.35, lift: 0.0075 + 0.007 * a + 0.006 * b, free: 0.004, root: root.map((c) => c * (1 - 0.6 * dark)) as V3, tip: tip.map((c) => c * (1 - 0.75 * dark)) as V3, far: id % 2 === 1 });
    });
  } else if (kind === 'gola') {
    K.sow((p, n) => { const u = ((p[1] - 0.95) * 0.86 + (p[2] - 0.32) * 0.5) / 0.52; return p[2] < 0.2 || p[1] < 0.82 ? 0 : ss(-0.12, 0.1, u) * ss(0.98, 0.85, u) * (520 + 1200 * ss(-0.35, 0.6, n[2] - n[1] * 0.5)); }, (p, n, id) => {
      const u = ((p[1] - 0.95) * 0.86 + (p[2] - 0.32) * 0.5) / 0.52, under = ss(-0.3, 0.6, n[2] - n[1] * 0.4) * ss(-0.05, 0.22, u) * ss(1, 0.7, u); grow(p, id, { long: (0.05 + 0.062 * under) * (0.75 + 0.5 * hash(id, 2)), wide: 0.0088, rows: 6, even: true, comb: (q) => [q[0] * 1.5, -1, -0.32], fall: 0.4, lift: 0.009, free: 0.012, root: [mix(0.25, 0.062, under), mix(0.118, 0.036, under), mix(0.052, 0.022, under)], tip: [mix(0.29, 0.17, under), mix(0.14, 0.1, under), mix(0.063, 0.06, under)], far: id % 2 === 1 });
    });
  } else {
    const CREST: V3[] = [[0, 1.592, 0.2], [0, 1.606, 0.3], [0, 1.735, 0.45], [0, 1.893, 0.612], [0, 1.985, 0.765], [0, 2.066, 0.905], [0, 2.075, 0.96]], black: V3 = [0.017, 0.0125, 0.0105], tan: V3 = [0.05, 0.031, 0.02], crest = (t: number): V3 => { const q = Math.min(CREST.length - 1.001, t * (CREST.length - 1)), i = Math.floor(q), k = q - i; return CREST[i].map((v, c) => mix(v, CREST[i + 1][c], k)) as V3; };
    const M = 168; for (let i = 0; i < M; i++) {
      // most of it falls to the near side; roots along both edges of the crest
      const t = (i + hash(i, 1)) / M, c = crest(t), over = hash(i, 2) < 0.16 ? -1 : 1, x = (hash(i, 4) - 0.5) * 0.034, w = K.at(c, (v) => K.head(v)).pull;
      grow([x, c[1] + 0.004 - Math.abs(x) * 0.25, c[2]], i, { long: (0.2 + 0.15 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) * (over < 0 ? 0.6 : 1) * (0.75 + 0.45 * hash(i, 5)), wide: 0.0155, rows: 8, comb: (q) => (Math.abs(q[0]) < 0.035 ? [over * 1.1, 0.12, -0.25] : [over * 0.12, -1, -0.12]), fall: 0.55, lift: 0.011, free: 0.02, root: black, tip: tan, pull: () => w, far: i % 2 === 1, on: (v) => K.head(v) });
    }
    for (let i = 0; i < 20; i++) { const x = (hash(i, 21) - 0.5) * 0.052; grow([x, 2.066, 0.965 + hash(i, 22) * 0.035], 300 + i, { long: 0.15 + 0.1 * hash(i, 23), wide: 0.0125, rows: 7, comb: (q) => [x * 1.6 + 0.12, q[2] < 1.02 ? 0.05 : -0.62, 1], fall: 0.5, lift: 0.009, free: 0.012, root: black, tip: tan, pull: () => [4, 4, 0], far: i % 2 === 1, on: (v) => K.head(v) }); }
    for (let i = 0; i < 74; i++) { const t = hash(i, 31) ** 1.3, a = hash(i, 32) * Math.PI * 2, r = 0.034 - 0.012 * t, c: V3 = [Math.cos(a) * r, 1.43 - 0.17 * t + Math.sin(a) * r * 0.6, -0.835 - 0.12 * t + Math.sin(a) * r * -0.6]; grow(c, 400 + i, { long: (0.98 - 0.25 * t) * (0.72 + 0.34 * hash(i, 33)), wide: 0.021, rows: 11, comb: (q) => (q[2] > -0.965 && q[1] > 1.2 ? [Math.cos(a) * 0.25, -0.6, -0.72] : [Math.cos(a) * 0.055, -1, Math.sin(a) * 0.05 + 0.02]), fall: 0.42, lift: 0.004, free: 0.5, root: black, tip: tan, pull: (q) => [5, 6, ss(1.32, 1.02, q[1])], far: i % 2 === 1 }); }
    // feathers behind the fetlocks
    K.sow((p, n) => (p[1] > 0.165 && p[1] < 0.265 && n[2] < -0.2 ? 2600 : 0), (p, _, id) => grow(p, 600 + id, { long: 0.038 + 0.03 * hash(id, 2), wide: 0.0085, rows: 4, comb: () => [0, -1, -0.45], fall: 0.3, lift: 0.004, free: 0.02, root: p[0] > 0 && p[2] < 0 ? [0.5, 0.45, 0.38] : black, tip: p[0] > 0 && p[2] < 0 ? [0.6, 0.55, 0.47] : tan, far: true }));
  }
  return S.build();
}
