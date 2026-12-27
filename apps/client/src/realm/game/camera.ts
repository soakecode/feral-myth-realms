import * as T from 'three';
import type { Game } from './game.js';
import { GUNS } from './guns.js';
import type { Hero } from './hero.js';
import { damp, ease, Spring, trail, waver } from './motion.js';
import { corner, free, GRIP, perch, room } from './lens.js';
import { angle, clamp, type Unit } from './unit.js';
import { U } from '../gfx/glsl.js';
import { len, len3 } from '../world/metric.js';

/** Whose eyes: behind the hero, the hero's own, or those of whoever faces the hero. */
export type Eye = 'third' | 'first' | 'second';
type Framing = Eye | 'scene';

/** A framing without roll: that is added at the end, together with the shake. */
class Shot { x = 0; y = 0; z = 0; yaw = 0; pitch = 0; fov = 62; }

/** Nearest thing the lens shows, seen from outside and from within the head, and the air it keeps around it. */
const NEAR = 0.1, CLOSE = 0.045;
/** Seconds a change of view takes. */
const SPAN = { shoulder: 0.42, around: 0.72, scope: 0.12, scene: 0.5 };
const EYE = 1.66;

/**
 * The one camera of the game. Each view only says where it would like to be; the rig blends between them,
 * keeps out of walls and trunks, and adds weight, shake and focus on top.
 */
export class Rig {
  /** Violence still to be shaken off, 0 to 1. The shake grows with its square. */
  private wound = 0;
  get trauma() { return this.wound; } set trauma(v: number) { this.wound = clamp(v, 0, 1); }
  kick = 0; fov = 62;
  /** Knocks to the lens angle: positive opens it. */
  readonly zoom = new Spring(95, 15);
  /** What aims: free of shake and of the blend between views. Bodies nearer than `skip` do not count. */
  readonly sight = { o: new T.Vector3(), d: new T.Vector3(0, 0, 1), skip: 0 };
  /** Metres to whatever the reticle rests on. */
  range = 30;
  /** The view has arrived in the hero's head. */ inside = false; /** How far ahead of the feet the eyes are. */ lead = 0.16;
  /** 0 to 1 as the hands come up after arriving. */ hands = 1;
  /** Metres from the lens to the hero's head. */ gap = 3;
  /** Where the lens looks. */ heading = Math.PI;
  /** −1 when left and right are swapped because the hero is seen from the front. */ mirror = 1;
  /** How far the head leans into a turn. */ get lag() { return this.lean; }
  /** Phase of the stride, for whatever sways with it. */ get stride() { return this.bob; }
  /** Whose eyes the second person borrows. */ watcher: Unit | null = null;

  private framing: Framing = 'third'; private readonly from = new Shot(); private readonly to = new Shot(); private readonly out = new Shot();
  private k = 1; private span = 1; private fromTurn = 0; private arc = NaN; private swing = NaN; private away = false; /** Looking down a scope in the last frame. */ private spied = false;
  private px = 0; private py = 0; private pz = 0; private lx = 1e9; private ly = 0; private lz = 0; private lagX = 0; private lagZ = 0; private leapt = true;
  private boom = 3.2; private side = 0.5; private low = 0; private bob = 0; private lean = 0; private turned = 0; private clock = 0;
  private readonly nod = new Spring(170, 17); private readonly sway = new Spring(170, 17);
  private readonly seat = new T.Vector3(); private seated = false; private flank = 1; private scan = 0; private unseen = 0;
  /** What walls push the lens by: at once when they come near, little by little when they let go. */ private readonly shove = { x: 0, y: 0, z: 0 }; private readonly glass = { x: 0, y: 0, z: 0 };
  private star: Unit | null = null; private on = false; private t = 0; private end = 0; private wait = 0; private bearing = 0;

  constructor(private readonly g: Game, private readonly h: Hero) {}

  /** A key moment is on screen and the hero stands still. */
  get staging() { return this.on; }
  /** There is a reticle at the centre of the image. */
  get reticle() { return this.framing === 'third' || this.framing === 'first'; }
  /** Rival the hero keeps facing while seen through their eyes. */
  get foe() { const w = this.watcher; return this.framing === 'second' && w && w.side !== 0 && !this.h.riding ? w : null; }

  // ---- called by the rules ------------------------------------------------------------------------------
  /** A blow pushed the hero this way: the head goes with it. */
  jolt(dx: number, dz: number, k: number) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading), q = k * this.g.settings.shake;
    this.nod.knock(-(dx * s + dz * c) * q * 1.5); this.sway.knock(-(dz * s - dx * c) * q * 1.3);
  }
  /** Turns the lens on someone for a moment. Any action brings the player back. */
  stage(who: Unit, seconds = 2.4) { if (!this.g.settings.scenes || this.h.dead) return; this.star = who; this.on = false; this.end = seconds; this.wait = 0.9; }
  private cutScene() { if (this.on && this.g.mode === 'fight') this.g.hud.stage(false); this.on = false; this.star = null; }

  // ---- frame -----------------------------------------------------------------------------------------------
  update(dt: number, real: number) {
    const g = this.g, h = this.h, V = g.engine.view, C = V.camera;
    U.uGaze.value.w = 0; if (g.mode !== 'fight') { C.near = NEAR; this.on = false; this.star = null; this.away = true; this.seated = false; this.wound = 0; if (g.mode === 'command') V.lens.near = V.lens.far = 0; return; }
    this.follow(real); this.feel(dt, real);
    const next = this.choose(real);
    if (this.leapt) { this.k = 1; this.away = false; this.seated = false; this.framing = next; }
    else if (this.away) {
      this.away = false; const d = len3(C.position.x - this.px, C.position.y - this.py, C.position.z - this.pz);
      if (d > 60) { this.k = 1; this.framing = next; g.hud.fade(); } else this.turn(next, 0.55 + d * 0.012);
    } else if (next !== this.framing) this.turn(next, h.scoped || this.spied ? (next === 'second' || this.framing === 'second' ? 0.32 : SPAN.scope) : next === 'scene' || this.framing === 'scene' ? SPAN.scene : next === 'second' || this.framing === 'second' ? SPAN.around : SPAN.shoulder);
    this.spied = h.scoped; if (next === 'first') this.first(); else if (next === 'third') this.third(real); else if (next === 'second') this.second(real); else this.scene(real);
    this.aim(next); this.blend(real); this.place(C, next, real); this.focus(real, next);
    // a lens that looks down at its own chest, or that has been squeezed in, must see things very near
    C.near = next === 'first' ? CLOSE + 0.055 * (1 - clamp(this.out.pitch / 0.5, 0, 1)) : NEAR + (CLOSE - NEAR) * clamp((1.5 - this.gap) / 0.7, 0, 1); if (next !== 'first') { const w = next === 'scene' && this.on ? this.star! : h; U.uGaze.value.set(w.x, (w === h ? this.py : w.y) + Math.min(w.tall, 3) * 0.62, w.z, 1); }
  }

  /** Remembers the picture on screen, seen from the hero, and heads for another. */
  private turn(next: Framing, span: number) {
    const C = this.g.engine.view.camera, f = this.from, e = C.rotation;
    f.x = C.position.x - this.px; f.y = C.position.y - this.py; f.z = C.position.z - this.pz; f.yaw = e.y - Math.PI; f.pitch = -e.x; f.fov = C.fov;
    this.fromTurn = this.h.camYaw; this.k = 0; this.span = span; this.framing = next; this.seated = false; this.arc = this.swing = NaN;
  }

  private choose(real: number): Framing {
    const h = this.h, g = this.g; if (this.played(real)) return 'scene';
    if (h.dead) return g.settings.scenes ? 'scene' : 'third';
    if (h.scoped) return 'first'; if (h.view !== 'second') { this.watcher = null; return h.view; } if (g.works.pick) return 'third';
    const was = this.watcher; this.witness(real); if (this.framing === 'second' && was !== this.watcher) this.turn('second', SPAN.around); return 'second';
  }
  private played(real: number) {
    const g = this.g, h = this.h, s = this.star, I = g.input; if (!s) return false;
    if (!this.on) {
      if (h.whirl > 0 || h.lunging || h.riding || h.dead || !h.grounded) { if ((this.wait -= real) < 0) this.star = null; return false; }
      this.on = true; this.t = 0; this.bearing = this.open(s); h.settle(); g.hud.stage(true);
    }
    this.t += real; h.invuln = Math.max(h.invuln, 0.6);
    if (this.t > this.end || g.hud.gifts.on || (this.t > 0.45 && (I.raw('M0') || I.raw('M2') || I.raw('Space') || I.raw('KeyQ') || I.raw('KeyE') || I.raw('KeyV') || I.raw('Enter')))) { this.cutScene(); return false; }
    return true;
  }

  /** Where the hero is, for the lens: a step behind when walking, never when jumping through space. */
  private follow(real: number) {
    const h = this.h, x = h.x, z = h.z, y = h.riding ? h.saddle.y - 0.74 : h.y; this.leapt = Math.abs(x - this.lx) + Math.abs(z - this.lz) > 6 || Math.abs(y - this.ly) > 6;
    if (this.leapt) { this.lagX = this.lagZ = 0; this.py = y; }
    else {
      const r = h.riding ? 24 : 17; this.lagX = trail(this.lagX, x - this.lx, r, real); this.lagZ = trail(this.lagZ, z - this.lz, r, real); const l = len(this.lagX, this.lagZ); if (l > 0.8) { this.lagX *= 0.8 / l; this.lagZ *= 0.8 / l; }
      this.py = y - trail(this.ly - this.py, y - this.ly, h.grounded ? 14 : 30, real); if (Math.abs(this.py - y) > 3) this.py = y;
    }
    this.lx = x; this.ly = y; this.lz = z; this.px = x - this.lagX; this.pz = z - this.lagZ;
  }

  private feel(dt: number, real: number) {
    const h = this.h, v = len(h.vx, h.vz), first = h.view === 'first'; this.clock += real; this.wound = Math.max(0, this.wound - real * 1.5); this.kick *= Math.exp(-9 * real);
    this.nod.step(real); this.sway.step(real); this.zoom.step(real); const beat = h.riding || !h.fig ? -1 : h.fig.beat; if (beat >= 0) this.bob += angle(beat * 6.2832 - this.bob) * (1 - Math.exp(-26 * dt)); else if (h.grounded) this.bob += v * dt * 1.75;
    this.low += ((h.fig?.crouch ?? 0) * 0.42 + (h.slide > 0 ? 0.75 : 0) + (h.seat ? 0.4 : 0) - this.low) * Math.min(1, real * 14);
    const spin = real > 1e-4 ? angle(h.camYaw - this.turned) / real : 0; this.turned = h.camYaw; this.lean += (clamp(spin * 0.004, -0.012, 0.012) - this.lean) * damp(9, real);
    const gun = h.arms.cur; let fov = first ? 74 : 62; if (h.riding && v > 9) fov += 9; else fov += clamp((v - 5.5) * 2.1, 0, 15) * (1 - h.aiming);
    fov -= h.aiming * (gun ? GUNS[gun].zoom : 22) + h.charge * 4; this.fov += (fov - this.fov) * damp(gun && h.aiming > 0.05 ? 18 : 8, real);
  }
  /** Height of the eyes over the pivot. */
  private get tall() { return EYE - this.low + (this.h.ult > 0 ? 0.2 : 0); }

  // ---- views -----------------------------------------------------------------------------------------------
  private first() {
    const h = this.h, s = this.to, yaw = h.camYaw, v = len(h.vx, h.vz), b = h.riding ? 0.02 : h.grounded && h.slide <= 0 ? Math.min(1, v / 5) * 0.024 * (1 - h.aiming) : 0, a = b * this.g.settings.shake, sx = Math.sin(this.bob) * a, fx = Math.sin(yaw), fz = Math.cos(yaw);
    // the neck brings the eyes forward when they look at the feet; never through a wall
    const lead = 0.16 + clamp(h.camPitch, 0, 1.2) * 0.1, eye = this.py + this.tall, f = h.riding ? lead : Math.min(lead, Math.max(0, this.g.solids.ray(h.x, eye, h.z, fx, 0, fz, lead + 0.14, false) - 0.14));
    this.lead = f; // the head draws an eight: one sway for every two steps
    s.x = h.x + fx * f - fz * sx; s.z = h.z + fz * f + fx * sx;
    s.y = (h.riding ? h.saddle.y + 0.8 : this.py + this.tall + 0.03) - (Math.cos(this.bob * 2) - 1) * a * 0.62;
    s.yaw = yaw; s.pitch = h.camPitch - this.kick * 0.03; s.fov = this.fov;
  }

  private third(real: number) {
    const h = this.h, g = this.g, S = g.solids, s = this.to, yaw = h.camYaw, pitch = h.camPitch - this.kick * 0.03, cp = Math.cos(pitch), fx = Math.sin(yaw) * cp, fy = -Math.sin(pitch), fz = Math.cos(yaw) * cp, rx = -Math.cos(yaw), rz = Math.sin(yaw), gun = !!h.arms.cur, v = len(h.vx, h.vz);
    const far = h.riding ? 5.4 : h.dead ? 5 : (h.room && !h.room.open ? (h.room.area > 90 ? 2.9 : 2.35) : 3.25) - h.aiming * (gun ? 1.2 : 1.55) + (h.whirl > 0 || h.ult > 0 ? 0.9 : 0) + Math.min(0.5, v * 0.05), eye = this.py + this.tall, want = h.riding ? 0.2 : 0.52 + h.aiming * (gun ? 0.1 : 0.12);
    // over the shoulder, unless something stands beside the hero
    const wide = Math.max(-0.1, S.ray(this.px, eye, this.pz, rx, 0, rz, want + 0.36, false) - 0.36), aim = h.riding ? wide : perch(S, this.px, eye + 0.06, this.pz, -fx, -fy, -fz, rx, rz, wide, far, h.vx * 0.22, h.vz * 0.22);
    this.side += (aim - this.side) * damp(wide < this.side ? 40 : aim < this.side ? 14 : 5, real);
    const ox = this.px + rx * this.side, oz = this.pz + rz * this.side, oy = eye + (h.riding ? 1.1 : 0.06), hard = room(S, ox, oy, oz, -fx, -fy, -fz, far);
    // a feeler to each side starts drawing the lens in before a corner hides the hero
    let soft = far; for (let i = -1; i < 2; i += 2) { const c = 0.949, n = 0.314 * i; soft = Math.min(soft, S.ray(ox, oy, oz, -(fx * c + fz * n), -fy, -(fz * c - fx * n), far, false) * 1.12); }
    const goal = Math.min(hard, far * 0.25 + soft * 0.75); this.boom += (goal - this.boom) * damp(goal < this.boom ? 9 : 4.5, real); if (this.boom > hard) this.boom += (hard - this.boom) * damp(26, real); // what really stands in between is for `keep`
    // with no room behind, the lens goes to the one place that is surely free: the hero's own head
    const tight = this.side * (1 - Math.min(1, this.boom / 0.95)); s.x = ox - rx * tight - fx * this.boom; s.z = oz - rz * tight - fz * this.boom; s.y = Math.max(oy - fy * this.boom, g.beyond ? -1e9 : g.ground.y(s.x, s.z) + 0.25); s.yaw = yaw; s.pitch = pitch; s.fov = this.fov;
  }

  /** From in front: past the shoulder of a rival or a companion, or circling the hero when nobody is near. */
  private second(real: number) {
    const h = this.h, w = this.watcher; if (w) { this.over(w, real); this.to.fov = 52 - h.aiming * 8; return; }
    const s = this.to, yaw = h.camYaw, p = clamp(h.camPitch, -0.35, 0.9), cp = Math.cos(p), dx = Math.sin(yaw) * cp, dz = Math.cos(yaw) * cp, dy = Math.sin(p), y = this.py + this.tall - (h.riding ? -0.2 : 0.22), far = h.riding ? 5.4 : 3.1, r = Math.max(0.8, this.g.solids.ray(this.px, y, this.pz, dx, dy, dz, far + GRIP) - GRIP);
    this.boom += (r - this.boom) * damp(r < this.boom ? 40 : 5, real); s.x = this.px + dx * this.boom - Math.cos(yaw) * 0.28; s.z = this.pz + dz * this.boom + Math.sin(yaw) * 0.28; s.y = y + dy * this.boom; s.yaw = yaw + Math.PI; s.pitch = p; s.fov = 54;
  }

  /** Looks for someone who sees the hero: rivals first, then companions. */
  private witness(real: number) {
    const g = this.g, h = this.h; let w = this.watcher; if (h.riding) { this.watcher = null; return; }
    if (w) { if (!w.alive || w.hidden || h.distTo(w) > (w.side ? 24 : 16)) w = null; else { this.unseen = g.clear(w, h) ? 0 : this.unseen + real; if (this.unseen > 2) w = null; } }
    if ((this.scan -= real) <= 0 && (!w || w.side === 0)) {
      this.scan = 0.3; let best = 1e9, b: Unit | null = null; const a = h.aimUnit; if (a && a.alive && a.side !== 0 && h.distTo(a) < 22 && g.clear(a, h)) b = a;
      else for (const m of g.mobs) { if (!m.alive || m.hidden || m.leave > 0 || m.asleep) continue; const d = h.distTo(m); if (d > (m.side ? 17 : 11) || d < 0.8 || Math.abs(m.y - h.y) > 6 || (m.side !== 0 && m.alert <= 0)) continue; const k = d + (m.side ? 0 : 40); if (k < best && g.clear(m, h)) { best = k; b = m; } }
      if (b && (!w || b.side !== 0)) { w = b; this.unseen = 0; }
    }
    if (w !== this.watcher && w) { const s = Math.sin(h.camYaw), c = Math.cos(h.camYaw); this.flank = (w.x - h.x) * -c + (w.z - h.z) * s > 0 ? 1 : -1; }
    this.watcher = w;
  }

  private over(u: Unit, real: number, push = 0) {
    const h = this.h, d = Math.max(0.3, h.distTo(u)), nx = (h.x - u.x) / d, nz = (h.z - u.z) / d, tall = Math.min(u.tall, 4.4), back = Math.max(0.7 + u.spec.r + tall * 0.14, 3.5 - d) - push, side = (0.34 + u.spec.r * 0.85 + back * 0.2) * this.flank;
    const hy = h.dead ? (h.fig?.wp[1] ?? this.py) + 0.25 : this.py + 1.18, wx = u.x - nx * back - nz * side, wz = u.z - nz * back + nx * side, wy = u.y + tall * 0.93 + 0.22, dx = wx - this.px, dy = wy - hy, dz = wz - this.pz, l = len3(dx, dy, dz) || 1, free = Math.max(1.1, this.g.solids.ray(this.px, hy, this.pz, dx / l, dy / l, dz / l, l + GRIP) - GRIP), q = Math.min(1, free / l), S = this.seat;
    if (!this.seated) { this.seated = true; S.set(this.px + dx * q, hy + dy * q, this.pz + dz * q); } else { const k = damp(q < 1 ? 16 : 8, real); S.x += (this.px + dx * q - S.x) * k; S.y += (hy + dy * q - S.y) * k; S.z += (this.pz + dz * q - S.z) * k; }
    this.look(S.x, S.y, S.z, this.px, hy, this.pz);
  }

  /** Frees of walls the side from which a fall is best seen, with the hero standing behind it. */
  private open(u: Unit) {
    const h = this.h, a = Math.atan2(u.x - h.x, u.z - h.z); let best = -1, at = a;
    for (const o of [0.5, -0.5, 1.15, -1.15]) { const r = this.g.solids.ray(u.x, u.y + 1.2, u.z, Math.sin(a + o), 0, Math.cos(a + o), 8); if (r > best + 0.5) { best = r; at = a + o; } }
    return at;
  }
  private scene(real: number) {
    const g = this.g, h = this.h;
    if (!this.on) { // the hero has fallen: whoever did it looks on
      const k = h.lastFrom; this.t = this.framing === 'scene' && this.k >= 1 ? this.t + real : this.t; if (this.k === 0) { this.t = 0; this.bearing = h.camYaw + Math.PI + 0.6; }
      if (k && k !== h && k.alive && !k.hidden && h.distTo(k) < 13 && g.clear(k, h)) { this.over(k, real, Math.min(0.6, this.t * 0.14)); this.to.fov = 46 - Math.min(8, this.t * 2); return; }
      const y = (h.fig?.wp[1] ?? h.y) + 0.15; this.orbit(h.x, y, h.z, this.bearing + this.t * 0.16, 3.4 + this.t * 0.12, 0.9 + this.t * 0.35); this.to.fov = 46; return;
    }
    const s = this.star!, k = ease(this.t / this.end), tall = Math.min(s.tall, 7), y = s.y + tall * (0.58 - k * 0.28); this.orbit(s.x, y, s.z, this.bearing + this.t * 0.07, (1.7 + tall * 1.55) * (1 - k * 0.14), -tall * 0.34 + 0.25 + k * 0.5); this.to.fov = 42 - k * 4;
  }
  /** Circles a point, as far as the walls allow and never under the ground. */
  private orbit(x: number, y: number, z: number, a: number, r: number, up: number) {
    const dx = Math.sin(a) * r, dz = Math.cos(a) * r, l = len3(dx, up, dz), q = Math.min(1, Math.max(0.9, this.g.solids.ray(x, y, z, dx / l, up / l, dz / l, l + GRIP) - GRIP) / l), cx = x + dx * q, cz = z + dz * q, low = this.g.solids.floor(cx, cz, y + 1) + 0.3;
    this.look(cx, Math.max(low, y + up * q), cz, x, y, z);
  }
  private look(x: number, y: number, z: number, tx: number, ty: number, tz: number) { const s = this.to, dx = tx - x, dz = tz - z; s.x = x; s.y = y; s.z = z; s.yaw = Math.atan2(dx, dz); s.pitch = Math.atan2(y - ty, len(dx, dz)); }

  // ---- what comes out ----------------------------------------------------------------------------------------
  private aim(next: Framing) {
    const h = this.h, S = this.sight, s = this.to; if (next === 'scene') return; const yaw = next === 'second' ? h.camYaw : s.yaw, p = next === 'second' ? h.camPitch : s.pitch, c = Math.cos(p); S.d.set(Math.sin(yaw) * c, -Math.sin(p), Math.cos(yaw) * c);
    if (next !== 'second') { S.o.set(s.x, s.y, s.z); S.skip = next === 'third' ? Math.max(0, this.boom - 0.5) : 0; return; }
    // seen from outside there is no reticle: the hero aims at the rival, or at whoever stands ahead
    S.o.set(h.x, this.py + this.tall, h.z); S.skip = 0; const m = this.foe ?? this.g.nearest(h, 30, h.camYaw, 0.7); if (!m) return; S.d.set(m.x - S.o.x, m.y + m.tall * 0.6 - S.o.y, m.z - S.o.z).normalize(); if (m !== this.watcher) this.g.fx.rings.push({ x: m.x, z: m.z, y: this.g.beyond ? m.y : undefined, r: m.spec.r + 0.4, k: 0, fill: 0, c: [1, 0.55, 0.2], a: 0.9 });
  }

  private blend(real: number) {
    const o = this.out, a = this.from, b = this.to, h = this.h; if (this.k >= 1) { o.x = b.x; o.y = b.y; o.z = b.z; o.yaw = b.yaw; o.pitch = b.pitch; o.fov = b.fov; return; }
    this.k = Math.min(1, this.k + Math.min(real, 0.05) / this.span); const e = ease(this.k), spin = angle(h.camYaw - this.fromTurn), s = Math.sin(spin), c = Math.cos(spin), ax = a.x * c + a.z * s, az = a.z * c - a.x * s, bx = b.x - this.px, bz = b.z - this.pz, ra = len(ax, az), rb = len(bx, bz); let x: number, z: number;
    // half a turn could go either way: the side taken first is kept to the end
    const same = (old: number, v: number) => (old === old ? old + angle(v - old) : v); let dy = same(this.swing, angle(b.yaw - a.yaw - spin));
    if (ra > 1 && rb > 1) { // around the hero, not through them
      const t0 = Math.atan2(ax, az), arc = (this.arc = same(this.arc, angle(Math.atan2(bx, bz) - t0))), t = t0 + arc * e, r = ra + (rb - ra) * e; x = Math.sin(t) * r; z = Math.cos(t) * r; if (Math.abs(dy) > 2 && dy * arc < 0) dy -= Math.sign(dy) * Math.PI * 2;
    } else { x = ax + (bx - ax) * e; z = az + (bz - az) * e; }
    this.swing = dy; let y = a.y + (b.y - this.py - a.y) * e; const up = this.tall - 0.1, l = len3(x, y - up, z); if (l > 0.9 && l < 40) { const q = Math.min(1, Math.max(0.5, this.g.solids.ray(this.px, this.py + up, this.pz, x / l, (y - up) / l, z / l, l + 0.2) - 0.2) / l); x *= q; z *= q; y = up + (y - up) * q; }
    o.x = this.px + x; o.y = this.py + y; o.z = this.pz + z; o.yaw = a.yaw + spin + dy * e; o.pitch = a.pitch + (b.pitch - a.pitch) * e; o.fov = a.fov + (b.fov - a.fov) * e;
  }

  private place(C: T.PerspectiveCamera, next: Framing, real: number) {
    const h = this.h, A = h.agile, o = this.out, q = this.g.settings.shake, first = next === 'first', own = next === 'first' || next === 'third', w = this.wound * this.wound * q, t = this.clock * 19, rx = -Math.cos(o.yaw), rz = Math.sin(o.yaw); let pitch = -o.pitch + this.nod.x, yaw = o.yaw + Math.PI, roll = this.sway.x, x = o.x, y = o.y, z = o.z;
    if (w > 1e-4) { const j = waver(t, 4) * 0.09 * w; yaw += waver(t, 1) * 0.105 * w; pitch += waver(t * 1.13, 2) * 0.105 * w; roll += waver(t * 0.87, 3) * 0.08 * w; x += rx * j; z += rz * j; y += waver(t * 1.07, 5) * 0.09 * w; }
    if (own) { y += A.dip * (first ? 1 : 0.6) * q; roll += h.riding ? (h.mount?.bank ?? 0) * 0.25 : (A.tilt + (first ? this.lean : 0)) * q * (first ? 1 : 0.45); if (first && h.grounded) roll += Math.sin(this.bob) * Math.min(1, len(h.vx, h.vz) / 5) * 0.0035 * q; }
    C.fov = clamp(o.fov + (own ? this.zoom.x * Math.min(1, q) : 0), 8, 110); if (!h.riding || !first) { const L = this.keep(x, y, z, next, corner(first ? CLOSE + 0.02 : NEAR, C.fov, C.aspect) + (first ? 0.03 : 0.035), real); x = L.x; y = L.y; z = L.z; }
    C.position.set(x, y, z); C.rotation.set(pitch, yaw, roll, 'YXZ');
    this.heading = o.yaw; this.gap = len3(x - h.x, y - this.py - this.tall, z - h.z); this.inside = first && this.k > 0.86; this.hands = this.inside ? Math.min(1, this.hands + real * 4.5) : 0;
    const face = Math.cos(o.yaw - h.camYaw); if (face < -0.25) this.mirror = -1; else if (face > 0.25) this.mirror = 1; if (own) this.mirror = 1;
  }

  /** Last word on where the lens goes, once everything that shakes it has been added. */
  private keep(x: number, y: number, z: number, next: Framing, r: number, real: number) {
    const S = this.g.solids, L = this.glass, d = this.shove, w = next === 'scene' && this.on ? this.star! : null, hx = w ? w.x : this.px, hy = w ? w.y + w.tall * 0.75 : this.py + Math.min(this.tall, 1.6), hz = w ? w.z : this.pz; L.x = x; L.y = y; L.z = z; free(S, L, hx, hy, hz, r);
    const ax = L.x - x, ay = L.y - y, az = L.z - z; if (this.leapt || len3(ax, ay, az) >= len3(d.x, d.y, d.z) - 1e-4) { d.x = ax; d.y = ay; d.z = az; return L; }
    const k = Math.exp(-11 * real); d.x = ax + (d.x - ax) * k; d.y = ay + (d.y - ay) * k; d.z = az + (d.z - az) * k; L.x = x + d.x; L.y = y + d.y; L.z = z + d.z; free(S, L, hx, hy, hz, r); return L;
  }

  /** The lens focuses by itself: on the reticle in play, on whoever matters when the view stands outside. */
  private focus(real: number, next: Framing) {
    const h = this.h, V = this.g.engine.view, L = V.lens, o = this.out, dof = this.g.settings.blur ? V.spec.dof : 0; let near = 0, far = 0, at = this.range;
    if (dof && next === 'scene') { const s = this.on ? this.star! : h; at = len3(o.x - s.x, o.y - s.y - 0.8, o.z - s.z); near = 1; far = 1; }
    else if (dof && next === 'second') { at = len3(o.x - h.x, o.y - h.y - 1.2, o.z - h.z); near = 0.9; far = 0.6; }
    else if (dof > 1 && !h.scoped) { far = clamp(1.1 - at / 11, 0, 0.42) * (1 - h.aiming * 0.6) + h.aiming * 0.08; near = next === 'third' ? h.aiming * 0.2 : 0; }
    const k = damp(8, real); L.near += (near - L.near) * k; L.far += (far - L.far) * k; if (L.near + L.far < 0.02 && !near && !far) L.near = L.far = 0; L.focus = Math.exp(Math.log(L.focus) + (Math.log(clamp(at, 0.4, 400)) - Math.log(L.focus)) * damp(10, real));
  }
}
