import { L } from '../gfx/bolts.js';
import { P } from '../gfx/fx.js';
import type { Game } from './game.js';
import type { Hero } from './hero.js';
import { angle, clamp, type Mob, type Unit } from './unit.js';
import { len, len3 } from '../world/metric.js';
import { AIR, STEP } from '../world/solids.js';

const G = 19, SWIM = -1.18, SLIP = { x: 0, z: 0 };
interface Grip { nx: number; nz: number; t: number; /** 1 when the wall is on the right. */ side: number }
interface Hook { x: number; y: number; z: number; t: number; u: Unit | null; drag: boolean; far: number; still: number }

/** Momentum: slides, double jumps, wall runs, the hook, wings and water. */
export class Agile {
  /** Learnt along the story; the Umbral lends them all. */
  readonly can = { hook: false, wings: false }; readonly extra = { jumps: 0, dashes: 0, hook: 1, speed: 1, jump: 1 };
  wall: Grip | null = null; hook: Hook | null = null; hookCd = 0; gliding = false; swimming = false; tilt = 0; dip = 0; private dipV = 0; air = 0; private jumps = 1; private dashes = 1; private wallCd = 0; private climbed = false; private slideCd = 0; private step = 0; private flap = 0; private coyote = 0; private early = 9;
  constructor(private readonly g: Game, private readonly h: Hero) {}
  get speed() { return len(this.h.vx, this.h.vz); }
  /** Seconds of the hook's rest left, 0–1. */
  get rest() { return clamp(this.hookCd / (2.4 * this.extra.hook), 0, 1); }
  reset() { this.wall = null; this.hook = null; this.gliding = this.swimming = false; this.jumps = 1 + this.extra.jumps; this.dashes = 1 + this.extra.dashes; this.climbed = false; this.air = 0; }

  /** Reads the keys that change how the body moves. Call before `move`. */
  control(dt: number, moving: boolean, forward: number) {
    const g = this.g, h = this.h, I = g.input; this.hookCd -= dt; this.wallCd -= dt; this.slideCd -= dt; this.early += dt; if (I.hit('Space')) this.early = 0;
    if (h.grounded) { this.coyote = 0.12; this.air = 0; } else { this.coyote -= dt; this.air += dt; }
    if (I.hit('KeyC')) { if (h.grounded && this.speed > 5.4 && h.slide <= 0) this.slide(); else if (h.grounded) { h.slide = 0; h.crouching = !h.crouching; } }
    if (h.slide > 0) { h.slide -= dt; if (this.speed < 3.6 || !h.grounded) h.slide = 0; if (Math.random() < dt * 24) g.fx.dust(h.x, h.y, h.z, 1, 0.2); }
    const free = !h.busy && !h.lunging && h.dodge <= 0.12;
    if (this.hook) { if (I.hit('Space')) { this.release(true); this.early = 9; } return; }
    if (free && this.early < 0.13) {
      if (this.wall) { const w = this.wall; h.vx = h.vx * 0.85 + w.nx * 6.6; h.vz = h.vz * 0.85 + w.nz * 6.6; this.leap(6.9); this.wall = null; this.wallCd = 0.3; this.jumps = Math.max(1, this.jumps); this.climbed = false; }
      else if (h.grounded || this.coyote > 0 || this.swimming) { const s = h.slide > 0; this.leap(s ? 6.8 : this.swimming ? 7.2 : 6.4); this.swimming = false; }
      else if (this.jumps > 0) { this.jumps--; const v = Math.max(this.speed, moving ? 5.5 : 0), a = moving ? Math.atan2(h.wishX, h.wishZ) : 0; if (moving) { h.vx = Math.sin(a) * v; h.vz = Math.cos(a) * v; } this.leap(6.7); g.fx.emit(2, h.x, h.y + 0.1, h.z, { n: 12, v: 2.2, s: 0.12, life: 0.35, c: h.glowC(), r: 0.3 }); g.fx.rings.push({ x: h.x, z: h.z, y: h.y, r: 1.1, k: 2, fill: 0.6, c: h.glowC(), a: 1 }); }
    }
    if (!h.grounded && free) { this.walls(dt, moving, forward); if (moving && !this.wall) this.ledge(); }
    const glide = !h.grounded && !this.wall && !this.swimming && free && this.can.wings && I.down('Space') && h.vy < 0.5 && this.air > 0.32; if (glide && !this.gliding) g.audio.play('ala', 0.5); this.gliding = glide;
    if (I.hit('KeyE') && free && g.war.prompt?.key !== 'E') this.cast();
  }
  private leap(v: number) { const h = this.h; h.vy = v * this.extra.jump; h.grounded = false; h.crouching = false; h.slide = 0; h.y += 0.05; this.coyote = 0; this.early = 9; this.air = 0; h.cancel(); this.g.audio.at('jump', h.x, h.y, h.z, 0.5); }
  private slide() { const h = this.h, a = Math.atan2(h.vx, h.vz), v = this.slideCd > 0 ? this.speed : clamp(this.speed + 2.6, 9.6, 13); h.vx = Math.sin(a) * v; h.vz = Math.cos(a) * v; h.slide = 1.05; this.slideCd = 1.1; h.crouching = false; this.g.audio.at('slide', h.x, h.y, h.z, 0.7); }
  /** Burst in mid-air. */
  dash(): boolean { const h = this.h, g = this.g; if (this.dashes <= 0 || h.busy) return false; this.dashes--; h.rig.zoom.knock(120); const [ax, ay] = h.axis(), m = len(ax, ay) > 0.1, a = m ? Math.atan2(Math.sin(h.camYaw) * ay - Math.cos(h.camYaw) * ax, Math.cos(h.camYaw) * ay + Math.sin(h.camYaw) * ax) : h.camYaw, v = Math.max(13.5, this.speed + 2); if (this.hook) this.release(false); this.wall = null; h.vx = Math.sin(a) * v; h.vz = Math.cos(a) * v; h.vy = Math.max(1.6, h.vy * 0.3); h.invuln = Math.max(h.invuln, 0.2); this.g.audio.at('aire', h.x, h.y + 1, h.z, 0.7); for (let k = 0; k < 14; k++) g.fx.emit(2, h.x - Math.sin(a) * k * 0.12, h.y + 0.3 + Math.random() * 1.3, h.z - Math.cos(a) * k * 0.12, { v: 0.4, s: 0.1, life: 0.35, c: h.glowC(), r: 0.2 }); return true; }

  // ---- walls ------------------------------------------------------------------------------------------
  private walls(dt: number, moving: boolean, forward: number) {
    const g = this.g, h = this.h, was = this.wall; if (!moving || forward < 0.15 || (this.wallCd > 0 && !was) || h.act) { this.wall = null; return; }
    const w = g.solids.wall(h.x, h.z, h.spec.r + (was ? 0.75 : 0.5), h.y, 1.55); if (!w) { if (was) { this.wall = null; this.wallCd = 0.2; h.vy = Math.max(h.vy, 1.5); } return; }
    const sp = this.speed, into = -(h.vx * w.nx + h.vz * w.nz); let tx = -w.nz, tz = w.nx; if (h.vx * tx + h.vz * tz < 0) { tx = -tx; tz = -tz; } const along = h.vx * tx + h.vz * tz, wish = len(h.wishX, h.wishZ) || 1, face = -(h.wishX * w.nx + h.wishZ * w.nz) / wish;
    if (!was) {
      // straight at it: a few steps up; at an angle: run along it
      if (face > 0.82) { if (!this.climbed && w.top > h.y + 2 && this.air > 0.06) { this.climbed = true; h.vy = Math.max(h.vy, 7.6); g.audio.at('muro', h.x, h.y, h.z, 0.6); g.fx.dust(h.x - w.nx * w.d, h.y + 0.4, h.z - w.nz * w.d, 3, 0.2); } return; }
      if (along < 3.4 || face < -0.3 || sp < 3.8 || h.vy < -11 || this.air < 0.05) return; this.wall = { nx: w.nx, nz: w.nz, t: 0, side: w.nx * -Math.cos(h.camYaw) + w.nz * Math.sin(h.camYaw) < 0 ? 1 : -1 }; h.vy = clamp(h.vy * 0.5 + 2.4, 1.2, 4.6); this.jumps = Math.max(this.jumps, 1); this.dashes = Math.max(this.dashes, 1); g.audio.at('muro', h.x, h.y, h.z, 0.55);
    }
    const q = this.wall!; q.t += dt; q.nx = w.nx; q.nz = w.nz; if (q.t > 1.9 || face < -0.45 || h.vy < -6.5) { this.wall = null; this.wallCd = 0.35; return; }
    const v = Math.max(along, 8.4 * this.extra.speed); void into; h.vx = tx * v - w.nx * Math.min(2, Math.max(0, w.d - h.spec.r) * 9); h.vz = tz * v - w.nz * Math.min(2, Math.max(0, w.d - h.spec.r) * 9);
    if ((this.step -= dt) < 0) { this.step = 0.19; g.audio.at('stepS', h.x, h.y, h.z, 0.45); g.fx.dust(h.x - w.nx * w.d, h.y + 0.15, h.z - w.nz * w.d, 2, 0.14); if (g.rift.on) g.fx.emit(1, h.x - w.nx * w.d, h.y + 0.2, h.z - w.nz * w.d, { n: 4, v: 2, s: 0.03, life: 0.4, g: 6, c: [1.6, 0.6, 0.15] }); }
  }
  /** Pulls the body over an edge up to 2.3 m high. */
  private ledge() { const g = this.g, h = this.h, a = Math.atan2(h.wishX, h.wishZ), fx = h.x + Math.sin(a) * 0.78, fz = h.z + Math.cos(a) * 0.78, high = this.air > 0.1 && h.vy < 5 ? 2.3 : 0; if (!high) return; const top = g.solids.floor(fx, fz, h.y + high - 0.1, 0.1); if (top < h.y + 0.5 || top > h.y + high || top - g.ground.y(fx, fz) < 0.05) return; const need = Math.sqrt(2 * G * (top - h.y + 0.22)); if (h.vy >= need - 0.4) return; h.vy = need; this.dipV -= 1.6; if (top - h.y > 1) g.audio.at('jump', h.x, h.y, h.z, 0.4); }

  // ---- hook -----------------------------------------------------------------------------------------------
  private cast() {
    const g = this.g, h = this.h; if (!this.can.hook) return; if (this.hookCd > 0) { g.audio.play('deny', 0.25); return; }
    const { o, d, skip } = h.rig.sight, R = 44, u = h.aimUnit && h.distTo(h.aimUnit) < 30 ? h.aimUnit : null; let at: [number, number, number] | null = null;
    if (!u) {
      // anchors in the air forgive a few degrees
      let best = 0.075; for (const a of g.anchors()) { const x = a[0] - o.x, y = a[1] - o.y, z = a[2] - o.z, l = len3(x, y, z), k = Math.acos(clamp((x * d.x + y * d.y + z * d.z) / l, -1, 1)); if (l < R + skip && k < best && g.solids.ray(o.x, o.y, o.z, x / l, y / l, z / l, l) > l - 1) { best = k; at = [a[0], a[1], a[2]]; } }
      if (!at) { const t = g.solids.ray(o.x, o.y, o.z, d.x, d.y, d.z, R + skip); if (t < R + skip - 0.1 && t > skip) at = [o.x + d.x * t, o.y + d.y * t, o.z + d.z * t]; }
    }
    g.audio.play('gancho', 0.6); const hand = { x: h.x, y: h.y + 1.3, z: h.z }; if (!u && !at) { this.hookCd = 0.5; g.bolts.tracer([hand.x, hand.y, hand.z], [o.x + d.x * (R - 6), o.y + d.y * (R - 6), o.z + d.z * (R - 6)], [0.5, 0.45, 0.4], 0.02, 0.2); return; }
    const drag = !!u && u.spec.poise < 30 && !u.spec.boss; this.hook = { x: u ? u.x : at![0], y: u ? u.y + u.tall * 0.6 : at![1], z: u ? u.z : at![2], t: 0, u, drag, far: 1e9, still: 0 }; this.wall = null; h.slide = 0; h.cancel(); g.audio.at('engancha', this.hook.x, this.hook.y, this.hook.z, 0.8); g.fx.hit(this.hook.x, this.hook.y, this.hook.z, [0, 0.4, 0], 'metal', 0.8); if (u && u instanceof Object) { (u as Mob).rouse?.(h, 12); if (drag) { u.stun = Math.max(u.stun, 1); u.cancel(); } }
  }
  private release(jump: boolean) { const h = this.h; if (!this.hook) return; this.hook = null; this.hookCd = 2.4 * this.extra.hook; this.jumps = 1 + this.extra.jumps; this.dashes = Math.max(this.dashes, 1); this.climbed = false; const v = this.speed; if (v > 17) { h.vx *= 17 / v; h.vz *= 17 / v; } h.vy = jump ? Math.max(h.vy * 0.6, 0) + 5.4 : Math.min(h.vy, 7); this.air = 0.12; }
  /** Moves by the rope; true while it holds. */
  private reel(dt: number): boolean {
    const g = this.g, h = this.h, k = this.hook; if (!k) return false; k.t += dt; if (k.u) { if (!k.u.alive) { this.release(false); return false; } k.x = k.u.x; k.y = k.u.y + k.u.tall * 0.6; k.z = k.u.z; }
    const cy = h.y + 1.1, dx = k.x - h.x, dy = k.y - cy, dz = k.z - h.z, d = len3(dx, dy, dz) || 1, p = { x: 0, y: 0, z: 0 }; if (h.fig && !h.firstEye) g.tip(h.fig, 'L', 0, p); else { p.x = h.x + Math.cos(h.camYaw) * 0.25; p.y = h.y + 1.25; p.z = h.z - Math.sin(h.camYaw) * 0.25; } g.bolts.line(p.x, p.y, p.z, k.x, k.y, k.z, 0.018, [0.42, 0.4, 0.38], L.rope); if (Math.random() < 0.5) g.fx.emit(2, k.x, k.y, k.z, { v: 0.3, s: 0.07, life: 0.25, c: h.glowC() });
    if (k.drag && k.u) { const u = k.u; u.stun = Math.max(u.stun, 0.5); if (d < 2.3 || k.t > 1.5) { u.stun = Math.max(u.stun, 1.2); this.hook = null; this.hookCd = 1.8 * this.extra.hook; g.hurt(u, 14 * h.damage(), h, { push: 0, stun: 1.2, heavy: true }); return false; } const v = 25 * dt, q = { x: u.x - (dx / d) * v, z: u.z - (dz / d) * v }; g.solids.push(q, u.spec.r, u.y, u.tall); u.x = q.x; u.z = q.z; u.y = Math.max(g.solids.floor(u.x, u.z, u.y + 1), u.y - (dy / d) * v + 0.02); u.grounded = false; u.vy = 1; return false; }
    if (d < (k.u ? k.u.spec.r + 1.5 : 1.7) || k.t > 2.3 || k.still > 0.22) {
      const u = k.u, a = Math.atan2(dx, dz); if (u) { g.hurt(u, 34 * h.damage(), h, { push: 6, stun: 0.9, heavy: true }); g.stop(0.05); this.release(true); h.vx = -Math.sin(a) * 3; h.vz = -Math.cos(a) * 3; return true; }
      const top = g.solids.floor(k.x + Math.sin(a) * 0.6, k.z + Math.cos(a) * 0.6, h.y + 2.8, 0.1); this.release(false); if (top > h.y + 0.4 && top < h.y + 2.9) h.vy = Math.sqrt(2 * G * (top - h.y + 0.3)); else h.vy = Math.max(h.vy, 5.2); h.vx = Math.sin(a) * 6; h.vz = Math.cos(a) * 6; return true;
    }
    k.still = d > k.far - 4 * dt ? k.still + dt : 0; k.far = d; const v = 25, q = 1 - Math.exp(-dt * 11); h.vx += ((dx / d) * v - h.vx) * q; h.vy += ((dy / d) * v + 1.5 - h.vy) * q; h.vz += ((dz / d) * v - h.vz) * q; h.grounded = false; this.slip(dt); h.y += h.vy * dt; const f = g.solids.floor(h.x, h.z, h.y); if (h.y < f) { h.y = f; h.vy = Math.max(0, h.vy); } this.head(); return true;
  }

  // ---- motion -------------------------------------------------------------------------------------------------
  /** Horizontal travel, along walls and around whatever stands in the way. */
  private slip(dt: number) {
    const g = this.g, h = this.h, mx = h.vx + h.kx, mz = h.vz + h.kz, p = SLIP; if (len(mx, mz) * dt < 1e-5) return; p.x = h.x; p.z = h.z; const hit = g.solids.walk(p, mx * dt, mz * dt, h.girth, h.y, h.tall, h.grounded, h.grounded ? STEP : AIR);
    if (hit && !this.wall) { const rx = (p.x - h.x) / dt, rz = (p.z - h.z) / dt, k = Math.min(1, len(rx, rz) / Math.max(0.1, len(mx, mz))); if (k < 0.97) { h.vx = h.vx * 0.3 + rx * 0.7; h.vz = h.vz * 0.3 + rz * 0.7; } } h.x = p.x; h.z = p.z;
  }
  private head() { const h = this.h, r = this.g.solids.roof(h.x, h.z, h.y + 0.9); if (h.y + 1.86 > r) { h.y = Math.max(h.y - 0.5, r - 1.86); if (h.vy > 0) h.vy = 0; } }
  move(dt: number) {
    const g = this.g, h = this.h, still = h.busy; this.spring(dt); this.wake(dt); if (this.reel(dt)) { h.kx *= Math.exp(-6 * dt); h.kz *= Math.exp(-6 * dt); return; }
    const up = still ? 0 : h.pull, wx = h.wishX * up, wz = h.wishZ * up, want = len(wx, wz), ox = h.x, oz = h.z;
    if (h.slide > 0 && h.grounded) { const k = Math.exp(-0.75 * dt), [ax, az] = g.beyond ? [0, 0] : g.ground.gradient(h.x, h.z); h.vx = h.vx * k - ax * 13 * dt; h.vz = h.vz * k - az * 13 * dt; if (want > 0.1) { const v = this.speed, a = Math.atan2(h.vx, h.vz), t = angle(Math.atan2(wx, wz) - a), b = a + clamp(t, -1.5 * dt, 1.5 * dt); h.vx = Math.sin(b) * v; h.vz = Math.cos(b) * v; } }
    else if (h.grounded || this.swimming) { const k = 1 - Math.exp(-(this.swimming ? 3 : h.hurry) * dt); h.vx += (wx - h.vx) * k; h.vz += (wz - h.vz) * k; }
    else if (!this.wall) { const v0 = this.speed, cap = Math.max(want, this.gliding ? 11.5 : 0, Math.min(v0, 19)); if (want > 0.1) { const acc = this.gliding ? 16 : 26; h.vx += (wx / want) * acc * dt; h.vz += (wz / want) * acc * dt; const v = this.speed; if (v > cap) { h.vx *= cap / v; h.vz *= cap / v; } } else { const k = Math.exp(-0.5 * dt); h.vx *= k; h.vz *= k; } }
    const kd = Math.exp((h.grounded ? -6.5 : -3.6) * dt); h.kx *= kd; h.kz *= kd;
    // slopes too steep to climb, only with the feet on them
    if (h.grounded && !g.beyond && h.y - g.ground.y(h.x, h.z) < 0.3) { const [ax, az] = g.ground.gradient(h.x, h.z), s = len(ax, az); if (s > 0.95) { const up = (h.vx * ax + h.vz * az) / s; if (up > 0) { h.vx -= (ax / s) * up; h.vz -= (az / s) * up; } h.vx -= (ax / s) * (s - 0.95) * 26 * dt; h.vz -= (az / s) * (s - 0.95) * 26 * dt; } else if (s > 0.35 && h.slide <= 0) { const v = this.speed, up = v > 0.1 ? (h.vx * ax + h.vz * az) / (s * v) : 0; if (up > 0) { const q = 1 - Math.min(0.5, (s - 0.35) * up * 0.85) * Math.min(1, dt * 9); h.vx *= q; h.vz *= q; } } }
    const R = len(h.x, h.z); if (!g.beyond && R > 1440) { const k = (R - 1440) * 0.4; h.vx -= (h.x / R) * k * dt * 20; h.vz -= (h.z / R) * k * dt * 20; }
    this.slip(dt); let f = g.solids.stand(h.x, h.z, h.girth, h.y, h.grounded ? STEP : AIR); const sea = !g.beyond && f < SWIM; if (sea) f = SWIM + Math.sin(g.time * 1.6) * 0.05;
    if (h.grounded) { if (sea) { if (h.y - f > 0.6) { h.grounded = false; h.vy = 0; return; } h.y += (f - h.y) * Math.min(1, dt * 18); if (!this.swimming) this.splash(2); } else if (h.footing(dt, f, ox, oz)) this.swimming = false; else h.grounded = false; return; }
    if (this.wall) h.vy -= (this.wall.t < 0.5 ? 3.4 : 8) * dt; else if (this.gliding) h.vy = Math.max(h.vy - G * dt, -1.9 - Math.max(0, h.camPitch) * 5); else h.vy -= (h.vy < 0 ? G * 1.12 : G) * dt;
    h.y += h.vy * dt; if (h.vy > 0) this.head(); if (this.gliding) this.wings(dt);
    if (h.y <= f) { h.y = f; if (h.vy > 1.5) return; const v = -h.vy; h.vy = 0; h.grounded = true; this.wall = null; this.gliding = false; this.jumps = 1 + this.extra.jumps; this.dashes = 1 + this.extra.dashes; this.climbed = false; if (sea) { this.splash(v); return; } this.dipV -= Math.min(4, v * 0.28); h.land(v); if (g.input.down('KeyC') && this.speed > 5.4) this.slide(); }
  }
  private splash(v: number) { const h = this.h, g = this.g; this.swimming = true; h.slide = 0; h.crouching = false; g.audio.at('splash', h.x, 0, h.z, clamp(v / 9, 0.3, 1)); g.fx.splash(h.x, h.z, v); }
  /** The water that whoever swims pushes aside, stroke after stroke. */
  private wake(dt: number) {
    const h = this.h, v = this.speed; if (!this.swimming || (this.strokeT -= dt * (0.7 + v * 0.55)) > 0) return; this.strokeT = 0.75; const s = Math.sin(h.yaw), c = Math.cos(h.yaw), q = (this.strokeSide = -this.strokeSide), f = this.g.fx;
    f.ripple(h.x + s * 0.3 + c * q * 0.3, h.z + c * 0.3 - s * q * 0.3, 0.16 + Math.min(0.5, v * 0.13)); if (v > 1.4) f.emit(P.drop, h.x + s * 0.75 + c * q * 0.42, 0.05, h.z + c * 0.75 - s * q * 0.42, { n: 5, v: 0.8, up: 1.3, s: 0.008, life: 0.45, g: 9.8, c: [0.8, 0.88, 0.93], a: 0.8, r: 0.12 });
  }
  private strokeT = 0; private strokeSide = 1;
  private spring(dt: number) { const t = Math.min(dt, 0.03); this.dipV += (-this.dip * 170 - this.dipV * 19) * t; this.dip += this.dipV * t; const w = this.wall ? this.wall.side * 0.2 : this.h.slide > 0 ? 0.05 : -this.g.input.axis()[0] * Math.min(1, this.speed / 7) * 0.014; this.tilt += (w - this.tilt) * Math.min(1, dt * 9); }
  /** Feathers of light spread from the shoulders. */
  private wings(dt: number) {
    const g = this.g, h = this.h, c = h.glowC(), s = Math.sin(h.yaw), k = Math.cos(h.yaw), y = h.y + 1.42; this.flap += dt * 3.2; const f = Math.sin(this.flap) * 0.16; if (!h.firstEye) for (const q of [-1, 1]) for (let i = 0; i < 6; i++) { const a = 0.55 - i * 0.24 + f, l = 1.95 - i * 0.2, ax = h.x - s * 0.16 - k * q * 0.14, az = h.z - k * 0.16 + s * q * 0.14, out = Math.cos(a) * l, back = 0.25 + i * 0.13; g.bolts.line(ax, y, az, ax - k * q * out - s * back, y + Math.sin(a) * l, az + s * q * out - k * back, 0.075 - i * 0.006, c, L.tracer, 0.95); }
    if (Math.random() < dt * 22) g.fx.emit(2, h.x - k * (Math.random() - 0.5) * 3, y + Math.random() * 0.5, h.z + s * (Math.random() - 0.5) * 3, { v: 0.2, up: -0.3, s: 0.07, life: 0.9, c });
  }
}
