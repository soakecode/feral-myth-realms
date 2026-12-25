import { len } from '../world/metric.js';
import type { Plan, Thing } from '../world/rooms.js';
import { makeItem } from './defs.js';
import type { Folk } from './folk.js';
import type { Game } from './game.js';
import type { StepId } from './tale.js';
import { COMMON, ERRANDS, NEWCOMERS, PAPERS, PLAIN, PRYING, SOULS, type Errand, type Page, type Soul, type Stage, type Word } from './town.js';
import { clamp, type Mob, type Walker } from './unit.js';
import type { Goal, Zone } from './war.js';

export interface ErrandSave { on: Array<[string, number]>; done: string[]; gone?: string[]; track?: string }
/** Colour of the name on screen. */
const TONE: Record<Folk['kind'], string> = { man: '#d8c39a', woman: '#e6b7a2', old: '#c6bfd8', child: '#e6d27a' }, any = <A>(l: readonly A[]) => l[Math.floor(Math.random() * l.length)];

/** What people ask for, what they say in passing and what is written indoors. */
export class Errands {
  /** Errands under way and how far each has gone. */ readonly on = new Map<string, number>(); readonly done = new Set<string>(); /** Villagers who left to work for the hero. */ readonly gone = new Set<string>(); track = '';
  private pack: Mob[] = []; private kills = 0; private lair: [number, number] | null = null; private readonly said = new Map<string, number>(); private count = 0; private t = 0; private pryT = 0;
  constructor(private readonly g: Game) {}
  begin(s?: ErrandSave) { s?.on.forEach(([k, i]) => { if (this.def(k)?.stages[i]) this.on.set(k, i); }); s?.done.forEach((k) => this.done.add(k)); s?.gone?.forEach((k) => this.gone.add(k)); this.track = s?.track ?? ''; }
  save(): ErrandSave { return { on: [...this.on], done: [...this.done], gone: [...this.gone], track: this.track }; }
  private def(id: string) { return ERRANDS.find((e) => e.id === id)!; }
  private has(f: string) { return this.g.story.has(f) || this.done.has(f); }
  /** Who lives in a place: those who left are followed by someone new. */
  souls(z: Zone, n: number): Soul[] { let k = 0; return (SOULS[z.p.id] ?? NEWCOMERS).slice(0, n).map((s) => (this.gone.has(s.name) ? NEWCOMERS[k++ % NEWCOMERS.length] : s)); }

  // ---- talking -------------------------------------------------------------------------------------------
  /** What brings someone to the hero: a favour to ask, or one being waited for. */
  due(who: string): { e: Errand; s: Stage | null } | null {
    for (const [id, i] of this.on) { const e = this.def(id), s = e.stages[i]; if ((s.k === 'tell' || s.k === 'give') && s.who === who) return { e, s }; }
    if (this.g.story.active) for (const e of ERRANDS) if (e.who === who && !this.on.has(e.id) && !this.done.has(e.id) && this.g.story.at(e.from) >= 0) return { e, s: null }; return null;
  }
  talk(f: Folk) { const d = this.due(f.soul.name); if (d) this.meet(d.e, d.s, f); else { f.hear(); this.say(f, this.word(f)); f.heed = f.voiceT + 5; } }
  /** The part of an errand that is talked over face to face. */
  meet(e: Errand, s: Stage | null, npc: Walker) {
    const g = this.g, S = g.story; if (!s) { const l = e.ask.map((o) => ({ ...o })), key = `si.${e.id}`; l[l.length - 1].pick = [{ text: e.yes, set: key }, { text: 'Ahora no puedo.' }]; S.play(l, npc, () => { if (!S.flags.delete(key)) return; this.on.set(e.id, 0); this.track = e.id; this.kills = 0; this.lair = null; g.audio.play('built', 0.4); g.hud.banner(e.title, e.stages[0].hint); g.store(); }); return; }
    if (s.k === 'give') { const W = g.war.res, K = Object.entries(s.cost) as Array<[keyof typeof W, number]>; if (K.some(([k, n]) => W[k] < n)) { npc.face = npc.yawTo(g.hero); g.hud.toast(s.short); g.audio.play('deny', 0.4); return; } for (const [k, n] of K) W[k] -= n; }
    if (s.k === 'give' || s.k === 'tell') S.play(s.lines, npc, () => { S.flags.add(`${e.id}.${s.who}`); this.advance(e); });
  }
  private advance(e: Errand) {
    const g = this.g, i = (this.on.get(e.id) ?? 0) + 1; if (i < e.stages.length) { this.on.set(e.id, i); this.kills = 0; this.lair = null; g.audio.play('built', 0.3); g.hud.toast(e.stages[i].hint, 'gold'); g.store(); return; }
    const h = g.hero, P = e.pay, at = { x: h.x + Math.sin(h.yaw) * 0.9, y: h.y, z: h.z + Math.cos(h.yaw) * 0.9 }; this.on.delete(e.id); this.done.add(e.id); if (this.track === e.id) this.track = ''; g.audio.play('victory', 0.45); g.hud.banner(e.title, e.thanks); if (P.xp) h.gain(P.xp); if (P.gold) g.drop({ kind: 'gold', n: P.gold }, at); if (P.shards) g.drop({ kind: 'shard', n: P.shards }, at); if (P.item) g.drop({ kind: 'item', n: 1, item: makeItem(h.level, 0.7, undefined, P.item) }, at); if (P.wood) g.war.res.wood += P.wood; g.store();
  }
  /** Someone says a few words without stopping the game. */
  say(f: Folk, text: string) { const secs = Math.max(2.6, 0.9 + text.length * 0.06); f.voiceT = secs; this.g.hud.arms.whisper(f.soul.name, text, TONE[f.kind], secs + 0.7); this.g.audio.utter(f, text); }
  private fits(o: Word, f: Folk) { const S = this.g.story, sky = this.g.engine.sky, at = (s: StepId) => (S.active ? S.at(s) : 99); return (!o.from || at(o.from) >= 0) && (!o.to || at(o.to) <= 0) && (!o.if || this.has(o.if)) && (!o.no || !this.has(o.no)) && (!o.sky || (o.sky === 'night' ? sky.isNight : this.g.weather.rain > 0.25 && !f.room)) && (!o.room || f.room?.kind === o.room); }
  /** Something fitting, and as long unheard as possible. */
  private word(f: Folk): string {
    let b = '', s = 1e9; const weigh = (o: string | Word, own: boolean) => { const w = typeof o === 'string' ? null : o, t = w ? w.t : (o as string); if (w && !this.fits(w, f)) return; const last = this.said.get(t), v = (last === undefined ? 0 : 100 - Math.min(80, this.count - last)) + (own ? 0 : 5) - (w && (w.if || w.from || w.sky || w.room) ? 6 : 0) + Math.random() * 3; if (v < s) { s = v; b = t; } };
    for (const o of f.soul.says) weigh(o, true); if (!f.kid) for (const o of COMMON) weigh(o, false); this.said.set(b, ++this.count); return b;
  }
  /** Those at home notice who is going through the shelves. */
  pry(p: Plan) { if (this.g.time < this.pryT) return; const f = this.g.war.folk.find((o) => o.room === p && o.atEase && !o.kid && o.distTo(this.g.hero) < 8); if (!f) return; this.pryT = this.g.time + 40; f.eyeOn = this.g.hero; this.g.after(0.7, () => this.say(f, any(PRYING))); }

  // ---- reading and looking ------------------------------------------------------------------------------------
  /** Something in a room that an errand is after. */
  find(p: Plan, t: Thing) { for (const [id, i] of this.on) { const e = this.def(id), s = e.stages[i]; if (s.k !== 'look' || s.in !== p.name || t.k !== s.kind) continue; let n = 0; for (const o of p.things) { if (o === t) break; if (o.k === s.kind && o.n !== 9) n++; } if (n === s.i) return { e, s }; } return null; }
  look(e: Errand, s: Extract<Stage, { k: 'look' }>) { this.page(s.page, () => this.advance(e)); }
  read(p: Plan, t: Thing) { if (t.n === 9) { this.g.hud.open('map'); return; } const i = p.things.filter((o) => o.k === 'read' && o.n !== 9).indexOf(t); this.page(PAPERS[p.name]?.[i] ?? PLAIN); }
  private page(p: Page, after?: () => void) { this.g.story.card({ act: '', title: p.title, text: p.text, page: true }, after); }

  // ---- out there --------------------------------------------------------------------------------------------------
  slain(m: Mob) { if (!this.pack.includes(m)) return; this.kills++; this.pack = this.pack.filter((o) => o !== m); for (const [id, i] of this.on) { const e = this.def(id), s = e.stages[i]; if (s.k === 'slay' && this.kills >= s.n) { this.advance(e); return; } } }
  update(dt: number) {
    if ((this.t -= dt) > 0) return; this.t = 0.5; const g = this.g, h = g.hero; let hunt = false;
    for (const [id, i] of this.on) {
      const s = this.def(id).stages[i]; if (s.k !== 'slay') continue; hunt = true; if (!this.lair) { const z = g.war.zone(s.zone).p; this.lair = g.story.open(z.x + s.dx, z.z + s.dz, 14); } const [x, z] = this.lair, d = len(x - h.x, z - h.z); this.pack = this.pack.filter((m) => m.alive);
      if (!this.pack.length && d < 105 && d > 24) for (let k = this.kills; k < s.n; k++) { const [a, b] = g.story.open(x + Math.sin(k * 2.4) * 5, z + Math.cos(k * 2.4) * 5, 5), m = g.spawn(s.foe, 1, a, b, clamp(h.level, 1, 30)); m.yaw = Math.random() * 6; m.home = [x, z]; m.post = true; m.place = 'errand'; this.pack.push(m); }
      else if (this.pack.length && d > 260) { for (const m of this.pack) m.leave = 0.01; this.pack = []; }
    }
    if (!hunt && this.pack.length) { for (const m of this.pack) m.leave = 1; this.pack = []; }
  }
  /** Where the errand being followed leads. */
  get goal(): Goal | null {
    const g = this.g, id = this.on.has(this.track) ? this.track : [...this.on.keys()].pop(); if (!id || g.beyond) return null; const e = this.def(id), s = e.stages[this.on.get(id)!], home = g.war.zone(s.k === 'slay' ? s.zone : e.zone).p, o = { title: e.title, hint: s.hint, x: home.x, z: home.z };
    if (s.k === 'look') { const p = g.rooms.plans.find((q) => q.name === s.in); if (p) { o.x = p.x; o.z = p.z; } } else if (s.k === 'slay') { if (this.lair) [o.x, o.z] = this.lair; else { o.x += s.dx; o.z += s.dz; } if (this.kills) o.hint += `. Quedan ${s.n - this.kills}`; }
    else { const u = g.story.whereIs(s.who) ?? g.war.folk.find((f) => f.soul.name === s.who); if (u) { o.x = u.x; o.z = u.z; } else { const z = g.war.zones.find((q) => SOULS[q.p.id]?.some((k) => k.name === s.who)); if (z) { o.x = z.p.x; o.z = z.p.z; } } } return o;
  }
  journal() { const l = [...this.on.keys()].reverse().map((id) => { const e = this.def(id); return { id, title: e.title, who: e.who, text: `${e.stages[this.on.get(id)!].hint}.`, state: 'now' as const, on: this.goal?.title === e.title }; }); return [...l, ...[...this.done].reverse().map((id) => { const e = this.def(id); return { id, title: e.title, who: e.who, text: e.note, state: 'done' as const, on: false }; })]; }
}
