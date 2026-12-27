import * as T from 'three';
import { BODIES, face, FEET, type Solid, type Solids } from '../world/solids.js';
import type { Perch, Plan } from '../world/rooms.js';
import { rng } from '../world/gen.js';
import { depthMaterial, material, U } from './glsl.js';
import type { View } from './view.js';

/** Texture layers. */
export const M = { rock: 2, dirt: 3, stone: 4, cobble: 5, bark: 6, wood: 7, tile: 8, plaster: 9, thatch: 10, cloth: 12, iron: 13, banner: 14, glow: 15, pane: 16, ember: 17, glaze: 18, brass: 19, wax: 20, crust: 21, /** Rubble under a coat of limewash. */ lime: 22, /** Living leaves; `drape` has to say how far across and along each point is. */ leaf: 23 } as const;
/** Metres that one repeat of each cover takes up. */
export const SCALE: Record<number, number> = { 2: 3.2, 3: 2, 4: 2.5, 5: 2, 6: 1.1, 7: 1.5, 8: 2.1, 9: 3, 10: 1.9, 12: 1.4, 13: 1, 14: 1.4, 15: 1, 16: 1, 17: 1, 18: 0.6, 19: 0.6, 20: 0.4, 21: 0.5, 22: 2.5, 23: 0.6 };
/** Metres that come off every edge of a piece, by what it is made of and how thin it is. */
const trim = (l: number, m: number) => (l === M.wood || l === M.bark ? (m < 0.022 ? 0 : Math.min(0.016, m * 0.15)) : l === M.stone || l === M.cobble || l === M.rock ? (m < 0.06 ? 0 : Math.min(0.055, m * 0.13)) : l === M.iron || l === M.brass ? (m < 0.03 ? 0 : Math.min(0.008, m * 0.2)) : l === M.cloth ? (m < 0.02 ? 0 : Math.min(0.045, m * 0.4)) : l === M.plaster || l === M.glaze || l === M.wax ? (m < 0.03 ? 0 : Math.min(0.02, m * 0.2)) : l === M.thatch ? Math.min(0.07, m * 0.25) : l === M.ember ? m * 0.3 : 0);
/** How far its corners stand from where a rule would put them: nothing here came out of a machine. */
const skew = (l: number, m: number) => (l === M.wood ? Math.min(0.009, m * 0.05) : l === M.stone || l === M.rock || l === M.cobble ? Math.min(0.022, m * 0.045) : l === M.cloth || l === M.thatch ? Math.min(0.03, m * 0.12) : 0);
const JOG = new Float64Array(24), SIDES4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const, TAU = Math.PI * 2;
/** A way to point and two sideways, square to it. */ const axes = (d?: V): [V, V, V] => { if (!d) return [[0, 1, 0], [1, 0, 0], [0, 0, -1]]; const X = crossed(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d); return [d, X, crossed(d, X)]; };
const crossed3 = (a: V): V => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, crossed = (a: V, b: V): V => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0], l = Math.sqrt(x * x + y * y + z * z); return l > 1e-12 ? [x / l, y / l, z / l] : [0, 0, 0]; }, lead = (a: V, b: V): V => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
type V = [number, number, number];
export type TintIn = number | [number, number, number];
export interface Fire { x: number; y: number; z: number; s: number; /** Burns under this roof and lights nothing outside it. */ in?: Plan; /** No bonfire: a candle, embers. */ low?: boolean; /** Height of a candle's flame. */ wick?: number; /** Hangs high in a tall room and lights all of it. */ tall?: boolean; /** Seen, but too small to light anything. */ mute?: boolean; /** Someone lit it or put it out by hand. */ hand?: boolean }
/** An opening in a wall: middle, foot, width and height, along the wall and above its base. */
export interface Hole { x: number; y: number; w: number; h: number; door?: boolean }
/** Daylight coming in: middle of the opening, the way it looks into the room, its area, how open it is and the heights it lights. */
export interface Pane { x: number; y: number; z: number; nx: number; nz: number; a: number; k: number; y0: number; y1: number }
export interface BoxOpt { t?: TintIn; solid?: boolean; rot?: number; ao?: number; thin?: boolean; along?: boolean; /** Metres taken off every edge, when it is not what the stuff asks for. */ bev?: number; /** Its corners stay where they should: something is laid on it. */ even?: boolean }
/** Radius and height. */ export type Ring = readonly [r: number, h: number];

/** Steps between the size of a wall and that of a nail, in metres. */
export const SIZES = [2.4, 1.6, 1.05, 0.7, 0.46, 0.3, 0.2, 0.13, 0.085, 0.055, 0];
/** Assembles real-size carpentry and masonry into one mesh, registering collisions as it goes. */
/** A list of numbers that grows by itself. The places of the island add up to millions of them, and plain arrays made the start wait for it. */
class Run<A extends Float64Array | Float32Array | Uint32Array | Uint16Array | Uint8Array> {
  length = 0; private size: number;
  constructor(public a: A) { this.size = a.length; }
  /** Makes room for `k` more and gives back where the first one goes. */
  room(k: number) { const o = this.length, n = o + k; if (n > this.size) this.grow(n); this.length = n; return o; }
  private grow(n: number) { this.size = Math.max(n, this.size * 2); const b = new (this.a.constructor as new (n: number) => A)(this.size); b.set(this.a as never); this.a = b; }
  /** Those there are, without the room left over. */
  get all() { return this.a.subarray(0, this.length) as A; }
}
interface Lists { p: Run<Float64Array>; n: Run<Float32Array>; u: Run<Float32Array>; c: Run<Float32Array>; l: Run<Uint8Array>; e: Run<Uint16Array>; i: Run<Uint32Array>; s: Run<Uint8Array> }
/** Room for so many corners to begin with. */
const lists = (k: number): Lists => ({ p: new Run(new Float64Array(k * 3)), n: new Run(new Float32Array(k * 4)), u: new Run(new Float32Array(k * 2)), c: new Run(new Float32Array(k * 4)), l: new Run(new Uint8Array(k * 4)), e: new Run(new Uint16Array(k * 2)), i: new Run(new Uint32Array(k * 6)), s: new Run(new Uint8Array(k * 2)) });
const apart = (v: V, w: V) => { const x = v[0] - w[0], y = v[1] - w[1], z = v[2] - w[2]; return Math.sqrt(x * x + y * y + z * z); }, span = (v: V, w: V, x: V, y: V) => Math.min(65000, Math.max(apart(v, w), apart(x, y)) * 1000);
export class Builder {
  private readonly p: Run<Float64Array>; private readonly n: Run<Float32Array>; private readonly u: Run<Float32Array>; private readonly c: Run<Float32Array>; private readonly l: Run<Uint8Array>; private readonly e: Run<Uint16Array>; private readonly i: Run<Uint32Array>; /** Which triangles are worth drawing only from near. */ private readonly s: Run<Uint8Array>;
  /** Lists already grown, from one place to the next while the island is raised. */ static spare: Lists[] | null = null; private slight = false; /** What is being drawn is no thicker than a sheet: it goes in twice, once each way round, since the card leaves out whatever looks away. */ private sheet = false;
  readonly fires: Fire[] = [];
  /** What lies under the roofs raised here. */ readonly rooms: Plan[] = [];
  /** Seats and posts in the open. */ readonly perches: Perch[] = []; /** Ground dug over: middle and reach. */ readonly dug: Array<[x: number, z: number, r: number]> = []; /** Where the hens sleep, and the way their ramp looks. */ readonly coops: Array<[x: number, z: number, yaw: number]> = [];
  /** Furniture: low pieces do not push the camera about. */ inner = false; plan: Plan | null = null; /** Which door leaf is being made. */ leaf = 0; private even = false;
  /** Whatever is drawn stops a body just where it is drawn, unless it says otherwise. */ firm = false;
  readonly r: () => number; /** Small differences between one piece and the next: how many are asked for changes nothing else. */ readonly q: () => number; /** Shade shared by the stretches of one piece. */ private tone = 0; /** What goes in the spare number of the normal: 127 when the edges of a piece are cut for real, and how much a candle glows. */ private mark = 0;
  private f = { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 };
  /** Height at which the work began. */ private readonly y0: number;
  constructor(readonly solids: Solids | null, x: number, y: number, z: number, yaw = 0, readonly group = 0, seed = 1) { ({ p: this.p, n: this.n, u: this.u, c: this.c, l: this.l, e: this.e, i: this.i, s: this.s } = Builder.spare?.pop() ?? lists(256)); this.y0 = y; this.f = { x, y, z, c: Math.cos(yaw), s: Math.sin(yaw), yaw }; this.r = rng(seed * 7919 + 13); this.q = rng(seed * 6007 + 71); }

  /** What it drew is already with the card: its lists go to whoever comes next. */
  private lend() { if (!Builder.spare) return; const { p, n, u, c, l, e, i, s } = this; for (const r of [p, n, u, c, l, e, i, s]) r.length = 0; Builder.spare.push({ p, n, u, c, l, e, i, s }); }
  /** While `f` runs, what is drawn is too small to be missed from afar. */
  lesser(f: () => void, on = true) { const o = this.slight; this.slight = o || on; f(); this.slight = o; }
  /** While `f` runs, what is drawn can be seen from both sides, or only from the one it looks to. */
  open(f: () => void, on = true) { const o = this.sheet; this.sheet = on; f(); this.sheet = o; }
  /** Work inside a child frame. */
  in(x: number, y: number, z: number, yaw: number, fn: () => void) {
    const o = this.f, w = this.w([x, y, z]), a = o.yaw + yaw; this.f = { x: w[0], y: w[1], z: w[2], c: Math.cos(a), s: Math.sin(a), yaw: a }; fn(); this.f = o;
  }
  /** The same, for work that is done a little at a time. */
  *slowly(x: number, y: number, z: number, yaw: number, job: Generator<void>): Generator<void> { let mine = this.f; this.in(x, y, z, yaw, () => { mine = this.f; }); for (;;) { const o = this.f; this.f = mine; const done = job.next().done; this.f = o; if (done) return; yield; } }
  w(v: V): V { const f = this.f; return [f.x + v[0] * f.c + v[2] * f.s, f.y + v[1], f.z - v[0] * f.s + v[2] * f.c]; }
  /** Where the frame stands in the world. */
  here() { const f = this.f; return { x: f.x, y: f.y, z: f.z, c: f.c, s: f.s, yaw: f.yaw }; }
  /** Terrain height under a local point, relative to the frame. */
  ground(x: number, z: number) { const w = this.w([x, 0, z]); return this.solids ? this.solids.ground.y(w[0], w[2]) - this.f.y : 0; }

  /** `edge` names the sides that end in a corner of the piece: all of them, only the two across it, only the two along it, or none. */
  quad(a: V, b: V, c: V, d: V, nrm: V, layer: number, tint: TintIn = 1, uv?: number[], ao: number[] = [1, 1, 1, 1], edge: 'all' | 'ends' | 'sides' | 'none' = 'all') {
    const h = this.p.room(12), o = h / 3, g = this.n.room(16), z = this.u.room(8); this.c.room(16); this.l.room(16);
    const p = this.p.a, n = this.n.a, U = this.u.a, C = this.c.a, l = this.l.a, k = 1 / SCALE[layer], j = (this.tone || this.shade()) * 127, f = this.f, nx = nrm[0] * f.c + nrm[2] * f.s, ny = nrm[1], nz = -nrm[0] * f.s + nrm[2] * f.c, one = typeof tint === 'number';
    const tr = Math.min(255, (one ? tint : tint[0]) * j), tg = Math.min(255, (one ? tint : tint[1]) * j), tb = Math.min(255, (one ? tint : tint[2]) * j), all = edge === 'all' || edge === 'sides', none = edge === 'none' || edge === 'sides';
    for (let m = 0; m < 4; m++) {
      const v = m === 0 ? a : m === 1 ? b : m === 2 ? c : d, P = h + m * 3, N = g + m * 4, u = z + m * 2; p[P] = f.x + v[0] * f.c + v[2] * f.s; p[P + 1] = f.y + v[1]; p[P + 2] = f.z - v[0] * f.s + v[2] * f.c; n[N] = nx * 127; n[N + 1] = ny * 127; n[N + 2] = nz * 127; n[N + 3] = this.mark; U[u] = uv ? uv[m * 2] * k : 0; U[u + 1] = uv ? uv[m * 2 + 1] * k : 0;
      C[N] = tr; C[N + 1] = tg; C[N + 2] = tb; C[N + 3] = ao[m] * 255; l[N] = layer; l[N + 1] = this.leaf; l[N + 2] = all ? (m === 1 || m === 2 ? 255 : 0) : 128; l[N + 3] = none ? 128 : m > 1 ? 255 : 0;
    }
    // how far apart the sides are, in millimetres, so that a worn edge is as wide on a crate as on a tower
    const S = span(a, b, c, d), R = span(b, c, d, a), q = this.e.room(8), E = this.e.a; E[q] = E[q + 2] = E[q + 4] = E[q + 6] = S; E[q + 1] = E[q + 3] = E[q + 5] = E[q + 7] = R; const ex = p[h + 6] - p[h], ey = p[h + 7] - p[h + 1], ez = p[h + 8] - p[h + 2], gx = p[h + 9] - p[h + 3], gy = p[h + 10] - p[h + 4], gz = p[h + 11] - p[h + 5], /* by its diagonals: a side may have shrunk to a point */ out = (ey * gz - ez * gy) * nx + (ez * gx - ex * gz) * ny + (ex * gy - ey * gx) * nz >= 0, two = this.sheet || ((layer === M.pane || layer === M.glow || layer === M.cloth || layer === M.banner) && !this.mark), small = +this.slight; for (let t = two ? 4 : 2, w = this.s.room(t); t--; w++) this.s.a[w] = small;
    if (out || two) this.join(o, o + 1, o + 2, o, o + 2, o + 3); if (!out || two) this.join(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  private join(a: number, b: number, c: number, d: number, e: number, f: number) { const k = this.i.room(6), I = this.i.a; I[k] = a; I[k + 1] = b; I[k + 2] = c; I[k + 3] = d; I[k + 4] = e; I[k + 5] = f; }
  /** No two pieces take the same colour. */
  private shade() { return this.even ? 1 : 0.94 + this.r() * 0.12; }
  /** One point of a rounded skin. */
  private vert(v: V, n: V, u: number, w: number, layer: number, t: TintIn, ao: number, tone: number, sway = this.leaf, up = 128, along = 128): number {
    const f = this.f, k = 1 / SCALE[layer], one = typeof t === 'number', j = 127 * tone, h = this.p.room(3), g = this.n.room(4), z = this.u.room(2), P = this.p.a, N = this.n.a; P[h] = f.x + v[0] * f.c + v[2] * f.s; P[h + 1] = f.y + v[1]; P[h + 2] = f.z - v[0] * f.s + v[2] * f.c; N[g] = (n[0] * f.c + n[2] * f.s) * 127; N[g + 1] = n[1] * 127; N[g + 2] = (-n[0] * f.s + n[2] * f.c) * 127; N[g + 3] = this.mark; this.u.a[z] = u * k; this.u.a[z + 1] = w * k;
    this.c.room(4); this.l.room(4); const q = this.e.room(2), C = this.c.a, L = this.l.a; C[g] = Math.min(255, (one ? t : t[0]) * j); C[g + 1] = Math.min(255, (one ? t : t[1]) * j); C[g + 2] = Math.min(255, (one ? t : t[2]) * j); C[g + 3] = ao * 255; L[g] = layer; L[g + 1] = sway; L[g + 2] = along; L[g + 3] = up; this.e.a[q] = this.e.a[q + 1] = 65000; return h / 3;
  }
  /** Joins three points already there, whichever way round makes them face where they look. */
  private tri(a: number, b: number, c: number) {
    const p = this.p.a, n = this.n.a, A = a * 3, B = b * 3, C = c * 3, ex = p[B] - p[A], ey = p[B + 1] - p[A + 1], ez = p[B + 2] - p[A + 2], gx = p[C] - p[A], gy = p[C + 1] - p[A + 1], gz = p[C + 2] - p[A + 2], X = ey * gz - ez * gy, Y = ez * gx - ex * gz, Z = ex * gy - ey * gx; if (X * X + Y * Y + Z * Z < 1e-15) return; if (this.sheet) { const w = this.s.room(2); this.s.a[w] = this.s.a[w + 1] = +this.slight; this.join(a, b, c, a, c, b); return; } const t = this.s.room(1); this.s.a[t] = +this.slight;
    const i = a * 4, j = b * 4, k = c * 4, out = X * (n[i] + n[j] + n[k]) + Y * (n[i + 1] + n[j + 1] + n[k + 1]) + Z * (n[i + 2] + n[j + 2] + n[k + 2]) >= 0, w = this.i.room(3), I = this.i.a; I[w] = a; I[w + 1] = out ? b : c; I[w + 2] = out ? c : b;
  }
  private strip(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  solid(x: number, y: number, z: number, w: number, h: number, d: number, rot = 0, round = false, thin = false, more: Partial<Solid> = {}) {
    if (!this.solids) return; const p = this.w([x, y, z]), a = this.f.yaw + rot;
    this.solids.add({ x: p[0], z: p[2], hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), y0: p[1], y1: p[1] + h, round, group: this.group, thin, soft: this.inner && h < 1.25, ...more });
  }
  /** What stands overhead: timbers of a ceiling, which nobody touches but the view has to stay clear of. */
  over(x: number, y: number, z: number, w: number, h: number, d: number) { this.solid(x, y, z, w, h, d, 0, false, true, { soft: false }); }
  /** What a body meets of a slanted piece: its top goes from `y` at the near side up `rise` to the far one (+z once turned). A slab `thick` metres deep or, without it, solid down to `foot`. */
  slope(x: number, y: number, z: number, w: number, d: number, rise: number, rot = 0, thick = 0, foot = y, more: Partial<Solid> = {}) { this.solid(x, thick ? y + rise - thick : foot, z, w, thick || y + rise - foot, d, rot, false, false, { soft: false, fall: rise, sag: thick ? rise : 0, ...more }); }
  /** What a body meets of a timber between two points, whichever way it leans. */
  bar(a: V, b: V, th: number, th2 = th, more: Partial<Solid> = {}) {
    if (!this.solids) return; if (b[1] < a[1]) [a, b] = [b, a]; const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], H = Math.hypot(x, z), yaw = Math.atan2(x, z), mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2; more = { thin: true, soft: this.inner, ...more };
    if (H < 0.02) this.solid(a[0], a[1], a[2], th2, y, th, 0, false, true, more); else if (y < H * 0.03) this.solid(mx, a[1] - th2 / 2, mz, th, th2, H, yaw, false, true, more); else if (y < H) { const k = Math.hypot(H, y) / H, v = th2 * k; this.slope(mx, a[1] + v / 2, mz, th, H, y, yaw, v, 0, more); }
    else { const p = this.w(a), q = this.w(b), r = (th + th2) * 0.27; this.solids.add({ x: p[0], z: p[2], hw: r, hd: r, c: 1, s: 0, y0: p[1], y1: q[1], round: false, group: this.group, thin: true, ax: q[0] - p[0], az: q[2] - p[2], ...more }); }
  }
  /** A ramp that winds about the middle of the frame: from a bearing, so far round, between two radii and two heights. */
  wind(from: number, turn: number, eye: number, out: number, y0: number, y1: number, deep: number, more: Partial<Solid> = {}) {
    if (!this.solids) return; const o = this.w([0, 0, 0]), n = Math.ceil(Math.abs(turn) / 0.8), q = turn / n, r = (y1 - y0) / n; for (let k = 0; k < n; k++) this.solids.add({ x: o[0], z: o[2], hw: out, hd: out, c: 1, s: 0, y0: o[1] + y0 + r * k, y1: o[1] + y0 + r * (k + 1), round: false, group: this.group, thin: false, eye, from: this.f.yaw + from + q * k, turn: q, deep, ...more });
  }
  /**
   * A straight flight towards +z, its first riser at the frame: bodies go up it as up a ramp drawn through the middle of its steps, and feet find each step.
   * `thick`: how deep the treads are when nothing fills them below.
   */
  flight(n: number, run: number, rise: number, w: number, thick = 0) {
    for (let k = 0; k < n; k++) this.solid(0, thick ? (k + 1) * rise - thick : 0, (k + 0.5) * run, w, thick || (k + 1) * rise, run + 0.01, 0, false, false, { use: FEET, soft: false });
    this.slope(0, 0, ((n - 1) * run) / 2, w, n * run, n * rise, 0, thick ? thick + rise : 0, 0, { use: BODIES }); const e = thick || n * rise; this.solid(0, n * rise - e, (n - 0.25) * run, w, e, run / 2 + 0.02, 0, false, false, { use: BODIES, soft: false });
  }
  /** Makes one drawn face solid just as it is. */
  hard(v: V[], more: Partial<Solid> = {}) { if (this.solids) this.solids.add(face(v.map((p) => this.w(p)), this.group, more)); }
  /** Something round and soft, a sack or a heap, which is drawn as a skin. */
  lump(x: number, y: number, z: number, r: number, h: number) { if (this.auto) this.solid(x, y, z, r * 2, h, r * 2, 0, true); }
  private get auto() { return this.firm && !this.inner; }
  /** While `f` runs, everything drawn is solid, or only what says so. */
  as<A>(firm: boolean, f: () => A): A { const o = this.firm; this.firm = firm; const a = f(); this.firm = o; return a; }
  /** While `f` runs, solids count as furniture or as walls. */
  soft(on: boolean, f: () => void) { const o = this.inner; this.inner = on; f(); this.inner = o; }
  /** Ground that belongs to a building: whoever walks by goes round it, and only a door leads in. */
  plot(x: number, z: number, w: number, d: number, round = false) { if (!this.solids) return; const p = this.w([x, 0, z]), f = this.f; this.solids.plots.add({ x: p[0], z: p[2], hw: w / 2, hd: d / 2, c: f.c, s: f.s, y0: -1e3, y1: 1e3, round, group: this.group, thin: false }); }
  /** Digs over a patch: nothing grows there by itself. */
  bed(x: number, z: number, w: number, d: number) { if (!this.solids) return; const p = this.w([x, 0, z]), { c, s } = this.f, r = Math.hypot(w, d) / 2; this.solids.ground.tread(p[0], p[2], r, (X, Z) => { const u = X - p[0], v = Z - p[2]; return Math.min(w / 2 - Math.abs(u * c - v * s), d / 2 - Math.abs(u * s + v * c)) - 1.2; }); this.dug.push([p[0], p[2], r]); }
  /**
   * One face of a wall, flat or curved, with its openings cut out: `at` places a point of the unrolled face and `nor` says where it looks.
   * `us` and `vs` are the lines it is cut along; `cell` cuts it finer, for light that is worked out at the corners.
   */
  skin(at: (u: number, v: number) => V, nor: (u: number, v: number) => V, us: number[], vs: number[], holes: Hole[], layer: number, t: TintIn, o: { ao?: (v: number, u: number) => number; cell?: number; uv?: (u: number, v: number) => [number, number]; bent?: boolean; /** Nobody gets through it: every piece stops a body just where it is drawn. */ solid?: boolean | Partial<Solid> } = {}) {
    const cut = (a: number[], up: boolean) => {
      const lo = a[0], hi = a[a.length - 1], out = [lo]; for (const v of [...a, ...holes.flatMap((h) => (up ? [h.y, h.y + h.h] : [h.x - h.w / 2, h.x + h.w / 2]))].filter((v) => v >= lo && v <= hi).sort((p, q) => p - q)) { const p = out[out.length - 1]; if (v - p < 0.01) continue; const n = o.cell ? Math.ceil((v - p) / o.cell - 0.01) : 1; for (let i = 1; i <= n; i++) out.push(p + ((v - p) * i) / n); }
      return out;
    }, X = cut(us, false), Y = cut(vs, true), keep = this.even, s = this.r() * 4, x0 = X[0], x1 = X[X.length - 1], y0 = Y[0], y1 = Y[Y.length - 1], W = Math.min(65000, (x1 - x0) * 1000), H = Math.min(65000, (y1 - y0) * 1000), uv = o.uv ?? ((u: number, v: number) => [s + u, -v]);
    this.even = true;
    for (let i = 0; i < X.length - 1; i++) for (let k = 0; k < Y.length - 1; k++) {
      const a = X[i], b = X[i + 1], c = Y[k], d = Y[k + 1], mx = (a + b) / 2, my = (c + d) / 2; if (holes.some((h) => Math.abs(mx - h.x) < h.w / 2 && my > h.y && my < h.y + h.h)) continue;
      if (o.solid) this.hard([at(a, c), at(b, c), at(b, d), at(a, d)], o.solid === true ? {} : o.solid); const A = o.ao; this.quad(at(a, c), at(b, c), at(b, d), at(a, d), nor(mx, my), layer, t, [...uv(a, c), ...uv(b, c), ...uv(b, d), ...uv(a, d)], A ? [A(c, a), A(c, b), A(d, b), A(d, a)] : undefined);
      const n = this.n.length - 16, l = this.l.length - 16, e = this.e.length - 8, f = this.f; [[a, c], [b, c], [b, d], [a, d]].forEach(([u, v], m) => {
        if (o.bent) { const q = nor(u, v), N = this.n.a; N[n + m * 4] = (q[0] * f.c + q[2] * f.s) * 127; N[n + m * 4 + 1] = q[1] * 127; N[n + m * 4 + 2] = (-q[0] * f.s + q[2] * f.c) * 127; }
        const L = this.l.a, E = this.e.a; L[l + m * 4 + 2] = o.bent ? 128 : ((u - x0) / (x1 - x0)) * 255; L[l + m * 4 + 3] = ((v - y0) / (y1 - y0)) * 255; E[e + m * 2] = W; E[e + m * 2 + 1] = H;
      });
    }
    this.even = keep;
  }
  /** Works out, once and at every corner, the daylight that comes in through the openings and what the walls give back. A stretch at a time. */
  /** Leaves in each corner the share of the sky that gets there. Returns what the room has on average. */
  *bake(panes: Pane[], fill: number): Generator<void, number> {
    let sum = 0; const n = this.p.length / 3, E = new Float32Array(n); for (let i = 0; i < n; i++) {
      if (i % 1200 === 1199) yield;
      const P = this.p.a, N = this.n.a, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 4] / 127, ny = N[i * 4 + 1] / 127, nz = N[i * 4 + 2] / 127; let e = fill;
      for (const p of panes) { if (y < p.y0 || y > p.y1) continue; const dx = p.x - x, dy = p.y - y, dz = p.z - z, q = dx * dx + dy * dy + dz * dz + 0.12, r = Math.sqrt(q), b = -(dx * p.nx + dz * p.nz) / r; if (b <= 0) continue; e += (2.3 * p.k * p.a * Math.max(0, ((nx * dx + ny * dy + nz * dz) / r) * 0.8 + 0.2) * (b * 0.85 + 0.15)) / (q + p.a * 0.5); }
      sum += E[i] = e;
    }
    const m = n ? sum / n : fill, back = m * 0.55; for (let i = 0; i < n; i++) { const C = this.c.a, e = Math.min(1, (E[i] + back) * (C[i * 4 + 3] / 255)); C[i * 4 + 3] = Math.sqrt(e) * 255; if (i % 9000 === 8999) yield; }
    return m + back;
  }
  /** Box resting on `y`, with its edges taken off: the light turns round them instead of stopping. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, layer: number, o: BoxOpt = {}) {
    if (o.solid) this.solid(x, y, z, w, h, d, o.rot ?? 0, false, o.thin); else if (o.solid === undefined && this.auto && h > 0.03) { const a = Math.max(w, d), c = Math.min(w, d); if (h > 0.5 && a < 0.32) this.solid(x, y, z, a * 1.12, h, 0, 0, true, true, { soft: a < 0.1 }); else if (a > 0.16) this.solid(x, y, z, w, h, d, o.rot ?? 0, false, c < 0.22 && h > 0.25); }
    const W = w / 2, D = d / 2, t = o.t ?? 1, s = this.r() * 4, lo = o.ao ?? 1, A = [lo, lo, 1, 1], q = o.along ?? (layer === M.wood && h < Math.max(w, d) * 0.6), m = Math.min(w, h, d), c = o.bev ?? trim(layer, m), k = c > 0 && !o.even ? skew(layer, m) : 0, hung = y <= 0.25 && !this.inner && this.f.y + y > this.y0 + 0.25, low = y > 0.25 || hung, K = JOG, was = this.slight; this.slight = was || Math.max(w, h, d) < 0.4; // `along` runs the grain down the long horizontal side
    const cx = Math.min(c, W * 0.92), cy = Math.min(c, h * 0.46), cz = Math.min(c, D * 0.92), foot = low ? cy : 0, top = h - cy; for (let i = 0; i < 24; i++) K[i] = k ? (this.q() - 0.5) * 2 * k : 0;
    // a corner as the face across axis `ax` has it
    const P = (i: number, j: number, e: number, ax: number): V => { const n = ((i > 0 ? 1 : 0) + (j ? 2 : 0) + (e > 0 ? 4 : 0)) * 3; return [i * (ax === 0 ? W : W - cx) + K[n], (j ? (ax === 1 ? h : top) : ax === 1 ? 0 : foot) + K[n + 1], e * (ax === 2 ? D : D - cz) + K[n + 2]]; };
    const uv = (a: number, i: number) => (q ? [s - foot, i, s - foot, a - i, s - top, a - i, s - top, i] : [s + i, -foot, s + a - i, -foot, s + a - i, -top, s + i, -top]);
    this.in(x, y, z, o.rot ?? 0, () => {
      const v = this.p.length / 3; this.mark = c > 0 ? 127 : 0;
      this.quad(P(-1, 0, 1, 2), P(1, 0, 1, 2), P(1, 1, 1, 2), P(-1, 1, 1, 2), [0, 0, 1], layer, t, uv(w, cx), A);
      this.quad(P(1, 0, -1, 2), P(-1, 0, -1, 2), P(-1, 1, -1, 2), P(1, 1, -1, 2), [0, 0, -1], layer, t, uv(w, cx), A);
      this.quad(P(1, 0, 1, 0), P(1, 0, -1, 0), P(1, 1, -1, 0), P(1, 1, 1, 0), [1, 0, 0], layer, t, uv(d, cz), A);
      this.quad(P(-1, 0, -1, 0), P(-1, 0, 1, 0), P(-1, 1, 1, 0), P(-1, 1, -1, 0), [-1, 0, 0], layer, t, uv(d, cz), A);
      this.quad(P(-1, 1, 1, 1), P(1, 1, 1, 1), P(1, 1, -1, 1), P(-1, 1, -1, 1), [0, 1, 0], layer, t, w > d === !q ? [s + cx, cz, s + w - cx, cz, s + w - cx, d - cz, s + cx, d - cz] : [cz, s + cx, cz, s + w - cx, d - cz, s + w - cx, d - cz, s + cx]);
      const was0 = this.tone; if (hung) this.tone = 0.97; if (low) this.quad(P(-1, 0, -1, 1), P(1, 0, -1, 1), P(1, 0, 1, 1), P(-1, 0, 1, 1), [0, -1, 0], layer, t, [s + cx, cz, s + w - cx, cz, s + w - cx, d - cz, s + cx, d - cz], [0.5, 0.5, 0.5, 0.5]); this.mark = 0; this.tone = was0;
      if (!(c > 0)) return; this.slight = true;
      const up = (j: number) => (j ? [0, 1, 2, 3] : [3, 2, 1, 0]), fz = (i: number, j: number, e: number) => v + (e > 0 ? 0 : 4) + (i * e < 0 ? (j ? 3 : 0) : j ? 2 : 1), fx = (i: number, j: number, e: number) => v + (i > 0 ? 8 : 12) + (i * e > 0 ? (j ? 3 : 0) : j ? 2 : 1), fy = (i: number, j: number, e: number) => v + (j ? 16 : 20) + up(j)[e > 0 ? (i < 0 ? 0 : 1) : i > 0 ? 2 : 3];
      for (const i of [-1, 1]) for (const e of [-1, 1]) { this.strip(fz(i, 0, e), fx(i, 0, e), fx(i, 1, e), fz(i, 1, e)); this.tri(fx(i, 1, e), fy(i, 1, e), fz(i, 1, e)); if (low) this.tri(fx(i, 0, e), fy(i, 0, e), fz(i, 0, e)); }
      for (let j = low ? 0 : 1; j < 2; j++) for (const e of [-1, 1]) { this.strip(fz(-1, j, e), fz(1, j, e), fy(1, j, e), fy(-1, j, e)); this.strip(fx(e, j, -1), fx(e, j, 1), fy(e, j, 1), fy(e, j, -1)); }
    }); this.slight = was;
  }
  /** Tapered drum, optionally capped. */
  drum(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, layer: number, o: BoxOpt & { cap?: boolean; /** Hollow: only its skin stops anything. */ shell?: boolean } = {}) {
    if (o.shell) for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU, b = ((k + 1) / seg) * TAU, P = (q: number, r: number, v: number): V => [x + Math.cos(q) * r, v, z + Math.sin(q) * r]; this.hard([P(a, r0, y), P(b, r0, y), P(b, r1, y + h), P(a, r1, y + h)]); }
    else if (o.solid ?? (this.auto && Math.max(r0, r1) > 0.11 && h > (o.cap === false ? 0.15 : 0.03))) this.solid(x, y, z, r0 * 2, h, 0, 0, true, o.thin ?? (!o.solid && Math.max(r0, r1) < 0.16 && h > 0.25), { tip: r1 });
    const R = Math.max(r0, r1), s = this.r() * 5, T: number[] = [], cap = o.cap !== false && r1 > 0.02; for (let k = 0; k < seg; k++) { T.push(this.shade()); if (cap) this.shade(); }
    // small things are looked at from near: they get as many sides as it takes to be round
    const N = R < 1 ? Math.max(seg, Math.min(20, Math.ceil(7 + R * 34))) : seg, sl = (r0 - r1) / h, nl = Math.hypot(1, sl), circ = Math.max(1, Math.round((TAU * R) / SCALE[layer])) * SCALE[layer], lo = o.ao ?? 1, t = o.t ?? 1, c = cap ? Math.min(o.bev ?? trim(layer, Math.min(r1 * 2, h)), r1 * 0.4, h * 0.45) : 0, H = h - c;
    let was = -1; const small = this.slight, one = this.sheet; this.slight = small || (R < 0.15 && h < 0.5); this.sheet = one || !!o.shell || o.cap === false || layer === M.cloth; const under = !this.sheet && r0 > 0.04 && (y > 0.25 || (!this.inner && this.f.y + y > this.y0 + 0.25)); for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU, b = ((k + 1) / N) * TAU, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), tone = layer === M.wood ? T[k % seg] : T[0], o0 = this.vert([x + ca * r0, y, z + sa * r0], [ca / nl, sl / nl, sa / nl], s + (k / N) * circ, 0, layer, t, lo, tone); this.vert([x + cb * r0, y, z + sb * r0], [cb / nl, sl / nl, sb / nl], s + ((k + 1) / N) * circ, 0, layer, t, lo, tone);
      this.vert([x + cb * r1, y + H, z + sb * r1], [cb / nl, sl / nl, sb / nl], s + ((k + 1) / N) * circ, -H * nl, layer, t, 1, tone); this.vert([x + ca * r1, y + H, z + sa * r1], [ca / nl, sl / nl, sa / nl], s + (k / N) * circ, -H * nl, layer, t, 1, tone); this.strip(o0, o0 + 1, o0 + 2, o0 + 3); if (!cap) continue;
      const q = r1 - c, i = this.vert([x, y + h, z], [0, 1, 0], 0, 0, layer, t, 1, T[0]); this.vert([x + ca * q, y + h, z + sa * q], [0, 1, 0], ca * q, sa * q, layer, t, 1, T[0]); this.vert([x + cb * q, y + h, z + sb * q], [0, 1, 0], cb * q, sb * q, layer, t, 1, T[0]); this.tri(i, i + 1, i + 2); if (c > 0) this.strip(o0 + 3, o0 + 2, i + 2, i + 1); was = i;
      if (under) { const g = this.vert([x, y, z], [0, -1, 0], 0, 0, layer, t, lo, T[0] * 0.97); this.vert([x + ca * r0, y, z + sa * r0], [0, -1, 0], ca * r0, sa * r0, layer, t, lo, T[0] * 0.97); this.vert([x + cb * r0, y, z + sb * r0], [0, -1, 0], cb * r0, sb * r0, layer, t, lo, T[0] * 0.97); this.tri(g, g + 1, g + 2); }
    } void was; this.slight = small; this.sheet = one;
  }
  /**
   * Thrown on a wheel or turned on a lathe. `prof` climbs its outside as radius and height over `y`; a point given twice makes a sharp corner,
   * and one that comes back down shows the inside. `dir` lays it on its side.
   */
  turned(x: number, y: number, z: number, prof: readonly Ring[], layer: number, o: { t?: TintIn; /** A colour for each ring. */ ts?: readonly TintIn[]; seg?: number; ao?: (k: number) => number; /** Out of round, as a share of the radius. */ off?: number; dir?: V; solid?: boolean; tone?: boolean; /** Depth over width: 1 is round. */ flat?: number; /** Light of its own, from 0 to 1, by ring. */ glow?: (k: number) => number } = {}) {
    let R = 0, H = 0; for (const [r, h] of prof) { R = Math.max(R, r); H = Math.max(H, h); } const S = o.seg ?? Math.max(9, Math.min(20, Math.round(8 + R * 34))), [D, X, Z] = axes(o.dir), s = this.q() * 3, tone = 0.94 + this.q() * 0.12, ph = s * 2.1, off = o.off ?? 0.012, fl = o.flat ?? 1, circ = Math.max(1, Math.round((TAU * R) / SCALE[layer])) * SCALE[layer], t = o.t ?? 1;
    if (o.solid ?? (this.auto && !o.dir && R > 0.11 && H > 0.12)) this.solid(x, y, z, R * 2, H, 0, 0, true, R < 0.2);
    const rows: number[] = [], small = this.slight, one = this.sheet; this.slight = small || (R < 0.17 && H < 0.6); this.sheet = one || prof[0][0] > 0.02 || prof[prof.length - 1][0] > 0.02; let run = 0; for (let i = 0; i < prof.length; i++) {
      const p = prof[i], same = (k: number) => k < 0 || k >= prof.length || (prof[k][0] === p[0] && prof[k][1] === p[1]), a = same(i - 1) ? p : prof[i - 1], b = same(i + 1) ? p : prof[i + 1]; if (i) run += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]);
      let nr = b[1] - a[1], nh = a[0] - b[0]; const l = Math.hypot(nr, nh) || 1; nr /= l; nh /= l; const ao = o.ao?.(i) ?? 1, T = o.ts?.[i] ?? t, lid = Math.abs(nr) < 1e-4, high = H ? Math.min(255, Math.max(0, (p[1] / H) * 255)) : 128; rows.push(this.p.length / 3); if (o.glow) this.mark = o.glow(i) * 126;
      for (let k = 0; k <= S; k++) { const g = (k / S) * TAU, c = Math.cos(g), n = Math.sin(g), r = p[0] * (1 + off * Math.sin(2 * g + ph)); const nf = n * fl, nc = Math.hypot(c, n / fl), a1 = c / nc, a2 = n / fl / nc; this.vert([x + D[0] * p[1] + (X[0] * c + Z[0] * nf) * r, y + D[1] * p[1] + (X[1] * c + Z[1] * nf) * r, z + D[2] * p[1] + (X[2] * c + Z[2] * nf) * r], [D[0] * nh + (X[0] * a1 + Z[0] * a2) * nr, D[1] * nh + (X[1] * a1 + Z[1] * a2) * nr, D[2] * nh + (X[2] * a1 + Z[2] * a2) * nr], lid ? c * r : s + (k / S) * circ, lid ? n * r : -run, layer, T, ao, o.tone ? tone * (0.94 + this.q() * 0.12) : tone, this.leaf, high); }
      this.mark = 0; if (i && !(prof[i - 1][0] === p[0] && prof[i - 1][1] === p[1])) for (let k = 0; k < S; k++) this.strip(rows[i - 1] + k, rows[i - 1] + k + 1, rows[i] + k + 1, rows[i] + k);
    }
    this.slight = small; this.sheet = one;
  }
  /** Staves held together by hoops: each one a piece of wood of its own, a little flatter than the round they make. `prof` climbs the outside. */
  coopered(x: number, y: number, z: number, prof: readonly Ring[], o: { t?: TintIn; n?: number; dir?: V; layer?: number } = {}) {
    const N = o.n ?? 15, [D, X, Z] = axes(o.dir), t = o.t ?? 1, layer = o.layer ?? M.wood, h = Math.PI / N; for (let k = 0; k < N; k++) {
      const a = (k / N) * TAU, tone = 0.84 + this.q() * 0.3, s = this.q() * 4, dr = 1 + (this.q() - 0.5) * 0.012; let run = 0, was = -1; for (let i = 0; i < prof.length; i++) {
        const [r, v] = prof[i], p = prof[Math.max(0, i - 1)], q = prof[Math.min(prof.length - 1, i + 1)]; if (i) run += Math.hypot(r - p[0], v - p[1]); let nr = q[1] - p[1], nh = p[0] - q[0]; const l = Math.hypot(nr, nh) || 1; nr /= l; nh /= l; const first = this.p.length / 3;
        for (const e of [-1, 1]) { const g = a + e * h, c = Math.cos(g) * r * dr, n = Math.sin(g) * r * dr, G = a + e * (h + 0.24), C = Math.cos(G) * nr, E = Math.sin(G) * nr; this.vert([x + D[0] * v + X[0] * c + Z[0] * n, y + D[1] * v + X[1] * c + Z[1] * n, z + D[2] * v + X[2] * c + Z[2] * n], [D[0] * nh + X[0] * C + Z[0] * E, D[1] * nh + X[1] * C + Z[1] * E, D[2] * nh + X[2] * C + Z[2] * E], s + e * h * r, -run, layer, t, 1, tone); }
        if (i) this.open(() => this.strip(was, was + 1, first + 1, first)); was = first;
      }
    }
  }
  /** A skin that bends: a net of points over which the light runs smoothly, `at` going from 0 to 1 both ways. It looks towards the side from which u, then v, turn against the clock. */
  drape(at: (u: number, v: number) => V, nu: number, nv: number, layer: number, t: TintIn, o: { uv?: (u: number, v: number) => [number, number]; ao?: (u: number, v: number) => number; wind?: (u: number, v: number) => number; nor?: (u: number, v: number) => V; tone?: (u: number, v: number) => number; ts?: (u: number, v: number) => TintIn; /** Tells the shader how far along and up each point is, for what is painted on it. */ share?: boolean } = {}) {
    const first = this.p.length / 3, e = 2e-3, s = this.q() * 3, tone = 0.95 + this.q() * 0.1, slope = (u: number, v: number): V => crossed(lead(at(Math.max(0, u - e), v), at(Math.min(1, u + e), v)), lead(at(u, Math.max(0, v - e)), at(u, Math.min(1, v + e))));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v); let n = o.nor ? o.nor(u, v) : slope(u, v); if (!n[0] && !n[1] && !n[2]) n = slope(Math.min(0.97, Math.max(0.03, u)), Math.min(0.97, Math.max(0.03, v))); const w = o.uv ? o.uv(u, v) : [u, v]; this.vert(p, n, s + w[0], w[1], layer, o.ts ? o.ts(u, v) : t, o.ao?.(u, v) ?? 1, tone * (o.tone?.(u, v) ?? 1), o.wind ? Math.min(255, o.wind(u, v) * 255) : this.leaf, o.share ? v * 255 : 128, o.share ? u * 255 : 128);
    }
    this.open(() => { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + j * (nu + 1) + i; this.strip(a, a + 1, a + nu + 2, a + nu + 1); } });
  }
  /** Something bent along a line of points: a handle, a rope that hangs. */
  tube(pts: readonly V[], r: number | ((k: number) => number), layer: number, t: TintIn = 1, seg = 6) {
    const s = this.q() * 3, tone = 0.95 + this.q() * 0.1, rows: number[] = [], small = this.slight; this.slight = small || (typeof r === 'number' ? r : r(0.5)) < 0.04; let run = 0, X: V = [0, 0, 0]; for (let i = 0; i < pts.length; i++) {
      const D = crossed3(lead(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)])); if (!i) X = crossed(Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], D); const Y = crossed(D, X); X = crossed(Y, D); if (i) run += apart(pts[i], pts[i - 1]); const q = typeof r === 'number' ? r : r(i / (pts.length - 1)); rows.push(this.p.length / 3);
      for (let k = 0; k <= seg; k++) { const g = (k / seg) * TAU, c = Math.cos(g), n = Math.sin(g), N: V = [X[0] * c + Y[0] * n, X[1] * c + Y[1] * n, X[2] * c + Y[2] * n]; this.vert([pts[i][0] + N[0] * q, pts[i][1] + N[1] * q, pts[i][2] + N[2] * q], N, s + (k / seg) * TAU * q, run, layer, t, 1, tone); } if (i) for (let k = 0; k < seg; k++) this.strip(rows[i - 1] + k, rows[i - 1] + k + 1, rows[i] + k + 1, rows[i] + k);
    }
    this.slight = small;
  }
  /** Hewn timber between two points: long ones never come out quite straight, and what still wears its bark is round. */
  beam(a: V, b: V, th: number, layer: number = M.wood, t: TintIn = 1, th2 = th, solid?: boolean | Partial<Solid>) {
    if (solid) this.bar(a, b, th, th2, solid === true ? {} : solid); else if (solid === undefined && this.auto && Math.min(th, th2) > 0.04 && apart(a, b) > 0.25) this.bar(a, b, th, th2, { thin: th < 0.2, soft: Math.max(th, th2) < 0.1 });
    const d = lead(a, b), L = Math.hypot(...d) || 1, D = d.map((v) => v / L) as V, X = crossed(Math.abs(D[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0], D), Y = crossed(D, X), s = this.r() * 3, m = Math.min(th, th2), c = Math.min(trim(layer, m), L * 0.2); const small = this.slight; this.slight = small || Math.max(th, th2) < 0.07 || L < 0.35; if (layer === M.bark && m > 0.024) { this.log(a, X, Y, D, L, th / 2, th2 / 2, s, t); this.slight = small; return; }
    const hx = th / 2, hy = th2 / 2, n = c > 0 && L > 1.15 ? Math.min(4, Math.ceil(L / 0.95)) : 1, bend = Math.min(0.016, L * 0.005, m * 0.11), R: number[][] = []; for (let r = 0; r <= n; r++) R.push(r && r < n ? [(this.q() - 0.5) * 2 * bend, (this.q() - 0.5) * 2 * bend, 0.965 + this.q() * 0.07] : [0, 0, 1]);
    const at = (r: number, i: number, j: number, e: number): V => { const [ox, oy, k] = R[r], l = (L * r) / n + e, x = ox + i * k, y = oy + j * k; return [a[0] + D[0] * l + X[0] * x + Y[0] * y, a[1] + D[1] * l + X[1] * x + Y[1] * y, a[2] + D[2] * l + X[2] * x + Y[2] * y]; }, F: number[][] = [], C: number[] = []; this.mark = c > 0 ? 127 : 0;
    for (const [i, j] of SIDES4) {
      const w = i ? th2 : th, q = w / 2 - c, ids: number[] = [], N: V = [X[0] * i + Y[0] * j, X[1] * i + Y[1] * j, X[2] * i + Y[2] * j], p = (r: number, k: number, e: number) => at(r, i ? i * hx : k * q, i ? k * q : j * hy, e); this.tone = this.shade();
      for (let r = 0; r < n; r++) { const e = r ? 0 : c, g = r === n - 1 ? -c : 0, v0 = (L * r) / n + e, v1 = (L * (r + 1)) / n + g; ids.push(this.p.length / 3); this.quad(p(r, -1, e), p(r, 1, e), p(r + 1, 1, g), p(r + 1, -1, g), N, layer, t, [s + c, v0, s + w - c, v0, s + w - c, v1, s + c, v1], undefined, n > 1 ? 'sides' : 'all'); } F.push(ids); this.tone = 0;
    }
    for (const e of [0, 1]) { const p = (i: number, j: number) => at(e * n, i * (hx - c), j * (hy - c), 0); C.push(this.p.length / 3); this.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), D.map((v) => v * (e ? 1 : -1)) as V, layer, t, [0, 0, th, 0, th, th2, 0, th2]); }
    this.mark = 0; this.slight = small; if (!(c > 0)) return; this.slight = true; const cv = (e: number, i: number, j: number) => C[e] + (j < 0 ? (i < 0 ? 0 : 1) : i > 0 ? 2 : 3), side = (f: number[], r: number, k: number, far: number) => f[r] + (far ? (k < 0 ? 3 : 2) : k < 0 ? 0 : 1);
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const f = F[i > 0 ? 0 : 1], g = F[j > 0 ? 2 : 3]; for (let r = 0; r < n; r++) this.strip(side(f, r, j, 0), side(g, r, i, 0), side(g, r, i, 1), side(f, r, j, 1)); for (const e of [0, 1]) this.tri(side(f, e * (n - 1), j, e), side(g, e * (n - 1), i, e), cv(e, i, j)); }
    for (const e of [0, 1]) for (const k of [-1, 1]) { const f = F[k > 0 ? 0 : 1], g = F[k > 0 ? 2 : 3], r = e * (n - 1); this.strip(side(f, r, -1, e), side(f, r, 1, e), cv(e, k, 1), cv(e, k, -1)); this.strip(side(g, r, -1, e), side(g, r, 1, e), cv(e, 1, k), cv(e, -1, k)); }
    this.slight = small;
  }
  /** A round of a tree, with the rings to be seen where it was sawn. */
  private log(a: V, X: V, Y: V, D: V, L: number, rx: number, ry: number, s: number, t: TintIn) {
    const tone = this.shade(), pale: TintIn = typeof t === 'number' ? [1.3 * t, 1.08 * t, 0.8 * t] : [t[0] * 1.3, t[1] * 1.08, t[2] * 0.8]; for (let k = 0; k < 5; k++) this.shade(); const R = Math.max(rx, ry), S = R > 0.05 ? 10 : 7, n = Math.max(1, Math.min(4, Math.round(L / 0.6))), circ = Math.max(0.55, Math.round((TAU * R) / 1.1) * 1.1), rows: number[] = [], w = Math.min(0.02, L * 0.012, R * 0.2), ph = this.q() * 6;
    const at = (r: number, g: number, k: number): V => { const l = (L * r) / n, q = r && r < n ? w : 0, z = k * (1 + 0.05 * Math.sin(g * 2 + ph + r) + 0.03 * Math.sin(g * 3 - ph)), x = Math.cos(g) * rx * z + q * Math.sin(ph + r * 2.4), y = Math.sin(g) * ry * z + q * Math.cos(ph * 1.7 + r * 2.1); return [a[0] + D[0] * l + X[0] * x + Y[0] * y, a[1] + D[1] * l + X[1] * x + Y[1] * y, a[2] + D[2] * l + X[2] * x + Y[2] * y]; };
    for (let r = 0; r <= n; r++) { rows.push(this.p.length / 3); for (let k = 0; k <= S; k++) { const g = (k / S) * TAU, c = Math.cos(g), q = Math.sin(g); this.vert(at(r, g, 1), [X[0] * c + Y[0] * q, X[1] * c + Y[1] * q, X[2] * c + Y[2] * q], s + (k / S) * circ, (L * r) / n, M.bark, t, 1, tone); } if (r) for (let k = 0; k < S; k++) this.strip(rows[r - 1] + k, rows[r - 1] + k + 1, rows[r] + k + 1, rows[r] + k); }
    for (const e of [0, 1]) { const N = D.map((v) => v * (e ? 1 : -1)) as V, o = this.vert(at(e * n, 0, 0), N, s, 0, M.wood, pale, 1, tone); for (let k = 0; k <= S; k++) { const g = (k / S) * TAU; this.vert(at(e * n, g, 0.98), N, s + R * 2.4, g * 0.05, M.wood, pale, 1, tone); if (k) this.tri(o, o + k, o + k + 1); } }
  }
  /** Pitched roof over a w × d plan, ridge along X. `y` is the eaves height. */
  gable(w: number, d: number, y: number, rise: number, layer: number, wall: number, o: { over?: number; t?: TintIn; wt?: TintIn; ends?: boolean } = {}) {
    const ov = o.over ?? 0.5, W = w / 2 + ov * 0.8, D = d / 2, sl = rise / D, y0 = y - ov * sl, Z = D + ov, reed = layer === M.thatch, th = reed ? 0.34 : 0.16, len = Math.hypot(Z, rise + ov * sl), nl = Math.hypot(1, sl), t = o.t ?? 1, R = rise + ov * sl, p1 = this.q() * 9, deep = Math.min(0.075, W * 0.013) * (reed ? 1.4 : 1);
    // timber gives a little under the weight: the ridge sinks in the middle and no slope is quite a plane
    const dip = (x: number, k: number) => -deep * (1 - (x / W) ** 2) * (0.25 + 0.75 * k) + deep * 0.42 * Math.sin(x * 1.15 + p1 + k * 2.1) * (1 - 0.6 * k), nu = Math.max(4, Math.min(12, Math.round(W / 0.55)));
    for (const s of [1, -1]) {
      this.slope(0, y0 + th, (Z / 2) * s, W * 2, Z, R, s > 0 ? Math.PI : 0, th);
      const at = (u: number, k: number, up: number): V => { const x = (u - 0.5) * 2 * W * s; return [x, y0 + up + k * R + dip(x, k), Z * s * (1 - k)]; }, uv = (u: number, v: number): [number, number] => [u * W * 2, -v * len];
      this.drape((u, v) => at(u, v, th), nu, 4, layer, t, { uv });
      this.drape((u, v) => at(1 - u, v, 0), nu, 1, M.wood, 0.6, { uv: (u, v) => [v * len, u * W * 2], ao: () => 0.4 });
      if (reed) { // cut at a slant with shears, and rounded by the rain
        const lip: Ring[] = [[0, 0], [0.05, 0.02], [0.1, 0.09], [0.085, 0.2], [0.035, 0.3], [0, 0.34]]; this.drape((u, v) => { const i = Math.min(4.999, v * 5), a = Math.floor(i), f = i - a, q = lip[a][0] + (lip[a + 1][0] - lip[a][0]) * f, h = lip[a][1] + (lip[a + 1][1] - lip[a][1]) * f, p = at(u, 0, h), j = 0.018 * Math.sin(u * W * 17 + p1); p[2] += (q + j * Math.sin(v * 3)) * s; return p; }, nu * 2, 5, layer, typeof t === 'number' ? t * 0.82 : t, { uv: (u, v) => [u * W * 2, v * 0.5], ao: (_u, v) => 0.5 + 0.5 * v });
      } else { // the last course hangs over the eaves, a tile at a time
        this.slight = true; const n = Math.round((W * 2) / 0.21), g = (W * 2) / n; for (let k = 0; k < n; k++) { const x = -W + (k + 0.5) * g, h = g / 2 - 0.006, dy = dip(x, 0) + (this.q() - 0.5) * 0.016, o1 = 0.05 + this.q() * 0.03, a = y0 + th + dy, tone = 0.8 + this.q() * 0.4, tt: TintIn = typeof t === 'number' ? t * tone : [t[0] * tone, t[1] * tone, t[2] * tone], z1 = (Z + o1) * s, z0 = (Z - 0.12) * s, up = 0.12 * sl; this.quad([x - h, a - o1 * sl + 0.022, z1], [x + h, a - o1 * sl + 0.022, z1], [x + h, a + up + 0.022, z0], [x - h, a + up + 0.022, z0], [0, 1 / nl, (sl / nl) * s], layer, tt); this.quad([x - h, a - o1 * sl - 0.012, z1], [x + h, a - o1 * sl - 0.012, z1], [x + h, a - o1 * sl + 0.022, z1], [x - h, a - o1 * sl + 0.022, z1], [0, 0, s], layer, tt, undefined, [0.7, 0.7, 1, 1], 'none'); }
        const c = Math.max(3, Math.round((W * 2) / 0.85)); this.drape((u, v) => { const p = at(u, 0, 0.02 + v * (th - 0.05)); p[2] -= 0.02 * s; return p; }, nu, 1, M.wood, 0.72, { uv: (u, v) => [v * 0.14, u * W * 2], ao: () => 0.7 }); for (let k = 0; k <= c; k++) { const x = -W + 0.12 + ((W * 2 - 0.24) * k) / c, dy = dip(x, 0); this.beam([x, y0 - 0.055 + dy, (Z - 0.03) * s], [x, y0 - 0.055 + 0.62 * sl + dy, (Z - 0.65) * s], 0.075, M.wood, 0.72, 0.1, false); } this.slight = false;
      }
      for (const e of [1, -1]) {
        if (reed) this.drape((u, v) => { const k = e * s > 0 ? u : 1 - u, a = v * Math.PI, p = at(e * s > 0 ? 1 : 0, k, th * (0.5 - 0.5 * Math.cos(a))); p[0] += e * 0.07 * Math.sin(a); return p; }, 5, 4, layer, 0.85, { uv: (u, v) => [u * len, v * 0.5] });
        else { const a = at(e * s > 0 ? 1 : 0, 0, th * 0.42), b = at(e * s > 0 ? 1 : 0, 1, th * 0.42), x = W * e + e * 0.02; this.beam([x, a[1] - 0.02 * sl, a[2] + 0.03 * s], [x, b[1] + 0.07 * sl, -0.07 * s], 0.045, M.wood, 0.78, th + 0.1, false); }
        if (o.ends !== false) this.open(() => this.quad([(w / 2) * e, y, 0], [(w / 2) * e, y, D * s], [(w / 2) * e, y + rise, 0], [(w / 2) * e, y + rise, 0], [e, 0, 0], wall, o.wt ?? 1, [0, -y, D, -y, 0, -y - rise, 0, -y - rise]));
      }
    }
    const top = (x: number): V => [x, y + rise + th + dip(x, 1), 0];
    if (reed) { // a ridge of its own, held down with rods of hazel
      for (const s of [1, -1]) { this.drape((u, v) => { const x = (u - 0.5) * 2 * (W + 0.03) * s, p = top(x), k = 1 - v, cut = 0.5 + 0.055 * Math.abs(Math.sin(u * W * 3.4)); return [x, p[1] + 0.085 - k * cut * sl - 0.05 * k * k * k, k * cut * s]; }, nu * 3, 4, layer, 0.92, { uv: (u, v) => [u * W * 2, -v * 0.6] }); for (const k of [0.17, 0.4]) { const p: V[] = []; for (let i = 0; i <= nu; i++) { const x = (i / nu - 0.5) * 2 * W, q = top(x); p.push([x, q[1] + 0.085 - k * sl - 0.05 * (k / 0.5) ** 3 + 0.012, k * s]); } this.tube(p, 0.013, M.bark, 1.4, 4); } const n = Math.round(W / 0.24); for (let i = 0; i < n; i++) { const x = -W + ((i + 0.5) * W * 2) / n, e = (i % 2 ? 1 : -1) * 0.1, a = top(x - e), b = top(x + e); this.tube([[x - e, a[1] + 0.092 - 0.17 * sl, 0.17 * s], [x + e, b[1] + 0.075 - 0.4 * sl, 0.4 * s]], 0.009, M.bark, 1.4, 3); } }
    } else { // half-round tiles lapped one over the next
      this.slight = true; const n = Math.max(3, Math.round((W * 2) / 0.36)), g = (W * 2) / n; for (let k = 0; k < n; k++) { const x = -W + k * g, a = top(x), b = top(x + g), tone = 0.8 + this.q() * 0.36, r0 = 0.125, r1 = 0.108; this.drape((u, v) => { const f = u * Math.PI, r = r0 + (r1 - r0) * v; return [x - 0.02 + v * (g + 0.05), a[1] + (b[1] - a[1]) * v - 0.055 + Math.sin(f) * r * 1.05, Math.cos(f) * r * 1.25]; }, 6, 1, layer, typeof t === 'number' ? t * tone : [t[0] * tone, t[1] * tone, t[2] * tone], { uv: (u, v) => [u * 0.4, v * g] }); } this.slight = false;
    }
  }
  /** Four-sided roof. */
  hip(w: number, d: number, y: number, rise: number, layer: number, over = 0.4, t: TintIn = 1) {
    const W = w / 2 + over, D = d / 2 + over, r = Math.max(0, W - D);
    for (const s of [1, -1]) {
      this.hard([[-W, y, D * s], [W, y, D * s], [r, y + rise, 0], [-r, y + rise, 0]]); this.hard([[W * s, y, -D], [W * s, y, D], [r * s, y + rise, 0]]);
      const l1 = Math.hypot(D, rise), l2 = Math.hypot(W - r, rise);
      this.quad([-W, y, D * s], [W, y, D * s], [r, y + rise, 0], [-r, y + rise, 0], [0, D / l1, (rise / l1) * s], layer, t, [-W, 0, W, 0, r, -l1, -r, -l1]);
      this.quad([W * s, y, -D], [W * s, y, D], [r * s, y + rise, 0], [r * s, y + rise, 0], [(rise / l2) * s, (W - r) / l2, 0], layer, t, [-D, 0, D, 0, 0, -l2, 0, -l2]);
    }
    this.quad([-W, y, -D], [W, y, -D], [W, y, D], [-W, y, D], [0, -1, 0], M.wood, 0.5, [0, 0, 0, w, d, w, d, 0], [0.4, 0.4, 0.4, 0.4]);
  }
  /** Hanging cloth in the owner's colour. */
  flag(x: number, y: number, z: number, w: number, h: number, nz = 1, layer: number = M.banner, t: TintIn = 1) {
    const s = this.q() * 9, own = layer === M.banner, folds = Math.max(1.5, w * 1.7), nu = Math.max(6, Math.min(16, Math.round(w * 7))), nv = Math.max(5, Math.min(12, Math.round(h * 2.4))), deep = Math.min(0.05, w * 0.05);
    this.drape((u, v) => { const c = (u - 0.5) * 2, l = 1 - v, tail = own ? 0.16 * Math.min(h, w * 1.6) * (1 - Math.abs(c)) * Math.pow(l, 3) - 0.1 * h * Math.pow(l, 3) : 0; return [x + (u - 0.5) * w * (1 - 0.05 * Math.sin(l * 3)), y - l * h - tail, z + nz * deep * (0.25 + 0.75 * l) * Math.sin(u * folds * Math.PI * 2 + s + l * 0.8)]; }, nu, nv, layer, t, { uv: (u, v) => [u * w, (1 - v) * h], wind: (_u, v) => 1 - v, share: own, nor: (u, v) => { const g = deep * (0.25 + 0.75 * (1 - v)) * folds * Math.PI * 2 * Math.cos(u * folds * Math.PI * 2 + s + (1 - v) * 0.8) / w, l = Math.hypot(1, g); return [-g / l, 0, nz / l]; } });
    const e = layer === M.banner || layer === M.cloth; if (e && w > 0.5) { this.beam([x - w / 2 - 0.05, y + 0.012, z], [x + w / 2 + 0.05, y + 0.012, z], 0.03, M.wood, 0.8, 0.03, false); }
  }
  fire(x: number, y: number, z: number, s: number, more: Partial<Fire> = {}): Fire { const w = this.w([x, y, z]), f: Fire = { x: w[0], y: w[1], z: w[2], s, ...(this.plan ? { in: this.plan } : {}), ...more }; this.fires.push(f); return f; }
  perch(k: Perch['k'], x: number, y: number, z: number, yaw = 0, how?: string) { const w = this.w([x, y, z]); this.perches.push({ k, x: w[0], y: w[1], z: w[2], yaw: this.f.yaw + yaw, who: null, how }); }
  get tris() { return this.i.length / 3; }

  /**
   * How much of a picture the piece each triangle belongs to can fill, as a step of `SIZES`. A piece ends where the next one takes none of its corners;
   * its measure is the root of what it shows from one side, and no more than three times its width: from afar a pole goes before a crate does.
   */
  private measure(): Uint8Array {
    const p = this.p.a, I = this.i.a, S = this.s.a, n = this.tris, out = new Uint8Array(n);
    for (let k = 0; k < n;) {
      const from = k, s = S[k]; let hi = -1, area = 0, x = 1e9, y = 1e9, z = 1e9, X = -1e9, Y = -1e9, Z = -1e9;
      for (; k < n && S[k] === s; k++) {
        const j = k * 3, i0 = I[j], i1 = I[j + 1], i2 = I[j + 2]; if (hi >= 0 && i0 > hi && i1 > hi && i2 > hi) break; hi = Math.max(hi, i0, i1, i2);
        const a = i0 * 3, b = i1 * 3, c = i2 * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], bx = p[b], by = p[b + 1], bz = p[b + 2], cx = p[c], cy = p[c + 1], cz = p[c + 2], ex = bx - ax, ey = by - ay, ez = bz - az, gx = cx - ax, gy = cy - ay, gz = cz - az, u = ey * gz - ez * gy, v = ez * gx - ex * gz, w = ex * gy - ey * gx; area += Math.sqrt(u * u + v * v + w * w) / 2;
        x = Math.min(x, ax, bx, cx); y = Math.min(y, ay, by, cy); z = Math.min(z, az, bz, cz); X = Math.max(X, ax, bx, cx); Y = Math.max(Y, ay, by, cy); Z = Math.max(Z, az, bz, cz);
      }
      if (k - from > 2) area /= 3; const size = Math.min(Math.sqrt(area), (3 * area) / Math.max(1e-6, Math.sqrt((X - x) ** 2 + (Y - y) ** 2 + (Z - z) ** 2))) * (s ? 0.75 : 1); let g = 0; while (size < SIZES[g]) g++; out.fill(g, from, k);
    }
    return out;
  }
  /** Sorts the triangles by block and, inside each, from the largest piece to the smallest. `W`: how many blocks fit in a metre. */
  private cut(W: number, loose = 0) {
    const p = this.p.a, I = this.i.a, G = this.measure(), n = this.tris, N = SIZES.length, w = W / 3, at = new Map<number, number>(), cell = new Uint16Array(n), box: number[] = [], sum: number[] = [];
    let last = NaN, q = 0; // one triangle after another they tend to stay in the same block
    for (let k = 0, j = 0; k < n; k++, j += 3) {
      const a = I[j] * 3, b = I[j + 1] * 3, c = I[j + 2] * 3, key = Math.floor((p[a] + p[b] + p[c]) * w) * 8192 + Math.floor((p[a + 2] + p[b + 2] + p[c + 2]) * w); if (key !== last) { last = key; const was = at.get(key); if (was !== undefined) q = was; else { at.set(key, (q = at.size)); box.push(1e9, 1e9, 1e9, -1e9, -1e9, -1e9); for (let g = 0; g < N; g++) sum.push(0); } }
      cell[k] = q; sum[q * N + G[k]] += 3; const o = q * 6; for (let m = 0; m < 3; m++) { const v = m === 0 ? a : m === 1 ? b : c, x = p[v], y = p[v + 1], z = p[v + 2]; if (x < box[o]) box[o] = x; if (y < box[o + 1]) box[o + 1] = y; if (z < box[o + 2]) box[o + 2] = z; if (x > box[o + 3]) box[o + 3] = x; if (y > box[o + 4]) box[o + 4] = y; if (z > box[o + 5]) box[o + 5] = z; }
    }
    const list = this.p.length > 196_605 ? new Uint32Array(n * 3) : new Uint16Array(n * 3), from = new Uint32Array(sum.length + 1); for (let k = 0; k < sum.length; k++) from[k + 1] = from[k] + sum[k];
    const next = from.slice(); for (let k = 0, j = 0; k < n; k++, j += 3) { const h = cell[k] * N + G[k], o = next[h]; list[o] = I[j]; list[o + 1] = I[j + 1]; list[o + 2] = I[j + 2]; next[h] = o + 3; }
    const ball = new Float32Array(at.size * 4); for (let k = 0; k < at.size; k++) { const [x, y, z, X, Y, Z] = box.slice(k * 6, k * 6 + 6); ball.set([(x + X) / 2, (y + Y) / 2, (z + Z) / 2, Math.hypot(X - x, Y - y, Z - z) / 2 + 0.4 + loose], k * 4); }
    return { list, from, ball };
  }
  /** A whole place: one order draws it, but only the blocks in sight and of each what can be told from where the eye is. */
  spread(view: View, owner: { value: T.Vector3 }): T.Object3D {
    const { g, mat, depth } = this.stuff(owner), { list, from, ball } = this.cut(1 / 14), root = new T.Object3D(); g.setIndex(new T.BufferAttribute(list, 1));
    const m = new T.Mesh(g, mat); m.renderOrder = 6; view.stand(m, depth, ball, from); this.lend(); root.add(m); view.scene.add(root); return root;
  }
  /** `room`: lit by what `bake` left at each corner instead of by the open sky. `first`: these are the leaves of doors, and theirs is the place in `HINGES` where the first one is. */
  mesh(view: View, owner: { value: T.Vector3 }, uniq?: Record<string, T.IUniform>, room = false, first = -1): T.Mesh {
    const { g, mat, depth } = this.stuff(owner, uniq, room, first), m = new T.Mesh(g, mat); if (first >= 0) { const { list, from, ball } = this.cut(1 / 14, 1.6); g.setIndex(new T.BufferAttribute(list, 1)); m.matrixAutoUpdate = false; view.stand(m, depth, ball, from); } else { g.setIndex(new T.BufferAttribute(this.p.length > 196_605 ? new Uint32Array(this.i.all) : new Uint16Array(this.i.all), 1)); g.computeBoundingSphere(); }
    m.renderOrder = 6; if (!room && first < 0) { view.cast(m, depth); if (g.boundingSphere!.radius < 4) view.lone(m); } view.scene.add(m); return m; // the walls outside already throw a room's shadow
  }
  /** Its corners as the card wants them, what they are painted with and what throws their shadow. */
  private stuff(owner: { value: T.Vector3 }, uniq?: Record<string, T.IUniform>, room = false, first = -1) {
    const g = new T.BufferGeometry(), set = (name: string, a: T.TypedArray, k: number, share = false) => g.setAttribute(name, new T.BufferAttribute(a, k, share));
    set('position', new Float32Array(this.p.all), 3); set('aNor', new Int8Array(this.n.all), 4, true); set('uv', this.u.all.slice(), 2); set('aCol', new Uint8Array(this.c.all), 4, true); set('aLay', this.l.all.slice(), 4, true); set('aSpan', this.e.all.slice(), 2, true);
    return { g, ...paint(owner, uniq, room, first) };
  }
  /** What had been going up is done: painted from now on like any other house, which lets the card pass over whatever its own walls hide. */
  static done(m: T.Mesh, owner: { value: T.Vector3 }) { const { mat, depth } = paint(owner); (m.material as T.Material).dispose(); (m.userData.depth as T.Material).dispose(); m.material = mat; m.userData.depth = depth; }
}
function paint(owner: { value: T.Vector3 }, uniq?: Record<string, T.IUniform>, room = false, first = -1) {
    const uniforms = { uAlb: U.uAlb, uNrm: U.uNrm, uOwner: owner, uDay: DAY, uHinge: HINGED, uKind: { value: new T.Vector2(+room, first + 1) }, ...uniq }, grow = !!uniq?.uGrow, defines: Record<string, number> = grow ? { GROW: 1 } : {};
    const mat = material({ slow: 5, vert: VERT, frag: FRAG, uniforms, defines, side: grow ? T.DoubleSide : T.FrontSide, late: grow });
    return { mat, depth: depthMaterial({ vert: VERT, uniforms, side: T.DoubleSide, defines, frag: '#ifdef GROW\nin vec3 vP;uniform vec2 uGrow;\n#endif\nvoid main(){\n#ifdef GROW\nif(vP.y>uGrow.x+uGrow.y)discard;\n#endif\n}' }) };
}
/** 1 in daylight, 0 at night: drives lit windows. */
export const DAY = { value: 1 };

/** Door leaves that one mesh can turn. */
export const LEAVES = 256;
/** Where each leaf of the island hinges, and the sine and cosine of how far it is turned. */
export const HINGES = new T.DataTexture(new Float32Array(LEAVES * 40 * 4), LEAVES, 40, T.RGBAFormat, T.FloatType); HINGES.needsUpdate = true;
const HINGED = { value: HINGES };
// walls, rooms and doors are one shader told apart by `uKind`: three of them took the driver seconds more on a first visit
const VERT = /* glsl */ `in vec4 aNor;in vec4 aCol;in vec4 aLay;in vec2 aSpan;out vec3 vP;out vec4 vN;out vec2 vUv;out vec4 vC;flat out float vL;out vec2 vQ;flat out vec2 vS;
uniform highp sampler2D uHinge;uniform vec2 uKind;
void main(){vec3 p=position,n=aNor.xyz;vec4 B=floor(aLay*255.+.5);float s=B.y/255.; // the bytes arrive as shares of 255
  if(uKind.y>.5){int q=int(uKind.y)-1+int(B.y);vec4 h=texelFetch(uHinge,ivec2(q%${LEAVES},q/${LEAVES}),0);s=0.;p.xz-=h.xy;p.xz=vec2(p.x*h.w+p.z*h.z,p.z*h.w-p.x*h.z)+h.xy;n.xz=vec2(n.x*h.w+n.z*h.z,n.z*h.w-n.x*h.z);}
  s*=1.-.9*uKind.x; // no wind in a room, and cloth leaves the wall it hangs on but never enters it
if(s>0.){vec3 d=vec3(uWind.x,0.,uWind.y)*s*(.22*sin(uTime*1.7+p.x*.6+p.y*1.3)+.1*sin(uTime*3.9+p.z*2.)+.14);float k=dot(d,n);p+=d+n*(abs(k)-k);}vP=p;vN=vec4(n,aNor.w);vUv=uv;vC=aCol;vL=B.x;vQ=aLay.zw;vS=aSpan*65.535;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  #ifdef DEPTH
  if(B.x>14.5&&B.x<16.5)gl_Position=vec4(0.,0.,-2.,1.); // glass lets the sun in
  #endif
}`;
const FRAG = /* glsl */ `in vec3 vP;in vec4 vN;in vec2 vUv;in vec4 vC;flat in float vL;in vec2 vQ;flat in vec2 vS;uniform sampler2DArray uAlb,uNrm;uniform vec3 uOwner;uniform float uDay;uniform vec2 uKind;
#ifdef GROW
uniform vec2 uGrow;
#endif
void main(){
  #ifdef GROW
  if(vP.y>uGrow.x+uGrow.y)discard;
  #endif
  int L=int(vL+.5);float len=length(vN.xyz),turn=smoothstep(.9,.77,len);vec3 n=vN.xyz/max(len,1e-3);if(dot(n,cross(dFdx(vP),dFdy(vP)))<0.)n=-n; // where two faces are joined their directions blend and fall short
  float lay=L==13||L==19?2.:L==14?12.:L==22?4.:L>14?9.:vL;bool lime=L==22;if(lime)L=4;
  vec3 gu,gv;tangents(n,vP,vUv,gu,gv);vec2 uv=vUv;float far=distance(vP,cameraPosition);
  vec2 ux=dFdx(vUv),uy=dFdy(vUv);
  vec4 t,m;if(uRelief>0){if((L==4||L==5)&&far<15.){ // walk the ray into the wall until it meets a stone
    vec3 v=(vP-cameraPosition)/far;float nv=max(-dot(n,v),.14),st=1./float(uRelief),y=1.,h=0.,b=0.;
    vec3 into=(v+n*nv)*(L==4?.05:.035)*smoothstep(15.,9.,far)/nv;vec2 q=vec2(dot(gu,into),dot(gv,into))*st;
    for(int i=0;i<uRelief;i++){h=textureGrad(uAlb,vec3(uv,lay),ux,uy).a;if(h>=y)break;b=h;uv+=q;y-=st;}
    float over=max(h-y,0.);uv-=q*(over/max(over+y+st-b,1e-4));
  }t=textureGrad(uAlb,vec3(uv,lay),ux,uy);m=textureGrad(uNrm,vec3(uv,lay),ux,uy);}else{t=texture(uAlb,vec3(uv,lay),uKeen);m=texture(uNrm,vec3(uv,lay),uKeen);}
  float gh=vP.y-groundH(vP.xz),nz=texture(uNoise,vP.xz*.11+vP.y*.07).r,ns=texture(uNoise,vec2((vP.x+vP.z)*.23,vP.y*.018)).g;
  if(L==9){float k=smoothstep(.38,.6,nz*.55+ns*.45);t=mix(t,textureGrad(uAlb,vec3(uv.yx*.43+.31,lay),ux.yx*.43,uy.yx*.43),k);m=mix(m,textureGrad(uNrm,vec3(uv.yx*.43+.31,lay),ux.yx*.43,uy.yx*.43),k);} // laid by hand: no two stretches alike
  vec3 k2=vC.rgb*2.,c=t.rgb*t.rgb*k2*k2;m.xy=(m.xy*2.-1.)*(L==18?.35:L==19?.4:L==20||L==23?.3:L==21?1.5:1.);
  float bare=0.,wash=0.;vec2 lump=vec2(0.);
  if(L==9){ // put on with a trowel, never quite even, and gone in places down to the laths
    vec2 q=vUv*1.9;float h=texture(uNoise,q).r;lump=(vec2(texture(uNoise,q+vec2(.012,0.)).r,texture(uNoise,q+vec2(0.,.012)).r)-h)*4.2*smoothstep(45.,8.,far);
    float g=texture(uNoise,vUv*.47+.37).r*.86+texture(uNoise,vUv*2.3).g*.14;bare=smoothstep(.735,.745,g);
  }
  if(lime){ // limewash over rubble: whole above, rubbed off by shoulders and benches below
    float hy=-vUv.y*2.5;wash=smoothstep(-.04,.05,hy-1.3-(nz-.5)*1.5-(ns-.5)*.6+(t.a-.5)*.12)*(1.-smoothstep(.725,.74,texture(uNoise,vUv*.37+.11).r*.85+texture(uNoise,vUv*2.3).g*.15));m.xy*=mix(1.,.34,wash);
  }
  // hand-cut pieces: corners are rounded off and rub down to bare material
  float bw=L==7?.016:L==4?.05:L==13?.008:0.,worn=0.;vec3 bev=vec3(0.);
  vec3 gs,gt;tangents(n,vP,vQ*vS,gs,gt);
  if(bw>0.&&far<(L==4?26.:34.)){
    vec2 a=vQ*vS,b=(1.-vQ)*vS,k=1.-smoothstep(vec2(0.),vec2(bw),min(a,b)+(t.a-.5)*bw*.9),s=mix(vec2(1.),vec2(-1.),step(a,b));
    k*=L==4?smoothstep(26.,10.,far)*.7:smoothstep(34.,18.,far); // walls are built in lengths: from afar they read as one
    k*=1.-turn;bev=(gs*s.x*k.x+gt*s.y*k.y)*.85*(1.-step(.5,vN.w));worn=max(k.x,k.y)*mix(1.,.7,step(.5,vN.w));
  }
  if(L<14||L==19)worn=max(worn,turn*step(.5,vN.w));worn*=smoothstep(.25,.75,t.a*.6+ns*.7);
  vec3 p=normalize(n+bev+(normalize(gu+1e-7)*m.x+normalize(gv+1e-7)*m.y)*(L==4||L==5?1.35:1.)-normalize(gu+1e-7)*lump.x-normalize(gv+1e-7)*lump.y);
  bool room=uKind.x>.5;float ao=mix(m.w,1.,L==12||L==14?.86:L==2?(room?.6:.42):wash*.88);if(room){gRoom=vC.a*vC.a;gIn=1.;}else{roomAt(vP);ao*=vC.a*mix(.45,1.,smoothstep(-.15,1.1,gh));}
  float rough=m.z+(nz-.5)*.2-worn*.12,metal=0.,tr=0.;
  bool out_=!room&&gIn<.5;
  if(L==7){ // oak, chestnut and pine, waxed indoors and silvered by the weather
    float hi=max(k2.r,max(k2.g,k2.b)),lo=min(k2.r,min(k2.g,k2.b)),dye=sat((hi-lo)/max(hi,.01)*2.6-.42)*step(k2.r,k2.b),gr=dot(t.rgb*t.rgb,vec3(.3,.5,.2));
    c=mix(vec3(.079,.05,.027),t.rgb*t.rgb,room?.56:.72)*3.3*pow(k2,vec3(1.45));c*=mix(vec3(1.),vec3(1.12,.94,.78),smoothstep(.62,.4,nz));c=mix(c,k2*k2*(.1+1.5*gr),dye*smoothstep(.2,.42,ns*.5+t.a*.55)); // paint, flaked
    if(out_){float gray=smoothstep(.3,.72,ns*.55+nz*.45)*(.42+.3*max(n.y,0.));c=mix(c,vec3(dot(c,vec3(.3,.52,.18)))*vec3(1.12,1.06,.96)*1.12,gray*(1.-dye));c*=mix(.5,1.,smoothstep(-.1,.5,gh+(nz-.5)*.6));}
    else rough-=.16*max(n.y,0.)+.05;
    c=mix(c,c*1.5+vec3(.05,.036,.02),worn*.75);
  }
  if(L==4||L==5||L==9||L==2){ // rain streaks, moss at the foot and on ledges
    float run=smoothstep(.3,.68,ns*.6+nz*.4),moss=smoothstep(.62,.8,nz+.32*smoothstep(1.6,.0,gh)+.3*max(n.y,0.)-.12);
    if(L==9)c*=mix(vec3(.9,.86,.8),vec3(1.05),smoothstep(.3,.62,nz))*(1.-.16*turn);if(room){if(L==2)c=mix(vec3(.175,.163,.146)*k2*k2,c,.42);c*=mix(.86,1.06,run);if(L==4){vec3 mid=vec3(.168,.152,.128)*k2*k2;c=mix(mid,c,.62);}} // soot and hands instead of rain
    else c=mix(c*mix(.62,1.12,run),vec3(.055,.075,.022)*(.5+t.a),moss*(L==5?.34:.75));
  }
  if(L==4)c=mix(c,c*1.4+.012,worn*.6)*vec3(1.18,1.13,1.02);
  if(L==6)c=mix(c,max(c,vec3(.092,.067,.047)*k2*k2),.88);if(L==2)c=mix(c,max(c,vec3(.15,.143,.13)*k2*k2),.78); // cut from the quarry's good beds: none of the holes a cliff has
  if(L==5){float jn=smoothstep(.4,.12,t.a);if(room)c=mix(c,vec3(.105,.088,.068)*k2*k2*(.7+.6*nz),smoothstep(.01,.04,t.g-(t.r+t.b)*.5)*.92);else c=mix(c,c*1.5+.006,jn*.6);ao=mix(ao,max(ao,.5),jn);} // no moss grows under a roof
  if(L==4){float jn=smoothstep(.44,.14,t.a);c=mix(c,vec3(.185,.16,.128)*k2*k2*(.72+.5*nz),jn*.85);ao=mix(ao,max(ao,room?.6:.46),jn);} // the joints are packed with mortar
  if(L==9&&bare>0.){float y=vUv.y*3./.052,f=fract(y+.06*sin(vUv.x*7.)),gap=smoothstep(.0,.08,f)*smoothstep(.86,.74,f),fade=smoothstep(.5,.12,fwidth(y));vec3 daub=vec3(.29,.205,.125)*(.55+.8*t.a)*mix(.86,mix(.5,1.08,gap),fade)*(.88+.24*fract(sin(floor(y)*41.7)*91.3));c=mix(c,daub,bare);rough=mix(rough,.85,bare);ao*=mix(1.,.55+.45*gap,bare*fade);}
  if(lime){ // lined in red ochre to pass for squared stone
    float hy=-vUv.y*2.5,hx=vUv.x*2.5,row=floor(hy/.5);vec2 b=vec2(hx/1.05+.5*mod(row,2.),hy/.5),g=.5-abs(fract(b)-.5);float d=min(g.x*1.05,g.y*.5),fw=fwidth(hy)+fwidth(hx),line=(1.-smoothstep(.007,.009+fw,d))*min(1.,.02/(fw+.012));
    vec3 l=vec3(.42,.35,.25)*k2*(.84+.3*ns)*mix(1.06,.8,smoothstep(.35,.75,nz))*(.94+.08*fract(sin(dot(floor(b),vec2(17.3,71.1)))*331.));l=mix(l,vec3(.3,.085,.04),line*.62*smoothstep(.28,.6,ns*.6+nz*.5));c=mix(c,l,wash);rough=mix(rough,.88,wash);
  }
  if(L==10&&out_){float old=smoothstep(.34,.7,nz*.6+ns*.4);c=mix(c*1.12,vec3(dot(c,vec3(.34)))*vec3(1.04,1.,.93),old*.55);c=mix(c,vec3(.07,.085,.028)*(.5+t.a),smoothstep(.6,.78,nz+.12*n.y)*.6);}
  if(L==8){float mo=smoothstep(.55,.75,nz);c=mix(c*1.25,vec3(.05,.065,.02)*(.4+t.a),mo*.6);}
  if(L==13){c=mix(vec3(.16,.16,.17)*(.6+.8*t.a),vec3(.46,.44,.42),worn*.8);c=mix(c,vec3(.12,.05,.022),smoothstep(.56,.78,nz)*.55);metal=mix(.9,.35,smoothstep(.56,.78,nz)*.55);rough=.5+(nz-.5)*.3-worn*.2;}
  if(L==18){ // thrown clay under a glaze that ran in the kiln and left the foot bare
    float line=.17+.26*(ns-.4),foot=1.-smoothstep(line-.015,line+.02,vQ.y);c=k2*k2*.34*(.72+.5*t.a)*mix(.8,1.12,ns);c=mix(c,c*vec3(1.35,1.05,.8)+.02,foot*.6);rough=mix(.26,.72,foot)+(nz-.5)*.12;
  }
  if(L==19){c=mix(vec3(.62,.4,.15),vec3(.82,.6,.28),worn)*(.7+.5*t.a);c=mix(c,vec3(.13,.1,.05),smoothstep(.5,.75,nz)*.5);metal=.95;rough=.36+(nz-.5)*.3-worn*.12;}
  if(L==20){c=k2*k2*.36*(.9+.2*t.a);rough=.42;tr=.35;}
  if(L==21){ // bread: baked dark underneath and on the ridges, floury on top
    float bake=smoothstep(.3,.75,nz*.5+t.a*.35+.25*max(n.y,0.)-.12);c=mix(vec3(.46,.22,.075),vec3(.2,.075,.02),bake)*k2;c=mix(c,vec3(.62,.54,.42),smoothstep(.55,.8,ns*.7+t.a*.35)*sat(n.y)*.55);rough=.62;
  }
  if(L==23){ // a leaf: its rib and the veins that leave it at a slant are paler, and the day comes through between them
    float e=abs(vQ.x-.5),rib=1.-smoothstep(.012,.055,e),w=fract(vQ.y*8.-e*5.),vein=smoothstep(.22,.02,min(w,1.-w))*smoothstep(9.,3.,far)*(1.-rib);c=k2*k2*.34*(.78+.4*t.a)*(.88+.26*ns);c=mix(c,c*1.8+vec3(.018,.026,.008),rib*.7+vein*.32);rough=.52-.1*rib+(nz-.5)*.12;tr=.6;
  }
  if(L==12){ // homespun: an even cloth sewn in widths, with folds that keep the damp and mud at the hem
    c*=pow(vec3(.27)/max(t.rgb*t.rgb,vec3(.02)),vec3(.92));float w=abs(fract(vUv.x*1.25)-.5),fw=fwidth(vUv.x*1.25),sm=(1.-smoothstep(.006,.016+fw,w))*(1.-smoothstep(.02,.09,fw));c*=1.-sm*.34;c*=.9+.2*ns;
    if(!room)c*=mix(vec3(.5,.43,.34),vec3(1.),smoothstep(-.05,.34,gh+(nz-.5)*.5));
  }
  if(L==12||L==14){tr=.55;if(L==14){ // the owner's colour, hemmed and embroidered in yellow thread
      c=uOwner*(.45+.7*t.a);float W=65./max(length(gs),.01),H=65./max(length(gt),.01);
      if(W>.3&&W<9.&&vQ.x>.001&&abs(vQ.x-.5)+abs(vQ.y-.5)>.0){vec2 q=vec2((vQ.x-.5)*W,(vQ.y-.6)*H)/W,e=vec2(min(vQ.x,1.-vQ.x)*W,(1.-vQ.y)*H);float w=max(fwidth(q.x),fwidth(q.y))*1.2+.003,hem=smoothstep(.03+w,.03,abs(e.x-.05*W)/max(W,.6)*1.4);
        float d;if(uOwner.b>uOwner.r){vec2 a=abs(q);d=min(max(a.x*2.6+a.y,0.)-.17,abs(length(q)-.24)-.018);d=min(d,abs(q.y+.36+.05*sin(q.x*22.))*1.1-.016+step(.3,a.x));}else{vec2 a=vec2(abs(q.x),q.y);float t3=.1-abs(fract(q.x*5.+.5)-.5)*.3;d=max(a.x-.22,max(-q.y-.13,q.y-.02-t3*(.8+.6*step(a.x,.1))));d=min(d,max(a.x-.24,abs(q.y+.17)-.018));d=min(d,abs(q.y+.3)*1.+.0-.014+step(.2,a.x));}
        float g=max(hem,smoothstep(w,-w,d));c=mix(c,vec3(.62,.44,.16)*(.55+.6*t.a),g*.85);}
    }}
  if(L==16){ // old glass in lead: from inside, a piece of the sky
    vec2 q=vUv*5.5,g=abs(fract(vec2(q.x+q.y,q.x-q.y))-.5);float lead=smoothstep(.44,.47,max(g.x,g.y));
    vec2 cell=floor(vec2(q.x+q.y,q.x-q.y)+.5);float r1=fract(sin(dot(cell,vec2(12.7,78.2)))*437.5),r2=fract(r1*57.3);
    vec3 d=normalize(vP-cameraPosition);d=normalize(d+(vec3(r1,r2,fract(r1*91.7))-.5)*.16+(texture(uNoise,vUv*.7).rgg-.5)*.12); // each piece blown by hand and set a little askew
    float tree=smoothstep(-.03,.05,d.y+.05-.1*texture(uNoise,vec2(atan(d.x,d.z)*.9,.3)).r);vec3 land=mix(uBounce*vec3(.9,1.1,.62)+uSunCol*vec3(.018,.022,.011),uHorizon*.6+uAmbient*.3,.6);
    vec3 s=mix(land,skyBase(vec3(d.x,max(d.y,.03),d.z))*.8,tree);float sun=pow(sat(dot(d,uSunDir)),6.);s+=uSunCol*(.05*sat(dot(-n,uSunDir))+.3*sun*tree);
    s=mix(s,vec3(1.04,1.02,.94)*dot(s,vec3(.3,.5,.2))*1.35,.62)*mix(vec3(.78,.84,.72),vec3(1.08,1.06,.96),r2)*(1.-.35*smoothstep(.25,.47,max(g.x,g.y)));outColor=vec4(mix(s,vec3(.012),lead),1.);return;}
  vec3 own=vec3(0.);
  if(L==17){ // coals under ash: the fire breathes in the cracks
    float g1=texture(uNoise,vP.xz*2.3+vP.y).r,g2=texture(uNoise,vP.xz*6.1-uTime*.02).g,h=smoothstep(.44,.66,g1*.65+g2*.4)*(.72+.28*sin(uTime*1.7+g2*19.+vP.x*5.));c=mix(vec3(.018,.016,.015),vec3(.24,.22,.2),smoothstep(.55,.35,g1)*max(n.y,0.));own=k2*k2*h*h*2.6;rough=.9;ao=1.;
  }
  float shade=shadowAt(vP,n);if((L==12||L==14)&&!room)own=c*uSunCol*gSun*(.022+.085*abs(dot(n,uSunDir)))*vec3(1.12,.94,.66); // canvas lets some of the day through
  if(L==20)own=c*vec3(2.3,1.15,.42)*vN.w*vN.w*(1.-uDay)*(.9+.1*sin(uTime*9.+vP.x*7.));bool glows=false; // a lit candle glows below its flame
  if(L==15){float on=(1.-uDay)*step(.32,fract(dot(floor(vC.rgb*255.+.5),vec3(.37,.71,.13))));glows=on>0.;c=glows?mix(vec3(.02,.026,.034),vec3(1.9,.86,.24),on):vec3(.02,.025,.03);ao=1.;}
  vec3 o=light(c,p,vP,L==15?.12:clamp(rough,.2,1.),metal,ao,tr,shade)+own;if(glows)o=c;
  #ifdef GROW
  o+=vec3(2.6,1.3,.35)*smoothstep(.35,.0,uGrow.x+uGrow.y-vP.y)*step(uGrow.y,uGrow.x+1e3)*step(.001,1.-step(60.,uGrow.y));
  #endif
  outColor=vec4(applyFog(o,vP),1.);
}`;
