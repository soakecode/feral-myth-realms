import type { Ground } from './ground.js';
import { len, len3 } from './metric.js';

/** What a body takes in its stride: the height of a step and, rise over run, the steepest slope it can stand on (fifty degrees). */
export const STEP = 0.4, STEEP = 1.2, /** The same for one in mid-air, who has no foot to push with. */ AIR = 0.3;
/** Who a piece counts for. A flight of stairs is there twice: a ramp for bodies to go up, and the steps that feet, shots and the lens find. */
export const ALL = 0, BODIES = 1, FEET = 2;
/** Group of the door leaves: they come and go, so whoever plans a way leaves them out. */
export const LEAF = 902;
/** Shapes: upright box, drum, box with a slanted top, leaning pole, winding ramp and a face of a mesh. */
const BOX = 0, DRUM = 1, SLANT = 2, POLE = 3, WIND = 4, FACE = 5, TAU = Math.PI * 2;
type P3 = readonly [number, number, number];

/** Something that bodies, arrows and the camera collide with. A box unless it says otherwise. */
export interface Solid {
  x: number; z: number; /** Half sides, or radius, and which way it is turned. */ hw: number; hd: number; c: number; s: number; y0: number; y1: number; round: boolean; group: number; /** Nobody stands on it. */ thin: boolean;
  /** Rounded top, for boulders: feet follow the curve. */ dome?: boolean; /** Low furniture: the camera looks over it. */ soft?: boolean; use?: number;
  /** Tapered drums: radius at the top. */ tip?: number;
  /** Roofs, ramps and planks: how far the top, and the underside, come down from the far side (+z) to the near one. */ fall?: number; sag?: number;
  /** Leaning poles go from x, z at y0 to this far away at y1. */ ax?: number; az?: number;
  /** Winding ramps go from y0 to y1 about x, z: radius of the eye, bearing where they start, how far they turn and how thick they are. */ eye?: number; from?: number; turn?: number; deep?: number;
  /** Corners of one face of a mesh, in order. */ v?: readonly P3[];
}
/** The same with everything filled in, so that every one of them is read alike. */
class Piece implements Solid {
  x: number; z: number; hw: number; hd: number; c: number; s: number; y0: number; y1: number; round: boolean; group: number; thin: boolean; dome: boolean; soft: boolean; use: number; tip: number; fall: number; sag: number; ax: number; az: number; eye: number; from: number; turn: number; deep: number; v: readonly P3[] | undefined;
  kind: number; /** Its lowest point. */ base: number; /** Reach in plan, from x and z. */ far: number; /** Too steep to stand on: whoever lands there slides off. */ steep: boolean; /** Last ray that looked at it. */ seen = 0; /** Face: which way it looks. */ nx = 0; ny = 0; nz = 0;
  constructor(o: Solid) {
    this.x = o.x; this.z = o.z; this.hw = o.hw; this.hd = o.hd; this.c = o.c; this.s = o.s; this.y0 = o.y0; this.y1 = o.y1; this.round = o.round; this.group = o.group; this.thin = o.thin; this.dome = !!o.dome; this.soft = !!o.soft; this.use = o.use ?? ALL; this.tip = o.tip ?? o.hw; this.fall = o.fall ?? 0; this.sag = o.sag ?? 0; this.ax = o.ax ?? 0; this.az = o.az ?? 0; this.eye = o.eye ?? 0; this.from = o.from ?? 0; this.turn = o.turn ?? 0; this.deep = o.deep ?? 0; this.v = o.v;
    this.kind = o.v ? FACE : o.turn ? WIND : o.ax !== undefined ? POLE : o.round ? DRUM : this.fall || this.sag ? SLANT : BOX; this.far = this.kind === POLE ? len(this.ax, this.az) + o.hw : this.kind === DRUM ? Math.max(o.hw, this.tip) : this.kind === WIND ? o.hw : Math.sqrt(o.hw * o.hw + o.hd * o.hd);
    if (o.v) { const [a, b, c] = o.v, d = o.v[o.v.length - 1], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = d[0] - b[0], wy = d[1] - b[1], wz = d[2] - b[2], X = uy * wz - uz * wy, Y = uz * wx - ux * wz, Z = ux * wy - uy * wx, l = len3(X, Y, Z) || 1; this.nx = X / l; this.ny = Y / l; this.nz = Z / l; }
    this.base = this.kind === SLANT ? this.y0 - this.sag : this.kind === WIND ? this.y0 - this.deep : this.y0; this.steep = this.kind === SLANT ? Math.abs(this.fall) > STEEP * 2 * this.hd : this.kind === FACE ? this.ny * this.ny * (1 + STEEP * STEEP) < 1 : false;
  }
}
/** One face of a mesh as a piece: its corners in order. */
export function face(v: readonly P3[], group: number, more: Partial<Solid> = {}): Solid {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of v) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, c: 1, s: 0, y0, y1, round: false, group, thin: false, v, ...more };
}

const G = 4, key = (i: number, j: number) => (i + 1024) * 4096 + j + 1024, unit = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
// ---- the nearest point of a piece to an upright line -------------------------------------------------------
/** What `near` leaves: the way out, how far it is (less than nothing inside) and how high and how low the piece is there. */
let ex = 0, ez = 0, gap = 0, top = 0, low = 0;
const cut = new Float64Array(48), cut2 = new Float64Array(48);
/** Keeps the part of an outline that lies on one side of a height. Returns how many corners are left. */
function trim(from: Float64Array, n: number, to: Float64Array, h: number, up: number): number {
  let m = 0; for (let k = 0; k < n; k++) { const i = k * 3, j = ((k + 1) % n) * 3, u = (from[i + 1] - h) * up, w = (from[j + 1] - h) * up; if (u >= 0) { to[m * 3] = from[i]; to[m * 3 + 1] = from[i + 1]; to[m * 3 + 2] = from[i + 2]; m++; } if (u * w < 0) { const f = u / (u - w); to[m * 3] = from[i] + (from[j] - from[i]) * f; to[m * 3 + 1] = h; to[m * 3 + 2] = from[i + 2] + (from[j + 2] - from[i + 2]) * f; m++; } }
  return m;
}
/** Measures from x, z to the part of a piece between two heights. */
function near(s: Piece, x: number, z: number, lo: number, hi: number) {
  const dx = x - s.x, dz = z - s.z; top = s.y1; low = s.y0;
  if (s.kind === DRUM) {
    const d = len(dx, dz); let R = s.hw; if (d > 1e-5) { ex = dx / d; ez = dz / d; } else { ex = 1; ez = 0; }
    if (s.dome) { const q = Math.min(1, d / R); top -= (s.y1 - s.y0) * 0.5 * (1 - Math.sqrt(1 - q * q)); }
    else if (s.tip !== R) { const h = s.y1 - s.y0; if (h < (R - s.tip) * STEEP) top = s.y0 + h * unit((R - d) / (R - s.tip)); else R = lo < -1e8 ? s.tip : Math.max(R + (s.tip - R) * unit((lo - s.y0) / h), R + (s.tip - R) * unit((hi - s.y0) / h)); }
    gap = d - R; return;
  }
  if (s.kind === POLE) {
    const h = s.y1 - s.y0 || 1, a = unit((lo - s.y0) / h), b = unit((hi - s.y0) / h), ux = s.ax * (b - a), uz = s.az * (b - a), px = dx - s.ax * a, pz = dz - s.az * a, l = ux * ux + uz * uz, t = l > 1e-9 ? unit((px * ux + pz * uz) / l) : 0; ex = px - ux * t; ez = pz - uz * t;
    const d = len(ex, ez); gap = d - s.hw; if (d > 1e-5) { ex /= d; ez /= d; } else { ex = 1; ez = 0; } return;
  }
  if (s.kind === WIND) {
    const d = len(dx, dz), w = Math.abs(s.turn), g = s.turn > 0 ? 1 : -1; let q = (Math.atan2(dx, dz) - s.from) * g; q -= Math.floor(q / TAU) * TAU; const past = q > w; let t = q / w;
    if (past) { // off one of its ends: to the edge it starts or stops at
      t = q - w < TAU - q ? 1 : 0; const a = s.from + s.turn * t, sx = Math.sin(a), sz = Math.cos(a), l = Math.max(s.eye, Math.min(s.hw, dx * sx + dz * sz)); ex = dx - sx * l; ez = dz - sz * l; gap = len(ex, ez); if (gap > 1e-5) { ex /= gap; ez /= gap; } else { ex = 1; ez = 0; }
    } else { const k = d > 1e-5 ? 1 / d : 0, a = s.eye - d, b = d - s.hw; if (a > b && s.eye > 0) { gap = a; ex = -dx * k; ez = -dz * k; } else { gap = b; ex = dx * k; ez = dz * k; } }
    top = s.y0 + (s.y1 - s.y0) * t; low = top - s.deep; return;
  }
  if (s.kind === FACE) {
    const v = s.v!; let P = cut, Q = cut2, n = v.length; for (let k = 0; k < n; k++) { P[k * 3] = v[k][0]; P[k * 3 + 1] = v[k][1]; P[k * 3 + 2] = v[k][2]; }
    if (s.y0 < lo) { n = trim(P, n, Q, lo, 1); [P, Q] = [Q, P]; } if (s.y1 > hi && n) { n = trim(P, n, Q, hi, -1); [P, Q] = [Q, P]; } if (!n) { gap = 1e9; return; }
    let best = 1e18, pos = 0, neg = 0, at = 0; for (let k = 0; k < n; k++) { const i = k * 3, j = ((k + 1) % n) * 3, ax = P[i] - x, az = P[i + 2] - z, ux = P[j] - P[i], uz = P[j + 2] - P[i + 2], l = ux * ux + uz * uz, f = l > 1e-12 ? unit(-(ax * ux + az * uz) / l) : 0, qx = ax + ux * f, qz = az + uz * f, d = qx * qx + qz * qz, w = uz * ax - ux * az; if (d < best) { best = d; ex = -qx; ez = -qz; at = P[i + 1] + (P[j + 1] - P[i + 1]) * f; } if (w > 1e-9) pos++; else if (w < -1e-9) neg++; }
    const flat = len(s.nx, s.nz); if (n > 2 && pos + neg > 0 && (!pos || !neg) && Math.abs(s.ny) > 1e-3) { // the line goes through it: downhill if it is a slope, towards the high side if it hangs overhead
      const h = s.v![0][1] - ((x - s.v![0][0]) * s.nx + (z - s.v![0][2]) * s.nz) / s.ny, up = s.ny > 0 ? 1 : -1, over = h > (lo + hi) / 2, q = over ? -up : up; top = low = h; if (flat < 1e-3) { gap = 0; ex = 1; ez = 0; return; } ex = (s.nx / flat) * q; ez = (s.nz / flat) * q; gap = -((over ? hi - h : h - lo) * Math.abs(s.ny)) / flat; return;
    }
    top = low = at; gap = Math.sqrt(best); if (gap > 1e-6) { ex /= gap; ez /= gap; } else { ex = flat ? s.nx / flat : 1; ez = flat ? s.nz / flat : 0; } return;
  }
  const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; let z0 = -s.hd, z1 = s.hd;
  if (s.steep && lo > -1e8) { z0 = Math.max(z0, s.hd - ((s.y1 - lo) * 2 * s.hd) / s.fall); if (s.sag) z1 = Math.min(z1, s.hd - ((s.y0 - hi) * 2 * s.hd) / s.sag); if (z0 >= z1) { gap = 1e9; return; } } // between these heights it only reaches so far
  const qx = lx < -s.hw ? -s.hw : lx > s.hw ? s.hw : lx, qz = lz < z0 ? z0 : lz > z1 ? z1 : lz; let ux = lx - qx, uz = lz - qz; gap = len(ux, uz);
  if (gap > 1e-6) { ux /= gap; uz /= gap; } else { const ox = s.hw - Math.abs(lx), a = lz - z0, b = z1 - lz, oz = a < b ? a : b; if (ox < oz) { gap = -ox; ux = lx < 0 ? -1 : 1; uz = 0; } else { gap = -oz; uz = a < b ? -1 : 1; ux = 0; } }
  ex = ux * s.c + uz * s.s; ez = -ux * s.s + uz * s.c; if (s.kind === SLANT) { if (s.steep && lo > -1e8) low = s.base; else { const q = 0.5 - qz / (2 * s.hd); top -= s.fall * q; low -= s.sag * q; } }
}

/** Squares of 32 m across the island, the measure in which the woods are put up. */
const WOODS = 96;
export class Solids {
  private readonly cells = new Map<number, Piece[]>(); private mark = 0; private readonly probe = { x: 0, z: 0 };
  /** The last post, trunk or barrel a body slid along. */ touched: Solid | null = null; /** What the body that asked last is standing on, or null for the ground. */ under: Solid | null = null;
  /** How far that body hangs over the edge of it, 0 to 1, and which way. */ tip = 0; tipX = 0; tipZ = 0; /** A group nobody bumps into for the moment. */ skip = -1;
  /** Ground taken by buildings, for whoever plans a way across. */ readonly plots: Solids;
  constructor(readonly ground: Ground, plots = true) { this.plots = plots ? new Solids(ground, false) : this; }

  /** Trunks are tens of thousands and most are never met: those of a square go up when something first asks about it. */
  private woods: ((a: number, b: number) => void) | null = null; private readonly up: Uint8Array = new Uint8Array(WOODS * WOODS);
  plant(woods: (a: number, b: number) => void) { this.woods = woods; }
  /** What stands in a cell. */
  private at(i: number, j: number): Piece[] | undefined {
    if (this.woods) { const a = (i + 384) >> 3, b = (j + 384) >> 3; if (a >= 0 && b >= 0 && a < WOODS && b < WOODS && !this.up[a * WOODS + b]) { this.up[a * WOODS + b] = 1; this.woods(a, b); } } return this.cells.get(key(i, j));
  }
  add(o: Solid): Solid {
    const s = new Piece(o), m = 0.35; // a little wider than it is, for rays with a body
    if (s.kind === POLE) { this.cover(s, Math.min(s.x, s.x + s.ax) - s.hw - m, Math.max(s.x, s.x + s.ax) + s.hw + m, Math.min(s.z, s.z + s.az) - s.hw - m, Math.max(s.z, s.z + s.az) + s.hw + m); return s; }
    const w = s.kind === BOX || s.kind === SLANT, X = m + (s.kind === FACE ? s.hw : w ? Math.abs(s.hw * s.c) + Math.abs(s.hd * s.s) : s.far), Z = m + (s.kind === FACE ? s.hd : w ? Math.abs(s.hw * s.s) + Math.abs(s.hd * s.c) : s.far); this.cover(s, s.x - X, s.x + X, s.z - Z, s.z + Z); return s;
  }
  /** A piece that moves, and the round patch it moves about in: a door leaf. */
  swing(o: Solid, x: number, z: number, r: number): Solid { const s = new Piece(o); this.cover(s, x - r - 0.35, x + r + 0.35, z - r - 0.35, z + r + 0.35); return s; }
  private cover(s: Piece, x0: number, x1: number, z0: number, z1: number) { for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) { const k = key(i, j), a = this.cells.get(k); if (a) a.push(s); else this.cells.set(k, [s]); } }
  /** Takes one piece away. */
  remove(o: Solid) { for (const [k, a] of this.cells) { const i = a.indexOf(o as Piece); if (i >= 0) { a.splice(i, 1); if (!a.length) this.cells.delete(k); } } }
  removeGroup(g: number) { if (this.plots !== this) this.plots.removeGroup(g); for (const [k, a] of this.cells) { const b = a.filter((s) => s.group !== g); if (b.length !== a.length) this.cells.set(k, b); } }

  // ---- what there is to stand on -----------------------------------------------------------------------------
  private level(x: number, z: number, most: number, skip: number): number {
    let y = this.ground.y(x, z); const a = this.at(Math.floor(x / G), Math.floor(z / G)); if (!a) return y;
    for (let n = 0; n < a.length; n++) { const s = a[n]; if (s.y1 <= y || s.base > most || s.thin || s.use === skip || s.steep) continue; const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > s.far * s.far) continue; near(s, x, z, -1e9, 1e9); if (gap <= 0 && top <= most && top > y) y = top; }
    return y;
  }
  /** Highest surface a body at `feet` can stand on, allowing a step up. */
  floor(x: number, z: number, feet: number, step = 0.55): number { return this.level(x, z, feet + step, FEET); }
  /** The same for a foot: on stairs, the step itself. */
  sole(x: number, z: number, feet: number, step = 0.5): number { return this.level(x, z, feet + step, BODIES); }
  /** Where a body of radius `r` rests: it is round below, so that it rolls over an edge instead of being thrown up by it. */
  stand(x: number, z: number, r: number, feet: number, step = STEP): number {
    let y = this.ground.y(x, z); const most = feet + step; this.under = null; this.tip = 0;
    for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) { const a = this.at(i, j); if (a) for (let n = 0; n < a.length; n++) {
      const s = a[n]; if (s.y1 <= y || s.base > most || s.thin || s.use === FEET || s.steep) continue; const dx = x - s.x, dz = z - s.z, m = s.far + r; if (dx * dx + dz * dz > m * m) continue;
      near(s, x, z, -1e9, 1e9); if (gap >= r || top > most) continue; const h = gap > 0 ? top - r + Math.sqrt(r * r - gap * gap) : top; if (h > y) { y = h; this.under = s; this.tip = gap > 0 ? gap / r : 0; this.tipX = ex; this.tipZ = ez; }
    } }
    return y;
  }
  /** Lowest ceiling above a height. */
  roof(x: number, z: number, from: number): number {
    let y = 1e9; const a = this.at(Math.floor(x / G), Math.floor(z / G)); if (!a) return y;
    for (let n = 0; n < a.length; n++) { const s = a[n]; if (s.y1 < from || s.base >= y || s.thin || s.use === BODIES) continue; const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > s.far * s.far) continue; near(s, x, z, -1e9, 1e9); if (gap <= 0 && low >= from && low < y) y = low; }
    return y;
  }

  // ---- what stops a body ----------------------------------------------------------------------------------------
  /** Slides a body of radius `r` out of whatever it is in. Its head is as round as its feet, so it passes under a lintel by the middle. True when something was touched. */
  push(p: { x: number; z: number }, r: number, feet: number, tall: number, step = STEP): boolean {
    const lo = feet + step, hi = feet + tall, cap = hi - r; let hit = false; this.touched = null;
    for (let pass = 0; pass < 4; pass++) {
      let moved = false; const i1 = Math.floor((p.x + r) / G), j0 = Math.floor((p.z - r) / G), j1 = Math.floor((p.z + r) / G);
      for (let i = Math.floor((p.x - r) / G); i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const a = this.at(i, j); if (!a) continue;
        for (let n = 0; n < a.length; n++) {
          const s = a[n]; if (s.y1 <= lo || s.base >= hi || s.group === this.skip || (s.use === FEET && s.y0 < feet + 0.9)) continue; const dx = p.x - s.x, dz = p.z - s.z, m = s.far + r; if (dx * dx + dz * dz > m * m) continue;
          const from = s.steep ? feet + 0.05 : lo; near(s, p.x, p.z, from, hi); if (gap >= r || (s.kind !== FACE && (top <= from || low >= hi)) || (s.use === BODIES && low > feet + 0.9)) continue;
          const q = low - cap, R = q > 0 ? Math.sqrt(Math.max(0, r * r - q * q)) : r; if (gap >= R) continue;
          p.x += ex * (R - gap); p.z += ez * (R - gap); hit = moved = true; if (s.kind === DRUM || s.kind === POLE) this.touched = s;
        }
      }
      if (!moved) break;
    }
    return hit;
  }
  blocked(x: number, z: number, r: number, feet: number, tall: number, step = STEP) { const p = this.probe; p.x = x; p.z = z; return this.push(p, r, feet, tall, step); }
  /**
   * Moves a body in short steps, so that nothing thin is crossed at speed. Posts and trunks are walked around,
   * on whichever side is nearer, instead of stopping it dead. With its feet on the ground it follows it up and down. True when something was in the way.
   */
  walk(p: { x: number; z: number }, mx: number, mz: number, r: number, feet: number, tall: number, afoot = false, step = STEP): boolean {
    const l = len(mx, mz); if (l < 1e-6) return this.push(p, r, feet, tall, step); const n = Math.min(12, Math.ceil(l / 0.2)), ux = mx / l, uz = mz / l; let hit = false;
    for (let i = 0; i < n; i++) {
      p.x += mx / n; p.z += mz / n; if (afoot && i) feet = Math.max(feet - 0.3, this.stand(p.x, p.z, r, feet)); if (!this.push(p, r, feet, tall, step)) continue; hit = true;
      const s = this.touched; if (!s || s.hw > 1.5) continue; const dx = p.x - s.x, dz = p.z - s.z, d = len(dx, dz) || 1, wx = dx / d, wz = dz / d, into = -(ux * wx + uz * wz); if (into < 0.2) continue;
      let tx = -wz, tz = wx; if (ux * tx + uz * tz < -1e-3) { tx = -tx; tz = -tz; } const k = (l / n) * into * 0.85; p.x += tx * k; p.z += tz * k; this.push(p, r, feet, tall, step);
    }
    return hit;
  }
  /** Moves a point until nothing solid is nearer than `r`: the lens, a hand. True when it had to move. */
  clear(p: { x: number; y: number; z: number }, r: number, lens = false): boolean {
    let any = false; for (let pass = 0; pass < 4; pass++) {
      let moved = false; for (let i = Math.floor((p.x - r) / G); i <= Math.floor((p.x + r) / G); i++) for (let j = Math.floor((p.z - r) / G); j <= Math.floor((p.z + r) / G); j++) {
        const a = this.at(i, j); if (!a) continue;
        for (let n = 0; n < a.length; n++) {
          const s = a[n]; if (s.y1 <= p.y - r || s.base >= p.y + r || s.use === BODIES) continue; const dx = p.x - s.x, dz = p.z - s.z, m = s.far + r; if (dx * dx + dz * dz > m * m || (lens && s.kind === POLE && s.hw < 0.06)) continue;
          if (s.kind === FACE && Math.abs(s.ny) > 0.6) { near(s, p.x, p.z, -1e9, 1e9); if (gap > 0) continue; const d = p.y - top; if (Math.abs(d) >= r) continue; p.y = top + (d < 0 ? -r : r); moved = any = true; continue; }
          near(s, p.x, p.z, p.y - r, p.y + r); if (gap >= r) continue; if (s.kind === FACE || s.kind === POLE) { p.x += ex * (r - gap); p.z += ez * (r - gap); moved = any = true; continue; }
          const up = p.y - top, dn = low - p.y; if (up >= r || dn >= r) continue;
          if (gap > 0) { const v = Math.max(up, dn, 0), d = Math.sqrt(gap * gap + v * v); if (d >= r) continue; const k = (r - d) / d; p.x += ex * gap * k; p.z += ez * gap * k; if (v) p.y += (up > 0 ? v : -v) * k; }
          else if (up > gap && up >= dn) p.y = top + r; else if (dn > gap) p.y = low - r; else { p.x += ex * (r - gap); p.z += ez * (r - gap); }
          moved = any = true;
        }
      }
      if (!moved) break;
    }
    const g = this.ground.y(p.x, p.z) + r; if (p.y < g && p.y > g - r - 2.5) { p.y = g; any = true; } return any;
  }
  /** Upright face within `reach` of a body, for running along it or kicking off: normal and gap. */
  wall(x: number, z: number, reach: number, feet: number, tall: number): { nx: number; nz: number; d: number; top: number } | null {
    let best: { nx: number; nz: number; d: number; top: number } | null = null;
    for (let i = Math.floor((x - reach) / G); i <= Math.floor((x + reach) / G); i++) for (let j = Math.floor((z - reach) / G); j <= Math.floor((z + reach) / G); j++) for (const s of this.at(i, j) ?? []) {
      if (s.y1 < feet + tall || s.base > feet + 0.6 || s.use || s.kind > SLANT || (s.round && s.hw < 0.8)) continue; const dx = x - s.x, dz = z - s.z;
      if (s.round) { const d = len(dx, dz) - s.hw; if (d < reach && d > -0.2 && (!best || d < best.d)) best = { nx: dx / (d + s.hw), nz: dz / (d + s.hw), d, top: s.y1 }; continue; }
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, ox = Math.abs(lx) - s.hw, oz = Math.abs(lz) - s.hd; let ux = 0, uz = 0, d: number;
      if (ox > oz) { if (oz > 0 || s.hd < 0.9) continue; d = ox; ux = Math.sign(lx); } else { if (ox > 0 || s.hw < 0.9) continue; d = oz; uz = Math.sign(lz); } if (d > reach || d < -0.2 || (best && d >= best.d)) continue;
      best = { nx: ux * s.c + uz * s.s, nz: -ux * s.s + uz * s.c, d, top: s.y1 };
    }
    return best;
  }
  /** Outward normal of the surface a ray has just met at this point. */
  face(x: number, y: number, z: number): [number, number, number] {
    let b: [number, number, number] | null = null, e = 0.14; const g = this.ground.gradient(x, z), l = len3(g[0], 1, g[1]), land: [number, number, number] = [-g[0] / l, 1 / l, -g[1] / l]; if (Math.abs(y - this.ground.y(x, z)) < 0.05) e = 0.05;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.at(Math.floor((x + i * 0.2) / G), Math.floor((z + j * 0.2) / G)) ?? []) {
      if (y > s.y1 + 0.14 || y < s.base - 0.14 || s.use === BODIES) continue;
      if (s.kind === FACE) { near(s, x, z, y - 0.14, y + 0.14); const v = s.v![0], d = Math.abs((x - v[0]) * s.nx + (y - v[1]) * s.ny + (z - v[2]) * s.nz); if (gap < 0.14 && d < e) { e = d; b = [s.nx, s.ny, s.nz]; } continue; }
      near(s, x, z, y - 0.02, y + 0.02); if (gap > 0.14) continue; const up = Math.abs(y - top), dn = Math.abs(y - low), side = Math.abs(gap);
      if (up < e && up <= side && s.kind !== POLE) { e = up; const k = s.kind === SLANT ? -s.fall / (2 * s.hd) : 0, n = Math.sqrt(1 + k * k); b = [(s.s * k) / n, 1 / n, (s.c * k) / n]; } else if (dn < e && dn <= side && s.kind !== POLE) { e = dn; b = [0, -1, 0]; } else if (side < e) { e = side; b = [ex, 0, ez]; }
    }
    return b ?? land;
  }

  // ---- rays --------------------------------------------------------------------------------------------------------
  /** Distance at which a ray enters a solid `fat` metres wider than it is: 0 from inside, `max` when it passes by. */
  private enter(s: Piece, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, fat: number): number {
    if (s.kind === FACE) return this.pierce(s, ox, oy, oz, dx, dy, dz, max); if (s.kind === POLE) return this.bar(s, ox, oy, oz, dx, dy, dz, max, fat); const rx = ox - s.x, rz = oz - s.z; let t0 = 0, t1 = max;
    if (s.kind === DRUM) {
      const R = Math.max(s.hw, s.tip), r = R + fat, a = dx * dx + dz * dz, c = rx * rx + rz * rz - r * r;
      if (fat > 0 && c <= 0 && oy > s.y0 - fat && oy < s.y1 + fat && (rx * rx + rz * rz > R * R || oy > s.y1 || oy < s.y0)) return this.enter(s, ox, oy, oz, dx, dy, dz, max, 0); // already brushing it: only the thing itself counts
      if (a < 1e-9) { if (c > 0) return max; } else { const b = rx * dx + rz * dz, q = b * b - a * c; if (q <= 0) return max; const w = Math.sqrt(q); t0 = Math.max(0, (-b - w) / a); t1 = Math.min(max, (-b + w) / a); if (t0 > t1) return max; }
      return this.slab(s, oy, dy, t0, t1, max, fat);
    }
    const px = rx * s.c - rz * s.s, pz = rx * s.s + rz * s.c, vx = dx * s.c - dz * s.s, vz = dx * s.s + dz * s.c, hw = s.hw + fat, hd = s.hd + fat;
    if (fat > 0 && Math.abs(px) <= hw && Math.abs(pz) <= hd && oy > s.y0 - fat && oy < s.y1 + fat && (Math.abs(px) > s.hw || Math.abs(pz) > s.hd || oy > s.y1 || oy < s.y0)) return this.enter(s, ox, oy, oz, dx, dy, dz, max, 0);
    if (Math.abs(vx) < 1e-6) { if (px <= -hw || px >= hw) return max; } else { const i = 1 / vx, m = -px * i, h = Math.abs(hw * i); if (m - h > t0) t0 = m - h; if (m + h < t1) t1 = m + h; if (t0 > t1) return max; }
    if (Math.abs(vz) < 1e-6) { if (pz <= -hd || pz >= hd) return max; } else { const i = 1 / vz, m = -pz * i, h = Math.abs(hd * i); if (m - h > t0) t0 = m - h; if (m + h < t1) t1 = m + h; if (t0 > t1) return max; }
    if (s.kind === BOX) return this.slab(s, oy, dy, t0, t1, max, fat);
    for (let k = 0; k < 2; k++) { // under the top and over the underside, both slanted
      const g = (k ? s.sag : s.fall) / (2 * s.hd), y = k ? s.y0 - fat - s.sag * 0.5 : s.y1 + fat - s.fall * 0.5, f = k ? -1 : 1, a = (oy - y - g * pz) * f, b = (dy - g * vz) * f; if (Math.abs(b) < 1e-9) { if (a >= 0) return max; continue; } const t = -a / b; if (b > 0) { if (t < t1) t1 = t; } else if (t > t0) t0 = t; if (t0 > t1) return max;
    }
    return t0;
  }
  private slab(s: Piece, oy: number, dy: number, t0: number, t1: number, max: number, fat: number) {
    if (Math.abs(dy) < 1e-6) return oy <= s.y0 - fat || oy >= s.y1 + fat ? max : t0;
    const i = 1 / dy, m = ((s.y0 + s.y1) * 0.5 - oy) * i, h = Math.abs(((s.y1 - s.y0) * 0.5 + fat) * i); if (m - h > t0) t0 = m - h; if (m + h < t1) t1 = m + h; return t0 > t1 ? max : t0;
  }
  /** A round bar between two points. */
  private bar(s: Piece, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, fat: number): number {
    const h = s.y1 - s.y0, L = len3(s.ax, h, s.az), ux = s.ax / L, uy = h / L, uz = s.az / L, px = ox - s.x, py = oy - s.y0, pz = oz - s.z, du = dx * ux + dy * uy + dz * uz, pu = px * ux + py * uy + pz * uz, ax = dx - ux * du, ay = dy - uy * du, az = dz - uz * du, bx = px - ux * pu, by = py - uy * pu, bz = pz - uz * pu;
    const a = ax * ax + ay * ay + az * az, b = ax * bx + ay * by + az * bz, w = bx * bx + by * by + bz * bz, R = w < (s.hw + fat) * (s.hw + fat) ? s.hw : s.hw + fat, q = b * b - a * (w - R * R); if (a < 1e-9 || q <= 0) return max; const t = (-b - Math.sqrt(q)) / a, m = pu + du * t; return t < 0 || t >= max || m < 0 || m > L ? max : t;
  }
  private pierce(s: Piece, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    const v = s.v!, p = v[0], d = dx * s.nx + dy * s.ny + dz * s.nz; if (Math.abs(d) < 1e-7) return max; const t = ((p[0] - ox) * s.nx + (p[1] - oy) * s.ny + (p[2] - oz) * s.nz) / d; if (t < 0 || t >= max) return max;
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t; let pos = 0, neg = 0; for (let k = 0; k < v.length; k++) { const a = v[k], b = v[(k + 1) % v.length], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = x - a[0], wy = y - a[1], wz = z - a[2], q = (uy * wz - uz * wy) * s.nx + (uz * wx - ux * wz) * s.ny + (ux * wy - uy * wx) * s.nz; if (q > 1e-9) pos++; else if (q < -1e-9) neg++; } return pos && neg ? max : t;
  }
  /** Distance travelled before ground or masonry is met, or `max`. Walks the grid cell by cell and allocates nothing. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, land = true, fat = 0): number {
    let best = max, i = Math.floor(ox / G), j = Math.floor(oz / G); const mark = ++this.mark, si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, wx = Math.abs(dx) < 1e-9 ? Infinity : G / Math.abs(dx), wz = Math.abs(dz) < 1e-9 ? Infinity : G / Math.abs(dz);
    let tx = wx === Infinity ? wx : ((dx > 0 ? i + 1 : i) * G - ox) / dx, tz = wz === Infinity ? wz : ((dz > 0 ? j + 1 : j) * G - oz) / dz;
    for (let t = 0; t <= best;) {
      const a = this.at(i, j);
      if (a) for (let n = 0; n < a.length; n++) { const s = a[n]; if (s.seen === mark || s.use === BODIES || (fat > 0 && s.soft)) continue; s.seen = mark; best = this.enter(s, ox, oy, oz, dx, dy, dz, best, fat); }
      if (tx < tz) { t = tx; tx += wx; i += si; } else { t = tz; tz += wz; j += sj; }
    }
    if (land) for (let t = 0.5, p = 0; t < best; p = t, t += t < 12 ? 0.5 : 2) if (oy + dy * t < this.ground.y(ox + dx * t, oz + dz * t)) { let a = p, b = t; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (oy + dy * m < this.ground.y(ox + dx * m, oz + dz * m)) b = m; else a = m; } best = Math.min(best, a); break; }
    return best;
  }
}

/** Walking routes over 2 m cells, evaluated only where someone needs to go. */
const CORNER = [[0, 0], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]];
export class Nav {
  private readonly S = 1536;
  private readonly cost = new Uint8Array(1536 * 1536);
  constructor(private readonly solids: Solids, private readonly deck: (x: number, z: number) => number | null) {}
  /** Forget cells after a wall or building changes. */
  refresh(x: number, z: number, r: number) { for (let j = this.c(z - r); j <= this.c(z + r); j++) for (let i = this.c(x - r); i <= this.c(x + r); i++) this.cost[j * this.S + i] = 0; }
  private c(v: number) { return Math.max(1, Math.min(this.S - 2, Math.floor((v + 1536) / 2))); }
  private cell(i: number, j: number): number {
    const k = j * this.S + i; let v = this.cost[k];
    if (!v) {
      const x = i * 2 - 1535, z = j * 2 - 1535, g = this.solids.ground, up = g.up(x, z), y = g.y(x, z);
      const d = this.deck(x, z);
      if (d !== null) v = d > 50 && this.solids.blocked(x, z, 0.5, d, 1.7) ? 255 : 10;
      else if (y < -0.7 || up < 0.7 || this.steep(x, z) || this.solids.plots.blocked(x, z, 0.5, 0, 1) || this.solids.blocked(x, z, 0.45, y, 1.7)) v = 255;
      else v = 10 + Math.round((1 - up) * 90) + (y < 0.1 ? 14 : 0) - (g.road(x, z) > 0.4 ? 2 : 0) + (this.solids.blocked(x, z, 1.3, y, 1.7) ? 8 : 0);
      this.cost[k] = v;
    }
    return v;
  }
  /** Whether any part of a cell is too steep to climb: the slope changes within two metres. */
  private steep(x: number, z: number) { const g = this.solids.ground; for (let i = 0; i < 5; i++) { const a = g.gradient(x + CORNER[i][0], z + CORNER[i][1]); if (a[0] * a[0] + a[1] * a[1] > 0.884) return true; } return false; }
  open(x: number, z: number) { return this.cell(this.c(x), this.c(z)) < 255; }
  /** Waypoints from a to b, or null when unreachable within the budget. */
  path(ax: number, az: number, bx: number, bz: number, budget = 5000): Array<[number, number]> | null {
    const S = this.S, s = this.c(az) * S + this.c(ax); let ei = this.c(bx), ej = this.c(bz);
    if (this.cell(ei, ej) === 255) { let f = false; for (let r = 1; r < 6 && !f; r++) for (let a = 0; a < 12 && !f; a++) { const i = ei + Math.round(Math.cos(a / 1.91) * r), j = ej + Math.round(Math.sin(a / 1.91) * r); if (this.cell(i, j) < 255) { ei = i; ej = j; f = true; } } if (!f) return null; }
    const e = ej * S + ei, g = new Map<number, number>([[s, 0]]), from = new Map<number, number>(), heap: Array<[number, number]> = [[0, s]], done = new Set<number>();
    const h = (k: number) => { const dx = Math.abs((k % S) - ei), dz = Math.abs(((k / S) | 0) - ej); return (Math.max(dx, dz) + 0.41 * Math.min(dx, dz)) * 9; };
    let best = s, bh = h(s);
    while (heap.length && budget-- > 0) {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      const k = top[1]; if (done.has(k)) continue; done.add(k);
      if (k === e) { best = e; break; }
      const i = k % S, j = (k / S) | 0, gk = g.get(k)!;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue; const x = i + a, y = j + b; if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1) continue;
        const n = y * S + x; if (done.has(n)) continue; const c = this.cell(x, y); if (c === 255 || (a && b && (this.cell(i + a, j) === 255 || this.cell(i, j + b) === 255))) continue;
        const ng = gk + c * (a && b ? 1.41 : 1); if (ng >= (g.get(n) ?? 1e9)) continue;
        g.set(n, ng); from.set(n, k); const hn = h(n); if (hn < bh) { bh = hn; best = n; }
        let q = heap.push([ng + hn, n]) - 1; while (q > 0) { const p = (q - 1) >> 1; if (heap[p][0] <= heap[q][0]) break; [heap[p], heap[q]] = [heap[q], heap[p]]; q = p; }
      }
    }
    const out: Array<[number, number]> = []; for (let k: number | undefined = best; k !== undefined && k !== s; k = from.get(k)) out.push([(k % S) * 2 - 1535, ((k / S) | 0) * 2 - 1535]);
    out.reverse(); if (best === e && out.length) out[out.length - 1] = [bx, bz];
    // the grid only knows eight directions: whoever walks goes straight wherever nothing is in the way
    const way: Array<[number, number]> = []; let x = ax, z = az; for (let i = 0; i < out.length;) { let n = i; while (n + 1 < out.length && n - i < 9 && this.straight(x, z, out[n + 1][0], out[n + 1][1])) n++; way.push(out[n]); [x, z] = out[n]; i = n + 1; }
    return way;
  }
  /** Room for a body all along a line, and no worse ground than at its ends. */
  private straight(ax: number, az: number, bx: number, bz: number) {
    const d = len(bx - ax, bz - az), n = Math.ceil(d / 0.8), most = Math.max(this.cell(this.c(ax), this.c(az)), this.cell(this.c(bx), this.c(bz))) + 5;
    for (let i = 1; i < n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, s = this.deck(x, z) === null ? this.solids.ground.gradient(x, z) : null; if (s && s[0] * s[0] + s[1] * s[1] > 0.81) return false; if (this.cell(this.c(x), this.c(z)) > most || this.solids.blocked(x, z, 0.5, this.deck(x, z) ?? this.solids.ground.y(x, z), 1.7)) return false; }
    return true;
  }
}
