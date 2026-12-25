import { BONE, Figure } from '../gfx/figure.js';
import { Beast } from '../gfx/beast.js';
import type { Gather } from './crew.js';
import type { Game } from './game.js';
import { SPECS, type Side, type Spec, type Swing } from './defs.js';
import { damp, ease } from './motion.js';
import type { Perch, Plan } from '../world/rooms.js';
import type { Trip } from './rooms.js';
import { len } from '../world/metric.js';
import { PACE, STRIDE } from '../gfx/gait.js';
import { faced } from './wear.js';

export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export type Order = { kind: 'follow' } | { kind: 'hold'; x: number; z: number; yaw?: number } | { kind: 'attack'; x: number; z: number } | { kind: 'march'; path: Array<[number, number]>; i: number } | Gather;
let ids = 1;

/** How someone walks, slowest first, and the ways they stand when nothing is going on. */
export interface Manner { gaits: readonly string[]; stands: readonly string[] }
const FAST = ['Jog', 'Run', 'Sprint'];
export const MANNERS = {
  man: { gaits: ['Shift', 'Stroll', 'Walk', ...FAST], stands: ['Stand', 'StandHip', 'StandFold', 'StandBack'] },
  woman: { gaits: ['Shift', 'StrollF', 'WalkF', ...FAST], stands: ['StandClasp', 'Stand', 'StandHip', 'StandFold'] },
  old: { gaits: ['Shift', 'Old', 'Stroll', 'Walk', ...FAST], stands: ['StandOld', 'StandClasp'] },
  child: { gaits: ['Shift', 'StrollF', 'Walk', 'Skip', ...FAST], stands: ['Stand', 'StandBack', 'StandHip'] },
  armed: { gaits: ['Shift', 'Stroll', 'March', ...FAST], stands: ['Stand'] },
  guard: { gaits: ['Shift', 'Stroll', 'March', ...FAST], stands: ['Stand', 'StandHip'] },
  laden: { gaits: ['Shift', 'Haul', ...FAST], stands: ['Stand'] },
  bearer: { gaits: ['Shift', 'Carry', ...FAST], stands: ['Bear'] },
} satisfies Record<string, Manner>;

/** Whether a foot comes down in this frame: as the legs say, or by the ground covered when there are none to look at. */
export function falls(u: Unit, dt: number) { const v = len(u.vx, u.vz), b = u.fig ? u.fig.beat : -1; if (b >= 0) { const was = u.tread; u.tread = b; return v > 0.45 && was >= 0 && ((was < 0.5 && b >= 0.5) || b < was - 0.3); } if (u.beast) { const n = u.beast.steps, was = u.tread; u.tread = n; return v > 0.3 && n !== was; } if (v < 0.9) return false; u.tread += v * dt; if (u.tread < (v > 4 ? 1.6 : 1.05) * u.spec.scale) return false; u.tread = 0; return true; }
const SPOT = { x: 0, z: 0 }, STEP = { x: 0, z: 0 };
/** Shared body: motion, collisions, wounds and the timeline of a blow. */
export class Unit {
  readonly id = ids++;
  x: number; y: number; z: number; yaw = 0;
  vx = 0; vz = 0; vy = 0; kx = 0; kz = 0;
  grounded = true;
  hp: number; max: number; level = 1; power = 1;
  fig: Figure | null = null; beast: Beast | null = null;
  ward = 0; wardMax = 0; dead = 0; stun = 0; down = 0; frozen = 0; burn = 0; burnDps = 0; poise = 0; invuln = 0; hidden = false; /** Ground covered since the last footfall. */ tread = 0; /** Seconds left of what it is saying. */ voiceT = 0;
  blocking = false; parry = 0;
  act: { s: Swing; t: number; at: number; end: number; hit: Set<Unit>; fired: boolean; aim?: [number, number, number]; mult: number; crit?: boolean } | null = null;
  dist = 0; lastHit = 9; lastFrom: Unit | null = null; barT = 0; elite = ''; name: string; title = '';
  /** The building it stands in, a walk through doors under way, and seconds without getting on. */ room: Plan | null = null; trip: Trip | null = null; snag = 0; /** Ground covered in the last frame, in metres a second. */ pace = 0;
  wishX = 0; wishZ = 0; face: number | null = null; hurry = 7; /** Radians a second the body is turning at. */ spin = 0;
  protected stepPh = 0; /** Length of the current frame. */ protected dt = 0.016; private lvx = 0; private lvz = 0; private heft = 0; private bank = 0; private backing = false; private sideways = false; /** How it walks and stands. */ manner: Manner = MANNERS.guard; private standK = 0; private standT = Math.random() * 6; /** Who it has its eyes on, and otherwise where they wander. */ eyeOn: Unit | null = null; private gazeT = Math.random() * 3; private gazeYaw = 0; private gazePitch = 0; /** Sat, lying or leaning somewhere: nobody pushes it about. */ get still() { return false; }

  constructor(readonly g: Game, readonly spec: Spec, readonly side: Side, x: number, z: number, y?: number) {
    this.x = x; this.z = z; this.y = y ?? g.solids.floor(x, z, 1e4, 0) ?? 0; if (y === undefined) this.y = g.ground.y(x, z);
    this.name = spec.name; this.hp = this.max = spec.hp;
    if (spec.beast) { this.beast = new Beast(g.engine.cast, spec.beast, spec.tint); this.beast.scale = spec.scale; } else { this.fig = new Figure(g.engine.cast, faced(spec.parts), spec.tint); this.fig.scale = spec.scale; if (spec.parts.includes('shield')) this.manner = MANNERS.armed; }
  }
  get tall() { return this.beast ? 0.95 * this.spec.scale : 1.8 * this.spec.scale; }
  get alive() { return this.dead === 0; }
  /** Standing on something: the feet should fit it. */
  protected get footed() { return this.grounded && this.dead === 0 && this.down <= 0; }
  get busy() { return this.stun > 0 || this.down > 0 || this.frozen > 0 || this.dead > 0; }
  distTo(o: { x: number; z: number }) { return len(o.x - this.x, o.z - this.z); }
  yawTo(o: { x: number; z: number }) { return Math.atan2(o.x - this.x, o.z - this.z); }

  // ---- blows --------------------------------------------------------------------------------
  swing(s: Swing, mult = 1, aim?: [number, number, number], crit = false) {
    let at = 0.35, end = 0.9; const wind = s.wind ?? 0;
    if (this.fig) { const im = this.g.impact(s.clip); at = wind + im / s.speed; const dur = this.g.engine.cast.data.clips[s.clip].dur; end = Math.max(at + 0.22, wind * 0.6 + dur / s.speed - 0.12); this.fig.action(s.clip, wind ? (im / s.speed + wind > 0 ? im / at : s.speed) : s.speed, s.upper ?? false); }
    else { at = wind + 0.14; end = at + 0.45; }
    this.act = { s, t: 0, at, end, hit: new Set(), fired: false, aim, mult, crit }; this.blocking = false;
  }
  cancel() { if (this.act) { this.act = null; this.fig?.stopAction(); this.g.fx.endTrail(this); } }
  private strike(dt: number) {
    const a = this.act; if (!a) return; const s = a.s; a.t += dt;
    if (this.beast && a.t >= a.at - 0.16 && a.t - dt < a.at - 0.16) this.beast.lunge = 0.45;
    if (this.fig && s.wind && a.t >= a.at && a.t - dt < a.at) this.fig.setActionSpeed(s.speed);
    if (s.lunge && a.t > a.at - 0.2 && a.t < a.at + 0.02) { const k = s.lunge / 0.22, c = this.canStep(); if (c) { this.kx = Math.sin(this.yaw) * k * 0.9; this.kz = Math.cos(this.yaw) * k * 0.9; } }
    if (!s.kind && !this.beast && a.t > a.at - 0.16 && a.t < a.at + 0.14 && this.dist < 40) this.blade();
    if (!a.fired && a.t >= a.at) { a.fired = true; if (!s.kind) this.g.audio.at('swing', this.x, this.y + 1, this.z, this.spec.scale > 1.2 ? 0.7 : 1); this.g.fire(this, a); }
    // a melee edge stays live for a few frames
    if (a.fired && !s.kind && !s.aoe && a.t < a.at + 0.12) this.g.sweep(this, a);
    if (a.t >= a.end) { this.act = null; this.g.fx.endTrail(this); }
  }
  protected canStep() { return true; }
  protected blade() {
    const f = this.fig!, c: [number, number, number] = this.side === 0 ? [0.55, 0.7, 1] : [1, 0.4, 0.22], a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }, two = this.act!.s.clip.startsWith('Dual');
    const L = f.parts.includes('spear') ? 1.39 : f.parts.includes('maul') ? 1.09 : f.parts.includes('staff') ? 1.02 : f.parts.includes('sword') ? 0.965 : f.parts.includes('axe') ? 0.52 : 0; if (!L) return; const from = L * (L > 1.05 ? 0.66 : L < 0.6 ? 0.5 : 0.24);
    this.g.tip(f, 'R', from, a); this.g.tip(f, 'R', L, b); this.g.fx.trail(this, a.x, a.y, a.z, b.x, b.y, b.z, c);
    if (two) { this.g.tip(f, 'L', from, a); this.g.tip(f, 'L', L, b); this.g.fx.trail(f, a.x, a.y, a.z, b.x, b.y, b.z, c); }
  }

  // ---- motion ----------------------------------------------------------------------------------
  protected move(dt: number, simple = false) {
    const g = this.g, acc = this.grounded ? this.hurry : 1.4, k = 1 - Math.exp(-acc * dt), still = this.busy;
    this.vx += ((still ? 0 : this.wishX) - this.vx) * k; this.vz += ((still ? 0 : this.wishZ) - this.vz) * k;
    const kd = Math.exp(-6.5 * dt); this.kx *= kd; this.kz *= kd;
    let mx = this.vx + this.kx, mz = this.vz + this.kz; const sp = len(mx, mz);
    if (sp > 0.02) {
      // steep faces cannot be climbed
      const gy = g.ground.y(this.x, this.z); if (this.grounded && this.y - gy < 0.3) { const [ax, az] = g.ground.gradient(this.x, this.z), s = len(ax, az); if (s > 0.95) { const up = (mx * ax + mz * az) / s; if (up > 0) { mx -= (ax / s) * up; mz -= (az / s) * up; } mx -= (ax / s) * (s - 0.95) * 4; mz -= (az / s) * (s - 0.95) * 4; } else if (s > 0.35) { const up = (mx * ax + mz * az) / (s * sp); if (up > 0) { const q = 1 - Math.min(0.5, (s - 0.35) * up * 0.85); mx *= q; mz *= q; } } }
      const p = STEP; p.x = this.x + mx * dt; p.z = this.z + mz * dt;
      if (g.beyond ? sp < 8 && !this.onDeck(p) : g.ground.y(p.x, p.z) < -0.95 && !this.onDeck(p)) {
        if (g.beyond) { if (this.onDeck({ x: p.x, z: this.z })) p.z = this.z; else if (this.onDeck({ x: this.x, z: p.z })) p.x = this.x; else { p.x = this.x; p.z = this.z; } } else // chest-deep water stops everyone
        if (g.ground.y(p.x, this.z) >= -0.95) p.z = this.z; else if (g.ground.y(this.x, p.z) >= -0.95) p.x = this.x; else { p.x = this.x; p.z = this.z; }
      }
      if (!simple) { const dx = p.x - this.x, dz = p.z - this.z; p.x = this.x; p.z = this.z; g.solids.walk(p, dx, dz, this.spec.r, this.y, this.room ? this.tall * 0.9 : this.tall); } // indoors one ducks under a beam
      // what stops a body takes its speed: nobody marches on the spot against a wall, and whoever is held up knows it
      if (this !== (g.hero as Unit) && dt > 1e-4) { const ex = (p.x - this.x) / dt - mx, ez = (p.z - this.z) / dt - mz, was = len(this.vx, this.vz); if (len(ex, ez) > 0.08 * was) { const ax = this.vx + ex, az = this.vz + ez, now = len(ax, az), q = now > was ? was / now : 1; this.vx = ax * q; this.vz = az * q; } }
      this.pace = len(p.x - this.x, p.z - this.z) / Math.max(dt, 1e-3); this.x = p.x; this.z = p.z;
    } else this.pace = 0;
    const f = g.solids.floor(this.x, this.z, this.y);
    if (this.grounded) { if (this.y - f > 0.6) { this.grounded = false; this.vy = 0; } else this.y += (f - this.y) * Math.min(1, dt * 18); }
    else { this.vy -= 19 * dt; this.y += this.vy * dt; if (this.y <= f) { this.y = f; const v = -this.vy; this.vy = 0; this.grounded = true; this.landed(v); } }
  }
  private onDeck(p: { x: number; z: number }) { return this.g.solids.floor(p.x, p.z, this.y) > 0.3; }
  protected landed(v: number) { if (v > 13) this.g.hurt(this, (v - 13) * 9, null, {}); }

  /** Turns with weight: gathers speed and slows down before facing the way it wants. Exact for any length of frame. */
  protected turn(dt: number, rate = 11) {
    if (this.face === null || this.busy) { this.spin *= Math.exp(-12 * dt); return; }
    const a = angle(this.yaw - this.face), w = rate * 1.55, e = Math.exp(-w * dt), b = this.spin + w * a; this.yaw += (a + b * dt) * e - a; this.spin = (this.spin - w * b * dt) * e;
  }
  /** Leans into its own haste and into the bends. */
  private weigh(f: Figure, dt: number, sp: number) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), a = ((this.vx - this.lvx) * s + (this.vz - this.lvz) * c) / Math.max(dt, 0.004), k = damp(7, dt), on = this.grounded && !this.busy ? 1 : 0; this.lvx = this.vx; this.lvz = this.vz;
    this.heft += (on * clamp(a * 0.011, -0.13, 0.13) - this.heft) * k; this.bank += (on * clamp(-this.spin * Math.min(sp, 6) * 0.013, -0.17, 0.17) - this.bank) * k; f.lean = this.heft; f.roll = this.bank;
  }

  // ---- eyes ------------------------------------------------------------------------------------
  /** Picks something to look at for a moment: whoever passes by, or nothing in particular. */
  protected attend() {
    const h = this.g.hero, walking = len(this.vx, this.vz) > 0.5, seen = (o: Unit, r: number) => o !== this && o.alive && !o.hidden && Math.abs(o.y - this.y) < 2.2 && this.distTo(o) < r && Math.abs(angle(this.yawTo(o) - this.yaw)) < 1.75; this.eyeOn = null; this.gazePitch = 0.03 + Math.random() * 0.1;
    if (seen(h, 7.5) && Math.random() < 0.7) { this.eyeOn = h; this.gazeT = 1.4 + Math.random() * 2.6; return; }
    if (Math.random() < 0.45) { let b: Unit | null = null, s = 6; const near = (l: readonly Unit[]) => { for (const o of l) if (o !== h && seen(o, s)) { s = this.distTo(o); b = o; } }; near(this.g.fighters); near(this.g.war.folk); if (b) { this.eyeOn = b; this.gazeT = 0.9 + Math.random() * 1.9; return; } }
    if (walking) { this.gazeYaw = Math.random() < 0.3 ? (Math.random() - 0.5) * 1.3 : 0; this.gazeT = this.gazeYaw ? 0.7 + Math.random() * 0.9 : 1.6 + Math.random() * 3; } else { this.gazeYaw = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.5; this.gazeT = 1.1 + Math.random() * 3.4; }
  }
  /** The head goes first and the shoulders follow a little: to whoever it watches, or round the next bend. */
  private gaze(f: Figure, sp: number) {
    const dt = this.dt; if (this.down > 0 || this.stun > 0 || this.frozen > 0) { const q = Math.exp(-6 * dt); f.headYaw *= q; f.twist *= q; f.headPitch *= q; return; }
    if ((this.gazeT -= dt) < 0) this.attend(); const o = this.eyeOn; let yaw = this.gazeYaw, pitch = this.gazePitch;
    if (o && o.alive) { const d = this.distTo(o), a = angle(this.yawTo(o) - this.yaw); if (d > 0.3 && Math.abs(a) < 2.05) { yaw = clamp(a, -1.3, 1.3); pitch = clamp(Math.atan2(this.y + this.tall * 0.88 - o.y - o.tall * (o.beast ? 0.7 : 0.88), Math.max(0.8, d)), -0.45, 0.5); } else yaw = 0; }
    else if (this.face !== null && sp > 0.35) { const b = angle(this.face - this.yaw); if (Math.abs(b) > 0.12) yaw = clamp(b, -0.95, 0.95); }
    const act = f.acting !== '' && !this.calm, k = damp(o ? 6 : 3.4, dt); f.headYaw += ((act ? 0 : yaw * 0.7) - f.headYaw) * k; f.twist += ((act || this.still ? 0 : yaw * 0.13) - f.twist) * k * 0.55; f.headPitch += ((act ? 0 : pitch) - f.headPitch) * k;
  }
  /** What it does with its hands is only a gesture. */ protected get calm() { return false; }

  /** Rime grows quickly over a frozen body, which no longer moves on its own, and takes a while to go. */
  private rime(f: { frost: number; flash: number }, dt: number) { if (this.frozen > 0) { f.frost = Math.min(1, f.frost + dt * 5); f.flash = Math.max(0, f.flash - dt * 7); } else if (f.frost > 0) f.frost = Math.max(0, f.frost - dt * 1.5); }
  protected animate(dt: number) {
    const g = this.g, vis = (g.sees(this.x, this.y + 1, this.z, 2 * this.spec.scale) || this.dist < 6) , sp = len(this.vx, this.vz);
    if (this.beast) {
      const b = this.beast; b.x = this.x; b.z = this.z; b.y = this.y; b.turn = clamp(angle(this.yaw - b.yaw) * 4, -1, 1); b.yaw = this.yaw; b.speed = this.dead || this.frozen ? 0 : sp; b.dead = this.dead ? Math.min(1, this.dead * 3) : 0; const [gx, gz] = g.ground.gradient(this.x, this.z); b.slope += (-Math.atan(gx * Math.sin(this.yaw) + gz * Math.cos(this.yaw)) - b.slope) * Math.min(1, dt * 8); b.blood = clamp(1 - this.hp / this.max, 0, 1) * 0.8;
      b.update(this.frozen > 0 ? 0 : dt, vis); this.rime(b, dt); if (vis && !this.hidden) b.submit(this.dist > 30 ? 2 : this.dist > 12 ? 1 : 0); return;
    }
    const f = this.fig!; f.x = this.x; f.y = this.y; f.z = this.z; f.yaw = this.yaw; f.blood = clamp(1 - this.hp / this.max, 0, 1);
    if (this !== (g.hero as Unit)) f.veil = this.side === 1 ? 0 : clamp(((g.hero.rig.inside ? 0.75 : 1.4) - this.dist) / 0.6, 0, 0.94);
    if (!this.dead) { if (!f.riding) this.weigh(f, dt, sp); this.pose(f, sp); if (this !== (g.hero as Unit) && this.dist < 34) this.gaze(f, sp); } else f.hipYaw = 0; f.floor = vis && this.dist < 14 * this.spec.scale && this.footed ? g.sole : null;
    f.update(this.frozen > 0 ? 0 : dt, this.dist, vis, g.time); this.rime(f, dt);
    if (vis && !this.hidden) { const d = this.dist / Math.max(1, this.spec.scale); f.submit(d > 27 ? 2 : d > 10 ? 1 : 0, d > 9); }
  }
  protected pose(f: Figure, sp: number) {
    if (this.wardMax && this.ward > 0) f.glow = 0.7; else if (this.wardMax) f.glow = 0; if (this.down > 0) return;
    if (this.blocking && f.acting === '') { f.action('Blocking', 1, true, 0, 0.12); f.loopAction(); } else if (!this.blocking && f.acting === 'Blocking') f.stopAction(0.14);
    if (!this.grounded) { f.play('Jump_Idle', 0.12); f.hipYaw *= 0.8; return; }
    const v = sp / f.scale, tense = this.tense; let hip = 0; f.guard = tense ? this.stance : ''; f.ready = 0.78 * (1 - clamp((v - 3.4) / 2, 0, 0.75));
    if (v < 0.22) { // on the spot: the feet step round after the shoulders
      const r = Math.abs(this.spin); hip = clamp(this.spin * -0.1, -0.5, 0.5); if (r > 1.1 && !this.blocking) f.gait('Shift', 'Stroll', 0.2, clamp(r * 0.36, 0.7, 1.5), 0.16); else if (tense) f.play(this.idle(), 0.25); else f.play(this.stand(), 0.55);
    } else { // the legs step where the body goes, the chest keeps facing where it looks
      const a = angle(Math.atan2(this.vx, this.vz) - this.yaw), m = Math.abs(a); this.backing = m > (this.backing ? 1.85 : 2.1); this.sideways = !this.backing && v >= 2.4 && v < 5.6 && m > (this.sideways ? 0.95 : 1.2);
      if (this.backing) { hip = clamp(angle(a - Math.PI), -0.9, 0.9); const k = clamp((v - PACE.Back) / (PACE.Retreat - PACE.Back), 0, 1); f.gait('Back', 'Retreat', k, v / (STRIDE.Back + (STRIDE.Retreat - STRIDE.Back) * k)); }
      else if (this.sideways) { hip = a - Math.sign(a) * 1.571; f.play(a > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right', 0.18, v / 4.2); }
      else { hip = clamp(a, -1.2, 1.2); this.stride(f, v); }
    }
    f.hipYaw += (hip - f.hipYaw) * damp(11, this.dt);
  }
  /** Steps that fit the speed: between two neighbouring gaits, each stretched a little before the next one comes in. */
  private stride(f: Figure, v: number) {
    const G = this.manner.gaits; let i = 0; while (i < G.length - 2 && v > PACE[G[i + 1]]) i++;
    const a = G[i], b = G[i + 1], pa = PACE[a], pb = PACE[b], from = Math.min(pa * 1.35, pa + (pb - pa) * 0.4), k = clamp((v - from) / (pb - from), 0, 1); f.gait(a, b, k, v / (STRIDE[a] + (STRIDE[b] - STRIDE[a]) * k));
  }
  /** One way of standing after another, each for a while. */
  protected stand(): string { const S = this.manner.stands; if ((this.standT -= this.dt) < 0) { this.standT = 7 + Math.random() * 15; this.standK = Math.floor(Math.random() * S.length); } return S[this.standK % S.length]; }
  /** Weapons up: there is someone to fight. */
  protected get tense() { return false; }
  /** Where the arms wait for a blow. */
  protected get stance() { const P = this.fig!.parts; return P.includes('bow') ? '' : P.includes('maul') || P.includes('spear') || P.includes('staff') ? '2H_Melee_Idle' : 'Unarmed_Idle'; }
  protected idle(): string { return this.spec.parts.includes('maul') || this.spec.parts.includes('spear') || this.spec.parts.includes('staff') ? '2H_Melee_Idle' : 'Idle'; }

  /** Common timers; returns false once the body can be removed. */
  tick(dt: number): boolean {
    const g = this.g; this.dt = dt; this.dist = g.eyeDist(this); this.lastHit += dt; this.barT -= dt;
    if (this.dead) {
      this.dead += dt; this.wishX = this.wishZ = 0; this.move(dt, this.dist > 60);
      const gone = this.dead - (this.spec.boss ? 5 : 3.2); if (gone > 0) { if (this.fig) this.fig.glow = -Math.min(1, gone / 1.8); if (this.dist < 30 && Math.random() < dt * 14) g.fx.emit(2, this.x, this.y + 0.25, this.z, { v: 0.4, up: 1.2, s: 0.05, life: 0.9, c: [1, 0.35, 0.08], r: 0.5 * this.spec.scale }); }
      this.animate(dt); return gone < 1.9;
    }
    this.stun = Math.max(0, this.stun - dt); this.invuln = Math.max(0, this.invuln - dt); this.poise = Math.max(0, this.poise - dt * 9);
    if (this.voiceT > 0) { this.voiceT = Math.max(0, this.voiceT - dt); if (this.fig) this.fig.jaw = this.voiceT > 0.1 ? Math.abs(Math.sin(g.time * 13.7 + this.id)) * (0.34 + 0.26 * Math.sin(g.time * 5.9 + this.id * 2)) : 0; }
    if (this.down > 0 && (this.down -= dt) <= 0) this.fig?.stopAction(0.3);
    if (this.frozen > 0) { this.frozen -= dt * (1 - g.weather.soak * 0.3); if (Math.random() < dt * 5) g.fx.emit(5, this.x, this.y + 1, this.z, { v: 0.3, s: 0.08, life: 0.6, c: [0.5, 0.8, 1], r: 0.4 }); }
    if (this.burn > 0) { this.burn -= dt * (1 + g.weather.soak * 1.5); g.hurt(this, this.burnDps * dt, this.lastFrom, { dot: true }); if (Math.random() < dt * 12) g.fx.emit(2, this.x, this.y + 1, this.z, { v: 0.5, up: 1.6, s: 0.12, life: 0.5, c: [1, 0.4, 0.06], r: 0.35 }); if (this.dead) return true; }
    if (!this.busy) this.strike(dt);
    return true;
  }
  die() {
    this.dead = 0.001; this.act = null; this.blocking = false; this.burn = 0; this.g.fx.endTrail(this);
    this.fig?.action(Math.random() < 0.6 ? 'Death_A' : 'Death_B', this.spec.scale > 2 ? 0.55 : 1.15, false, 0, 0.1); this.fig?.holdAction();
  }
  dispose() { this.fig?.dispose(); this.beast?.dispose(); }
  static bone = BONE;
}

/** What someone does with their time when nobody is fighting. */
export interface Doing { k: 'stand' | 'walk' | 'perch' | 'talk'; /** Seconds left of it, and seconds spent getting there. */ t: number; late: number; x: number; y: number; z: number; /** Which way to face once there; beyond 9, any. */ yaw: number; who: Walker | null; q: Perch | null; clip: string }
/** Hands and voice while two people talk. */
const TALK = ['Talk1', 'Talk2', 'Talk3'], SEATED: Record<string, string> = { Talk1: 'SitTalk', Talk2: 'SitTalk', Talk3: 'SitTalk', Listen: 'Sit' };
/** How long it takes to sit down, or to lie down. */
const SIT = 0.95, LIE = 1.7;
/** Finds its way on foot, and knows how to spend its time: a seat, a post, a word with somebody. */
export class Walker extends Unit {
  path: Array<[number, number]> | null = null; pathI = 0; pathT = 0; stuck = 0; /** In no hurry: the way bends with the shoulders. */ protected easy = false;
  readonly doing: Doing = { k: 'stand', t: 0, late: 0, x: 0, y: 0, z: 0, yaw: 99, who: null, q: null, clip: '' }; /** How far into a seat or a bed, 0 to 1, and where it stood before. */ private sat = 0; private sx = 0; private sz = 0; private up = false; private talkT = 0;
  /** On one knee; on stage: listens, and speaks when it is their turn. */ kneel = false; cast = false; private sayT = 0;
  /** Their words are being heard. */
  speak(real: number, on: boolean) { this.sayT = on ? 0.7 : this.sayT - real; this.voiceT = 0; }
  /** Stops whatever it was at, on its feet. */
  attendTo() { this.rise(true); this.wishX = this.wishZ = this.vx = this.vz = 0; this.path = this.trip = null; }
  override get still() { return this.sat > 0; }
  protected override get footed() { return super.footed && this.sat <= 0; }
  protected override get calm() { return this.doing.k === 'talk'; }
  /** Walks towards a point, around whatever stands between; true once there. */
  go(x: number, z: number, speed: number, dt: number, near = 0.7, y?: number) {
    const g = this.g; if (!g.beyond) { const Y = y ?? g.ground.y(x, z); if (g.rooms.inside(this, x, Y, z)) { const r = g.rooms.lead(this, x, Y, z, speed, dt, near); if (r !== null) { if (r) this.path = null; return r; } } }
    const dx = x - this.x, dz = z - this.z, d = len(dx, dz); if (d < near) { this.wishX = this.wishZ = 0; this.path = null; return true; }
    let tx = x, tz = z; this.pathT -= dt;
    if (d > 7 || this.path) {
      if (this.pathT <= 0 && g.pathBudget > 0) { this.pathT = 1.6 + Math.random() + (this.dist > 80 ? 2 : 0); if (d > 9 || !g.solids || this.stuck > 0.35) { g.pathBudget--; this.path = g.nav.path(this.x, this.z, x, z, d > 90 ? 1600 : 2600); this.pathI = 0; } else this.path = null; }
      if (this.path && this.path.length) { while (this.pathI < this.path.length - 1 && len(this.path[this.pathI][0] - this.x, this.path[this.pathI][1] - this.z) < 0.65) this.pathI++; const p = this.path[this.pathI]; tx = p[0]; tz = p[1]; }
    }
    const a = Math.atan2(tx - this.x, tz - this.z), v = speed * Math.min(1, 0.35 + d / 2.5); this.face = a; if (this.easy && d > 1.1) this.bend(a, v); else { this.wishX = Math.sin(a) * v; this.wishZ = Math.cos(a) * v; }
    if (this.pace < speed * 0.25 && (!this.easy || Math.abs(angle(a - this.yaw)) < 1)) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { this.stuck = 0.4; this.pathT = 0; const s = a + (Math.random() < 0.5 ? 1.4 : -1.4); this.kx += Math.sin(s) * 3; this.kz += Math.cos(s) * 3; }
    return false;
  }
  /** Nobody at ease walks sideways: the way curves with the body, sharp corners are turned standing, and people keep to their right. */
  private bend(a: number, v: number) {
    const e = Math.min(1.5, Math.abs(angle(a - this.yaw))), s = Math.sin(this.yaw), c = Math.cos(this.yaw); v *= e > 1.35 ? 0 : Math.cos(e); this.wishX = s * v; this.wishZ = c * v; if (this.dist > 45) return;
    let side = 0; const pass = (o: Unit) => { if (o === this || !o.alive || o.hidden || Math.abs(o.y - this.y) > 1.6) return; const d = this.distTo(o); if (d > 2.4) return; const b = angle(this.yawTo(o) - this.yaw); if (Math.abs(b) > 0.95) return; side += (b < -0.12 ? 1 : -1) * (1 - d / 2.4); };
    for (const o of this.g.fighters) pass(o); for (const o of this.g.war.folk) pass(o); if (side) { side = clamp(side, -1, 1) * v * 0.62; this.wishX += c * side; this.wishZ -= s * side; }
  }

  // ---- time of one's own ---------------------------------------------------------------------------
  /** Gives up whatever it was at. */
  quit(): Doing { const D = this.doing, o = D.who; if (D.q?.who === this) D.q.who = null; if (o) { D.who = null; if (o.doing.who === this) { o.doing.who = null; o.doing.t = Math.min(o.doing.t, 0.6 + Math.random()); } } D.q = null; D.k = 'stand'; D.t = Math.min(D.t, 0.5 + Math.random()); D.clip = ''; D.yaw = 99; D.late = 0; return D; }
  /** A walk to somewhere, and some time there. */
  visit(x: number, z: number, t: number, yaw = 99, clip = '', y?: number) { const D = this.quit(); D.k = 'walk'; D.x = x; D.z = z; D.y = y ?? this.g.ground.y(x, z); D.t = t; D.yaw = yaw; D.clip = clip; }
  /** A seat, a bed or a post for as long as it says. */
  occupy(q: Perch, t: number, clip = '') {
    const D = this.quit(), p = this.g.rooms.home(q); D.k = 'perch'; D.q = q; D.t = t; D.clip = clip || (q.k === 'work' ? q.how ?? 'Tinker' : q.k === 'pray' ? 'Kneel' : ''); q.who = this; D.x = q.x; D.y = q.y; D.z = q.z; D.yaw = q.yaw;
    if (q.k === 'seat' || q.k === 'bed') { const o = q.k === 'bed' ? 0 : 0.6, b = p ? this.g.rooms.beside(p, q.x + Math.sin(q.yaw) * o, q.y - 0.44, q.z + Math.cos(q.yaw) * o) : null; if (b) { D.x = b.x; D.y = b.y; D.z = b.z; } else { D.x = q.x + Math.sin(q.yaw) * 0.6; D.z = q.z + Math.cos(q.yaw) * 0.6; D.y = q.y - 0.42; } }
  }
  /** Two people stop to talk. */
  greet(o: Walker, t: number) { const D = this.quit(), E = o.quit(); D.k = E.k = 'talk'; D.who = o; E.who = this; D.t = E.t = t; }
  /** One frame of it; false when the time is up. */
  protected spend(dt: number, speed: number): boolean {
    const D = this.doing, there = D.k === 'stand' || (D.k === 'perch' && this.sat > 0) || (D.k === 'talk' && !!D.who && this.distTo(D.who) < 1.8); this.easy = true; this.hurry = 4; if (there) D.t -= dt; else D.late += len(this.vx, this.vz) > speed * 0.35 ? dt * 0.25 : dt; // a long way takes long: what counts is not getting on
    if (D.t <= 0 || (!there && D.late > 38 + (len(D.x - this.x, D.z - this.z) / speed) * 1.6)) { if (this.sat > 0) { this.up = true; return true; } this.quit(); return false; }
    if (D.k === 'walk') { if (this.go(D.x, D.z, speed, dt, 0.5, D.y)) D.k = 'stand'; }
    else if (D.k === 'stand') { if (D.yaw < 9) this.face = D.yaw; }
    else if (D.k === 'talk') {
      const o = D.who; if (!o || !o.alive || o.doing.who !== this) { this.quit(); return false; } const d = this.distTo(o); if (d > 1.55 && this.id < o.id) this.go(o.x, o.z, speed, dt, 1.3, o.y); else if (d < 0.95) { const a = o.yawTo(this); this.wishX = Math.sin(a) * 0.4; this.wishZ = Math.cos(a) * 0.4; } if (d < 3) this.face = this.yawTo(o); this.eyeOn = o; if (d > 1.8) return true;
      // one speaks, the other listens
      const turn = Math.floor(this.g.time / 4.7 + Math.min(this.id, o.id) * 0.37) % 2 === (this.id < o.id ? 0 : 1); if (turn && D.clip === 'Listen') D.clip = TALK[Math.floor(Math.random() * 3)]; else if (!turn) D.clip = 'Listen'; else if (!D.clip) D.clip = 'Talk1';
    } else if (this.sat <= 0) { const q = D.q!, ok = q.k === 'seat' || q.k === 'bed' ? 0.5 : 0.3; if (this.go(D.x, D.z, speed, dt, ok, D.y)) { this.face = q.yaw; if (Math.abs(angle(this.yaw - q.yaw)) < 0.35) { this.sat = 1e-3; this.up = false; this.sx = this.x; this.sz = this.z; } } }
    return true;
  }
  /** Down into a seat and up again: feet and floor have no say meanwhile. */
  protected ensconce(dt: number) {
    const q = this.doing.q, low = q?.k === 'seat' || q?.k === 'bed'; if (this.sat <= 0) return false; if ((this.doing.t -= dt) <= 0) this.up = true; if (!q || !low) { this.wishX = this.wishZ = 0; if (!q || this.up) { this.sat = 0; this.quit(); return false; } this.sat = 1; const k = damp(5, dt); this.x += (q.x - this.x) * k; this.z += (q.z - this.z) * k; this.vx = this.vz = 0; this.face = q.yaw; this.turn(dt, 4); return true; }
    this.sat = clamp(this.sat + ((this.up ? -1 : 1) * dt) / (q.k === 'bed' ? LIE : SIT), 0, 1); const k = ease(this.sat); this.vx = this.vz = this.wishX = this.wishZ = 0; this.x = this.sx + (q.x - this.sx) * k; this.z = this.sz + (q.z - this.sz) * k; this.yaw += angle(q.yaw - this.yaw) * damp(6, dt); this.spin = 0; if (this.sat <= 0) { this.x = this.sx; this.z = this.sz; this.quit(); return false; } return true;
  }
  /** Already there, when nobody was looking. */
  protected appear() { const D = this.doing, q = D.q; this.x = D.x; this.y = D.y; this.z = D.z; this.vx = this.vz = this.spin = 0; this.trip = null; this.path = null; if (D.yaw < 9) this.yaw = this.face = D.yaw; if (q) { this.sat = 1; this.up = false; this.sx = D.x; this.sz = D.z; this.x = q.x; this.z = q.z; } else D.k = 'stand'; }
  /** Gets to its feet; at once, if it has to. */
  rise(now = false) { if (this.sat <= 0) { this.quit(); return; } this.up = true; if (now) { const low = this.doing.q?.k === 'seat' || this.doing.q?.k === 'bed'; if (low) { this.x = this.sx; this.z = this.sz; } this.sat = 0; this.quit(); } }
  protected override stand(): string { const D = this.doing; if (this.cast) return this.sayT > 0 ? TALK[Math.floor(this.g.time / 5.2 + this.id) % 3] : 'Listen'; if (this.voiceT > 0.4 && this.sat <= 0) return TALK[this.id % 3]; return D.clip && (D.k === 'talk' || D.k === 'stand' || (D.k === 'perch' && this.sat > 0)) ? D.clip : super.stand(); }
  protected override pose(f: Figure, sp: number) {
    const q = this.doing.q; if (this.sat <= 0 || !q || (q.k !== 'seat' && q.k !== 'bed')) { super.pose(f, sp); return; }
    const k = ease(this.sat), S = f.scale, bed = q.k === 'bed'; f.guard = ''; f.hipYaw *= 0.85; f.lean = f.roll = 0; f.play(bed && this.sat > 0.45 ? 'Lie' : this.up && this.sat < 0.5 ? 'Stand' : bed ? 'Sit' : this.voiceT > 0.4 ? 'SitTalk' : (SEATED[this.doing.clip] ?? (this.doing.clip || 'Sit')), bed ? 0.7 : 0.55); f.y = this.y + (q.y - (bed ? 0 : 0.44 * S) - this.y) * k;
  }
  /** Keep elbow room. */
  protected crowd(dt: number) { if (this.still) return; const F = this.g.fighters; for (let i = 0; i < F.length; i++) { const o = F[i]; if (o === this || !o.alive) continue; const dx = this.x - o.x, dz = this.z - o.z, d = len(dx, dz), m = this.spec.r + o.spec.r + 0.22; if (d < m && d > 1e-3 && Math.abs(o.y - this.y) < 1.5) { const k = ((m - d) / d) * Math.min(1, dt * 9) * (o.spec.poise > this.spec.poise * 2 ? 1 : 0.6); const p = SPOT; p.x = this.x + dx * k; p.z = this.z + dz * k; this.g.solids.push(p, this.spec.r, this.y, this.tall); this.x = p.x; this.z = p.z; } } }
  override dispose() { this.quit(); super.dispose(); }
}

/** Soldiers and beasts driven by a small brain that thinks a few times a second. */
export class Mob extends Walker {
  target: Unit | null = null; home: [number, number]; post = false; alert = 0; think = Math.random() * 0.3; cool = 0.6 + Math.random(); count = 0;
  order: Order | null = null; place = ''; squad = 0; selected = false; slot = 0; orbit = Math.random() < 0.5 ? 1 : -1; orbitT = 0; private wander = Math.random() * 6; flee = 0; /** Fear so far, and seconds left of running away. */ nerve = 0; rout = 0; token = false; phase = 0; asleep = false; weak = 0; raid = false; /** Seconds left before it fades away unharmed. */ leave = 0; far = 0; /** In its place beside the hero. */ private set = false; /** Everyday clothes, what is worn over them to work, and which villager this is. */ garb: string[] | null = null; kit = ''; look = 0;
  constructor(g: Game, id: string, side: Side, x: number, z: number, y?: number, level = 1) {
    super(g, SPECS[id], side, x, z, y); this.home = [x, z]; this.level = level; const k = 1 + (level - 1) * 0.24; this.max = this.hp = Math.round(this.spec.hp * k); this.ward = this.wardMax = Math.round(this.max * (this.spec.ward ?? 0)); this.power = (1 + (level - 1) * 0.17) * (side === 1 ? 1.3 : 1); this.yaw = Math.random() * 6.28;
  }
  private hostile(o: Unit) { return o !== this && o.alive && o.side !== this.side && !o.hidden; }

  /** Loudness carries: friends nearby wake up too. */
  rouse(t: Unit | null, r = 25) {
    if (this.asleep) this.asleep = false; const calm = this.alert <= 0; this.alert = 14; if (t && !this.target) this.target = t;
    if (r > 0) for (const m of this.g.mobs) if (m !== this && m.side === this.side && m.alive && m.alert <= 0 && m.distTo(this) < r) { m.alert = 12; m.target ??= t; m.asleep = false; }
    if (calm && r > 0 && t && this.side === 1) this.g.tactics.alarm(this);
  }
  private scout() {
    const g = this.g, wild = this.spec.sight * (this.alert > 0 ? 1.7 : (g.engine.sky.isNight && this.side === 1 ? 0.62 : 1) * g.weather.sight); let best: Unit | null = null, bs = 1e9;
    for (const o of g.fighters) {
      if (!this.hostile(o)) continue; const d = this.distTo(o); let r = wild; if (o === g.hero && this.alert <= 0) r *= g.hero.stealth; if (d > r) continue;
      if (this.alert <= 0 && d > 5 && Math.abs(angle(this.yawTo(o) - this.yaw)) > 1.35 && d > r * 0.35) continue;
      let s = d + (o === this.target ? -4 : 0) + (o === g.hero && this.side === 1 ? -3 : 0) + Math.abs(o.y - this.y) * (this.spec.ranged ? 0.2 : 2.4);
      if (this.side === 0 && (o as Mob).asleep) continue; if (s < bs) { if (this.alert <= 0 && !g.clear(this, o)) s += 30; if (s < bs) { bs = s; best = o; } }
    }
    if (best && (bs < 1e8)) { if (this.alert <= 0 && bs > wild) return; if (this.alert <= 0 && this.side === 1) { this.rouse(best); if (this.dist < 45 && !this.beast) g.audio.bark(this, g.beyond ? 'cold' : 'spot'); } this.target = best; this.alert = Math.max(this.alert, 10); }
    else if (this.alert <= 0) this.target = null;
  }
  update(dt: number): boolean {
    if (!this.tick(dt)) return false; if (this.dead) return true;
    if (this.leave > 0) { this.leave -= dt; this.wishX = this.wishZ = 0; this.act = null; this.move(dt); if (this.fig) this.fig.glow = -clamp(1 - this.leave, 0, 1); this.animate(dt); return this.leave > 0; }
    const g = this.g; this.cool -= dt; this.alert -= dt; this.orbitT -= dt; this.weak -= dt; this.flee -= dt;
    if (!this.busy && !this.act) { this.wishX = this.wishZ = 0; this.hurry = 7; this.easy = false; if ((this.think -= dt) <= 0) { this.think = 0.22 + Math.random() * 0.16 + (this.dist > 70 ? 0.4 : 0); if (!this.asleep) this.scout(); } if (!this.asleep && !this.breach()) this.decide(dt); } else { this.wishX *= 0.2; this.wishZ *= 0.2; if (this.act && this.target && this.act.t < this.act.at - 0.14) this.face = this.yawTo(this.target); else if (this.act) this.face = null; }
    if (this.still && (this.busy || this.alert > 0 || this.act)) this.rise(true); if (this.ensconce(dt)) { this.animate(dt); return true; }
    this.crowd(dt); this.turn(dt, this.act ? 5 : this.easy ? 3.2 : 9); if (!this.post) this.move(dt, this.dist > 90); else if (g.solids.floor(this.x, this.z, this.y) < this.y - 1) { this.post = false; this.grounded = false; }
    if (this.asleep) { this.fig!.play('Sit_Floor_Idle', 0); this.fig!.x = this.x; this.fig!.y = this.y; this.fig!.z = this.z; this.fig!.yaw = this.yaw; const v = g.sees(this.x, this.y + 2, this.z, 5); this.fig!.update(0, this.dist, v, g.time); if (v) this.fig!.submit(this.dist > 40 ? 2 : this.dist > 12 ? 1 : 0, this.dist > 9); return true; }
    if (this.spec.boss) this.boss(); this.animate(dt); return true;
  }
  /** Hacks at a defence that bars the way. */
  private breach(): boolean {
    const g = this.g; if (this.side !== 1 || this.cool > 0 || !g.works.list.length || this.spec.ranged || this.alert <= 0 && !this.raid || (this.target && this.distTo(this.target) < 2.4)) return false; if (len(this.vx, this.vz) > 1.4) return false;
    const s = this.spec.swings.find((q) => !q.kind); if (!s || !g.works.blocker(this.x, this.z, this.yaw, this.spec.r + 1.5)) return false; this.swing(s, this.power); this.face = this.yaw; this.cool = 1 + Math.random() * 0.8; return true;
  }
  protected override crowd(dt: number) { if (!this.post) super.crowd(dt); }

  private decide(dt: number) {
    const g = this.g, sp = this.spec, t = this.target && this.hostile(this.target) ? this.target : null, slow = this.weak > 0 ? 0.6 : 1, run = sp.run * slow * (this.elite === 'veloz' ? 1.35 : 1) * (this.side === 0 && g.hero.cry > 0 ? 1.12 : 1);
    this.blocking = false; if (!t) this.target = null;
    if (this.side === 0) { // the legion obeys first, then fights what comes close
      const o = this.order ?? { kind: 'follow' }, crew = g.war.crew; let hx = this.x, hz = this.z, hy: number | undefined, leash = 13;
      if (sp.id === 'peasant' && t && this.distTo(t) < 13) { const p = crew.haven(this), d = this.distTo(t); if (this.dist < 45) g.audio.bark(this, 'flee'); if (d < 1.9 && this.cool <= 0) { this.face = this.yawTo(t); this.swing(sp.swings[0], this.power); this.cool = 1.6; return; } this.go(p.x, p.z, run, dt, 2.4); return; }
      if (o.kind === 'gather') { if (t && sp.id !== 'peasant' && this.distTo(t) < leash + (sp.ranged ? 18 : 0)) { crew.wear(this, null); this.fight(t, run, dt); } else crew.work(this, o, dt, run); return; }
      crew.wear(this, null);
      if (o.kind === 'follow') { const s = g.war.slot(this); hx = s[0]; hz = s[1]; hy = s[2]; } else if (o.kind === 'hold' || o.kind === 'attack') { hx = o.x; hz = o.z; if (o.kind === 'attack') leash = 34; }
      const far = len(hx - this.x, hz - this.z);
      if (o.kind === 'follow' && far > 95) { const a = g.hero.yaw + Math.PI + (Math.random() - 0.5); const x = g.hero.x + Math.sin(a) * 16, z = g.hero.z + Math.cos(a) * 16; if (!g.sees(x, g.ground.y(x, z) + 1, z, 2) && g.nav.open(x, z)) { this.x = x; this.z = z; this.y = g.solids.floor(x, z, g.hero.y + 3); this.path = null; } }
      if (t && sp.id !== 'peasant' && len(t.x - hx, t.z - hz) < leash + (sp.ranged ? 22 : 0) && (far < leash * 1.5 || this.distTo(t) < 4)) { this.fight(t, run, dt); return; }
      const hv = len(g.hero.vx, g.hero.vz); if (!this.go(hx, hz, far > 9 ? Math.max(run, Math.min(hv * 1.08, 14)) : far > 2.5 ? Math.max(2.4, Math.min(run, hv + 0.6)) : 1.5, dt, this.set && hv < 1 ? 1.9 : 0.9, hy)) { this.set = false; return; } this.set = true; const to = o.kind === 'hold' && o.yaw !== undefined ? o.yaw : g.hero.yaw + ((this.id % 5) - 2) * 0.17; this.easy = hv < 2; if (hv > 1.2 || Math.abs(angle(to - this.yaw)) > 0.95) this.face = to; return;
    }
    if (this.post) { if (t) this.fight(t, 0, dt); return; } if (this.side === 1 && g.tactics.lead(this, run, dt)) return;
    if (t && this.alert > 0) { const lost = this.raid ? 400 : 85; if (len(this.x - this.home[0], this.z - this.home[1]) > lost && this.distTo(t) > 12) { this.alert = 0; this.target = null; return; } this.fight(t, run, dt); return; }
    if (this.order?.kind === 'march') { const p = this.order.path[Math.min(this.order.i, this.order.path.length - 1)]; if (this.go(p[0], p[1], run * 0.72, dt, 3) && this.order.i < this.order.path.length - 1) this.order.i++; this.home = [this.x, this.z]; return; }
    const hd = len(this.home[0] - this.x, this.home[1] - this.z); if (hd > (this.beast ? 9 : 17) && !this.still) { this.quit(); this.go(this.home[0], this.home[1], hd > 25 ? run : sp.walk, dt, 2); return; } if (this.fig) { if (!this.spend(dt, sp.walk)) this.loaf(); return; }
    // animals stroll around their lair
    this.wander -= dt; if (this.wander < 0) { this.wander = 5 + Math.random() * 9; const a = Math.random() * 6.28, r = 2 + Math.random() * 5, x = this.home[0] + Math.sin(a) * r, z = this.home[1] + Math.cos(a) * r; this.path = g.nav.open(x, z) ? [[x, z]] : null; this.pathI = 0; }
    if (this.path && this.path.length && this.wander > 1.5) { const p = this.path[this.path.length - 1]; const a = Math.atan2(p[0] - this.x, p[1] - this.z); if (len(p[0] - this.x, p[1] - this.z) > 0.6) { this.wishX = Math.sin(a) * sp.walk; this.wishZ = Math.cos(a) * sp.walk; this.face = a; } }
  }

  /** Something to do between one round and the next: the fire, a seat, a word with a comrade, a look over the wall. */
  private loaf() {
    const g = this.g, [hx, hz] = this.home, r = Math.random(), night = g.engine.sky.isNight; if (this.dist > 90) { this.doing.t = 6 + r * 6; return; }
    if (!night && r > 0.9 && this.spec.parts.some((p) => p === 'sword' || p === 'axe')) { const q = g.rooms.yard.find((o) => !o.who && o.how === 'Strike' && len(o.x - hx, o.z - hz) < 16); if (q) { this.occupy(q, 16 + Math.random() * 20); return; } }
    if (r < (night ? 0.45 : 0.24)) { let b: Perch | null = null, s = 16; for (const q of g.rooms.yard) if (!q.who && (q.k === 'seat' || q.k === 'stand')) { const d = len(q.x - hx, q.z - hz) + Math.random() * 5; if (d < s && Math.abs(q.y - this.y) < 2) { s = d; b = q; } } if (b) { this.occupy(b, 18 + Math.random() * 30, b.k === 'stand' ? 'Warm' : ''); return; } }
    if (r < 0.62) { const o = g.mobs.find((m) => m !== this && m.side === this.side && m.fig && m.alive && !m.post && !m.order && m.alert <= 0 && !m.asleep && m.doing.k !== 'talk' && !m.still && m.distTo(this) < 11 && len(m.x - hx, m.z - hz) < 15); if (o) { this.greet(o, 9 + Math.random() * 16); return; } }
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, d = 3 + Math.random() * 8, x = hx + Math.sin(a) * d, z = hz + Math.cos(a) * d; if (!g.nav.open(x, z)) continue; this.visit(x, z, 5 + Math.random() * 12, a + (Math.random() - 0.5) * 1.2); return; } this.doing.t = 5;
  }

  private fight(t: Unit, run: number, dt: number) {
    const g = this.g, sp = this.spec, d = this.distTo(t), gap = d - t.spec.r, a = this.yawTo(t); this.face = a; this.alert = Math.max(this.alert, 6);
    // a focus pointed this way: shields go up, the rest stop running in a straight line
    const foe = this.side === 1 && t === g.hero && !sp.boss, gun = foe && !!g.hero.arms.cur, hot = gun && g.hero.aiming > 0.5 && g.hero.aimUnit === this && gap > 4;
    // wounded rabble backs off
    if (!sp.boss && this.side === 1 && !this.elite && this.hp < this.max * 0.24 && this.flee < -9 && !this.post && Math.random() < 0.02) this.flee = 3;
    if (this.flee > 0 && d < 16) { this.wishX = -Math.sin(a) * run; this.wishZ = -Math.cos(a) * run; this.face = a + Math.PI; return; }
    // on another floor: the way there goes through doors and stairs, not through the ceiling
    if (!sp.boss && !this.post && Math.abs(t.y - this.y) > 1.7 && g.rooms.inside(this, t.x, t.y, t.z) && !(sp.ranged && g.clear(this, t))) { this.go(t.x, t.z, run, dt, 0.4, t.y); return; }
    const ready = sp.swings.map((s, i) => ({ s, i })).filter(({ s }) => (s.every ? (this.count + 1) % s.every === 0 : true) && gap >= (s.min ?? 0) && gap <= (s.max ?? 1e9) && (s.kind ? gap < s.reach : gap < s.reach + (s.aoe ?? 0) * 0.4 + (s.lunge ?? 0) * 0.35));
    const vert = Math.abs(t.y - this.y) < 1.9 + sp.scale * 0.6, los = sp.ranged || sp.boss ? g.clear(this, t) : true, haste = this.elite === 'veloz' ? 0.6 : 1;
    if (this.cool <= 0 && ready.length) {
      const pick = ready[ready.length - 1].s, meleeOk = !pick.kind && vert, farOk = pick.kind && los;
      if ((meleeOk || farOk) && (pick.kind || g.claim(this, t))) {
        if (pick.kind === 'heal') { const w = g.mobs.find((m) => m.side === this.side && m.alive && m !== this && m.hp < m.max * 0.7 && m.distTo(this) < 16); if (!w) { this.count++; return; } }
        this.count++; const aim: [number, number, number] | undefined = pick.kind === 'arrow' || pick.kind === 'bolt' || pick.kind === 'rock' ? [t.x, t.y + t.tall * 0.62, t.z] : undefined; if (pick.laser) g.audio.at('mira', this.x, this.y + 1.6, this.z, 0.7);
        this.yaw = this.beast ? this.yaw : this.yaw + angle(a - this.yaw) * 0.5; this.swing(pick, this.power * (this.elite === 'feroz' ? 1.4 : 1) * (this.side === 0 ? g.war.might() : 1), aim);
        if (this.side === 1 && t === g.hero && (pick.heavy || pick.aoe)) g.warn(this, pick);
        this.cool = ((pick.kind ? 1.7 : 1) + Math.random() * 0.9 + (this.side === 0 ? 0.1 : 0.2)) * haste * (sp.boss ? 0.75 : 1); this.orbitT = 0; return;
      }
    }
    if (this.post) return;
    if (sp.ranged) {
      if (gap < 7) { this.wishX = -Math.sin(a) * run * 0.75; this.wishZ = -Math.cos(a) * run * 0.75; } else if (foe && los && !sp.boss && gap < 32 && this.cover(t, a, run, dt)) return; else if (!los || gap > 30) this.go(t.x, t.z, run, dt, this.room || t.room ? 2.5 : 6, t.y); else { if (this.orbitT <= 0) { this.orbitT = 1.6 + Math.random() * 2; this.orbit = Math.random() < 0.4 ? 0 : Math.random() < 0.5 ? 1 : -1; } const v = hot ? run * 0.8 : 1.4; if (hot && !this.orbit) this.orbit = 1; this.wishX = Math.cos(a) * this.orbit * v; this.wishZ = -Math.sin(a) * this.orbit * v; } return;
    }
    const want = Math.max(...sp.swings.filter((s) => !s.kind).map((s) => s.reach + (s.aoe ?? 0) * 0.25)) * 0.8;
    // without a turn to strike, circle and look for the flank
    if (this.side !== 0 && t === g.hero && !sp.boss && !g.canClaim(this) && gap < 6.5) {
      if (this.orbitT <= 0) { this.orbitT = 1.2 + Math.random() * 1.8; const back = angle(this.yawTo(t) + Math.PI - t.yaw); this.orbit = Math.random() < 0.75 ? (back > 0 ? -1 : 1) : -this.orbit; }
      const r = this.beast ? 4.6 : 3.4, pull = clamp(gap - r, -1, 1), v = this.beast ? 4.2 : 1.9; this.wishX = Math.cos(a) * this.orbit * v + Math.sin(a) * pull * v; this.wishZ = -Math.sin(a) * this.orbit * v + Math.cos(a) * pull * v; this.blocking = !!sp.shield; if (this.beast) this.face = Math.atan2(this.wishX, this.wishZ); return;
    }
    // wolves bite and slip away before the answer comes
    if (this.beast && foe && this.cool > 0.55 && gap < 5.5) { this.wishX = -Math.sin(a) * run * 0.6 + Math.cos(a) * this.orbit * run * 0.4; this.wishZ = -Math.cos(a) * run * 0.6 - Math.sin(a) * this.orbit * run * 0.4; this.face = Math.atan2(this.wishX, this.wishZ); return; }
    if (gap > want) { const wall = gun && !!sp.shield && gap < 32, wing = foe && !wall && gap > 7 && this.id % 3 === 0 ? Math.min(8, gap * 0.5) * (this.id % 2 ? 1 : -1) : 0; if (wall) run *= 0.72; if (gap > 6 || this.stuck > 0.3 || this.room || this.room !== t.room || Math.abs(t.y - this.y) > 1.2) this.go(t.x + Math.cos(a) * wing, t.z - Math.sin(a) * wing, run, dt, 0.4, t.y); else { this.wishX = Math.sin(a) * run * 0.8; this.wishZ = Math.cos(a) * run * 0.8; } if (len(this.vx, this.vz) < 0.5) this.stuck += dt; this.blocking = !!sp.shield && gap < (wall ? 32 : 9) && gap > 2.5; if (hot && !sp.shield) this.weave(a, run); else if (wall) this.face = a; } else if (this.cool > 0.45) { this.wishX = -Math.sin(a) * 0.9 + Math.cos(a) * this.orbit * 0.7; this.wishZ = -Math.cos(a) * 0.9 - Math.sin(a) * this.orbit * 0.7; this.blocking = !!sp.shield; }
  }
  /** Side to side while closing in, each at its own pace. */
  private weave(a: number, run: number) { const s = Math.sin(this.g.time * (3.1 + (this.id % 5) * 0.32) + this.id * 2.1) > 0 ? 0.8 : -0.8, x = this.wishX * 0.7 + Math.cos(a) * s * run, z = this.wishZ * 0.7 - Math.sin(a) * s * run, l = run / Math.max(1, len(x, z)); this.wishX = x * l; this.wishZ = z * l; }
  /** Bows and staffs look for a shield to stand behind. */
  private cover(t: Unit, a: number, run: number, dt: number) { const w = this.g.tactics.wall(this, t); if (!w) return false; const b = w.yawTo(t), s = ((this.id % 3) - 1) * 1.3, x = w.x - Math.sin(b) * 3 + Math.cos(b) * s, z = w.z - Math.cos(b) * 3 - Math.sin(b) * s, d = len(x - this.x, z - this.z); if (d > 1.4) this.go(x, z, d > 5 ? run : run * 0.6, dt, 1); else this.wishX = this.wishZ = 0; this.face = a; return true; }
  private boss() { const k = this.hp / this.max; if (k < 0.66 && this.phase === 0) { this.phase = 1; this.power *= 1.15; this.g.phase(this, 1); } else if (k < 0.33 && this.phase === 1) { this.phase = 2; this.power *= 1.2; this.g.phase(this, 2); } }
  protected override get tense() { return this.spec.id !== 'peasant' && this.spec.id !== 'dummy' && ((this.alert > 0 && !!this.target) || this.raid); }
  protected override pose(f: Figure, sp: number) { super.pose(f, sp); if (this.spec.ranged && this.alert > 0 && sp < 0.4 && f.parts.includes('bow')) f.play('2H_Ranged_Aiming', 0.25); }
}
