import { Beast } from '../gfx/beast.js';
import { Birds } from '../gfx/birds.js';
import { Hens } from '../gfx/hens.js';
import { len, len3 } from '../world/metric.js';
import type { Game } from './game.js';
import { angle, clamp } from './unit.js';

type P2 = [number, number];
interface Deer { b: Beast; stag: boolean; does: 'eat' | 'look' | 'walk' | 'run'; t: number; to: number; dead: number; from: P2 }
interface Bird { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; beat: number; amp: number; fold: number; t: number; r: number; a: number; h: number; s: number }
interface Flock { kind: 'gull' | 'crow'; x: number; z: number; up: boolean; t: number; list: Bird[] }
/** `cock` struts taller; `in` is how far up the ramp it has gone for the night. */
interface Hen { x: number; y: number; z: number; yaw: number; tx: number; tz: number; does: 'peck' | 'walk' | 'run' | 'home'; /** Until it next looks about for whoever comes too close. */ eye: number; t: number; peck: number; step: number; go: number; flap: number; size: number; cock: boolean; gone: boolean; c: readonly number[] }
const COATS = [[0.3, 0.11, 0.04], [0.62, 0.57, 0.47], [0.05, 0.047, 0.05], [0.36, 0.2, 0.09], [0.24, 0.085, 0.035], [0.4, 0.36, 0.3]] as const;
const GULL = [0.82, 0.84, 0.86] as const, CROW = [0.018, 0.02, 0.026] as const;

/** Whoever lives on the island without taking sides: deer, gulls, crows and the white stag. */
export class Fauna {
  private herd: Deer[] = []; private herdT = 8; private gulls: Flock | null = null; private crows: Flock | null = null; private gullT = 1; private crowT = 14; private cawT = 5; private readonly birds: Birds;
  /** The white one, the way it knows and the chest at the end of it. */
  private guide: { d: Deer; path: P2[]; i: number; at: { x: number; z: number }; there: boolean } | null = null; private guideT = 150;
  private hens: Hen[] = []; private coop: [number, number, number] | null = null; private coopT = 0; private cluckT = 3; private readonly yard: Hens;
  constructor(private readonly g: Game) { this.birds = new Birds(g.engine.view); this.yard = new Hens(g.engine.view); }

  // ---- what others do to them --------------------------------------------------------------------------------
  /** A noise: whoever hears it runs. */
  scare(x: number, z: number, r: number) { for (const d of this.herd) if (!d.dead && len(d.b.x - x, d.b.z - z) < r) this.bolt(d, x, z); const c = this.crows; if (c && !c.up && len(c.x - x, c.z - z) < r) this.flush(c, x, z); }
  private bolt(d: Deer, x: number, z: number) { if (d.does !== 'run') d.t = 3.5 + Math.random() * 3; d.does = 'run'; d.from[0] = x; d.from[1] = z; d.to = Math.atan2(d.b.x - x, d.b.z - z) + (Math.random() - 0.5) * 0.7; }
  /** Something sharp went through this spot. */
  strike(x: number, y: number, z: number, r: number) { for (const d of this.herd) if (!d.dead && len(d.b.x - x, d.b.z - z) < r + 0.45 && y > d.b.y - 0.2 && y < d.b.y + 1.7) { this.kill(d); return true; } const w = this.guide; if (w && len(w.d.b.x - x, w.d.b.z - z) < r + 0.5) this.vanish(); return false; }
  /** A shot from `o` towards `d` that ends `end` metres away. */
  shot(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, end: number) {
    this.scare(o.x, o.z, 75); const hit = (b: Beast) => { const t = (b.x - o.x) * d.x + (b.y + 0.85 - o.y) * d.y + (b.z - o.z) * d.z; return t > 0 && t < end && len3(o.x + d.x * t - b.x, o.y + d.y * t - b.y - 0.85, o.z + d.z * t - b.z) < 0.6; };
    for (const k of this.herd) if (!k.dead && hit(k.b)) { this.kill(k); return; } if (this.guide && hit(this.guide.d.b)) this.vanish();
  }
  private kill(d: Deer) { const g = this.g, b = d.b; d.dead = 0.01; b.speed = 0; g.fx.hit(b.x, b.y + 0.9, b.z, [0, 0.4, 0], 'flesh', 1.2); g.audio.at('flesh', b.x, b.y + 0.9, b.z, 0.8); g.drop({ kind: 'gold', n: d.stag ? 16 : 9 }, { x: b.x, y: b.y + 0.4, z: b.z }); if (Math.random() < 0.35) g.drop({ kind: 'potion', n: 1 }, { x: b.x, y: b.y + 0.4, z: b.z }); for (const o of this.herd) if (!o.dead) this.bolt(o, b.x, b.z); }

  // ---- places ----------------------------------------------------------------------------------------------------
  private clear(x: number, z: number, room: number) { const g = this.g; return g.ground.y(x, z) > 1.5 && g.ground.up(x, z) > 0.93 && g.nav.open(x, z) && !g.war.zones.some((q) => len(q.p.x - x, q.p.z - z) < q.p.r + room); }
  /** A spot between `a` and `b` metres away that fits, ahead of the hero rather than behind. */
  private find(a: number, b: number, ok: (x: number, z: number) => boolean): P2 | null { const h = this.g.hero, y = len(h.vx, h.vz) > 1 ? Math.atan2(h.vx, h.vz) : h.camYaw; for (let k = 0; k < 14; k++) { const t = y + (Math.random() - 0.5) * 2.6, r = a + Math.random() * (b - a), x = h.x + Math.sin(t) * r, z = h.z + Math.cos(t) * r; if (ok(x, z)) return [x, z]; } return null; }

  // ---- deer --------------------------------------------------------------------------------------------------------
  private make(x: number, z: number, stag: boolean, white = false): Deer { const g = this.g, b = new Beast(g.engine.cast, 'deer'); b.parts = ['deer', ...(stag ? ['+gola', 'antlers'] : [])]; if (white) b.tint = [2.3, 4.1, 6.8]; b.scale = stag ? 1.12 : 0.9 + Math.random() * 0.1; b.x = x; b.z = z; b.y = g.ground.y(x, z); b.yaw = Math.random() * 6.28; return { b, stag, does: 'eat', t: Math.random() * 4, to: b.yaw, dead: 0, from: [x, z] }; }
  private pasture() {
    const g = this.g, h = g.hero; this.herdT = 20 + Math.random() * 25; if (g.engine.sky.dark > 0.6 || g.weather.sort === 'tormenta') return; const p = this.find(62, 115, (x, z) => { const f = g.ground.forest(x, z); return f > 0.04 && f < 0.5 && this.clear(x, z, 40) && g.ground.road(x, z) < 0.05 && !g.sees(x, g.ground.y(x, z) + 1, z, 1) || (this.clear(x, z, 40) && f > 0.15 && f < 0.6 && len(x - h.x, z - h.z) > 90); }); if (!p) return;
    const n = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = i ? 2.5 + Math.random() * 6 : 0, x = p[0] + Math.sin(a) * r, z = p[1] + Math.cos(a) * r; if (this.clear(x, z, 30)) this.herd.push(this.make(x, z, i === 0)); }
  }
  /** Moves an animal over the ground, around trunks and walls and away from water. */
  private walk(d: Deer, speed: number, dt: number) {
    const g = this.g, b = d.b, wet = (a: number) => g.ground.y(b.x + Math.sin(a) * 5, b.z + Math.cos(a) * 5) < 0.6 || g.ground.up(b.x + Math.sin(a) * 3, b.z + Math.cos(a) * 3) < 0.72; if (speed > 0.2 && wet(d.to)) for (const s of [0.6, -0.6, 1.2, -1.2, 2, -2, 3]) if (!wet(d.to + s)) { d.to += s; break; }
    const turn = clamp(angle(d.to - b.yaw), -dt * (speed > 3 ? 3.4 : 1.8), dt * (speed > 3 ? 3.4 : 1.8)); if (speed > 0.1) b.yaw += turn; b.turn += (clamp((turn / Math.max(dt, 1e-3)) * 0.4, -1, 1) - b.turn) * Math.min(1, dt * 6); b.speed += (speed - b.speed) * Math.min(1, dt * (speed > b.speed ? 4 : 3));
    if (b.speed > 0.05) { const p = { x: b.x + Math.sin(b.yaw) * b.speed * dt, z: b.z + Math.cos(b.yaw) * b.speed * dt }, ox = p.x, oz = p.z; g.solids.push(p, 0.4, b.y, 1.5); if (len(p.x - ox, p.z - oz) > b.speed * dt * 0.7) d.to += (Math.sin(b.x * 3.1 + b.z) > 0 ? 1 : -1) * dt * 5; b.x = p.x; b.z = p.z; }
    b.y += (g.ground.y(b.x, b.z) - b.y) * Math.min(1, dt * 14); const [gx, gz] = g.ground.gradient(b.x, b.z); b.slope += (-Math.atan(gx * Math.sin(b.yaw) + gz * Math.cos(b.yaw)) - b.slope) * Math.min(1, dt * 7);
  }
  private show(d: Deer, dt: number) { const g = this.g, b = d.b, far = g.eyeDist(b), vis = g.sees(b.x, b.y + 1, b.z, 1.6); b.graze += ((d.does === 'eat' && !d.dead ? 1 : 0) - b.graze) * Math.min(1, dt * 2.4); b.dead = d.dead ? Math.min(1, d.dead * 3) : 0; b.update(dt, vis); if (vis) b.submit(g.lines / far); }
  private graze(dt: number) {
    const g = this.g, h = g.hero; if (!this.herd.length) { if ((this.herdT -= dt) < 0 && g.calm > 6) this.pasture(); return; }
    // on the way of the wind a deer notices sooner; crouching behind it, hardly at all
    const keen = 27 * h.stealth * (0.6 + 0.4 * g.weather.sight); let near = false;
    for (let i = this.herd.length - 1; i >= 0; i--) {
      const d = this.herd[i], b = d.b, q = len(b.x - h.x, b.z - h.z); if (d.dead) { d.dead += dt; if (d.dead > 5) b.glow = -Math.min(1, (d.dead - 5) / 1.6); this.show(d, dt); if (d.dead > 6.7) { b.dispose(); this.herd.splice(i, 1); } continue; }
      if (q > 210) { b.dispose(); this.herd.splice(i, 1); continue; } if (q < 120) near = true; d.t -= dt;
      if (d.does !== 'run') { if (q < keen) { for (const o of this.herd) if (!o.dead) this.bolt(o, h.x, h.z); if (g.eyeDist(b) < 40) g.audio.at('hoof', b.x, b.y, b.z, 0.5); } else if (q < keen * 1.7 && d.does !== 'look') { d.does = 'look'; d.t = 1.5 + Math.random() * 2; } else for (let k = 0; k < g.mobs.length; k++) { const m = g.mobs[k]; if (m.alive && len(m.x - b.x, m.z - b.z) < 13) { this.bolt(d, m.x, m.z); break; } } }
      b.gaze = 0; if (d.does === 'run') { if (d.t < 0 && q > 45) { d.does = 'look'; d.t = 2 + Math.random() * 3; } else if (q < 35) d.to += angle(Math.atan2(b.x - h.x, b.z - h.z) - d.to) * Math.min(1, dt * 1.2); this.walk(d, 11.5, dt); }
      else if (d.does === 'walk') { if (d.t < 0) { d.does = 'eat'; d.t = 4 + Math.random() * 8; } this.walk(d, 0.9, dt); } else { b.gaze = d.does === 'look' ? clamp(angle(Math.atan2(h.x - b.x, h.z - b.z) - b.yaw), -1.3, 1.3) : 0; if (d.t < 0) { const o = this.herd[0].b, away = len(o.x - b.x, o.z - b.z) > 12; d.does = d.does === 'eat' && Math.random() < 0.35 ? 'look' : Math.random() < 0.6 ? 'walk' : 'eat'; d.t = 1.5 + Math.random() * 4; d.to = away ? Math.atan2(o.x - b.x, o.z - b.z) : Math.random() * 6.28; } this.walk(d, 0, dt); }
      this.show(d, dt);
    }
    if (!near && this.herd.every((d) => !g.sees(d.b.x, d.b.y + 1, d.b.z, 2))) { for (const d of this.herd) d.b.dispose(); this.herd.length = 0; this.herdT = 12; }
  }

  // ---- the white stag -------------------------------------------------------------------------------------------------
  /** It comes with the mist or at dawn, and knows where something was left behind. */
  private omen(dt: number) {
    const g = this.g, h = g.hero, w = this.guide;
    if (!w) {
      if ((this.guideT -= dt) > 0) return; this.guideT = 9; const hour = g.engine.sky.hour; if (g.calm < 15 || h.riding || g.mode !== 'fight' || !(g.weather.haze > 0.5 || (hour > 5 && hour < 8)) || Math.random() > 0.35) return;
      let c: (typeof g.war.chests)[number] | null = null, s = 460; for (const o of g.war.chests) { if (o.zone || o.opened) continue; const d = h.distTo(o); if (d > 70 && d < s) { s = d; c = o; } } if (!c) return; const at = c, p = this.find(24, 38, (x, z) => this.clear(x, z, 15) && g.solids.ray(h.x, h.y + 1.5, h.z, (x - h.x) / len(x - h.x, z - h.z), 0, (z - h.z) / len(x - h.x, z - h.z), 20) > 19); if (!p) return;
      const path = (g.nav.path(p[0], p[1], at.x, at.z, 6000) ?? []) as P2[]; if (path.length < 2 || len(path[path.length - 1][0] - at.x, path[path.length - 1][1] - at.z) > 14) return; this.guide = { d: this.make(p[0], p[1], true, true), path, i: 0, at, there: false }; this.guide.d.does = 'look'; this.guide.d.b.yaw = Math.atan2(h.x - p[0], h.z - p[1]); g.hud.toast('Un ciervo blanco te mira'); g.audio.at('eco', p[0], h.y + 1.5, p[1], 0.5); return;
    }
    const b = w.d.b, q = h.distTo(b); if (q > 150 || g.calm < 0.5) { this.vanish(); return; } if (!w.there && len(b.x - w.at.x, b.z - w.at.z) < 5) w.there = true;
    if (w.there) { w.d.does = 'look'; this.walk(w.d, 0, dt); if (q < 11) { this.vanish(); return; } }
    else {
      while (w.i < w.path.length - 1 && len(w.path[w.i][0] - b.x, w.path[w.i][1] - b.z) < 2.2) w.i++; const go = q < 19 || (w.d.does === 'walk' && q < 30); w.d.does = go ? 'walk' : 'look'; if (go) w.d.to = Math.atan2(w.path[w.i][0] - b.x, w.path[w.i][1] - b.z); else b.turn += (clamp(angle(Math.atan2(h.x - b.x, h.z - b.z) - b.yaw), -1, 1) - b.turn) * Math.min(1, dt * 2);
      this.walk(w.d, go ? clamp(14 - q * 0.45, 3.2, 10.5) : 0, dt);
    }
    if (Math.random() < dt * 9) g.fx.emit(5, b.x, b.y + 1, b.z, { v: 0.2, up: 0.4, s: 0.06, life: 1.4, c: [0.7, 0.85, 1.1], r: 0.7 }); g.fx.lamps.push({ x: b.x, y: b.y + 1.2, z: b.z, r: 7, c: [0.5, 0.62, 0.85] }); this.show(w.d, dt);
  }
  private vanish() { const g = this.g, w = this.guide; if (!w) return; const b = w.d.b; g.fx.emit(5, b.x, b.y + 1, b.z, { n: 40, v: 1.4, up: 1.4, s: 0.12, life: 1.5, c: [0.7, 0.85, 1.2], r: 0.7 }); g.fx.flashLight(b.x, b.y + 1.2, b.z, 9, [2, 2.6, 4], 0.6); g.audio.at('eco', b.x, b.y + 1, b.z, 0.5); b.dispose(); this.guide = null; this.guideT = 700; }

  // ---- birds ------------------------------------------------------------------------------------------------------------
  private bird(x: number, y: number, z: number): Bird { return { x, y, z, vx: 0, vy: 0, vz: 0, yaw: Math.random() * 6.28, pitch: 0, beat: Math.random() * 6, amp: 0, fold: 1, t: Math.random() * 3, r: 9 + Math.random() * 17, a: Math.random() * 6.28, h: 11 + Math.random() * 13, s: 0.85 + Math.random() * 0.3 }; }
  private shore() {
    const g = this.g, h = g.hero; this.gullT = 4; const f = this.gulls; if (f && len(f.x - h.x, f.z - h.z) < 170 && g.engine.sky.dark < 0.7 && g.weather.rain < 0.8) return; this.gulls = null; if (h.y > 24 || g.engine.sky.dark > 0.5 || g.weather.rain > 0.6) return;
    for (let k = 0; k < 12; k++) { const a = Math.random() * 6.28, r = 45 + Math.random() * 60, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r; if (g.ground.y(x, z) > -1.2 || len(x, z) < 650) continue; this.gulls = { kind: 'gull', x, z, up: true, t: 0, list: Array.from({ length: 7 }, () => { const b = this.bird(x, 20, z); b.fold = 0; return b; }) }; return; }
  }
  private land() { const g = this.g; this.crowT = 30 + Math.random() * 40; if (g.engine.sky.dark > 0.6 || g.weather.rain > 0.5) return; const p = this.find(38, 90, (x, z) => g.ground.road(x, z) + g.ground.yard(x, z) > 0.45 && g.ground.y(x, z) > 2 && g.ground.up(x, z) > 0.95 && g.nav.open(x, z)); if (!p) { this.crowT = 6; return; } const n = 6 + Math.floor(Math.random() * 6); this.crows = { kind: 'crow', x: p[0], z: p[1], up: false, t: 0, list: Array.from({ length: n }, () => { const a = Math.random() * 6.28, r = 0.6 + Math.random() * 4, x = p[0] + Math.sin(a) * r, z = p[1] + Math.cos(a) * r; return this.bird(x, g.solids.floor(x, z, g.ground.y(x, z) + 0.6), z); }) }; }
  private flush(f: Flock, x: number, z: number) {
    const g = this.g; f.up = true; f.t = 0; for (const b of f.list) { const a = Math.atan2(b.x - x, b.z - z) + (Math.random() - 0.5) * 1.3, v = 5 + Math.random() * 3; b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = 3.5 + Math.random() * 2.5; b.t = Math.random() * 0.45; } g.audio.at('aleteo', f.x, g.ground.y(f.x, f.z) + 1, f.z, 1); g.audio.at('graznido', f.x, g.ground.y(f.x, f.z) + 3, f.z, 0.9);
    // the enemy knows what a startled flock means
    for (const m of g.mobs) if (m.alive && m.side === 1 && m.alert <= 0 && !m.asleep && len(m.x - f.x, m.z - f.z) < 42) { m.alert = 7; m.face = m.yawTo(f); }
  }
  private fly(dt: number) {
    const g = this.g, h = g.hero; if ((this.gullT -= dt) < 0) this.shore(); if (!this.crows && (this.crowT -= dt) < 0 && g.calm > 5) this.land(); const G = this.gulls, C = this.crows;
    if (G) for (const b of G.list) { const v = (7 + b.s * 2) / b.r; b.a += v * dt * (b.s > 1 ? 1 : -1); const way = b.s > 1 ? 1 : -1, y = b.h + Math.sin(b.a * 0.7 + b.r) * 2.5; b.pitch = (y - b.y) * 0.05; b.x = G.x + Math.sin(b.a) * b.r; b.z = G.z + Math.cos(b.a) * b.r * 1.35; b.y = y; b.yaw = Math.atan2(Math.cos(b.a) * way, -Math.sin(b.a) * way * 1.35); b.t -= dt; if (b.t < -1.6) b.t = 2 + Math.random() * 5; const flap = b.t < 0; b.amp += ((flap ? 0.62 : 0.1) - b.amp) * Math.min(1, dt * 4); b.beat += dt * (flap ? 11 : 2); this.birds.put(b.x, b.y, b.z, 0.8 * b.s, b.yaw, b.pitch, b.beat, b.amp, 0, GULL); }
    if (!C) return; const q = len(C.x - h.x, C.z - h.z); C.t += dt; if (q > 150 || (C.up && C.t > 11)) { this.crows = null; return; }
    if (!C.up) { if (q < (h.crouching ? 5 : len(h.vx, h.vz) > 5 ? 17 : 11)) this.flush(C, h.x, h.z); else { for (const m of g.mobs) if (m.alive && len(m.x - C.x, m.z - C.z) < 8) { this.flush(C, m.x, m.z); break; } if ((this.cawT -= dt) < 0) { this.cawT = 5 + Math.random() * 9; g.audio.at('graznido', C.x, g.ground.y(C.x, C.z) + 1, C.z, 0.5); } } }
    for (const b of C.list) {
      b.t -= dt; if (C.up && b.t < 0) { b.fold = Math.max(0, b.fold - dt * 6); b.amp += (0.85 - b.amp) * Math.min(1, dt * 8); b.beat += dt * (C.t < 2 ? 19 : 12); b.vy += ((C.t < 3 ? 3.4 : 0.6) - b.vy) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.yaw += angle(Math.atan2(b.vx, b.vz) - b.yaw) * Math.min(1, dt * 7); b.pitch = clamp(b.vy * 0.09, -0.3, 0.6); }
      else if (!C.up) { if (b.t < 0) { b.t = 0.5 + Math.random() * 2.2; if (Math.random() < 0.4) { b.yaw += (Math.random() - 0.5) * 2; b.x += Math.sin(b.yaw) * 0.18; b.z += Math.cos(b.yaw) * 0.18; } } b.pitch += ((b.t < 0.5 ? -0.75 : 0.12) - b.pitch) * Math.min(1, dt * 12); }
      this.birds.put(b.x, b.y + 0.17 * b.fold, b.z, 0.78 * b.s, b.yaw, b.pitch, b.beat, b.amp, b.fold, CROW);
    }
  }

  // ---- the yard ---------------------------------------------------------------------------------------------------------
  /** Hens keep near their coop, go home when it gets dark or pours, and make way for whoever walks in. */
  private poultry(dt: number) {
    const g = this.g, h = g.hero, E = g.engine.view.camera.position, late = g.engine.sky.dark > 0.55 || g.weather.sort === 'tormenta';
    if ((this.coopT -= dt) < 0) {
      this.coopT = 1; let b: [number, number, number] | null = null, s = 62; for (const c of g.war.coops) { const d = len(c[0] - E.x, c[1] - E.z); if (d < s) { s = d; b = c; } }
      if (b !== this.coop && !(this.coop && b && len(this.coop[0] - E.x, this.coop[1] - E.z) < s + 8)) { this.coop = b; this.hens.length = 0; if (b) for (let k = 0; k < 7; k++) { const a = Math.random() * 6.28, r = 0.8 + Math.random() * 4.5, x = b[0] + Math.sin(a) * r, z = b[1] + Math.cos(a) * r, y = g.ground.y(x, z); if (g.solids.blocked(x, z, 0.2, y + 0.05, 0.4) || g.rooms.where(x, y + 0.5, z)) continue; const cock = !this.hens.some((q) => q.cock); this.hens.push({ x, y, z, yaw: a, tx: x, tz: z, does: 'peck', eye: 0, t: Math.random() * 3, peck: 0, step: 0, go: 0, flap: 0, size: cock ? 1.24 : 0.92 + Math.random() * 0.14, cock, gone: late, c: COATS[cock ? 0 : 1 + Math.floor(Math.random() * 5)] }); } }
      const hour = g.engine.sky.hour; if (this.coop && hour > 5 && hour < 8 && Math.random() < 0.05) g.audio.at('gallo', this.coop[0], h.y + 1, this.coop[1], 1.1);
    }
    const c = this.coop; if (!c) return; if ((this.cluckT -= dt) < 0) { this.cluckT = 1.5 + Math.random() * 5; const q = this.hens[Math.floor(Math.random() * this.hens.length)]; if (q && !q.gone) g.audio.at('cloqueo', q.x, q.y + 0.3, q.z, 0.32); }
    for (const q of this.hens) {
      if (q.gone) { if (!late) { q.gone = false; q.x = c[0]; q.z = c[1]; q.does = 'walk'; q.t = 4; const a = c[2] + (Math.random() - 0.5) * 2, r = 1.5 + Math.random() * 3.5; q.tx = c[0] + Math.sin(a) * r; q.tz = c[1] + Math.cos(a) * r; } else continue; }
      q.t -= dt; if (q.does !== 'run' && (q.eye -= dt) < 0) { q.eye = 0.1 + Math.random() * 0.06; const flee = (u: { x: number; y: number; z: number }, r: number) => { const dx = q.x - u.x, dz = q.z - u.z, d = len(dx, dz); if (d > r || Math.abs(u.y - q.y) > 1.5) return false; const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * 1.1, far = 2 + Math.random() * 2; q.tx = q.x + Math.sin(a) * far; q.tz = q.z + Math.cos(a) * far; q.does = 'run'; q.t = 0.9 + Math.random() * 0.7; if (Math.random() < 0.35) { g.audio.at('cacareo', q.x, q.y + 0.3, q.z, 0.55); g.audio.at('aleteo', q.x, q.y + 0.3, q.z, 0.3); } return true; }, fast = len(h.vx, h.vz); if (!flee(h, fast > 4 ? 2.6 : fast > 0.5 ? 1.5 : 0.8)) { let hit = false; for (const m of g.mobs) if (m.alive && Math.abs(m.x - q.x) < 2 && flee(m, 1.5)) { hit = true; break; } if (!hit) for (const f of g.war.folk) if (Math.abs(f.x - q.x) < 1 && flee(f, 0.75)) break; } }
      if (late && q.does !== 'run') { q.does = 'home'; q.tx = c[0]; q.tz = c[1]; if (len(q.x - c[0], q.z - c[1]) < 0.4) { q.gone = true; continue; } }
      else if (q.t < 0) { const walk = q.does === 'peck' || q.does === 'run' ? Math.random() < 0.45 : false; q.does = walk ? 'walk' : 'peck'; q.t = walk ? 1.2 + Math.random() * 3 : 1.6 + Math.random() * 5; if (walk) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 5.5; q.tx = c[0] + Math.sin(a) * r; q.tz = c[1] + Math.cos(a) * r; if (g.rooms.where(q.tx, q.y + 0.5, q.tz)) { q.does = 'peck'; q.t = 1; } } }
      const dx = q.tx - q.x, dz = q.tz - q.z, d = len(dx, dz), pace = q.does === 'peck' || d < 0.15 ? 0 : q.does === 'run' ? 2.6 : 0.42; if (pace && d > 0.15) q.yaw += clamp(angle(Math.atan2(dx, dz) - q.yaw), -dt * 7, dt * 7); else if (q.does === 'walk') q.t = Math.min(q.t, 0); q.go += (pace - q.go) * Math.min(1, dt * 9);
      if (q.go > 0.02) { const p = { x: q.x + Math.sin(q.yaw) * q.go * dt, z: q.z + Math.cos(q.yaw) * q.go * dt }; g.solids.push(p, 0.16, q.y + 0.02, 0.36); q.x = p.x; q.z = p.z; q.step += (q.go * dt) / 0.062; } q.y += (g.solids.floor(q.x, q.z, q.y, 0.24) - q.y) * Math.min(1, dt * 14);
      // two or three pecks, then a look about
      const beat = q.t * 2.1 + q.size * 9, down = q.does === 'peck' && Math.sin(beat * 0.55) > -0.15 ? Math.max(0, Math.sin(beat * 3.1)) ** 0.6 : 0; q.peck += (down - q.peck) * Math.min(1, dt * 16); q.flap += ((q.does === 'run' ? 1 : 0) - q.flap) * Math.min(1, dt * 8);
      if (g.sees(q.x, q.y + 0.2, q.z, 0.4)) this.yard.put(q.x, q.y, q.z, q.size, q.yaw, q.peck, q.step, Math.min(1, q.go * 2.2), q.flap, q.c);
    }
  }

  update(dt: number) { this.graze(dt); this.omen(dt); this.fly(dt); this.poultry(dt); this.birds.flush(); this.yard.flush(); }
}
