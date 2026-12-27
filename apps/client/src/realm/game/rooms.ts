import * as T from 'three';
import { Builder, HINGES, LEAVES, type Fire } from '../gfx/build.js';
import { HEARTH, P as FX, WICK } from '../gfx/fx.js';
import { ROOMS, U } from '../gfx/glsl.js';
import { reshape, retouch } from '../gfx/terrain.js';
import { Indoor, type Step } from '../world/indoor.js';
import { len, len3 } from '../world/metric.js';
import { hurry, type Leaf, type Perch, type Plan, type Thing, type Way } from '../world/rooms.js';
import { LEAF } from '../world/solids.js';
import { makeItem } from './defs.js';
import type { Game } from './game.js';
import { ease } from './motion.js';
import { angle, clamp, type Unit } from './unit.js';

/** Metres from which an open door shows what is behind it, how far round a leaf goes, and how near a building has to be to count and to be furnished. */
const SIGHT = 60, BARE = 44, SWING = 1.62, AROUND = 72, READY = 56;
/** Trades that keep a fire all day long, and places where no daylight is enough to do without a candle. */
const BUSY = new Set(['tavern', 'bakery', 'smith', 'kitchen', 'healer', 'hall']), DIM = new Set(['tower', 'gate', 'hall', 'mine', 'chapel']);
type Say = (key: string, label: string, run: () => void) => void;
/** A walk under way: the steps still to take and where they lead. */
export interface Trip { s: Step[]; i: number; x: number; y: number; z: number; t: number; lost: boolean }
interface Job { p: Plan; run: Generator<void> }
const BODY = { x: 0, z: 0 };

/** Everything that happens under a roof: doors, furniture, light, and how people get about in there. */
export class Rooms {
  readonly plans: Plan[] = []; /** Seats and posts in the open. */ readonly yard: Perch[] = []; readonly ways: Indoor; /** Buildings within reach of the eye, nearest first. */ near: Plan[] = [];
  /** Where the lens is, and where the hero is. */ at: Plan | null = null; here: Plan | null = null;
  /** What has been used up, and on which day. */ readonly spent = new Map<string, number>();
  private readonly cols = new Map<Plan, { value: T.Vector3 }>(); private readonly known = new Set<Plan>(); private readonly to = new Map<Way, Plan | null>(); private doors: Way[] = []; private job: Job | null = null; private scan = 0; private askT = 0; private tidyT = 3; private closed = false; private burnT = 0; private smokeT = 0; /** Fires burning in the rooms in sight. */ readonly flames: Fire[] = []; private seen = 0; private said: Plan | null = null;

  constructor(private readonly g: Game) {
    this.ways = new Indoor(g.solids, g.nav);
  }

  // ---- what there is --------------------------------------------------------------------------------------
  /** Takes in the buildings of a place. While `ready` is false they are still going up and nobody can enter. */
  add(list: readonly Plan[], yard: readonly Perch[], zone: string, col: { value: T.Vector3 }, ready = true) {
    this.yard.push(...yard); for (const p of list) { p.zone = zone; p.ready = ready; this.g.ground.tread(p.x, p.z, Math.hypot(p.hw, p.hd), (x, z) => p.depth(x, z)); retouch(this.g.engine.view.gl, p.x, p.z, Math.hypot(p.hw, p.hd) + 4); if (ready) this.dig(p); this.cols.set(p, col); this.plans.push(p); this.ways.add(p); } if (ready) this.hang(list, col); this.scan = 0;
  }
  private dig(p: Plan) { const f = p.storeys[0]; if (p.kind === 'mine' || !f || f.y - this.g.ground.y(p.x, p.z) > 0.7) return; this.g.ground.sink(p.x, p.z, Math.hypot(p.hw, p.hd), (x, z) => p.depth(x, z) - (p.open ? 0.3 : 0), f.y - (p.open ? 0.05 : 0.22)); if (p.open) /* the slope outside does not spill over the groundsheet either */ this.g.ground.sink(p.x, p.z, Math.hypot(p.hw, p.hd) + 1.5, (x, z) => p.depth(x, z) + 1.4, f.y - 0.005); reshape(this.g.engine.view.gl, p.x, p.z, Math.hypot(p.hw, p.hd) + 4); }
  /** The roof is on: doors are hung and people may come in. */
  finish(list: readonly Plan[]) { if (!list.length) return; for (const p of list) { p.ready = true; this.dig(p); } this.hang(list, this.cols.get(list[0])!); this.scan = 0; for (const p of list) this.ways.settle(p); }
  /** Leaves on their hinges so far, in the whole island. */ private hung = 0;
  private hang(list: readonly Plan[], col: { value: T.Vector3 }) {
    const L = list.flatMap((p) => p.ways.flatMap((w) => w.leaves)); for (let i = 0; i < L.length; i += LEAVES) {
      const part = L.slice(i, i + LEAVES), first = this.hung, A = HINGES.image.data as Float32Array, b = new Builder(null, 0, 0, 0, 0, 0, 5 + i);
      part.forEach((l, k) => { b.leaf = k; b.in(l.x, l.y, l.z, l.yaw, () => l.draw(b)); l.turn = (first + k) * 4; A[l.turn] = l.x; A[l.turn + 1] = l.z; l.solid = this.g.solids.swing({ x: l.x, z: l.z, hw: l.w / 2, hd: 0.06, c: 1, s: 0, y0: l.y, y1: l.y + l.h, round: false, group: LEAF, thin: true }, l.x, l.z, l.w); this.turn(l, 0); });
      b.mesh(this.g.engine.view, col, undefined, false, first); this.hung += part.length; for (let a = first; a < this.hung;) { const z = Math.min(this.hung, (Math.floor(a / LEAVES) + 1) * LEAVES); HINGES.addUpdateRange(a * 4, (z - a) * 4); a = z; } HINGES.needsUpdate = true;
    }
  }
  /** Turns a leaf, and what it stops with it. */
  private turn(l: Leaf, a: number) { const c = Math.cos(l.yaw + a), s = Math.sin(l.yaw + a), p = l.solid!, h = (l.dir * l.w) / 2, A = HINGES.image.data as Float32Array; A[l.turn + 2] = Math.sin(a); A[l.turn + 3] = Math.cos(a); p.c = c; p.s = s; p.x = l.x + h * c; p.z = l.z - h * s; }
  /** The building someone stands in. */
  where(x: number, y: number, z: number): Plan | null { for (const p of this.near) if (p.ready && p.has(x, y + 0.1, z, 0.12)) return p; return null; }
  private through(w: Way, from: Plan): Plan | null { let p = this.to.get(w); if (p === undefined) { p = null; const x = w.x + w.nx * w.far, z = w.z + w.nz * w.far; for (const q of this.plans) if (q !== from && q.has(x, w.y + 0.3, z, 0)) { p = q; break; } this.to.set(w, p); } return p; }

  // ---- furniture -------------------------------------------------------------------------------------------
  private *fit(p: Plan): Generator<void> {
    const again = p.things.length + p.perches.length + p.panes.length > 0 && this.known.has(p), n = new Builder(again ? null : this.g.solids, p.x, p.y, p.z, p.yaw, p.group, p.seed), had = [p.things.length, p.perches.length, p.panes.length], fires = p.fires, hearth = p.hearth; n.inner = true; n.plan = p; p.cuts.length = 0; const it = p.furnish(n, p); if (it) yield* it;
    if (again) { p.things.length = had[0]; p.perches.length = had[1]; p.panes.length = had[2]; p.hearth = hearth; } p.mean = yield* n.bake(p.panes, p.sky * 0.5); yield; p.mesh = n.mesh(this.g.engine.view, this.cols.get(p)!, undefined, !p.open); p.mesh.visible = false; if (again) { p.fires = fires; p.made = true; return; } p.fires = n.fires; this.known.add(p); yield;
    const S = this.g.solids; S.skip = LEAF; for (let i = p.perches.length - 1; i >= 0; i--) { const q = p.perches[i]; if ((q.k === 'stand' || q.k === 'work' || q.k === 'pray') && S.blocked(q.x, q.z, 0.24, q.y, 1.7)) p.perches.splice(i, 1); } S.skip = -1;
    p.things.forEach((t, i) => (t.used = this.gone(p, i))); this.ways.settle(p); yield* this.ways.survey(p); p.made = true; this.burnT = 0;
  }
  /** Rooms left far behind give their triangles back. */
  private tidy() { const e = this.g.engine.view; let n = 0; for (const p of this.plans) if (p.mesh) n++; if (n < 26) return; let b: Plan | null = null, s = 130; const h = this.g.hero; for (const p of this.plans) if (p.mesh && !p.shown) { const d = len(p.x - h.x, p.z - h.z); if (d > s) { s = d; b = p; } } if (b) { e.scene.remove(b.mesh!); b.mesh!.geometry.dispose(); b.mesh = null; b.made = false; } }
  private start(p: Plan) { if (this.job?.p === p) return; if (this.job) hurry(this.job.run); this.job = { p, run: this.fit(p) }; }
  /** Works at whatever is nearest for as long as it can be spared, and to the end when someone is about to walk in. */
  private furnish() {
    const h = this.g.hero, gap = (p: Plan) => len(p.x - h.x, p.z - h.z) - Math.max(p.hw, p.hd); if (!this.job) { let b: Plan | null = null, s = READY; for (const p of this.near) { if (p.made || !p.ready) continue; const d = gap(p); if (d < s) { s = d; b = p; } } if (!b) return; this.start(b); }
    const j = this.job!, late = this.close(j.p, 2.6), end = performance.now() + (late ? 400 : gap(j.p) < 14 ? 5 : 3); do { if (j.run.next().done) { this.job = null; break; } } while (performance.now() < end);
    if (!this.job) return; for (const p of this.near) if (p !== j.p && !p.made && p.ready && this.close(p, 2.2)) { this.start(p); return; }
  }
  private close(p: Plan, r: number) { const h = this.g.hero; if (p.has(h.x, h.y + 0.2, h.z, 0)) return true; for (const w of p.ways) if (len(w.x - h.x, w.z - h.z) < r && Math.abs(w.y - h.y) < 3) return true; return false; }
  /** Leaves everything within a stone's throw ready before the first picture. */
  prime(x: number, z: number, r = 60) { this.list(x, z); for (const p of this.near) if (!p.made && p.ready && len(p.x - x, p.z - z) < r) hurry(this.fit(p)); }

  // ---- doors -------------------------------------------------------------------------------------------------
  private list(x: number, z: number) { this.near = this.plans.filter((p) => len(p.x - x, p.z - z) - Math.max(p.hw, p.hd) < AROUND).sort((a, b) => len(a.x - x, a.z - z) - len(b.x - x, b.z - z)); this.doors = this.near.flatMap((p) => (p.ready ? p.ways.filter((w) => w.leaves.length) : [])); }
  private pass(u: Unit, w: Way, now: boolean) {
    if (Math.abs(u.y - w.y) > 1.3) return; const dx = u.x - w.x, dz = u.z - w.z, f = dx * w.nx + dz * w.nz, l = Math.abs(dx * w.nz - dz * w.nx); if (l > w.w / 2 + 0.55 || Math.abs(f) > 1.55) return;
    if (Math.abs(f) < 0.55) { if (w.hold > 0 || w.open > 0.02) { w.hold = Math.max(w.hold, 0.5); return; } } const near = -(u.vx * w.nx + u.vz * w.nz) * Math.sign(f); if (near < 0.25 && !(now && Math.abs(f) < 0.8)) return;
    if (w.open < 0.7) w.haste = Math.max(w.open < 0.02 ? 2.3 : w.haste, Math.min(5.2, 1 + near * 0.85)); if (w.open < 0.02 && w.hold <= 0) { w.want = f > 0 ? 1 : -1; this.g.audio.at('puerta', w.x, w.y + 1.2, w.z, w.w > 1.5 ? 0.8 : 0.5, w.w > 1.5 ? 0.72 : 1); if (u === this.g.hero && !u.act && u.fig && u.fig.acting === '') u.fig.action('Interact', 2.1, true, 0.12); } w.hold = Math.max(w.hold, 1.8);
  }
  private swing(dt: number) {
    const h = this.g.hero; for (const w of this.doors) {
      if (!h.riding && !h.dead) this.pass(h, w, true); if (w.hold <= 0 && w.open <= 0) continue; const was = w.open, shuts = (w.hold -= dt) <= 0, to = clamp(was + (shuts ? -1.35 : w.haste) * dt, 0, 1), a = w.want * ease(to) * SWING;
      if (shuts && this.meets(w, a, false)) { w.hold = 0.35; continue; } // it waits for whoever stands in its way
      w.open = to; for (const l of w.leaves) this.turn(l, l.dir * a); for (const l of w.leaves) HINGES.addUpdateRange(l.turn, 4); HINGES.needsUpdate = true; if (to !== was) this.g.engine.view.stir(w.x, w.z); if (!shuts && to !== was) this.meets(w, a, true); if (was > 0 && w.open === 0) this.g.audio.at('portazo', w.x, w.y + 1, w.z, w.w > 1.5 ? 0.8 : 0.42, w.w > 1.5 ? 0.7 : 1);
    }
  }
  /** Whether the leaves of a door, turned this far, touch somebody; `push` moves them out of the way. */
  private meets(w: Way, a: number, push: boolean): boolean {
    let any = false; const g = this.g, each = (u: Unit) => { if (!u.alive || u.hidden || Math.abs(u.x - w.x) > 2.4 || Math.abs(u.z - w.z) > 2.4 || Math.abs(u.y - w.y) > 1.6) return; for (const l of w.leaves) { const q = l.yaw + l.dir * a, x = l.dir * Math.cos(q), z = -l.dir * Math.sin(q), dx = u.x - l.x, dz = u.z - l.z, t = clamp(dx * x + dz * z, 0, l.w); if (len(dx - x * t, dz - z * t) < u.girth + (push ? 0.06 : 0.02)) { any = true; if (push && !u.still) this.clear(u); } } };
    each(g.hero); for (const u of g.fighters) each(u); for (const u of g.war.folk) each(u); g.story.each(each); return any;
  }
  private bodies() {
    const g = this.g, each = (u: Unit) => { if (!u.alive) return; u.room = this.where(u.x, u.y, u.z); if (u.beast || u.dist > AROUND) return; for (const w of this.doors) if (Math.abs(w.x - u.x) < 2 && Math.abs(w.z - u.z) < 2) this.pass(u, w, false); };
    for (const u of g.fighters) each(u); for (const u of g.war.folk) each(u); g.story.each(each);
  }

  // ---- what is seen, and how it is lit ---------------------------------------------------------------------------
  private view(e: T.Vector3) {
    this.at = null; let key = 0; const show = (p: Plan, y: number, more: number) => {
      if (!p.mesh) return; const f = p.floor(y), one = p.kind === 'hall', lo = one ? f : Math.max(0, f - more), hi = one ? f : Math.min(p.storeys.length - 1, f + 1), G = p.mesh.geometry, all = G.index!.count, a = p.cuts[lo] ?? 0, b = p.cuts[hi + 1] ?? all; if (p.shown) { const r = G.drawRange, s = Math.min(r.start, a), q = Math.max(r.start + r.count, b); G.setDrawRange(s, q - s); return; } p.shown = p.mesh.visible = true; G.setDrawRange(a, b - a);
    };
    for (const p of this.near) { if (p.mesh) p.shown = p.mesh.visible = false; } for (const p of this.near) if (p.ready && p.has(e.x, e.y, e.z, 0)) { this.at = p; show(p, e.y - 0.12, 1); }
    for (const p of this.near) { if (!p.ready) continue; for (const w of p.ways) { if (w.leaves.length && w.open < 0.02) continue; const dx = e.x - w.x, dz = e.z - w.z, f = dx * w.nx + dz * w.nz, d = len(dx, dz); if (d > (w.leaves.length ? SIGHT : BARE) || Math.abs(e.y - w.y) > 16 || !this.g.sees(w.x, w.y + 1.1, w.z, 2.2)) continue; if (f > -0.3 && p !== this.at) show(p, w.y + 0.3, 0); if (f < 0.3 && (p === this.at || p.shown)) { const q = this.through(w, p); if (q && q !== this.at) show(q, w.y + 0.3, 0); } } if (p.shown) key = (key * 31 + p.seed) | 0; }
    if (key !== this.seen) { this.seen = key; this.burnT = 0; }
  }
  /** Rooms near the lens become boxes in which the sky and the lamps of the street count for less. */
  private light() {
    const L = this.near, P = U.uRoomP.value, Q = U.uRoomQ.value; let n = 0; for (const p of L) { if (n >= ROOMS) break; if (p.open || !p.shown) continue; P[n].set(p.x, p.y0 - 0.35, p.z, p.y1); Q[n++].set(p.c, p.s, p.hw, p.hd); } U.uRoomN.value = n;
    { const c = U.uSunCol.value, a = U.uAmbient.value, up = Math.max(0, U.uSunDir.value.y) * 0.16 + 0.03; let m = 0; const e = this.g.engine.view.camera.position; for (const p of L) if (p.open && p.shown && m < 2 && len(p.x - e.x, p.z - e.z) - Math.max(p.hw, p.hd) < 9) { m++; this.g.fx.lamps.push({ x: p.x, y: p.y0 + (p.hd ? 1.75 : 2.5), z: p.z, r: Math.max(p.hw, p.hd) + 2.6, c: [c.x * up * 1.05 + a.x * 0.42, c.y * up + a.y * 0.4, c.z * up * 0.86 + a.z * 0.34] }); } } // canvas glows with the day behind it
    const F = U.uFill.value, p = this.at && !this.at.open ? this.at : L.find((q) => q.shown && !q.open); if (!p) { this.g.engine.roof = 0; F.set(0, 0, 0, 0.2); return; }
    const s = U.uSunDir.value, c = U.uSunCol.value; let k = 0; for (const q of p.panes) { const i = -(q.nx * s.x + q.nz * s.z); if (i > 0) k += q.a * i; } k = Math.min(0.16, (k * 0.24) / Math.max(12, p.area)); F.set(c.x * k * 1.04, c.y * k, c.z * k * 0.9, p.mean * 1.1);
    for (const f of this.flames) if (f.in === p && !f.mute && Math.abs(f.y - this.g.engine.view.camera.position.y) < 2.8) { const w = f.low ? WICK : HEARTH, b = (f.low ? 0.5 + f.s * 0.8 : 0.5 + 0.6 * f.s) / (30 + p.area * 0.6); F.x += w[0] * b; F.y += w[1] * b; F.z += w[2] * b * 0.9; } if (p.kind === 'hall') F.set(F.x * 0.62, F.y * 0.6, F.z * 0.58, F.w); // what the walls give back of every flame
    if (p !== this.at) { this.g.engine.roof = 0; return; } // the eye settles on what there is: daylight, what the floor gives back, and the fires of this storey
    const A = U.uAmbient.value, B = U.uBounce.value, X = this.g.engine.view.grade.exposure, Y = (r: number, g: number, b: number) => r * 0.21 + g * 0.72 + b * 0.07, ey = this.g.engine.view.camera.position.y; let l = Y(A.x * 1.2 + B.x * 0.6, A.y * 1.06 + B.y * 0.6, A.z * 0.86 + B.z * 0.6) * p.mean + Y(F.x, F.y, F.z);
    for (const f of this.flames) if (f.in === p && !f.mute && Math.abs(f.y - ey) < 2.6) l += ((f.low ? 0.36 : 0.62) * f.s * 40) / (30 + p.area * 0.6); this.g.engine.roof = clamp(((0.42 + 0.42 * (1 - this.g.engine.sky.dark)) * (p.kind === 'hall' ? 0.72 + 0.4 * this.g.engine.sky.dark : 1)) / (l * X), 0.62, 4.4); // a great hall stays gloomy between its windows and its candles
  }
  /** A fire that somebody would have going at this hour. */
  lit(p: Plan, f?: Fire): boolean { if (f?.hand !== undefined) return f.hand; const sky = this.g.engine.sky, h = sky.hour, dark = h < 6.8 || h > 18.2 || sky.air.cover > 0.8; if (f?.low) return dark || DIM.has(p.kind); return BUSY.has(p.kind) || (h > 5.4 && h < 9.2) || h > 16.8 || h < 0.8 || sky.air.rain > 0.2; }
  private burn(e: T.Vector3) {
    const L = this.flames; L.length = 0; for (const p of this.near) { if (!p.shown) continue; for (const f of p.fires) if (f.s > 0 && Math.abs(f.y - e.y) < 6 && this.lit(p, f)) L.push(f); } L.sort((a, b) => len3(a.x - e.x, (a.y - e.y) * 2, a.z - e.z) - len3(b.x - e.x, (b.y - e.y) * 2, b.z - e.z)); this.g.fx.indoor(L, !!this.at && !this.at.open);
  }
  private chimneys(e: T.Vector3) { for (const p of this.near) { const s = p.smoke; if (s && p.ready && this.lit(p, p.hearth ?? undefined) && this.g.sees(s[0], s[1] + 2, s[2], 4)) this.g.fx.emit(FX.smoke, s[0], s[1], s[2], { v: 0.12, up: 0.9, s: 0.26, gs: 0.42, life: 4.6, drag: 0.05, c: [0.3, 0.3, 0.31], a: 0.34 * Math.min(1, 60 / (len(s[0] - e.x, s[2] - e.z) + 20)), r: 0.1, dir: [U.uWind.value.x * 0.9, 0, U.uWind.value.y * 0.9], spread: 0.4 }); } }

  // ---- getting about ----------------------------------------------------------------------------------------------
  /** Whether a walk from here to there has to go through a door. */
  inside(u: Unit, x: number, y: number, z: number): boolean {
    if (!this.near.length) return false; if (u.room || this.where(x, y, z)) return true; const G = this.g.ground; if ((u.y - G.y(u.x, u.z) > 2.6 || y - G.y(x, z) > 2.6) && !this.g.war.onBridge(x, z)) return true;
    if (u.trip) { if (u.trip.i < u.trip.s.length && !this.g.nav.open(u.x, u.z)) return true; u.trip = null; } return false;
  }
  /** Walks someone through doors and up stairs, round the furniture; true once there, or as near as anyone gets, and null when nothing leads to it. */
  lead(u: Unit, x: number, y: number, z: number, speed: number, dt: number, near: number): boolean | null {
    const g = this.g, d = len(x - u.x, z - u.z); if (d < near && Math.abs(y - u.y) < 1.2) { u.trip = null; u.wishX = u.wishZ = 0; return true; }
    const t = (u.trip ??= { s: [], i: 0, x: 1e9, y: 0, z: 0, t: 0, lost: false }); t.t -= dt; const moved = len(t.x - x, t.z - z) > 0.9 || Math.abs(t.y - y) > 0.9;
    if (t.t <= 0 && (moved || t.lost || u.snag > 0.5) && g.pathBudget > 0) { g.pathBudget--; const s = this.ways.route(u.x, u.y, u.z, x, y, z, this.near, 2600); t.s = s ?? []; t.i = 0; t.x = x; t.y = y; t.z = z; t.lost = !s; t.t = s ? 0.5 + Math.random() * 0.4 : 1.6 + Math.random(); u.snag = 0; }
    if (t.lost) return null; while (t.i < t.s.length) { const q = t.s[t.i]; if (len(q.x - u.x, q.z - u.z) < q.r + (t.i < t.s.length - 1 ? 0.06 : 0) && Math.abs(q.y - u.y) < 0.95) t.i++; else break; }
    if (t.i >= t.s.length) { u.wishX = u.wishZ = 0; if (moved) return false; u.trip = null; return true; }
    const q = t.s[t.i], n = t.s[t.i + 1], dx = q.x - u.x, dz = q.z - u.z, l = len(dx, dz), a = Math.atan2(dx, dz), bend = n ? Math.abs(angle(Math.atan2(n.x - q.x, n.z - q.z) - a)) : 0, v = Math.min(speed, n ? speed * (1 - Math.min(0.45, bend * 0.3) * clamp(1.4 - l, 0, 1)) : speed * clamp(0.3 + l / 1.6, 0.3, 1)) * (Math.abs(q.y - u.y) > 0.4 && l < 3 ? 0.8 : 1); u.wishX = Math.sin(a) * v; u.wishZ = Math.cos(a) * v; u.face = a;
    if (u.pace < v * 0.25) u.snag += dt; else u.snag = Math.max(0, u.snag - dt * 2); if (u.snag > 1.1) { t.t = 0; const s = a + (Math.random() < 0.5 ? 1.5 : -1.5); u.kx += Math.sin(s) * 1.8; u.kz += Math.cos(s) * 1.8; u.snag = 0.55; } return false;
  }
  /** Where the i-th companion waits while the hero is indoors: the first ones come in, the rest stay by the door. */
  escort(m: Unit, i: number, head: number): [number, number, number] | null {
    const h = this.g.hero, R = h.room; if (!R || R.open || !R.made) return null; const fit = R.area > 150 ? 6 : R.area > 60 ? 3 : 2;
    if (i < fit) { const s = i % 2 ? 1 : -1, b = 1.15 + Math.floor(i / 2) * 1.1, a = head + Math.PI + s * 0.65, q = this.ways.beside(R, h.x + Math.sin(a) * b, h.y, h.z + Math.cos(a) * b); return q ? [q.x, q.z, q.y] : null; }
    const w = this.ways.door(R, m.x, m.z); if (!w) return null; const k = i - fit, side = ((k % 4) - 1.5) * 1.3, out = 2.6 + Math.floor(k / 4) * 1.5, x = w.x + w.nx * out - w.nz * side, z = w.z + w.nz * out + w.nx * side; return [x, z, this.g.ground.y(x, z)];
  }
  /** What a boot sounds like on this floor. */
  tread(u: Unit) { const p = u.room!; return p.kind === 'mine' ? 'stepD' : (p.kind === 'tower' || p.kind === 'gate' || p.kind === 'hall' || p.kind === 'chapel') && u.y < p.y0 + 1.2 ? 'stepS' : 'stepT'; }
  /** The building a seat or a post belongs to. */
  home(q: Perch): Plan | null { for (const p of this.near) if (p.made && p.perches.includes(q)) return p; return null; }
  /** Clear floor beside a point of a room. */
  beside(p: Plan, x: number, y: number, z: number) { return this.ways.beside(p, x, y, z); }
  /** Someone takes a seat, a bed or a post, or leaves the one they had. */
  take(q: Perch | null, who: object) { for (const p of [this.yard, ...this.near.map((o) => o.perches)]) for (const o of p) if (o.who === who && o !== q) o.who = null; if (q) q.who = who; }

  // ---- using things --------------------------------------------------------------------------------------------------
  private key(p: Plan, i: number) { return `${p.zone}.${this.plans.filter((q) => q.zone === p.zone).indexOf(p)}.${i}`; }
  /** Shelves fill up again after a few days; bread and prayers, by the next morning. */
  private gone(p: Plan, i: number) { const d = this.spent.get(this.key(p, i)); if (d === undefined) return false; return d < 0 || this.g.day - d < (p.things[i].k === 'search' ? 6 : 1); }
  private spend(p: Plan, t: Thing) { t.used = true; this.spent.set(this.key(p, p.things.indexOf(t)), t.k === 'search' && t.n > 1 ? -1 : this.g.day); }
  /** Who the place belongs to. */
  private owner(p: Plan) { const id = p.zone.split('+')[0]; return this.g.war.zones.find((z) => z.p.id === id)?.owner ?? 0; }
  private dawn() { for (const p of this.plans) if (p.made) p.things.forEach((t, i) => (t.used = this.gone(p, i))); }
  /** What the hero could do with their hands right here. */
  offer(say: Say) {
    const g = this.g, h = g.hero, p = this.here; if (h.riding || h.seat || g.calm < 3) return; let best: Thing | null = null, s = 1.75, seat: Perch | null = null, r = 1.15; const front = (x: number, z: number) => Math.abs(angle(Math.atan2(x - h.x, z - h.z) - h.camYaw));
    if (p) { for (const t of p.things) { if (Math.abs(t.y - h.y - 0.7) > 1.3 || (t.used && !g.errands.find(p, t))) continue; const d = len(t.x - h.x, t.z - h.z), k = d + front(t.x, t.z) * 0.45; if (d < 1.75 && k < s && (d < 0.7 || front(t.x, t.z) < 1.25)) { s = k; best = t; } } if (best) { const t = best, l = g.errands.find(p, t)?.s.label ?? this.label(t); if (l) { say('E', l, () => this.use(p, t)); return; } } }
    for (const l of [p?.perches ?? [], p ? [] : this.yard]) for (const q of l) { if (q.k !== 'seat' || q.who || Math.abs(q.y - h.y - 0.4) > 0.7) continue; const d = len(q.x - h.x, q.z - h.z); if (d < r && front(q.x, q.z) < 1.5) { r = d; seat = q; } } if (seat) { const q = seat; say('E', 'Sentarte', () => h.settleOn(q)); }
  }
  private label(t: Thing): string { const g = this.g, H = g.engine.sky.hour; if (t.k === 'sleep') return H > 17 || H < 5.5 ? 'Dormir hasta el alba' : 'Dormir hasta la noche'; if (t.k === 'fire') return t.fire && this.here && this.lit(this.here, t.fire) && t.fire.s > 0 ? 'Apagar el fuego' : 'Encender el fuego'; if (t.k === 'throne' && g.war.zone('castle').owner !== 0) return ''; return t.label; }
  private use(p: Plan, t: Thing) {
    const g = this.g, h = g.hero, hand = (n = 'Interact', v = 1.4) => { if (n && !h.act) h.fig!.action(n, v, true); h.quickTo(Math.atan2(t.x - h.x, t.z - h.z)); };
    const job = g.errands.find(p, t); if (job) { hand('Interact', 1.1); g.audio.play(job.s.kind === 'pray' ? 'bless' : 'carta', 0.35); g.after(0.5, () => g.errands.look(job.e, job.s)); return; }
    if (t.k === 'search') { hand(); if (this.owner(p) === 0) g.errands.pry(p); g.audio.at('chest', t.x, t.y, t.z, 0.45); this.spend(p, t); g.after(0.45, () => this.rummage(p, t)); return; }
    if (t.k === 'fire' && t.fire) { hand('Interact', 1.3); const f = t.fire, on = !(this.lit(p, f) && f.s > 0); g.after(0.4, () => { f.hand = on; if (on) { f.s = Math.max(f.s, 0.72); g.fx.emit(FX.glow, f.x, f.y + 0.2, f.z, { n: 14, v: 0.6, up: 1.6, s: 0.03, life: 1.1, c: [1, 0.45, 0.1], r: 0.2 }); } g.fx.emit(FX.smoke, f.x, f.y + 0.3, f.z, { n: 3, v: 0.2, up: 0.7, s: 0.2, gs: 0.3, life: 1.6, c: [0.3, 0.29, 0.28], a: 0.35, r: 0.12 }); g.audio.at('lumbre', f.x, f.y, f.z, 0.8); this.burnT = 0; }); return; }
    if (t.k === 'sleep') { if (g.calm < 8 || g.mobs.some((m) => m.side === 1 && m.alive && m.distTo(h) < 30)) { g.hud.toast('No puedes dormir con enemigos cerca'); g.audio.play('deny', 0.4); return; } const H = g.engine.sky.hour, night = H > 17 || H < 5.5, to = night ? 6.6 : 20.5; g.hud.fade(); g.pass((to - H + 24) % 24); h.hp = h.max; h.stamina = h.maxStamina; for (const m of g.mobs) if (m.side === 0 && m.alive) m.hp = m.max; h.boon('rest', 600); g.audio.play('bless', 0.3); g.hud.toast(night ? 'Has dormido hasta el alba' : 'Has dormido hasta el anochecer', 'gold'); g.store(); return; }
    if (t.k === 'food') { hand('', 1); h.sip('loaf', 1.2); if (p.kind !== 'bakery' || !g.errands.done.has('hornada')) this.spend(p, t); h.hp = Math.min(h.max, h.hp + h.max * 0.3); h.boon('fed', 420); g.hud.toast('Con el estómago lleno aguantas más', 'gold'); return; }
    if (t.k === 'drink') { const wash = t.label.startsWith('Lavarte'), pay = t.label.startsWith('Pedir'); if (pay && this.owner(p) === 0) { if (g.war.res.gold < 2) { g.hud.toast('Cuesta 2 de oro'); g.audio.play('deny', 0.4); return; } g.war.res.gold -= 2; } hand(wash ? 'Interact' : '', 1.3); if (!wash) h.sip('flask', 1.2); this.spend(p, t); g.audio.play(wash ? 'splash' : 'drink', 0.4); h.hp = Math.min(h.max, h.hp + h.max * (wash ? 0.12 : 0.18)); if (wash) g.fx.emit(FX.smoke, h.x, h.y + 1.5, h.z, { n: 6, v: 0.9, up: 0.6, s: 0.03, life: 0.5, g: 7, c: [0.6, 0.7, 0.78], a: 0.5 }); else h.boon('warm', 420); g.hud.toast(wash ? 'El agua está helada, y sienta bien' : 'Entras en calor'); return; }
    if (t.k === 'pray') { this.spend(p, t); hand('Interact', 0.9); g.audio.play('bless', 0.6); h.boon('bless', 900); h.potions = Math.max(h.potions, Math.min(3, h.maxPotions)); g.wave(h.x, h.z, 5, [0.5, 1, 0.6], 1); g.hud.toast('El Ciervo te protege durante un rato', 'gold'); return; }
    if (t.k === 'hone') { this.spend(p, t); hand('Interact', 1.1); g.audio.at('parry', t.x, t.y, t.z, 0.35); g.fx.emit(FX.spark, t.x, t.y + 0.2, t.z, { n: 18, v: 3, up: 1, s: 0.016, life: 0.4, g: 8, c: [1, 0.7, 0.3] }); h.boon('hone', 900); g.hud.toast('Tu arma vuelve a cortar bien', 'gold'); return; }
    if (t.k === 'throne') { const q = p.perches.find((o) => o.k === 'seat' && len(o.x - t.x, o.z - t.z) < 1.4); if (q) h.settleOn(q); return; }
    if (t.k === 'read') { hand('Interact', 1.1); g.after(0.35, () => g.errands.read(p, t)); }
  }
  /** What turns up depends on whose shelves they are. */
  private rummage(p: Plan, t: Thing) {
    const g = this.g, h = g.hero, r = Math.random, at = { x: t.x + (h.x - t.x) * 0.55, y: Math.max(h.y, t.y - 0.6), z: t.z + (h.z - t.z) * 0.55 }, k = p.kind, W = g.war.res; if (t.n > 1) { g.fx.emit(FX.star, t.x, t.y + 0.4, t.z, { n: 14, v: 1.2, up: 1.6, s: 0.08, life: 0.8, c: [1, 0.75, 0.25], r: 0.2 }); g.drop({ kind: 'gold', n: 12 + Math.round(r() * 18) }, at); g.drop({ kind: 'item', n: 1, item: makeItem(h.level, 0.6, undefined, r() < 0.3 ? 2 : 1) }, at); return; }
    if (k === 'healer' && h.potions < h.maxPotions && r() < 0.8) { g.drop({ kind: 'potion', n: 1 }, at); return; } if (k === 'smith' || k === 'armoury' || k === 'mine') { const n = 3 + Math.floor(r() * 5); W.iron += n; g.hud.toast(`+${n} de hierro`, 'gold'); g.hud.gain('iron'); return; }
    if ((k === 'store' || k === 'farm' || k === 'lodge' || k === 'fisher') && r() < 0.55) { const n = 4 + Math.floor(r() * 7); W.wood += n; g.hud.toast(`+${n} de madera`, 'gold'); g.hud.gain('wood'); return; }
    const q = r(); if (q < 0.55) g.drop({ kind: 'gold', n: 3 + Math.round(r() * 9) }, at); else if (q < 0.68) g.drop({ kind: 'potion', n: 1 }, at); else if (q < 0.76 && h.arms.own.size) g.drop({ kind: 'shard', n: 1 + Math.floor(r() * 2) }, at); else if (q < 0.82) g.drop({ kind: 'item', n: 1, item: makeItem(h.level, 0.2) }, at); else g.hud.toast(['Trapos y una cuchara de palo', 'Un peine sin púas y un botón', 'Polvo', 'Una vela gastada', 'Clavos torcidos'][Math.floor(r() * 5)]);
  }

  // ---- begin and save -------------------------------------------------------------------------------------------------
  save() { const o: Record<string, number> = {}; for (const [k, d] of this.spent) if (this.g.day - d < 6 || d < 0) o[k] = d; return o; }
  begin(s?: Record<string, number>) { this.spent.clear(); if (s) for (const [k, d] of Object.entries(s)) this.spent.set(k, d); this.dawn(); }
  /** A new morning. */ morning() { this.dawn(); }

  // ---- frame ------------------------------------------------------------------------------------------------------------
  update(dt: number, real: number) {
    this.closed = false; const g = this.g, h = g.hero, e = g.engine.view.camera.position, far = g.mode === 'command'; if ((this.scan -= real) <= 0) { this.scan = 0.35; this.list(far ? h.x : e.x, far ? h.z : e.z); } this.furnish(); if ((this.tidyT -= real) <= 0) { this.tidyT = 3; this.tidy(); } if ((this.askT -= dt) <= 0) { this.askT = 0.12; this.bodies(); }
    this.here = h.room = this.where(h.x, h.y, h.z); this.swing(dt); this.view(e); this.light(); if ((this.burnT -= real) <= 0) { this.burnT = 0.5; this.burn(e); } if ((this.smokeT -= dt) <= 0) { this.smokeT = 0.34; this.chimneys(e); }
    if (this.here !== this.said) { this.said = this.here; if (this.here && !h.riding) g.hud.place(this.here.name); }
  }
  /** The far side has no houses. */
  shut() { if (this.closed) return; this.closed = true; for (const p of this.plans) if (p.mesh) p.shown = p.mesh.visible = false; U.uRoomN.value = 0; U.uFill.value.set(0, 0, 0, 0.2); this.g.engine.roof = 0; this.at = this.here = null; this.g.fx.indoor([], false); }
  /** Pushes a body out of whatever it overlaps. */
  clear(u: Unit) { const p = BODY; p.x = u.x; p.z = u.z; this.g.solids.push(p, u.girth, u.y, u.tall); u.x = p.x; u.z = p.z; }
}
