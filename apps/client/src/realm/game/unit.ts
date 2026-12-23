import { BONE, Figure } from '../gfx/figure.js';
import { Beast } from '../gfx/beast.js';
import type { Gather } from './crew.js';
import type { Game } from './game.js';
import { SPECS, type Side, type Spec, type Swing } from './defs.js';
import { len } from '../world/metric.js';

export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export type Order = { kind: 'follow' } | { kind: 'hold'; x: number; z: number; yaw?: number } | { kind: 'attack'; x: number; z: number } | { kind: 'march'; path: Array<[number, number]>; i: number } | Gather;
let ids = 1;

const SPOT = { x: 0, z: 0 };
/** Shared body: motion, collisions, wounds and the timeline of a blow. */
export class Unit {
  readonly id = ids++;
  x: number; y: number; z: number; yaw = 0;
  vx = 0; vz = 0; vy = 0; kx = 0; kz = 0;
  grounded = true;
  hp: number; max: number; level = 1; power = 1;
  fig: Figure | null = null; beast: Beast | null = null;
  ward = 0; wardMax = 0; dead = 0; stun = 0; down = 0; frozen = 0; burn = 0; burnDps = 0; poise = 0; invuln = 0; hidden = false; /** Ground covered since the last footfall. */ tread = 0;
  blocking = false; parry = 0;
  act: { s: Swing; t: number; at: number; end: number; hit: Set<Unit>; fired: boolean; aim?: [number, number, number]; mult: number; crit?: boolean } | null = null;
  dist = 0; lastHit = 9; lastFrom: Unit | null = null; barT = 0; elite = ''; name: string; title = '';
  wishX = 0; wishZ = 0; face: number | null = null; hurry = 7;
  protected stepPh = 0;

  constructor(readonly g: Game, readonly spec: Spec, readonly side: Side, x: number, z: number, y?: number) {
    this.x = x; this.z = z; this.y = y ?? g.solids.floor(x, z, 1e4, 0) ?? 0; if (y === undefined) this.y = g.ground.y(x, z);
    this.name = spec.name; this.hp = this.max = spec.hp;
    if (spec.beast) { this.beast = new Beast(g.engine.cast, spec.beast, spec.tint); this.beast.scale = spec.scale; } else { this.fig = new Figure(g.engine.cast, [...spec.parts], spec.tint); this.fig.scale = spec.scale; }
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
    const L = f.parts.includes('spear') ? 1.5 : f.parts.includes('maul') ? 1.15 : f.parts.includes('staff') ? 1.1 : f.parts.includes('sword') ? 0.98 : f.parts.includes('axe') ? 0.68 : 0; if (!L) return;
    this.g.tip(f, 'R', 0.25, a); this.g.tip(f, 'R', L, b); this.g.fx.trail(this, a.x, a.y, a.z, b.x, b.y, b.z, c);
    if (two) { this.g.tip(f, 'L', 0.2, a); this.g.tip(f, 'L', L, b); this.g.fx.trail(f, a.x, a.y, a.z, b.x, b.y, b.z, c); }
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
      const p = { x: this.x + mx * dt, z: this.z + mz * dt };
      if (g.beyond ? sp < 8 && !this.onDeck(p) : g.ground.y(p.x, p.z) < -0.95 && !this.onDeck(p)) {
        if (g.beyond) { if (this.onDeck({ x: p.x, z: this.z })) p.z = this.z; else if (this.onDeck({ x: this.x, z: p.z })) p.x = this.x; else { p.x = this.x; p.z = this.z; } } else // chest-deep water stops everyone
        if (g.ground.y(p.x, this.z) >= -0.95) p.z = this.z; else if (g.ground.y(this.x, p.z) >= -0.95) p.x = this.x; else { p.x = this.x; p.z = this.z; }
      }
      if (!simple) { g.solids.push(p, this.spec.r, this.y, this.tall); g.trunks(p, this.spec.r, this.y); }
      this.x = p.x; this.z = p.z;
    }
    const f = g.solids.floor(this.x, this.z, this.y);
    if (this.grounded) { if (this.y - f > 0.6) { this.grounded = false; this.vy = 0; } else this.y += (f - this.y) * Math.min(1, dt * 18); }
    else { this.vy -= 19 * dt; this.y += this.vy * dt; if (this.y <= f) { this.y = f; const v = -this.vy; this.vy = 0; this.grounded = true; this.landed(v); } }
  }
  private onDeck(p: { x: number; z: number }) { return this.g.solids.floor(p.x, p.z, this.y) > 0.3; }
  protected landed(v: number) { if (v > 13) this.g.hurt(this, (v - 13) * 9, null, {}); }

  protected turn(dt: number, rate = 11) { if (this.face === null || this.busy) return; this.yaw += angle(this.face - this.yaw) * (1 - Math.exp(-rate * dt)); }

  protected animate(dt: number) {
    const g = this.g, vis = (g.sees(this.x, this.y + 1, this.z, 2 * this.spec.scale) || this.dist < 6) && !(this.side === 0 && this !== (g.hero as Unit) && this.dist < 1.5), sp = len(this.vx, this.vz);
    if (this.beast) {
      const b = this.beast; b.x = this.x; b.z = this.z; b.y = this.y; b.turn = clamp(angle(this.yaw - b.yaw) * 4, -1, 1); b.yaw = this.yaw; b.speed = this.dead || this.frozen ? 0 : sp; b.dead = this.dead ? Math.min(1, this.dead * 3) : 0; const [gx, gz] = g.ground.gradient(this.x, this.z); b.slope += (-Math.atan(gx * Math.sin(this.yaw) + gz * Math.cos(this.yaw)) - b.slope) * Math.min(1, dt * 8); b.blood = clamp(1 - this.hp / this.max, 0, 1) * 0.8;
      b.update(this.frozen > 0 ? 0 : dt, vis); if (vis && !this.hidden) b.submit(this.dist > 24); return;
    }
    const f = this.fig!; f.x = this.x; f.y = this.y; f.z = this.z; f.yaw = this.yaw; f.blood = clamp(1 - this.hp / this.max, 0, 1);
    if (!this.dead) this.pose(f, sp); f.floor = vis && this.dist < 14 * this.spec.scale && this.footed ? g.sole : null;
    f.update(this.frozen > 0 ? 0 : dt, this.dist, vis, g.time);
    if (vis && !this.hidden) f.submit(this.dist > (this.spec.scale > 2 ? 60 : 22), this.dist > 9 * this.spec.scale);
  }
  protected pose(f: Figure, sp: number) {
    if (this.wardMax && this.ward > 0) f.glow = 0.7; else if (this.wardMax) f.glow = 0; if (this.down > 0) return;
    if (!this.grounded) { f.play('Jump_Idle', 0.12); return; }
    const s = this.spec.scale, v = sp / s, a = angle(Math.atan2(this.vx, this.vz) - this.yaw);
    if (v < 0.25) f.play(this.blocking ? 'Blocking' : this.idle(), 0.2);
    else if (Math.abs(a) > 2.2) f.play('Walking_Backwards', 0.18, clamp(v / 1.5, 0.7, 2.4));
    else if (v < 2.4) f.play('Walking_A', 0.2, clamp(v / 1.45, 0.6, 1.8)); else if (Math.abs(a) > 0.95 && v < 5.4) f.play(a > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right', 0.16, v / 4.2); else f.play('Running_A', 0.16, clamp(v / 4.7, 0.7, 1.6));
  }
  protected idle(): string { return this.spec.parts.includes('maul') || this.spec.parts.includes('spear') || this.spec.parts.includes('staff') ? '2H_Melee_Idle' : 'Idle'; }

  /** Common timers; returns false once the body can be removed. */
  tick(dt: number): boolean {
    const g = this.g; this.dist = g.eyeDist(this); this.lastHit += dt; this.barT -= dt;
    if (this.dead) {
      this.dead += dt; this.wishX = this.wishZ = 0; this.move(dt, this.dist > 60);
      const gone = this.dead - (this.spec.boss ? 5 : 3.2); if (gone > 0) { if (this.fig) this.fig.glow = -Math.min(1, gone / 1.8); if (this.dist < 30 && Math.random() < dt * 14) g.fx.emit(2, this.x, this.y + 0.25, this.z, { v: 0.4, up: 1.2, s: 0.05, life: 0.9, c: [1, 0.35, 0.08], r: 0.5 * this.spec.scale }); }
      this.animate(dt); return gone < 1.9;
    }
    this.stun = Math.max(0, this.stun - dt); this.invuln = Math.max(0, this.invuln - dt); this.poise = Math.max(0, this.poise - dt * 9);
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

/** Soldiers and beasts driven by a small brain that thinks a few times a second. */
export class Mob extends Unit {
  target: Unit | null = null; home: [number, number]; post = false; alert = 0; think = Math.random() * 0.3; cool = 0.6 + Math.random(); count = 0;
  order: Order | null = null; place = ''; squad = 0; selected = false; slot = 0; orbit = Math.random() < 0.5 ? 1 : -1; orbitT = 0; path: Array<[number, number]> | null = null; pathI = 0; pathT = 0; wander = Math.random() * 6; flee = 0; /** Fear so far, and seconds left of running away. */ nerve = 0; rout = 0; token = false; stuck = 0; phase = 0; asleep = false; weak = 0; raid = false; /** Seconds left before it fades away unharmed. */ leave = 0; far = 0; /** Everyday clothes, what is worn over them to work, and which villager this is. */ garb: string[] | null = null; kit = ''; look = 0;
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
  /** Walks towards a point, around whatever stands between; true once there. */
  go(x: number, z: number, speed: number, dt: number, near = 0.7) {
    const g = this.g, dx = x - this.x, dz = z - this.z, d = len(dx, dz); if (d < near) { this.wishX = this.wishZ = 0; this.path = null; return true; }
    let tx = x, tz = z; this.pathT -= dt;
    if (d > 7 || this.path) {
      if (this.pathT <= 0 && g.pathBudget > 0) { this.pathT = 1.6 + Math.random() + (this.dist > 80 ? 2 : 0); if (d > 9 || !g.solids || this.stuck > 0.35) { g.pathBudget--; this.path = g.nav.path(this.x, this.z, x, z, d > 90 ? 1600 : 2600); this.pathI = 0; } else this.path = null; }
      if (this.path && this.path.length) { while (this.pathI < this.path.length - 1 && len(this.path[this.pathI][0] - this.x, this.path[this.pathI][1] - this.z) < 1.5) this.pathI++; const p = this.path[this.pathI]; tx = p[0]; tz = p[1]; }
    }
    const a = Math.atan2(tx - this.x, tz - this.z), slow = Math.min(1, 0.35 + d / 2.5); this.wishX = Math.sin(a) * speed * slow; this.wishZ = Math.cos(a) * speed * slow; this.face = a;
    if (len(this.vx, this.vz) < speed * 0.25) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > 1.2) { this.stuck = 0.4; this.pathT = 0; const s = a + (Math.random() < 0.5 ? 1.4 : -1.4); this.kx += Math.sin(s) * 3; this.kz += Math.cos(s) * 3; }
    return false;
  }

  update(dt: number): boolean {
    if (!this.tick(dt)) return false; if (this.dead) return true;
    if (this.leave > 0) { this.leave -= dt; this.wishX = this.wishZ = 0; this.act = null; this.move(dt); if (this.fig) this.fig.glow = -clamp(1 - this.leave, 0, 1); this.animate(dt); return this.leave > 0; }
    const g = this.g; this.cool -= dt; this.alert -= dt; this.orbitT -= dt; this.weak -= dt; this.flee -= dt;
    if (!this.busy && !this.act) { this.wishX = this.wishZ = 0; this.hurry = 7; if ((this.think -= dt) <= 0) { this.think = 0.22 + Math.random() * 0.16 + (this.dist > 70 ? 0.4 : 0); if (!this.asleep) this.scout(); } if (!this.asleep && !this.breach()) this.decide(dt); } else { this.wishX *= 0.2; this.wishZ *= 0.2; if (this.act && this.target && this.act.t < this.act.at - 0.14) this.face = this.yawTo(this.target); else if (this.act) this.face = null; }
    this.crowd(dt); this.turn(dt, this.act ? 5 : 9); if (!this.post) this.move(dt, this.dist > 90); else if (g.solids.floor(this.x, this.z, this.y) < this.y - 1) { this.post = false; this.grounded = false; }
    if (this.asleep) { this.fig!.play('Sit_Floor_Idle', 0); this.fig!.x = this.x; this.fig!.y = this.y; this.fig!.z = this.z; this.fig!.yaw = this.yaw; const v = g.sees(this.x, this.y + 2, this.z, 5); this.fig!.update(0, this.dist, v, g.time); if (v) this.fig!.submit(this.dist > 60, this.dist > 9); return true; }
    if (this.spec.boss) this.boss(); this.animate(dt); return true;
  }
  /** Hacks at a defence that bars the way. */
  private breach(): boolean {
    const g = this.g; if (this.side !== 1 || this.cool > 0 || !g.works.list.length || this.spec.ranged || this.alert <= 0 && !this.raid || (this.target && this.distTo(this.target) < 2.4)) return false; if (len(this.vx, this.vz) > 1.4) return false;
    const s = this.spec.swings.find((q) => !q.kind); if (!s || !g.works.blocker(this.x, this.z, this.yaw, this.spec.r + 1.5)) return false; this.swing(s, this.power); this.face = this.yaw; this.cool = 1 + Math.random() * 0.8; return true;
  }
  /** Keep elbow room. */
  private crowd(dt: number) { if (this.post) return; const F = this.g.fighters; for (let i = 0; i < F.length; i++) { const o = F[i]; if (o === this || !o.alive) continue; const dx = this.x - o.x, dz = this.z - o.z, d = len(dx, dz), m = this.spec.r + o.spec.r + 0.22; if (d < m && d > 1e-3 && Math.abs(o.y - this.y) < 1.5) { const k = ((m - d) / d) * Math.min(1, dt * 9) * (o.spec.poise > this.spec.poise * 2 ? 1 : 0.6); const p = SPOT; p.x = this.x + dx * k; p.z = this.z + dz * k; this.g.solids.push(p, this.spec.r, this.y, this.tall); this.x = p.x; this.z = p.z; } } }

  private decide(dt: number) {
    const g = this.g, sp = this.spec, t = this.target && this.hostile(this.target) ? this.target : null, slow = this.weak > 0 ? 0.6 : 1, run = sp.run * slow * (this.elite === 'veloz' ? 1.35 : 1) * (this.side === 0 && g.hero.cry > 0 ? 1.12 : 1);
    this.blocking = false; if (!t) this.target = null;
    if (this.side === 0) { // the legion obeys first, then fights what comes close
      const o = this.order ?? { kind: 'follow' }, crew = g.war.crew; let hx = this.x, hz = this.z, leash = 13;
      if (sp.id === 'peasant' && t && this.distTo(t) < 13) { const p = crew.haven(this), d = this.distTo(t); if (this.dist < 45) g.audio.bark(this, 'flee'); if (d < 1.9 && this.cool <= 0) { this.face = this.yawTo(t); this.swing(sp.swings[0], this.power); this.cool = 1.6; return; } this.go(p.x, p.z, run, dt, 2.4); return; }
      if (o.kind === 'gather') { if (t && sp.id !== 'peasant' && this.distTo(t) < leash + (sp.ranged ? 18 : 0)) { crew.wear(this, null); this.fight(t, run, dt); } else crew.work(this, o, dt, run); return; }
      crew.wear(this, null);
      if (o.kind === 'follow') { const s = g.war.slot(this); hx = s[0]; hz = s[1]; } else if (o.kind === 'hold' || o.kind === 'attack') { hx = o.x; hz = o.z; if (o.kind === 'attack') leash = 34; }
      const far = len(hx - this.x, hz - this.z);
      if (o.kind === 'follow' && far > 95) { const a = g.hero.yaw + Math.PI + (Math.random() - 0.5); const x = g.hero.x + Math.sin(a) * 16, z = g.hero.z + Math.cos(a) * 16; if (!g.sees(x, g.ground.y(x, z) + 1, z, 2) && g.nav.open(x, z)) { this.x = x; this.z = z; this.y = g.solids.floor(x, z, g.hero.y + 3); this.path = null; } }
      if (t && sp.id !== 'peasant' && len(t.x - hx, t.z - hz) < leash + (sp.ranged ? 22 : 0) && (far < leash * 1.5 || this.distTo(t) < 4)) { this.fight(t, run, dt); return; }
      const hv = len(g.hero.vx, g.hero.vz); if (!this.go(hx, hz, far > 9 ? Math.max(run, Math.min(hv * 1.08, 14)) : far > 2.5 ? Math.max(2.4, Math.min(run, hv + 0.6)) : 1.5, dt, 0.9)) return; this.face = o.kind === 'hold' && o.yaw !== undefined ? o.yaw : g.hero.yaw; return;
    }
    if (this.post) { if (t) this.fight(t, 0, dt); return; } if (this.side === 1 && g.tactics.lead(this, run, dt)) return;
    if (t && this.alert > 0) { const lost = this.raid ? 400 : 85; if (len(this.x - this.home[0], this.z - this.home[1]) > lost && this.distTo(t) > 12) { this.alert = 0; this.target = null; return; } this.fight(t, run, dt); return; }
    if (this.order?.kind === 'march') { const p = this.order.path[Math.min(this.order.i, this.order.path.length - 1)]; if (this.go(p[0], p[1], run * 0.72, dt, 3) && this.order.i < this.order.path.length - 1) this.order.i++; this.home = [this.x, this.z]; return; }
    // idle life: stroll around the post
    const hd = len(this.home[0] - this.x, this.home[1] - this.z); if (hd > 9) { this.go(this.home[0], this.home[1], hd > 25 ? run : sp.walk, dt, 2); return; }
    this.wander -= dt; if (this.wander < 0) { this.wander = 5 + Math.random() * 9; const a = Math.random() * 6.28, r = 2 + Math.random() * 5, x = this.home[0] + Math.sin(a) * r, z = this.home[1] + Math.cos(a) * r; this.path = g.nav.open(x, z) ? [[x, z]] : null; this.pathI = 0; }
    if (this.path && this.path.length && this.wander > 1.5) { const p = this.path[this.path.length - 1]; const a = Math.atan2(p[0] - this.x, p[1] - this.z); if (len(p[0] - this.x, p[1] - this.z) > 0.6) { this.wishX = Math.sin(a) * sp.walk; this.wishZ = Math.cos(a) * sp.walk; this.face = a; } }
  }

  private fight(t: Unit, run: number, dt: number) {
    const g = this.g, sp = this.spec, d = this.distTo(t), gap = d - t.spec.r, a = this.yawTo(t); this.face = a; this.alert = Math.max(this.alert, 6);
    // a focus pointed this way: shields go up, the rest stop running in a straight line
    const foe = this.side === 1 && t === g.hero && !sp.boss, gun = foe && !!g.hero.arms.cur, hot = gun && g.hero.aiming > 0.5 && g.hero.aimUnit === this && gap > 4;
    // wounded rabble backs off
    if (!sp.boss && this.side === 1 && !this.elite && this.hp < this.max * 0.24 && this.flee < -9 && !this.post && Math.random() < 0.02) this.flee = 3;
    if (this.flee > 0 && d < 16) { this.wishX = -Math.sin(a) * run; this.wishZ = -Math.cos(a) * run; this.face = a + Math.PI; return; }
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
      if (gap < 7) { this.wishX = -Math.sin(a) * run * 0.75; this.wishZ = -Math.cos(a) * run * 0.75; } else if (foe && los && !sp.boss && gap < 32 && this.cover(t, a, run, dt)) return; else if (!los || gap > 30) this.go(t.x, t.z, run, dt, 6); else { if (this.orbitT <= 0) { this.orbitT = 1.6 + Math.random() * 2; this.orbit = Math.random() < 0.4 ? 0 : Math.random() < 0.5 ? 1 : -1; } const v = hot ? run * 0.8 : 1.4; if (hot && !this.orbit) this.orbit = 1; this.wishX = Math.cos(a) * this.orbit * v; this.wishZ = -Math.sin(a) * this.orbit * v; } return;
    }
    const want = Math.max(...sp.swings.filter((s) => !s.kind).map((s) => s.reach + (s.aoe ?? 0) * 0.25)) * 0.8;
    // without a turn to strike, circle and look for the flank
    if (this.side !== 0 && t === g.hero && !sp.boss && !g.canClaim(this) && gap < 6.5) {
      if (this.orbitT <= 0) { this.orbitT = 1.2 + Math.random() * 1.8; const back = angle(this.yawTo(t) + Math.PI - t.yaw); this.orbit = Math.random() < 0.75 ? (back > 0 ? -1 : 1) : -this.orbit; }
      const r = this.beast ? 4.6 : 3.4, pull = clamp(gap - r, -1, 1), v = this.beast ? 4.2 : 1.9; this.wishX = Math.cos(a) * this.orbit * v + Math.sin(a) * pull * v; this.wishZ = -Math.sin(a) * this.orbit * v + Math.cos(a) * pull * v; this.blocking = !!sp.shield; if (this.beast) this.face = Math.atan2(this.wishX, this.wishZ); return;
    }
    // wolves bite and slip away before the answer comes
    if (this.beast && foe && this.cool > 0.55 && gap < 5.5) { this.wishX = -Math.sin(a) * run * 0.6 + Math.cos(a) * this.orbit * run * 0.4; this.wishZ = -Math.cos(a) * run * 0.6 - Math.sin(a) * this.orbit * run * 0.4; this.face = Math.atan2(this.wishX, this.wishZ); return; }
    if (gap > want) { const wall = gun && !!sp.shield && gap < 32, wing = foe && !wall && gap > 7 && this.id % 3 === 0 ? Math.min(8, gap * 0.5) * (this.id % 2 ? 1 : -1) : 0; if (wall) run *= 0.72; if (gap > 6 || this.stuck > 0.3) this.go(t.x + Math.cos(a) * wing, t.z - Math.sin(a) * wing, run, dt, 0.4); else { this.wishX = Math.sin(a) * run * 0.8; this.wishZ = Math.cos(a) * run * 0.8; } if (len(this.vx, this.vz) < 0.5) this.stuck += dt; this.blocking = !!sp.shield && gap < (wall ? 32 : 9) && gap > 2.5; if (hot && !sp.shield) this.weave(a, run); else if (wall) this.face = a; } else if (this.cool > 0.45) { this.wishX = -Math.sin(a) * 0.9 + Math.cos(a) * this.orbit * 0.7; this.wishZ = -Math.cos(a) * 0.9 - Math.sin(a) * this.orbit * 0.7; this.blocking = !!sp.shield; }
  }
  /** Side to side while closing in, each at its own pace. */
  private weave(a: number, run: number) { const s = Math.sin(this.g.time * (3.1 + (this.id % 5) * 0.32) + this.id * 2.1) > 0 ? 0.8 : -0.8, x = this.wishX * 0.7 + Math.cos(a) * s * run, z = this.wishZ * 0.7 - Math.sin(a) * s * run, l = run / Math.max(1, len(x, z)); this.wishX = x * l; this.wishZ = z * l; }
  /** Bows and staffs look for a shield to stand behind. */
  private cover(t: Unit, a: number, run: number, dt: number) { const w = this.g.tactics.wall(this, t); if (!w) return false; const b = w.yawTo(t), s = ((this.id % 3) - 1) * 1.3, x = w.x - Math.sin(b) * 3 + Math.cos(b) * s, z = w.z - Math.cos(b) * 3 - Math.sin(b) * s, d = len(x - this.x, z - this.z); if (d > 1.4) this.go(x, z, d > 5 ? run : run * 0.6, dt, 1); else this.wishX = this.wishZ = 0; this.face = a; return true; }
  private boss() { const k = this.hp / this.max; if (k < 0.66 && this.phase === 0) { this.phase = 1; this.power *= 1.15; this.g.phase(this, 1); } else if (k < 0.33 && this.phase === 1) { this.phase = 2; this.power *= 1.2; this.g.phase(this, 2); } }
  protected override pose(f: Figure, sp: number) { super.pose(f, sp); if (this.spec.ranged && this.alert > 0 && sp < 0.4 && f.parts.includes('bow')) f.play('2H_Ranged_Aiming', 0.25); }
}
