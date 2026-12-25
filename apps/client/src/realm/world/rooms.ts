import type * as T from 'three';
import { Builder, M, type Fire, type Hole, type Pane, type TintIn } from '../gfx/build.js';
import { sack as bag } from './props.js';
import type { Solid } from './solids.js';

type V = [number, number, number];
export type Trade = 'home' | 'tavern' | 'bakery' | 'store' | 'smith' | 'healer' | 'farm' | 'barracks' | 'chapel' | 'study' | 'fisher' | 'lodge' | 'kitchen' | 'armoury' | 'hall' | 'tower' | 'gate' | 'tent' | 'pavilion' | 'mine' | 'ship';
/** Somewhere to lie, sit, work or stand: the feet, and the way whoever uses it looks. */
export interface Perch { k: 'bed' | 'seat' | 'work' | 'stand' | 'pray'; x: number; y: number; z: number; yaw: number; who: object | null; /** What is done there, by the name of the movement. */ how?: string }
/** Something to be used by hand. */
export interface Thing { k: 'search' | 'read' | 'sleep' | 'fire' | 'food' | 'drink' | 'pray' | 'throne' | 'hone'; x: number; y: number; z: number; label: string; n: number; used: boolean; fire?: Fire }
/** A leaf turns about its hinge; `dir` says which side the hinge is on. */
export interface Leaf { x: number; y: number; z: number; yaw: number; w: number; h: number; dir: 1 | -1; draw: (n: Builder) => void; solid: Solid | null; /** Hinge and how far round it is, for the shader. */ turn: T.Vector4 | null }
/** A doorway: its middle, the way out, and how far open it stands. */
export interface Way { x: number; y: number; z: number; nx: number; nz: number; w: number; /** Steps from the sill to clear floor, inwards and outwards. */ deep: number; far: number; leaves: Leaf[]; open: number; want: number; hold: number }
export interface Storey { y: number; /** Way up to the next one, from in front of the first step to beyond the last. */ up?: V[] }
export const TAU = Math.PI * 2;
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
  const at = b.w([x, y, z]), out = b.w([x, y, z + 1]), yaw = b.here().yaw, way: Way = { x: at[0], y: at[1], z: at[2], nx: out[0] - at[0], nz: out[2] - at[2], w, deep: o.deep ?? 1.05, far: o.far ?? 1.15, leaves: [], open: 0, want: 0, hold: 0 }, t = o.t ?? 0.62 + b.r() * 0.2;
  for (const s of o.two ? ([1, -1] as const) : ([1] as const)) {
    const L = o.two ? w / 2 : w, p = b.w([x - (s * w) / 2, y, z]);
    const draw = (n: Builder) => {
      const N = Math.max(3, Math.round(L / 0.24)); for (let k = 0; k < N; k++) n.box(s * ((k + 0.5) * L) / N, 0.03, 0, L / N - 0.012, h - 0.05, 0.07, M.wood, { t: t * (0.9 + n.r() * 0.2) });
      for (const k of h > 3 ? [0.12, 0.5, 0.86] : [0.17, 0.8]) for (const q of [-1, 1]) { n.box((s * L) / 2, h * k, q * 0.05, L * 0.9, h > 3 ? 0.14 : 0.08, 0.03, M.iron); }
      for (const q of [-1, 1]) { n.box(s * L * 0.88, h > 3 ? 1.15 : 1, q * 0.07, 0.05, 0.2, 0.06, M.iron); if (!o.iron) n.box((s * L) / 2, h * 0.49, q * 0.045, L * 0.96, 0.12, 0.03, M.wood, { t: t * 0.85, along: true }); } if (o.iron) for (let k = 0; k < 4; k++) n.box(s * L * (0.2 + k * 0.2), 0.1, 0.05, 0.04, h - 0.2, 0.03, M.iron);
    };
    way.leaves.push({ x: p[0], y: p[1], z: p[2], yaw, w: L, h, dir: s, draw, solid: null, turn: null });
  }
  P.ways.push(way); return way;
}
/** A doorway with nothing hung in it. */
export function gap(b: Builder, P: Plan, x: number, y: number, z: number, w: number, deep = 1.05, far = 1.15) { const at = b.w([x, y, z]), out = b.w([x, y, z + 1]); P.ways.push({ x: at[0], y: at[1], z: at[2], nx: out[0] - at[0], nz: out[2] - at[2], w, deep, far, leaves: [], open: 1, want: 1, hold: 0 }); }

// ---- walls -----------------------------------------------------------------------------------------------
/** A wall with real openings, seen from outside: its face, its thickness and what stops a body. It looks towards +z, from the floor up. */
export function wall(b: Builder, L: number, H: number, z: number, th: number, holes: Hole[], layer: number, t: TintIn, foot = 0) {
  b.skin((u, v) => [u, v, z], () => [0, 0, 1], [-L / 2, L / 2], [foot, H], holes, layer, t); reveal(b, z, th, holes, layer, t);
  let a = -L / 2; for (const h of [...holes].filter((q) => q.door).sort((p, q) => p.x - q.x)) { const x0 = h.x - h.w / 2; if (x0 - a > 0.02) b.solid((a + x0) / 2, foot, z - th / 2, x0 - a, H - foot, th); if (H - h.y - h.h > 0.05) b.solid(h.x, h.y + h.h, z - th / 2, h.w, H - h.y - h.h, th); if (h.y - foot > 0.6) b.solid(h.x, foot, z - th / 2, h.w, h.y - foot, th); a = h.x + h.w / 2; }
  if (L / 2 - a > 0.02) b.solid((a + L / 2) / 2, foot, z - th / 2, L / 2 - a, H - foot, th);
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
  n.skin((u, v) => [u, v, z], () => [0, 0, -1], [-L / 2, L / 2], [0, H], holes, layer, t, { cell: 0.75 });
  for (const h of holes) {
    const c = n.w([h.x, h.y + h.h / 2, z]), o = n.w([h.x, 0, z - 1]), f = n.here(); P.panes.push({ x: c[0], y: c[1], z: c[2], nx: o[0] - c[0], nz: o[2] - c[2], a: h.w * h.h, k: (h.door ? 0.45 : 1.5) * bright, y0: f.y + y0, y1: f.y + y1 });
    if (!h.door) n.quad([h.x - h.w / 2, h.y, z + 0.1], [h.x + h.w / 2, h.y, z + 0.1], [h.x + h.w / 2, h.y + h.h, z + 0.1], [h.x - h.w / 2, h.y + h.h, z + 0.1], [0, 0, -1], M.pane, 1, [0, 0, h.w, 0, h.w, h.h, 0, h.h], undefined, 'none');
  }
}

// ---- finding room for things -------------------------------------------------------------------------------
type Rect = [number, number, number, number];
/** Something a body cannot walk through: middle, half sides, and the cosine and sine of its turn. */
type Slab = [number, number, number, number, number, number];
const BODY = 0.3, near = (b: Slab, x: number, z: number, m: number) => { const dx = x - b[0], dz = z - b[1]; return Math.abs(dx * b[4] - dz * b[5]) < b[2] + m && Math.abs(dx * b[5] + dz * b[4]) < b[3] + m; };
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
  mid(w: number, d: number, draw: () => void, pass = 0.62): boolean {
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
const DYE: TintIn[] = [[0.98, 0.42, 0.34], [0.46, 0.58, 0.82], [0.6, 0.74, 0.48], [1.12, 0.88, 0.5], [0.74, 0.54, 0.66], [1.05, 1, 0.92]], CLAY: TintIn = [1.14, 0.76, 0.6], LINEN: TintIn = [1.5, 1.42, 1.26], CRUST: TintIn = [1.24, 0.88, 0.54], FLAME: TintIn = [1.9, 1.05, 0.34];
const some = <A>(n: Builder, a: A[]) => a[Math.floor(n.r() * a.length)];
const perch = (n: Builder, P: Plan, k: Perch['k'], x: number, y: number, z: number, yaw = 0, how?: string) => { const w = n.w([x, y, z]); P.perches.push({ k, x: w[0], y: w[1], z: w[2], yaw: n.here().yaw + yaw, who: null, how }); };
export const thing = (n: Builder, P: Plan, k: Thing['k'], x: number, y: number, z: number, label: string, v = 0, fire?: Fire) => { const w = n.w([x, y, z]), t: Thing = { k, x: w[0], y: w[1], z: w[2], label, n: v, used: false, fire }; P.things.push(t); return t; };
const legs = (n: Builder, w: number, d: number, h: number, th: number, t: TintIn, z = 0) => { for (const i of [-1, 1]) for (const j of [-1, 1]) n.box(i * (w / 2 - th), 0, z + j * (d / 2 - th), th, h, th, M.wood, { t }); };
const pot = (n: Builder, x: number, y: number, z: number, r = 0.09, h = 0.2, t: TintIn = CLAY) => { n.drum(x, y, z, r * 0.7, r, h * 0.55, 7, M.plaster, { t, cap: false }); n.drum(x, y + h * 0.55, z, r, r * 0.62, h * 0.45, 7, M.plaster, { t }); };
const cup = (n: Builder, x: number, y: number, z: number) => n.drum(x, y, z, 0.035, 0.045, 0.1, 6, M.wood, { t: 0.9 });
const loaf = (n: Builder, x: number, y: number, z: number) => { n.drum(x, y, z, 0.13, 0.11, 0.06, 8, M.plaster, { t: CRUST, cap: false }); n.drum(x, y + 0.06, z, 0.11, 0.04, 0.045, 8, M.plaster, { t: [1.32, 0.98, 0.64] }); };
export function candle(n: Builder, x: number, y: number, z: number, light = true) { n.drum(x, y, z, 0.05, 0.05, 0.02, 7, M.iron); n.drum(x, y + 0.02, z, 0.022, 0.02, 0.13, 6, M.plaster, { t: LINEN }); n.box(x, y + 0.15, z, 0.018, 0.045, 0.018, M.ember, { t: FLAME, rot: 0.7 }); if (light) n.fire(x, y + 0.22, z, 0.16, { low: true }); }
export function lantern(n: Builder, x: number, y: number, z: number, drop = 0.4) { n.box(x, y - drop, z, 0.015, drop, 0.015, M.iron); n.box(x, y - drop - 0.28, z, 0.17, 0.03, 0.17, M.iron); n.box(x, y - drop - 0.03, z, 0.19, 0.05, 0.19, M.iron); n.box(x, y - drop - 0.25, z, 0.09, 0.2, 0.09, M.ember, { t: FLAME }); for (const i of [-1, 1]) for (const j of [-1, 1]) n.box(x + i * 0.075, y - drop - 0.26, z + j * 0.075, 0.015, 0.24, 0.015, M.iron); n.fire(x, y - drop - 0.3, z, 0.34, { low: true }); }
const cask = (n: Builder, x: number, z: number, y = 0, s = 1) => { const t = 0.75 + n.r() * 0.4; n.drum(x, y, z, 0.24 * s, 0.31 * s, 0.4 * s, 10, M.wood, { t, cap: false }); n.drum(x, y + 0.4 * s, z, 0.31 * s, 0.24 * s, 0.4 * s, 10, M.wood, { t }); for (const h of [0.1, 0.62]) n.drum(x, y + h * s, z, 0.295 * s, 0.295 * s, 0.05, 10, M.iron, { cap: false }); };
/** A barrel lying on its side. */
const butt = (n: Builder, x: number, y: number, z: number, l = 0.8, r = 0.3) => { const t = 0.8 + n.r() * 0.3; for (const k of [0, 0.7854]) { const c = Math.cos(k) * r * 0.42, s = Math.sin(k) * r * 0.42; n.beam([x + s, y + r + c, z], [x + s, y + r + c, z + l], r * 1.1, M.wood, t); n.beam([x - s, y + r - c, z], [x - s, y + r - c, z + l], r * 1.1, M.wood, t); } n.beam([x, y + r, z + 0.12], [x, y + r, z + 0.17], r * 1.98, M.iron); n.beam([x, y + r, z + l - 0.17], [x, y + r, z + l - 0.12], r * 1.98, M.iron); };
const sack = (n: Builder, x: number, z: number, y = 0, s = 1) => bag(n, x, y, z, s);
const books = (n: Builder, x: number, y: number, z: number, w: number) => { for (let q = x - w / 2; q < x + w / 2 - 0.05;) { const t = 0.03 + n.r() * 0.04, h = 0.18 + n.r() * 0.08; if (n.r() > 0.12) n.box(q + t / 2, y, z, t - 0.004, h, 0.17, M.cloth, { t: some(n, DYE) }); q += t; } };
const bench = (n: Builder, P: Plan, x: number, z: number, l: number, yaw: number, t: TintIn) => { n.box(x, 0.4, z, l, 0.05, 0.28, M.wood, { t, along: true }); for (const s of [-1, 1]) n.box(x + s * (l / 2 - 0.15), 0, z, 0.06, 0.4, 0.24, M.wood, { t }); for (let k = 0; k < Math.floor(l / 0.72); k++) perch(n, P, 'seat', x - l / 2 + 0.36 + k * 0.72, 0.44, z, yaw); };
export const stool = (n: Builder, P: Plan, x: number, z: number, yaw: number) => { n.drum(x, 0.4, z, 0.17, 0.17, 0.05, 9, M.wood, { t: 0.85 }); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + yaw; n.beam([x + Math.sin(a) * 0.15, 0, z + Math.cos(a) * 0.15], [x + Math.sin(a) * 0.09, 0.41, z + Math.cos(a) * 0.09], 0.035, M.wood, 0.7); } n.solid(x, 0, z, 0.3, 0.45, 0.3, 0, true); perch(n, P, 'seat', x, 0.44, z, yaw); };
export const rug = (n: Builder, w: number, d: number, t: TintIn = some(n, DYE)) => { n.box(0, 0.005, 0, w, 0.016, d, M.cloth, { t }); n.box(0, 0.012, 0, w * 0.82, 0.014, d * 0.8, M.cloth, { t: some(n, DYE) }); };

type Draw = (n: Builder, P: Plan) => void;
/** Width, depth, whether it covers a window, and how it is made. */
export const GEAR: Record<string, [number, number, boolean, Draw]> = {
  bed: [1.08, 2.08, false, (n, P) => {
    const t = 0.55 + n.r() * 0.3; legs(n, 1.02, 2, 0.34, 0.08, t, 1.02); n.box(0, 0.2, 1.02, 1, 0.14, 2, M.wood, { t, along: false }); n.box(0, 0, 0.05, 1.04, 0.92, 0.07, M.wood, { t, along: true }); n.box(0, 0, 2.02, 1.04, 0.5, 0.06, M.wood, { t, along: true });
    n.box(0, 0.33, 1.02, 0.92, 0.15, 1.88, M.cloth, { t: LINEN }); n.box(0, 0.46, 0.34, 0.6, 0.11, 0.34, M.cloth, { t: [1.7, 1.65, 1.5] }); const d = some(n, DYE); n.box(0, 0.45, 1.32, 0.99, 0.07, 1.3, M.cloth, { t: d }); for (const s of [-1, 1]) n.box(s * 0.49, 0.26, 1.32, 0.03, 0.24, 1.28, M.cloth, { t: d }); n.box(0, 0.5, 0.74, 0.99, 0.045, 0.2, M.cloth, { t: LINEN });
    n.solid(0, 0, 1.02, 1.04, 0.52, 2.05); perch(n, P, 'bed', 0, 0.5, 1.02, 0); thing(n, P, 'sleep', 0, 0.5, 1.2, 'Dormir'); }],
  cot: [0.84, 1.98, false, (n, P) => { for (const s of [-1, 1]) { n.beam([s * 0.36, 0.3, 0.04], [s * 0.36, 0.3, 1.94], 0.06, M.wood, 0.7); for (const z of [0.2, 1.75]) n.beam([s * 0.34, 0, z - 0.12], [s * 0.34, 0.32, z + 0.12], 0.05, M.wood, 0.6); } n.box(0, 0.3, 0.98, 0.7, 0.05, 1.86, M.cloth, { t: 1.1 }); n.box(0, 0.35, 1.25, 0.72, 0.07, 1.2, M.cloth, { t: some(n, [[0.75, 0.55, 0.42], [0.5, 0.58, 0.5], [0.85, 0.75, 0.55]] as TintIn[]) }); n.drum(0, 0.36, 0.22, 0.11, 0.11, 0.09, 7, M.cloth, { t: 1.4 }); n.solid(0, 0, 0.98, 0.8, 0.42, 1.9); perch(n, P, 'bed', 0, 0.42, 1, 0); thing(n, P, 'sleep', 0, 0.45, 1.2, 'Dormir'); }],
  bunk: [1, 2.02, true, (n, P) => { for (const i of [-1, 1]) for (const z of [0.06, 1.96]) n.box(i * 0.46, 0, z, 0.08, 1.75, 0.08, M.wood, { t: 0.6 }); for (const y of [0.32, 1.22]) { n.box(0, y, 1, 0.92, 0.08, 1.94, M.wood, { t: 0.7 }); n.box(0, y + 0.08, 1, 0.84, 0.1, 1.86, M.cloth, { t: LINEN }); n.box(0, y + 0.17, 1.3, 0.88, 0.05, 1.2, M.cloth, { t: [0.62, 0.5, 0.42] }); n.box(0, y + 0.18, 0.3, 0.5, 0.09, 0.3, M.cloth, { t: 1.4 }); } n.solid(0, 0, 1, 1, 1.5, 2); perch(n, P, 'bed', 0, 0.48, 1, 0); }],
  shelf: [1.3, 0.38, true, (n, P) => larder(n, P, 'jar')], pantry: [1.3, 0.38, true, (n, P) => larder(n, P, 'bread')], herbs: [1.3, 0.38, true, (n, P) => larder(n, P, 'herb')], bookcase: [1.4, 0.36, true, (n, P) => larder(n, P, 'book')],
  wardrobe: [1.15, 0.58, true, (n, P) => { const t = 0.5 + n.r() * 0.25; n.box(0, 0.08, 0.28, 1.1, 1.85, 0.52, M.wood, { t }); n.box(0, 1.93, 0.29, 1.22, 0.08, 0.6, M.wood, { t: t * 1.15, along: true }); n.box(0, 0, 0.29, 1.16, 0.1, 0.56, M.wood, { t: t * 0.8, along: true }); for (const s of [-1, 1]) { n.box(s * 0.27, 0.2, 0.55, 0.48, 1.6, 0.035, M.wood, { t: t * 1.2 }); n.box(s * 0.27, 0.32, 0.57, 0.3, 1.36, 0.02, M.wood, { t: t * 0.9 }); n.box(s * 0.07, 0.98, 0.585, 0.03, 0.12, 0.03, M.iron); } n.solid(0, 0, 0.29, 1.15, 2, 0.58); thing(n, P, 'search', 0, 1, 0.5, 'Registrar el armario', 1); }],
  dresser: [1.25, 0.5, false, (n, P) => { const t = 0.6 + n.r() * 0.25; n.box(0, 0.06, 0.24, 1.2, 0.8, 0.44, M.wood, { t }); n.box(0, 0.86, 0.25, 1.28, 0.05, 0.5, M.wood, { t: t * 1.2, along: true }); for (const s of [-1, 0, 1]) { n.box(s * 0.39, 0.14, 0.47, 0.34, 0.42, 0.025, M.wood, { t: t * 1.15 }); n.box(s * 0.39, 0.62, 0.47, 0.34, 0.18, 0.025, M.wood, { t: t * 1.15 }); n.box(s * 0.39, 0.7, 0.49, 0.06, 0.03, 0.03, M.iron); } pot(n, -0.42, 0.91, 0.22, 0.1, 0.24); pot(n, 0.1, 0.91, 0.16, 0.07, 0.3, [0.8, 0.9, 0.75]); cup(n, 0.3, 0.91, 0.26); cup(n, 0.42, 0.91, 0.2); n.solid(0, 0, 0.25, 1.25, 0.9, 0.5); thing(n, P, 'search', 0, 0.8, 0.45, 'Registrar los cajones', 1); }],
  coffer: [0.95, 0.5, false, (n, P) => { const t = 0.6 + n.r() * 0.3; n.box(0, 0, 0.26, 0.88, 0.36, 0.46, M.wood, { t, along: true }); n.box(0, 0.36, 0.26, 0.92, 0.1, 0.5, M.wood, { t: t * 1.1, along: true }); n.box(0, 0.46, 0.26, 0.86, 0.05, 0.36, M.wood, { t: t * 1.1, along: true }); for (const s of [-0.3, 0.3]) n.box(s, 0, 0.26, 0.05, 0.5, 0.51, M.iron); n.box(0, 0.28, 0.5, 0.12, 0.14, 0.03, M.iron); n.solid(0, 0, 0.26, 0.92, 0.5, 0.5); thing(n, P, 'search', 0, 0.45, 0.4, 'Abrir el arca', 2); }],
  barrels: [1.25, 0.68, false, (n) => { cask(n, -0.3, 0.33); cask(n, 0.33, 0.32); if (n.r() < 0.6) { n.box(0.33, 0.8, 0.32, 0.3, 0.03, 0.3, M.wood); pot(n, 0.33, 0.83, 0.32, 0.08, 0.2); } n.solid(-0.3, 0, 0.33, 0.6, 0.8, 0.6, 0, true); n.solid(0.33, 0, 0.32, 0.6, 0.8, 0.6, 0, true); }],
  sacks: [1.2, 0.7, false, (n) => { sack(n, -0.32, 0.3); sack(n, 0.26, 0.28); sack(n, -0.02, 0.56, 0, 0.9); sack(n, 0, 0.28, 0.42, 0.85); n.solid(0, 0, 0.33, 1, 0.55, 0.6); }],
  crates: [1.25, 0.72, false, (n, P) => { for (const [x, z, s, y] of [[-0.3, 0.34, 0.58, 0], [0.32, 0.33, 0.52, 0], [-0.22, 0.32, 0.44, 0.58]]) { const r = (n.r() - 0.5) * 0.25; n.box(x, y, z, s, s, s, M.wood, { rot: r, t: 0.85 }); n.in(x, y, z, r, () => { for (const i of [-1, 1]) for (const j of [-1, 1]) n.box((i * s) / 2, 0, (j * s) / 2, 0.06, s + 0.01, 0.06, M.wood, { t: 0.6 }); }); } n.solid(0, 0, 0.35, 1.2, 0.58, 0.64); thing(n, P, 'search', 0, 0.5, 0.5, 'Mirar entre las cajas', 1); }],
  casks: [2.1, 0.95, true, (n, P) => { for (const x of [-0.68, 0, 0.68]) { butt(n, x, 0.22, 0.08); n.box(x, 0.42, 0.9, 0.04, 0.05, 0.1, M.iron); } for (const x of [-0.34, 0.34]) butt(n, x, 0.78, 0.1, 0.76, 0.28); for (const z of [0.2, 0.74]) n.box(0, 0, z, 2, 0.22, 0.12, M.wood, { t: 0.6, along: true }); n.solid(0, 0, 0.48, 2.05, 1.3, 0.9); thing(n, P, 'drink', 0, 0.8, 0.8, 'Servirte una jarra'); }],
  // drawn to one side of its place: whoever serves has to get in and out behind it
  counter: [3.14, 1.65, false, (n, P) => { n.in(-0.32, 0, 0, 0, () => { n.in(0, 0, 0, 0, () => { for (let k = 0; k < 2; k++) n.box(0, 1.25 + k * 0.42, 0.14, 2.3, 0.04, 0.26, M.wood, { t: 0.7, along: true }); for (let k = 0; k < 9; k++) (k % 3 ? cup : pot)(n, -1 + k * 0.25, 1.29 + (k % 2) * 0.42, 0.14); }); n.box(0, 0, 1.38, 2.4, 0.98, 0.44, M.wood, { t: 0.62 }); n.box(0, 0.98, 1.38, 2.56, 0.07, 0.56, M.wood, { t: 0.95, along: true }); for (let k = 0; k < 5; k++) n.box(-1 + k * 0.5, 0.1, 1.61, 0.4, 0.78, 0.03, M.wood, { t: 0.8 }); cup(n, -0.8, 1.05, 1.36); cup(n, -0.55, 1.05, 1.42); pot(n, 0.2, 1.05, 1.32, 0.1, 0.26); candle(n, 0.85, 1.05, 1.34); n.solid(0, 0, 1.38, 2.5, 1.05, 0.5); perch(n, P, 'work', 0, 0, 0.75, 0, 'Tinker'); perch(n, P, 'stand', -0.7, 0, 2.05, Math.PI); perch(n, P, 'stand', 0.75, 0, 2.05, Math.PI); thing(n, P, 'drink', -0.7, 1, 1.4, 'Pedir una cerveza'); }); }],
  table: [1.95, 1.5, false, (n, P) => board(n, P, 1.8)], longtable: [3.3, 1.5, false, (n, P) => board(n, P, 3.1)],
  desk: [1.35, 1.1, false, (n, P) => { n.box(0, 0.74, 0.32, 1.3, 0.05, 0.62, M.wood, { t: 0.8, along: true }); legs(n, 1.26, 0.6, 0.74, 0.07, 0.6, 0.32); n.box(0.4, 0.5, 0.32, 0.4, 0.24, 0.5, M.wood, { t: 0.7 }); books(n, -0.42, 0.79, 0.16, 0.36); n.box(0.06, 0.79, 0.34, 0.34, 0.012, 0.26, M.plaster, { t: [1.6, 1.5, 1.2], rot: 0.12 }); n.box(0.3, 0.79, 0.4, 0.05, 0.07, 0.05, M.iron); candle(n, 0.5, 0.79, 0.2); n.solid(0, 0, 0.32, 1.3, 0.8, 0.62); stool(n, P, 0, 0.88, Math.PI); thing(n, P, 'read', 0.05, 0.85, 0.4, 'Leer los papeles'); }],
  oven: [1.9, 1.5, true, (n, P) => { n.box(0, 0, 0.7, 1.85, 0.85, 1.4, M.stone, { t: 0.9 }); n.drum(0, 0.85, 0.62, 0.9, 0.78, 0.5, 14, M.plaster, { t: [1.1, 0.9, 0.72], cap: false }); n.drum(0, 1.35, 0.62, 0.78, 0.3, 0.42, 14, M.plaster, { t: [1.05, 0.88, 0.7] }); n.box(0, 1.5, 0.3, 0.5, 1.6, 0.5, M.stone, { t: 0.85 }); n.box(0, 0.88, 1.42, 0.72, 0.5, 0.1, M.stone, { t: 0.12 }); n.box(0, 0.9, 1.46, 0.56, 0.14, 0.04, M.ember, { t: [1.6, 0.5, 0.12] }); n.box(0, 1.38, 1.44, 0.9, 0.12, 0.16, M.stone); n.box(0, 0.8, 1.5, 0.95, 0.07, 0.3, M.stone); n.beam([0.8, 0, 1.5], [0.7, 2, 0.95], 0.04, M.wood); n.solid(0, 0, 0.7, 1.85, 1.9, 1.45); n.fire(0, 0.95, 1.6, 0.42, { low: true }); perch(n, P, 'work', 0, 0, 2, Math.PI, 'Stir'); }],
  trough: [1.9, 0.85, false, (n, P) => { n.box(0, 0.78, 0.4, 1.8, 0.07, 0.75, M.wood, { t: 1.1, along: true }); legs(n, 1.7, 0.7, 0.78, 0.1, 0.7, 0.4); for (const x of [-0.6, -0.25, 0.15]) loaf(n, x, 0.85, 0.35 + n.r() * 0.15); n.box(0.6, 0.85, 0.4, 0.34, 0.16, 0.3, M.wood, { t: 0.7 }); n.box(0.6, 0.98, 0.4, 0.28, 0.04, 0.24, M.plaster, { t: 1.6 }); n.solid(0, 0, 0.4, 1.8, 0.85, 0.75); perch(n, P, 'work', 0, 0, 1.15, Math.PI, 'Knead'); thing(n, P, 'food', 0, 0.9, 0.5, 'Coger un pan'); }],
  loom: [1.35, 0.8, true, (n, P) => { for (const s of [-1, 1]) { n.box(s * 0.6, 0, 0.4, 0.09, 1.7, 0.09, M.wood, { t: 0.7 }); n.box(s * 0.6, 0, 0.4, 0.09, 0.08, 0.76, M.wood, { t: 0.7 }); } for (const y of [0.55, 1.6]) n.beam([-0.62, y, 0.4], [0.62, y, 0.4], 0.09, M.wood, 0.8); n.box(0, 0.6, 0.4, 0.98, 0.62, 0.02, M.cloth, { t: some(n, DYE) }); n.box(0, 1.22, 0.4, 0.98, 0.38, 0.012, M.cloth, { t: 1.5 }); n.solid(0, 0, 0.4, 1.3, 1.7, 0.5); perch(n, P, 'work', 0, 0, 0.95, Math.PI, 'Tinker'); }],
  tools: [1.6, 0.7, true, (n, P) => { n.box(0, 0.78, 0.32, 1.55, 0.08, 0.6, M.wood, { t: 0.95, along: true }); legs(n, 1.5, 0.56, 0.78, 0.11, 0.65, 0.32); n.box(0, 1.2, 0.03, 1.5, 0.7, 0.05, M.wood, { t: 0.6, along: true }); for (let k = 0; k < 6; k++) { const x = -0.62 + k * 0.25; n.box(x, 1.28, 0.08, 0.035, 0.42, 0.035, M.wood); n.box(x, 1.66, 0.09, k % 2 ? 0.17 : 0.07, 0.08, 0.05, M.iron); } n.box(-0.4, 0.86, 0.3, 0.16, 0.1, 0.2, M.iron); n.box(0.35, 0.86, 0.34, 0.6, 0.05, 0.14, M.wood, { t: 1.2, rot: 0.3 }); n.solid(0, 0, 0.32, 1.55, 0.86, 0.6); perch(n, P, 'work', 0, 0, 1, Math.PI, 'Hammer'); thing(n, P, 'hone', 0, 0.9, 0.4, 'Repasar el filo de tus armas'); }],
  rack: [1.7, 0.45, true, (n, P) => { for (const y of [0.35, 1.25]) n.box(0, y, 0.12, 1.65, 0.1, 0.12, M.wood, { t: 0.6, along: true }); for (const s of [-1, 1]) n.box(s * 0.78, 0, 0.12, 0.1, 1.5, 0.14, M.wood, { t: 0.55 }); for (let k = 0; k < 6; k++) { const x = -0.6 + k * 0.24; if (k % 3 === 1) { n.beam([x, 0.02, 0.34], [x, 1.35, 0.16], 0.055, M.iron, 1.2, 0.014); n.box(x, 1.12, 0.19, 0.2, 0.035, 0.04, M.iron); } else { n.beam([x, 0.02, 0.36], [x, 1.95, 0.12], 0.032, M.wood, 0.9); n.box(x, 1.93, 0.11, 0.07, 0.24, 0.02, M.iron); } } n.solid(0, 0, 0.2, 1.65, 1.6, 0.4); thing(n, P, 'hone', 0, 1, 0.3, 'Repasar el filo de tus armas'); }],
  armour: [0.75, 0.7, true, (n) => { n.box(0, 0, 0.34, 0.5, 0.06, 0.4, M.wood, { t: 0.6 }); n.box(0, 0, 0.34, 0.07, 1.6, 0.07, M.wood, { t: 0.6 }); n.drum(0, 0.85, 0.34, 0.17, 0.25, 0.34, 9, M.iron, { cap: false }); n.drum(0, 1.19, 0.34, 0.25, 0.13, 0.2, 9, M.iron); n.box(0, 1.26, 0.34, 0.66, 0.08, 0.16, M.iron); n.drum(0, 1.48, 0.34, 0.11, 0.13, 0.12, 8, M.iron, { cap: false }); n.drum(0, 1.6, 0.34, 0.13, 0.02, 0.13, 8, M.iron); n.drum(0, 0.58, 0.34, 0.24, 0.18, 0.28, 9, M.cloth, { t: [0.6, 0.4, 0.3], cap: false }); n.solid(0, 0, 0.34, 0.6, 1.7, 0.6, 0, true); }],
  altar: [2.4, 1.6, true, (n, P) => { n.box(0, 0, 0.7, 2.3, 0.14, 1.3, M.stone, { t: 1.05 }); n.box(0, 0.14, 0.45, 1.5, 0.9, 0.62, M.stone, { t: 1.1 }); n.box(0, 1.04, 0.45, 1.72, 0.1, 0.76, M.stone, { t: 1.25 }); n.box(0, 1.14, 0.45, 0.62, 0.012, 0.77, M.banner); n.box(0, 0.62, 0.84, 0.62, 0.5, 0.012, M.banner); for (const s of [-1, 1]) { candle(n, s * 0.62, 1.14, 0.4, s > 0); candle(n, s * 0.48, 1.14, 0.3, false); n.beam([0, 1.5, 0.14], [s * 0.42, 1.95, 0.14], 0.05, M.wood, 1.3); n.beam([s * 0.24, 1.76, 0.14], [s * 0.22, 2.15, 0.14], 0.04, M.wood, 1.3); n.beam([s * 0.42, 1.95, 0.14], [s * 0.36, 2.35, 0.14], 0.04, M.wood, 1.3); } n.box(0, 1.14, 0.16, 0.16, 0.44, 0.14, M.wood, { t: 1.1 }); n.solid(0, 0, 0.45, 1.7, 1.14, 0.75); for (const x of [-0.7, 0.7]) perch(n, P, 'pray', x, 0, 1.75, Math.PI); thing(n, P, 'pray', 0, 1.1, 0.8, 'Rezar'); }],
  pew: [1.9, 0.55, false, (n, P) => { bench(n, P, 0, 0.3, 1.8, Math.PI, 0.7); n.box(0, 0.44, 0.13, 1.8, 0.42, 0.05, M.wood, { t: 0.65, along: true }); n.solid(0, 0, 0.28, 1.8, 0.86, 0.4); }],
  nets: [1.5, 0.6, true, (n) => { for (const s of [-1, 1]) n.beam([s * 0.65, 0, 0.42], [s * 0.6, 1.95, 0.08], 0.06, M.wood, 0.8); for (let k = 0; k < 7; k++) { const x = -0.6 + k * 0.2; n.beam([x, 1.85, 0.1], [x + 0.18, 0.25, 0.4], 0.012, M.cloth, [0.8, 0.75, 0.5]); n.beam([x + 0.1, 1.85, 0.1], [x - 0.1, 0.25, 0.4], 0.012, M.cloth, [0.8, 0.75, 0.5]); } n.beam([-0.66, 1.88, 0.1], [0.66, 1.88, 0.1], 0.05, M.wood); for (let k = 0; k < 5; k++) n.drum(-0.5 + k * 0.25, 0.18, 0.42, 0.05, 0.05, 0.07, 6, M.bark); n.beam([0.72, 0, 0.35], [0.62, 2.1, 0.1], 0.05, M.wood, 1.1); n.solid(0, 0, 0.3, 1.4, 1.2, 0.35); }],
  hay: [1.7, 1.3, false, (n) => { n.drum(0, 0, 0.6, 0.72, 0.55, 0.45, 10, M.thatch, { t: 1.2 }); n.drum(0.1, 0.45, 0.55, 0.5, 0.1, 0.35, 9, M.thatch, { t: 1.25 }); n.beam([0.6, 0, 1.1], [0.25, 1.5, 0.35], 0.04, M.wood); n.solid(0, 0, 0.6, 1.4, 0.5, 1.2, 0, true); }],
  tub: [1.2, 1.2, false, (n, P) => { n.drum(0, 0, 0.6, 0.5, 0.56, 0.6, 12, M.wood, { t: 0.9, cap: false }); n.drum(0, 0.5, 0.6, 0.5, 0.5, 0.02, 12, M.plaster, { t: [0.42, 0.56, 0.64] }); for (const y of [0.1, 0.45]) n.drum(0, y, 0.6, 0.56, 0.56, 0.05, 12, M.iron, { cap: false }); n.solid(0, 0, 0.6, 1.1, 0.6, 1.1, 0, true); thing(n, P, 'drink', 0, 0.6, 0.7, 'Lavarte la cara'); }],
  cauldron: [1.3, 1.2, false, (n, P) => { for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; n.beam([Math.sin(a) * 0.55, 0, 0.6 + Math.cos(a) * 0.5], [0, 1.6, 0.6], 0.05, M.wood, 0.6); } n.drum(0, 0.42, 0.6, 0.2, 0.32, 0.28, 11, M.iron, { cap: false }); n.drum(0, 0.7, 0.6, 0.32, 0.27, 0.08, 11, M.iron, { cap: false }); n.drum(0, 0.68, 0.6, 0.28, 0.28, 0.02, 11, M.plaster, { t: [0.5, 0.8, 0.35] }); n.box(0, 0.7, 0.6, 0.02, 0.9, 0.02, M.iron); n.box(0, 0.02, 0.6, 0.4, 0.06, 0.4, M.ember, { t: [1.3, 0.35, 0.08], rot: 0.5 }); n.solid(0, 0, 0.6, 0.9, 1, 0.9, 0, true); n.fire(0, 0.06, 0.6, 0.34); perch(n, P, 'work', 0, 0, 1.35, Math.PI, 'Stir'); thing(n, P, 'food', 0, 0.7, 0.7, 'Probar el guiso'); }],
};
function board(n: Builder, P: Plan, l: number) {
  const t = 0.75 + n.r() * 0.25; n.box(0, 0.74, 0, l, 0.06, 0.78, M.wood, { t, along: true }); for (const s of [-1, 1]) { n.box(s * (l / 2 - 0.25), 0, 0, 0.1, 0.74, 0.6, M.wood, { t: t * 0.8 }); n.box(s * (l / 2 - 0.25), 0, 0, 0.12, 0.07, 0.74, M.wood, { t: t * 0.7 }); } n.beam([-l / 2 + 0.25, 0.3, 0], [l / 2 - 0.25, 0.3, 0], 0.08, M.wood, t * 0.8);
  bench(n, P, 0, 0.64, l - 0.1, Math.PI, t * 0.9); bench(n, P, 0, -0.64, l - 0.1, 0, t * 0.9); n.solid(0, 0, 0, l, 0.8, 0.78); n.solid(0, 0, 0.64, l - 0.1, 0.45, 0.28); n.solid(0, 0, -0.64, l - 0.1, 0.45, 0.28);
  for (let x = -l / 2 + 0.4; x < l / 2 - 0.2; x += 0.72) for (const s of [-1, 1]) if (n.r() < 0.6) { n.drum(x, 0.8, s * 0.24, 0.07, 0.11, 0.04, 8, M.wood, { t: 1.1 }); if (n.r() < 0.6) cup(n, x + 0.17, 0.8, s * 0.2); } loaf(n, -0.25, 0.8, 0.04); pot(n, 0.32, 0.8, -0.03, 0.09, 0.24); candle(n, 0, 0.8, 0); thing(n, P, 'food', -0.25, 0.8, 0.1, 'Comer algo');
}
function larder(n: Builder, P: Plan, k: 'jar' | 'bread' | 'herb' | 'book') {
  const t = 0.55 + n.r() * 0.25, W = 1.24; for (const s of [-1, 1]) n.box((s * W) / 2, 0, 0.18, 0.05, 1.92, 0.34, M.wood, { t }); for (const y of [0.1, 0.55, 1, 1.45, 1.88]) n.box(0, y, 0.18, W, 0.035, 0.33, M.wood, { t: t * 1.1, along: true }); n.box(0, 0.05, 0.02, W, 1.86, 0.025, M.wood, { t: t * 0.75 });
  for (const y of [0.135, 0.585, 1.035, 1.485]) {
    if (k === 'book' && y > 0.2) { books(n, 0, y, 0.18, W - 0.1); continue; }
    for (let x = -0.5; x < 0.55; x += 0.17 + n.r() * 0.1) { if (n.r() < 0.18) continue; if (k === 'bread' && y > 0.9) loaf(n, x, y, 0.19); else if (k === 'herb' && y > 0.9) n.drum(x, y, 0.18, 0.045, 0.03, 0.16 + n.r() * 0.06, 6, M.plaster, { t: some(n, DYE) }); else pot(n, x, y, 0.18, 0.06 + n.r() * 0.03, 0.17 + n.r() * 0.12, n.r() < 0.6 ? CLAY : some(n, [LINEN, [0.7, 0.8, 0.7]])); }
  }
  n.solid(0, 0, 0.18, 1.28, 1.95, 0.36); if (k === 'book') thing(n, P, 'read', 0, 1.2, 0.3, 'Hojear los libros'); else if (k === 'bread') thing(n, P, 'food', 0, 1.2, 0.3, 'Coger algo de comer'); else thing(n, P, 'search', 0, 1.1, 0.3, k === 'herb' ? 'Buscar entre los frascos' : 'Registrar los estantes', 1);
}
/** Stone breast with its fire, as wide as `w` and up to `h`. */
export function fireplace(n: Builder, P: Plan, h: number, w = 1.75, lit = true) {
  for (const s of [-1, 1]) n.box(s * (w / 2 - 0.17), 0, 0.27, 0.34, 1.12, 0.54, M.stone, { t: 1.05 }); n.box(0, 1.12, 0.27, w, 0.34, 0.54, M.stone, { t: 1.1 }); n.box(0, 1.46, 0.3, w + 0.2, 0.09, 0.66, M.wood, { t: 0.65, along: true }); n.box(0, 1.55, 0.19, w * 0.78, h - 1.55, 0.38, M.stone, { t: 1 });
  n.box(0, 0, 0.02, w - 0.5, 1.15, 0.05, M.stone, { t: 0.18 }); n.box(0, 0, 0.55, w + 0.1, 0.05, 1.1, M.stone, { t: 0.85 }); for (let k = 0; k < 4; k++) n.beam([-0.32 + k * 0.05, 0.11 + (k % 2) * 0.09, 0.2 + k * 0.07], [0.3 - k * 0.06, 0.12 + (k % 2) * 0.1, 0.26 + k * 0.05], 0.1, M.bark, 0.5); n.box(0, 0.05, 0.3, 0.6, 0.05, 0.28, M.ember, { t: [1.2, 0.32, 0.07] });
  pot(n, -w * 0.32, 1.55, 0.34, 0.07, 0.18); candle(n, w * 0.32, 1.55, 0.36, false); n.solid(0, 0, 0.27, w, h, 0.54);
  const f = n.fire(0, 0.12, 0.34, lit ? 0.72 : 0); P.hearth = f; thing(n, P, 'fire', 0, 0.5, 0.6, 'Avivar el fuego', 0, f); for (const s of [-1, 1]) perch(n, P, 'stand', s * 0.75, 0, 1.45, Math.PI - s * 0.35, 'Warm');
}

/** What each trade keeps downstairs and upstairs: `*` marks what stands in the middle of the room. */
const STOCK: Partial<Record<Trade, [string, string]>> = {
  home: ['*table dresser shelf barrels coffer loom sacks', 'bed bed wardrobe coffer desk'], tavern: ['counter casks *table *table *table shelf barrels', 'bed bed bed coffer wardrobe tub'], bakery: ['oven counter trough pantry sacks sacks', 'bed wardrobe *table coffer dresser'],
  store: ['counter shelf crates sacks barrels shelf crates', 'bed desk coffer crates wardrobe'], smith: ['tools rack *table armour barrels coffer', 'bed bed wardrobe coffer'], healer: ['cauldron herbs bed bed desk herbs coffer tub', 'bed bookcase desk'], farm: ['*table bed sacks pantry barrels hay coffer', 'bed bed coffer wardrobe'],
  barracks: ['*longtable rack armour rack barrels coffer armour crates', 'bunk bunk bunk bunk bunk bunk coffer armour'], chapel: ['altar *pew *pew *pew *pew bookcase', 'bed desk bookcase coffer'], study: ['desk bookcase bookcase *table bed coffer', 'bed bookcase desk coffer'],
  fisher: ['*table bed nets barrels crates coffer', 'bed bed coffer nets'], lodge: ['*table bed bed tools barrels shelf coffer', 'bed bed bed coffer'], kitchen: ['oven casks *longtable pantry sacks barrels shelf crates', 'bed bed coffer pantry'], armoury: ['rack rack tools armour armour *table crates coffer', 'bunk bunk rack coffer armour'],
};
/** Fills a room from a list until nothing else fits. */
export function* stock(S: Space, n: Builder, P: Plan, list: string): Generator<void> { for (const w of list.split(' ')) { const mid = w[0] === '*', g = GEAR[mid ? w.slice(1) : w], draw = () => g[3](n, P); if (mid) S.mid(g[0], g[1], draw); else S.put(g[0], g[1], g[2], draw); yield; } }

// ---- houses: the inside ----------------------------------------------------------------------------------
export interface HouseIn { w: number; d: number; floors: number; F: number; B: number; th: number; rise: number; jut: number; /** Which gable carries the chimney. */ end: 1 | -1; /** Openings by floor and side. */ holes: Hole[][][]; door: number; wall: TintIn; stone: boolean; kind: Trade }
const PLANK: TintIn = [0.95, 0.88, 0.8];
/** How far up the flight the floor above may still cover it. */
const LOW = 0.3;
/** Way up along the back wall of a house, away from the chimney: first and last step. */
export const flight = (w: number, th: number, F: number, end: number) => { const n = Math.ceil(F / 0.225), run = n * 0.262, x1 = -end * (w / 2 - th - 0.92); return { n, run, x0: x1 + end * run, x1 }; };
export function* indoors(n: Builder, P: Plan, h: HouseIn): Generator<void> {
  const { w, d, F, B, th, end } = h, top = B + h.floors * F, wood = 0.55;
  for (let f = 0; f < h.floors; f++) {
    P.cuts.push(n.tris * 3); const y = B + f * F, j = f ? h.jut : 0, W = w + j * 2 - th * 2, D = d + j * 2 - th * 2, last = f === h.floors - 1, H = last ? F : F - 0.2, st = !last ? flight(w, th, F, end) : null, dn = f ? flight(w, th, F, end) : null, zb = -d / 2 + th, holes = h.holes[f], sw = 0.88;
    // the floor, with the way down cut out of it
    const cut: Hole[] = dn ? [{ x: (dn.x0 - end * LOW + dn.x1) / 2, y: zb, w: Math.abs(dn.x0 - end * LOW - dn.x1), h: sw + 0.06 }] : [];
    n.skin((u, v) => [u, y + 0.015, v], () => [0, 1, 0], [-W / 2, W / 2], [-D / 2, D / 2], cut, h.stone && !f ? M.cobble : M.wood, h.stone && !f ? 0.9 : PLANK, { cell: 0.8, uv: h.stone && !f ? undefined : (u, v) => [v, u] });
    if (dn) { const c = cut[0], x0 = c.x - c.w / 2, x1 = c.x + c.w / 2, z1 = c.y + c.h, solid = (a: number, b: number, e: number, g: number) => { if (b - a > 0.02 && g - e > 0.02) n.solid((a + b) / 2, y - 0.2, (e + g) / 2, b - a, 0.2, g - e); }; n.soft(false, () => { solid(-W / 2, W / 2, z1, D / 2); solid(-W / 2, x0, -D / 2, z1); solid(x1, W / 2, -D / 2, z1); });
      n.box((x0 + x1) / 2, y - 0.2, z1 - 0.02, x1 - x0, 0.2, 0.05, M.wood, { t: wood, along: true }); const a = end > 0 ? x1 : x0; // rail around the well, open at the head of the stairs
      for (let k = 0; k <= 4; k++) n.box(x0 + ((x1 - x0) * k) / 4, y, z1 + 0.03, 0.06, 0.95, 0.06, M.wood, { t: wood }); n.box((x0 + x1) / 2, y + 0.9, z1 + 0.03, x1 - x0, 0.06, 0.09, M.wood, { t: 0.7, along: true }); n.box((x0 + x1) / 2, y + 0.45, z1 + 0.03, x1 - x0, 0.05, 0.05, M.wood, { t: 0.7, along: true }); n.box(a, y + 0.9, (zb + z1) / 2, 0.09, 0.06, z1 - zb, M.wood, { t: 0.7 }); n.solid((x0 + x1) / 2, y, z1 + 0.03, x1 - x0, 0.98, 0.08); n.solid(a, y, (zb + z1) / 2, 0.08, 0.98, z1 - zb); }
    // the walls, and the timbers that show through them
    for (let s = 0; s < 4; s++) { n.in(0, y, 0, (s * Math.PI) / 2, () => {
      const L = s % 2 ? D : W, z = (s % 2 ? W : D) / 2, k = Math.max(2, Math.round((L + th * 2) / 1.45)), g = (L + th * 2) / k; lining(n, P, L, last ? F : F - 0.02, z, holes[s], h.stone && !f ? M.stone : M.plaster, h.stone && !f ? 1.05 : h.wall, -0.1, last ? h.rise + F : H);
      if (!(h.stone && !f)) { for (let i = 1; i < k; i++) n.box(-L / 2 - th + i * g, 0, z - 0.03, 0.15, last ? F : H, 0.07, M.wood, { t: wood }); n.box(0, 0, z - 0.03, L, 0.16, 0.08, M.wood, { t: wood, along: true }); }
      for (const q of holes[s]) if (!q.door) n.box(q.x, q.y - 0.05, z - 0.05, q.w + 0.24, 0.05, 0.22, M.wood, { t: 0.8, along: true });
    }); yield; }
    if (!last) { // joists and boards of the floor above
      const up = flight(w, th, F, end), a0 = Math.min(up.x0 - end * LOW, up.x1), a1 = Math.max(up.x0 - end * LOW, up.x1), well: Hole[] = [{ x: (a0 + a1) / 2, y: zb, w: a1 - a0, h: sw + 0.06 }]; n.skin((u, v) => [u, y + F - 0.19, v], () => [0, -1, 0], [-W / 2, W / 2], [-D / 2, D / 2], well, M.wood, [0.7, 0.62, 0.55], { cell: 0.9, uv: (u, v) => [v, u] });
      const c = Math.round(W / 0.95); for (let i = 1; i < c; i++) { const x = -W / 2 + (i * W) / c, z0 = x > a0 - 0.1 && x < a1 + 0.1 ? zb + sw + 0.08 : -D / 2; n.box(x, y + F - 0.4, (z0 + D / 2) / 2, 0.15, 0.2, D / 2 - z0, M.wood, { t: wood }); }
    } else { // open to the roof: rafters, ties and the boards that carry the covering
      const R = h.rise, Wo = W, half = d / 2 + j; for (const s of [1, -1]) { n.skin((u, v) => { const q = v / half; return [u, top - 0.1 + R * (1 - q), v * s]; }, () => { const l = Math.hypot(half, R); return [0, -half / l, (-R / l) * s]; }, [-Wo / 2, Wo / 2], [0.02, half - th + 0.05], [], M.wood, [0.62, 0.55, 0.48], { cell: 0.95, uv: (u, v) => [v * 1.2, u] }); }
      const c = Math.max(3, Math.round(Wo / 1.25)); for (let i = 0; i <= c; i++) { const x = -Wo / 2 + 0.08 + ((Wo - 0.16) * i) / c; for (const s of [1, -1]) n.beam([x, top - 0.16, (half - th) * s], [x, top + R - 0.2, 0], 0.12, M.wood, wood, 0.16); if (i % 2 === 0) { n.beam([x, top + 0.02, -half + th], [x, top + 0.02, half - th], 0.18, M.wood, wood, 0.2); n.beam([x, top + R * 0.55, -half * 0.42], [x, top + R * 0.55, half * 0.42], 0.12, M.wood, wood); n.box(x, top + 0.1, 0, 0.13, R - 0.3, 0.13, M.wood, { t: wood }); } }
      n.beam([-Wo / 2, top + R - 0.2, 0], [Wo / 2, top + R - 0.2, 0], 0.18, M.wood, wood);
      for (const s of [1, -1]) n.skin((u, v) => [(s * W) / 2, top + v, u * (half - th) * (1 - v / R)], () => [-s, 0, 0], [-1, 1], [0, R - 0.12], [], M.plaster, h.wall, { cell: 0.5, uv: (u, v) => [u * half * (1 - v / R), -v] });
    }
    yield; const S = new Fit(n, P, y + 0.015, W, D, holes);
    if (!f) { S.taken.push([h.door - 0.85, D / 2 - 1.5, h.door + 0.85, D / 2]); const e = end * (W / 2); S.taken.push([Math.min(e, e - end * 1.55), -1.25, Math.max(e, e - end * 1.55), 1.25]); S.bar([Math.min(e, e - end * 0.54), -0.88, Math.max(e, e - end * 0.54), 0.88]); n.in(e, y + 0.015, 0, (end * -Math.PI) / 2, () => fireplace(n, P, last ? F + h.rise - 0.35 : H)); }
    else { const e = end * (W / 2); S.taken.push([Math.min(e, e - end * 0.7), -0.7, Math.max(e, e - end * 0.7), 0.7]); S.bar([Math.min(e, e - end * 0.36), -0.55, Math.max(e, e - end * 0.36), 0.55]); n.box(e - end * 0.18, y, 0, 0.36, last ? F + h.rise - 0.35 : H, 1.1, M.stone, { t: 1, solid: true }); }
    if (st) { // the stairs up
      const run = st.run / st.n, z = zb + sw / 2; for (let k = 0; k < st.n; k++) { const x = st.x0 - end * (k + 0.5) * run, hgt = ((k + 1) * F) / st.n; n.box(x, y + hgt - 0.05, z, run + 0.04, 0.05, sw, M.wood, { t: 0.95 }); n.box(x, y, z, run, hgt - 0.05, sw - 0.04, M.wood, { t: 0.6 }); n.soft(false, () => n.solid(x, y, z, run + 0.01, hgt, sw)); }
      n.beam([st.x0, y + 0.95, zb + sw + 0.02], [st.x1, y + F + 0.95 - 0.1, zb + sw + 0.02], 0.06, M.wood, 0.8); for (let k = 0; k <= 4; k++) { const q = k / 4; n.box(st.x0 + (st.x1 - st.x0) * q, y + F * q, zb + sw + 0.02, 0.05, 0.95, 0.05, M.wood, { t: 0.7 }); }
      S.taken.push([Math.min(st.x0 + end * 0.75, st.x1), -D / 2, Math.max(st.x0 + end * 0.75, st.x1), zb + sw + 0.1]); S.bar([Math.min(st.x0 - end * 0.5, st.x1), -D / 2, Math.max(st.x0 - end * 0.5, st.x1), zb + sw]);
      const g = (x: number, q: number) => n.w([x, q, z]); P.storeys[f].up = [g(st.x0 + end * 0.55, y), g(st.x0, y), g(st.x1, y + F), g(st.x1 - end * 0.45, y + F)];
    }
    if (dn) { const c = cut[0]; S.bar([c.x - c.w / 2, -D / 2, c.x + c.w / 2, c.y + c.h + 0.1]); S.taken.push([Math.min(dn.x1, dn.x1 - end * 0.95), -D / 2, Math.max(dn.x1, dn.x1 - end * 0.95), zb + sw + 0.5]); }
    const list = STOCK[h.kind] ?? STOCK.home!; yield; yield* stock(S, n, P, h.floors === 1 && h.kind === 'home' ? '*table bed bed dresser shelf coffer barrels' : list[f ? 1 : 0]);
    if (h.kind !== 'chapel' && !(h.stone && !f) || f) n.in(end * W * 0.12, y + 0.016, f ? 0.3 : 0.2, 0, () => rug(n, Math.min(2.6, W * 0.3), 1.7)); if (!last) lantern(n, end * -W * 0.12, y + F - 0.4, 0.5, 0.25); else lantern(n, end * -W * 0.15, top + 0.02, 0.2, 0.35);
    for (let k = 0; k < 3; k++) { const x = end * (W / 2 - 1.3 - k * 0.3), yb = last ? top - 0.08 : y + F - 0.4; if (n.r() < 0.75) { n.box(x, yb - 0.12, D * 0.18, 0.01, 0.12, 0.01, M.cloth); n.drum(x, yb - 0.5, D * 0.18, 0.03 + n.r() * 0.05, 0.1, 0.38, 6, M.thatch, { t: some(n, [[0.6, 0.9, 0.4], [1.1, 0.5, 0.4], [1.2, 1, 0.6]] as TintIn[]) }); } }
  }
}
