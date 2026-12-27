import * as T from 'three';
import { L } from '../gfx/bolts.js';
import type { Hold } from '../gfx/figure.js';
import { PART, SHAPES, type GunId } from '../gfx/foci.js';
import type { Game, Hit } from './game.js';
import type { Hero } from './hero.js';
import { angle, clamp, type Mob, type Unit } from './unit.js';
import { len, len3 } from '../world/metric.js';

export type { GunId } from '../gfx/foci.js';
type RGB = [number, number, number];
export interface GunDef {
  name: string; text: string; where: string; icon: string;
  kind: 'semi' | 'auto' | 'shot' | 'lob' | 'snipe' | 'beam';
  dmg: number; /** Shots per second. */ rate: number; mag: number; reload: number; /** Cone from the hip and aiming, radians. */ hip: number; ads: number; pellets: number; range: number; /** Extra multiplier on a head hit, over the usual one. */ head: number; kick: number; zoom: number; push: number; stun: number; c: RGB;
  /** Won at levels 3 and 5. */ traits: [string, string];
}
export const GUNS: Record<GunId, GunDef> = {
  colmillo: { name: 'Colmillo', text: 'Un disparo cada vez. En la cabeza hace mucho más daño.', where: 'Te lo da Maren en la playa.', icon: 'M3 8h15v4H11l-1 3H7l-1 5H3l1.500-8H3zM18 9h3v2h-3M9 8V6h4v2', kind: 'semi', dmg: 34, rate: 4.2, mag: 8, reload: 1.35, hip: 0.013, ads: 0.0012, pellets: 1, range: 90, head: 1.35, kick: 1.5, zoom: 16, push: 2, stun: 0.25, c: [1.5, 0.62, 0.16], traits: ['Cada tiro a la cabeza devuelve una runa al tambor.', 'El sexto acierto seguido estalla.'] },
  enjambre: { name: 'Enjambre', text: 'Dispara muy rápido. De lejos pierde puntería.', where: 'Te lo da Oria en Aliso.', icon: 'M2 9h13l2 2h5v2h-5l-2 1h-3v5H9l-1-5H6l-3 4H1l2-6zM12 9V6h2v3', kind: 'auto', dmg: 11.5, rate: 11.5, mag: 34, reload: 1.7, hip: 0.034, ads: 0.0085, pellets: 1, range: 70, head: 1, kick: 0.38, zoom: 14, push: 0.5, stun: 0.12, c: [0.3, 0.95, 1.5], traits: ['Diez runas más en el cargador.', 'Las runas que dan en un muro saltan al enemigo más cercano.'] },
  trueno: { name: 'Trueno', text: 'Suelta nueve disparos a la vez. De cerca no hay quien lo aguante.', where: 'Te lo da Ysolde en la mina.', icon: 'M2 8h20v2H12l-1 2h11v2H10l-2 1-3 4H2l2-6zM14 14v2h5v-2', kind: 'shot', dmg: 12.5, rate: 1.35, mag: 6, reload: 2, hip: 0.075, ads: 0.05, pellets: 9, range: 32, head: 0.75, kick: 3.4, zoom: 9, push: 2.2, stun: 0.5, c: [1.6, 1.05, 0.35], traits: ['Derriba a quien esté a menos de cuatro metros.', 'Cada baja recarga dos cartuchos.'] },
  rugido: { name: 'Rugido', text: 'Lanza una brasa que rebota y estalla. Va muy bien contra grupos.', where: 'Se consigue al vencer al Coloso.', icon: 'M3 8h14a4 4 0 010 8h-6l-1 4H7l-1-4H3zM17 12m-2 0a2 2 0 104 0 2 2 0 10-4 0M21 7l2-2M22 12h2M21 17l2 2', kind: 'lob', dmg: 82, rate: 1.5, mag: 5, reload: 2.4, hip: 0.012, ads: 0.004, pellets: 1, range: 70, head: 1, kick: 2.6, zoom: 9, push: 8, stun: 0.9, c: [1.7, 0.42, 0.08], traits: ['Al estallar suelta otras tres brasas.', 'Deja el suelo ardiendo.'] },
  ojo: { name: 'Ojo de Cuervo', text: 'Para disparar desde muy lejos. Atraviesa a todos los que estén en línea.', where: 'Te lo da Hroald en el Paso del Cuervo.', icon: 'M1 12h22v1.500H12l-1 2H8l-1.500 3.500H3l1.500-5H1zM8 8h8v2.500H8z', kind: 'snipe', dmg: 150, rate: 1.05, mag: 4, reload: 2.1, hip: 0.045, ads: 0, pellets: 1, range: 260, head: 1.5, kick: 3.8, zoom: 44, push: 4, stun: 0.8, c: [0.75, 0.55, 1.7], traits: ['Al apuntar, el tiempo se frena un momento.', 'Una baja a la cabeza devuelve la runa.'] },
  aliento: { name: 'Aliento', text: 'Un rayo continuo que salta de un enemigo a otro.', where: 'Se gana en la grieta del santuario.', icon: 'M3 10h9l3-3h2l-1 3 6-3-3 5 3 5-6-3 1 3h-2l-3-3H9l-1.500 5H4l1-5H3z', kind: 'beam', dmg: 10.5, rate: 10, mag: 60, reload: 1.8, hip: 0, ads: 0, pellets: 1, range: 24, head: 1, kick: 0.05, zoom: 7, push: 0.25, stun: 0.12, c: [0.35, 1.45, 0.7], traits: ['Salta a dos enemigos más.', 'Te cura una parte del daño.'] },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
/** Shards to go from a level to the next one. */
export const TEMPER = [0, 10, 22, 40, 65];
export interface ArsenalSave { own: Array<[GunId, number]>; cur: GunId | null; shards: number }

interface Ember { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; hops: number; dmg: number; small: boolean; c: RGB }
interface Pool { x: number; y: number; z: number; r: number; t: number; tick: number; dmg: number }
const V = () => new T.Vector3();

/** Foci: aiming, firing, reloading and the hands that hold them. */
export class Arsenal {
  readonly own = new Map<GunId, number>(); readonly ammo = new Map<GunId, number>(); cur: GunId | null = null; last: GunId = 'colmillo'; shards = 0;
  /** Gifts of the Umbral, multipliers for one run. */
  readonly boon = { dmg: 1, rate: 1, mag: 1, reload: 1, chain: 0, blast: 0, leech: 0, burn: 0, frost: 0 };
  /** 0–1 while reloading; `sweet` is the window for a perfect one. */
  load = 0; readonly sweet: [number, number] = [0.46, 0.62]; hot = 0; bloom = 0; private missed = false; private cool = 0; private raise = 1; private from: GunId | null = null; private streak = 0; private kickZ = 0; private kickA = 0; private spin = 0; private spinTo = 0; private slide = 0; private flashT = 0; private swayX = 0; private swayY = 0; private bob = 0; private beamT = 0; private climb = 0; private dry = 0; private slowed = 0;
  private readonly embers: Ember[] = []; private readonly pools: Pool[] = []; private readonly tip = V(); private readonly o = V(); private readonly d = V(); private readonly m = new T.Matrix4(); private readonly q = new T.Quaternion(); private readonly e = new T.Euler(); private readonly v = V(); private readonly ONE = new T.Vector3(1, 1, 1); private readonly FLIP = new T.Matrix4().makeScale(1, 1, -1);

  constructor(private readonly g: Game, private readonly h: Hero) { }
  begin(s?: ArsenalSave) { if (!s) return; this.shards = s.shards; for (const [id, lv] of s.own) if (GUNS[id]) { this.own.set(id, clamp(lv, 1, 5)); this.ammo.set(id, this.size(id)); } if (s.cur && this.own.has(s.cur)) { this.cur = s.cur; this.last = s.cur; } }
  save(): ArsenalSave { return { own: [...this.own], cur: this.cur, shards: this.shards }; }
  /** The quick reload was mistimed. */
  get fumbled() { return this.missed; }
  get def() { return this.cur ? GUNS[this.cur] : null; }
  level(id: GunId) { return this.own.get(id) ?? 0; }
  size(id: GunId) { return Math.round((GUNS[id].mag + (id === 'enjambre' && this.level(id) >= 3 ? 10 : 0)) * this.boon.mag); }
  power(id: GunId, lv = this.level(id)) { return GUNS[id].dmg * (1 + (lv - 1) * 0.15); }
  give(id: GunId, lv = 1) { if (this.own.has(id)) return false; this.own.set(id, lv); this.ammo.set(id, this.size(id)); this.draw(id); return true; }
  temper(id: GunId) { const lv = this.level(id), n = TEMPER[lv]; if (!lv || lv >= 5 || this.shards < n) return false; this.shards -= n; this.own.set(id, lv + 1); this.ammo.set(id, this.size(id)); return true; }
  /** Null puts the foci away and brings the steel back. */
  draw(id: GunId | null) { if (id === this.cur || (id && !this.own.has(id))) return; this.from = this.cur; this.cur = id; if (id) this.last = id; this.raise = 0; this.load = 0; this.bloom = 0; this.cool = Math.max(this.cool, 0.22); this.h.cancel(); this.h.charge = 0; this.h.blocking = false; this.g.audio.play('cambio', 0.5); }
  private cycle(n: number) { const l: Array<GunId | null> = [null, ...GUN_IDS.filter((i) => this.own.has(i))], i = l.indexOf(this.cur); this.draw(l[(i + n + l.length) % l.length]); }

  // ---- control --------------------------------------------------------------------------------------
  /** Returns true while a focus is in the hero's hands. */
  update(dt: number, real: number): boolean {
    const g = this.g, h = this.h, I = g.input; this.cool -= dt; this.flashT -= dt; this.slowed -= real; this.hot = 0; this.dry -= dt; this.fly(dt);
    if (this.own.size && !h.riding && !g.works.pick) {
      if (I.wheel) this.cycle(I.wheel > 0 ? 1 : -1); if (I.hit('Digit4')) this.draw(this.cur ? null : this.last); GUN_IDS.forEach((id, i) => { if (I.hit(`Digit${(i + 5) % 10}`)) this.draw(id); });
    }
    this.raise = Math.min(1, this.raise + dt * 4.6); const id = this.cur; if (!id) return false; const D = GUNS[id];
    const free = !h.busy && h.dodge <= 0.12 && !h.act && !h.leaping, rmb = I.down('M2') && !h.riding && this.load === 0; h.blocking = false;
    const was = h.aiming; h.aiming += ((rmb && free ? 1 : 0) - h.aiming) * Math.min(1, dt * (D.kind === 'snipe' ? 10 : 14)); if (id === 'ojo' && was < 0.6 && h.aiming >= 0.6 && this.level(id) >= 3 && this.slowed <= 0) { this.slowed = 6; g.slowmo(0.45, 0.9); }
    this.bloom = Math.max(0, this.bloom - dt * (0.05 + this.bloom * 5)); if (this.climb > 0) { const b = Math.min(this.climb, dt * (0.05 + this.climb * 4)); this.climb -= b; h.camPitch += b * 0.6; }
    const n = this.ammo.get(id) ?? 0, max = this.size(id);
    if (this.load > 0) this.reloading(dt, id, D, max);
    else if (I.hit('KeyR') && n < max) this.begin2(id);
    if (!free || this.load > 0 || this.raise < 0.75) return true;
    const want = D.kind === 'auto' || D.kind === 'beam' ? I.down('M0') : I.hit('M0') || (I.down('M0') && this.cool < -0.12 && D.kind !== 'snipe');
    if (!want) return true; if (n <= 0) { if (this.dry <= 0) { g.audio.play('vacio', 0.5); this.dry = 0.4; } this.begin2(id); return true; }
    if (D.kind === 'beam') { this.hot = 1; this.beam(dt, id, D); return true; }
    if (this.cool > 0) return true; this.cool = 1 / (D.rate * this.boon.rate * (h.ult > 0 ? 1.25 : 1)); this.ammo.set(id, n - 1); this.shoot(id, D); if (n === 1) this.dry = 0.25;
    return true;
  }
  private begin2(id: GunId) { if (this.load > 0 || (this.ammo.get(id) ?? 0) >= this.size(id)) return; this.load = 1e-4; this.missed = false; this.g.audio.play('cargaA', 0.55); }
  private reloading(dt: number, id: GunId, D: GunDef, max: number) {
    const g = this.g, was = this.load; this.load += dt / (D.reload * this.boon.reload * (1 - Math.min(0.3, (this.h.perks.focus ?? 0) * 0.05)));
    if (g.input.hit('KeyR') && was > 0.08 && !this.missed) { if (was >= this.sweet[0] && was <= this.sweet[1]) { this.load = 1; this.h.focus = Math.max(this.h.focus, 0.9); g.hud.word('Carga perfecta'); g.audio.play('cabeza', 0.5); } else { this.missed = true; g.audio.play('vacio', 0.4); } }
    if (was < 0.62 && this.load >= 0.62) g.audio.play('cargaB', 0.55); if (this.load >= 1) { this.load = 0; this.ammo.set(id, max); }
  }

  // ---- shots ------------------------------------------------------------------------------------------
  private cone(): number { const D = this.def!, h = this.h, v = len(h.vx, h.vz), move = h.grounded ? Math.min(1, v / 7) * 0.35 : 0.7; return (D.hip + (D.ads - D.hip) * h.aiming) * (1 + move * (1 - h.aiming * 0.8)) * (h.crouching ? 0.7 : 1) + this.bloom * (1 - h.aiming * 0.6); }
  /** Reticle opening in pixels. */
  get gap() { const f = this.g.engine.view.camera.fov; return this.cur ? 5 + (Math.tan(this.cone()) / Math.tan((f * Math.PI) / 360)) * innerHeight * 0.5 : 9; }
  /** From the eye, past the hero's own shoulder. */
  private ray(spread: number) { const S = this.h.rig.sight, d = this.d.copy(S.d); this.o.copy(S.o); if (spread > 0) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread, l = len(d.x, d.z) || 1; this.v.set(-d.z / l, 0, d.x / l); d.addScaledVector(this.v, Math.cos(a) * r); d.y += Math.sin(a) * r; d.normalize(); } return S.skip; }
  private dmg(id: GunId) { return this.power(id) * this.h.damage() * this.boon.dmg; }

  private shoot(id: GunId, D: GunDef) {
    const g = this.g, h = this.h, sp = this.cone(), s = this.level(id); this.flashT = 0.045; this.kickZ = Math.min(1.5, this.kickZ + D.kick * 0.32); this.kickA = Math.min(1.2, this.kickA + D.kick * 0.22); this.spinTo += Math.PI / 3; this.slide = 1; this.bloom = Math.min(0.06, this.bloom + D.kick * 0.0042);
    const up = D.kick * 0.0072 * (1 - h.aiming * 0.35); h.camPitch -= up; this.climb = Math.min(0.12, this.climb + up); h.camYaw += (Math.random() - 0.5) * up * 0.7; h.shake = Math.max(h.shake, D.kick * 0.055); if (h.fig && !h.firstEye) h.fig.action('2H_Ranged_Shoot', 2.6, true, 0.1, 0.03);
    this.muzzle(); const M = this.tip; g.audio.play(id, id === 'enjambre' ? 0.5 : 0.75); g.fx.flashLight(M.x, M.y, M.z, 7 + D.kick, D.c.map((v) => v * (id === 'enjambre' ? 0.9 : 2.4)) as RGB, 0.07); if (id !== 'enjambre' || Math.random() < 0.35) g.fx.emit(0, M.x, M.y, M.z, { n: D.kick > 2 ? 4 : 1, v: 0.5, up: 0.5, s: 0.07, gs: 0.3, life: 0.6, c: [0.55, 0.5, 0.48], a: 0.22 });
    if (D.kind === 'lob') { this.ray(sp); const v = 30, t = this.aimPoint(D.range), dx = t.x - M.x, dy = t.y - M.y, dz = t.z - M.z, l = len3(dx, dy, dz) || 1; this.embers.push({ x: M.x, y: M.y, z: M.z, vx: (dx / l) * v, vy: (dy / l) * v + 2.2, vz: (dz / l) * v, t: 0, hops: 0, dmg: this.dmg(id), small: false, c: D.c }); return; }
    const crit = Math.random() < h.critChance(), base = this.dmg(id); let any = false, headKill = false, kills = 0;
    const tally = new Map<Unit, { n: number; head: boolean; at: RGB; dir: RGB; t: number }>();
    for (let k = 0; k < D.pellets; k++) {
      const skip = this.ray(sp), hits = g.trace(this.o, this.d, D.range, 0, skip, D.kind === 'snipe' ? 9 : 1), end = hits.end; if (!g.beyond && sp === 0) g.fauna.shot(this.o, this.d, end); const dir: RGB = [this.d.x, this.d.y, this.d.z];
      for (const u of hits.units) { const fall = D.kind === 'shot' ? clamp(1.25 - u.t / D.range, 0.25, 1) : D.kind === 'auto' ? clamp(1.3 - u.t / D.range, 0.45, 1) : 1, e = tally.get(u.unit); if (e) { e.n += fall; e.head ||= u.head; } else tally.set(u.unit, { n: fall, head: u.head, at: [this.o.x + this.d.x * u.t, this.o.y + this.d.y * u.t, this.o.z + this.d.z * u.t], dir, t: u.t }); }
      const to: RGB = [this.o.x + this.d.x * end, this.o.y + this.d.y * end, this.o.z + this.d.z * end]; if (D.kind === 'snipe') { g.bolts.arc([M.x, M.y, M.z], to, D.c, 0.05, 0.2); g.bolts.tracer([M.x, M.y, M.z], to, D.c, 0.07, 0.3); } else if (k < 6) g.bolts.tracer([M.x, M.y, M.z], to, D.c, D.kind === 'auto' ? 0.028 : 0.035, 0.05 + end * 0.0012);
      if (hits.wall && end < D.range - 0.5) { this.scar(to, dir, D, id); if (id === 'enjambre' && s >= 5) this.ricochet(to, base * 0.6, D.c); }
    }
    for (const [u, e] of tally) {
      any = true; const near = id === 'trueno' && s >= 3 && e.t - h.rig.sight.skip < 4.6, hit: Hit = { shot: true, head: e.head && !u.spec.boss, crit, push: D.push * e.n, stun: near ? 1.3 : D.stun, heavy: D.kind === 'snipe' || near || (D.kind === 'shot' && e.n > 5), dir: [e.dir[0], e.dir[2]], at: e.at };
      const ok = this.land(u, base * e.n * (e.head ? D.head : 1), hit); if (ok) { kills++; if (e.head) headKill = true; } if (e.head && id === 'colmillo' && s >= 3) this.ammo.set(id, Math.min(this.size(id), (this.ammo.get(id) ?? 0) + 1));
      if (id === 'colmillo' && s >= 5 && ++this.streak >= 6) { this.streak = 0; this.boom(e.at[0], e.at[1], e.at[2], 3.4, base * 1.1, D.c); }
    }
    if (!any) this.streak = 0; if (kills && id === 'trueno' && s >= 5) this.ammo.set(id, Math.min(this.size(id), (this.ammo.get(id) ?? 0) + kills * 2)); if (headKill && id === 'ojo' && s >= 5) this.ammo.set(id, Math.min(this.size(id), (this.ammo.get(id) ?? 0) + 1));
    if (!any && h.side === 0) { const p = this.aimPoint(D.range); g.war.hitGate(p.x, p.y, p.z, base * D.pellets * 0.35); }
  }
  private aimPoint(max: number) { const g = this.g, h = g.trace(this.o, this.d, max, 0, this.h.rig.sight.skip, 1), t = h.units[0]?.t ?? h.end; return { x: this.o.x + this.d.x * t, y: this.o.y + this.d.y * t, z: this.o.z + this.d.z * t }; }
  /** Hurts, sounds and effects of the gifts. Returns true on a kill. */
  private land(u: Unit, dmg: number, hit: Hit): boolean {
    const g = this.g, h = this.h, B = this.boon, alive = u.alive; const d = g.hurt(u, dmg, h, hit); if (!alive || d <= 0) return false; const dead = !u.alive; g.audio.play(dead ? 'baja' : hit.head ? 'cabeza' : 'toque', dead ? 0.6 : hit.head ? 0.6 : 0.35);
    if (B.leech) h.hp = Math.min(h.max, h.hp + d * B.leech); if (B.burn && !dead) { u.burn = 3; u.burnDps = Math.max(u.burnDps, 5 * B.burn * h.damage()); u.lastFrom = h; } if (B.frost && !dead && !u.spec.boss && Math.random() < 0.04 * B.frost) { u.frozen = 1.6; u.cancel(); }
    if (B.chain && Math.random() < 0.18 * B.chain) { let from = u; for (const m of g.mobs) { if (m === u || !m.alive || m.side === 0 || m.distTo(from) > 9) continue; g.bolts.arc([from.x, from.y + 1.1, from.z], [m.x, m.y + 1.1, m.z], [0.5, 0.8, 1.7], 0.05, 0.16); g.hurt(m, dmg * 0.6, h, { quiet: true, shot: true, stun: 0.3 }); from = m; break; } }
    if (dead && B.blast) this.boom(u.x, u.y + 0.8, u.z, 2.6 + B.blast * 0.5, 26 * B.blast * h.damage(), [1.6, 0.5, 0.12]); return dead;
  }
  private boom(x: number, y: number, z: number, r: number, dmg: number, c: RGB) { const g = this.g; g.fx.boom(x, y - 0.3, z, r * 0.7, [Math.min(1, c[0]), c[1] * 0.7, c[2]]); g.wave(x, z, r * 1.2, [c[0], c[1], c[2]], 0.35); g.audio.at('boomG', x, y, z, Math.min(1, 0.4 + r * 0.12)); g.area(this.h, x, y, z, r, dmg, { push: 6, stun: 0.6, heavy: true, shot: true }); const d = len3(x - this.h.x, y - this.h.y, z - this.h.z); this.h.shake = Math.max(this.h.shake, clamp(0.9 - d / 18, 0, 0.7)); }
  private scar(p: RGB, d: RGB, D: GunDef, id: GunId) { const g = this.g, n = g.solids.face(p[0], p[1], p[2]), big = D.kind === 'snipe' || D.kind === 'semi'; g.bolts.mark(p[0], p[1], p[2], n[0], n[1], n[2], D.kind === 'snipe' ? 0.2 : big ? 0.13 : 0.075, D.c, g.engine.time); g.fx.hit(p[0], p[1], p[2], [n[0] - d[0] * 0.3, n[1] + 0.2, n[2] - d[2] * 0.3], 'stone', big ? 0.7 : 0.35); if (Math.random() < 0.25) g.audio.at('rebote', p[0], p[1], p[2], 0.4); void id; }
  private ricochet(p: RGB, dmg: number, c: RGB) { const g = this.g; let b: Mob | null = null, s = 8.5; for (const m of g.mobs) { if (!m.alive || m.side === 0 || m.hidden) continue; const d = len3(m.x - p[0], m.y + 1 - p[1], m.z - p[2]); if (d < s) { s = d; b = m; } } if (!b) return; g.bolts.tracer(p, [b.x, b.y + b.tall * 0.6, b.z], c, 0.028, 0.09); this.land(b, dmg, { shot: true, push: 0.4 }); }

  private beam(dt: number, id: GunId, D: GunDef) {
    const g = this.g, h = this.h, lv = this.level(id), skip = this.ray(0), hits = g.trace(this.o, this.d, D.range + skip, 0, skip, 1, 0.45), u = hits.units[0]; this.muzzle(); const M = this.tip, a: RGB = [M.x, M.y, M.z], t = u?.t ?? hits.end, to: RGB = u ? [u.unit.x, clamp(this.o.y + this.d.y * t, u.unit.y + 0.3, u.unit.y + u.unit.tall * 0.95), u.unit.z] : [this.o.x + this.d.x * t, this.o.y + this.d.y * t, this.o.z + this.d.z * t];
    g.bolts.zigzag(a, to, D.c, 0.05); g.bolts.line(...a, ...to, 0.028, [1, 1.6, 1.1], L.beam, 0.8); g.fx.lamps.push({ x: to[0], y: to[1], z: to[2], r: 7, c: [1.2, 5, 2.4] }, { x: M.x, y: M.y, z: M.z, r: 5, c: [0.8, 3.4, 1.6] }); this.kickZ = Math.max(this.kickZ, 0.12 + Math.random() * 0.1); if (Math.random() < 0.5) g.fx.emit(1, ...to, { n: 2, v: 3, s: 0.03, life: 0.25, c: [0.5, 1.6, 0.8] });
    const chain: Mob[] = []; if (u) { let from: Unit = u.unit; for (let k = 0; k < 2 + (lv >= 3 ? 2 : 0) + this.boon.chain + +g.weather.live; k++) { let b: Mob | null = null, s = 7.5; for (const m of g.mobs) { if (!m.alive || m.side === 0 || m === u.unit || m.hidden || chain.includes(m)) continue; const d = m.distTo(from) + Math.abs(m.y - from.y); if (d < s) { s = d; b = m; } } if (!b) break; g.bolts.zigzag([from.x, from.y + from.tall * 0.6, from.z], [b.x, b.y + b.tall * 0.6, b.z], D.c, 0.035, 0.8); chain.push(b); from = b; } }
    if ((this.beamT -= dt) > 0) return; const step = 1 / (D.rate * this.boon.rate); this.beamT = step; this.ammo.set(id, Math.max(0, (this.ammo.get(id) ?? 0) - 1)); g.audio.play('aliento', 0.5); this.flashT = 0.05; h.shake = Math.max(h.shake, 0.09); const dmg = this.dmg(id), hit: Hit = { shot: true, push: D.push, stun: D.stun, quiet: true, crit: Math.random() < h.critChance() * 0.5 };
    if (u) { this.land(u.unit, dmg, { ...hit, at: to }); for (const m of chain) this.land(m, dmg * 0.55, hit); if (lv >= 5) h.hp = Math.min(h.max, h.hp + dmg * (0.1 + chain.length * 0.03)); } else if (hits.wall) { this.scar(to, [this.d.x, this.d.y, this.d.z], D, id); g.war.hitGate(...to, dmg * 0.4); }
  }

  // ---- embers and fire on the ground ------------------------------------------------------------------------
  private fly(dt: number) {
    const g = this.g, lv = this.level('rugido');
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i]; e.t += dt; e.vy -= 15 * dt; const sp = len3(e.vx, e.vy, e.vz) || 1, st = sp * dt, u: RGB = [e.vx / sp, e.vy / sp, e.vz / sp]; this.v.set(e.x, e.y, e.z); const dir = new T.Vector3(...u), h = g.trace(this.v, dir, st + 0.12, 0, 0, 1, 0.25); let end = e.t > (e.small ? 0.9 : 2.4) || e.y < g.floorY; const s = h.units[0] ? h.units[0].t : Math.min(st, Math.max(0, h.end - 0.1)); e.x += u[0] * s; e.y += u[1] * s; e.z += u[2] * s;
      if (h.units.length) end = true; else if (h.wall && h.end < st + 0.12) { const n = g.solids.face(e.x + u[0] * 0.12, e.y + u[1] * 0.12, e.z + u[2] * 0.12), k = e.vx * n[0] + e.vy * n[1] + e.vz * n[2]; e.vx = (e.vx - 2 * k * n[0]) * 0.55; e.vy = (e.vy - 2 * k * n[1]) * 0.5; e.vz = (e.vz - 2 * k * n[2]) * 0.55; e.x += n[0] * 0.06; e.y += n[1] * 0.06; e.z += n[2] * 0.06; if (++e.hops > (e.small ? 0 : 1)) end = true; else g.audio.at('rebote', e.x, e.y, e.z, 0.4); }
      const r = e.small ? 0.16 : 0.3; g.fx.emit(2, e.x, e.y, e.z, { n: 2, v: 0.3, s: r, life: 0.16, c: e.c }); if (!e.small) g.fx.emit(0, e.x, e.y, e.z, { n: 1, v: 0.2, s: 0.12, gs: 0.5, life: 0.6, c: [0.25, 0.22, 0.2], a: 0.35 }); g.fx.lamps.push({ x: e.x, y: e.y, z: e.z, r: 7, c: [e.c[0] * 4, e.c[1] * 4, e.c[2] * 4] });
      if (!end) continue; this.embers.splice(i, 1); this.boom(e.x, e.y + 0.2, e.z, e.small ? 2.4 : 4.3, e.dmg, e.c);
      if (!e.small && lv >= 3) for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28; this.embers.push({ x: e.x, y: e.y + 0.3, z: e.z, vx: Math.sin(a) * 6, vy: 6 + Math.random() * 2, vz: Math.cos(a) * 6, t: 0, hops: 0, dmg: e.dmg * 0.35, small: true, c: e.c }); } if (!e.small && lv >= 5) { if (this.pools.length > 5) this.pools.shift(); this.pools.push({ x: e.x, y: g.solids.floor(e.x, e.z, e.y + 0.5), z: e.z, r: 3, t: 5, tick: 0, dmg: e.dmg * 0.1 }); }
    }
    for (let i = this.pools.length - 1; i >= 0; i--) { const p = this.pools[i]; if ((p.t -= dt) <= 0) { this.pools.splice(i, 1); continue; } for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * p.r; g.fx.emit(2, p.x + Math.sin(a) * r, p.y + 0.1, p.z + Math.cos(a) * r, { v: 0.2, up: 1.6, s: 0.22, gs: -0.2, life: 0.5, c: [1.5, 0.42, 0.07] }); } g.fx.lamps.push({ x: p.x, y: p.y + 0.6, z: p.z, r: 9, c: [6, 2, 0.4] }); if ((p.tick -= dt) <= 0) { p.tick = 0.4; for (const m of g.mobs) if (m.alive && m.side !== 0 && len(m.x - p.x, m.z - p.z) < p.r && Math.abs(m.y - p.y) < 2) g.hurt(m, p.dmg, this.h, { dot: true }); } }
  }
  clear() { this.embers.length = this.pools.length = 0; }

  // ---- the focus in the hands ----------------------------------------------------------------------------------
  /** Muzzle of the pose computed last. */
  private muzzle() { return this.tip; }
  private readonly fore = V(); private steady = 0; private readonly grip = { x: 0, y: 0, z: 0 }; /** Metres to the point where barrel and reticle meet. */ private reach = 30;
  /** Sends the left hand to the front grip of a focus carried in the right. */
  support(l: Hold) { const F = this.fore; l.from = 11; l.x = F.x; l.y = F.y; l.z = F.z; l.dx = l.dy = l.dz = 0; return this.cur && this.steady > 0.5; }
  /** The focus in sight of its owner, placed right, up and ahead of the eye, and what the left hand has to do. */ held: { id: GunId; m: T.Matrix4; pull: number; slide: number } | null = null; private readonly hold = { id: 'colmillo' as GunId, m: new T.Matrix4(), pull: 0, slide: 0 };
  /** 0 to 1 as steel goes down to leave its place to a focus, or comes back. */ stow = 0;
  /** After the camera has moved: places the focus and its moving parts. */
  pose(dt: number, first: boolean) {
    const g = this.g, h = this.h, F = g.foci, own = first && h.view === 'first', early = this.raise < 0.5, id = own && early ? this.from : (this.cur ?? (early ? this.from : null)); this.held = null; this.stow = id ? 0 : clamp(early ? this.raise * 2 : 2 - this.raise * 2, 0, 1); if (!id || h.dead || h.riding || g.mode !== 'fight') { F.hide(); return; } const S = SHAPES[id], D = GUNS[id], C = g.engine.view.camera, I = g.input;
    const k = Math.min(1, dt * 14); this.kickZ += (0 - this.kickZ) * Math.min(1, dt * 11); this.kickA += (0 - this.kickA) * Math.min(1, dt * 9); this.spin += (this.spinTo - this.spin) * Math.min(1, dt * 18); this.slide += (0 - this.slide) * Math.min(1, dt * 13); const each = 0.0011 / Math.max(0.2, dt * 60); this.swayX += (clamp(I.dx * each, -0.05, 0.05) - this.swayX) * k; this.swayY += (clamp(I.dy * each, -0.05, 0.05) - this.swayY) * k; const v = len(h.vx, h.vz); this.bob = h.rig.stride;
    const out = own ? (early ? this.raise * 2 : 2 - this.raise * 2) : this.cur ? 1 - this.raise : this.raise * 2, dip = out * out, R = this.load, away = R > 0 ? Math.sin(Math.min(1, R * 1.06) * Math.PI) : 0, A = h.aiming * (1 - dip), run = !h.aiming && v > 6.4 && h.grounded && this.cool < -0.3 && !R ? 1 : 0; this.sprint += (run - this.sprint) * Math.min(1, dt * 9); const s = this.sprint;
    // moving parts
    const P = F.parts, set = (i: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sc = 1) => P[i].compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), new T.Vector3(sc, sc, sc)); set(PART.body, 0, 0, 0); const pull = R > 0 ? clamp(R < 0.4 ? R * 4 : (0.72 - R) * 5, 0, 1) : 0, axis = id === 'colmillo' ? 0.064 : 0.082;
    if (id === 'aliento') { set(PART.drum, 0, 0, 0); P[PART.drum].makeTranslation(0, 0.082, 0.33).multiply(new T.Matrix4().makeRotationZ(g.engine.time * (2 + this.hot * 16))).multiply(new T.Matrix4().makeTranslation(0, -0.082, -0.33)); } else P[PART.drum].makeTranslation(0, axis, 0).multiply(new T.Matrix4().makeRotationZ(this.spin + (R > 0 ? R * 14 : 0))).multiply(new T.Matrix4().makeTranslation(0, -axis, 0));
    set(PART.mag, 0, -pull * 0.22, -pull * 0.05, -pull * 0.5); set(PART.slide, 0, 0, -this.slide * (id === 'trueno' ? 0.085 : id === 'ojo' ? 0.07 : 0.022) - (R > 0.72 ? Math.sin((R - 0.72) * 11) * 0.06 : 0)); const fl = this.flashT > 0 && D.kind !== 'beam' ? 0.8 + Math.random() * 0.7 : 0.0001; P[PART.flash].makeTranslation(...S.tip).multiply(new T.Matrix4().makeRotationZ(Math.random() * 6)).multiply(new T.Matrix4().makeScale(fl, fl, fl)).multiply(new T.Matrix4().makeTranslation(-S.tip[0], -S.tip[1], -S.tip[2]));
    F.tone.set(D.c[0], D.c[1], D.c[2]); const n = (this.ammo.get(id) ?? 0) / this.size(id); F.hot.set(0.25 + n * 0.75, Math.max(this.hot, this.flashT > 0 ? 0.9 : 0, R > 0.62 ? (1 - R) * 1.6 : 0));
    if (own) {
      const L2 = F.lens; L2.aspect = C.aspect; L2.fov = 54 - A * 8; L2.updateProjectionMatrix(); const b = Math.min(1, v / 5) * (h.grounded ? 1 : 0) * (1 - A * 0.85), rx = S.rest[0], ry = S.rest[1], rz = S.rest[2], scoped = id === 'ojo' && A > 0.72;
      const x = (rx + s * 0.02) * (1 - A) + Math.sin(this.bob) * 0.011 * b - this.swayX * (1 - A * 0.92) - away * 0.05, y = ry * (1 - A) - S.eye[1] * A - Math.sin(this.bob) ** 2 * 0.012 * b + this.swayY * 0.8 * (1 - A * 0.92) - (dip + (1 - h.rig.hands) * 0.8) * 0.32 - s * 0.045 - away * 0.035 + (Math.sin(g.engine.time * 1.3) * 0.0016 + clamp(-h.vy * 0.004, -0.03, 0.05)) * (1 - A * 0.9), z = rz * (1 - A) - S.eye[2] * A - this.kickZ * 0.055 * (1 - A * 0.45);
      this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(-this.kickA * 0.13 * (1 - A * 0.7) + dip * 0.9 + s * 0.32 - away * 0.3 + this.swayY * 1.2 * (1 - A * 0.85), -s * 0.62 - this.swayX * 1.6 * (1 - A * 0.85) - away * 0.2, (this.swayX * 1.8 + away * 0.5 + h.tilt * -0.6) * (1 - A * 0.6), 'YXZ')), this.ONE);
      const H = this.hold; H.id = id; H.m.copy(this.m); H.pull = pull; H.slide = id === 'trueno' ? this.slide * 0.085 : 0; this.held = scoped ? null : H; C.updateMatrixWorld(); if (scoped) F.hide(); else F.show(id, true, this.near.copy(C.matrixWorld).setPosition(0, 0, 0).multiply(this.FLIP).multiply(this.m)); this.m.premultiply(this.FLIP).premultiply(C.matrixWorld);
      // the muzzle seen through the narrow lens, brought back to the wide one
      this.tip.set(S.tip[0], S.tip[1], S.tip[2]).applyMatrix4(this.m).applyMatrix4(C.matrixWorldInverse); const w = Math.tan((C.fov * Math.PI) / 360) / Math.tan((L2.fov * Math.PI) / 360); this.tip.x *= w; this.tip.y *= w; this.tip.applyMatrix4(C.matrixWorld); if (scoped) this.tip.y -= 0.08; return;
    }
    // over the shoulder: held in the right hand, the barrel meets the line of the reticle at whatever it rests on
    const f = h.fig!, p = this.grip; g.tip(f, 'R', 0, p); const E = h.rig.sight; this.reach += (clamp(h.rig.range, E.skip + 3, 60) - this.reach) * Math.min(1, dt * 16);
    const ax = E.o.x + E.d.x * this.reach - p.x, ay = E.o.y + E.d.y * this.reach - p.y - S.tip[1] * 1.15, az = E.o.z + E.d.z * this.reach - p.z, low = Math.max(s, dip, away * 0.6), yaw = low > 0.3 ? h.yaw + 0.5 : h.camYaw + clamp(angle(Math.atan2(ax, az) - h.camYaw), -0.45, 0.45), pit = clamp(Math.atan2(-ay, len(ax, az)), -1.1, 1.1) * (1 - low) + low * 0.7 - this.kickA * 0.15, X = this.d.set(-Math.cos(yaw), 0, Math.sin(yaw)), Z = new T.Vector3(Math.sin(yaw) * Math.cos(pit), -Math.sin(pit), Math.cos(yaw) * Math.cos(pit)), Y = new T.Vector3().crossVectors(X, Z).normalize(); if (Y.y < 0) Y.negate(); const W = S.fore ? this.v.set(S.fore[0], S.fore[1] - 0.021, S.fore[2]) : this.v.set(-0.012, -0.03, 0.012); this.fore.set(0, 0.01, 0).addScaledVector(X, W.x * 1.15).addScaledVector(Y, W.y * 1.15).addScaledVector(Z, W.z * 1.15 + 0.02); this.steady = low < 0.3 && !R ? 1 : 0;
    this.m.makeBasis(X, Y, Z); this.m.setPosition(p.x + Z.x * (0.02 - this.kickZ * 0.04), p.y + 0.01 + Z.y * 0.02, p.z + Z.z * (0.02 - this.kickZ * 0.04)); this.m.scale(this.v.set(1.15, 1.15, 1.15)); this.tip.set(S.tip[0], S.tip[1], S.tip[2]).applyMatrix4(this.m); F.show(id, false, this.m);
  }
  private sprint = 0; private readonly near = new T.Matrix4();
}
