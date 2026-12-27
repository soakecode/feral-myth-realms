import type * as T from 'three';
import { Builder, M, type Fire, type Hole, type Pane, type TintIn } from '../gfx/build.js';
import { sack as bag } from './props.js';
import { BODIES, type Solid } from './solids.js';
import { slats, book, books, bunch, candle, cask, cheese, coals, courses, cup, curtain, dish, flags, ham, lantern, LINEN, loaf, mound, pillow, plait, planks, pot, quilt, rug, sheet, spear, sword, tub, vault, WOOL } from './ware.js';

type V = [number, number, number];
export type Trade = 'home' | 'tavern' | 'bakery' | 'store' | 'smith' | 'healer' | 'farm' | 'barracks' | 'chapel' | 'study' | 'fisher' | 'lodge' | 'kitchen' | 'armoury' | 'hall' | 'tower' | 'gate' | 'tent' | 'pavilion' | 'mine' | 'ship';
/** Somewhere to lie, sit, work or stand: the feet, and the way whoever uses it looks. */
export interface Perch { k: 'bed' | 'seat' | 'work' | 'stand' | 'pray'; x: number; y: number; z: number; yaw: number; who: object | null; /** What is done there, by the name of the movement. */ how?: string }
/** Something to be used by hand. */
export interface Thing { k: 'search' | 'read' | 'sleep' | 'fire' | 'food' | 'drink' | 'pray' | 'throne' | 'hone'; x: number; y: number; z: number; label: string; n: number; used: boolean; fire?: Fire }
/** A leaf turns about its hinge; `dir` says which side the hinge is on. */
export interface Leaf { x: number; y: number; z: number; yaw: number; w: number; h: number; dir: 1 | -1; draw: (n: Builder) => void; solid: Solid | null; /** Where its hinge and its angle are kept for the shader. */ turn: number }
/** A doorway: its middle, the way out, and how far open it stands. */
export interface Way { x: number; y: number; z: number; nx: number; nz: number; w: number; /** Steps from the sill to clear floor, inwards and outwards. */ deep: number; far: number; leaves: Leaf[]; open: number; want: number; hold: number; /** Turns a second it is being pushed open at. */ haste: number }
export interface Storey { y: number; /** Way up to the next one, from in front of the first step to beyond the last. */ up?: V[] }
export const TAU = Math.PI * 2; const unit = (v: V): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export { candle, lantern, rug };
/** Runs to the end something that was meant to be done in short steps. */
export const hurry = (g: Generator<void> | void) => { if (g) while (!g.next().done) { /* all at once */ } };

/** What lies inside a building. The walls stand from the start; the rest is made the first time someone comes near. */
export class Plan {
  readonly perches: Perch[] = []; readonly things: Thing[] = []; readonly ways: Way[] = []; readonly panes: Pane[] = []; storeys: Storey[] = []; fires: Fire[] = []; /** Where each storey starts in the mesh, so that only the one in view is drawn. */ readonly cuts: number[] = [];
  name = ''; /** Under cloth: as light inside as out. */ open = false; made = false; shown = false; ready = true; mesh: T.Mesh | null = null; /** Mouth of the chimney. */ smoke: V | null = null; hearth: Fire | null = null; /** Share of the sky a body gets, and what the walls have on average. */ sky = 0.2; mean = 0.2; /** Floor area, for the sunlight it returns. */ area = 20; seed = 1; group = 0; zone = '';
  readonly x: number; readonly y: number; readonly z: number; readonly c: number; readonly s: number; readonly yaw: number;
  /** Half sides of the outer walls (a drum has no depth), floor and roof. */
  constructor(b: Builder, readonly kind: Trade, readonly hw: number, readonly hd: number, y0: number, y1: number, readonly furnish: (n: Builder, p: Plan) => Generator<void> | void) {
    const f = b.here(); this.x = f.x; this.y = f.y; this.z = f.z; this.c = f.c; this.s = f.s; this.yaw = f.yaw; this.y0 = f.y + y0; this.y1 = f.y + y1; this.group = b.group; this.seed = Math.floor(b.r() * 1e6); b.rooms.push(this);
  }
  readonly y0: number; readonly y1: number;
  /** Metres to the nearest outer wall: positive within. */
  depth(x: number, z: number) { const dx = x - this.x, dz = z - this.z; return this.hd > 0 ? Math.min(this.hw - Math.abs(dx * this.c - dz * this.s), this.hd - Math.abs(dx * this.s + dz * this.c)) : this.hw - Math.sqrt(dx * dx + dz * dz); }
  /** An opening with nothing hung in it, in a wall that looks towards +z. */
  gap(b: Builder, x: number, y: number, z: number, w: number) { gap(b, this, x, y, z, w); }
  has(x: number, y: number, z: number, edge = 0.45) { return y > this.y0 - 0.6 && y < this.y1 && this.depth(x, z) > edge; }
  floor(y: number) { let k = 0; for (let i = 1; i < this.storeys.length; i++) if (y > this.storeys[i].y - 0.45) k = i; return k; }
}

// ---- doors -----------------------------------------------------------------------------------------------
/** Hangs a door in an opening of a wall that looks towards +z. The leaves open inwards. */
export function hang(b: Builder, P: Plan, x: number, y: number, z: number, w: number, h: number, o: { two?: boolean; iron?: boolean; t?: number; deep?: number; far?: number } = {}) {
  const at = b.w([x, y, z]), out = b.w([x, y, z + 1]), yaw = b.here().yaw, way: Way = { x: at[0], y: at[1], z: at[2], nx: out[0] - at[0], nz: out[2] - at[2], w, deep: o.deep ?? 1.05, far: o.far ?? 1.15, leaves: [], open: 0, want: 0, hold: 0, haste: 2.3 }, t = o.t ?? 0.62 + b.r() * 0.2;
  for (const s of o.two ? ([1, -1] as const) : ([1] as const)) {
    const L = o.two ? w / 2 : w, p = b.w([x - (s * w) / 2, y, z]);
    const draw = (n: Builder) => {
      const N = Math.max(3, Math.round(L / 0.24)), big = h > 3; for (let k = 0; k < N; k++) n.box(s * ((k + 0.5) * L) / N, 0.03, 0, L / N - 0.007, h - 0.05, 0.06, M.wood, { t: t * (0.86 + n.r() * 0.28), bev: 0.009 });
      for (const k of big ? [0.12, 0.5, 0.86] : [0.17, 0.8]) for (const q of [-1, 1]) { const y = h * k, w = big ? 0.12 : 0.062, x0 = s * 0.02, x1 = s * L * 0.88; n.box((x0 + x1) / 2, y, q * 0.034, Math.abs(x1 - x0), w, 0.01, M.iron, { bev: 0.003 }); n.turned(x1, y + w / 2, q * 0.03, [[w * 0.5, 0], [w * 0.78, 0.004], [w * 0.7, 0.01], [0, 0.012]], M.iron, { dir: [0, 0, q], seg: 8 }); for (let j = 0; j < 3; j++) n.turned(x0 + (x1 - x0) * (0.18 + j * 0.31), y + w / 2, q * 0.038, [[w * 0.17, 0], [w * 0.13, w * 0.1], [0, w * 0.14]], M.iron, { dir: [0, 0, q], seg: 6, t: 1.2 }); }
      for (const q of [-1, 1]) { const x = s * L * 0.88, y = big ? 1.25 : 1.08, r = big ? 0.075 : 0.042, p: V[] = []; n.box(x, y - r * 0.9, q * 0.034, r * 1.3, r * 2.6, 0.012, M.iron, { bev: 0.003 }); for (let j = 0; j <= 10; j++) { const a = (j / 10) * TAU; p.push([x + Math.sin(a) * r, y - r * 0.75 - Math.cos(a) * r, q * 0.052]); } n.tube(p, r * 0.16, M.iron, 1.15, 6); if (!o.iron && q < 0) { n.box((s * L) / 2, h * 0.485, q * 0.045, L * 0.94, 0.11, 0.03, M.wood, { t: t * 0.95, along: true }); n.beam([s * L * 0.1, h * 0.25, q * 0.045], [s * L * 0.86, h * 0.47, q * 0.045], 0.1, M.wood, t * 0.95, 0.03); } } if (o.iron) for (let k = 0; k < 4; k++) n.box(s * L * (0.2 + k * 0.2), 0.1, 0.05, 0.04, h - 0.2, 0.03, M.iron);
    };
    way.leaves.push({ x: p[0], y: p[1], z: p[2], yaw, w: L, h, dir: s, draw, solid: null, turn: -1 });
  }
  P.ways.push(way); return way;
}
/** A doorway with nothing hung in it. */
export function gap(b: Builder, P: Plan, x: number, y: number, z: number, w: number, deep = 1.05, far = 1.15) { const at = b.w([x, y, z]), out = b.w([x, y, z + 1]); P.ways.push({ x: at[0], y: at[1], z: at[2], nx: out[0] - at[0], nz: out[2] - at[2], w, deep, far, leaves: [], open: 1, want: 1, hold: 0, haste: 2.3 }); }

// ---- walls -----------------------------------------------------------------------------------------------
/** A wall with real openings, seen from outside: its face, its thickness and what stops a body. It looks towards +z, from the floor up. */
export function wall(b: Builder, L: number, H: number, z: number, th: number, holes: Hole[], layer: number, t: TintIn, foot = 0, /** How far its timbers stand out, on both sides. */ proud = 0) {
  b.skin((u, v) => [u, v, z], () => [0, 0, 1], [-L / 2, L / 2], [foot, H], holes, layer, t); reveal(b, z, th, holes, layer, t);
  const T = th + proud * 2; let a = -L / 2; for (const h of [...holes].filter((q) => q.door).sort((p, q) => p.x - q.x)) { const x0 = h.x - h.w / 2; if (x0 - a > 0.02) b.solid((a + x0) / 2, foot, z - th / 2, x0 - a, H - foot, T); if (H - h.y - h.h > 0.05) b.solid(h.x, h.y + h.h, z - th / 2, h.w, H - h.y - h.h, T); if (h.y - foot > 0.6) b.solid(h.x, foot, z - th / 2, h.w, h.y - foot, T); a = h.x + h.w / 2; }
  if (L / 2 - a > 0.02) b.solid((a + L / 2) / 2, foot, z - th / 2, L / 2 - a, H - foot, T);
}
/** The thickness of the wall, seen in each opening. */
export function reveal(b: Builder, z: number, th: number, holes: Hole[], layer: number, t: TintIn) {
  for (const h of holes) {
    const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, y0 = h.y, y1 = h.y + h.h, i = z - th, A = [0.85, 0.5, 0.5, 0.85];
    b.quad([x0, y0, z], [x0, y0, i], [x0, y1, i], [x0, y1, z], [1, 0, 0], layer, t, [0, -y0, th, -y0, th, -y1, 0, -y1], A, 'none'); b.quad([x1, y0, z], [x1, y0, i], [x1, y1, i], [x1, y1, z], [-1, 0, 0], layer, t, [0, -y0, th, -y0, th, -y1, 0, -y1], A, 'none');
    b.quad([x0, y1, z], [x0, y1, i], [x1, y1, i], [x1, y1, z], [0, -1, 0], layer, t, [0, 0, 0, th, h.w, th, h.w, 0], [0.6, 0.4, 0.4, 0.6], 'none'); if (!h.door) b.quad([x0, y0, z], [x0, y0, i], [x1, y0, i], [x1, y0, z], [0, 1, 0], layer, t, [0, 0, 0, th, h.w, th, h.w, 0], A, 'none');
  }
}
/** The same wall from the room, cut fine enough to hold the light, and the daylight each window lets in. */
export function lining(n: Builder, P: Plan, L: number, H: number, z: number, holes: Hole[], layer: number, t: TintIn, y0: number, y1: number, bright = 1) {
  const dim = (d: number) => 0.52 + 0.48 * Math.min(1, Math.pow(Math.max(0, d) / 0.9, 0.7)); n.skin((u, v) => [u, v, z], () => [0, 0, -1], [-L / 2, L / 2], [0, H], holes, layer, t, { cell: 0.6, ao: (v, u) => dim(v) * dim(H - v) * dim(L / 2 - Math.abs(u)) });
  for (const h of holes) {
    const c = n.w([h.x, h.y + h.h / 2, z]), o = n.w([h.x, 0, z - 1]), f = n.here(); P.panes.push({ x: c[0], y: c[1], z: c[2], nx: o[0] - c[0], nz: o[2] - c[2], a: h.w * h.h, k: (h.door ? 0.45 : 1.5) * bright, y0: f.y + y0, y1: f.y + y1 });
    if (!h.door) n.quad([h.x - h.w / 2, h.y, z + 0.1], [h.x + h.w / 2, h.y, z + 0.1], [h.x + h.w / 2, h.y + h.h, z + 0.1], [h.x - h.w / 2, h.y + h.h, z + 0.1], [0, 0, -1], M.pane, 1, [0, 0, h.w, 0, h.w, h.h, 0, h.h], undefined, 'none');
  }
}

// ---- finding room for things -------------------------------------------------------------------------------
type Rect = [number, number, number, number];
/** Something a body cannot walk through: middle, half sides, and the cosine and sine of its turn. */
type Slab = [number, number, number, number, number, number];
const BODY = 0.34, near = (b: Slab, x: number, z: number, m: number) => { const dx = x - b[0], dz = z - b[1]; return Math.abs(dx * b[4] - dz * b[5]) < b[2] + m && Math.abs(dx * b[5] + dz * b[4]) < b[3] + m; };
/** Square metres of floor cut off from the rest, or a thousand when nobody could get next to the last thing that came in. */
function cutOff(hx: number, hz: number, round: boolean, bars: readonly Slab[], pit?: (x: number, z: number) => boolean, /** Filled with which bars somebody can stand by. */ seen?: boolean[]): number {
  const C = hx * hz > 40 ? 0.4 : 0.25, nx = Math.ceil((hx * 2) / C), nz = Math.ceil((hz * 2) / C), a = new Uint8Array(nx * nz), last = bars.length - 1, at = (i: number, h: number) => -h + (i + 0.5) * C; let free = 0, big = 0, touch = last < 0, met: boolean[] = []; const stack: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = at(i, hx), z = at(j, hz); if ((round ? x * x + z * z > (hx - BODY) ** 2 : Math.abs(x) > hx - BODY || Math.abs(z) > hz - BODY) || pit?.(x, z) || bars.some((b) => near(b, x, z, BODY))) a[j * nx + i] = 1; else free++; }
  for (let k = 0; k < a.length; k++) {
    if (a[k]) continue; let n = 0, l = last < 0; const t: boolean[] = []; a[k] = 1; stack.push(k); while (stack.length) { const q = stack.pop()!, i = q % nx, j = (q / nx) | 0; n++; l ||= near(bars[last], at(i, hx), at(j, hz), BODY + C * 1.6); if (seen) for (let b = 0; b <= last; b++) t[b] ||= near(bars[b], at(i, hx), at(j, hz), BODY + C * 1.05); if (i > 0 && !a[q - 1]) { a[q - 1] = 1; stack.push(q - 1); } if (i < nx - 1 && !a[q + 1]) { a[q + 1] = 1; stack.push(q + 1); } if (j > 0 && !a[q - nx]) { a[q - nx] = 1; stack.push(q - nx); } if (j < nz - 1 && !a[q + nx]) { a[q + nx] = 1; stack.push(q + nx); } }
    if (n > big) { big = n; touch = l; met = t; }
  }
  if (seen) { seen.length = 0; for (let b = 0; b <= last; b++) seen.push(!!met[b]); }
  return touch ? (free - big) * C * C : 1e3;
}
/** A rectangular room being furnished: who stands where, against which wall. */
export class Fit {
  /** Floor that is spoken for, and what stands on it. */ readonly taken: Rect[] = []; private readonly bars: Slab[] = []; private lost = -1; /** Which pieces a body can walk up to: none may shut another off. */ private open: boolean[] = [];
  /** Something that takes floor and bars the way. */
  bar(...l: Rect[]) { for (const r of l) { this.taken.push(r); this.bars.push([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2, 1, 0]); } }
  /** Could people still get everywhere, and up to this too, if it stood here? */
  private roomy(r: Rect) { if (this.lost < 0) { const b = this.bars.splice(0); this.lost = cutOff(this.w / 2, this.d / 2, false, []); this.bars.push(...b); if (b.length) this.lost = Math.max(this.lost, Math.min(9, cutOff(this.w / 2, this.d / 2, false, this.bars))); } this.bars.push([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2, 1, 0]); const now: boolean[] = [], q = cutOff(this.w / 2, this.d / 2, false, this.bars, undefined, now); if (q <= this.lost + 0.5 && this.open.every((o, i) => !o || now[i])) { this.open = now; return true; } this.bars.pop(); return false; }
  constructor(readonly n: Builder, readonly P: Plan, readonly y: number, readonly w: number, readonly d: number, readonly holes: Hole[][]) {}
  private free(x0: number, z0: number, x1: number, z1: number, gap = 0.04) { for (const r of this.taken) if (x0 < r[2] + gap && x1 > r[0] - gap && z0 < r[3] + gap && z1 > r[1] - gap) return false; return true; }
  /** Backs a piece against a wall, corners first; tall ones leave the windows alone. */
  put(w: number, d: number, tall: boolean, draw: () => void, side = -1): boolean {
    const at: Array<[number, number, number]> = []; for (let s = 0; s < 4; s++) {
      if (side >= 0 && s !== side) continue; const L = s % 2 ? this.d : this.w, D = s % 2 ? this.w : this.d;
      for (let u = -L / 2 + w / 2 + 0.03; u <= L / 2 - w / 2; u += 0.17) {
        if (this.holes[s].some((h) => (tall || h.door) && Math.abs(u - h.x) < (w + h.w) / 2 + (h.door ? 0.35 : 0.06))) continue; const r = this.box(s, u, D / 2 - d / 2, w, d); if (!this.free(...r)) continue;
        at.push([(L / 2 - Math.abs(u)) * 0.35 + this.n.r() * 1.6, s, u]);
      }
    }
    at.sort((a, b) => a[0] - b[0]); for (const [, s, u] of at.slice(0, 14)) { const D = s % 2 ? this.w : this.d, r = this.box(s, u, D / 2 - d / 2, w, d); if (!this.roomy(r)) continue; this.taken.push(r); this.n.in(0, this.y, 0, (s * Math.PI) / 2, () => this.n.in(u, 0, D / 2 - 0.02, Math.PI, draw)); return true; }
    return false;
  }
  private box(s: number, u: number, v: number, w: number, d: number): Rect { const a = (s * Math.PI) / 2, c = Math.round(Math.cos(a)), q = Math.round(Math.sin(a)), x = u * c + v * q, z = -u * q + v * c, ex = (s % 2 ? d : w) / 2, ez = (s % 2 ? w : d) / 2; return [x - ex, z - ez, x + ex, z + ez]; }
  /** Stands a piece in the open, with a passage all round it. */
  mid(w: number, d: number, draw: () => void, pass = 0.7): boolean {
    const at: Array<[number, number, number, number]> = []; for (let k = 0; k < 70; k++) {
      const turn = this.n.r() < 0.5, W = turn ? d : w, D = turn ? w : d, x = (this.n.r() - 0.5) * (this.w - W - 0.5), z = (this.n.r() - 0.5) * (this.d - D - 0.5); if (Math.abs(x) + W / 2 > this.w / 2 - 0.2 || Math.abs(z) + D / 2 > this.d / 2 - 0.2 || !this.free(x - W / 2, z - D / 2, x + W / 2, z + D / 2, pass)) continue;
      at.push([Math.abs(x) * 0.6 + Math.abs(z) + this.n.r() * 0.5, x, z, turn ? Math.PI / 2 : 0]);
    }
    at.sort((a, b) => a[0] - b[0]); for (const [, x, z, a] of at.slice(0, 8)) { const W = a ? d : w, D = a ? w : d, r: Rect = [x - W / 2, z - D / 2, x + W / 2, z + D / 2]; if (!this.roomy(r)) continue; this.taken.push(r); this.n.in(x, this.y, z, a, draw); return true; }
    return false;
  }
}
/** The same for a round room: pieces back on to the wall at a free angle. */
export class Ring {
  private open: boolean[] = []; readonly taken: Array<[number, number]> = []; private readonly bars: Slab[] = []; private readonly pits: Array<[number, number, number]> = []; private readonly pit = (x: number, z: number) => { const l = Math.sqrt(x * x + z * z), a = Math.atan2(x, z); return this.pits.some(([m, h, r]) => l > r - BODY && Math.abs(Math.atan2(Math.sin(a - m), Math.cos(a - m))) < h + BODY / Math.max(0.6, l)); };
  constructor(readonly n: Builder, readonly P: Plan, readonly y: number, readonly r: number) {}
  /** Stairs and holes along the wall, from a radius outwards. */
  hole(a: number, half: number, from: number) { this.pits.push([a, half, from]); }
  private roomy(b: Slab) { const now: boolean[] = []; this.bars.push(b); if (cutOff(this.r, this.r, true, this.bars, this.pit, now) < 0.5 && this.open.every((o, i) => !o || now[i])) { this.open = now; return true; } this.bars.pop(); return false; }
  /** Angles are measured from +z towards +x. */
  block(a: number, half: number) { this.taken.push([a, half]); }
  put(w: number, d: number, _tall: boolean, draw: () => void): boolean {
    const back = Math.sqrt(Math.max(0.1, this.r * this.r - (w * w) / 4)) - 0.05, half = Math.atan2(w / 2, back - d) + 0.06, s = this.n.r() * TAU; for (let k = 0; k < 48; k++) {
      const a = s + (k / 48) * TAU; if (this.taken.some(([b, h]) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < h + half)) continue; if (!this.roomy([Math.sin(a) * (back - d / 2), Math.cos(a) * (back - d / 2), w / 2, d / 2, Math.cos(a), Math.sin(a)])) continue; this.taken.push([a, half]); this.n.in(Math.sin(a) * back, this.y, Math.cos(a) * back, a + Math.PI, draw); return true;
    }
    return false;
  }
  mid(w: number, d: number, draw: () => void) { const a = this.n.r() * 6; if (!this.roomy([0, 0, w / 2, d / 2, Math.cos(a), Math.sin(a)])) return false; this.n.in(0, this.y, 0, a, draw); return true; }
}
type Space = Pick<Fit, 'put' | 'mid'>;

// ---- furniture: the back stands on the wall and +z looks into the room -------------------------------------------
const DYE = WOOL, GRAIN = (n: Builder, a: number, b: number) => a + n.r() * b;
const some = <A>(n: Builder, a: readonly A[]) => a[Math.floor(n.r() * a.length)];
export const perch = (n: Builder, P: Plan, k: Perch['k'], x: number, y: number, z: number, yaw = 0, how?: string) => { const w = n.w([x, y, z]); P.perches.push({ k, x: w[0], y: w[1], z: w[2], yaw: n.here().yaw + yaw, who: null, how }); };
export const thing = (n: Builder, P: Plan, k: Thing['k'], x: number, y: number, z: number, label: string, v = 0, fire?: Fire) => { const w = n.w([x, y, z]), t: Thing = { k, x: w[0], y: w[1], z: w[2], label, n: v, used: false, fire }; P.things.push(t); return t; };
const legs = (n: Builder, w: number, d: number, h: number, th: number, t: TintIn, z = 0) => { for (const i of [-1, 1]) for (const j of [-1, 1]) n.box(i * (w / 2 - th), 0, z + j * (d / 2 - th), th, h, th, M.wood, { t }); };
const knob = (n: Builder, x: number, y: number, z: number, r = 0.016, layer: number = M.brass) => n.turned(x, y, z, [[r * 0.5, 0], [r * 0.45, r * 0.7], [r, r * 1.3], [r * 0.9, r * 2.1], [0, r * 2.4]], layer, { dir: [0, 0, 1], seg: 8 });
export const post = (n: Builder, x: number, z: number, h: number, th: number, t: number) => { n.box(x, 0, z, th, h, th, M.wood, { t }); n.turned(x, h, z, [[th * 0.3, 0], [th * 0.26, 0.012], [th * 0.48, 0.03], [th * 0.5, 0.05], [th * 0.3, 0.075], [0, 0.084]], M.wood, { t, seg: 10 }); };
/** A seat for several on splayed legs. */
const bench = (n: Builder, P: Plan, x: number, z: number, l: number, yaw: number, t: number) => { n.box(x, 0.4, z, l, 0.05, 0.28, M.wood, { t, along: true }); for (const s of [-1, 1]) for (const k of [-1, 1]) n.beam([x + s * (l / 2 - 0.12), 0, z + k * 0.115], [x + s * (l / 2 - 0.2), 0.41, z + k * 0.07], 0.05, M.wood, t * 0.85); n.beam([x - l / 2 + 0.17, 0.17, z], [x + l / 2 - 0.17, 0.17, z], 0.032, M.wood, t * 0.8, 0.05); for (let k = 0; k < Math.floor(l / 0.72); k++) perch(n, P, 'seat', x - l / 2 + 0.36 + k * 0.72, 0.44, z, yaw); };
export const stool = (n: Builder, P: Plan, x: number, z: number, yaw: number) => { n.turned(x, 0.4, z, [[0.13, 0], [0.165, 0.006], [0.175, 0.022], [0.172, 0.04], [0.155, 0.05], [0.155, 0.05], [0, 0.044]], M.wood, { t: 0.9, seg: 16 }); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + yaw, s = Math.sin(a), c = Math.cos(a); n.tube([[x + s * 0.17, 0, z + c * 0.17], [x + s * 0.135, 0.2, z + c * 0.135], [x + s * 0.095, 0.405, z + c * 0.095]], (q) => 0.014 + 0.006 * Math.sin(q * 3.1), M.wood, 0.75, 7); } n.solid(x, 0, z, 0.3, 0.45, 0.3, 0, true); perch(n, P, 'seat', x, 0.44, z, yaw); };
const box = slats;
/** What stands about on a table. */
const papers = (n: Builder, x: number, y: number, z: number) => { sheet(n, x, y, z, 0.22, 0.3, 0.12); if (n.q() < 0.7) sheet(n, x - 0.2, y + 0.002, z + 0.03, 0.2, 0.27, -0.3); n.turned(x + 0.24, y, z - 0.02, [[0, 0], [0.026, 0], [0.026, 0], [0.03, 0.012], [0.026, 0.034], [0.013, 0.04], [0.016, 0.05], [0.01, 0.05], [0.008, 0.036]], M.glaze, { t: [0.45, 0.42, 0.5], seg: 10 }); n.tube([[x + 0.24, y + 0.03, z - 0.02], [x + 0.265, y + 0.12, z - 0.045], [x + 0.32, y + 0.2, z - 0.08]], (k) => 0.0016 + 0.009 * Math.max(0, Math.sin((k - 0.25) * 4.2)), M.cloth, [1.7, 1.66, 1.58], 4); };

type Draw = (n: Builder, P: Plan) => void;
/** Width, depth, whether it covers a window, and how it is made. */
export const GEAR: Record<string, [number, number, boolean, Draw]> = {
  bed: [1.08, 2.08, false, (n, P) => {
    const t = GRAIN(n, 0.62, 0.3), d = some(n, DYE) as V; for (const s of [-1, 1]) { post(n, s * 0.49, 0.05, 1.02, 0.085, t); post(n, s * 0.49, 2.0, 0.58, 0.085, t); n.box(s * 0.5, 0.2, 1.02, 0.045, 0.17, 1.9, M.wood, { t: t * 1.05 }); }
    planks(n, 0, 0.4, 0.05, 0.9, 0.032, 0.42, 1, t * 1.1); n.box(0, 0.82, 0.05, 0.92, 0.1, 0.05, M.wood, { t: t * 1.15, along: true }); n.box(0, 0.24, 2.0, 0.92, 0.24, 0.04, M.wood, { t: t * 1.1, along: true }); n.box(0, 0.26, 1.02, 0.94, 0.05, 1.9, M.wood, { t: t * 0.7 });
    n.box(0, 0.31, 1.03, 0.94, 0.16, 1.88, M.cloth, { t: [1.24, 1.14, 0.9], bev: 0.05 }); pillow(n, 0, 0.455, 0.33, 0.68, 0.15, 0.4); quilt(n, 0, 0.47, 1.3, 0.97, 1.32, 0.2, d, n.q() < 0.5 ? (some(n, DYE) as V) : undefined); quilt(n, 0, 0.499, 0.72, 1.035, 0.24, 0.17, LINEN);
    n.solid(0, 0, 1.02, 1.04, 0.52, 2.05); perch(n, P, 'bed', 0, 0.5, 1.02, 0); thing(n, P, 'sleep', 0, 0.5, 1.2, 'Dormir'); }],
  cot: [0.84, 1.98, false, (n, P) => {
    for (const s of [-1, 1]) n.tube([[s * 0.36, 0.34, 0.03], [s * 0.355, 0.325, 1], [s * 0.36, 0.34, 1.95]], 0.024, M.wood, 0.85, 8); for (const z of [0.22, 1.74]) for (const s of [-1, 1]) n.beam([s * 0.34, 0, z], [-s * 0.34, 0.335, z + s * 0.03], 0.04, M.wood, 0.75); const e = some(n, [[0.8, 0.6, 0.46], [0.54, 0.6, 0.52], [0.85, 0.74, 0.55]] as V[]);
    n.drape((u, v) => [(u - 0.5) * 0.74, 0.365 - 0.05 * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(v * Math.PI)), 1.93 - v * 1.88], 8, 6, M.cloth, [1.16, 1.06, 0.86]); quilt(n, 0, 0.36, 1.25, 0.68, 1.24, 0.09, e); n.turned(-0.24, 0.42, 0.22, [[0, 0], [0.075, 0.01], [0.09, 0.05], [0.086, 0.24], [0.09, 0.43], [0.075, 0.47], [0, 0.48]], M.cloth, { dir: [1, 0, 0], t: LINEN, seg: 12, off: 0.05 }); n.solid(0, 0, 0.98, 0.8, 0.42, 1.9); perch(n, P, 'bed', 0, 0.42, 1, 0); thing(n, P, 'sleep', 0, 0.45, 1.2, 'Dormir'); }],
  bunk: [1, 2.02, true, (n, P) => {
    for (const i of [-1, 1]) for (const z of [0.06, 1.96]) post(n, i * 0.46, z, 1.68, 0.08, 0.68); for (const y of [0.3, 1.2]) { for (const s of [-1, 1]) { n.box(s * 0.46, y, 1, 0.045, 0.13, 1.84, M.wood, { t: 0.8 }); n.box(0, y, s > 0 ? 1.96 : 0.06, 0.84, 0.13, 0.04, M.wood, { t: 0.78, along: true }); } n.box(0, y + 0.06, 1, 0.88, 0.04, 1.84, M.wood, { t: 0.6 }); n.box(0, y + 0.1, 1, 0.82, 0.11, 1.8, M.cloth, { t: [1.24, 1.14, 0.9], bev: 0.04 }); quilt(n, 0, y + 0.205, 1.32, 0.83, 1.14, 0.08, some(n, [[0.68, 0.52, 0.42], [0.52, 0.56, 0.5], [0.6, 0.44, 0.4]] as V[])); pillow(n, 0, y + 0.19, 0.32, 0.5, 0.11, 0.3); }
    for (let k = 0; k < 4; k++) n.beam([0.49, 0.34 + k * 0.27, 1.5], [0.49, 0.34 + k * 0.27, 1.9], 0.032, M.wood, 0.85); n.beam([0.49, 0, 1.5], [0.49, 1.5, 1.5], 0.045, M.wood, 0.8); n.solid(0, 0, 1, 1, 1.5, 2); perch(n, P, 'bed', 0, 0.48, 1, 0); }],
  shelf: [1.3, 0.38, true, (n, P) => larder(n, P, 'jar')], pantry: [1.3, 0.38, true, (n, P) => larder(n, P, 'bread')], herbs: [1.3, 0.38, true, (n, P) => larder(n, P, 'herb')], bookcase: [1.4, 0.36, true, (n, P) => larder(n, P, 'book')],
  wardrobe: [1.15, 0.58, true, (n, P) => {
    const t = GRAIN(n, 0.58, 0.25); n.box(0, 0.08, 0.28, 1.08, 1.85, 0.5, M.wood, { t: t * 0.9 }); n.box(0, 1.9, 0.29, 1.14, 0.045, 0.56, M.wood, { t: t * 1.15, along: true }); n.box(0, 1.94, 0.295, 1.22, 0.05, 0.6, M.wood, { t: t * 1.25, along: true }); n.box(0, 0, 0.29, 1.14, 0.1, 0.55, M.wood, { t: t * 0.8, along: true });
    for (const s of [-1, 1]) { const x = s * 0.268; for (const e of [-1, 1]) n.box(x + e * 0.2, 0.2, 0.545, 0.085, 1.6, 0.04, M.wood, { t: t * 1.2 }); for (const y of [0.2, 0.95, 1.7]) n.box(x, y, 0.545, 0.32, 0.1, 0.038, M.wood, { t: t * 1.2, along: true }); for (const y of [0.3, 1.05]) n.box(x, y + 0.012, 0.536, 0.3, 0.62, 0.032, M.wood, { t: t * 1.05, bev: 0.022 }); knob(n, s * 0.075, 1.0, 0.565); for (const y of [0.42, 1.5]) n.box(s * 0.5, y, 0.558, 0.05, 0.1, 0.02, M.iron); }
    n.solid(0, 0, 0.29, 1.15, 2, 0.58); thing(n, P, 'search', 0, 1, 0.5, 'Registrar el armario', 1); }],
  dresser: [1.25, 0.5, false, (n, P) => {
    const t = GRAIN(n, 0.66, 0.25); n.box(0, 0.08, 0.23, 1.18, 0.78, 0.42, M.wood, { t: t * 0.9 }); planks(n, 0, 0.86, 0.25, 1.28, 0.5, 0.045, 3, t * 1.25); for (const i of [-1, 1]) for (const j of [0.05, 0.42]) n.box(i * 0.55, 0, j, 0.075, 0.1, 0.075, M.wood, { t: t * 0.8 });
    for (const s of [-1, 0, 1]) { n.box(s * 0.385, 0.62, 0.446, 0.35, 0.19, 0.03, M.wood, { t: t * 1.15, along: true }); knob(n, s * 0.385, 0.715, 0.46); for (const e of [-1, 1]) n.box(s * 0.385 + e * 0.145, 0.13, 0.446, 0.06, 0.46, 0.032, M.wood, { t: t * 1.15 }); for (const y of [0.13, 0.53]) n.box(s * 0.385, y, 0.446, 0.235, 0.06, 0.03, M.wood, { t: t * 1.15, along: true }); n.box(s * 0.385, 0.195, 0.44, 0.225, 0.33, 0.028, M.wood, { t, bev: 0.016 }); knob(n, s * 0.385 + 0.11, 0.38, 0.462, 0.012); }
    pot(n, -0.42, 0.905, 0.22, 0.1, 0.24, undefined, 'jug'); pot(n, 0.1, 0.905, 0.16, 0.055, 0.26, undefined, 'flask'); cup(n, 0.3, 0.905, 0.26); cup(n, 0.42, 0.905, 0.2); for (let k = 0; k < 3; k++) dish(n, -0.14, 0.905 + k * 0.012, 0.24, 0.1, false); n.solid(0, 0, 0.25, 1.25, 0.9, 0.5); thing(n, P, 'search', 0, 0.8, 0.45, 'Registrar los cajones', 1); }],
  coffer: [0.95, 0.5, false, (n, P) => {
    const t = GRAIN(n, 0.66, 0.3), lid = (x0: number, x1: number, r: number, layer: number, c: TintIn) => n.drape((u, v) => { const a = v * Math.PI; return [x0 + (x1 - x0) * u, 0.355 + Math.sin(a) * r * 0.62, 0.26 + Math.cos(a) * r]; }, 1, 9, layer, c, { uv: (u, v) => [v * r * 3, u * (x1 - x0)] }); for (let k = 0; k < 3; k++) for (const e of [-1, 1]) { n.box(0, 0.02 + k * 0.112, 0.26 + e * 0.215, 0.88, 0.108, 0.03, M.wood, { t: t * (0.9 + n.q() * 0.22), along: true }); n.box(e * 0.425, 0.02 + k * 0.112, 0.26, 0.03, 0.108, 0.42, M.wood, { t: t * (0.9 + n.q() * 0.22), along: true }); }
    lid(-0.45, 0.45, 0.235, M.wood, t * 1.1); for (const s of [-1, 1]) n.drape((u, v) => { const a = u * Math.PI; return [s * 0.449, 0.35 + v * Math.sin(a) * 0.146, 0.26 + Math.cos(a) * 0.235]; }, 9, 1, M.wood, t, { nor: () => [s, 0, 0], uv: (u, v) => [u * 0.4, v * 0.14] }); for (const x of [-0.32, 0.32]) { lid(x - 0.026, x + 0.026, 0.241, M.iron, 1); for (const e of [-1, 1]) n.box(x, 0.02, 0.26 + e * 0.231, 0.052, 0.335, 0.008, M.iron); }
    n.box(0, 0.24, 0.495, 0.13, 0.15, 0.014, M.brass, { bev: 0.004 }); n.tube([[-0.02, 0.33, 0.5], [-0.018, 0.29, 0.515], [0.018, 0.29, 0.515], [0.02, 0.33, 0.5]], 0.006, M.iron, 1, 6); for (const s of [-1, 1]) n.tube([[s * 0.442, 0.24, 0.2], [s * 0.475, 0.2, 0.22], [s * 0.475, 0.2, 0.3], [s * 0.442, 0.24, 0.32]], 0.007, M.iron, 1, 6); n.solid(0, 0, 0.26, 0.92, 0.5, 0.5); thing(n, P, 'search', 0, 0.45, 0.4, 'Abrir el arca', 2); }],
  barrels: [1.25, 0.68, false, (n) => { cask(n, -0.3, 0, 0.33); cask(n, 0.33, 0, 0.32, 0.3, 0.78); if (n.r() < 0.6) { planks(n, 0.33, 0.78, 0.32, 0.4, 0.3, 0.022, 2, 0.95); pot(n, 0.36, 0.802, 0.32, 0.075, 0.18, undefined, 'jug'); cup(n, 0.23, 0.802, 0.36); } n.solid(-0.3, 0, 0.33, 0.6, 0.8, 0.6, 0, true); n.solid(0.33, 0, 0.32, 0.6, 0.8, 0.6, 0, true); }],
  sacks: [1.2, 0.7, false, (n) => { bag(n, -0.32, 0, 0.3); bag(n, 0.26, 0, 0.28); bag(n, -0.02, 0, 0.56, 0.9); bag(n, 0, 0.42, 0.28, 0.85); n.solid(0, 0, 0.33, 1, 0.55, 0.6); }],
  crates: [1.25, 0.72, false, (n, P) => { for (const [x, z, s, y] of [[-0.3, 0.34, 0.57, 0], [0.32, 0.33, 0.51, 0], [-0.22, 0.32, 0.44, 0.6]]) box(n, x, y, z, s, s, s, (n.r() - 0.5) * 0.25); if (n.q() < 0.6) pot(n, 0.36, 0.54, 0.34, 0.08, 0.2); n.solid(0, 0, 0.35, 1.2, 0.58, 0.64); thing(n, P, 'search', 0, 0.5, 0.5, 'Mirar entre las cajas', 1); }],
  casks: [2.1, 0.95, true, (n, P) => {
    for (const x of [-0.68, 0, 0.68]) { cask(n, x, 0.52, 0.08, 0.3, 0.8, [0, 0, 1]); n.turned(x, 0.36, 0.85, [[0.018, 0], [0.018, 0.05], [0.012, 0.055], [0.012, 0.1], [0.018, 0.105], [0.018, 0.125], [0, 0.128]], M.brass, { dir: [0, 0, 1], seg: 8 }); n.tube([[x, 0.36, 0.955], [x, 0.4, 0.955], [x + 0.022, 0.405, 0.955]], 0.006, M.brass, 1, 5); } for (const x of [-0.34, 0.34]) cask(n, x, 1.045, 0.1, 0.27, 0.74, [0, 0, 1]);
    for (const z of [0.2, 0.74]) { n.box(0, 0, z, 2, 0.24, 0.11, M.wood, { t: 0.7, along: true }); for (const x of [-1, -0.34, 0.34, 1]) n.box(x * 0.99, 0.22, z, 0.1, 0.12, 0.1, M.wood, { t: 0.65 }); } n.solid(0, 0, 0.48, 2.05, 1.3, 0.9); thing(n, P, 'drink', 0, 0.8, 0.8, 'Servirte una jarra'); }],
  // drawn to one side of its place: whoever serves has to get in and out behind it
  counter: [3.14, 1.65, false, (n, P) => {
    n.in(-0.32, 0, 0, 0, () => {
      for (let k = 0; k < 2; k++) { const y = 1.25 + k * 0.42; n.box(0, y, 0.14, 2.3, 0.036, 0.26, M.wood, { t: 0.82, along: true }); for (const x of [-0.95, 0, 0.95]) { n.beam([x, y - 0.2, 0.02], [x, y - 0.005, 0.21], 0.032, M.wood, 0.7); n.box(x, y - 0.22, 0.022, 0.05, 0.22, 0.035, M.wood, { t: 0.7 }); } } for (let k = 0; k < 11; k++) { const x = -1.02 + k * 0.205, y = 1.286 + (k % 2) * 0.42; if (k % 3) cup(n, x, y, 0.15, 1.05); else pot(n, x, y, 0.14, 0.075, 0.19); } n.solid(0, 1.25, 0.14, 2.3, 0.7, 0.26, 0, false, true);
      n.box(0, 0.04, 1.36, 2.36, 0.93, 0.4, M.wood, { t: 0.62 }); for (let k = 0; k < 6; k++) n.box(-1.18 + k * 0.472, 0, 1.575, 0.085, 0.97, 0.05, M.wood, { t: 0.85 }); for (const y of [0.02, 0.86]) n.box(0, y, 1.572, 2.44, 0.11, 0.045, M.wood, { t: 0.88, along: true }); for (let k = 0; k < 5; k++) n.box(-0.944 + k * 0.472, 0.14, 1.562, 0.36, 0.7, 0.036, M.wood, { t: 0.76, bev: 0.02 }); planks(n, 0, 0.97, 1.38, 2.58, 0.58, 0.06, 3, 1.05); n.tube([[-1.2, 0.2, 1.68], [0, 0.2, 1.685], [1.2, 0.2, 1.68]], 0.018, M.brass, 1, 8); for (const x of [-1.1, 0, 1.1]) n.tube([[x, 0.2, 1.68], [x, 0.18, 1.6]], 0.01, M.brass, 1, 6);
      cup(n, -0.8, 1.03, 1.36); cup(n, -0.55, 1.03, 1.42); cup(n, -0.68, 1.03, 1.28); pot(n, 0.2, 1.03, 1.32, 0.1, 0.26, undefined, 'jug'); dish(n, 0.5, 1.03, 1.44, 0.11, true); candle(n, 0.85, 1.03, 1.34); n.solid(0, 0, 1.38, 2.5, 1.05, 0.5); perch(n, P, 'work', 0, 0, 0.75, 0, 'Tinker'); perch(n, P, 'stand', -0.7, 0, 2.05, Math.PI); perch(n, P, 'stand', 0.75, 0, 2.05, Math.PI); thing(n, P, 'drink', -0.7, 1, 1.4, 'Pedir una cerveza'); }); }],
  table: [1.95, 1.5, false, (n, P) => board(n, P, 1.8)], longtable: [3.3, 1.5, false, (n, P) => board(n, P, 3.1)],
  desk: [1.35, 1.1, false, (n, P) => {
    planks(n, 0, 0.735, 0.32, 1.32, 0.64, 0.045, 3, 0.95); legs(n, 1.26, 0.6, 0.735, 0.065, 0.75, 0.32); for (const e of [-1, 1]) n.box(0, 0.62, 0.32 + e * 0.25, 1.12, 0.1, 0.028, M.wood, { t: 0.8, along: true }); n.box(0.38, 0.5, 0.32, 0.36, 0.23, 0.48, M.wood, { t: 0.74 }); for (const y of [0.515, 0.625]) { n.box(0.38, y, 0.565, 0.33, 0.095, 0.024, M.wood, { t: 0.9, along: true }); knob(n, 0.38, y + 0.05, 0.576, 0.011); } n.beam([-0.55, 0.12, 0.32], [0.55, 0.12, 0.32], 0.035, M.wood, 0.7, 0.05);
    books(n, -0.42, 0.78, 0.13, 0.36); book(n, -0.4, 0.78, 0.4, 0.17, 0.045, 0.23, some(n, DYE)); papers(n, 0.04, 0.782, 0.36); candle(n, 0.52, 0.78, 0.2); n.solid(0, 0, 0.32, 1.3, 0.8, 0.62); stool(n, P, 0, 0.88, Math.PI); thing(n, P, 'read', 0.05, 0.85, 0.4, 'Leer los papeles'); }],
  oven: [1.9, 1.5, true, (n, P) => {
    courses(n, -0.92, 0.92, 0, 0.8, 1.14, 0.26, 0.95, 0.27); for (const s of [-1, 1]) n.in(s * 0.92, 0, 0.6, (s * Math.PI) / 2, () => courses(n, -0.62, 0.62, 0, 0.8, -0.24, 0.24, 0.92, 0.27)); n.box(0, 0.78, 0.7, 1.88, 0.075, 1.42, M.stone, { t: 1.02 }); vault(n, 0, 0.855, 0.62, [[0.9, 0], [0.905, 0.1], [0.88, 0.26], [0.81, 0.44], [0.68, 0.62], [0.5, 0.77], [0.3, 0.87], [0.14, 0.91]], 0.17, [1.14, 0.92, 0.74]); n.solid(0, 0.855, 0.62, 1.8, 0.9, 0, 0, true, false, { tip: 0.4 });
    n.box(0, 1.5, 0.27, 0.56, 1.6, 0.46, M.stone, { t: 0.92 }); n.drape((u, v) => { const a = u * Math.PI; return [Math.cos(a) * 0.33, 0.9 + Math.max(0, Math.sin(a)) * v * 0.42, 1.455]; }, 12, 3, M.stone, 0.1, { nor: () => [0, 0, 1] }); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI, b = ((k + 1) / 7) * Math.PI, m = (a + b) / 2, r = 0.42, w = 0.2; n.in(0, 0, 0, 0, () => n.beam([Math.cos(a + 0.012) * r, 0.9 + Math.sin(a + 0.012) * r, 1.44], [Math.cos(b - 0.012) * r, 0.9 + Math.sin(b - 0.012) * r, 1.44], w, M.stone, 1 + (n.q() - 0.5) * 0.24, 0.15)); void m; }
    n.box(0, 0.8, 1.5, 0.98, 0.075, 0.3, M.stone, { t: 1.05 }); coals(n, 0, 0.9, 1.3, 0.5, 0.3, 0.08); n.tube([[0.86, 0.02, 1.52], [0.8, 1, 1.24], [0.74, 1.72, 1.02]], 0.017, M.wood, 0.95, 7); n.beam([0.74, 1.7, 1.025], [0.71, 2.06, 0.92], 0.24, M.wood, 1, 0.018); for (let k = 0; k < 5; k++) n.beam([-0.8 + (k % 3) * 0.13, 0.07 + (k > 2 ? 0.115 : 0), 1.42], [-0.8 + (k % 3) * 0.13 + 0.02, 0.07 + (k > 2 ? 0.115 : 0), 1.86], 0.12, M.bark, 0.95);
    n.solid(0, 0, 0.7, 1.85, 1.9, 1.45); n.fire(0, 0.95, 1.6, 0.42, { low: true }); perch(n, P, 'work', 0, 0, 2, Math.PI, 'Stir'); }],
  trough: [1.9, 0.85, false, (n, P) => {
    planks(n, 0, 0.785, 0.4, 1.82, 0.76, 0.06, 4, 1.15); legs(n, 1.7, 0.7, 0.785, 0.09, 0.8, 0.4); for (const e of [-1, 1]) n.box(0, 0.66, 0.4 + e * 0.29, 1.5, 0.11, 0.03, M.wood, { t: 0.85, along: true }); for (const x of [-0.62, -0.3, 0.02]) loaf(n, x, 0.845, 0.35 + n.r() * 0.15, 0.13); loaf(n, -0.2, 0.845, 0.66, 0.075, 2.3, 0.2); n.turned(0.6, 0.845, 0.4, [[0, 0], [0.12, 0], [0.12, 0], [0.17, 0.05], [0.2, 0.12], [0.19, 0.125], [0.155, 0.06], [0, 0.05]], M.wood, { t: 0.85, seg: 18 }); mound(n, 0.6, 0.91, 0.4, 0.15, 0.08, 0.14, M.wax, [1.5, 1.4, 1.18], 14, 5, 0.09); n.turned(0.18, 0.88, 0.62, [[0, 0], [0.014, 0.004], [0.017, 0.07], [0.012, 0.08], [0.034, 0.09], [0.034, 0.3], [0.012, 0.31], [0.017, 0.32], [0.014, 0.386], [0, 0.39]], M.wood, { dir: [1, 0, 0.1], t: 1.1, seg: 12 });
    n.solid(0, 0, 0.4, 1.8, 0.85, 0.75); perch(n, P, 'work', 0, 0, 1.15, Math.PI, 'Knead'); thing(n, P, 'food', 0, 0.9, 0.5, 'Coger un pan'); }],
  loom: [1.35, 0.8, true, (n, P) => {
    const c = some(n, DYE) as V; for (const s of [-1, 1]) { n.box(s * 0.6, 0, 0.4, 0.085, 1.7, 0.085, M.wood, { t: 0.82 }); n.box(s * 0.6, 0, 0.4, 0.085, 0.08, 0.76, M.wood, { t: 0.78 }); for (const e of [-1, 1]) n.beam([s * 0.6, 0.06, 0.4 + e * 0.32], [s * 0.6, 0.42, 0.4 + e * 0.03], 0.045, M.wood, 0.75); } for (const [y, r] of [[0.55, 0.045], [1.6, 0.05]]) n.turned(-0.6, y, 0.4, [[r * 0.6, 0], [r, 0.05], [r, 1.15], [r * 0.6, 1.2]], M.wood, { dir: [1, 0, 0], t: 0.95, seg: 12 });
    n.drape((u, v) => [(u - 0.5) * 0.96, 0.56 + v * 0.62, 0.442 + 0.004 * Math.sin(u * 22) * v], 10, 8, M.cloth, c, { ts: (_u, v) => (Math.floor(v * 9) % 4 === 1 ? LINEN : c) }); for (let k = 0; k < 30; k++) n.quad([-0.47 + k * 0.0324, 1.17, 0.44], [-0.4676 + k * 0.0324, 1.17, 0.44], [-0.4676 + k * 0.0324, 1.6, 0.445], [-0.47 + k * 0.0324, 1.6, 0.445], [0, 0, 1], M.cloth, [1.5, 1.42, 1.2], undefined, undefined, 'none'); n.box(0, 1.24, 0.47, 1.06, 0.03, 0.03, M.wood, { t: 1, along: true }); n.turned(0.05, 1.19, 0.48, [[0, 0], [0.012, 0.03], [0.014, 0.1], [0.012, 0.17], [0, 0.2]], M.wood, { dir: [1, 0, 0], t: 1.2, seg: 8 });
    n.solid(0, 0, 0.4, 1.3, 1.7, 0.5); perch(n, P, 'work', 0, 0, 0.95, Math.PI, 'Tinker'); }],
  tools: [1.6, 0.7, true, (n, P) => {
    planks(n, 0, 0.78, 0.32, 1.58, 0.62, 0.075, 2, 1); legs(n, 1.5, 0.56, 0.78, 0.1, 0.78, 0.32); n.box(0, 0.2, 0.32, 1.3, 0.035, 0.46, M.wood, { t: 0.72, along: true }); for (let k = 0; k < 4; k++) n.box(0, 1.18 + k * 0.18, 0.024, 1.5, 0.172, 0.034, M.wood, { t: 0.7 + n.q() * 0.14, along: true });
    for (let k = 0; k < 6; k++) { const x = -0.62 + k * 0.25, y = 1.24 + n.q() * 0.05; if (k % 3 === 0) { n.tube([[x, y, 0.07], [x + 0.003, y + 0.2, 0.072], [x, y + 0.36, 0.07]], (q) => 0.011 + 0.004 * Math.sin(q * 5), M.wood, 1, 7); n.box(x, y + 0.34, 0.07, 0.13, 0.055, 0.05, M.iron, { t: 1.1 }); } else if (k % 3 === 1) { n.turned(x, y + 0.3, 0.07, [[0, 0], [0.014, 0.006], [0.016, 0.06], [0.011, 0.1], [0.008, 0.11]], M.wood, { t: 1.05, seg: 8 }); n.box(x, y + 0.08, 0.07, 0.026, 0.23, 0.008, M.iron, { t: 1.25 }); } else for (const s of [-1, 1]) n.tube([[x + s * 0.03, y, 0.065], [x + s * 0.012, y + 0.2, 0.068], [x - s * 0.012, y + 0.27, 0.068], [x - s * 0.02, y + 0.33, 0.066], [x - s * 0.004, y + 0.37, 0.066]], 0.0065, M.iron, 1.1, 5); }
    n.box(-0.42, 0.855, 0.3, 0.12, 0.09, 0.2, M.iron); n.box(-0.42, 0.945, 0.3, 0.16, 0.05, 0.24, M.iron, { t: 1.15 }); n.box(0.35, 0.855, 0.34, 0.56, 0.032, 0.13, M.wood, { t: 1.2, rot: 0.3, along: true }); n.box(0.05, 0.855, 0.44, 0.1, 0.07, 0.07, M.wood, { t: 0.95, rot: 0.6 }); n.solid(0, 0, 0.32, 1.55, 0.86, 0.6); perch(n, P, 'work', 0, 0, 1, Math.PI, 'Hammer'); thing(n, P, 'hone', 0, 0.9, 0.4, 'Repasar el filo de tus armas'); }],
  rack: [1.7, 0.45, true, (n, P) => {
    for (const s of [-1, 1]) { n.box(s * 0.78, 0, 0.12, 0.09, 1.5, 0.11, M.wood, { t: 0.72 }); n.box(s * 0.78, 0, 0.22, 0.09, 0.075, 0.42, M.wood, { t: 0.7 }); } n.box(0, 1.2, 0.13, 1.6, 0.085, 0.09, M.wood, { t: 0.85, along: true }); n.box(0, 0.05, 0.34, 1.6, 0.06, 0.12, M.wood, { t: 0.8, along: true }); for (let k = 0; k <= 6; k++) n.turned(-0.72 + k * 0.24, 1.245, 0.17, [[0.012, 0], [0.012, 0.09], [0.017, 0.1], [0, 0.115]], M.wood, { dir: [0, 0, 1], t: 0.95, seg: 7 });
    for (let k = 0; k < 6; k++) { const x = -0.6 + k * 0.24; if (k % 3 === 1) sword(n, x, 1.13, 0.21, 0.98, unit([0, -1, 0.13]), [1, 0, 0]); else spear(n, [x, 0.11, 0.35], [x, 1.78, 0.15]); } n.solid(0, 0, 0.2, 1.65, 1.6, 0.4); thing(n, P, 'hone', 0, 1, 0.3, 'Repasar el filo de tus armas'); }],
  armour: [0.75, 0.7, true, (n) => {
    for (const a of [0.785, -0.785]) n.beam([-Math.cos(a) * 0.27, 0.035, 0.34 - Math.sin(a) * 0.27], [Math.cos(a) * 0.27, 0.035, 0.34 + Math.sin(a) * 0.27], 0.07, M.wood, 0.75); n.turned(0, 0.05, 0.34, [[0.05, 0], [0.034, 0.05], [0.03, 0.5], [0.032, 1.5]], M.wood, { t: 0.75, seg: 10 }); n.beam([-0.27, 1.27, 0.34], [0.27, 1.27, 0.34], 0.05, M.wood, 0.75);
    n.turned(0, 0.86, 0.34, [[0.168, 0], [0.176, 0.012], [0.166, 0.05], [0.172, 0.1], [0.205, 0.22], [0.222, 0.32], [0.215, 0.4], [0.17, 0.46], [0.095, 0.485], [0.088, 0.5]], M.iron, { t: 1.2, seg: 22, flat: 0.7, off: 0 }); n.turned(0, 0.62, 0.34, [[0.24, 0], [0.225, 0.08], [0.2, 0.17], [0.172, 0.245]], M.cloth, { t: [0.62, 0.42, 0.3], seg: 20, flat: 0.74, off: 0.03 }); n.turned(0, 0.87, 0.34, [[0.18, 0], [0.186, 0.006], [0.186, 0.034], [0.18, 0.04]], M.cloth, { t: [0.44, 0.28, 0.2], seg: 20, flat: 0.71, off: 0 }); n.box(0, 0.87, 0.475, 0.05, 0.045, 0.012, M.brass);
    for (const s of [-1, 1]) { mound(n, s * 0.25, 1.24, 0.34, 0.1, 0.1, 0.1, M.iron, 1.2, 14, 5, 0); for (let k = 0; k < 3; k++) n.turned(s * 0.27, 1.16 - k * 0.055, 0.34, [[0.088 - k * 0.006, 0], [0.093 - k * 0.006, 0.006], [0.082 - k * 0.006, 0.07]], M.iron, { t: 1.15, seg: 14, off: 0 }); }
    n.turned(0, 1.46, 0.34, [[0.112, 0], [0.118, 0.01], [0.112, 0.06], [0.116, 0.13], [0.108, 0.2], [0.082, 0.255], [0.04, 0.29], [0, 0.3]], M.iron, { t: 1.25, seg: 18, flat: 1.14, off: 0 }); n.beam([0, 1.5, 0.47], [0, 1.72, 0.42], 0.014, M.brass, 1, 0.02); n.box(0, 1.585, 0.462, 0.17, 0.014, 0.02, M.iron, { t: 0.25, bev: 0 }); n.solid(0, 0, 0.34, 0.6, 1.7, 0.6, 0, true); }],
  altar: [2.4, 1.6, true, (n, P) => {
    n.box(0, 0, 0.7, 2.3, 0.14, 1.3, M.stone, { t: 1.05 }); courses(n, -0.75, 0.75, 0.14, 1.03, 0.14, 0.62, 1.1, 0.3); n.box(0, 1.03, 0.45, 1.72, 0.11, 0.76, M.stone, { t: 1.25 }); n.drape((u, v) => { const s = v * 1.24, x = (u - 0.5) * 0.66, l = 0.62 - s; return l > 0 ? [x, 1.13 - l, 0.842 + 0.006 * Math.sin(u * 19 + l * 3) * (0.3 + l)] : [x, 1.146, Math.max(0.09, 0.836 + l * 1.2)]; }, 12, 12, M.banner, 1, { share: true });
    for (const s of [-1, 1]) { candle(n, s * 0.62, 1.14, 0.4, s > 0); candle(n, s * 0.46, 1.14, 0.28, false); n.tube([[s * 0.03, 1.56, 0.14], [s * 0.2, 1.72, 0.13], [s * 0.4, 1.96, 0.16], [s * 0.42, 2.2, 0.2], [s * 0.34, 2.42, 0.22]], (k) => 0.026 - k * 0.017, M.wax, [1.3, 1.14, 0.86], 8); for (const [x, y, u, v] of [[0.22, 1.74, 0.17, 2.02], [0.37, 1.92, 0.27, 2.2], [0.42, 2.12, 0.52, 2.34]]) n.tube([[s * x, y, 0.14], [s * (x * 0.6 + u * 0.4), y * 0.5 + v * 0.5, 0.17], [s * u, v, 0.2]], (k) => 0.016 - k * 0.011, M.wax, [1.36, 1.2, 0.92], 7); }
    n.turned(0, 1.14, 0.16, [[0, 0], [0.09, 0], [0.09, 0], [0.095, 0.03], [0.07, 0.06], [0.06, 0.2], [0.075, 0.3], [0.09, 0.36], [0.07, 0.44], [0, 0.48]], M.wood, { t: 1.05, seg: 14, flat: 0.8 }); dish(n, 0.12, 1.14, 0.56, 0.1, true); n.solid(0, 0, 0.45, 1.7, 1.14, 0.75); for (const x of [-0.7, 0.7]) perch(n, P, 'pray', x, 0, 1.75, Math.PI); thing(n, P, 'pray', 0, 1.1, 0.8, 'Rezar'); }],
  pew: [1.9, 0.55, false, (n, P) => { bench(n, P, 0, 0.3, 1.8, Math.PI, 0.82); for (const y of [0.52, 0.7]) n.box(0, y, 0.125, 1.76, 0.15, 0.03, M.wood, { t: 0.85, along: true }); for (const s of [-1, 1]) { n.box(s * 0.87, 0, 0.13, 0.05, 0.92, 0.06, M.wood, { t: 0.78 }); n.beam([s * 0.87, 0.6, 0.14], [s * 0.87, 0.6, 0.42], 0.045, M.wood, 0.8, 0.05); } n.solid(0, 0, 0.28, 1.8, 0.86, 0.4); }],
  nets: [1.5, 0.6, true, (n) => {
    for (const s of [-1, 1]) n.tube([[s * 0.65, 0, 0.42], [s * 0.63, 1, 0.24], [s * 0.6, 1.98, 0.08]], 0.027, M.wood, 0.95, 7); n.tube([[-0.68, 1.86, 0.1], [0, 1.83, 0.105], [0.68, 1.86, 0.1]], 0.022, M.wood, 0.95, 7); const c: V = [0.86, 0.78, 0.55]; for (let k = 0; k < 12; k++) for (const e of [-1, 1]) { const x = -0.58 + k * 0.105, b = x + e * 0.16; n.tube([[x, 1.85, 0.12], [x + e * 0.05, 1.3, 0.2 + 0.02 * Math.sin(k)], [b - e * 0.03, 0.75, 0.31 + 0.03 * Math.sin(k * 1.7)], [b, 0.22, 0.42]], 0.0032, M.cloth, c, 3); } n.tube([[-0.7, 0.24, 0.43], [-0.2, 0.17, 0.45], [0.3, 0.2, 0.44], [0.68, 0.26, 0.42]], 0.009, M.cloth, c, 5);
    for (let k = 0; k < 6; k++) n.turned(-0.56 + k * 0.22, 0.2, 0.44, [[0.012, -0.045], [0.042, -0.03], [0.05, 0], [0.042, 0.03], [0.012, 0.045]], M.bark, { t: [1.5, 1.1, 0.7], seg: 9, dir: [1, 0, 0] }); n.tube([[0.72, 0, 0.35], [0.67, 1.05, 0.22], [0.62, 2.1, 0.1]], 0.02, M.wood, 1.1, 7); n.solid(0, 0, 0.3, 1.4, 1.2, 0.35); }],
  hay: [1.7, 1.3, false, (n) => { mound(n, 0, 0, 0.6, 0.76, 0.52, 0.6, M.thatch, [1.5, 1.42, 1.22], 26, 9, 0.2); mound(n, 0.12, 0.2, 0.55, 0.6, 0.5, 0.48, M.thatch, [1.62, 1.5, 1.24], 22, 8, 0.24); mound(n, -0.34, 0, 0.42, 0.42, 0.3, 0.36, M.thatch, [1.55, 1.45, 1.2], 16, 6, 0.26); for (let k = 0; k < 130; k++) { const a = n.q() * TAU, r = k % 3 ? n.q() * 0.72 : 0.6 + n.q() * 0.3, x = Math.cos(a) * r, z = 0.6 + Math.sin(a) * r * 0.78, h = 0.5 * Math.sqrt(Math.max(0, 1 - (r / 0.78) ** 2)) + 0.012 + n.q() * 0.05, l = 0.14 + n.q() * 0.2, b = n.q() * TAU, u = (n.q() - 0.3) * 0.12; n.tube([[x, h, z], [x + Math.cos(b) * l * 0.5, h + u + 0.02, z + Math.sin(b) * l * 0.5], [x + Math.cos(b) * l, h + u * 0.6, z + Math.sin(b) * l]], 0.0025, M.thatch, 1.5, 3); } n.tube([[0.6, 0, 1.12], [0.42, 0.8, 0.72], [0.27, 1.5, 0.38]], 0.017, M.wood, 1, 7); for (const s of [-1, 0, 1]) n.tube([[0.27, 1.48, 0.39], [0.25 + s * 0.07, 1.56, 0.35], [0.21 + s * 0.08, 1.78, 0.27]], 0.007, M.iron, 1.1, 5); n.solid(0, 0, 0.6, 1.4, 0.5, 1.2, 0, true); }],
  tub: [1.2, 1.2, false, (n, P) => { tub(n, 0, 0, 0.6, 0.5, 0.56, 0.6, 0.95, { h: 0.82, layer: M.glaze, t: [0.36, 0.5, 0.55] }); n.drape((u, v) => { const a = v * 1.5 - 0.4; return [0.42 + (u - 0.5) * 0.02 + Math.sin(a) * 0.07 + 0.12, 0.615 - Math.max(0, a) * 0.26 - (a < 0 ? -a * 0.2 : 0), 0.6 + (u - 0.5) * 0.3]; }, 6, 7, M.cloth, LINEN); n.solid(0, 0, 0.6, 1.1, 0.6, 1.1, 0, true); thing(n, P, 'drink', 0, 0.6, 0.7, 'Lavarte la cara'); }],
  cauldron: [1.3, 1.2, false, (n, P) => {
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; n.beam([Math.sin(a) * 0.55, 0, 0.6 + Math.cos(a) * 0.5], [-Math.sin(a) * 0.05, 1.7, 0.6 - Math.cos(a) * 0.05], 0.055, M.bark, 1.1); } n.turned(0, 1.5, 0.6, [[0.075, 0], [0.085, 0.02], [0.08, 0.06], [0.07, 0.07]], M.cloth, { t: [0.7, 0.52, 0.32], seg: 9 }); for (let k = 0; k < 14; k++) n.box(0, 0.98 + k * 0.04, 0.6, k % 2 ? 0.02 : 0.007, 0.046, k % 2 ? 0.007 : 0.02, M.iron);
    n.turned(0, 0.38, 0.6, [[0, 0], [0.1, 0.01], [0.2, 0.05], [0.29, 0.14], [0.315, 0.24], [0.29, 0.33], [0.265, 0.36], [0.3, 0.38], [0.295, 0.395], [0.25, 0.37], [0.262, 0.3]], M.iron, { t: 0.95, seg: 20 }); n.turned(0, 0.695, 0.6, [[0.262, 0], [0.14, 0.006], [0, 0.002]], M.glaze, { t: [0.78, 0.7, 0.3], seg: 16 }); for (let k = 0; k < 5; k++) mound(n, Math.cos(k * 2.3) * 0.12, 0.69, 0.6 + Math.sin(k * 2.3) * 0.12, 0.035, 0.022, 0.03, M.crust, [0.95, 0.8, 0.4], 7, 3); { const p: V[] = []; for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; p.push([Math.cos(a) * 0.29, 0.75 + Math.sin(a) * 0.25, 0.6]); } n.tube(p, 0.009, M.iron, 1, 6); } n.tube([[0.12, 0.7, 0.68], [0.2, 0.86, 0.76], [0.25, 1.02, 0.82]], 0.008, M.wood, 1, 6);
    coals(n, 0, 0, 0.6, 0.56, 0.5, 0.09); for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; mound(n, Math.cos(a) * 0.37, 0, 0.6 + Math.sin(a) * 0.35, 0.09 + n.q() * 0.02, 0.09, 0.075, M.rock, 1.1, 8, 3, 0.14); } for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4; n.beam([Math.cos(a) * 0.3, 0.05, 0.6 + Math.sin(a) * 0.28], [-Math.cos(a) * 0.05, 0.13, 0.6 - Math.sin(a) * 0.05], 0.07, M.bark, 0.6); }
    n.solid(0, 0, 0.6, 0.9, 1, 0.9, 0, true); n.fire(0, 0.06, 0.6, 0.34); perch(n, P, 'work', 0, 0, 1.35, Math.PI, 'Stir'); thing(n, P, 'food', 0, 0.7, 0.7, 'Probar el guiso'); }],
  anvil: [1.3, 1.5, false, (n, P) => {
    n.beam([0, 0, 0.6], [0, 0.46, 0.6], 0.46, M.bark, 1); n.turned(0, 0.36, 0.6, [[0.236, 0], [0.243, 0.004], [0.243, 0.034], [0.236, 0.038]], M.iron, { seg: 18 }); n.box(0, 0.46, 0.6, 0.3, 0.07, 0.24, M.iron, { t: 1.1, bev: 0.02 }); n.box(0, 0.53, 0.6, 0.17, 0.13, 0.13, M.iron, { t: 1.1, bev: 0.025 }); n.box(-0.03, 0.66, 0.6, 0.42, 0.11, 0.145, M.iron, { t: 1.35, bev: 0.008 }); n.turned(0.18, 0.72, 0.6, [[0.05, 0], [0.047, 0.05], [0.036, 0.13], [0.018, 0.2], [0.004, 0.235]], M.iron, { dir: [1, 0.07, 0], t: 1.35, seg: 12 }); n.tube([[-0.16, 0.79, 0.62], [-0.02, 0.795, 0.6], [0.16, 0.79, 0.56]], 0.012, M.wood, 1, 7); n.box(-0.18, 0.77, 0.625, 0.055, 0.055, 0.12, M.iron, { t: 1.2, rot: 0.2 });
    tub(n, 0.44, 0, 0.94, 0.13, 0.16, 0.34, 0.85, { h: 0.8, layer: M.glaze, t: [0.3, 0.4, 0.44] }); n.solid(0, 0, 0.6, 0.5, 0.78, 0.46, 0, true); n.solid(0.44, 0, 0.94, 0.32, 0.36, 0.32, 0, true); perch(n, P, 'work', -0.05, 0, 1.2, Math.PI, 'Hammer'); }],
};
function board(n: Builder, P: Plan, l: number) {
  const t = GRAIN(n, 0.82, 0.25); planks(n, 0, 0.745, 0, l, 0.8, 0.052, 4, t); for (const s of [-1, 1]) { const x = s * (l / 2 - 0.27); n.box(x, 0.68, 0, 0.09, 0.07, 0.72, M.wood, { t: t * 0.85 }); for (const e of [-1, 1]) n.beam([x, 0, e * 0.33], [x, 0.7, e * 0.12], 0.075, M.wood, t * 0.85, 0.09); n.box(x, 0.24, 0, 0.055, 0.09, 0.44, M.wood, { t: t * 0.8 }); } n.beam([-l / 2 + 0.2, 0.285, 0], [l / 2 - 0.2, 0.285, 0], 0.045, M.wood, t * 0.8, 0.1);
  bench(n, P, 0, 0.64, l - 0.1, Math.PI, t * 0.95); bench(n, P, 0, -0.64, l - 0.1, 0, t * 0.95); n.solid(0, 0, 0, l, 0.8, 0.78); n.solid(0, 0, 0.64, l - 0.1, 0.45, 0.28); n.solid(0, 0, -0.64, l - 0.1, 0.45, 0.28);
  for (let x = -l / 2 + 0.4; x < l / 2 - 0.2; x += 0.72) for (const s of [-1, 1]) if (n.r() < 0.6) { dish(n, x, 0.797, s * 0.24, 0.115); if (n.r() < 0.6) cup(n, x + 0.17, 0.797, s * 0.2); if (n.q() < 0.5) n.tube([[x - 0.15, 0.802, s * 0.16], [x - 0.152, 0.803, s * 0.24], [x - 0.15, 0.806, s * 0.31]], (k) => 0.004 + 0.007 * Math.max(0, k - 0.7) * 3, M.wood, 1.1, 5); } loaf(n, -0.25, 0.797, 0.04, 0.12); pot(n, 0.32, 0.797, -0.03, 0.09, 0.23, undefined, 'jug'); candle(n, 0, 0.797, 0); if (l > 2) { cheese(n, 0.75, 0.797, 0.02, 0.1); pot(n, -0.9, 0.797, 0, 0.085, 0.22, undefined, 'jug'); candle(n, 1.12, 0.797, 0, false); } thing(n, P, 'food', -0.25, 0.8, 0.1, 'Comer algo');
}
function larder(n: Builder, P: Plan, k: 'jar' | 'bread' | 'herb' | 'book') {
  const t = GRAIN(n, 0.64, 0.25), W = 1.24; for (const s of [-1, 1]) n.box((s * W) / 2, 0, 0.18, 0.042, 1.92, 0.34, M.wood, { t }); for (const y of [0.1, 0.55, 1, 1.45, 1.88]) n.box(0, y, 0.18, W - 0.03, 0.035, 0.33, M.wood, { t: t * 1.15, along: true }); for (let i = 0; i < 5; i++) n.box(-0.496 + i * 0.248, 0.05, 0.02, 0.244, 1.86, 0.022, M.wood, { t: t * (0.72 + n.q() * 0.16) });
  for (const y of [0.135, 0.585, 1.035, 1.485]) {
    if (k === 'book' && y > 0.2) { books(n, 0, y, 0.18, W - 0.1); continue; }
    for (let x = -0.5; x < 0.55; x += 0.17 + n.r() * 0.1) { if (n.r() < 0.18) continue; if (k === 'bread' && y > 0.9) { if (n.q() < 0.75) loaf(n, x, y, 0.19, 0.085, 1.25, undefined, false); else cheese(n, x, y, 0.19, 0.075); } else if (k === 'herb' && y > 0.9) pot(n, x, y, 0.18, 0.036 + n.q() * 0.014, 0.13 + n.r() * 0.06, undefined, n.q() < 0.6 ? 'flask' : 'jar'); else if (n.q() < 0.18) { for (let q = 0; q < 4; q++) dish(n, x, y + q * 0.012, 0.18, 0.085, false); } else pot(n, x, y, 0.18, 0.06 + n.r() * 0.03, 0.17 + n.r() * 0.12); }
  }
  n.solid(0, 0, 0.18, 1.28, 1.95, 0.36); if (k === 'book') thing(n, P, 'read', 0, 1.2, 0.3, 'Hojear los libros'); else if (k === 'bread') thing(n, P, 'food', 0, 1.2, 0.3, 'Coger algo de comer'); else thing(n, P, 'search', 0, 1.1, 0.3, k === 'herb' ? 'Buscar entre los frascos' : 'Registrar los estantes', 1);
}
/** Stone breast with its fire, as wide as `w` and up to `h`. */
export function fireplace(n: Builder, P: Plan, h: number, w = 1.75, lit = true) {
  for (const s of [-1, 1]) { const x = s * (w / 2 - 0.17); courses(n, x - 0.17, x + 0.17, 0.05, 1.14, 0, 0.52, 1.08, 0.24); n.box(x, 1.05, 0.29, 0.4, 0.1, 0.6, M.stone, { t: 1.16 }); } n.box(0, 1.14, 0.28, w + 0.06, 0.27, 0.54, M.wood, { t: 0.62, along: true, bev: 0.022 }); courses(n, -w / 2, w / 2, 1.4, 1.5, 0, 0.5, 1.05, 0.12); n.box(0, 1.49, 0.3, w + 0.24, 0.065, 0.68, M.wood, { t: 0.95, along: true, bev: 0.014 });
  { const y0 = 1.555, H = h - y0, half = (w * 0.78) / 2; if (H > 0.1) courses(n, -half, half, y0, h, 0, 0.36, 1, 0.23); } n.box(0, 0, 0.07, w - 0.5, 1.15, 0.06, M.stone, { t: 0.24 }); for (const s of [-1, 1]) n.box(s * (w / 2 - 0.36), 0.05, 0.25, 0.04, 1.05, 0.42, M.stone, { t: 0.26, bev: 0 }); for (let k = 0; k < 5; k++) n.box(-w / 2 + ((k + 0.5) * w) / 5, 0, 0.56, w / 5 - 0.008, 0.05, 1.12, M.stone, { t: 0.86 + n.q() * 0.18 });
  coals(n, 0, 0.05, 0.3, 0.78, 0.36, 0.07); for (const s of [-1, 1]) { n.tube([[s * 0.26, 0.05, 0.56], [s * 0.26, 0.2, 0.55], [s * 0.26, 0.27, 0.55]], 0.012, M.iron, 1, 7); n.turned(s * 0.26, 0.27, 0.55, [[0.012, 0], [0.024, 0.016], [0.02, 0.036], [0, 0.044]], M.brass, { seg: 9 }); n.beam([s * 0.26, 0.12, 0.55], [s * 0.26, 0.12, 0.14], 0.018, M.iron); }
  for (let k = 0; k < 4; k++) n.beam([-0.36 + k * 0.05, 0.17 + (k % 2) * 0.09, 0.2 + k * 0.07], [0.34 - k * 0.06, 0.18 + (k % 2) * 0.1, 0.26 + k * 0.05], 0.1, M.bark, 0.5); for (let k = 0; k < 4; k++) n.beam([w / 2 + 0.02 - (k % 2) * 0.13, 0.11 + (k >> 1) * 0.115, 0.62], [w / 2 + 0.03 - (k % 2) * 0.13, 0.11 + (k >> 1) * 0.115, 1.02], 0.115, M.bark, 0.95); n.tube([[-w / 2 + 0.12, 0.05, 0.62], [-w / 2 + 0.08, 0.5, 0.585], [-w / 2 + 0.05, 0.98, 0.56]], 0.007, M.iron, 1.1, 6);
  pot(n, -w * 0.32, 1.555, 0.36, 0.07, 0.18, undefined, 'jug'); pot(n, -w * 0.2, 1.555, 0.32, 0.05, 0.12, undefined, 'jar'); candle(n, w * 0.32, 1.555, 0.38, false); dish(n, w * 0.12, 1.555, 0.36, 0.09, false); n.solid(0, 0, 0.27, w, h, 0.54);
  const f = n.fire(0, 0.12, 0.34, lit ? 0.72 : 0); P.hearth = f; thing(n, P, 'fire', 0, 0.5, 0.6, 'Avivar el fuego', 0, f); for (const s of [-1, 1]) perch(n, P, 'stand', s * 0.75, 0, 1.45, Math.PI - s * 0.35, 'Warm');
}

/** What each trade keeps downstairs and upstairs: `*` marks what stands in the middle of the room. */
const STOCK: Partial<Record<Trade, [string, string]>> = {
  home: ['*table dresser shelf barrels coffer loom sacks', 'bed bed wardrobe coffer desk'], tavern: ['counter casks *table *table *table shelf barrels', 'bed bed bed coffer wardrobe tub'], bakery: ['oven counter trough pantry sacks sacks', 'bed wardrobe *table coffer dresser'],
  store: ['counter shelf crates sacks barrels shelf crates', 'bed desk coffer crates wardrobe'], smith: ['tools *anvil rack *table armour barrels coffer', 'bed bed wardrobe coffer'], healer: ['cauldron herbs bed bed desk herbs coffer tub', 'bed bookcase desk'], farm: ['*table bed sacks pantry barrels hay coffer', 'bed bed coffer wardrobe'],
  barracks: ['*longtable rack armour rack barrels coffer armour crates', 'bunk bunk bunk bunk bunk bunk coffer armour'], chapel: ['altar *pew *pew *pew *pew bookcase', 'bed desk bookcase coffer'], study: ['desk bookcase bookcase *table bed coffer', 'bed bookcase desk coffer'],
  fisher: ['*table bed nets barrels crates coffer', 'bed bed coffer nets'], lodge: ['*table bed bed tools barrels shelf coffer', 'bed bed bed coffer'], kitchen: ['oven casks *longtable pantry sacks barrels shelf crates', 'bed bed coffer pantry'], armoury: ['rack rack tools armour armour *table crates coffer', 'bunk bunk rack coffer armour'],
};
/** Fills a room from a list until nothing else fits. */
export function* stock(S: Space, n: Builder, P: Plan, list: string): Generator<void> { for (const w of list.split(' ')) { const mid = w[0] === '*', g = GEAR[mid ? w.slice(1) : w], draw = () => g[3](n, P); if (mid) S.mid(g[0], g[1], draw); else S.put(g[0], g[1], g[2], draw); yield; } }

// ---- houses: the inside ----------------------------------------------------------------------------------
export interface HouseIn { w: number; d: number; floors: number; F: number; B: number; th: number; rise: number; jut: number; /** Which gable carries the chimney. */ end: 1 | -1; /** Openings by floor and side. */ holes: Hole[][][]; door: number; wall: TintIn; stone: boolean; kind: Trade }
const PLANK: TintIn = [0.95, 0.88, 0.8], shut = (d: number) => 0.55 + 0.45 * Math.min(1, Math.pow(Math.max(0, d) / 0.8, 0.7)); const COSY = new Set<Trade>(['home', 'tavern', 'study', 'healer', 'bakery', 'farm', 'store', 'fisher']), pickHerb = (n: Builder): V => ([[0.62, 0.86, 0.42], [0.8, 0.84, 0.5], [0.72, 0.55, 0.82], [1.1, 0.8, 0.5]] as V[])[Math.floor(n.q() * 4)];
/** How wide the stairs are, how far short of the first step the floor above stops, so that nobody has to duck, and what a wall's timbers stand out from it. */
const WIDE = 1.1, CLEAR = 0.25; export const PROUD = 0.065;
/** Way up along the back wall of a house, away from the chimney: first and last step. */
export const flight = (w: number, th: number, F: number, end: number) => { const n = Math.ceil(F / 0.19), run = n * 0.28, x1 = -end * (w / 2 - th - 0.92); return { n, run, x0: x1 + end * run, x1 }; };
export function* indoors(n: Builder, P: Plan, h: HouseIn): Generator<void> {
  const { w, d, F, B, th, end } = h, top = B + h.floors * F, wood = 0.66, dyed: V = n.q() < 0.2 ? [LINEN[0], LINEN[1] * 0.98, LINEN[2] * 0.94] : (WOOL[[0, 1, 2, 4][Math.floor(n.q() * 4)]] as V);
  for (let f = 0; f < h.floors; f++) {
    P.cuts.push(n.tris * 3); const y = B + f * F, j = f ? h.jut : 0, W = w + j * 2 - th * 2, D = d + j * 2 - th * 2, last = f === h.floors - 1, H = last ? F : F - 0.2, st = !last ? flight(w, th, F, end) : null, dn = f ? flight(w, th, F, end) : null, zb = -d / 2 + th, holes = h.holes[f], sw = WIDE, LOW = -CLEAR;
    // the floor, with the way down cut out of it
    const cut: Hole[] = dn ? [{ x: (dn.x0 - end * LOW + dn.x1) / 2, y: zb, w: Math.abs(dn.x0 - end * LOW - dn.x1), h: sw + 0.06 }] : [];
    if (h.stone && !f) flags(n, W, D, y + 0.015, 0.95, cut, 0.72); else n.open(() => n.skin((u, v) => [u, y + 0.015, v], () => [0, 1, 0], [-W / 2, W / 2], [-D / 2, D / 2], cut, M.wood, PLANK, { cell: 0.7, ao: (v, u) => shut(W / 2 - Math.abs(u)) * shut(D / 2 - Math.abs(v)), uv: (u, v) => [v, u] }), f > 0);
    if (dn) { const c = cut[0], x0 = c.x - c.w / 2, x1 = c.x + c.w / 2, z1 = c.y + c.h, solid = (a: number, b: number, e: number, g: number) => { if (b - a > 0.02 && g - e > 0.02) n.solid((a + b) / 2, y - 0.2, (e + g) / 2, b - a, 0.2, g - e); }; n.soft(false, () => { solid(-W / 2, W / 2, z1, D / 2); solid(-W / 2, x0, -D / 2, z1); solid(x1, W / 2, -D / 2, z1); solid(x0, x1, -D / 2, zb); });
      n.box((x0 + x1) / 2, y - 0.2, z1 - 0.02, x1 - x0, 0.212, 0.05, M.wood, { t: wood, along: true }); n.box((x0 + x1) / 2, y - 0.23, zb - 0.02, x1 - x0 + 0.1, 0.242, 0.06, M.wood, { t: wood * 0.92, along: true, solid: false }); for (const [e, q] of [[-1, x0], [1, x1]]) n.box(q + e * 0.025, y - 0.2, (zb + z1) / 2, 0.05, 0.212, z1 - zb, M.wood, { t: wood * 0.96, along: true, solid: false }); // the thickness of the floor all around the well
      const a = end > 0 ? x1 : x0; // rail around the well, open at the head of the stairs
      for (let k = 0; k <= 4; k++) n.box(x0 + ((x1 - x0) * k) / 4, y, z1 + 0.03, 0.06, 0.95, 0.06, M.wood, { t: wood }); n.box((x0 + x1) / 2, y + 0.9, z1 + 0.03, x1 - x0, 0.06, 0.09, M.wood, { t: 0.7, along: true }); n.box((x0 + x1) / 2, y + 0.45, z1 + 0.03, x1 - x0, 0.05, 0.05, M.wood, { t: 0.7, along: true }); n.box(a, y + 0.9, (zb + z1) / 2, 0.09, 0.06, z1 - zb, M.wood, { t: 0.7 }); n.solid((x0 + x1) / 2, y, z1 + 0.03, x1 - x0, 0.98, 0.08); n.solid(a, y, (zb + z1) / 2, 0.08, 0.98, z1 - zb); }
    // the walls, and the timbers that show through them
    for (let s = 0; s < 4; s++) { n.in(0, y, 0, (s * Math.PI) / 2, () => {
      const L = s % 2 ? D : W, z = (s % 2 ? W : D) / 2, k = Math.max(2, Math.round((L + th * 2) / 1.45)), g = (L + th * 2) / k; lining(n, P, L, last ? (s % 2 ? F : F + 0.16) : F - 0.02, z, holes[s], h.stone && !f ? M.stone : M.plaster, h.stone && !f ? 1.05 : h.wall, -0.1, last ? h.rise + F : H);
      if (!(h.stone && !f)) { for (let i = 1; i < k; i++) { const x = -L / 2 - th + i * g; n.box(x, 0, z - 0.03, 0.15, last ? F : H, 0.07, M.wood, { t: wood }); if (!last && !(s === 2 && st)) n.beam([x, H - 0.62, z - 0.05], [x, H - 0.12, z - 0.46], 0.075, M.wood, wood, 0.09); } n.box(0, 0, z - 0.03, L, 0.16, 0.08, M.wood, { t: wood, along: true }); }
      if (last && s % 2 === 0) n.box(0, F - 0.2, z - 0.06, L, 0.17, 0.13, M.wood, { t: wood, along: true }); // the plate that the rafters stand on
      for (const q of holes[s]) if (!q.door) { // frame, bars and, where someone cares for the place, curtains
        n.box(q.x, q.y - 0.05, z - 0.05, q.w + 0.24, 0.05, 0.22, M.wood, { t: 0.95, along: true, solid: true, thin: true }); for (const e of [-1, 1]) n.box(q.x + e * (q.w / 2 - 0.025), q.y, z + 0.07, 0.05, q.h, 0.07, M.wood, { t: 0.85, solid: false }); for (const v of [0, q.h - 0.05]) n.box(q.x, q.y + v, z + 0.07, q.w - 0.1, 0.05, 0.07, M.wood, { t: 0.85, along: true, solid: false }); n.box(q.x, q.y, z + 0.075, 0.04, q.h, 0.05, M.wood, { t: 0.85, solid: false }); n.box(q.x, q.y + q.h * 0.5, z + 0.075, q.w, 0.035, 0.05, M.wood, { t: 0.85, along: true, solid: false });
        if (COSY.has(h.kind) && !(h.stone && !f)) { const l = q.w / 2 + 0.2, y1 = q.y + q.h + 0.09; n.tube([[q.x - l - 0.06, y1, z - 0.075], [q.x, y1 - 0.004, z - 0.075], [q.x + l + 0.06, y1, z - 0.075]], 0.009, M.iron, 1, 6); for (const e of [-1, 1]) curtain(n, q.x + e * (l - 0.075), y1 - 0.008, z - 0.075, 0.21, q.h + 0.2, dyed); }
        if (n.q() < 0.35) pot(n, q.x + (n.q() - 0.5) * q.w * 0.6, q.y, z - 0.08, 0.05 + n.q() * 0.02, 0.12 + n.q() * 0.06); else if (n.q() < 0.2) candle(n, q.x + 0.15, q.y, z - 0.08, false);
      }
    }); yield; }
    if (!last) { // joists and boards of the floor above
      const up = flight(w, th, F, end), a0 = Math.min(up.x0 - end * LOW, up.x1), a1 = Math.max(up.x0 - end * LOW, up.x1), well: Hole[] = [{ x: (a0 + a1) / 2, y: zb, w: a1 - a0, h: sw + 0.06 }]; n.open(() => n.skin((u, v) => [u, y + F - 0.19, v], () => [0, -1, 0], [-W / 2, W / 2], [-D / 2, D / 2], well, M.wood, [0.82, 0.74, 0.66], { cell: 0.8, ao: (v, u) => shut(W / 2 - Math.abs(u)) * shut(D / 2 - Math.abs(v)), uv: (u, v) => [v, u] }));
      const c = Math.round(W / 0.95); for (let i = 1; i < c; i++) { const x = -W / 2 + (i * W) / c, z0 = x > a0 - 0.1 && x < a1 + 0.1 ? zb + sw + 0.08 : -D / 2; n.box(x, y + F - 0.4, (z0 + D / 2) / 2, 0.15, 0.2, D / 2 - z0, M.wood, { t: wood }); n.over(x, y + F - 0.4, (z0 + D / 2) / 2, 0.15, 0.2, D / 2 - z0); }
    } else { // open to the roof: rafters, ties and the boards that carry the covering
      const R = h.rise, Wo = W, half = d / 2 + j; for (const s of [1, -1]) { n.skin((u, v) => { const q = v / half; return [u, top - 0.1 + R * (1 - q), v * s]; }, () => { const l = Math.hypot(half, R); return [0, -half / l, (-R / l) * s]; }, [-Wo / 2, Wo / 2], [0.02, half - th + 0.05], [], M.wood, [0.76, 0.68, 0.6], { cell: 0.95, ao: (v) => 0.6 + 0.4 * Math.min(1, v / 1.2), uv: (u, v) => [v * 1.2, u] }); }
      const c = Math.max(3, Math.round(Wo / 1.25)); for (let i = 0; i <= c; i++) { const x = -Wo / 2 + 0.08 + ((Wo - 0.16) * i) / c; for (const s of [1, -1]) n.beam([x, top - 0.16, (half - th) * s], [x, top + R - 0.2, 0], 0.12, M.wood, wood, 0.16); if (i % 2 === 0) { n.beam([x, top + 0.02, -half + th], [x, top + 0.02, half - th], 0.18, M.wood, wood, 0.2); n.beam([x, top + R * 0.55, -half * 0.42], [x, top + R * 0.55, half * 0.42], 0.12, M.wood, wood); n.box(x, top + 0.1, 0, 0.13, R - 0.3, 0.13, M.wood, { t: wood }); n.over(x, top + 0.1, 0, 0.13, R - 0.3, 0.13); n.over(x, top - 0.08, 0, 0.18, 0.2, half * 2 - th * 2); n.over(x, top + R * 0.55 - 0.06, 0, 0.12, 0.12, half * 0.84); } }
      for (const s of [1, -1]) n.slope(0, top - 0.1, (half / 2) * s, Wo, half, R, s > 0 ? Math.PI : 0, 0.2, 0, { thin: true });
      n.beam([-Wo / 2, top + R - 0.2, 0], [Wo / 2, top + R - 0.2, 0], 0.18, M.wood, wood);
      for (const s of [1, -1]) n.skin((u, v) => [(s * W) / 2, top + v, u * (half - th) * (1 - v / R)], () => [-s, 0, 0], [-1, 1], [0, R - 0.12], [], M.plaster, h.wall, { cell: 0.5, uv: (u, v) => [u * half * (1 - v / R), -v] });
    }
    yield; const S = new Fit(n, P, y + 0.015, W, D, holes);
    if (!f) { S.taken.push([h.door - 0.85, D / 2 - 1.5, h.door + 0.85, D / 2]); const e = end * (W / 2); S.taken.push([Math.min(e, e - end * 1.55), -1.25, Math.max(e, e - end * 1.55), 1.25]); S.bar([Math.min(e, e - end * 0.54), -0.88, Math.max(e, e - end * 0.54), 0.88]); n.in(e, y + 0.015, 0, (end * -Math.PI) / 2, () => fireplace(n, P, last ? F + h.rise - 0.35 : H)); }
    else { const e = end * (W / 2); S.taken.push([Math.min(e, e - end * 0.7), -0.7, Math.max(e, e - end * 0.7), 0.7]); S.bar([Math.min(e, e - end * 0.36), -0.55, Math.max(e, e - end * 0.36), 0.55]); n.box(e - end * 0.18, y, 0, 0.36, last ? F + h.rise - 0.35 : H, 1.1, M.stone, { t: 1, solid: true }); }
    if (st) { // the stairs up
      const run = st.run / st.n, up = F / st.n, z = zb + sw / 2, r = zb + sw + 0.03; for (let k = 0; k < st.n; k++) { const x = st.x0 - end * (k + 0.5) * run, hgt = (k + 1) * up; n.box(x + end * 0.015, y + hgt - 0.05, z, run + 0.03, 0.05, sw, M.wood, { t: 1.02 * (0.9 + n.q() * 0.2), bev: 0.012 }); n.box(x, y, z, run - 0.004, hgt - 0.05, sw - 0.04, M.wood, { t: 0.72 * (0.9 + n.q() * 0.2) }); }
      // a rail on the open side, and what stops a body there
      n.beam([st.x0, y + 0.95 + up / 2, r], [st.x1, y + F + 0.95 + up / 2, r], 0.06, M.wood, 0.8); for (let k = 0; k <= 6; k++) { const i = Math.min(st.n - 1, Math.round((k / 6) * (st.n - 1))), x = st.x0 - end * (i + 0.5) * run; n.turned(x, y + (i + 1) * up, r, [[0.026, 0], [0.026, 0.1], [0.026, 0.1], [0.015, 0.13], [0.024, 0.2], [0.027, 0.32], [0.017, 0.5], [0.014, 0.66], [0.024, 0.74], [0.024, 0.74], [0.024, 0.92]], M.wood, { t: 0.85, seg: 9 }); }
      n.in(st.x0, y, z, (-end * Math.PI) / 2, () => { n.flight(st.n, run, up, sw); n.slope(end * (sw / 2 + 0.03), up / 2 + 0.95, st.run / 2, 0.06, st.run, F, 0, 0.95 + up, 0, { use: BODIES, thin: true }); });
      S.taken.push([Math.min(st.x0 + end * 0.75, st.x1), -D / 2, Math.max(st.x0 + end * 0.75, st.x1), zb + sw + 0.1]); S.bar([Math.min(st.x0 - end * 0.5, st.x1), -D / 2, Math.max(st.x0 - end * 0.5, st.x1), zb + sw]);
      const g = (x: number, q: number) => n.w([x, q, z]); P.storeys[f].up = [g(st.x0 + end * 0.6, y), g(st.x0, y), g(st.x1, y + F), g(st.x1 - end * 0.46, y + F)];
    }
    if (dn) { const c = cut[0]; S.bar([c.x - c.w / 2, -D / 2, c.x + c.w / 2, c.y + c.h + 0.1]); S.taken.push([Math.min(dn.x1, dn.x1 - end * 0.95), -D / 2, Math.max(dn.x1, dn.x1 - end * 0.95), zb + sw + 0.5]); }
    const list = STOCK[h.kind] ?? STOCK.home!; yield; yield* stock(S, n, P, h.floors === 1 && h.kind === 'home' ? '*table bed bed dresser shelf coffer barrels' : list[f ? 1 : 0]);
    if (h.kind !== 'chapel' && !(h.stone && !f) || f) n.in(end * W * 0.12, y + 0.016, f ? 0.3 : 0.2, 0, () => rug(n, Math.min(2.6, W * 0.3), 1.7)); if (!last) lantern(n, end * -W * 0.12, y + F - 0.4, 0.5, 0.02); else lantern(n, end * -W * 0.15, top + 0.02, 0.2, 0.35);
    for (let k = 0; k < 3; k++) { const x = end * (W / 2 - 1.3 - k * 0.3), yb = last ? top - 0.08 : y + F - 0.4; if (n.r() < 0.8) { const u = n.q(); if (u < 0.6) bunch(n, x, yb, D * 0.18, 0.34, pickHerb(n)); else if (u < 0.8) plait(n, x, yb, D * 0.18); else ham(n, x, yb, D * 0.18); } }
  }
}
