import { U } from '../gfx/glsl.js';
import type { Tally } from '../ui/panels.js';
import { UMBRAL, umbral, type Arena } from '../world/umbral.js';
import type { Game } from './game.js';
import { GUNS, type GunId } from './guns.js';
import { clamp, type Mob, type Unit } from './unit.js';
import { AWARD, bossOf, compose, deal, GIFTS, multiplier, type GiftId } from './waves.js';

export interface Plan { title: string; /** 0 never ends. */ waves: number; boss?: string; level: number; /** Closing scene, in place of the way back. */ end?: () => void; done?: (won: boolean) => void }
type Phase = 'ready' | 'wave' | 'rest' | 'over';
const BEST = 'fmr-umbral', ALIVE = 13;
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The Umbral: waves of ash among floating ruins, with gifts between them. */
export class Rift {
  on = false; plan: Plan | null = null; wave = 0; score = 0; streak = 0; streakT = 0; kills = 0; clock = 0; phaseNow: Phase = 'ready'; readonly bottom = UMBRAL.y - 42; private arena: Arena | null = null; private t = 0; private queue: string[] = []; private gap = 0; private bossMob: Mob | null = null; private bossT = 5; private pounce = false; private have: Partial<Record<GiftId, number>> = {}; private back: { x: number; y: number; z: number; yaw: number; view: 'first' | 'third'; mobs: Mob[]; hook: boolean; wings: boolean; own: Map<GunId, number>; potions: number; hour: number } | null = null; private readonly safe: [number, number, number] = [0, 0, 0]; private safeT = 0; private airs = 0; private maxAdd = 0; private glow = 0; private best: { wave: number; score: number } = { wave: 0, score: 0 };
  constructor(private readonly g: Game) { try { this.best = { ...this.best, ...(JSON.parse(localStorage.getItem(BEST) ?? '{}') as object) }; } catch { /* no record yet */ } }

  get hooks() { return this.arena?.hooks ?? []; }
  get left() { return this.queue.length + this.g.mobs.filter((m) => m.alive && m.side === 1).length; }
  get mult() { return multiplier(this.streak); }
  get record() { return this.best; }
  deck(x: number, z: number): number | null { return this.arena && Math.abs(x - UMBRAL.x) < 90 && Math.abs(z - UMBRAL.z) < 90 ? this.arena.deck(x, z) : null; }

  // ---- in and out -------------------------------------------------------------------------------------------
  private build() { if (this.arena) return; const g = this.g, V = g.engine.view, n = V.scene.children.length; this.arena = umbral(V, g.solids); for (const o of V.scene.children.slice(n)) { const low = o.layers.isEnabled(1); o.layers.set(2); if (low) o.layers.enable(1); } g.nav.refresh(UMBRAL.x, UMBRAL.z, 80); }
  enter(p: Plan) {
    const g = this.g, h = g.hero; if (this.on) return; g.store(); if (h.riding) h.dismount(); this.build(); const A = this.arena!; this.on = true; this.plan = p; this.have = {}; this.score = this.streak = this.kills = this.clock = 0; this.wave = 0;
    this.back = { x: h.x, y: h.y, z: h.z, yaw: h.camYaw, view: h.view, mobs: g.mobs, hook: h.agile.can.hook, wings: h.agile.can.wings, own: new Map(h.arms.own), potions: h.potions, hour: g.engine.sky.hour }; g.mobs = []; g.drops.length = 0; g.fx.fires = A.fires; for (const m of A.meshes) m.visible = true; g.engine.view.beyond = true; U.uFog.value.y = 1e-4; U.uFog.value.z = 0;
    h.agile.can.hook = h.agile.can.wings = true; h.view = 'first'; h.arms.clear(); this.put(); h.arms.draw(h.arms.cur ?? (h.arms.own.has(h.arms.last) ? h.arms.last : null)); this.ready(1); g.hud.fade(); g.hud.banner(p.title, p.waves ? 'Aguanta hasta que se cierre' : 'Aguanta cuanto puedas'); g.audio.play('portal', 0.9);
  }
  private put() { const g = this.g, h = g.hero, s = this.arena!.start; h.x = s[0]; h.y = s[1]; h.z = s[2]; h.camYaw = h.yaw = s[3]; h.camPitch = 0; h.vx = h.vz = h.vy = h.kx = h.kz = 0; h.grounded = true; h.agile.reset(); h.hp = h.max; h.stamina = h.maxStamina; this.safe[0] = s[0]; this.safe[1] = s[1]; this.safe[2] = s[2]; }
  /** Starts the same run over. */
  again() { const g = this.g; this.wipe(); g.rise(); this.boons(); if (g.arcade) { const a = g.hero.arms; a.own.clear(); a.own.set('colmillo', 1); a.cur = null; a.draw('colmillo'); a.shards = 0; g.hero.potions = 3; } for (const id of g.hero.arms.own.keys()) g.hero.arms.ammo.set(id, g.hero.arms.size(id)); this.have = {}; this.score = this.streak = this.kills = this.clock = 0; this.put(); this.ready(1); g.hud.fade(); }
  leave(won: boolean) {
    const g = this.g, h = g.hero, b = this.back!; if (!this.on) return; const p = this.plan!; this.wipe(); this.boons(); g.mobs = b.mobs; g.drops.length = 0; h.x = b.x; h.y = b.y; h.z = b.z; h.camYaw = h.yaw = b.yaw; h.view = b.view; if (h.dead) g.rise(); h.vx = h.vz = h.vy = h.kx = h.kz = 0; h.grounded = true; h.agile.can.hook = b.hook; h.agile.can.wings = b.wings; h.agile.reset(); h.hp = h.max; h.invuln = 2; h.potions = Math.max(h.potions, b.potions); g.fx.fires = g.war.fires; for (const m of this.arena!.meshes) m.visible = false; g.engine.view.beyond = false; U.uFog.value.y = 0.016; U.uFog.value.z = 0.00012; g.engine.sky.hour = b.hour; g.engine.sky.update(0); this.on = false; this.plan = null; this.back = null; g.hud.gifts.hide(); g.hud.arms.update(0); g.hud.fade(); g.store(); if (won) p.done?.(won);
  }
  /** Out through the pause menu. */
  abandon() { this.leave(false); }
  private wipe() { const g = this.g; for (const m of g.mobs) m.dispose(); g.mobs = []; g.drops.length = 0; this.queue = []; this.bossMob = null; g.hero.arms.clear(); g.hud.gifts.hide(); }
  private boons() { const h = this.g.hero, b = h.arms.boon, e = h.agile.extra; Object.assign(b, { dmg: 1, rate: 1, mag: 1, reload: 1, chain: 0, blast: 0, leech: 0, burn: 0, frost: 0 }); Object.assign(e, { jumps: 0, dashes: 0, hook: 1, speed: 1, jump: 1 }); h.max -= this.maxAdd; this.maxAdd = 0; h.hp = Math.min(h.hp, h.max); }

  // ---- the course of a run --------------------------------------------------------------------------------------
  private ready(n: number) { this.wave = n; this.phaseNow = 'ready'; this.t = n === 1 ? 4 : 2.4; }
  private last(n: number) { return this.plan!.waves > 0 && n >= this.plan!.waves; }
  private open() {
    const g = this.g, p = this.plan!, n = this.wave; this.phaseNow = 'wave'; this.gap = 0; const boss = p.waves ? (this.last(n) ? p.boss ?? null : null) : bossOf(n); this.queue = compose(p.waves ? n + Math.min(4, Math.floor(p.level / 3)) : n); if (boss) this.queue.length = Math.min(this.queue.length, 5 + n);
    g.audio.play('oleada', 0.8); if (boss) { const b = this.arena!.boss; this.bossMob = this.birth(boss, b[0], b[1], b[2]); this.bossT = 4; g.hud.banner(this.bossMob.name, p.waves ? 'Lo último que guarda la grieta' : `Oleada ${n}`, true); g.audio.at('roar', b[0], b[1] + 2, b[2], 1.3); } else g.hud.banner(`Oleada ${n}`, ['Salen de la ceniza', 'Vienen más', 'No te quedes en el suelo', 'Las paredes también son suelo'][n % 4]);
  }
  private level() { const p = this.plan!; return Math.max(1, Math.round(p.level + (p.waves ? this.wave * 0.4 : (this.wave - 1) * 0.55))); }
  private birth(id: string, x: number, y: number, z: number): Mob { const g = this.g, m = g.spawn(id, 1, x, z, this.level(), y); m.place = 'umbral'; m.rouse(g.hero, 0); m.yaw = m.yawTo(g.hero); m.stun = 0.45; this.gate(x, y, z, m.spec.scale); return m; }
  private gate(x: number, y: number, z: number, s = 1) { const g = this.g; g.fx.boom(x, y + 0.4, z, 1.1 * s, [1, 0.3, 0.08]); g.fx.emit(2, x, y + 0.9 * s, z, { n: 22, v: 2.4, up: 1.5, s: 0.14, gs: -0.1, life: 0.7, c: [1.5, 0.4, 0.08], r: 0.5 * s }); g.fx.flashLight(x, y + 1, z, 9, [8, 2.4, 0.5], 0.35); g.audio.at('portal', x, y + 1, z, 0.55); }
  private spawnPoint(): [number, number, number] { const g = this.g, h = g.hero, l = this.arena!.spawns.map((s) => ({ s, d: Math.hypot(s[0] - h.x, s[2] - h.z), v: g.sees(s[0], s[1] + 1, s[2], 1) })).filter((o) => o.d > 9 && o.d < 60); l.sort((a, b) => a.d + (a.v ? 0 : 6) + Math.random() * 16 - (b.d + (b.v ? 0 : 6) + Math.random() * 16)); return (l[0] ?? { s: this.arena!.spawns[0] }).s; }

  update(dt: number, real: number) {
    const g = this.g, h = g.hero; this.clock += dt; if ((this.streakT -= dt) < 0 && this.streak) this.streak = 0; this.falls(dt); if (h.dead) return; if (g.hud.gifts.on) return;
    if (this.phaseNow === 'ready') { if ((this.t -= real) <= 0) this.open(); return; }
    if (this.phaseNow === 'wave') {
      const alive = g.mobs.filter((m) => m.alive && m.side === 1).length, cap = Math.min(ALIVE, 5 + this.wave); if (this.queue.length && alive < cap && (this.gap -= dt) <= 0) { this.gap = alive < 3 ? 0.35 : 0.8; const s = this.spawnPoint(); this.birth(this.queue.shift()!, ...s); }
      for (const m of g.mobs) if (m.alive) this.chase(m, dt); if (this.bossMob?.alive) this.rule(this.bossMob, dt);
      if (!this.queue.length && !alive) { this.phaseNow = 'rest'; this.t = 1.3; g.slowmo(0.35, 0.6); }
      return;
    }
    if (this.phaseNow === 'rest' && (this.t -= real) <= 0) this.rest();
  }
  private rest() {
    const g = this.g, h = g.hero, n = this.wave, p = this.plan!; h.hp = Math.min(h.max, h.hp + h.max * 0.3); if (this.last(n)) { this.phaseNow = 'over'; g.hud.banner('La grieta se cierra', p.title); g.audio.play('victory', 0.8); g.after(2.6, () => { if (!this.on) return; if (p.end) p.end(); else this.leave(true); }); return; }
    const id = g.arcade ? AWARD[n] : undefined; if (id && h.arms.give(id)) { g.hud.banner(GUNS[id].name, GUNS[id].text); g.audio.play('rare', 0.7); }
    const cards = deal(this.have); g.hud.gifts.show(cards.map((c) => ({ ...GIFTS[c], have: this.have[c] ?? 0 })), 14, (i) => { this.take(cards[i]); this.ready(n + 1); }); this.phaseNow = 'ready'; this.t = 2.4; g.audio.play('don', 0.6);
  }
  private take(id: GiftId) {
    const h = this.g.hero, b = h.arms.boon, e = h.agile.extra; this.have[id] = (this.have[id] ?? 0) + 1;
    if (id === 'rate') b.rate *= 1.15; else if (id === 'run') e.speed *= 1.1; else if (id === 'dash') e.dashes++; else if (id === 'dmg') b.dmg *= 1.18; else if (id === 'blast') b.blast++; else if (id === 'burn') b.burn++; else if (id === 'mag') { b.mag *= 1.25; for (const k of h.arms.own.keys()) h.arms.ammo.set(k, h.arms.size(k)); } else if (id === 'reload') b.reload *= 0.82; else if (id === 'chain') b.chain++; else if (id === 'leech') b.leech += 0.025; else if (id === 'jump') e.jumps++; else if (id === 'hook') e.hook *= 0.67; else if (id === 'frost') b.frost++; else { const a = Math.round(h.max * 0.12); h.max += a; this.maxAdd += a; h.hp = h.max; }
    this.g.fx.emit(5, h.x, h.y + 1, h.z, { n: 30, v: 2.4, up: 1.6, s: 0.12, life: 0.9, c: [1.2, 0.8, 0.4], r: 0.5 });
  }

  /** Those who lose the hero step through the embers to find them again; whoever leaves the ruins is gone. */
  private chase(m: Mob, dt: number) {
    const g = this.g, h = g.hero; m.alert = 20; m.target = h; if (m.y < UMBRAL.y - 14) { if (m.lastFrom === h) { g.hud.feed('Al vacío', 'kill'); this.airs++; } g.killed(m, m.lastFrom); return; }
    const d = m.distTo(h), dy = Math.abs(m.y - h.y), lost = m.spec.ranged ? d > 46 || !g.clear(m, h) : d > 16 || dy > 2.4; m.far = lost && !m.busy && !m.act ? m.far + dt * (Math.hypot(m.vx, m.vz) < 0.8 ? 2 : 1) : Math.max(0, m.far - dt * 2); if (m.far < (m.spec.ranged ? 7 : 5) || m.spec.boss) return; m.far = 0;
    if (m.spec.ranged) { const s = this.spawnPoint(); this.blink(m, ...s); return; }
    for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, r = 4.5 + Math.random() * 5, x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, y = this.deck(x, z); if (y === null || Math.abs(y - h.y) > 4 || g.solids.blocked(x, z, m.spec.r + 0.1, y, 1.8)) continue; this.blink(m, x, y, z); return; }
  }
  private blink(m: Mob, x: number, y: number, z: number) { this.gate(m.x, m.y, m.z, 0.7); m.x = x; m.y = y; m.z = z; m.vx = m.vz = m.vy = m.kx = m.kz = 0; m.grounded = true; m.path = null; m.stun = Math.max(m.stun, 0.4); m.yaw = m.yawTo(this.g.hero); this.gate(x, y, z, 0.8); }

  // ---- bosses ------------------------------------------------------------------------------------------------------
  private rule(m: Mob, dt: number) {
    const g = this.g, h = g.hero, id = m.spec.id, d = m.distTo(h); if (this.pounce && m.grounded) { this.pounce = false; g.slam(m, m.x, m.z, 4.6, 24 * m.power, { push: 8, stun: 0.8, heavy: true }, [1, 0.4, 0.1]); }
    if (m.busy || (this.bossT -= dt) > 0) return; const k = m.phase;
    if (id === 'hound') { this.bossT = 4.6 - k; if (d < 6 || m.act) return; const t = clamp(d / 17, 0.55, 1.05); m.cancel(); m.vx = ((h.x - m.x) / t) * 1.1; m.vz = ((h.z - m.z) / t) * 1.1; m.vy = 9.5 * t; m.grounded = false; m.y += 0.1; this.pounce = true; g.audio.at('roar', m.x, m.y + 1, m.z, 1); return; }
    if (id === 'echo') { this.bossT = 6.4 - k * 1.2; if (d > 9 || Math.abs(m.y - h.y) > 2) { const a = h.camYaw + Math.PI + (Math.random() - 0.5), x = h.x + Math.sin(a) * 3.4, z = h.z + Math.cos(a) * 3.4, y = this.deck(x, z); if (y !== null && Math.abs(y - h.y) < 4) this.blink(m, x, y, z); } this.ring(m, 12 + k * 4, 13); return; }
    if (id === 'ena') { this.bossT = 5.4 - k * 0.9; const roll = Math.random(); if (roll < 0.34 || Math.abs(m.y - h.y) > 5 || d < 5) { const s = this.arena!.spawns[Math.floor(Math.random() * Math.min(23, this.arena!.spawns.length))]; this.blink(m, ...s); this.ring(m, 14 + k * 5, 12); } else for (let i = 0; i < 4 + k * 2; i++) { const a = Math.random() * 6.28, r = i ? 2 + Math.random() * 8 : 0, x = h.x + h.vx * 0.6 + Math.sin(a) * r, z = h.z + h.vz * 0.6 + Math.cos(a) * r; g.after(i * 0.22, () => { if (m.alive && this.on) g.meteor(x, z, 24 * m.power, 3, m); }); } }
  }
  /** Embers in every direction. */
  private ring(m: Unit, n: number, v: number) { const g = this.g; g.audio.at('burst', m.x, m.y + 1, m.z, 1); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; g.shoot({ k: 'ember', x: m.x + Math.sin(a), y: m.y + 1.1, z: m.z + Math.cos(a), vx: Math.sin(a) * v, vy: 0, vz: Math.cos(a) * v, g: 0, dmg: 14 * m.power, from: m, pierce: false, push: 4, stun: 0.3 }); } }
  phase(m: Mob, n: number) { const k = m.spec.id === 'hound' ? 'pup' : m.spec.id === 'ena' ? 'caster' : 'husk'; for (let i = 0; i < 3 + n; i++) this.queue.push(k); this.bossT = 2; }

  slain(m: Mob, mine: boolean) {
    const g = this.g, h = g.hero; if (m.side !== 1) return; this.kills++; g.kills++; g.audio.at(m.beast ? 'yelp' : 'grunt', m.x, m.y + 1, m.z, 0.6); this.streak++; this.streakT = 4.5; let pts = m.spec.xp * 10, what = m.name; if (mine) { if (h.agile.wall) { pts *= 2; what = `${m.name}, desde el muro`; this.airs++; } else if (h.agile.hook) { pts *= 2; what = `${m.name}, colgando`; this.airs++; } else if (!h.grounded) { pts *= 1.5; what = `${m.name}, al vuelo`; this.airs++; } h.addFury(5); }
    pts = Math.round((pts * this.mult) / 10) * 10; this.score += pts; g.hud.feed(`${what} +${pts}`, 'kill'); if (!g.arcade) h.gain(Math.round(m.spec.xp * 0.5));
    if (m.y > UMBRAL.y - 10) { const n = m.spec.boss ? 12 : m.spec.id === 'warden' ? 2 : Math.random() < 0.3 ? 1 : 0; if (n && !g.arcade) g.drop({ kind: 'shard', n }, m); if (Math.random() < 0.09 && h.potions < h.maxPotions) g.drop({ kind: 'potion', n: 1 }, m); }
    if (m.spec.boss) { g.slowmo(0.22, 1.8); h.shake = 1; g.audio.play('horn', 0.7); this.queue.length = 0; for (const o of g.mobs) if (o.alive && o !== m && o.side === 1) o.leave = 0.8 + Math.random() * 0.6; }
  }

  // ---- falls and ends --------------------------------------------------------------------------------------------------
  private falls(dt: number) {
    const h = this.g.hero; if (h.grounded && !h.dead && (this.safeT -= dt) <= 0 && this.deck(h.x, h.z) !== null) { this.safeT = 0.4; this.safe[0] = h.x; this.safe[1] = h.y; this.safe[2] = h.z; } if (h.y > this.bottom || h.dead) return;
    const g = this.g; g.hud.fade(); h.x = this.safe[0]; h.y = this.safe[1] + 0.1; h.z = this.safe[2]; h.vx = h.vz = h.vy = h.kx = h.kz = 0; h.agile.reset(); h.invuln = 0; g.hurt(h, h.max * 0.2, null, {}); h.invuln = 1.6; this.streak = 0; g.audio.play('portal', 0.7);
  }
  /** The hero has gone down in here. */
  fell() { const g = this.g; if (this.plan!.waves) { const n = this.wave; this.wipe(); g.rise(); this.put(); this.ready(n); g.hud.fade(); g.hud.banner(`Oleada ${n}`, 'La grieta te da otra oportunidad'); return; } g.hud.open('tally'); }
  tally(): Tally {
    const w = this.wave, s = this.score, b = this.best, top = s > b.score; if (top || w > b.wave) { this.best = { wave: Math.max(w, b.wave), score: Math.max(s, b.score) }; try { localStorage.setItem(BEST, JSON.stringify(this.best)); } catch { /* not kept */ } }
    return { title: top && s > 0 ? 'Mejor marca' : 'El Umbral te suelta', line: `Has llegado a la oleada ${w}.`, won: top && s > 0, rows: [['Puntos', s.toLocaleString('es-ES')], ['Bajas', String(this.kills)], ['Bajas en el aire', String(this.airs)], ['Tiempo', time(this.clock)]], best: b.score ? `Tu marca era de ${b.score.toLocaleString('es-ES')} puntos en la oleada ${b.wave}` : 'Primera marca registrada', out: this.g.arcade ? 'Volver al inicio' : 'Volver a la isla' };
  }

  // ---- light -------------------------------------------------------------------------------------------------------------
  sky() {
    const g = this.g, t = g.time; this.glow += ((this.bossMob?.alive ? 1 : 0) - this.glow) * 0.02; const k = this.glow, f = 1 + Math.sin(t * 0.7) * 0.06; g.engine.sky.umbral();
    U.uZenith.value.set(0.035 + k * 0.03, 0.02, 0.075 - k * 0.03); U.uHorizon.value.set((0.34 + k * 0.2) * f, 0.11, 0.16 - k * 0.06); U.uGlow.value.set(1.7 * f, 0.5, 0.16); U.uSunCol.value.set(3.3 + k, 1.45 - k * 0.4, 0.85 - k * 0.4); U.uSunDir.value.set(-0.5, 0.42, 0.62).normalize(); U.uAmbient.value.set(0.19, 0.13, 0.27); U.uBounce.value.set(0.2, 0.075, 0.05); U.uFog.value.x = 0.0062; g.engine.view.grade.exposure = 1.18;
    const h = g.hero; for (let i = 0; i < 2; i++) if (Math.random() < 0.75) { const a = Math.random() * 6.28, r = 3 + Math.random() * 26; g.fx.emit(2, h.x + Math.sin(a) * r, h.y - 5 + Math.random() * 12, h.z + Math.cos(a) * r, { v: 0.3, up: 0.9, s: 0.045, life: 3.2, c: [1.5, 0.45, 0.1], drag: 0.1 }); }
  }
}
