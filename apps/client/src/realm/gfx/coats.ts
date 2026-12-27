import type * as T from 'three';
import { CY, CZ, hash, mix, noise, Sculpt, ss, unit, type RGB, type V3 } from './faces.js';
import { MANE, spread, WOLF } from './pelts.js';

/** Hair of the animals and of the furs people wear, tuft by tuft over the body that carries it. */
export type Hair = /** Mane, forelock and tail of a horse. */ 'crin' | /** Winter coat of a wolf. */ 'lobo' | /** The ruff of a stag. */ 'gola' | /** A wolf skin over armour. */ 'wolf' | /** A mantle of bear. */ 'bear' | /** The skin of a bear's head, over the wearer's. */ 'hood' | /** A crest of wolf hair along a helmet. */ 'mane' | /** The fur that lines a coat, on a man and on a woman. */ 'trim' | 'trim~';
/** The body each of them grows on. */
export const UNDER: Record<Hair, string> = { crin: 'horse', lobo: 'wolf', gola: 'deer', wolf: 'guardian', bear: 'berserker', hood: 'bearHood', mane: 'wolfHelm', trim: 'coat', 'trim~': 'coat~' };
const CELL = 0.06, key = (x: number, y: number, z: number) => (Math.floor(x / CELL) + 64) * 65536 + (Math.floor(y / CELL) + 64) * 256 + Math.floor(z / CELL) + 64, dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Which two bones pull at a point, and how much of the second. */ type Pull = [number, number, number];

/** A body as hair sees it: where its skin is, which way it faces and what moves it. */
class Skin {
  private readonly p: Float32Array; private readonly n: Float32Array; private readonly ix: ArrayLike<number>; private readonly cells = new Map<number, number[]>(); private readonly bi: ArrayLike<number>; private readonly bw: ArrayLike<number>;
  /** `kind` keeps to what is made of one material: the fur of a garment and not the leather beside it. */
  constructor(g: T.BufferGeometry, kind = -1) {
    const q = g.getAttribute('position').array, { o, s } = g.userData as { o: number[]; s: number }, C = q instanceof Float32Array ? 3 : 4, N = q.length / C, p = (this.p = new Float32Array(N * 3)), n = (this.n = new Float32Array(N * 3)), M = g.getAttribute('aMat'), ours = (i: number) => kind < 0 || M.array[i * M.itemSize] % 16 === kind, all = g.getIndex()!.array, ix = (this.ix = kind < 0 ? all : Array.from(all).filter((_, i) => ours(all[i - (i % 3)]))), same = new Map<string, number>(), to = new Int32Array(N); this.bi = g.getAttribute('aB').array; this.bw = g.getAttribute('aW').array;
    for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = C === 3 ? q[i * 3 + k] : o[k] + (q[i * 4 + k] / 65535) * s; const w = `${q[i * C]},${q[i * C + 1]},${q[i * C + 2]}`; to[i] = same.get(w) ?? (same.set(w, i), i); }
    for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, m = cross([p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]); for (let e = 0; e < 3; e++) for (let k = 0; k < 3; k++) n[to[ix[i + e]] * 3 + k] += m[k]; }
    for (let i = 0; i < N; i++) if (to[i] === i && ours(i)) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) n[i * 3 + k] /= l; const c = key(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), L = this.cells.get(c); if (L) L.push(i); else this.cells.set(c, [i]); }
    for (let i = 0; i < N; i++) if (to[i] !== i) for (let k = 0; k < 3; k++) n[i * 3 + k] = n[to[i] * 3 + k];
  }
  /** How far a point is from the skin, which way that part of it faces and what moves it. Too far away, `d` is 1. */
  at(x: V3, on: (i: number) => boolean = () => true): { d: number; n: V3; pull: Pull } {
    const n: V3 = [0, 0, 0]; let w = 0, d = 0, best = 9, near = -1; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const v of this.cells.get(key(x[0] + i * CELL, x[1] + j * CELL, x[2] + k * CELL)) ?? []) { if (!on(v)) continue; const a = x[0] - this.p[v * 3], b = x[1] - this.p[v * 3 + 1], c = x[2] - this.p[v * 3 + 2], r = a * a + b * b + c * c, e = Math.exp(-r / 0.0011); if (r < best) { best = r; near = v; } w += e; d += e * (a * this.n[v * 3] + b * this.n[v * 3 + 1] + c * this.n[v * 3 + 2]); for (let q = 0; q < 3; q++) n[q] += e * this.n[v * 3 + q]; }
    return near < 0 || w < 1e-5 ? { d: 1, n: [0, 1, 0], pull: [0, 0, 0] } : { d: d / w, n: unit(n), pull: this.pull(near) };
  }
  pull(v: number): Pull { let a = 0, b = 0; for (let k = 1; k < 4; k++) if (this.bw[v * 4 + k] > this.bw[v * 4 + a]) a = k; for (let k = 0; k < 4; k++) if (k !== a && (b === a || this.bw[v * 4 + k] > this.bw[v * 4 + b])) b = k; const s = this.bw[v * 4 + a] + this.bw[v * 4 + b]; return [this.bi[v * 4 + a], this.bi[v * 4 + b], this.bw[v * 4 + b] / s]; }
  head(v: number) { return this.bi[v * 4] < 23; }
  /** The side of a hide that looks the same way: what is thin has another one right behind. */
  side(n: V3) { return (v: number) => this.n[v * 3] * n[0] + this.n[v * 3 + 1] * n[1] + this.n[v * 3 + 2] * n[2] > 0.05; }
  /** Roots spread evenly over the skin, `much` of them to the square metre at each place. */
  sow(much: (p: V3, n: V3) => number, f: (p: V3, n: V3, id: number) => void) {
    let sum = 0, id = 0, next = 0.5; for (let t = 0; t < this.ix.length; t += 3) {
      const [a, b, c] = [this.ix[t] * 3, this.ix[t + 1] * 3, this.ix[t + 2] * 3], A: V3 = [this.p[a], this.p[a + 1], this.p[a + 2]], u: V3 = [this.p[b] - A[0], this.p[b + 1] - A[1], this.p[b + 2] - A[2]], v: V3 = [this.p[c] - A[0], this.p[c + 1] - A[1], this.p[c + 2] - A[2]], m = cross(u, v), area = Math.hypot(...m) / 2; if (area < 1e-9) continue; const n = m.map((q) => q / area / 2) as V3; sum += area * much([A[0] + (u[0] + v[0]) / 3, A[1] + (u[1] + v[1]) / 3, A[2] + (u[2] + v[2]) / 3], n);
      while (sum > next) { let r = hash(id, 11), s = hash(id, 12); if (r + s > 1) { r = 1 - r; s = 1 - s; } f([A[0] + u[0] * r + v[0] * s, A[1] + u[1] * r + v[1] * s, A[2] + u[2] * r + v[2] * s], n, id++); next++; }
    }
  }
}
interface Lock { long: number; wide: number; rows: number; /** Which way it is combed from a place on. */ comb: (p: V3) => V3; /** How much of its own weight it feels at every step. */ fall: number; /** How far it lifts from the skin. */ lift: number; /** How far it may hang away from it. */ free: number; root: V3; tip: V3; pull?: (p: V3) => Pull; /** Hardly told apart from the ones beside it. */ even?: boolean; /** Short hair that lies flat, of the tone of the skin it grows from. */ short?: boolean; /** How deep its root goes into the skin. */ sink?: number; /** Less than one, a tuft narrows towards its tips more than its picture does. */ slim?: number; far: boolean; on?: (i: number) => boolean }

export function hair(kind: Hair, body: T.BufferGeometry) {
  const S = new Sculpt(), skin = new Skin(body, kind === 'bear' || kind === 'hood' || kind[0] === 't' ? 3 : -1), K = skin; S.size = 1; let now: Pull = [0, 0, 0]; S.bind = () => now; const paint = (c: V3, k: number): RGB => c.map((q) => Math.sqrt(Math.min(1, Math.max(0, q * k))) * 255) as RGB;
  /** One lock: it leaves the root, bends with the body under it and ends in a point. */
  const grow = (from: V3, id: number, o: Lock, K = skin) => {
    const n = o.rows, P: V3[] = [], N: V3[] = [], D: V3[] = [], W: Pull[] = [], h = o.long / (n - 1); let p = from, d = unit(o.comb(from)), a = K.at(p, o.on), side: V3 = [1, 0, 0], last = a.n;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), up = 0.0015 + o.lift * Math.sin(Math.min(1, t * 1.15 + 0.06) * Math.PI) * (0.6 + 0.6 * hash(id, 3)); if (i) { const c = o.comb(p), f = o.fall; d = unit([d[0] * (1 - f) + c[0] * f, d[1] * (1 - f) + c[1] * f, d[2] * (1 - f) + c[2] * f]); if (a.d < 0.6) { const k = dot(d, a.n); if (a.d < up + 0.004 || o.free < 0.01) d = unit([d[0] - a.n[0] * k, d[1] - a.n[1] * k, d[2] - a.n[2] * k]); } p = [p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h]; a = K.at(p, o.on); }
      if (a.d < 0.6) { const over = !i ? -(o.sink ?? (o.short ? 0.0004 : 0.004)) - a.d : a.d < up ? up - a.d : a.d > up + o.free ? up + o.free - a.d : 0; p = [p[0] + a.n[0] * over, p[1] + a.n[1] * over, p[2] + a.n[2] * over]; last = unit([mix(last[0], a.n[0], 0.6), mix(last[1], a.n[1], 0.6), mix(last[2], a.n[2], 0.6)]); } P.push(p); W.push(o.pull ? o.pull(p) : a.d < 0.6 ? a.pull : W[W.length - 1] ?? [0, 0, 0]); D.push(d); N.push(last);
    }
    // four tufts in the picture, either way round
    const s0 = Math.floor(hash(id, 5) * 4) * 0.25, turned = hash(id, 6) < 0.5, tone = o.short ? 0.94 + 0.12 * hash(id, 7) : o.even ? 0.89 + 0.22 * hash(id, 7) : 0.8 + 0.4 * hash(id, 7), wide = o.wide * (0.75 + 0.5 * hash(id, 8)), sway = (hash(id, 9) - 0.5) * 0.24 * o.long;
    S.sheet(3, n, (x, t) => {
      const i = Math.round(t * (n - 1)), e = x * 2 - 1, q = P[i], B = unit(cross(D[i], N[i])), M = unit(cross(B, D[i])); side = B; now = W[i]; const w = wide * (0.72 + 0.28 * Math.sin(Math.min(1, t * 1.9) * Math.PI * 0.5)) * (1 - (o.slim ?? 0) * ss(0.35, 1, t)), r = o.short ? 0 : (1 - Math.abs(e)) * wide * 0.16 * (1 - 0.5 * t), g = sway * t * t, k = o.short ? 1 : o.even ? 0.88 + 0.12 * ss(0, 0.4, t) : 0.7 + 0.3 * ss(0, 0.35, t), u = ss(0.2, 1, t);
      return { p: [q[0] + side[0] * (e * w + g) + M[0] * r, q[1] + side[1] * (e * w + g) + M[1] * r - CY, q[2] + side[2] * (e * w + g) + M[2] * r - CZ], c: paint([mix(o.root[0], o.tip[0], u), mix(o.root[1], o.tip[1], u), mix(o.root[2], o.tip[2], u)], tone * k), ao: o.short ? 0.94 + 0.06 * t : o.even ? 0.7 + 0.3 * ss(0, 0.45, t) : 0.55 + 0.45 * ss(0, 0.45, t), tint: 255, st: [s0 + (turned ? 1 - x : x) * 0.25, t] };
    }, { m: 9, way: kind === 'lobo' || kind === 'gola' ? 10 : 9, lu: 2, lv: 2, flip: true, far: o.far });
  };
  if (kind === 'lobo') {
    // along the back it is dark and long, about the neck it stands out, on the brush it is thickest
    const neck = (p: V3) => { const u = ((p[1] - 0.66) * 0.5 + (p[2] - 0.26) * 0.86) / 0.36; return ss(-0.35, 0.05, u) * ss(0.98, 0.8, u) * ss(0.42, 0.52, p[1]); }, brush = (p: V3) => ss(-0.45, -0.5, p[2]) * ss(0.72, 0.68, p[1]), back = (p: V3) => ss(0.62, 0.72, p[1] - 0.1 * ss(0.25, 0.5, p[2])) * ss(0.12, 0.03, Math.abs(p[0]));
    K.sow((p) => ((p[1] < 0.37 && p[2] > -0.5) || (p[1] > 0.916 && p[2] > 0.5) ? 0 : p[2] > 0.5 && (p[2] - 0.555) * 0.98 - (p[1] - 0.875) * 0.2 > -0.045 ? 0 : 860 + 420 * neck(p) + 1000 * brush(p) + 240 * back(p)) * ss(0.36, 0.48, p[1] + (p[2] < -0.5 ? 1 : 0)), (p, _, id) => {
      const a = neck(p), b = brush(p), r = back(p), low = ss(0.58, 0.46, p[1]) * (1 - b), f = noise(p[2] * 9 + 40, p[1] * 9) - 0.5, root: V3 = [mix(mix(0.28, 0.085, r), 0.45, low), mix(mix(0.245, 0.076, r), 0.4, low), mix(mix(0.2, 0.072, r), 0.315, low)], tip: V3 = [mix(mix(0.4, 0.13, r * 0.8), 0.54, low), mix(mix(0.355, 0.115, r * 0.8), 0.48, low), mix(mix(0.29, 0.105, r * 0.8), 0.385, low)], dark = b * ss(0.42, 0.3, p[1]);
      grow(p, id, { long: (0.054 + 0.034 * a + 0.046 * b + 0.014 * r) * (0.75 + 0.5 * hash(id, 2)), wide: 0.0125 + 0.005 * b, rows: 4, even: true, comb: (q) => (b > 0.4 ? (q[1] > 0.5 ? [q[0] * 2, -0.75, -0.66] : [0, -0.97, -0.25]) : [q[0] * 1.2, -0.5 - low * 1.1 - a * 0.35 + f * 0.5, -1 + low * 0.6]), fall: 0.35, lift: 0.0075 + 0.007 * a + 0.006 * b, free: 0.004, root: root.map((c) => c * (1 - 0.6 * dark)) as V3, tip: tip.map((c) => c * (1 - 0.75 * dark)) as V3, far: id % 2 === 1 });
    });
    // short hair on the face, swept back from the nose, and down the legs; eyes, nose, lips and the inside of the ears stay bare
    const S0 = Math.sin(0.2), C0 = Math.cos(0.2), along = (p: V3): [number, number] => [-(p[1] - 0.875) * S0 + (p[2] - 0.555) * C0, (p[1] - 0.875) * C0 + (p[2] - 0.555) * S0], near = (a: number, b: number, r: number) => Math.exp(-(((a - b) / r) ** 2)), pale: V3 = [0.5, 0.44, 0.35], ash: V3 = [0.115, 0.1, 0.09];
    K.sow((p, n) => {
      const [s, t] = along(p), X = Math.abs(p[0]); if (p[2] < 0.49 || p[1] < 0.77) return 0; const eye = near(X, 0.038, 0.02) * near(s, 0.073, 0.022) * near(t, 0.024, 0.014), ear = p[1] > 0.93; if (eye > 0.3 || s > 0.192 || (s > 0.09 && Math.abs(t + 0.021) < 0.007) || (ear && n[2] > 0.15)) return 0;
      return ear ? 5200 : 6400 + 4200 * ss(0.09, 0.15, s);
    }, (p, n, id) => {
      const [s, t] = along(p), X = Math.abs(p[0]), ear = p[1] > 0.93, cheek = ss(0.085, 0.02, s) * ss(0.03, -0.01, t), top = ear ? 0.75 : Math.min(1, (ss(0, 0.03, t) * ss(0.2, 0.12, s) + 0.5 * ss(0.012, 0.03, t) * ss(0.1, 0.16, s)) * 0.82) * (1 - 0.8 * near(X, 0.028, 0.012) * near(s, 0.055, 0.014) * near(t, 0.045, 0.012)), c: V3 = [mix(pale[0], ash[0], top), mix(pale[1], ash[1], top), mix(pale[2], ash[2], top)]; void n;
      grow(p, 4000 + id, { long: (ear ? 0.015 : mix(0.02, 0.0095, ss(0.07, 0.15, s)) + 0.02 * cheek) * (0.75 + 0.5 * hash(id, 2)), wide: ear ? 0.0052 : mix(0.0074, 0.0042, ss(0.07, 0.15, s)), rows: cheek > 0.4 ? 3 : 2, short: true, comb: (q) => (ear ? [0, 1, -0.1] : [q[0] * 3, 0.2 - 0.75 * cheek - 0.25 * ss(0, -0.02, t), -1]), fall: 0.4, lift: 0.0008 + 0.0035 * cheek, free: 0.003, root: c, tip: c.map((q) => q * 1.06) as V3, far: false });
    });
    K.sow((p) => (p[1] > 0.47 || p[1] < 0.045 || p[2] < -0.5 ? 0 : 3900), (p, _, id) => {
      const k = ss(0.52, 0.2, p[1]) * 0.62, c: V3 = [mix(0.43, 0.29, k), mix(0.375, 0.215, k), mix(0.29, 0.14, k)]; grow(p, 6000 + id, { long: (0.02 + 0.016 * ss(0.2, 0.45, p[1])) * (0.75 + 0.5 * hash(id, 2)), wide: 0.0072, rows: 2, short: true, comb: () => [0, -1, -0.22], fall: 0.4, lift: 0.0008, free: 0.003, root: c, tip: c.map((q) => q * 1.06) as V3, far: false });
    });
  } else if (kind === 'gola') {
    K.sow((p, n) => { const u = ((p[1] - 0.95) * 0.86 + (p[2] - 0.32) * 0.5) / 0.52; return p[2] < 0.2 || p[1] < 0.82 ? 0 : ss(-0.12, 0.1, u) * ss(0.98, 0.85, u) * (1250 + 1500 * ss(-0.35, 0.6, n[2] - n[1] * 0.5)); }, (p, n, id) => {
      const u = ((p[1] - 0.95) * 0.86 + (p[2] - 0.32) * 0.5) / 0.52, under = ss(-0.3, 0.6, n[2] - n[1] * 0.4) * ss(-0.05, 0.22, u) * ss(1, 0.7, u), pale = 0.3 * ss(1.22, 1.38, p[1]) * ss(0, 0.5, n[2]), skin: V3 = [mix(0.27, 0.4, pale), mix(0.128, 0.3, pale), mix(0.056, 0.2, pale)], dark = 0.42 * under * ss(0.9, 0.45, u);
      grow(p, id, { long: (0.045 + 0.06 * under) * (0.75 + 0.5 * hash(id, 2)), wide: 0.0088, rows: 4, even: true, comb: (q) => [q[0] * 1.5, -1, -0.32], fall: 0.4, lift: 0.006, free: 0.009, root: skin.map((c) => c * (1 - 0.7 * dark)) as V3, tip: skin.map((c) => c * (1.04 - dark)) as V3, far: id % 2 === 1 });
    });
  } else if (kind === 'bear') {
    // from the neck outwards and down, and along the arms, which hang most of the time
    const arm = (p: V3) => ss(0.21, 0.27, Math.abs(p[0])); K.sow((p, n) => ((p[0] - Math.sign(p[0]) * Math.min(Math.abs(p[0]), 0.13)) * n[0] + (p[1] - 1.45) * 0.4 * n[1] + (p[2] + 0.01) * n[2] < -0.012 || Math.abs(p[0]) > 0.392 ? 0 : 1420), (p, n, id) => {
      const back = ss(0.02, -0.08, p[2]), f = noise(p[0] * 8 + 40, p[1] * 8 + p[2] * 5) - 0.5, guard = hash(id, 12) < 0.22 ? 1 : 0, v: V3 = [0.1 + 0.045 * f, 0.062 + 0.028 * f, 0.036 + 0.016 * f];
      grow(p, id, { long: (0.092 + 0.03 * guard) * (0.75 + 0.5 * hash(id, 2)) * (1 - 0.3 * arm(p)), wide: 0.0125, rows: 4, comb: (q) => (arm(q) > 0.5 ? [Math.sign(q[0]) * 1.2, -0.5, 0.1 * (hash(id, 13) - 0.5)] : [q[0] * 2.6 + (hash(id, 13) - 0.5) * 0.3, -0.62, (q[2] + 0.01) * 2.8]), fall: 0.3, lift: 0.01 + 0.008 * guard, free: 0.012, on: K.side(n), root: v.map((c) => c * 0.5 * (1 - 0.35 * back)) as V3, tip: v.map((c) => c * (1 - 0.35 * back) * (1 + 0.25 * guard)) as V3, far: id % 2 === 1 });
    });
  } else if (kind === 'hood') {
    // the crown and the nape; the bear's own face keeps its short hair
    K.sow((p, n) => { const out = (p[0] * n[0]) / 0.1 + ((p[1] - 1.72) * n[1]) / 0.2 + ((p[2] + 0.01) * n[2]) / 0.12; return out < 0.25 || p[2] > 0.115 || (p[2] > 0.045 && p[1] < 1.86 && Math.abs(p[0]) < 0.085) || p[1] < 1.47 ? 0 : 1500; }, (p, n, id) => {
      const crown = ss(1.74, 1.86, p[1]), f = noise(p[0] * 9 + 40, p[1] * 8 + p[2] * 5) - 0.5, v: V3 = [0.1 + 0.045 * f, 0.062 + 0.028 * f, 0.036 + 0.016 * f];
      grow(p, id, { long: mix(0.082, 0.034, crown) * (0.78 + 0.44 * hash(id, 2)), wide: mix(0.0125, 0.0095, crown), rows: 4, comb: (q) => (q[1] > 1.85 ? [q[0] * 2.5, 0.05, -1] : [q[0] * 1.2 + (hash(id, 13) - 0.5) * 0.3, -1, q[2] * 1.5 - 0.35]), fall: 0.35, lift: mix(0.012, 0.006, crown), free: 0.012, on: K.side(n), root: v.map((c) => c * 0.52) as V3, tip: v.map((c) => c * (0.85 + 0.2 * crown)) as V3, far: id % 2 === 1 });
    });
  } else if (kind === 'wolf') {
    // the skin itself, cut round the neck and open before the chest, then its hair
    const B = new Sculpt(), at = (u: number, v: number) => spread(WOLF, u, v); B.size = 1; let held: Pull = [2, 2, 0]; B.bind = () => held; B.sheet(37, 9, (u, v) => { const p = at((u * 2 - 1) * 0.985, v * 0.93); held = K.at(p).pull; return { p: [p[0], p[1] - CY, p[2] - CZ], c: paint([0.1, 0.09, 0.077], 1), ao: 0.75 }; }, { m: 3, way: 9, lu: 4, lv: 4, flip: true });
    const own = B.build().full, H = new Skin(own), k = S.pos.length / 3; S.pos.push(...B.pos); S.nor.push(...B.nor); S.col.push(...B.col); S.mat.push(...B.mat); S.bon.push(...B.bon); S.wei.push(...B.wei); S.full.push(...B.full.map((i) => i + k)); S.low.push(...B.low.map((i) => i + k));
    H.sow(() => 3600, (p, _, id) => {
      const spine = ss(0.075, 0.02, Math.abs(p[0]) + 0.03 * noise(p[1] * 20, 3)) * ss(0, -0.06, p[2]), f = noise(p[0] * 9 + 40, p[1] * 8 + p[2] * 5) - 0.5, guard = hash(id, 12) < 0.2 ? 1 : 0, g = (0.15 + 0.08 * f) * (1 - 0.66 * spine);
      grow(p, id, { long: (0.07 + 0.026 * guard) * (0.75 + 0.5 * hash(id, 2)), wide: 0.0112, rows: 4, even: true, comb: (q) => [q[0] * 3 + (hash(id, 13) - 0.5) * 0.35, -0.55, (q[2] + 0.01) * 2.6], fall: 0.3, lift: 0.009 + 0.007 * guard, free: 0.009, root: [g * 0.8, g * 0.72, g * 0.62], tip: [g * 1.08, g * 0.98, g * 0.85], far: id % 2 === 1 }, H);
    });
  } else if (kind === 'trim' || kind === 'trim~') {
    // round the neck and down the opening it falls outwards; at the cuffs, towards the hand
    const cuff = (p: V3) => Math.abs(p[0]) > 0.34; K.sow((p, n) => ((cuff(p) ? (p[1] - 1.42) * n[1] + p[2] * n[2] : p[0] * n[0] + 0.05 * n[1] + (p[2] + 0.02) * n[2]) < -0.004 ? 0 : 4600), (p, n, id) => {
      const f = 0.82 + 0.36 * noise(p[0] * 14 + 40, p[1] * 12 + p[2] * 9), c: V3 = [0.15 * f, 0.103 * f, 0.068 * f];
      grow(p, id, { long: 0.027 * (0.7 + 0.6 * hash(id, 2)), wide: 0.0058, sink: 0.0015, rows: 3, comb: (q) => (cuff(q) ? [Math.sign(q[0]), -0.25, 0] : [q[0] * 2.4, -0.75, (q[2] + 0.03) * 2.4]), fall: 0.35, lift: 0.0055, free: 0.007, on: K.side(n), root: c.map((q) => q * 0.6) as V3, tip: c, far: id % 2 === 1 });
    });
  } else if (kind === 'mane') {
    const N = 250; for (let i = 0; i < N; i++) {
      const v = (i + hash(i, 1)) / N, u = (hash(i, 2) * 2 - 1) * 0.9, p = spread(MANE, u, v), g = 0.15 + 0.1 * (noise(v * 9, u * 3 + 5) - 0.5), w = 0.7 * ss(1.62, 1.5, p[1]); if (v < 0.03) continue;
      grow(p, i, { long: (0.06 + 0.05 * ss(0.1, 0.6, v)) * (0.78 + 0.44 * hash(i, 4)), wide: 0.0115, rows: 5, comb: (q) => (q[1] > 1.8 ? [u * 0.4, 0.55, -1] : [u * 0.35, -1, -0.5]), fall: 0.3, lift: 0.018, free: 0.026, root: [g * 0.52, g * 0.47, g * 0.42], tip: [g, g * 0.9, g * 0.78], pull: () => [3, 2, w], far: i % 2 === 1 });
    }
  } else {
    const CREST: V3[] = [[0, 1.592, 0.2], [0, 1.606, 0.3], [0, 1.735, 0.45], [0, 1.893, 0.612], [0, 1.985, 0.765], [0, 2.066, 0.905], [0, 2.075, 0.96]], black: V3 = [0.017, 0.0125, 0.0105], tan: V3 = [0.05, 0.031, 0.02], crest = (t: number): V3 => { const q = Math.min(CREST.length - 1.001, t * (CREST.length - 1)), i = Math.floor(q), k = q - i; return CREST[i].map((v, c) => mix(v, CREST[i + 1][c], k)) as V3; };
    const M = 168; for (let i = 0; i < M; i++) {
      // most of it falls to the near side; roots along both edges of the crest
      const t = (i + hash(i, 1)) / M, c = crest(t), over = hash(i, 2) < 0.16 ? -1 : 1, x = (hash(i, 4) - 0.5) * 0.034, w = K.at(c, (v) => K.head(v)).pull;
      grow([x, c[1] + 0.004 - Math.abs(x) * 0.25, c[2]], i, { long: (0.2 + 0.15 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) * (over < 0 ? 0.6 : 1) * (0.75 + 0.45 * hash(i, 5)), wide: 0.026, rows: 8, slim: 0.4, comb: (q) => (Math.abs(q[0]) < 0.035 ? [over * 1.1, 0.12, -0.25] : [over * 0.12, -1, -0.12]), fall: 0.55, lift: 0.011, free: 0.02, root: black, tip: tan, pull: () => w, far: i % 2 === 1, on: (v) => K.head(v) });
    }
    for (let i = 0; i < 20; i++) { const x = (hash(i, 21) - 0.5) * 0.052; grow([x, 2.066, 0.965 + hash(i, 22) * 0.035], 300 + i, { long: 0.15 + 0.1 * hash(i, 23), wide: 0.02, rows: 7, slim: 0.4, comb: (q) => [x * 1.6 + 0.12, q[2] < 1.02 ? 0.05 : -0.62, 1], fall: 0.5, lift: 0.009, free: 0.012, root: black, tip: tan, pull: () => [4, 4, 0], far: i % 2 === 1, on: (v) => K.head(v) }); }
    for (let i = 0; i < 74; i++) { const t = hash(i, 31) ** 1.3, a = hash(i, 32) * Math.PI * 2, r = 0.034 - 0.012 * t, c: V3 = [Math.cos(a) * r, 1.43 - 0.17 * t + Math.sin(a) * r * 0.6, -0.835 - 0.12 * t + Math.sin(a) * r * -0.6]; grow(c, 400 + i, { long: (0.98 - 0.25 * t) * (0.72 + 0.34 * hash(i, 33)), wide: 0.033, rows: 10, slim: 0.3, comb: (q) => (q[2] > -0.965 && q[1] > 1.2 ? [Math.cos(a) * 0.25, -0.6, -0.72] : [Math.cos(a) * 0.055, -1, Math.sin(a) * 0.05 + 0.02]), fall: 0.42, lift: 0.004, free: 0.5, root: black, tip: tan, pull: (q) => [5, 6, ss(1.32, 1.02, q[1])], far: i % 2 === 1 }); }
    // feathers behind the fetlocks
    K.sow((p, n) => (p[1] > 0.165 && p[1] < 0.265 && n[2] < -0.2 ? 2600 : 0), (p, _, id) => grow(p, 600 + id, { long: 0.038 + 0.03 * hash(id, 2), wide: 0.015, rows: 4, comb: () => [0, -1, -0.45], fall: 0.3, lift: 0.004, free: 0.02, root: p[0] > 0 && p[2] < 0 ? [0.5, 0.45, 0.38] : black, tip: p[0] > 0 && p[2] < 0 ? [0.6, 0.55, 0.47] : tan, far: true }));
  }
  return S.build();
}
