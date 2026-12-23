import type { Game } from './game.js';
import { clamp, type Mob } from './unit.js';
import { len } from '../world/metric.js';
import { U } from '../gfx/glsl.js';

export type Sort = 'claro' | 'nubes' | 'niebla' | 'lluvia' | 'tormenta';
interface Kind {
  name: string; /** Told when it sets in. */ news: string;
  cover: number; haze: number; rain: number; wind: number;
  /** Shortest and longest stay, in hours of the island. */ hours: [number, number];
  /** What may follow, and how likely. */ then: Array<[Sort, number]>;
}
export const WEATHER: Record<Sort, Kind> = {
  claro: { name: 'Despejado', news: 'Se abre el cielo', cover: 0, haze: 0, rain: 0, wind: 1, hours: [4, 9], then: [['nubes', 5], ['niebla', 2]] },
  nubes: { name: 'Nublado', news: '', cover: 0.62, haze: 0.06, rain: 0, wind: 1.35, hours: [1.5, 4], then: [['claro', 4], ['lluvia', 4], ['tormenta', 1.5]] },
  niebla: { name: 'Niebla', news: 'Baja la niebla: te verán desde más cerca', cover: 0.35, haze: 1, rain: 0, wind: 0.45, hours: [1.5, 3.5], then: [['claro', 4], ['nubes', 2]] },
  lluvia: { name: 'Lluvia', news: 'Empieza a llover: el fuego dura menos', cover: 0.92, haze: 0.22, rain: 0.6, wind: 1.5, hours: [1.5, 4], then: [['nubes', 4], ['tormenta', 2], ['claro', 1.5]] },
  tormenta: { name: 'Tormenta', news: 'Llega una tormenta: apártate de donde chisporrotee el suelo', cover: 1, haze: 0.3, rain: 1, wind: 2.3, hours: [1.2, 2.6], then: [['lluvia', 4], ['nubes', 2]] },
};
/** What comes after `s`. Fog belongs to dawn and dusk: at any other hour the draw goes to the rest. */
export function follow(s: Sort, hour: number, roll: number): Sort {
  const mist = (hour > 3.5 && hour < 8.5) || hour > 20, list = WEATHER[s].then.filter(([k]) => k !== 'niebla' || mist).map(([k, w]) => [k, k === 'niebla' ? w * 2.5 : w] as [Sort, number]);
  let n = roll * list.reduce((a, [, w]) => a + w, 0); for (const [k, w] of list) if ((n -= w) < 0) return k; return list[0][0];
}
export type WeatherSave = [Sort, number, number];

/** Clouds, fog, rain and storms: how they come and go and what they do to a fight. */
export class Weather {
  sort: Sort = 'claro'; /** Hours left of it. */ left = 5;
  cover = 0; haze = 0; rain = 0; wind = 1; /** How soaked the ground is. */ wet = 0;
  private flash = 0; private farT = 6; private nearT = 30; private mark: { x: number; z: number; t: number } | null = null; private tickT = 0;
  constructor(private readonly g: Game) {}

  begin(s?: WeatherSave) { if (s && WEATHER[s[0]]) { this.sort = s[0]; this.left = s[1]; this.wet = s[2]; } this.settle(); }
  save(): WeatherSave { return [this.sort, Math.round(this.left * 100) / 100, Math.round(this.wet * 100) / 100]; }
  /** Straight to how it should look, without waiting for the clouds to arrive. */
  private settle() { const k = WEATHER[this.sort]; this.cover = k.cover; this.haze = k.haze; this.rain = k.rain; this.wind = k.wind; if (k.rain) this.wet = 1; this.show(); }
  set(s: Sort, hours: number) { this.sort = s; this.left = hours; }
  private turn() { const s = (this.sort = follow(this.sort, this.g.engine.sky.hour, Math.random())), [a, b] = WEATHER[s].hours; this.left = a + Math.random() * (b - a); return s; }
  /** Hours spent asleep or on the road. */
  pass(hours: number) { if (hours > 1) this.wet = 0; let n = 0; for (this.left -= hours; this.left < 0 && n < 30; n++) { const over = this.left; this.turn(); this.left += over; } this.settle(); }

  /** How far others see, against a clear day. */
  get sight() { return this.g.beyond ? 1 : 1 - 0.5 * this.haze - 0.2 * this.rain; }
  /** Rain on whoever stands outside, 0–1. */
  get soak() { return this.g.beyond ? 0 : this.rain; }
  /** How much the air pushes an arrow off its way. */
  get sway() { return this.g.beyond ? 0 : clamp((this.wind - 1) * 0.35 + this.rain * 0.3, 0, 1); }
  /** Everything is wet enough to carry a spark. */
  get live() { return !this.g.beyond && this.wet > 0.5; }

  private show() { const a = this.g.engine.sky.air; a.cover = this.cover; a.haze = this.haze; a.rain = this.rain; a.wet = this.wet; a.flash = this.flash * (this.g.settings.flashes ? 1 : 0.12); a.wind = this.wind; }

  update(dt: number, hours: number) {
    if (this.g.beyond) return; const g = this.g;
    if ((this.left -= hours) < 0) { const was = this.sort, k = WEATHER[this.turn()]; if (k.news && this.sort !== was && g.mode !== 'talk') g.hud.toast(k.news); }
    const k = WEATHER[this.sort], to = (v: number, w: number, secs: number) => v + clamp(w - v, -dt / secs, dt / secs);
    // clouds first, water after; when it clears, the other way round
    this.cover = to(this.cover, Math.max(k.cover, this.rain * 0.9), 28); this.haze = to(this.haze, k.haze, 45); this.rain = to(this.rain, this.cover > k.cover - 0.2 ? k.rain : 0, 22); this.wind = to(this.wind, k.wind, 16); this.wet = to(this.wet, this.rain > 0.15 ? 1 : 0, this.rain > 0.15 ? 26 : 110);
    this.flash = Math.max(0, this.flash * Math.exp(-dt * 7) - dt * 0.06); if (this.sort === 'tormenta' && this.rain > 0.7) this.storm(dt); else this.mark = null; this.show();
  }

  // ---- lightning -----------------------------------------------------------------------------------------------
  private storm(dt: number) {
    const g = this.g, h = g.hero;
    if ((this.farT -= dt) < 0) { this.farT = 5 + Math.random() * 13; const a = Math.random() * 6.28, d = 160 + Math.random() * 620; this.bolt(h.x + Math.sin(a) * d, h.z + Math.cos(a) * d, d); }
    const m = this.mark; if (!m) { if (h.alive && g.mode === 'fight' && !h.rig.staging && (this.nearT -= dt) < 0) { this.nearT = 26 + Math.random() * 34; this.mark = this.aim(); } return; }
    m.t += dt; const y = g.solids.floor(m.x, m.z, h.y + 30), k = m.t / 1.5; g.fx.rings.push({ x: m.x, z: m.z, r: 4.2, k: 1, fill: k, c: [0.45, 0.75, 1.6], a: 0.8 });
    if ((this.tickT -= dt) < 0) { this.tickT = 0.1; g.audio.at('spark', m.x, y + 0.3, m.z, 0.25 + 0.4 * k); const a = Math.random() * 6.28, r = Math.random() * 3; g.bolts.arc([m.x, y + 0.1, m.z], [m.x + Math.sin(a) * r, y + 0.3 + k * 1.4, m.z + Math.cos(a) * r], [0.5, 0.8, 1.8], 0.03, 0.1); }
    if (k >= 1) { this.mark = null; this.land(m.x, y, m.z); }
  }
  /** Iron calls it: it goes for whoever wears the most, or for open ground ahead of the hero. */
  private aim() {
    const g = this.g, h = g.hero, iron = (m: Mob) => +m.spec.parts.some((p) => p === 'kettleHat' || p === 'wolfHelm') + 2 * +m.spec.parts.includes('shield'); let b: Mob | null = null, s = 0;
    for (const m of g.mobs) { if (!m.alive || m.side !== 1 || m.hidden || m.asleep || m.distTo(h) > 45) continue; const k = iron(m) + Math.random(); if (k > 1 && k > s) { s = k; b = m; } }
    if (b) return { x: b.x + b.vx * 0.7, z: b.z + b.vz * 0.7, t: 0 }; const a = h.camYaw + (Math.random() - 0.5) * 1.8, r = 9 + Math.random() * 12; return { x: h.x + Math.sin(a) * r, z: h.z + Math.cos(a) * r, t: 0 };
  }
  private land(x: number, y: number, z: number) {
    const g = this.g, h = g.hero; this.bolt(x, z, h.distTo({ x, z }), y);
    for (const o of g.fighters) { if (!o.alive || o.hidden || Math.abs(o.y - y) > 4) continue; const dx = o.x - x, dz = o.z - z, d = len(dx, dz); if (d > 4.2 + o.spec.r) continue; const l = d || 1; g.hurt(o, o.max * (o.spec.boss ? 0.07 : o === h ? 0.3 : 0.6) * (1 - d * 0.1), null, { push: 8, stun: 1.4, heavy: true, dir: [dx / l, dz / l] }); }
    g.wave(x, z, 6, [0.4, 0.7, 1.6], 0.5); g.fx.boom(x, y + 0.3, z, 2.2, [0.5, 0.75, 1.6]); g.fx.emit(4, x, y + 0.2, z, { n: 22, v: 5, up: 6, s: 0.08, life: 1.1, g: 13, c: [0.12, 0.09, 0.07], r: 0.6 }); g.fx.emit(0, x, y + 0.3, z, { n: 8, v: 1.2, up: 1, s: 0.8, gs: 1, life: 2.4, c: [0.2, 0.2, 0.22], a: 0.5, r: 0.7 }); g.bolts.mark(x, y + 0.02, z, 0, 1, 0, 1.7, [0.5, 0.8, 2], U.uTime.value);
    h.shake = Math.max(h.shake, clamp(1.2 - h.distTo({ x, z }) / 40, 0, 1));
  }
  private bolt(x: number, z: number, d: number, y = Math.max(0, this.g.ground.y(x, z))) {
    const g = this.g, near = d < 60; let p: [number, number, number] = [x + (Math.random() - 0.5) * 60, y + 190, z + (Math.random() - 0.5) * 60]; const n = 11, top = p, w = near ? 0.16 : 0.5 + d * 0.0016;
    for (let i = 1; i <= n; i++) { const k = i / n, j = i === n ? 0 : 13 * (1 - k * 0.7), q: [number, number, number] = [top[0] + (x - top[0]) * k + (Math.random() - 0.5) * j, top[1] + (y - top[1]) * k, top[2] + (z - top[2]) * k + (Math.random() - 0.5) * j]; g.bolts.spark(p, q, [0.8, 1, 1.9], w, 0.34); if (i > 2 && i < 9 && Math.random() < 0.4) g.bolts.spark(q, [q[0] + (Math.random() - 0.5) * 44, q[1] - 12 - Math.random() * 22, q[2] + (Math.random() - 0.5) * 44], [0.4, 0.55, 1.2], w * 0.6, 0.22); p = q; }
    this.flash = Math.max(this.flash, clamp(1.15 - d / 900, 0.25, 1)); if (near) g.audio.thunder(x, z, d); else g.after(d / 343, () => g.audio.thunder(x, z, d));
  }
}
