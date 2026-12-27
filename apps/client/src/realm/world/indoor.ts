import { len } from './metric.js';
import type { Plan, Way } from './rooms.js';
import { LEAF, type Nav, type Solids } from './solids.js';

/** A point to walk through, and how near counts as there. */
export interface Step { x: number; y: number; z: number; r: number }
/** Squares of a floor, looked at the first time someone needs them: 0 not yet, 1 clear, 2 a squeeze, 3 taken. */
interface Grid { s: number; nx: number; nz: number; x0: number; z0: number; y: number; a: Uint8Array; /** Which squares are known to lead to one another, and how many there are of each kind. */ part: Uint8Array; many: number[] }
/** A stretch of a way through: from the place where it starts to the one where it ends. */
interface Link { from: number; to: number; pts: Step[]; long: number }

const SPOT = { x: 0, z: 0 }, OUT = 0, SIDES = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]] as const;

/**
 * Ways across buildings: doors, storeys and stairs. Out in the open the island's own routes take over.
 * Places are numbered: 0 is the open ground, then every storey of every building, and the high walks that doors open on to.
 */
export class Indoor {
  private readonly plans: Plan[] = []; private readonly index = new Map<Plan, number>(); private readonly grids = new Map<number, Grid>(); private links: Link[] = []; private readonly high: Array<{ y: number; group: number }> = []; private stale = true;
  constructor(private readonly solids: Solids, private readonly nav: Pick<Nav, 'path' | 'open'>) {}

  add(p: Plan) { this.index.set(p, this.plans.length); this.plans.push(p); this.stale = true; }
  /** Its stairs and furniture are in now: ways through it are worked out anew. */
  settle(p: Plan) { const k = this.index.get(p); if (k === undefined) return; for (let f = 0; f < 8; f++) this.grids.delete(this.id(k, f)); this.stale = true; }
  private id(k: number, f: number) { return 1 + k * 8 + f; }

  /** Number of the place where a body stands. */
  place(x: number, y: number, z: number, near: readonly Plan[] = this.plans): number {
    for (const p of near) if (p.has(x, y + 0.1, z, 0.2)) return this.id(this.index.get(p)!, p.floor(y + 0.1));
    if (y - this.solids.ground.y(x, z) > 2.6) { for (let i = 0; i < this.high.length; i++) if (Math.abs(this.high[i].y - y) < 1.2) return -1 - i; }
    return OUT;
  }
  private ledge(y: number, group: number) { for (let i = 0; i < this.high.length; i++) { const h = this.high[i]; if (Math.abs(h.y - y) < 0.7 && h.group === group) return -1 - i; } this.high.push({ y, group }); return -this.high.length; }

  /** How far from a sill one stands clear of the door, whichever way it swings. */
  private room(w: Way, side: number, base: number) { const S = this.solids, L = w.leaves.reduce((m, l) => Math.max(m, l.w), 0) + 0.46; if (w.leaves.length) for (let t = Math.max(base, L); t > base + 0.02; t -= 0.1) { const x = w.x + w.nx * side * t, z = w.z + w.nz * side * t; if (Math.abs(S.floor(x, z, w.y, 0.3) - w.y) < 0.35 && !S.blocked(x, z, 0.32, w.y, 1.6)) return t; } return base; }
  private weave() {
    this.solids.skip = LEAF; this.knit(); this.solids.skip = -1;
  }
  private knit() {
    this.stale = false; const L: Link[] = (this.links = []), both = (a: number, b: number, pts: Step[]) => { let long = 0; for (let i = 1; i < pts.length; i++) long += len(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) + Math.abs(pts[i].y - pts[i - 1].y); L.push({ from: a, to: b, pts, long }, { from: b, to: a, pts: [...pts].reverse(), long }); };
    this.plans.forEach((p, k) => {
      if (!p.ready) return;
      for (const w of p.ways) {
        const deep = this.room(w, -1, w.deep), far = this.room(w, 1, w.far), i: Step = { x: w.x - w.nx * deep, y: w.y, z: w.z - w.nz * deep, r: 0.3 }, o: Step = { x: w.x + w.nx * far, y: w.y, z: w.z + w.nz * far, r: 0.35 }; let b = OUT;
        for (const q of this.plans) if (q !== p && q.has(o.x, w.y + 0.2, o.z, 0)) { b = this.id(this.index.get(q)!, q.floor(w.y + 0.2)); break; }
        if (b === OUT && w.y - this.solids.ground.y(o.x, o.z) > 2.6) b = this.ledge(w.y, p.group); both(this.id(k, p.floor(w.y + 0.2)), b, [i, { x: w.x, y: w.y, z: w.z, r: 0.35 }, o]);
      }
      p.storeys.forEach((s, f) => { const u = s.up; if (!u) return; const e = u[u.length - 1], q = p.floor(e[1] + 0.1), b = q > f ? this.id(k, q) : this.ledge(e[1], p.group * 64 + k + 1e4); both(this.id(k, f), b, u.map(([x, y, z]) => ({ x, y, z, r: 0.24 }))); });
    });
  }

  // ---- across a room ---------------------------------------------------------------------------------------
  private grid(place: number): Grid | null {
    let g = this.grids.get(place); if (g) return g; const p = this.plans[(place - 1) >> 3], f = (place - 1) & 7; if (!p || !p.storeys[f]) return null; const hd = p.hd || p.hw, s = p.area > 220 ? 0.45 : 0.3, nx = Math.ceil((p.hw * 2) / s), nz = Math.ceil((hd * 2) / s);
    g = { s, nx, nz, x0: (-nx * s) / 2, z0: (-nz * s) / 2, y: p.storeys[f].y, a: new Uint8Array(nx * nz), part: new Uint8Array(nx * nz), many: [0] }; this.grids.set(place, g); return g;
  }
  private look(p: Plan, g: Grid, i: number, j: number): number {
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return 3; const k = j * g.nx + i; let v = g.a[k]; if (v) return v;
    const lx = g.x0 + (i + 0.5) * g.s, lz = g.z0 + (j + 0.5) * g.s, x = p.x + lx * p.c + lz * p.s, z = p.z - lx * p.s + lz * p.c; v = 3;
    if (p.depth(x, z) > 0.2) { const S = this.solids, y = S.floor(x, z, g.y + 0.25, 0.3); S.skip = LEAF; if (Math.abs(y - g.y) < 0.6) { const q = SPOT; q.x = x; q.z = z; if (!S.push(q, 0.29, y, 1.6)) v = S.blocked(x, z, 0.44, y, 1.6) ? 2 : 1; else if (len(q.x - x, q.z - z) < 0.14 && !S.blocked(q.x, q.z, 0.285, y, 1.6)) v = 2; /* a step to one side and it fits */ } S.skip = -1; }
    return (g.a[k] = v);
  }
  /** Points from a to b over one floor, round the furniture. The last one is where a body can stand nearest to b. */
  private cross(place: number, a: Step, b: Step, out: Step[]): boolean {
    const g = this.grid(place), p = this.plans[(place - 1) >> 3]; if (!g || !p) { out.push(b); return true; }
    const cell = (q: Step): [number, number] => { const dx = q.x - p.x, dz = q.z - p.z; return [Math.floor((dx * p.c - dz * p.s - g.x0) / g.s), Math.floor((dx * p.s + dz * p.c - g.z0) / g.s)]; }, spot = (i: number, j: number, r = 0.2): Step => { const lx = g.x0 + (i + 0.5) * g.s, lz = g.z0 + (j + 0.5) * g.s; return { x: p.x + lx * p.c + lz * p.s, y: g.y, z: p.z - lx * p.s + lz * p.c, r }; };
    const N = g.nx, take = (i: number, j: number, part: number, not: number) => this.look(p, g, i, j) < 3 && (part ? g.part[j * N + i] === part : !not || g.part[j * N + i] !== not);
    // the nearest square with room for a body: of one part of the floor, or of any but one
    const free = ([ci, cj]: [number, number], to: Step, part = 0, not = 0): [number, number] | null => { if (take(ci, cj, part, not)) return [ci, cj]; let best: [number, number] | null = null, s = 1e9; for (let r = 1; r < 7 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r || !take(ci + i, cj + j, part, not)) continue; const q = spot(ci + i, cj + j), d = len(q.x - to.x, q.z - to.z); if (d < s) { s = d; best = [ci + i, cj + j]; } } return best; };
    let A = free(cell(a), a); if (!A) return false; const nook = g.part[A[1] * N + A[0]]; if (nook && g.many[nook] < 14) A = free(cell(a), a, 0, nook) ?? A; const goal = cell(b), B = free(goal, b, g.part[A[1] * N + A[0]]); if (!B) return false; const s = A[1] * N + A[0], e = B[1] * N + B[0], cost = new Map<number, number>([[s, 0]]), from = new Map<number, number>(), heap: Array<[number, number]> = [[0, s]], done = new Set<number>(), h = (k: number) => len((k % N) - B[0], ((k / N) | 0) - B[1]);
    while (heap.length) {
      let m = 0; if (heap.length > 1) { for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i; } const k = heap[m][1]; heap[m] = heap[heap.length - 1]; heap.pop(); if (done.has(k)) continue; done.add(k); if (k === e) break;
      const i = k % N, j = (k / N) | 0, c = cost.get(k)!; for (const [x, y, w] of SIDES) { const v = this.look(p, g, i + x, j + y); if (v > 2 || (x && y && (this.look(p, g, i + x, j) > 2 || this.look(p, g, i, j + y) > 2))) continue; const n = (j + y) * N + i + x, q = c + w * (v === 2 ? 2.2 : 1); if (done.has(n) || q >= (cost.get(n) ?? 1e9)) continue; cost.set(n, q); from.set(n, k); heap.push([q + h(n), n]); }
    }
    // a gap behind a table leads nowhere: from now on only what can be walked to counts
    if (!done.has(e)) { if (g.part[s] || g.many.length > 250) return false; const id = g.many.length; g.many.push(done.size); for (const k of done) g.part[k] = id; return this.cross(place, a, b, out); } const cells: Array<[number, number]> = []; for (let k: number | undefined = e; k !== undefined; k = from.get(k)) cells.push([k % N, (k / N) | 0]); cells.reverse();
    // straight where it can be: a corner is kept only when the line past it would graze something
    const open = (u: [number, number], v: [number, number]) => { const n = Math.ceil(Math.max(Math.abs(v[0] - u[0]), Math.abs(v[1] - u[1])) * 2.5); for (let i = 1; i < n; i++) { const t = i / n, x = u[0] + (v[0] - u[0]) * t, y = u[1] + (v[1] - u[1]) * t; if (this.look(p, g, Math.round(x), Math.round(y)) > 1) return false; } return true; };
    for (let i = 0; i < cells.length - 1;) { let n = i + 1; while (n + 1 < cells.length && n - i < 24 && open(cells[i], cells[n + 1])) n++; const [x, y] = cells[n]; if (n < cells.length - 1) out.push(spot(x, y, this.look(p, g, x, y) > 1 ? 0.28 : 0.2)); i = n; }
    out.push(B[0] === goal[0] && B[1] === goal[1] ? b : spot(B[0], B[1], 0.16)); return true;
  }

  /** Looks at every square of a building little by little, so that the first walk through it costs nothing. */
  *survey(p: Plan): Generator<void> { const k = this.index.get(p); if (k === undefined) return; for (let f = 0; f < p.storeys.length; f++) { const g = this.grid(this.id(k, f)); if (!g) continue; let n = 0; for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) { this.look(p, g, i, j); if (++n % 90 === 0) yield; } } }

  // ---- from one place to another ---------------------------------------------------------------------------------
  /** Every step from here to there, or null when nothing leads to it. */
  route(ax: number, ay: number, az: number, bx: number, by: number, bz: number, near: readonly Plan[] = this.plans, budget = 2600): Step[] | null {
    if (this.stale) this.weave(); const a = this.place(ax, ay, az, near), b = this.place(bx, by, bz, near), end: Step = { x: bx, y: by, z: bz, r: 0.3 }, best = new Map<number, { d: number; via: Link | null; x: number; z: number; done: boolean }>([[a, { d: 0, via: null, x: ax, z: az, done: false }]]);
    for (;;) {
      let k: number | null = null, s = 1e9; for (const [i, v] of best) if (!v.done && v.d < s) { s = v.d; k = i; } if (k === null) break; const n = best.get(k)!; n.done = true; if (k === b) break;
      for (const l of this.links) { if (l.from !== k) continue; const o = l.pts[0], e = l.pts[l.pts.length - 1], q = len(o.x - n.x, o.z - n.z), d = n.d + q * (k === OUT ? 1.15 : 1) + l.long + (l.to === b ? len(bx - e.x, bz - e.z) : 0); if (k === OUT && q > 260) continue; if (d < (best.get(l.to)?.d ?? 1e9)) best.set(l.to, { d, via: l, x: e.x, z: e.z, done: false }); }
    }
    if (!best.get(b)?.done) return null; const hops: Link[] = []; for (let k = b; k !== a;) { const v = best.get(k)!.via!; hops.unshift(v); k = v.from; }
    const out: Step[] = []; let at: Step = { x: ax, y: ay, z: az, r: 0 }, k = a; const walk = (to: Step): boolean => {
      if (k > 0) return this.cross(k, at, to, out); if (k < 0) { out.push(to); return true; }
      if (len(to.x - at.x, to.z - at.z) > 5) { const p = this.nav.path(at.x, at.z, to.x, to.z, budget); if (!p) return false; for (const [x, z] of p.slice(0, -1)) out.push({ x, y: this.solids.ground.y(x, z), z, r: 0.5 }); } out.push(to); return true;
    };
    for (const l of hops) { if (!walk(l.pts[0])) return null; for (let i = 1; i < l.pts.length; i++) out.push(l.pts[i]); at = l.pts[l.pts.length - 1]; k = l.to; } return walk(end) ? out : null;
  }
  /** A clear spot on the same floor as something, as near to it as a body fits. */
  beside(p: Plan, x: number, y: number, z: number): Step | null { const k = this.index.get(p); if (k === undefined) return null; const out: Step[] = [], q: Step = { x, y, z, r: 0.2 }; return this.cross(this.id(k, p.floor(y + 0.1)), q, q, out) ? out[out.length - 1] : null; }
  /** Clear floor to stand on, chosen at random. */
  spot(p: Plan, f: number, tries = 24): Step | null { const k = this.index.get(p); if (k === undefined) return null; const g = this.grid(this.id(k, f)); if (!g) return null; for (let t = 0; t < tries; t++) { const i = Math.floor(Math.random() * g.nx), j = Math.floor(Math.random() * g.nz); if (this.look(p, g, i, j) !== 1) continue; const lx = g.x0 + (i + 0.5) * g.s, lz = g.z0 + (j + 0.5) * g.s; return { x: p.x + lx * p.c + lz * p.s, y: g.y, z: p.z - lx * p.s + lz * p.c, r: 0.3 }; } return null; }
  /** The door nearest to someone outside. */
  door(p: Plan, x: number, z: number): Way | null { let b: Way | null = null, s = 1e9; for (const w of p.ways) { if (w.y - this.solids.ground.y(w.x, w.z) > 2.6) continue; const d = len(w.x - x, w.z - z); if (d < s) { s = d; b = w; } } return b; }
}
