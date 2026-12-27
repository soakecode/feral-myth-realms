import type { Game } from './game.js';
import { clamp, type Mob, type Unit } from './unit.js';
import { len } from '../world/metric.js';

/** How much each of them can take before running: 1 is a plain raider. */
const NERVE: Record<string, number> = { knight: 2.2, brute: 1.7, shieldman: 1.4, spearman: 1.15, raider: 1, archer: 0.85, shaman: 0.9, wolf: 0.95 };
const RUNNERS = ['raider', 'spearman', 'archer'], BLOW = 2.8;
/** What a death does to those who see it: `rank` is 1 for a leader, `left` how many still stand by. */
export const dread = (id: string, rank: boolean, left: number) => ((rank ? 0.62 : 0.15) * (left <= 2 ? 1.7 : left <= 4 ? 1.15 : 0.8)) / (NERVE[id] ?? 1);
/** Who comes when the horn sounds. */
export const relief = (level: number) => (level < 3 ? ['raider', 'raider'] : level < 5 ? ['raider', 'spearman', 'archer'] : ['knight', 'spearman', 'archer', 'shieldman']);

/** What the enemy does as a group: calls for help, keeps behind its shields and loses heart. */
export class Tactics {
  private horn: { m: Mob; x: number; z: number; wait: number; blow: number; there: boolean } | null = null; private quiet = 20; private told = false;
  constructor(private readonly g: Game) {}

  // ---- the horn ------------------------------------------------------------------------------------------------
  /** Someone has just seen an intruder. With enough people around, one of them leaves the fight to call for more. */
  alarm(by: Mob) {
    const g = this.g, h = g.hero; if (this.horn || this.quiet > 0 || g.beyond || h.level < 2 || by.beast || by.raid) return; let n = 0, b: Mob | null = null, s = 0;
    for (const m of g.mobs) { if (!m.alive || m.side !== 1 || m.beast || m.distTo(by) > 34) continue; n++; if (m.post || m.elite || m.title || m.raid || !RUNNERS.includes(m.spec.id)) continue; const d = m.distTo(h) + (m.spec.ranged ? 0 : 5); if (d > 9 && d > s) { s = d; b = m; } } if (n < 4 || !b) return;
    const away = Math.atan2(b.x - h.x, b.z - h.z); for (let k = 0; k < 9; k++) { const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42, r = 13 + Math.random() * 5, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; if (!g.nav.open(x, z) || g.ground.y(x, z) < 0.6) continue; this.horn = { m: b, x, z, wait: 0.8 + Math.random(), blow: 0, there: false }; this.quiet = 120; return; }
  }
  /** Whoever had it takes it from the lips, and it is over. */
  private lower() { const f = this.horn?.m.fig; if (f?.nip) f.setActionSpeed(0.8); this.horn = null; }
  private sound(m: Mob) {
    const g = this.g, h = g.hero, ids = relief(m.level), side = Math.atan2(m.x - h.x, m.z - h.z), pack: Mob[] = []; g.audio.at('horn', m.x, m.y + 2, m.z, 1.2); g.wave(m.x, m.z, 26, [1, 0.6, 0.2], 1.1); for (const o of g.mobs) if (o.side === 1 && o.alive && !o.asleep && o.distTo(m) < 75) o.rouse(h, 0);
    for (let k = 0; k < 26 && !pack.length; k++) { const a = side + (Math.random() - 0.5) * (1.2 + k * 0.12), r = 50 + Math.random() * 22, x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r; if (!g.nav.open(x, z) || g.ground.y(x, z) < 1 || len(x - h.x, z - h.z) < 40 || g.sees(x, g.ground.y(x, z) + 1, z, 2)) continue; ids.forEach((id, i) => { const u = g.spawn(id, 1, x + (i % 2) * 1.8, z + Math.floor(i / 2) * 1.8, Math.max(1, m.level - 1)); u.place = 'call'; u.home = [m.x, m.z]; u.rouse(h, 0); pack.push(u); }); }
    if (pack.length) { g.war.join(pack); g.hud.toast('Ha sonado el cuerno: llegan refuerzos'); }
  }

  // ---- heart --------------------------------------------------------------------------------------------------------
  fallen(d: Mob) {
    const g = this.g; if (g.beyond || d.side !== 1) return; const rank = !!d.elite || d.spec.id === 'captain' || d.spec.id === 'alpha', near = g.mobs.filter((m) => m.alive && m.side === 1 && !m.spec.boss && m.distTo(d) < 26); let cry = false;
    for (const m of near) { if (m.post || m.elite || m.asleep || m.alert <= 0 || m.spec.id === 'captain') continue; m.nerve += dread(m.spec.id, rank, near.length); if (m.nerve < 0.7 || m.rout > 0) continue; m.rout = 5 + Math.random() * 4; m.nerve = 0; m.cancel(); if (!cry && !m.beast) { cry = true; g.audio.bark(m, 'rout'); } g.hud.number(m.x, m.y + m.tall + 0.35, m.z, 'Huye', 'word'); }
  }

  // ---- together -------------------------------------------------------------------------------------------------------
  /** The shield to stand behind, if there is one between this archer and the target. */
  wall(m: Mob, t: Unit): Mob | null { const g = this.g, d = m.distTo(t); let b: Mob | null = null, s = 13; for (let i = 0; i < g.mobs.length; i++) { const o = g.mobs[i]; if (o === m || !o.alive || o.side !== m.side || !o.spec.shield || o.rout > 0) continue; const q = o.distTo(m), k = o.distTo(t); if (q < s && k > 4 && k < d + 4) { s = q; b = o; } } return b; }
  /** Takes over someone who has other things to do than fight. */
  lead(m: Mob, run: number, dt: number): boolean {
    const g = this.g, w = this.horn, f = m.fig;
    if (m.rout > 0) { const a = Math.atan2(m.x - g.hero.x, m.z - g.hero.z) + Math.sin(m.id * 3.7) * 0.6; m.rout -= dt; if (m.rout <= 0) { m.path = null; m.home = [m.x, m.z]; return false; } m.go(m.x + Math.sin(a) * 9, m.z + Math.cos(a) * 9, run * 1.12, dt); m.alert = Math.max(m.alert, 3); return true; }
    if (w?.m !== m || (w.wait -= dt) > 0) return false; if (!w.there) { if (m.go(w.x, w.z, run * 1.1, dt, 1.3)) { w.there = true; if (f) { f.taste = 'horn'; f.action('Taste', 1.15, true, 0, 0.12); } } return true; } m.wishX = m.wishZ = 0; m.face = m.yawTo(g.hero); w.blow += dt; if (f?.nip && f.actionTime > f.actionSpan * 0.5) f.setActionSpeed(0); return true;
  }
  update(dt: number) {
    this.quiet -= dt; const w = this.horn; if (!w) return; const g = this.g, m = w.m, h = g.hero;
    if (!m.alive || m.hidden || m.rout > 0 || !g.mobs.includes(m)) { this.lower(); if (!m.alive && m.lastFrom?.side === 0) { g.hud.toast('Nadie va a tocar ya el cuerno', 'gold'); h.gain(12 + m.level * 4); } return; }
    if (m.distTo(h) > 120) { this.lower(); return; } if (w.wait > 0) return; if (!this.told) { this.told = true; g.hud.toast('Uno va a tocar el cuerno: derríbalo antes de que llegue'); g.audio.bark(m, 'horn'); }
    // a blow that staggers makes it start again
    if (m.busy) { w.blow = 0; if (w.there) { w.there = false; m.path = null; if (m.fig?.nip) m.fig.setActionSpeed(1.4); } } const k = clamp(w.blow / BLOW, 0, 1), p = 0.5 + 0.5 * Math.sin(g.time * 9); g.fx.rings.push({ x: m.x, z: m.z, r: 0.85 + 0.12 * p, k: 0, fill: 0, c: [1.3, 0.75, 0.2], a: 0.9 }); g.fx.beams.push({ x: m.x, y: m.y + m.tall, z: m.z, h: 5, w: 0.12, c: [1.2, 0.65, 0.15], a: 0.35 + 0.2 * p });
    if (k > 0) g.fx.bars.push({ x: m.x, y: m.y + m.tall + 0.5, z: m.z, w: 1.3, v: k, g: 0, c: [1.2, 0.7, 0.12], a: 0.95 }); if (k >= 1) { this.lower(); this.sound(m); }
  }
}
