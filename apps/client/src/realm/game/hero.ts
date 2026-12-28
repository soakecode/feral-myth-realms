import * as T from 'three';
import { Beast } from '../gfx/beast.js';
import type { Figure } from '../gfx/figure.js';
import type { Feeling } from '../gfx/mien.js';
import { P } from '../gfx/fx.js';
import type { Taste } from '../gfx/packs.js';
import { HEROES, STAT, type HeroDef, type HeroId, type Item, type PowerId, type Slot, type Spec, type StatId, type Swing } from './defs.js';
import { Agile } from './agile.js';
import { Rig, type Eye } from './camera.js';
import type { Game } from './game.js';
import { Arsenal, GUNS, type GunId } from './guns.js';
import type { Perch } from '../world/rooms.js';
import { damp, ease } from './motion.js';
import { Stance } from './stance.js';
import { angle, before, bow as lean, clamp, falls, hands, SIT, Unit } from './unit.js';
import { len } from '../world/metric.js';

/** Both axes going round: each turn cuts whoever is within their reach. */
const WHIRL: Swing = { clip: 'Dualwield_Whirl', speed: 1, reach: 1.9, arc: 3.2, dmg: 15, push: 1.5, stun: 0.25 };

const FOOT = { x: 0, y: 0, z: 0 };

const STEEL = new Set(['sword', 'shield', 'axe', 'axeL', 'staff', 'maul', 'spear', 'bow']);
const VIEWS: Record<Eye, string> = { third: 'Vista en tercera persona', first: 'Vista en primera persona', second: 'Vista en segunda persona' };
const BUMP = { x: 0, z: 0 };
/** What stays with the body for a while after a rest, a meal, a prayer or a whetstone. */
export const BOONS = { rest: ['Descansado', { stamina: 25, haste: 8 }], fed: ['Bien comido', { hp: 25, stamina: 15 }], warm: ['Entonado', { armor: 6 }], bless: ['Bendecido', { armor: 12, crit: 4 }], hone: ['Filo repasado', { dmg: 12 }] } as const satisfies Record<string, readonly [string, Partial<Record<StatId, number>>]>;
export type Boon = keyof typeof BOONS;
/** The player's body and arsenal; the camera that follows it lives in the rig. */
export class Hero extends Unit {
  readonly def: HeroDef;
  protected override mood(): Feeling { return this.part || this.dead || this.down > 0 || this.stun > 0 ? super.mood() : this.act || this.whirl > 0 || this.charge > 0.2 ? 'effort' : this.hp < this.max * 0.25 ? 'tired' : this.g.calm < 5 || this.aiming > 0.3 ? 'stern' : 'calm'; }
  camYaw = Math.PI; camPitch = 0.12; view: Eye = 'third'; aiming = 0;
  stamina: number; maxStamina: number; private rest = 0; fury = 0; ult = 0;
  combo = 0; private comboT = 0; private queued = 0; charge = 0; private heldT = 0; dodge = 0; slide = 0; crouching = false; private blockT = 9; riposte = 0; focus = 0; cry = 0; /** Until the next hum of a charged blow. */ private thrum = 0; thirst = 0; whirl = 0; private whirlHit = 0; private dash: { t: number; x: number; z: number; hit: Set<Unit> } | null = null; private leap: { t: number; r: number; dmg: number } | null = null;
  readonly cds: [number, number, number] = [0, 0, 0]; private throwT = 0;
  xp = 0; points = 0; perks: Record<string, number> = {}; gear: Partial<Record<Slot, Item>> = {}; bag: Item[] = []; potions = 3; maxPotions = 5; private drink = 0; phoenix = 0;
  mount: Beast | null = null; riding = false; private horseV = 0; private horseCall = 0; private steps = 0; private airT = 0;
  /** Seconds of a brisk turn that a blow or a leap asks for, and the rival it is meant for. */ private quick = 0; private mark: Unit | null = null; private eyeT = 0; private hang = 0; private readonly bare: string[];
  readonly arms: Arsenal; readonly agile: Agile; readonly rig: Rig; /** Arms and hands as the hero sees them. */ readonly palms: Stance; /** Seconds left of each comfort. */ readonly boons = new Map<Boon, number>();
  /** Where the hero sits, how far down they are, and whether they are getting up. */ seat: Perch | null = null; private sat = 0; private up = false; private readonly stood = { x: 0, y: 0, z: 0, yaw: 0 }; private aside = 0; private asideTo = 0;
  readonly aim = new T.Vector3(); aimUnit: Unit | null = null; stats: Record<StatId, number>;

  constructor(g: Game, id: HeroId, x: number, z: number) {
    const d = HEROES[id], spec: Spec = { id: 'hero', name: d.name, parts: d.parts, tint: d.tint, scale: 1, hp: d.hp, walk: 1.8, run: 4.7, poise: 34, r: 0.36, xp: 0, gold: 0, sight: 60, swings: [] };
    super(g, spec, 0, x, z); this.def = d; this.bare = d.parts.filter((p) => !STEEL.has(p)); this.arms = new Arsenal(g, this); this.agile = new Agile(g, this); this.rig = new Rig(g, this); this.palms = new Stance(g, this); this.stamina = this.maxStamina = d.stamina; this.stats = this.tally(); this.max = this.hp = this.maxHp();
  }
  get shake() { return this.rig.trauma; } set shake(v: number) { this.rig.trauma = v; }
  get kick() { return this.rig.kick; } set kick(v: number) { this.rig.kick = v; }
  get stealth() { return this.riding ? 1.15 : this.crouching ? 0.42 : len(this.vx, this.vz) > 6 ? 1.1 : 0.9; }
  /** Leaping or charging: the body is not free to do anything else. */
  get lunging() { return !!this.dash || !!this.leap; }
  get leaping() { return this.lunging; }
  /** High in the air, about to come down on somebody. */ get aloft() { return !!this.leap; }
  /** Seconds of drinking left. */ get sipping() { return this.drink; }
  get tilt() { return this.agile.tilt; }
  /** Looking through the long sight. */
  get scoped() { return this.arms.cur === 'ojo' && this.aiming > 0.72 && !this.riding && !this.dead; }
  /** The player looks out of the hero's own eyes: the view has settled there. */
  get firstEye() { return this.rig.inside && !this.dead; }
  /** Left, right, forward and back as they are seen on screen. */
  axis() { const a = this.g.input.axis(); if (this.g.mode === 'command') { a[0] = this.led2[0]; a[1] = this.led2[1]; return a; } a[0] *= this.rig.mirror; return a; }
  /** Where they were sent from above, and whom to fight there. */
  bid: { x: number; z: number; foe: Unit | null } | null = null; private readonly led2: [number, number] = [0, 0]; private way: Array<[number, number]> | null = null; private wayI = 0; private wayT = 0; private wayD = 0; private prize: Unit | null = null;
  send(x: number, z: number, foe: Unit | null = null) { this.bid = { x, z, foe }; this.way = null; this.wayT = 0; this.getUp(); }
  halt() { this.bid = null; this.way = null; this.prize = null; this.led2[0] = this.led2[1] = 0; }
  /** Seen from above the hero walks alone: to the place they were sent, or up to a rival, and strikes back when somebody comes close. */
  private heed(dt: number) {
    const g = this.g, b = this.bid, L = this.led2; L[0] = L[1] = 0; this.prize = null; if (this.dead || this.rig.staging) return; if (b?.foe) { if (!b.foe.alive) { this.halt(); return; } b.x = b.foe.x; b.z = b.foe.z; }
    const mage = this.def.id === 'arcanist'; let foe = b ? b.foe : null; if (!b) { let s = mage ? 9 : 3.2; for (const m of g.mobs) { if (!m.alive || m.side !== 1 || m.hidden || m.asleep || Math.abs(m.y - this.y) > 2) continue; const d = m.distTo(this) - m.spec.r; if (d < s) { s = d; foe = m; } } }
    if (foe) { const d = this.distTo(foe) - foe.spec.r; if (d < (mage ? 13 : 1.9) && (!mage || g.solids.ray(this.x, this.y + 1.4, this.z, (foe.x - this.x) / d, 0, (foe.z - this.z) / d, d) > d - 1)) { this.prize = foe; this.camYaw = angle(this.camYaw + angle(this.yawTo(foe) - this.camYaw) * Math.min(1, dt * 12)); if (!this.act && Math.abs(angle(this.yawTo(foe) - this.camYaw)) < 0.4) this.queued = 0.1; return; } } if (!b) return;
    const left = len(b.x - this.x, b.z - this.z); if (left < 0.5) { this.halt(); return; }
    if ((this.wayT -= dt) <= 0) { const gone = this.wayD - left; if (this.way && !b.foe && Math.abs(gone) < 0.3 && left < 4) { this.halt(); return; } this.wayT = 1.5; this.wayD = left; this.way = left > 5 ? g.nav.path(this.x, this.z, b.x, b.z, 12000) : null; this.wayI = 0; }
    const w = this.way; while (w && this.wayI < w.length && len(w[this.wayI][0] - this.x, w[this.wayI][1] - this.z) < 1.3) this.wayI++; const to = w && this.wayI < w.length ? w[this.wayI] : [b.x, b.z], dx = to[0] - this.x, dz = to[1] - this.z, d = len(dx, dz) || 1, v = Math.min(1, 0.3 + left); this.camYaw = angle(this.camYaw + angle(Math.atan2(dx, dz) - this.camYaw) * Math.min(1, dt * 9)); const s = Math.sin(this.camYaw), c = Math.cos(this.camYaw), X = (dx / d) * v, Z = (dz / d) * v; L[0] = s * Z - c * X; L[1] = s * X + c * Z;
  }
  /** Drops whatever was being prepared. */
  settle() { this.cancel(); this.charge = 0; this.queued = 0; this.blocking = false; this.aiming = 0; this.wishX = this.wishZ = 0; }
  has(p: PowerId) { return Object.values(this.gear).some((i) => i?.power === p); }
  private tally() { const s = Object.fromEntries(Object.keys(STAT).map((k) => [k, 0])) as Record<StatId, number>; for (const i of Object.values(this.gear)) if (i) for (const [k, v] of Object.entries(i.stats)) s[k as StatId] += v!; for (const b of this.boons?.keys() ?? []) for (const [k, v] of Object.entries(BOONS[b][1])) s[k as StatId] += v; return s; }
  /** Something good that lasts: the same one twice only lasts longer. */
  boon(b: Boon, seconds: number) { this.boons.set(b, Math.max(seconds, this.boons.get(b) ?? 0)); this.refresh(); }
  /** Turns the body towards something for a moment, wherever the player looks. */
  quickTo(yaw: number) { this.aside = 0.7; this.asideTo = yaw; }
  maxHp() { return Math.round((this.g.story?.has('oso') ? 40 : 0) + this.def.hp + (this.level - 1) * 14 + this.stats.hp + (this.perks.vigor ?? 0) * 20); }
  refresh() { this.stats = this.tally(); const k = this.hp / this.max; this.max = this.maxHp(); this.hp = Math.min(this.max, this.max * k); this.maxStamina = this.def.stamina + this.stats.stamina + (this.perks.wind ?? 0) * 12; }
  damage() { return this.def.dmg * (1 + (this.level - 1) * 0.085) * (1 + this.stats.dmg / 100 + (this.perks.might ?? 0) * 0.06 + this.g.war.forges() * 0.1) * (this.cry > 0 ? 1.3 : 1) * (this.ult > 0 ? 1.6 : 1) * (this.focus > 0 ? 1.5 : 1); }
  critChance() { return 0.06 + (this.g.story.has('cuervo') ? 0.05 : 0) + this.stats.crit / 100 + (this.perks.eye ?? 0) * 0.04; }
  recharge(cd: number) { return cd * (1 - Math.min(0.55, this.stats.haste / 100 + (this.perks.focus ?? 0) * 0.07)); }
  need() { return Math.round(60 + 55 * this.level + 14 * this.level * this.level); }
  gain(xp: number) { this.xp += xp; while (this.xp >= this.need()) { this.xp -= this.need(); this.level++; this.points++; this.refresh(); this.hp = this.max; this.g.audio.play('level', 0.8); this.g.hud.banner(`Nivel ${this.level}`, 'Tienes un punto de talento por gastar'); this.g.fx.emit(5, this.x, this.y + 0.8, this.z, { n: 40, v: 2.4, up: 2.6, s: 0.12, life: 1.2, c: [1, 0.8, 0.35], r: 0.5 }); this.g.fx.flashLight(this.x, this.y + 1.5, this.z, 14, [9, 6, 2], 0.9); } }
  spend(n: number) { this.stamina = Math.max(0, this.stamina - n); this.rest = 0.55; }
  addFury(n: number) { if (this.ult <= 0) this.fury = Math.min(100, this.fury + n); }

  // ---- frame ------------------------------------------------------------------------------------
  update(dt: number, real: number) {
    const g = this.g; dt = this.held(dt); if (!this.tick(dt)) return;
    for (let i = 0; i < 3; i++) this.cds[i] = Math.max(0, this.cds[i] - dt); this.throwT -= dt; this.comboT -= dt; this.riposte -= dt; this.focus -= dt; this.cry -= dt; this.thirst -= dt; this.phoenix -= dt; this.horseCall -= dt; this.queued -= dt; this.blockT += dt; this.drink -= dt; this.dodge = Math.max(0, this.dodge - dt);
    if (this.ult > 0) { this.ult -= dt; const k = this.ult > 0 ? 1.16 : 1; if (this.fig) this.fig.scale += (k - this.fig.scale) * Math.min(1, dt * 5); if (Math.random() < dt * 26) g.fx.emit(2, this.x, this.y + 1, this.z, { v: 0.5, up: 1.4, s: 0.07, life: 0.7, c: this.glowC(), r: 0.5 }); g.fx.lamps.push({ x: this.x, y: this.y + 1.4, z: this.z, r: 9, c: this.glowC().map((v) => v * 2.6) as [number, number, number] }); if (this.ult <= 0) { this.fig!.scale = 1; } }
    for (const [b, t] of this.boons) { if (t - dt > 0) this.boons.set(b, t - dt); else { this.boons.delete(b); this.refresh(); } }
    if ((this.rest -= dt) <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + 30 * dt); if (this.drink > 0) this.hp = Math.min(this.max, this.hp + (this.max * 0.5 * dt) / 1.4);
    if (g.hud.gifts.on) for (const k of ['Digit1', 'Digit2', 'Digit3']) g.input.eat(k);
    if (g.mode === 'command') this.heed(dt); this.look(real); this.quick -= dt; if (!this.dead) this.views(real);
    if (this.dead) { this.camera(dt, real); this.palms.update(dt, real); return; }
    if (this.part) this.perform(dt); else if (this.rig.staging) { this.wishX = this.wishZ = 0; this.face = null; this.turn(dt, 8); this.move(dt); } else if (this.riding) { this.ride(dt); this.arms.update(dt, real); } else if (this.seat) this.repose(dt); else { this.act2(dt, real); this.walk(dt); }
    this.step(dt); this.horse(dt);
    if (this.riding) this.sit(dt); this.camera(dt, real); this.animate(dt); this.arms.pose(dt, this.firstEye); this.palms.update(dt, real);
    g.engine.grass.press[0].set(this.x, this.z, this.riding ? 1.1 : 0.55);
  }
  glowC(): [number, number, number] { return this.def.id === 'guardian' ? [0.3, 0.6, 1.4] : this.def.id === 'berserker' ? [1.5, 0.3, 0.1] : [0.8, 0.35, 1.5]; }

  // ---- a seat -----------------------------------------------------------------------------------
  settleOn(q: Perch) { this.settle(); this.agile.reset(); this.crouching = false; this.vx = this.vz = this.kx = this.kz = 0; Object.assign(this.stood, { x: this.x, y: this.y, z: this.z, yaw: this.yaw }); q.who = this; this.seat = q; this.sat = 0; this.up = false; this.arms.draw(null); }
  /** To their feet in front of the seat, or where they came from when there is no floor there; at once, if it has to be. */
  getUp(now = false) {
    const q = this.seat, o = this.stood; if (!q) return; if (!this.up) { this.up = true; const f = before(q), x = q.x + Math.sin(q.yaw) * f, z = q.z + Math.cos(q.yaw) * f, S = this.g.solids, low = q.y - (f < 0 ? 0 : 0.44), y = S.floor(x, z, low + 0.3); if (!S.blocked(x, z, 0.3, y, 1.7) && Math.abs(y - low) < 0.6) { o.x = x; o.z = z; o.y = y; } o.yaw = q.yaw; }
    if (now) { q.who = null; this.seat = null; this.sat = 0; this.up = false; this.x = o.x; this.y = o.y; this.z = o.z; }
  }
  override get settled() { return this.seat ? this.sat : 0; }
  /** Somewhere else at once: on their feet and still, whatever they were doing. */
  place(x: number, y: number, z: number, yaw?: number) { if (this.riding) this.dismount(); this.getUp(true); this.x = x; this.y = y; this.z = z; this.vx = this.vz = this.vy = this.kx = this.kz = 0; this.grounded = true; this.agile.reset(); if (yaw !== undefined) this.camYaw = this.yaw = yaw; }
  /** Seated at once, with nobody to see how. */
  plant(q: Perch) { const f = before(q); this.x = q.x + Math.sin(q.yaw) * f; this.z = q.z + Math.cos(q.yaw) * f; this.y = this.g.solids.floor(this.x, this.z, q.y + 0.3); this.yaw = q.yaw; this.settleOn(q); this.sat = 1; }
  /** On stage: walks where it is taken and sits where it is told. */
  private perform(dt: number) {
    const P = this.part!, E = P.eyes; if (this.riding) { this.dismount(); return; } if (E) { this.camYaw += angle(this.yawTo(E) - this.camYaw) * damp(4.4, dt); this.camPitch += (clamp(Math.atan2(this.y + 1.62 - this.settled * 0.4 - E.y, Math.max(0.7, this.distTo(E))), -0.5, 0.6) - this.camPitch) * damp(4.4, dt); } else this.camYaw += angle(this.yaw - this.camYaw) * damp(3, dt);
    if (this.seat) { if (P.seat !== this.seat) this.getUp(); this.repose(dt); return; } let vx = P.vx, vz = P.vz, face = P.face; const q = P.seat;
    if (q) { const f = before(q), dx = q.x + Math.sin(q.yaw) * f - this.x, dz = q.z + Math.cos(q.yaw) * f - this.z, d = len(dx, dz); if (d < 0.16) { vx = vz = 0; face = q.yaw; if (Math.abs(angle(this.yaw - q.yaw)) < 0.3) { this.settleOn(q); return; } } else { const v = Math.min(1, 0.25 + d); vx = (dx / d) * v; vz = (dz / d) * v; face = Math.atan2(dx, dz); } }
    this.wishX = vx; this.wishZ = vz; this.face = face ?? (len(vx, vz) > 0.15 ? Math.atan2(vx, vz) : null); this.turn(dt, 3.6); this.move(dt);
  }
  private repose(dt: number) {
    const q = this.seat!, o = this.stood, I = this.g.input, [ax, ay] = I.axis(); this.sat = clamp(this.sat + (this.up ? -dt : dt) / (this.part ? SIT : 0.62), 0, 1); const k = ease(this.sat); this.wishX = this.wishZ = this.vx = this.vz = 0; this.grounded = true; this.vy = 0;
    this.x = o.x + (q.x - o.x) * k; this.z = o.z + (q.z - o.z) * k; this.y = o.y + (q.y - 0.44 - o.y) * k; this.yaw = o.yaw + angle(q.yaw - o.yaw) * Math.min(1, k * 1.6); this.hp = Math.min(this.max, this.hp + this.max * 0.012 * dt); if (I.hit('KeyF')) this.potion();
    if (this.kx || this.kz || this.lastHit < 0.2 || (this.up && this.sat <= 0)) this.getUp(true); else if (this.sat >= 1 && (len(ax, ay) > 0.35 || I.hit('Space') || I.hit('M0') || I.hit('KeyQ'))) this.getUp();
  }

  private look(real: number) {
    const I = this.g.input, aimK = this.arms.cur ? Math.tan((this.rig.fov * Math.PI) / 360) / 0.62 : 1 - this.aiming * 0.5; if (!I.enabled || this.rig.staging) return;
    // eye to eye with a rival the hero turns to them alone
    const foe = this.rig.foe; if (foe) { this.camYaw = angle(this.camYaw + angle(this.yawTo(foe) - this.camYaw) * (1 - Math.exp(-9 * real))); this.camPitch += (0.08 - this.camPitch) * Math.min(1, real * 4); return; }
    this.camYaw = angle(this.camYaw - I.dx * 0.0022 * I.sens * aimK); this.camPitch = clamp(this.camPitch + I.dy * 0.0021 * I.sens * aimK * (I.invert ? -1 : 1), -1.15, 1.25);
    // light aim magnetism toward whoever sits near the reticle
    if (this.aimUnit && this.view !== 'second' && !this.riding && (I.touch || I.pad) && (this.aiming > 0.5 || (this.act && this.act.t < this.act.at)) && Math.abs(I.dx) + Math.abs(I.dy) < (I.pad ? 9 : 5)) { const u = this.aimUnit, o = this.rig.sight.o, a = Math.atan2(u.x - o.x, u.z - o.z); this.camYaw = angle(this.camYaw + clamp(angle(a - this.camYaw), -0.35, 0.35) * Math.min(1, real * 2.2)); }
  }
  private wish(speed: number) { const [ax, ay] = this.axis(), s = Math.sin(this.camYaw), c = Math.cos(this.camYaw); this.wishX = (s * ay - c * ax) * speed; this.wishZ = (c * ay + s * ax) * speed; return len(ax, ay); }

  private walk(dt: number) {
    const g = this.g, I = g.input, [, ay] = I.axis(), moving = this.wish(1) > 0.1; let v = this.spec.run * (1 + this.stats.speed / 100) * (this.thirst > 0 ? 1.25 : 1) * (this.ult > 0 ? 1.15 : 1);
    const A = this.agile, sprint = moving && I.down('ShiftLeft') && ay > -0.3 && !this.act && !this.blocking && this.aiming < 0.3 && this.stamina > 1 && !this.crouching;
    if (sprint) { v = 7.4 * (1 + this.stats.speed / 100) * (this.thirst > 0 ? 1.2 : 1); if (!g.rift.on) { this.stamina -= 5 * dt; this.rest = Math.max(this.rest, 0.3); } }
    v *= A.extra.speed; if (this.crouching) v = 2.1; if (ay < -0.3 && this.led) v *= 0.7; if (this.blocking) v *= 0.45; if (this.aiming > 0.4) v *= this.arms.cur ? 0.66 : 0.5; if (this.charge > 0) v *= 0.45; if (this.act) v *= this.act.s.upper && this.def.id === 'arcanist' ? 0.62 : 0.24; if (this.whirl > 0) v = 5.2; if (A.swimming) v = sprint ? 4 : 2.7; else if (this.y < -0.35 && !g.beyond) v *= 0.6;
    if (this.dash) { const d = this.dash; d.t -= dt; this.wishX = this.wishZ = 0; this.vx = d.x * 15; this.vz = d.z * 15; for (const m of g.mobs) if (m.alive && m.side !== 0 && !d.hit.has(m) && m.distTo(this) < 0.95 + m.spec.r && Math.abs(m.y - this.y) < 1.6 && Math.abs(angle(this.yawTo(m) - Math.atan2(d.x, d.z))) < 1.25) { d.hit.add(m); g.hurt(m, 30 * this.damage(), this, { push: 9, stun: 1.2, heavy: true, at: [m.x - d.x * m.spec.r, this.y + 1.15, m.z - d.z * m.spec.r] }); this.hold = Math.max(this.hold, 0.07); } if (Math.random() < 0.6) g.fx.dust(this.x, this.y, this.z, 1, 0.3); if (d.t <= 0) { this.dash = null; this.vx *= 0.3; this.vz *= 0.3; this.fig!.stopAction(); } }
    else if (this.busy || this.dodge > 0.12) { this.wishX = this.wishZ = 0; } else this.wish(v);
    this.hurry = moving ? 10 : 13; if (this.grounded) this.airT = 0; else this.airT += dt; A.control(dt, moving, ay);
    if (I.hit('KeyQ') || I.hit('AltLeft')) this.roll();
    this.aside -= dt; const lead = (this.led = this.view === 'first' || !!this.rig.foe || !!this.act || this.lunging || this.quick > 0 || this.blocking || this.aiming > 0.3 || this.charge > 0 || (!!this.arms.cur && !(sprint && !I.down('M0')) && !A.wall) || (this.def.id === 'arcanist' && I.down('M0')));
    if (this.whirl > 0) this.face = null; else if (this.act && this.act.s.arc > 3) this.face = null; else if (lead) { const m = this.act || this.quick > 0 ? this.mark : null; this.face = m && m.alive && this.distTo(m) < 7 ? this.yawTo(m) : this.camYaw; } else if (this.aside > 0 && !moving) this.face = this.asideTo; else if (A.wall || A.hook) this.face = Math.atan2(this.vx, this.vz); else if (moving && !this.busy) this.face = Math.atan2(this.wishX, this.wishZ); else this.face = null;
    if (this.firstEye && this.face === this.camYaw && !this.busy) { this.spin = angle(this.camYaw - this.yaw) / Math.max(dt, 0.004); this.yaw = this.camYaw; } // the shoulders never trail behind the eyes
    else this.turn(dt, this.act || this.quick > 0 ? 22 : lead ? 20 : 12);
    this.move(dt); this.jostle(dt); if (I.hit('KeyF')) this.potion();
  }
  /** The body faces where the player looks, not where it walks. */ private led = false;
  /** Shoulders take up room: people give way, and so does the hero, each by their weight. */
  private jostle(dt: number) {
    if (this.dodge > 0.1 || this.lunging || this.rig.staging) return; const g = this.g, p = BUMP;
    const meet = (o: Unit) => {
      const dx = this.x - o.x, dz = this.z - o.z, m = this.spec.r + o.spec.r, d = len(dx, dz); if (d >= m || d < 1e-3 || !o.alive || o.hidden || Math.abs(o.y - this.y) > 1.6) return; const nx = dx / d, nz = dz / d, heavy = o.side === 2 ? 0.35 : o.spec.poise / (o.spec.poise + 34), k = (m - d) * Math.min(1, dt * 14);
      p.x = this.x + nx * k * heavy; p.z = this.z + nz * k * heavy; g.solids.push(p, this.girth, this.y, this.tall); this.x = p.x; this.z = p.z; p.x = o.x - nx * k * (1 - heavy); p.z = o.z - nz * k * (1 - heavy); g.solids.push(p, o.girth, o.y, o.tall); if (!(o as { post?: boolean }).post) { o.x = p.x; o.z = p.z; }
      const into = -(this.vx * nx + this.vz * nz); if (into > 0) { const q = into * Math.min(1, dt * 16) * (0.35 + heavy * 0.65); this.vx += nx * q; this.vz += nz * q; }
    };
    for (const m of g.mobs) meet(m); if (!g.beyond) for (const f of g.war.folk) meet(f);
  }
  /** A tap goes between the shoulder and the eyes; held, the view passes to whoever faces the hero. */
  private views(real: number) {
    const I = this.g.input; if (this.g.works.pick) { this.eyeT = 0; return; } if (I.hit('KeyV')) this.eyeT = 1e-3; if (!this.eyeT) return;
    if (I.down('KeyV')) { if ((this.eyeT += real) > 0.4) { this.eyeT = 0; this.show(this.view === 'second' ? 'third' : 'second'); } return; }
    this.eyeT = 0; this.show(this.view === 'third' ? 'first' : 'third');
  }
  private show(v: Eye) { this.view = v; this.g.hud.toast(VIEWS[v]); }
  protected override move(dt: number) { this.agile.move(dt); }
  /** The same, for whoever moves this body. */ get pull() { return this.climb; }
  /** Feet meet the ground at `v` metres per second. */
  land(v: number) { this.landed(v); }
  private roll() {
    if (!this.grounded && !this.agile.swimming) { if (this.dodge <= 0 && !this.lunging && this.agile.dash()) this.dodge = 0.12; return; }
    const cost = 24 * (1 - (this.perks.wind ?? 0) * 0.09); if (this.dodge > 0.12 || this.stun > 0.25 || this.down > 0 || this.frozen > 0 || !this.grounded || this.stamina < cost * 0.6 || this.dash) return; this.spend(cost); this.cancel(); this.stun = 0; this.whirl = 0; this.charge = 0; this.crouching = false; this.blocking = false;
    const [ax, ay] = this.axis(), m = len(ax, ay) > 0.1; let a = this.camYaw; if (m) a = Math.atan2(Math.sin(this.camYaw) * ay - Math.cos(this.camYaw) * ax, Math.cos(this.camYaw) * ay + Math.sin(this.camYaw) * ax); else a = this.yaw + Math.PI;
    const r = angle(a - this.yaw), clip = Math.abs(r) < 0.8 ? 'Dodge_Forward' : Math.abs(r) > 2.3 ? 'Dodge_Backward' : r > 0 ? 'Dodge_Left' : 'Dodge_Right'; this.fig!.action(clip, 1.05, false, 0, 0.05); this.dodge = 0.42; this.invuln = 0.34; this.kx = Math.sin(a) * 13; this.kz = Math.cos(a) * 13; this.vx = this.vz = 0; this.g.audio.at('roll', this.x, this.y, this.z, 0.7); this.g.fx.dust(this.x, this.y, this.z, 4, 0.22);
  }
  /** A blow met thin air: time stretches and the answer hurts more. */
  perfect() { if (this.focus > 1.4) return; this.focus = 2; this.rig.zoom.knock(-110); this.g.slowmo(0.38, 0.55); this.addFury(8); this.g.audio.play('perfect', 0.6); this.g.hud.word('Esquiva perfecta'); }
  /** Brings something to the lips, with whichever hand is free for it. */
  sip(what: Taste, speed: number) { const f = this.fig!; if (this.riding || this.act) return; f.taste = what; f.action(this.arms.cur ? 'Sip' : 'Taste', speed, true, 0, 0.12); }
  potion() { if (this.potions <= 0 || this.hp >= this.max || this.drink > 0) { if (this.potions <= 0) this.g.hud.toast('No te quedan pociones'); return; } this.potions--; this.drink = 1.4; this.g.audio.play('drink', 0.6); this.sip('flask', 1.36); this.g.fx.emit(2, this.x, this.y + 1.1, this.z, { n: 14, v: 0.6, up: 1, s: 0.09, life: 0.9, c: [1, 0.15, 0.12], r: 0.4 }); }

  // ---- attacks ---------------------------------------------------------------------------------------
  private act2(dt: number, real: number) {
    const g = this.g, I = g.input, d = this.def, mage = d.id === 'arcanist'; this.pick();
    if (this.busy) { this.blocking = false; this.charge = 0; this.whirl = 0; this.arms.update(dt, real); return; }
    if (g.works.pick) { this.blocking = false; this.charge = 0; this.aiming *= Math.exp(-10 * dt); return; }
    const armed = this.arms.update(dt, real), lmb = I.down('M0'), rmb = I.down('M2'); this.heldT = lmb ? this.heldT + dt : 0;
    if (armed) this.queued = 0; else if (d.id === 'guardian') { const b = rmb && !this.act && this.dodge <= 0.1 && !this.dash; if (b && !this.blocking) this.blockT = 0; this.blocking = b; this.aiming *= Math.exp(-10 * dt); }
    else if (mage) this.aiming += ((rmb ? 1 : 0) - this.aiming) * Math.min(1, dt * 11);
    else { this.aiming *= Math.exp(-10 * dt); if (I.hit('M2') && this.throwT <= 0 && !this.act && this.stamina > 8) { this.throwT = 1.1; this.spend(14); this.mark = null; this.quick = 0.2; this.swing({ clip: 'Throw', speed: 2.6, reach: 40, arc: 0.2, dmg: 34, push: 4, stun: 0.6, kind: 'bolt', upper: true }, this.damage(), [this.aim.x, this.aim.y, this.aim.z]); } }
    if (I.hit('M0') && !armed) this.queued = 0.32;
    const free = !this.act && this.dodge <= 0.14 && !this.dash && !this.leap && this.whirl <= 0;
    if (armed) this.charge = 0; else if (mage) { if (free && this.aiming > 0.6 && lmb) { this.charge = Math.min(1, this.charge + dt / 0.75); this.chargeFx(); } else if (this.charge > 0 && free) { const c = this.charge; this.charge = 0; if (c > 0.35) { this.spend(16); this.go(d.heavy, 0.55 + c * 0.75); this.kick = 1; } else this.queued = 0.2; } else if (free && (lmb || this.queued > 0)) this.light(); }
    else if (this.blocking) { if (this.queued > 0) { this.blocking = false; this.light(); } }
    else { if (free && this.queued > 0) this.light(); else if (free && lmb && this.heldT > 0.42) { this.charge = Math.min(1, this.charge + dt / 0.7); this.chargeFx(); } if (this.charge > 0 && I.up('M0')) { const c = this.charge; this.charge = 0; if (c > 0.25 && this.stamina > 4) { this.spend(18); this.go(d.heavy, 0.65 + c * 0.7); } } const a = this.act; if (a && this.queued > 0 && !a.s.heavy && !a.back && (a.arc ? a.c >= a.arc.dead : a.t > a.at + 0.04) && a.end - a.t > 0.07) a.end = a.t + 0.04; }
    if (I.hit('Digit1')) this.skill(0); if (I.hit('Digit2')) this.skill(1); if (I.hit('Digit3')) this.skill(2); if (I.hit('KeyX')) this.avatar();
    if (this.whirl > 0) { this.whirl -= dt; this.yaw += dt * 15; const r = (this.reel ??= { s: WHIRL, t: 0, at: 0, end: 9, full: 9, hit: new Set(), fired: true, mult: this.damage(), arc: null, c: 0, was: 0, go: -1, gone: 0, off: true, rang: false, back: false }); r.t += dt; this.fig!.pinch += (-1.15 - this.fig!.pinch) * damp(11, dt); if ((this.whirlHit -= dt) <= 0) { this.whirlHit = 0.26; r.hit.clear(); r.rang = false; g.audio.at('swing', this.x, this.y + 1, this.z, 0.9); g.haptics.give(0.12, 0.4, 90); } if (this.whirl <= 0) { this.reel = null; this.fig!.stopAction(); g.fx.endTrail(this); g.fx.endTrail(this.fig); } } else this.reel = null;
    if (this.leap) { const l = this.leap; l.t += dt; if (this.grounded && l.t > 0.2) { this.leap = null; this.fig!.stopAction(0.25); g.slam(this, this.x, this.z, l.r, l.dmg, { push: 9, stun: 1, heavy: true }, this.glowC()); this.shake = Math.max(this.shake, 0.9); } }
  }
  private chargeFx() { const g = this.g, p = { x: 0, y: 0, z: 0 }; if ((this.thrum -= 0.016) < 0) { this.thrum = 0.09; g.haptics.give(this.charge >= 1 ? 0.12 : 0, 0.12 + this.charge * 0.3, 90); } if (this.fig!.acting === '') this.fig!.play(this.def.id === 'arcanist' ? '2H_Ranged_Aiming' : '2H_Melee_Idle', 0.15); g.tip(this.fig!, 'R', this.def.id === 'arcanist' ? 1 : this.def.id === 'guardian' ? 0.9 : 0.46, p); if (Math.random() < 0.5) g.fx.emit(2, p.x, p.y, p.z, { v: 0.3, s: 0.05 + this.charge * 0.1, life: 0.25, c: this.glowC() }); if (this.charge >= 1 && Math.random() < 0.3) g.fx.emit(5, p.x, p.y, p.z, { v: 0.6, s: 0.12, life: 0.3, c: this.glowC() }); }
  private light() { this.queued = 0; if (this.comboT <= 0) this.combo = 0; const s = this.def.combo[this.combo % 3]; this.combo++; this.comboT = 1.25; this.go(s, 1); }
  private go(s: Swing, mult: number) {
    // step toward the foe under the reticle, or the nearest one ahead
    const first = this.view === 'first'; this.prey = s.kind ? null : this.g.nearest(this, 4.2, this.camYaw, first ? 0.55 : 1.1); this.mark = first ? null : this.prey; this.quick = 0.2;
    const haste = (this.ult > 0 ? 1.2 : 1) * (this.thirst > 0 ? 1.18 : 1); this.swing(haste > 1 ? { ...s, speed: s.speed * haste } : s, mult * this.damage(), s.kind ? [this.aim.x, this.aim.y, this.aim.z] : undefined, Math.random() < this.critChance()); this.riposte > 0 && (this.act!.crit = true); this.focus = 0; this.riposte = 0;
  }
  protected override canStep() { return !this.riding; }
  /** Whom the blow under way is meant for. */ private prey: Unit | null = null;
  protected override get foe() { return this.prey; }
  skill(i: 0 | 1 | 2) {
    const g = this.g, d = this.def, s = d.skills[i]; if (this.cds[i] > 0 || this.busy || this.riding || this.dash || this.leap) { if (this.cds[i] > 0) g.audio.play('deny', 0.3); return; } this.cancel(); this.charge = 0; this.blocking = false; this.cds[i] = this.recharge(s.cd); this.mark = null; this.quick = 0.25; const sx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw), D = this.damage();
    if (d.id !== 'arcanist' && i === 2) { this.vy = 8.4; this.grounded = false; this.y += 0.06; this.kx = sx * 17; this.kz = cz * 17; this.leap = { t: 0, r: 5, dmg: 62 * D }; this.fig!.action('2H_Melee_Attack_Chop', 1.25, false, 0.1); g.audio.at('jump', this.x, this.y, this.z, 0.9); return; }
    if (d.id === 'guardian') { if (i === 0) { this.dash = { t: 0.55, x: sx, z: cz, hit: new Set() }; this.rig.zoom.knock(150); this.fig!.action('Block_Attack', 0.9, false); g.audio.at('charge', this.x, this.y, this.z, 0.8); } else { this.cry = 10; this.fig!.action('Cheer', 1.3, true); g.audio.at('roar', this.x, this.y + 1.5, this.z, 0.9); g.fx.rings.push(); g.wave(this.x, this.z, 13, [0.35, 0.6, 1], 0.8); for (const m of g.mobs) if (m.alive && m.side === 1 && m.distTo(this) < 12) { m.weak = 6; if (!m.spec.boss) { m.stun = Math.max(m.stun, 0.6); m.cancel(); } m.rouse(this, 0); } } return; }
    if (d.id === 'berserker') { if (i === 0) { this.whirl = 2.1; this.whirlHit = 0; this.fig!.action('2H_Melee_Attack_Spinning', 1, true); this.fig!.loopAction(); } else { this.thirst = 10; this.fig!.action('Cheer', 1.4, true); g.audio.at('roar', this.x, this.y + 1.5, this.z, 1); g.wave(this.x, this.z, 8, [1, 0.15, 0.08], 0.7); } return; }
    if (i === 0) { this.fig!.action('2H_Melee_Attack_Chop', 2, false); g.audio.at('ice', this.x, this.y, this.z, 0.9); g.wave(this.x, this.z, 9, [0.5, 0.85, 1.4], 0.6); g.fx.emit(5, this.x, this.y + 0.4, this.z, { n: 60, v: 9, up: 0.5, s: 0.13, life: 0.6, c: [0.55, 0.85, 1.3], drag: 2 }); for (const m of g.mobs) if (m.alive && m.side !== 0 && m.distTo(this) < 8.5) { g.hurt(m, 24 * D, this, { push: 1, stun: 0.2 }); if (!m.spec.boss) { m.frozen = 3; m.cancel(); } else m.weak = 4; } }
    else if (i === 1) { this.fig!.action('Spellcast_Raise', 2, true); const p = this.groundAim(38); g.meteor(p.x, p.z, 96 * D, 5.2, this); }
    else { const p = { x: this.x, z: this.z }; let r = 0; const [ax, ay] = this.axis(), a = len(ax, ay) > 0.1 ? Math.atan2(sx * ay - cz * ax, cz * ay + sx * ax) : this.camYaw; for (let k = 1; k <= 24; k++) { const q = { x: this.x + Math.sin(a) * k * 0.5, z: this.z + Math.cos(a) * k * 0.5 }, f = g.solids.floor(q.x, q.z, this.y + 1.2, 0.6); if (g.solids.blocked(q.x, q.z, 0.4, f, 1.7) || f < -0.9 || Math.abs(f - this.y) > 5 + k * 0.3) break; p.x = q.x; p.z = q.z; r = k; } if (r) { this.blinkFx(); this.x = p.x; this.z = p.z; this.y = g.solids.floor(p.x, p.z, this.y + 2, 0.6); this.blinkFx(); g.audio.at('blink', this.x, this.y, this.z, 0.8); this.invuln = 0.3; this.focus = Math.max(this.focus, 1.4); } }
  }
  private blinkFx() { this.g.fx.emit(2, this.x, this.y + 1, this.z, { n: 26, v: 2.4, s: 0.16, life: 0.5, c: [0.5, 0.35, 1.3], r: 0.4 }); this.g.fx.flashLight(this.x, this.y + 1, this.z, 10, [3, 2, 9], 0.3); }
  avatar() { if (this.fury < 100 || this.ult > 0 || this.busy) { if (this.fury < 100) this.g.hud.toast('La furia aún no está llena'); return; } this.fury = 0; this.ult = 14; this.hp = Math.min(this.max, this.hp + this.max * 0.35); this.cancel(); this.fig!.action('Cheer', 1.2, false); this.invuln = 1; const g = this.g; g.audio.at('roar', this.x, this.y + 1.5, this.z, 1.2); g.slowmo(0.35, 0.7); g.wave(this.x, this.z, 12, this.glowC(), 0.9); g.fx.boom(this.x, this.y + 0.6, this.z, 1.3, this.glowC().map((v) => v * 0.6) as [number, number, number]); this.shake = 0.8; g.area(this, this.x, this.y + 1, this.z, 7, 30 * this.damage(), { push: 9, stun: 1.2, heavy: true }); g.hud.banner(this.def.ult, ''); }

  /** What the reticle is on. */
  private pick() {
    const g = this.g, { o, d: f, skip: back } = this.rig.sight; let best = 1e9; this.aimUnit = null;
    if (g.mode === 'command') { const u = this.prize; if (u) { this.aimUnit = u; this.aim.set(u.x, u.y + u.tall * 0.6, u.z); } else this.aim.set(this.x + Math.sin(this.camYaw) * 10, this.y + 1, this.z + Math.cos(this.camYaw) * 10); return; }
    for (const m of g.mobs) { if (!m.alive || m.side === 0 || m.hidden) continue; const cy = m.y + m.tall * 0.55, dx = m.x - o.x, dy = cy - o.y, dz = m.z - o.z, t = dx * f.x + dy * f.y + dz * f.z; if (t < back || t > 95) continue; const ex = f.x * t - dx, ey = Math.max(0, Math.abs(f.y * t - dy) - m.tall * 0.42), ez = f.z * t - dz, r = m.spec.r + 0.12 + t * 0.012; if (ex * ex + ey * ey + ez * ez < r * r && t < best) { best = t; this.aimUnit = m; } }
    const wall = g.solids.ray(o.x, o.y, o.z, f.x, f.y, f.z, 120); if (this.aimUnit && best > wall + 1.5) { this.aimUnit = null; best = 1e9; } const t = Math.min(best, wall); this.rig.range = t; this.aim.copy(o).addScaledVector(f, t);
    if (this.aimUnit) { const u = this.aimUnit; if (this.aim.y < u.y + u.tall * 0.8) { const k = 0.55; this.aim.x += (u.x - this.aim.x) * k; this.aim.z += (u.z - this.aim.z) * k; } }
  }
  groundAim(max: number) { const dx = this.aim.x - this.x, dz = this.aim.z - this.z, d = len(dx, dz), k = d > max ? max / d : 1; return { x: this.x + dx * k, z: this.z + dz * k }; }

  // ---- horse ----------------------------------------------------------------------------------------------
  private horse(dt: number) {
    const g = this.g, I = g.input; if (I.hit('KeyH') && !g.rift.on) { if (this.riding) { this.dismount(); return; } if (this.mount && len(this.mount.x - this.x, this.mount.z - this.z) < 3.2) { this.getOn(); return; } if (this.horseCall > 0) return; this.horseCall = 1.5; g.audio.play('whistle', 0.5); if (!this.mount) this.mount = new Beast(g.engine.cast, 'horse', this.def.tint.map((v) => v * 1.4) as [number, number, number]); const b = this.mount, d = len(b.x - this.x, b.z - this.z); if (d > 45 || !b.x) { let ok = false; for (let k = 0; k < 14 && !ok; k++) { const a = this.camYaw + Math.PI + (Math.random() - 0.5) * 2.4, r = 20 + Math.random() * 12, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r; if (g.nav.open(x, z)) { b.x = x; b.z = z; b.y = g.solids.floor(x, z, this.y + 4); ok = true; } } if (!ok) { b.x = this.x + 2; b.z = this.z + 2; b.y = this.y; } } this.coming = true; }
    const b = this.mount; if (!b) return;
    if (!this.riding) { const d = len(this.x - b.x, this.z - b.z); let v = 0; if (this.coming) { if (d < 2.4) this.coming = false; else { const q = angle(Math.atan2(this.x - b.x, this.z - b.z) - b.yaw) * damp(4, dt); b.yaw += q; b.turn += (clamp((q / Math.max(dt, 1e-3)) * 0.4, -1, 1) - b.turn) * damp(5, dt); v = Math.min(12, 1.5 + d * 0.8); } } else b.turn *= 1 - damp(5, dt); b.air = 0; const at = angle(Math.atan2(this.x - b.x, this.z - b.z) - b.yaw); b.gaze = d < 14 && Math.abs(at) < 2.4 ? clamp(at, -1.2, 1.2) : 0; b.speed += (v - b.speed) * Math.min(1, dt * 4); const p = { x: b.x + Math.sin(b.yaw) * b.speed * dt, z: b.z + Math.cos(b.yaw) * b.speed * dt }; g.solids.push(p, 0.7, b.y, 1.8); b.x = p.x; b.z = p.z; b.y += (g.solids.floor(b.x, b.z, b.y + 1) - b.y) * Math.min(1, dt * 12); b.slope += (this.horseSlope(b) - b.slope) * Math.min(1, dt * 6); const vis = g.sees(b.x, b.y + 1, b.z, 2); b.update(dt, vis); if (vis) b.submit(g.lines / Math.max(0.5, g.eyeDist(b))); }
  }
  private coming = false;
  private horseSlope(b: Beast) { const f = 1.1, a = this.g.solids.floor(b.x + Math.sin(b.yaw) * f, b.z + Math.cos(b.yaw) * f, b.y + 0.6), c = this.g.solids.floor(b.x - Math.sin(b.yaw) * f, b.z - Math.cos(b.yaw) * f, b.y + 0.6); return -Math.atan((a - c) / (2 * f)); }
  private holster: GunId | null = null;
  private getOn() { const b = this.mount!; this.holster = this.arms.cur; this.arms.draw(null); this.agile.reset(); this.cancel(); this.riding = true; this.crouching = false; this.blocking = false; this.x = b.x; this.z = b.z; this.y = b.y; this.yaw = b.yaw; this.horseV = 0; this.vx = this.vz = this.kx = this.kz = 0; this.g.audio.at('mount', this.x, this.y, this.z, 0.7); }
  dismount(thrown = false) { if (!this.riding) return; this.riding = false; if (this.holster) { this.arms.draw(this.holster); this.holster = null; } this.fig!.riding = 0; const b = this.mount!, a = b.yaw + Math.PI / 2; this.x = b.x + Math.sin(a) * 1.15; this.z = b.z + Math.cos(a) * 1.15; const p = { x: this.x, z: this.z }; this.g.solids.push(p, 0.4, b.y, 1.8); this.x = p.x; this.z = p.z; this.y = this.g.solids.floor(this.x, this.z, b.y + 1); this.vx = Math.sin(b.yaw) * this.horseV * 0.4; this.vz = Math.cos(b.yaw) * this.horseV * 0.4; if (thrown) { this.down = 1; this.fig!.action('Hit_B', 0.8, false); } }
  private ride(dt: number) {
    const g = this.g, I = g.input, b = this.mount!, [ax, ay] = this.axis(), fast = I.down('ShiftLeft') && this.stamina > 1; this.pick(); this.aiming *= Math.exp(-8 * dt);
    const top = ay > 0.1 ? (fast ? 15.5 : 7) : ay < -0.1 ? -1.6 : 0; if (fast && ay > 0.1) { this.stamina -= 4 * dt; this.rest = 0.3; } this.horseV += clamp(top - this.horseV, -(ay < -0.1 ? 13 : 5) * dt, (this.horseV < 7 ? 6.5 : 4) * dt);
    const want = Math.abs(ay) + Math.abs(ax) > 0.1 ? this.camYaw - ax * (Math.abs(this.horseV) > 1 ? 0.75 : 1.4) : b.yaw, rate = this.horseV > 9 ? 1.7 : 2.6, turn = clamp(angle(want - b.yaw), -rate * dt, rate * dt); if (Math.abs(this.horseV) > 0.4 || Math.abs(ax) > 0.1) b.yaw += turn; b.turn += (clamp((turn / dt) * 0.6, -1, 1) - b.turn) * Math.min(1, dt * 5); b.bank += (clamp(-(turn / dt) * this.horseV * 0.012, -0.2, 0.2) * -1 - b.bank) * Math.min(1, dt * 5);
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), s = this.horseSlope(b); let v = this.horseV * (1 - clamp(Math.max(0, -s) * 0.75, 0, 0.6)); if (-s > 0.85) { v = Math.min(v, 0); this.horseV *= 0.9; }
    const p = { x: b.x + fx * v * dt, z: b.z + fz * v * dt }, ox = p.x, oz = p.z; if (g.ground.y(p.x, p.z) < -1.15 && g.solids.floor(p.x, p.z, b.y) < 0.3) { p.x = b.x; p.z = b.z; this.horseV *= 0.5; } const mx = p.x - b.x, mz = p.z - b.z; p.x = b.x; p.z = b.z; if (g.solids.walk(p, mx, mz, 0.62, b.y, 2.2) && Math.abs(v) > 3 && len(p.x - ox, p.z - oz) > Math.abs(v) * dt * 0.45) this.horseV *= Math.exp(-5 * dt); b.x = p.x; b.z = p.z;
    const f = g.solids.floor(b.x, b.z, b.y); if (this.grounded) { if (I.hit('Space') && this.horseV > 3) { this.vy = 6.6; this.grounded = false; b.y += 0.05; } else if (b.y - f > 1) { this.grounded = false; this.vy = 0; } else b.y += (f - b.y) * Math.min(1, dt * 14); } if (!this.grounded) { this.vy -= 17 * dt; b.y += this.vy * dt; if (b.y <= f) { b.y = f; this.grounded = true; this.shake = Math.max(this.shake, 0.25); g.audio.at('hoof', b.x, b.y, b.z, 1); g.fx.dust(b.x, b.y, b.z, 6, 0.4); } }
    b.slope += (s - b.slope) * Math.min(1, dt * 7); b.speed = this.horseV; this.vx = fx * v; this.vz = fz * v; this.x = b.x; this.z = b.z; this.y = b.y; this.yaw = b.yaw;
    if (this.horseV > 8) for (const m of g.mobs) if (m.alive && m.side !== 0 && m.lastHit > 0.8 && !m.spec.boss && len(m.x - b.x - fx * 1.2, m.z - b.z - fz * 1.2) < 1.35) { g.hurt(m, 16 * this.damage() * (this.horseV / 12), this, { push: 9, stun: 1.3, heavy: true }); this.horseV *= 0.86; }
    if ((I.hit('M0') || I.hit('M2')) && !this.act) { const s2: Swing = this.def.id === 'arcanist' ? this.def.combo[0] : { clip: I.hit('M2') ? '1H_Melee_Attack_Slice_Horizontal' : '1H_Melee_Attack_Slice_Diagonal', speed: 1.7, reach: 3.1, arc: 1.9, dmg: 30, push: 5, stun: 0.7, upper: true }; this.swing(s2, this.damage() * (1 + Math.max(0, this.horseV) / 16), s2.kind ? [this.aim.x, this.aim.y, this.aim.z] : undefined, Math.random() < this.critChance()); }
    if (I.hit('KeyF')) this.potion(); if (I.hit('KeyX')) this.avatar();
  }
  private sit(dt: number) {
    const b = this.mount!, f = this.fig!, o = this.saddle, I = f.irons; b.air += ((this.grounded ? 0 : 1) - b.air) * damp(9, dt); b.gaze = 0; b.update(dt, true); b.submit(this.g.lines / this.away); b.seat(o); for (let i = 0; i < 2; i++) { b.point(0, i ? -0.318 : 0.318, 0.925, -0.09, FOOT); I[i * 3] = FOOT.x; I[i * 3 + 1] = FOOT.y; I[i * 3 + 2] = FOOT.z; }
    // the rider rises to the trot, and at a gallop stands in the stirrups and lets the horse move underneath
    const [rise, up] = b.lilt, free = up * 0.55; this.perch += (o.y - b.y - this.perch) * (free > 0.02 ? damp(7, dt) : 1); o.y += (this.perch + b.y - o.y) * free + rise * 0.075 + up * 0.07; f.riding = 1; f.lean += (b.slope * 0.45 + 0.05 + up * 0.3 + rise * 0.1 - f.lean) * damp(10, dt); const s = up * 0.06; o.x += Math.sin(b.yaw) * s; o.z += Math.cos(b.yaw) * s;
  }
  private perch = 1.66;
  saddle = { x: 0, y: 0, z: 0 };

  // ---- body and camera ------------------------------------------------------------------------------------------
  private step(dt: number) {
    const v = len(this.vx, this.vz); if (!this.grounded || v < 0.8) return; if (this.riding) { const n = this.mount!.steps; if (n === this.steps) return; this.steps = n; } else if (!falls(this, dt)) return; const g = this.g, soft = this.crouching ? 0.25 : 1;
    if (this.room && !this.room.open) { g.audio.at(g.rooms.tread(this), this.x, this.y, this.z, (v > 6 ? 0.5 : 0.34) * soft); return; }
    if (this.riding) { g.audio.at('hoof', this.x, this.y, this.z, this.horseV > 9 ? 0.5 : 0.36); if (this.horseV > 9) g.fx.dust(this.x - Math.sin(this.yaw), this.y, this.z - Math.cos(this.yaw), 2, 0.4); return; }
    const onStone = this.y - g.ground.y(this.x, this.z) > 0.15, wet = g.ground.y(this.x, this.z) < 0.05 && !onStone; g.audio.at(wet ? 'splash' : onStone || g.ground.yard(this.x, this.z) > 0.6 ? 'stepS' : g.ground.road(this.x, this.z) > 0.4 ? 'stepD' : 'stepG', this.x, this.y, this.z, (v > 6 ? 0.5 : 0.32) * soft); if (v > 6 && g.ground.road(this.x, this.z) > 0.3) g.fx.dust(this.x, this.y, this.z, 1, 0.16); if (wet) { g.fx.emit(P.drop, this.x, 0.05, this.z, { n: v > 6 ? 14 : 7, v: v > 6 ? 1.7 : 1, up: v > 6 ? 2.2 : 1.3, s: 0.0085, life: 0.5, g: 9.8, c: [0.8, 0.88, 0.93], a: 0.8, r: 0.12 }); g.fx.ripple(this.x, this.z, v > 6 ? 0.55 : 0.32); }
  }
  protected override pose(f: Figure, sp: number) {
    const dt = this.dt, first = this.view === 'first'; f.crouch += ((this.crouching ? 1 : 0) - f.crouch) * damp(13, dt); if (this.riding) { f.play('Stand', 0.2); f.x = this.saddle.x; f.y = this.saddle.y - 0.74; f.z = this.saddle.z; f.headYaw += (clamp(angle(this.camYaw - this.yaw), -1.1, 1.1) * 0.8 - f.headYaw) * damp(7, dt); f.headPitch += (-f.lean * 0.7 - f.headPitch) * damp(7, dt); f.pitch = 0; f.hipYaw = 0; return; } f.riding = 0;
    if (this.seat) { const k = ease(this.sat), q = this.seat; f.play(this.up && this.sat < 0.55 ? 'Stand' : this.part?.says ? 'SitTalk' : 'Sit', 0.5); f.guard = ''; f.lean = f.roll = 0; f.hipYaw *= 0.8; f.x += (q.x - f.x) * k; f.z += (q.z - f.z) * k; f.y += (q.y - 0.44 - f.y) * k; f.pitch += (lean(this.sat) - f.pitch) * damp(9, dt); f.headYaw += (clamp(angle(this.camYaw - this.yaw), -1, 1) * 0.8 - f.headYaw) * damp(6, dt); f.headPitch *= 0.95; return; }
    const A = this.agile, gun = this.arms.cur, wall = A.wall; this.hang += ((wall ? wall.side * 0.3 : 0) - this.hang) * damp(13, dt); f.roll += this.hang; if (A.gliding) f.lean = 0.55; else if (A.swimming) f.lean = 0.35;
    if (gun) { const ready = this.aiming > 0.2 || sp < 6.4 || this.g.input.down('M0'); if (ready && f.acting === '') { f.action('2H_Ranged_Aiming', 0.6, true, 0, 0.12); f.loopAction(); } else if (!ready && f.acting === '2H_Ranged_Aiming') f.stopAction(0.15); } else if (f.acting === '2H_Ranged_Aiming') f.stopAction(0.12);
    // seen from its own eyes the back stays straight: a chest that bows would come into view
    if (first) f.lean = f.roll = 0;
    const up = !!this.act?.s.kind || !!gun || this.aiming > 0.3 || this.charge > 0 || this.slide > 0, bow = first ? clamp(this.camPitch * 0.12, -0.08, 0.1) : this.act && !this.act.s.kind ? this.stoops : up && !this.leap ? clamp(this.camPitch * 0.8, -0.6, 0.7) : this.crouching ? 0.35 : 0, look = angle(this.camYaw - this.yaw), away = Math.abs(look) > 2; f.pitch += (bow - f.pitch) * damp(20, dt);
    f.headYaw += ((this.act || away ? 0 : clamp(look, -1, 1) * 0.75) - f.headYaw) * damp(8, dt); f.headPitch += ((this.act || away || up ? 0 : clamp(this.camPitch * 0.55, -0.45, 0.5)) - f.headPitch) * damp(8, dt); f.hipYaw *= wall || this.slide > 0 ? 0.8 : 1;
    if (this.slide > 0) { f.play('Sit_Floor_Idle', 0.12); return; } if (wall) { f.play('Running_B', 0.1, 1.6); return; }
    if (this.aiming > 0.4 && sp < 0.3 && !gun) { f.play('2H_Ranged_Aiming', 0.2); return; } if (this.charge > 0 && sp < 0.3) return; super.pose(f, sp);
  }
  protected override get footed() { return super.footed && !this.riding && !this.seat && !this.agile.swimming && this.slide <= 0 && this.dodge <= 0.05 && !this.lunging && this.whirl <= 0; }

  /** Both hands on a focus carried over the shoulder. */
  private hands(dt: number, eyes: boolean) {
    const f = this.fig!, L = f.left, R = f.right, A = this.agile, gun = this.arms.cur, calm = !this.riding && !this.seat && !this.busy && !this.dead && !f.nip && !this.lunging && this.whirl <= 0 && this.dodge <= 0 && !A.swimming && !A.hook;
    const to = !eyes && !!gun && calm && !!this.arms.support(L) ? 1 : 0;
    if (this.riding) {
      // the reins in the left hand, the right one on the thigh until it has something to do
      const b = this.mount!, free = this.act || f.acting ? 0 : 1, sx = Math.sin(b.yaw), cz = Math.cos(b.yaw), sh = this.def.parts.includes('shield'); L.w += (1 - L.w) * damp(9, dt); R.w += (free - R.w) * damp(free ? 5 : 16, dt); b.point(0, sh ? 0.13 : 0.045, sh ? 1.86 : 1.85, sh ? 0.13 : 0.23, L); L.from = -1; L.strapped = false; [L.ax, L.ay, L.az] = this.g.tips.L; L.dx = sx * 0.6; L.dy = 0.8; L.dz = cz * 0.6;
      b.point(0, -0.24, 1.83, 0.1, R); R.from = -1; R.strapped = false; [R.ax, R.ay, R.az] = this.g.tips.R; R.dx = sx * 0.55 - cz * 0.3; R.dy = 0.8; R.dz = cz * 0.55 + sx * 0.3; return;
    }
    R.w += (to - R.w) * (1 - Math.exp(-dt * (to ? 7 : 18))); L.w += (to - L.w) * (1 - Math.exp(-dt * (to ? 9 : 18))); if (!to && R.w < 0.01) { R.w = 0; return; }
    if (!gun) return; // the butt comes in to the shoulder, so that the other hand reaches the front grip
    const d = this.rig.sight.d, l = len(d.x, d.z) || 1, rx = -d.z / l, rz = d.x / l, near = GUNS[gun].kind === 'semi' ? 0.42 : 0.3, a = this.aiming; R.from = -1; R.dx = R.dy = R.dz = 0; L.strapped = false; const side = 0.17 - a * 0.06, up = -0.3 + a * 0.13;
    R.x = this.x + d.x * near + rx * side; R.y = this.y + 1.66 - f.crouch * 0.32 + d.y * near + up; R.z = this.z + d.z * near + rz * side;
  }
  protected override get away() { return this.firstEye ? 1 : Math.max(0.5, this.g.eyeDist(this)); }
  protected override animate(dt: number) {
    const play = this.g.mode === 'fight' && !this.dead, own = this.firstEye && play, f = this.fig!, gun = !!this.arms.cur && !this.riding; f.parts = gun || this.g.story.talking ? this.bare : this.def.parts;
    // through the hero's own eyes the head, and the arms that another lens already draws, stay out of the picture; the shadow keeps them
    f.eyes = own ? (this.palms.on ? 2 : 1) : 0; if (own) { f.front[0] = this.rig.lead - 0.02; f.front[1] = Math.sin(this.camYaw); f.front[2] = Math.cos(this.camYaw); } f.veil = own || !play ? 0 : clamp((1.05 - this.rig.gap) / 0.6, 0, 0.94); this.dist = 0; f.glow = this.ult > 0 ? 1 : 0; this.hands(dt, own); super.animate(dt);
  }
  protected override stand() { const P = this.part; return P ? (P.clip === 'Kneel' && P.says ? 'KneelTalk' : P.clip) || (P.says ? hands(P.mood, this.g.time / 7) : 'Listen') : super.stand(); }
  protected override idle() { return this.def.id === 'arcanist' ? '2H_Melee_Idle' : 'Idle'; }
  protected override get tense() { return !this.arms.cur && !this.part && (this.g.calm < 4 || !!this.rig.foe); }
  protected override landed(v: number) { if (this.leap) return; if (v > 20 && !this.g.rift.on) { if (this.g.input.down('KeyC') || this.dodge > 0) this.g.hud.word('Caída amortiguada'); else this.g.hurt(this, (v - 20) * 8, null, {}); } if (v > 4) { this.g.audio.at('land', this.x, this.y, this.z, Math.min(1, v / 14)); this.g.fx.dust(this.x, this.y, this.z, 3, 0.25); this.shake = Math.max(this.shake, Math.min(0.5, v * 0.025)); } }
  override die() { this.dismount(); this.getUp(true); super.die(); this.whirl = 0; this.dash = null; this.leap = null; this.charge = 0; this.agile.reset(); }
  parrying() { return this.blockT < 0.2 + (this.perks.parry ?? 0) * 0.05; }

  camera(dt: number, real: number) { this.rig.update(dt, real); }
}
