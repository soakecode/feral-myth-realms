import * as T from 'three';
import { Beast } from '../gfx/beast.js';
import type { Figure } from '../gfx/figure.js';
import { HEROES, STAT, type HeroDef, type HeroId, type Item, type PowerId, type Slot, type Spec, type StatId, type Swing } from './defs.js';
import { Agile } from './agile.js';
import type { Game } from './game.js';
import { Arsenal, GUNS, type GunId } from './guns.js';
import { angle, clamp, Unit } from './unit.js';

const STEEL = new Set(['sword', 'shield', 'axe', 'axeL', 'staff', 'maul', 'spear', 'bow']);
export type View3 = 'third' | 'first';
/** The player's body, camera and arsenal. */
export class Hero extends Unit {
  readonly def: HeroDef;
  camYaw = Math.PI; camPitch = 0.12; view: View3 = 'third'; aiming = 0; private fov = 62; private boom = 3.2; private sideCam = 0.5; private pivotY = 0; private bob = 0; shake = 0; kick = 0;
  stamina: number; maxStamina: number; private rest = 0; fury = 0; ult = 0;
  combo = 0; private comboT = 0; private queued = 0; charge = 0; private heldT = 0; dodge = 0; slide = 0; crouching = false; private blockT = 9; riposte = 0; focus = 0; cry = 0; thirst = 0; whirl = 0; private whirlHit = 0; private dash: { t: number; x: number; z: number; hit: Set<Unit> } | null = null; private leap: { t: number; r: number; dmg: number } | null = null;
  readonly cds: [number, number, number] = [0, 0, 0]; private throwT = 0;
  xp = 0; points = 0; perks: Record<string, number> = {}; gear: Partial<Record<Slot, Item>> = {}; bag: Item[] = []; potions = 3; maxPotions = 5; private drink = 0; phoenix = 0;
  mount: Beast | null = null; riding = false; private horseV = 0; private horseCall = 0; private steps = 0; private airT = 0;
  readonly arms: Arsenal; readonly agile: Agile;
  readonly aim = new T.Vector3(); aimUnit: Unit | null = null; stats: Record<StatId, number>;

  constructor(g: Game, id: HeroId, x: number, z: number) {
    const d = HEROES[id], spec: Spec = { id: 'hero', name: d.name, parts: d.parts, tint: d.tint, scale: 1, hp: d.hp, walk: 1.8, run: 4.7, poise: 34, r: 0.36, xp: 0, gold: 0, sight: 60, swings: [] };
    super(g, spec, 0, x, z); this.def = d; this.arms = new Arsenal(g, this); this.agile = new Agile(g, this); this.stamina = this.maxStamina = d.stamina; this.stats = this.tally(); this.max = this.hp = this.maxHp(); this.pivotY = this.y;
  }
  get stealth() { return this.riding ? 1.15 : this.crouching ? 0.42 : Math.hypot(this.vx, this.vz) > 6 ? 1.1 : 0.9; }
  /** Leaping or charging: the body is not free to do anything else. */
  get lunging() { return !!this.dash || !!this.leap; }
  get leaping() { return this.lunging; }
  get tilt() { return this.agile.tilt; }
  /** Looking through the long sight. */
  get scoped() { return this.arms.cur === 'ojo' && this.aiming > 0.72 && !this.riding && !this.dead; }
  get firstEye() { return (this.view === 'first' || this.scoped) && !this.dead; }
  has(p: PowerId) { return Object.values(this.gear).some((i) => i?.power === p); }
  private tally() { const s = Object.fromEntries(Object.keys(STAT).map((k) => [k, 0])) as Record<StatId, number>; for (const i of Object.values(this.gear)) if (i) for (const [k, v] of Object.entries(i.stats)) s[k as StatId] += v!; return s; }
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
    const g = this.g; if (!this.tick(dt)) return;
    for (let i = 0; i < 3; i++) this.cds[i] = Math.max(0, this.cds[i] - dt); this.throwT -= dt; this.comboT -= dt; this.riposte -= dt; this.focus -= dt; this.cry -= dt; this.thirst -= dt; this.phoenix -= dt; this.horseCall -= dt; this.queued -= dt; this.blockT += dt; this.drink -= dt; this.dodge = Math.max(0, this.dodge - dt);
    if (this.ult > 0) { this.ult -= dt; const k = this.ult > 0 ? 1.16 : 1; if (this.fig) this.fig.scale += (k - this.fig.scale) * Math.min(1, dt * 5); if (Math.random() < dt * 26) g.fx.emit(2, this.x, this.y + 1, this.z, { v: 0.5, up: 1.4, s: 0.07, life: 0.7, c: this.glowC(), r: 0.5 }); g.fx.lamps.push({ x: this.x, y: this.y + 1.4, z: this.z, r: 9, c: this.glowC().map((v) => v * 2.6) as [number, number, number] }); if (this.ult <= 0) { this.fig!.scale = 1; } }
    if ((this.rest -= dt) <= 0) this.stamina = Math.min(this.maxStamina, this.stamina + 30 * dt); if (this.drink > 0) this.hp = Math.min(this.max, this.hp + (this.max * 0.5 * dt) / 1.4);
    if (g.hud.gifts.on) for (const k of ['Digit1', 'Digit2', 'Digit3']) g.input.eat(k);
    this.look(real);
    if (this.dead) { this.camera(dt, real); return; }
    if (this.riding) { this.ride(dt); this.arms.update(dt, real); } else { this.act2(dt, real); this.walk(dt); }
    this.step(dt); this.horse(dt);
    if (this.riding) this.sit(dt); this.animate(dt); this.camera(dt, real); this.arms.pose(dt, this.firstEye);
    g.engine.grass.press[0].set(this.x, this.z, this.riding ? 1.1 : 0.55);
  }
  glowC(): [number, number, number] { return this.def.id === 'guardian' ? [0.3, 0.6, 1.4] : this.def.id === 'berserker' ? [1.5, 0.3, 0.1] : [0.8, 0.35, 1.5]; }

  private look(real: number) {
    const I = this.g.input, aimK = this.arms.cur ? Math.tan((this.fov * Math.PI) / 360) / 0.62 : 1 - this.aiming * 0.5; if (!I.enabled) return; this.camYaw = angle(this.camYaw - I.dx * 0.0022 * I.sens * aimK); this.camPitch = clamp(this.camPitch + I.dy * 0.0021 * I.sens * aimK * (I.invert ? -1 : 1), -1.15, 1.25);
    // light aim magnetism toward whoever sits near the reticle
    if (this.aimUnit && !this.riding && (I.touch || !this.arms.cur) && (this.aiming > 0.5 || (this.act && this.act.t < this.act.at)) && Math.abs(I.dx) + Math.abs(I.dy) < 5) { const u = this.aimUnit, a = Math.atan2(u.x - this.g.engine.view.camera.position.x, u.z - this.g.engine.view.camera.position.z); this.camYaw = angle(this.camYaw + clamp(angle(a - this.camYaw), -0.35, 0.35) * Math.min(1, real * 2.2)); }
  }
  private wish(speed: number) { const [ax, ay] = this.g.input.axis(), s = Math.sin(this.camYaw), c = Math.cos(this.camYaw); this.wishX = (s * ay - c * ax) * speed; this.wishZ = (c * ay + s * ax) * speed; return Math.hypot(ax, ay); }

  private walk(dt: number) {
    const g = this.g, I = g.input, [, ay] = I.axis(), moving = this.wish(1) > 0.1; let v = this.spec.run * (1 + this.stats.speed / 100) * (this.thirst > 0 ? 1.25 : 1) * (this.ult > 0 ? 1.15 : 1);
    const A = this.agile, sprint = moving && I.down('ShiftLeft') && ay > -0.3 && !this.act && !this.blocking && this.aiming < 0.3 && this.stamina > 1 && !this.crouching;
    if (sprint) { v = 7.4 * (1 + this.stats.speed / 100) * (this.thirst > 0 ? 1.2 : 1); if (!g.rift.on) { this.stamina -= 5 * dt; this.rest = Math.max(this.rest, 0.3); } }
    v *= A.extra.speed; if (this.crouching) v = 2.1; if (this.blocking) v *= 0.45; if (this.aiming > 0.4) v *= this.arms.cur ? 0.66 : 0.5; if (this.charge > 0) v *= 0.45; if (this.act) v *= this.act.s.upper && this.def.id === 'arcanist' ? 0.62 : 0.24; if (this.whirl > 0) v = 5.2; if (A.swimming) v = sprint ? 4 : 2.7; else if (this.y < -0.35 && !g.beyond) v *= 0.6;
    if (this.dash) { const d = this.dash; d.t -= dt; this.wishX = this.wishZ = 0; this.vx = d.x * 15; this.vz = d.z * 15; for (const m of g.mobs) if (m.alive && m.side !== 0 && !d.hit.has(m) && m.distTo(this) < 1.5 + m.spec.r) { d.hit.add(m); g.hurt(m, 30 * this.damage(), this, { push: 9, stun: 1.2, heavy: true }); g.stop(0.05); } if (Math.random() < 0.6) g.fx.dust(this.x, this.y, this.z, 1, 0.3); if (d.t <= 0) { this.dash = null; this.vx *= 0.3; this.vz *= 0.3; this.fig!.stopAction(); } }
    else if (this.busy || this.dodge > 0.12) { this.wishX = this.wishZ = 0; } else this.wish(v);
    this.hurry = moving ? 10 : 13; if (this.grounded) this.airT = 0; else this.airT += dt; A.control(dt, moving, ay);
    if (I.hit('KeyQ') || I.hit('AltLeft')) this.roll();
    const lead = this.view === 'first' || this.act || this.blocking || this.aiming > 0.3 || this.charge > 0 || (!!this.arms.cur && !(sprint && !I.down('M0')) && !A.wall) || (this.def.id === 'arcanist' && I.down('M0'));
    if (this.whirl > 0) this.face = null; else if (this.act && this.act.s.aoe && this.act.s.arc > 3) this.face = null; else if (lead) this.face = this.camYaw; else if (A.wall || A.hook) this.face = Math.atan2(this.vx, this.vz); else if (moving && !this.busy) this.face = Math.atan2(this.wishX, this.wishZ); else this.face = null;
    this.turn(dt, this.act ? 16 : lead ? 20 : 12); this.move(dt);
    if (I.hit('KeyF')) this.potion(); if (I.hit('KeyV') && !g.works.pick) { this.view = this.view === 'third' ? 'first' : 'third'; g.hud.toast(this.view === 'first' ? 'Vista en primera persona' : 'Vista en tercera persona'); }
  }
  protected override move(dt: number) { this.agile.move(dt); }
  /** Feet meet the ground at `v` metres per second. */
  land(v: number) { this.landed(v); }
  private roll() {
    if (!this.grounded && !this.agile.swimming) { if (this.dodge <= 0 && !this.lunging && this.agile.dash()) this.dodge = 0.12; return; }
    const cost = 24 * (1 - (this.perks.wind ?? 0) * 0.09); if (this.dodge > 0.12 || this.stun > 0.25 || this.down > 0 || this.frozen > 0 || !this.grounded || this.stamina < cost * 0.6 || this.dash) return; this.spend(cost); this.cancel(); this.stun = 0; this.whirl = 0; this.charge = 0; this.crouching = false; this.blocking = false;
    const [ax, ay] = this.g.input.axis(), m = Math.hypot(ax, ay) > 0.1; let a = this.camYaw; if (m) a = Math.atan2(Math.sin(this.camYaw) * ay - Math.cos(this.camYaw) * ax, Math.cos(this.camYaw) * ay + Math.sin(this.camYaw) * ax); else a = this.yaw + Math.PI;
    const r = angle(a - this.yaw), clip = Math.abs(r) < 0.8 ? 'Dodge_Forward' : Math.abs(r) > 2.3 ? 'Dodge_Backward' : r > 0 ? 'Dodge_Left' : 'Dodge_Right'; this.fig!.action(clip, 1.05, false, 0, 0.05); this.dodge = 0.42; this.invuln = 0.34; this.kx = Math.sin(a) * 13; this.kz = Math.cos(a) * 13; this.vx = this.vz = 0; this.g.audio.at('roll', this.x, this.y, this.z, 0.7); this.g.fx.dust(this.x, this.y, this.z, 4, 0.22);
  }
  /** A blow met thin air: time stretches and the answer hurts more. */
  perfect() { if (this.focus > 1.4) return; this.focus = 2; this.g.slowmo(0.38, 0.55); this.addFury(8); this.g.audio.play('perfect', 0.6); this.g.hud.word('Esquiva perfecta'); }
  potion() { if (this.potions <= 0 || this.hp >= this.max || this.drink > 0) { if (this.potions <= 0) this.g.hud.toast('No te quedan pociones'); return; } this.potions--; this.drink = 1.4; this.g.audio.play('drink', 0.6); if (!this.riding && !this.act) this.fig!.action('Use_Item', 1.5, true); this.g.fx.emit(2, this.x, this.y + 1.1, this.z, { n: 14, v: 0.6, up: 1, s: 0.09, life: 0.9, c: [1, 0.15, 0.12], r: 0.4 }); }

  // ---- attacks ---------------------------------------------------------------------------------------
  private act2(dt: number, real: number) {
    const g = this.g, I = g.input, d = this.def, mage = d.id === 'arcanist'; this.pick();
    if (this.busy) { this.blocking = false; this.charge = 0; this.whirl = 0; this.arms.update(dt, real); return; }
    if (g.works.pick) { this.blocking = false; this.charge = 0; this.aiming *= Math.exp(-10 * dt); return; }
    const armed = this.arms.update(dt, real), lmb = I.down('M0'), rmb = I.down('M2'); this.heldT = lmb ? this.heldT + dt : 0;
    if (armed) this.queued = 0; else if (d.id === 'guardian') { const b = rmb && !this.act && this.dodge <= 0.1 && !this.dash; if (b && !this.blocking) this.blockT = 0; this.blocking = b; this.aiming *= Math.exp(-10 * dt); }
    else if (mage) this.aiming += ((rmb ? 1 : 0) - this.aiming) * Math.min(1, dt * 11);
    else { this.aiming *= Math.exp(-10 * dt); if (I.hit('M2') && this.throwT <= 0 && !this.act && this.stamina > 8) { this.throwT = 1.1; this.spend(14); this.yaw = this.camYaw; this.swing({ clip: 'Throw', speed: 2.6, reach: 40, arc: 0.2, dmg: 34, push: 4, stun: 0.6, kind: 'bolt', upper: true }, this.damage(), [this.aim.x, this.aim.y, this.aim.z]); } }
    if (I.hit('M0') && !armed) this.queued = 0.32;
    const free = !this.act && this.dodge <= 0.14 && !this.dash && !this.leap && this.whirl <= 0;
    if (armed) this.charge = 0; else if (mage) { if (free && this.aiming > 0.6 && lmb) { this.charge = Math.min(1, this.charge + dt / 0.75); this.chargeFx(); } else if (this.charge > 0 && free) { const c = this.charge; this.charge = 0; if (c > 0.35) { this.spend(16); this.go(d.heavy, 0.55 + c * 0.75); this.kick = 1; } else this.queued = 0.2; } else if (free && (lmb || this.queued > 0)) this.light(); }
    else if (this.blocking) { if (this.queued > 0) { this.blocking = false; this.light(); } }
    else { if (free && this.queued > 0) this.light(); else if (free && lmb && this.heldT > 0.42) { this.charge = Math.min(1, this.charge + dt / 0.7); this.chargeFx(); } if (this.charge > 0 && I.up('M0')) { const c = this.charge; this.charge = 0; if (c > 0.25 && this.stamina > 4) { this.spend(18); this.go(d.heavy, 0.65 + c * 0.7); } } if (this.act && this.act.t > this.act.at + 0.04 && this.queued > 0 && !this.act.s.heavy && this.act.end - this.act.t > 0.12) { this.act.end = this.act.t + 0.05; } }
    if (I.hit('Digit1')) this.skill(0); if (I.hit('Digit2')) this.skill(1); if (I.hit('Digit3')) this.skill(2); if (I.hit('KeyX')) this.avatar();
    if (this.whirl > 0) { this.whirl -= dt; this.yaw += dt * 15; if ((this.whirlHit -= dt) <= 0) { this.whirlHit = 0.24; g.audio.at('swing', this.x, this.y + 1, this.z, 0.9); g.area(this, this.x, this.y + 1, this.z, 3, 15 * this.damage(), { push: 1.5, stun: 0.25 }); } this.blade3(); if (this.whirl <= 0) { this.fig!.stopAction(); g.fx.endTrail(this); g.fx.endTrail(this.fig); } }
    if (this.leap) { const l = this.leap; l.t += dt; if (this.grounded && l.t > 0.2) { this.leap = null; this.fig!.stopAction(0.25); g.slam(this, this.x, this.z, l.r, l.dmg, { push: 9, stun: 1, heavy: true }, this.glowC()); this.shake = Math.max(this.shake, 0.9); } }
  }
  private chargeFx() { const g = this.g, p = { x: 0, y: 0, z: 0 }; if (this.fig!.acting === '') this.fig!.play(this.def.id === 'arcanist' ? '2H_Ranged_Aiming' : '2H_Melee_Idle', 0.15); g.tip(this.fig!, 'R', this.def.id === 'arcanist' ? 1 : 0.7, p); if (Math.random() < 0.5) g.fx.emit(2, p.x, p.y, p.z, { v: 0.3, s: 0.05 + this.charge * 0.1, life: 0.25, c: this.glowC() }); if (this.charge >= 1 && Math.random() < 0.3) g.fx.emit(5, p.x, p.y, p.z, { v: 0.6, s: 0.12, life: 0.3, c: this.glowC() }); }
  private blade3() { const f = this.fig!, a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }; this.g.tip(f, 'R', 0.2, a); this.g.tip(f, 'R', 0.75, b); this.g.fx.trail(this, a.x, a.y, a.z, b.x, b.y, b.z, [1, 0.5, 0.2]); this.g.tip(f, 'L', 0.2, a); this.g.tip(f, 'L', 0.75, b); this.g.fx.trail(f, a.x, a.y, a.z, b.x, b.y, b.z, [1, 0.5, 0.2]); }
  private light() { this.queued = 0; if (this.comboT <= 0) this.combo = 0; const s = this.def.combo[this.combo % 3]; this.combo++; this.comboT = 1.25; this.go(s, 1); }
  private go(s: Swing, mult: number) {
    // step toward the foe under the reticle, or the nearest one ahead
    if (this.view === 'third' && !s.kind) { const m = this.g.nearest(this, 4.2, this.camYaw, 1.1); if (m) this.camAssist = this.yawTo(m); else this.camAssist = null; this.yaw = this.camAssist ?? this.camYaw; } else this.yaw = this.camYaw;
    const haste = (this.ult > 0 ? 1.2 : 1) * (this.thirst > 0 ? 1.18 : 1); this.swing(haste > 1 ? { ...s, speed: s.speed * haste } : s, mult * this.damage(), s.kind ? [this.aim.x, this.aim.y, this.aim.z] : undefined, Math.random() < this.critChance()); this.riposte > 0 && (this.act!.crit = true); this.focus = 0; this.riposte = 0;
  }
  private low = 0; private camAssist: number | null = null;
  protected override canStep() { const m = this.g.nearest(this, 1.7, this.yaw, 1); return !m && this.view === 'third'; }
  skill(i: 0 | 1 | 2) {
    const g = this.g, d = this.def, s = d.skills[i]; if (this.cds[i] > 0 || this.busy || this.riding || this.dash || this.leap) { if (this.cds[i] > 0) g.audio.play('deny', 0.3); return; } this.cancel(); this.charge = 0; this.blocking = false; this.cds[i] = this.recharge(s.cd); this.yaw = this.camYaw; const sx = Math.sin(this.camYaw), cz = Math.cos(this.camYaw), D = this.damage();
    if (d.id !== 'arcanist' && i === 2) { this.vy = 8.4; this.grounded = false; this.y += 0.06; this.kx = sx * 17; this.kz = cz * 17; this.leap = { t: 0, r: 5, dmg: 62 * D }; this.fig!.action('2H_Melee_Attack_Chop', 1.25, false, 0.1); g.audio.at('jump', this.x, this.y, this.z, 0.9); return; }
    if (d.id === 'guardian') { if (i === 0) { this.dash = { t: 0.55, x: sx, z: cz, hit: new Set() }; this.fig!.action('Block_Attack', 0.9, false); g.audio.at('charge', this.x, this.y, this.z, 0.8); } else { this.cry = 10; this.fig!.action('Cheer', 1.3, true); g.audio.at('roar', this.x, this.y + 1.5, this.z, 0.9); g.fx.rings.push(); g.wave(this.x, this.z, 13, [0.35, 0.6, 1], 0.8); for (const m of g.mobs) if (m.alive && m.side === 1 && m.distTo(this) < 12) { m.weak = 6; if (!m.spec.boss) { m.stun = Math.max(m.stun, 0.6); m.cancel(); } m.rouse(this, 0); } } return; }
    if (d.id === 'berserker') { if (i === 0) { this.whirl = 2.1; this.whirlHit = 0; this.fig!.action('2H_Melee_Attack_Spinning', 1, true); this.fig!.loopAction(); } else { this.thirst = 10; this.fig!.action('Cheer', 1.4, true); g.audio.at('roar', this.x, this.y + 1.5, this.z, 1); g.wave(this.x, this.z, 8, [1, 0.15, 0.08], 0.7); } return; }
    if (i === 0) { this.fig!.action('2H_Melee_Attack_Chop', 2, false); g.audio.at('ice', this.x, this.y, this.z, 0.9); g.wave(this.x, this.z, 9, [0.5, 0.85, 1.4], 0.6); g.fx.emit(5, this.x, this.y + 0.4, this.z, { n: 60, v: 9, up: 0.5, s: 0.13, life: 0.6, c: [0.55, 0.85, 1.3], drag: 2 }); for (const m of g.mobs) if (m.alive && m.side !== 0 && m.distTo(this) < 8.5) { g.hurt(m, 24 * D, this, { push: 1, stun: 0.2 }); if (!m.spec.boss) { m.frozen = 3; m.cancel(); } else m.weak = 4; } }
    else if (i === 1) { this.fig!.action('Spellcast_Raise', 2, true); const p = this.groundAim(38); g.meteor(p.x, p.z, 96 * D, 5.2, this); }
    else { const p = { x: this.x, z: this.z }; let r = 0; const [ax, ay] = g.input.axis(), a = Math.hypot(ax, ay) > 0.1 ? Math.atan2(sx * ay - cz * ax, cz * ay + sx * ax) : this.camYaw; for (let k = 1; k <= 24; k++) { const q = { x: this.x + Math.sin(a) * k * 0.5, z: this.z + Math.cos(a) * k * 0.5 }, f = g.solids.floor(q.x, q.z, this.y + 1.2, 0.6); if (g.solids.blocked(q.x, q.z, 0.4, f, 1.7) || f < -0.9 || Math.abs(f - this.y) > 5 + k * 0.3) break; p.x = q.x; p.z = q.z; r = k; } if (r) { this.blinkFx(); this.x = p.x; this.z = p.z; this.y = g.solids.floor(p.x, p.z, this.y + 2, 0.6); this.blinkFx(); g.audio.at('blink', this.x, this.y, this.z, 0.8); this.invuln = 0.3; this.focus = Math.max(this.focus, 1.4); } }
  }
  private blinkFx() { this.g.fx.emit(2, this.x, this.y + 1, this.z, { n: 26, v: 2.4, s: 0.16, life: 0.5, c: [0.5, 0.35, 1.3], r: 0.4 }); this.g.fx.flashLight(this.x, this.y + 1, this.z, 10, [3, 2, 9], 0.3); }
  avatar() { if (this.fury < 100 || this.ult > 0 || this.busy) { if (this.fury < 100) this.g.hud.toast('La furia aún no está llena'); return; } this.fury = 0; this.ult = 14; this.hp = Math.min(this.max, this.hp + this.max * 0.35); this.cancel(); this.fig!.action('Cheer', 1.2, false); this.invuln = 1; const g = this.g; g.audio.at('roar', this.x, this.y + 1.5, this.z, 1.2); g.slowmo(0.35, 0.7); g.wave(this.x, this.z, 12, this.glowC(), 0.9); g.fx.boom(this.x, this.y + 0.6, this.z, 1.3, this.glowC().map((v) => v * 0.6) as [number, number, number]); this.shake = 0.8; g.area(this, this.x, this.y + 1, this.z, 7, 30 * this.damage(), { push: 9, stun: 1.2, heavy: true }); g.hud.banner(this.def.ult, ''); }

  /** What the reticle is on. */
  private pick() {
    const g = this.g, c = g.engine.view.camera, o = c.position, f = c.getWorldDirection(new T.Vector3()), back = this.view === 'third' ? 2.6 : 0; let best = 1e9; this.aimUnit = null;
    for (const m of g.mobs) { if (!m.alive || m.side === 0 || m.hidden) continue; const cy = m.y + m.tall * 0.55, dx = m.x - o.x, dy = cy - o.y, dz = m.z - o.z, t = dx * f.x + dy * f.y + dz * f.z; if (t < back || t > 95) continue; const ex = f.x * t - dx, ey = Math.max(0, Math.abs(f.y * t - dy) - m.tall * 0.42), ez = f.z * t - dz, r = m.spec.r + 0.12 + t * 0.012; if (ex * ex + ey * ey + ez * ez < r * r && t < best) { best = t; this.aimUnit = m; } }
    const wall = g.solids.ray(o.x, o.y, o.z, f.x, f.y, f.z, 120); if (this.aimUnit && best > wall + 1.5) { this.aimUnit = null; best = 1e9; } const t = Math.min(best, wall); this.aim.copy(o).addScaledVector(f, t);
    if (this.aimUnit) { const u = this.aimUnit; if (this.aim.y < u.y + u.tall * 0.8) { const k = 0.55; this.aim.x += (u.x - this.aim.x) * k; this.aim.z += (u.z - this.aim.z) * k; } }
  }
  groundAim(max: number) { const dx = this.aim.x - this.x, dz = this.aim.z - this.z, d = Math.hypot(dx, dz), k = d > max ? max / d : 1; return { x: this.x + dx * k, z: this.z + dz * k }; }

  // ---- horse ----------------------------------------------------------------------------------------------
  private horse(dt: number) {
    const g = this.g, I = g.input; if (I.hit('KeyH') && !g.rift.on) { if (this.riding) { this.dismount(); return; } if (this.mount && Math.hypot(this.mount.x - this.x, this.mount.z - this.z) < 3.2) { this.getOn(); return; } if (this.horseCall > 0) return; this.horseCall = 1.5; g.audio.play('whistle', 0.5); if (!this.mount) this.mount = new Beast(g.engine.cast, 'horse', this.def.tint.map((v) => v * 1.4) as [number, number, number]); const b = this.mount, d = Math.hypot(b.x - this.x, b.z - this.z); if (d > 45 || !b.x) { let ok = false; for (let k = 0; k < 14 && !ok; k++) { const a = this.camYaw + Math.PI + (Math.random() - 0.5) * 2.4, r = 20 + Math.random() * 12, x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r; if (g.nav.open(x, z)) { b.x = x; b.z = z; b.y = g.solids.floor(x, z, this.y + 4); ok = true; } } if (!ok) { b.x = this.x + 2; b.z = this.z + 2; b.y = this.y; } } this.coming = true; }
    const b = this.mount; if (!b) return;
    if (!this.riding) { const d = Math.hypot(this.x - b.x, this.z - b.z); let v = 0; if (this.coming) { if (d < 2.4) this.coming = false; else { const a = Math.atan2(this.x - b.x, this.z - b.z); b.yaw += angle(a - b.yaw) * Math.min(1, dt * 4); v = Math.min(12, 1.5 + d * 0.8); } } b.speed += (v - b.speed) * Math.min(1, dt * 4); const p = { x: b.x + Math.sin(b.yaw) * b.speed * dt, z: b.z + Math.cos(b.yaw) * b.speed * dt }; g.solids.push(p, 0.7, b.y, 1.8); b.x = p.x; b.z = p.z; b.y += (g.solids.floor(b.x, b.z, b.y + 1) - b.y) * Math.min(1, dt * 12); b.slope += (this.horseSlope(b) - b.slope) * Math.min(1, dt * 6); const vis = g.sees(b.x, b.y + 1, b.z, 2); b.update(dt, vis); if (vis) b.submit(Math.hypot(g.eye.x - b.x, g.eye.z - b.z) > 40); }
  }
  private coming = false;
  private horseSlope(b: Beast) { const f = 1.1, a = this.g.solids.floor(b.x + Math.sin(b.yaw) * f, b.z + Math.cos(b.yaw) * f, b.y + 0.6), c = this.g.solids.floor(b.x - Math.sin(b.yaw) * f, b.z - Math.cos(b.yaw) * f, b.y + 0.6); return -Math.atan((a - c) / (2 * f)); }
  private holster: GunId | null = null;
  private getOn() { const b = this.mount!; this.holster = this.arms.cur; this.arms.draw(null); this.agile.reset(); this.cancel(); this.riding = true; this.crouching = false; this.blocking = false; this.x = b.x; this.z = b.z; this.y = b.y; this.yaw = b.yaw; this.horseV = 0; this.vx = this.vz = this.kx = this.kz = 0; this.g.audio.at('mount', this.x, this.y, this.z, 0.7); }
  dismount(thrown = false) { if (!this.riding) return; this.riding = false; if (this.holster) { this.arms.draw(this.holster); this.holster = null; } this.fig!.riding = 0; const b = this.mount!, a = b.yaw + Math.PI / 2; this.x = b.x + Math.sin(a) * 1.15; this.z = b.z + Math.cos(a) * 1.15; const p = { x: this.x, z: this.z }; this.g.solids.push(p, 0.4, b.y, 1.8); this.x = p.x; this.z = p.z; this.y = this.g.solids.floor(this.x, this.z, b.y + 1); this.vx = Math.sin(b.yaw) * this.horseV * 0.4; this.vz = Math.cos(b.yaw) * this.horseV * 0.4; if (thrown) { this.down = 1; this.fig!.action('Hit_B', 0.8, false); } }
  private ride(dt: number) {
    const g = this.g, I = g.input, b = this.mount!, [ax, ay] = I.axis(), fast = I.down('ShiftLeft') && this.stamina > 1; this.pick(); this.aiming *= Math.exp(-8 * dt);
    const top = ay > 0.1 ? (fast ? 15.5 : 7) : ay < -0.1 ? -1.6 : 0; if (fast && ay > 0.1) { this.stamina -= 4 * dt; this.rest = 0.3; } this.horseV += clamp(top - this.horseV, -(ay < -0.1 ? 13 : 5) * dt, (this.horseV < 7 ? 6.5 : 4) * dt);
    const want = Math.abs(ay) + Math.abs(ax) > 0.1 ? this.camYaw - ax * (Math.abs(this.horseV) > 1 ? 0.75 : 1.4) : b.yaw, rate = this.horseV > 9 ? 1.7 : 2.6, turn = clamp(angle(want - b.yaw), -rate * dt, rate * dt); if (Math.abs(this.horseV) > 0.4 || Math.abs(ax) > 0.1) b.yaw += turn; b.turn += (clamp((turn / dt) * 0.6, -1, 1) - b.turn) * Math.min(1, dt * 5); b.bank += (clamp(-(turn / dt) * this.horseV * 0.012, -0.2, 0.2) * -1 - b.bank) * Math.min(1, dt * 5);
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), s = this.horseSlope(b); let v = this.horseV * (1 - clamp(Math.max(0, -s) * 0.75, 0, 0.6)); if (-s > 0.85) { v = Math.min(v, 0); this.horseV *= 0.9; }
    const p = { x: b.x + fx * v * dt, z: b.z + fz * v * dt }, ox = p.x, oz = p.z; if (g.ground.y(p.x, p.z) < -1.15 && g.solids.floor(p.x, p.z, b.y) < 0.3) { p.x = b.x; p.z = b.z; this.horseV *= 0.5; } g.solids.push(p, 0.75, b.y, 2.2); g.trunks(p, 0.6, b.y); if (Math.hypot(p.x - ox, p.z - oz) > Math.abs(v) * dt * 0.6 && Math.abs(v) > 3) this.horseV *= 0.9; b.x = p.x; b.z = p.z;
    const f = g.solids.floor(b.x, b.z, b.y); if (this.grounded) { if (I.hit('Space') && this.horseV > 3) { this.vy = 6.6; this.grounded = false; b.y += 0.05; } else if (b.y - f > 1) { this.grounded = false; this.vy = 0; } else b.y += (f - b.y) * Math.min(1, dt * 14); } if (!this.grounded) { this.vy -= 17 * dt; b.y += this.vy * dt; if (b.y <= f) { b.y = f; this.grounded = true; this.shake = Math.max(this.shake, 0.25); g.audio.at('hoof', b.x, b.y, b.z, 1); g.fx.dust(b.x, b.y, b.z, 6, 0.4); } }
    b.slope += (s - b.slope) * Math.min(1, dt * 7); b.speed = this.horseV; this.vx = fx * v; this.vz = fz * v; this.x = b.x; this.z = b.z; this.y = b.y; this.yaw = b.yaw;
    if (this.horseV > 8) for (const m of g.mobs) if (m.alive && m.side !== 0 && m.lastHit > 0.8 && !m.spec.boss && Math.hypot(m.x - b.x - fx * 1.2, m.z - b.z - fz * 1.2) < 1.35) { g.hurt(m, 16 * this.damage() * (this.horseV / 12), this, { push: 9, stun: 1.3, heavy: true }); this.horseV *= 0.86; }
    if ((I.hit('M0') || I.hit('M2')) && !this.act) { const s2: Swing = this.def.id === 'arcanist' ? this.def.combo[0] : { clip: I.hit('M2') ? '1H_Melee_Attack_Slice_Horizontal' : '1H_Melee_Attack_Slice_Diagonal', speed: 1.7, reach: 3.1, arc: 1.9, dmg: 30, push: 5, stun: 0.7, upper: true }; this.swing(s2, this.damage() * (1 + Math.max(0, this.horseV) / 16), s2.kind ? [this.aim.x, this.aim.y, this.aim.z] : undefined, Math.random() < this.critChance()); }
    if (I.hit('KeyF')) this.potion(); if (I.hit('KeyV')) this.view = this.view === 'third' ? 'first' : 'third'; if (I.hit('KeyX')) this.avatar();
  }
  private sit(dt: number) { const b = this.mount!, f = this.fig!, o = { x: 0, y: 0, z: 0 }; b.update(dt, true); b.submit(false); b.seat(o); f.riding = 1; f.lean = b.slope * 0.4 + Math.min(0.32, this.horseV * 0.018); this.saddle = o; }
  private saddle = { x: 0, y: 0, z: 0 };

  // ---- body and camera ------------------------------------------------------------------------------------------
  private step(dt: number) {
    const v = Math.hypot(this.vx, this.vz); if (!this.grounded || v < 0.8) return; const len = this.riding ? (this.horseV > 9 ? 1.5 : 1.1) : v > 6 ? 1.7 : v > 2.4 ? 1.25 : 0.75; this.steps += v * dt; if (this.steps < len) return; this.steps = 0; const g = this.g, soft = this.crouching ? 0.25 : 1;
    if (this.riding) { g.audio.at('hoof', this.x, this.y, this.z, 0.45); if (this.horseV > 9) g.fx.dust(this.x - Math.sin(this.yaw), this.y, this.z - Math.cos(this.yaw), 2, 0.4); return; }
    const onStone = this.y - g.ground.y(this.x, this.z) > 0.15, wet = g.ground.y(this.x, this.z) < 0.05 && !onStone; g.audio.at(wet ? 'splash' : onStone || g.ground.yard(this.x, this.z) > 0.6 ? 'stepS' : 'stepG', this.x, this.y, this.z, (v > 6 ? 0.5 : 0.32) * soft); if (v > 6 && g.ground.road(this.x, this.z) > 0.3) g.fx.dust(this.x, this.y, this.z, 1, 0.16); if (wet) g.fx.emit(0, this.x, 0.05, this.z, { n: 5, v: 1.4, up: 1.4, s: 0.06, life: 0.4, g: 8, c: [0.7, 0.8, 0.85], a: 0.5 });
  }
  protected override pose(f: Figure, sp: number) {
    f.crouch += ((this.crouching ? 1 : 0) - f.crouch) * 0.2; if (this.riding) { f.play('Sit_Chair_Idle', 0.2); f.x = this.saddle.x; f.y = this.saddle.y - 0.9; f.z = this.saddle.z; f.pitch = 0; return; } f.lean = 0; f.riding = 0;
    const A = this.agile, gun = this.arms.cur, wall = A.wall; f.roll += ((wall ? wall.side * 0.3 : 0) - f.roll) * 0.2; if (A.gliding) f.lean = 0.55; else if (A.swimming) f.lean = 0.35;
    if (gun) { const ready = this.aiming > 0.2 || sp < 6.4 || this.g.input.down('M0'); if (ready && f.acting === '') { f.action('2H_Ranged_Aiming', 0.6, true, 0, 0.12); f.loopAction(); } else if (!ready && f.acting === '2H_Ranged_Aiming') f.stopAction(0.15); } else if (f.acting === '2H_Ranged_Aiming') f.stopAction(0.12);
    if (this.slide > 0) { f.play('Sit_Floor_Idle', 0.12); f.pitch += (clamp(this.camPitch * 0.8, -0.6, 0.7) - f.pitch) * 0.3; return; } if (wall) { f.play('Running_B', 0.1, 1.6); return; } const up = this.act?.s.kind || !!gun || this.aiming > 0.3 || this.charge > 0; f.pitch += (((up || this.view === 'first') && !this.leap ? clamp(this.camPitch * 0.8, -0.6, 0.7) : 0) - f.pitch) * 0.3; if (this.crouching) f.pitch = 0.35; f.headYaw += (clamp(angle(this.camYaw - this.yaw), -0.7, 0.7) * (this.act ? 0 : 0.7) - f.headYaw) * 0.12;
    if (this.aiming > 0.4 && sp < 0.3 && !gun) { f.play('2H_Ranged_Aiming', 0.2); return; } if (this.charge > 0 && sp < 0.3) return; super.pose(f, sp); if (this.blocking && f.acting === '') { f.action('Blocking', 1, true, 0, 0.09); f.loopAction(); } else if (!this.blocking && f.acting === 'Blocking') f.stopAction(0.12);
  }
  protected override animate(dt: number) { const own = this.firstEye && this.g.mode === 'fight', first = (own || this.boom < 0.75) && !this.dead && this.g.mode === 'fight', f = this.fig!, gun = !!this.arms.cur && !this.riding; f.parts = own && gun ? [] : first || gun ? this.def.parts.filter((p) => !(first && (p === this.def.head || p === 'cape')) && !(gun && STEEL.has(p))) : this.def.parts; f.cape = f.parts.includes('cape'); this.dist = 0; f.glow = this.ult > 0 ? 1 : 0; super.animate(dt); }
  protected override idle() { return this.def.id === 'arcanist' ? '2H_Melee_Idle' : this.g.calm > 6 && this.def.id !== 'berserker' ? 'Idle' : 'Idle'; }
  protected override landed(v: number) { if (this.leap) return; if (v > 20 && !this.g.rift.on) { if (this.g.input.down('KeyC') || this.dodge > 0) this.g.hud.word('Caída amortiguada'); else this.g.hurt(this, (v - 20) * 8, null, {}); } if (v > 4) { this.g.audio.at('land', this.x, this.y, this.z, Math.min(1, v / 14)); this.g.fx.dust(this.x, this.y, this.z, 3, 0.25); this.shake = Math.max(this.shake, Math.min(0.5, v * 0.025)); } }
  override die() { this.dismount(); super.die(); this.whirl = 0; this.dash = null; this.leap = null; this.charge = 0; this.agile.reset(); }
  parrying() { return this.blockT < 0.2 + (this.perks.parry ?? 0) * 0.05; }

  camera(dt: number, real: number) {
    const g = this.g, c = g.engine.view.camera; if (g.mode !== 'fight') return; const first = this.firstEye, A = this.agile, v = Math.hypot(this.vx, this.vz), base = this.riding ? this.saddle.y - 0.9 : this.y; this.pivotY += (base - this.pivotY) * (1 - Math.exp(-(this.grounded ? 14 : 30) * real)); if (Math.abs(base - this.pivotY) > 3) this.pivotY = base;
    this.shake = Math.max(0, this.shake - real * 2.2); this.kick *= Math.exp(-9 * real); const sk = this.shake * this.shake * 0.35 * g.settings.shake, t = g.time * 31, sx = Math.sin(t) * sk, sy = Math.sin(t * 1.37 + 2) * sk; this.bob += v * dt * 1.75; const yaw = this.camYaw, pitch = this.camPitch - this.kick * 0.03, fx = Math.sin(yaw) * Math.cos(pitch), fy = -Math.sin(pitch), fz = Math.cos(yaw) * Math.cos(pitch), rx = -Math.cos(yaw), rz = Math.sin(yaw), low = (this.low += (this.fig!.crouch * 0.42 + (this.slide > 0 ? 0.75 : 0) - this.low) * Math.min(1, real * 14)), S = this.ult > 0 ? 0.2 : 0;
    const eye = this.pivotY + 1.66 - low + S; let fov = this.view === 'first' ? 74 : 62; if (this.riding && this.horseV > 9) fov += 9; else fov += clamp((v - 5.5) * 2.1, 0, 15) * (1 - this.aiming); const gun = this.arms.cur; fov -= this.aiming * (gun ? GUNS[gun].zoom : 22) + this.charge * 4; this.fov += (fov - this.fov) * Math.min(1, real * (gun && this.aiming > 0.05 ? 16 : 8)); c.fov = this.fov;
    if (first) { const b = this.riding ? 0.02 : this.grounded && this.slide <= 0 ? Math.min(1, v / 5) * 0.024 * (1 - this.aiming) * g.settings.shake : 0; c.position.set(this.x + Math.sin(yaw) * 0.16 + rx * Math.sin(this.bob) * b, (this.riding ? this.saddle.y + 0.78 : eye + 0.03) + Math.abs(Math.sin(this.bob)) * b * 1.4, this.z + Math.cos(yaw) * 0.16 + rz * Math.sin(this.bob) * b); }
    else { const far = this.riding ? 5.4 : this.dead ? 5 : 3.25 - this.aiming * (gun ? 1.2 : 1.55) + (this.whirl > 0 || this.ult > 0 ? 0.9 : 0) + Math.min(0.5, v * 0.05), want = this.riding ? 0.2 : 0.52 + this.aiming * (gun ? 0.3 : 0.12), open = g.solids.ray(this.x, eye, this.z, rx, 0, rz, want + 0.4, false) - 0.4, side = (this.sideCam += (Math.max(-0.1, open) - this.sideCam) * Math.min(1, real * (open < this.sideCam ? 40 : 6))), px = this.x + rx * side, pz = this.z + rz * side, py = eye + (this.riding ? 1.1 : 0.06); let d = g.solids.ray(px, py, pz, -fx, -fy, -fz, far + 0.35) - 0.35; d = Math.max(0.35, d); this.boom += (d - this.boom) * (d < this.boom ? 1 : Math.min(1, real * 5)); c.position.set(px - fx * this.boom, Math.max(py - fy * this.boom, g.ground.y(px - fx * this.boom, pz - fz * this.boom) + 0.25), pz - fz * this.boom); }
    c.position.y += A.dip * (first ? 1 : 0.6) * g.settings.shake; c.rotation.set(-pitch + sy, yaw + Math.PI + sx, sx * 0.6 + (this.riding ? this.mount!.bank * 0.25 : A.tilt * g.settings.shake * (first ? 1 : 0.45)), 'YXZ');
  }
}
