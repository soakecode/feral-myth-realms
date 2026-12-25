import { L } from '../gfx/bolts.js';
import { BRIDGE } from '../world/layout.js';
import type { Spec } from './defs.js';
import type { Game } from './game.js';
import type { Folk } from './folk.js';
import { ACTS, CHAT, ECHOES, ENDINGS, ORDER, PEOPLE, SCENES, STEPS, VOICES, WHISPER, WOODCUTTER, type Line, type Person as Info, type StepId, type Who } from './tale.js';
import { clamp, MANNERS, Walker, type Manner, type Mob, type Unit } from './unit.js';
import type { Perch } from '../world/rooms.js';
import type { Goal, Zone } from './war.js';
import type { JournalData } from '../ui/panels.js';
import { len, len3 } from '../world/metric.js';

type P2 = [number, number]; type Person = Exclude<Who, 'bestia' | 'vecino'>;
export interface StorySave { step: StepId; flags: string[]; echoes: number[]; met: Who[]; dianas?: number }
type Say = (key: string, label: string, run: () => void) => void;

/** How each of them walks and waits. */
const BEARING: Partial<Record<Person, Manner>> = { maren: { gaits: MANNERS.woman.gaits, stands: ['StandHip', 'StandFold', 'Stand'] }, oria: { gaits: MANNERS.man.gaits, stands: ['StandFold', 'StandHip', 'StandFold'] }, tello: { gaits: MANNERS.child.gaits, stands: ['Stand', 'StandHip', 'StandBack'] }, berta: { gaits: MANNERS.old.gaits, stands: ['StandOld'] }, ysolde: { gaits: MANNERS.woman.gaits, stands: ['StandBack', 'StandFold', 'StandBack'] }, corvo: { gaits: MANNERS.man.gaits, stands: ['StandHip', 'StandFold'] }, hroald: { gaits: MANNERS.armed.gaits, stands: ['StandBack', 'Stand'] }, aldric: { gaits: MANNERS.armed.gaits, stands: ['Stand'] }, ena: { gaits: MANNERS.child.gaits, stands: ['StandClasp', 'Stand', 'StandBack'] } };
/** How each of them fills the day around their place: what they work at, how far they stray, and what they do with their hands on the way. */
const DAYS: Partial<Record<Person, { how: readonly string[]; seat: number; r: number; clip: string }>> = { maren: { how: [], seat: 0.45, r: 7, clip: 'Tinker' }, oria: { how: ['Hammer', 'Tinker'], seat: 0.2, r: 6, clip: 'Tinker' }, tello: { how: ['Tinker', 'Stir'], seat: 0.2, r: 10, clip: 'Sweep' }, berta: { how: ['Kneel'], seat: 0.55, r: 5, clip: 'Sweep' }, ysolde: { how: [], seat: 0.2, r: 11, clip: '' }, corvo: { how: [], seat: 0.5, r: 9, clip: '' } };
/** Someone with something to say. */
class Npc extends Walker {
  gone = 0; private readonly home: P2; private readonly base: number; private callT = 0;
  constructor(g: Game, readonly who: Person, x: number, z: number, y?: number) { const p = PEOPLE[who], spec: Spec = { id: who, name: p.name, parts: [...(p.parts ?? ['soldier']), `@${who}`], tint: p.tint ?? [0.3, 0.3, 0.3], scale: p.scale ?? 1, hp: 1, walk: who === 'berta' ? 0.74 : 1.25, run: 3, poise: 1, r: 0.34, xp: 0, gold: 0, sight: 0, swings: [] }; super(g, spec, 2, x, z, y); this.home = [x, z]; this.base = this.y; this.manner = BEARING[who] ?? MANNERS.man; this.doing.t = 3; if (this.fig) this.fig.cape = this.fig.parts.includes('cape'); }
  update(dt: number) {
    const g = this.g, h = g.hero, d = this.distTo(h), D = DAYS[this.who]; this.tick(dt); this.wishX = this.wishZ = 0; this.easy = true; this.hurry = 4;
    if (this.kneel || this.gone > 0 || g.beyond || !D || this.cast) { if (this.gone > 0) { this.gone -= dt; this.fig!.glow = -clamp(1 - this.gone, 0, 1); } if (d < 9) { this.face = this.yawTo(h); this.eyeOn = h; } }
    else if (d < 3.6 && !this.still && g.calm > 2.5 && !h.riding && (this.callT -= dt) < 0.6) { if (this.callT < -14) this.callT = 26; this.face = this.yawTo(h); this.eyeOn = h; } // whoever comes close is given a moment
    else if (this.ensconce(dt)) { if (d < 4) this.eyeOn = h; this.animate(dt); return; } else if (this.dist < 150 && !this.spend(dt, this.spec.walk)) this.loaf(D);
    this.turn(dt, 3.4); this.crowd(dt); if (this.dist < 90) this.move(dt, this.dist > 40); this.animate(dt);
  }
  private loaf(D: NonNullable<(typeof DAYS)[Person]>) {
    const g = this.g, r = Math.random, [hx, hz] = this.home, H = g.engine.sky.hour, day = H > 7 && H < 19.5, near = (ok: (q: Perch) => boolean, s = 17) => { let b: Perch | null = null; const add = (l: readonly Perch[]) => { for (const q of l) { if (q.who || Math.abs(q.y - this.base) > 1.7 || !ok(q)) continue; const d = len(q.x - hx, q.z - hz) + r() * 5; if (d < s) { s = d; b = q; } } }; add(g.rooms.yard); for (const p of g.rooms.near) if (p.made && p.ready) add(p.perches); return b as Perch | null; };
    if (day && D.how.length && r() < 0.6) { const q = near((o) => (o.k === 'work' && D.how.includes(o.how ?? 'Tinker')) || (o.k === 'pray' && D.how.includes('Kneel'))); if (q) { this.occupy(q, 30 + r() * 40); return; } }
    if (r() < (day ? D.seat : 0.8)) { const q = near((o) => o.k === 'seat'); if (q) { this.occupy(q, 30 + r() * 45, H > 19 || (H > 13 && H < 15) ? 'SitDrink' : ''); return; } }
    if (r() < 0.45) { this.visit(hx, hz, 12 + r() * 16); return; } for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = 2 + r() * D.r, x = hx + Math.sin(a) * d, z = hz + Math.cos(a) * d; if (!g.nav.open(x, z)) continue; this.visit(x, z, 8 + r() * 14, a + (r() - 0.5) * 2, day && r() < 0.5 ? D.clip : ''); return; } this.doing.t = 4;
  }
  protected override stand() { return this.kneel ? 'Kneel' : super.stand(); }
}

/** The course of the game: people, conversations, chapters and memories. */
export class Story {
  step: StepId = 'maren'; readonly flags = new Set<string>(); readonly echoes = new Set<number>(); readonly met = new Set<Who>(); active = false; private readonly npcs = new Map<Person, Npc>(); private scene: { lines: Line[]; i: number; npc: Walker | null; after?: () => void } | null = null; private t = 0; private wait = 0; private dianas = 0; private targets: Mob[] = []; private wins = 0; private column = 0; private echoAt: Array<[number, number, number] | null> = []; private shot = { t: 0, side: 1, who: '' }; private readonly queue: Array<{ who: Who; text: string; t: number }> = []; readonly anchors: Array<[number, number, number]> = [];
  private first: (() => void) | null = null;
  constructor(private readonly g: Game) {}
  get talking() { return !!this.scene; }
  /** Roads stay quiet while the story decides who walks them. */
  get quiet() { return this.active && (this.at('asalto') < 0 || this.step === 'asalto' || this.step === 'tello' || this.step === 'columnas'); }
  /** Steps gone by since `id`; negative before it. */
  at(id: StepId) { return ORDER.indexOf(this.step) - ORDER.indexOf(id); }
  has(f: string) { return this.flags.has(f); }
  private get beast(): Person { const id = this.g.hero.def.id; return id === 'guardian' ? 'lobo' : id === 'berserker' ? 'oso' : 'cuervo'; }
  private person(w: Who): Pick<Info, 'name' | 'role' | 'tone' | 'pitch'> { if (w !== 'vecino') return PEOPLE[w === 'bestia' ? this.beast : w]; const f = this.scene?.npc as Folk | null | undefined; return f?.soul ? { name: f.soul.name, role: f.soul.role, tone: '#e0c79a', pitch: { man: 0.95, woman: 1.14, old: 0.84, child: 1.46 }[f.kind] } : { name: '', role: '', tone: '#e0c79a', pitch: 1 }; }
  /** Where someone who matters stands, if they are about. */
  whereIs(w: string) { return this.npcs.get(w as Person) ?? null; }
  private own(id: string) { return this.g.war.zone(id).owner === 0; }

  // ---- begin and save --------------------------------------------------------------------------------------
  begin(s: StorySave | undefined, old: boolean) {
    const g = this.g; if (g.arcade) return; this.active = true; this.findEchoes(); if (s) { this.step = ORDER.includes(s.step) ? s.step : 'maren'; s.flags.forEach((f) => this.flags.add(f)); s.echoes.forEach((e) => this.echoes.add(e)); s.met.forEach((w) => this.met.add(w)); this.dianas = s.dianas ?? 0; }
    else if (old) this.adopt(); this.reward(); this.people(); this.first = () => this.enter(this.step, !s && !old);
  }
  save(): StorySave { return { step: this.step, flags: [...this.flags], echoes: [...this.echoes], met: [...this.met], dianas: this.dianas }; }
  /** A campaign from before there was a story: picks up where the island stands. */
  private adopt() { const a = this.g.hero.arms, w = this.g.war, own = (z: string) => this.own(z); a.give('colmillo'); this.met.add('maren'); this.step = 'aliso'; if (!own('aliso')) return; this.step = 'oria'; if (own('mine')) this.flags.add('ysolde').add('ysolde_libre'); if (own('port')) this.flags.add('corvo').add('corvo_barcos'); if (own('watch')) this.flags.add('hroald').add('hroald_duelo'); if (own('castle')) this.flags.add('aldric'); if (w.colossus) this.flags.add('oso'); }
  /** What the past steps have left in the hero's hands. */
  private reward() { const h = this.g.hero, a = h.arms, c = h.agile.can; if (this.at('maren') > 0) a.give('colmillo'); if (this.at('oria') > 0) { a.give('enjambre'); c.hook = true; } if (this.has('ciervo')) { a.give('aliento'); c.wings = true; } if (this.has('ysolde')) a.give('trueno'); if (this.has('oso')) a.give('rugido'); if (this.has('hroald')) a.give('ojo'); }
  private gift(id: Parameters<Game['hero']['arms']['give']>[0]) { const g = this.g; if (g.hero.arms.give(id)) { g.audio.play('rare', 0.7); g.hud.arms.fresh(id); } }

  // ---- places ---------------------------------------------------------------------------------------------------
  open(x: number, z: number, r = 6): P2 { const n = this.g.nav, s = this.g.solids; for (let k = 0; k < 40; k++) { const a = k * 2.4, d = (k / 40) * r, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (n.open(X, Z) && !s.blocked(X, Z, 0.6, this.g.ground.y(X, Z), 1.8)) return [X, Z]; } return [x, z]; }
  private local(id: string, x: number, z: number): P2 { const p = this.g.war.zone(id).p, c = Math.cos(p.yaw), q = Math.sin(p.yaw); return [p.x + x * c + z * q, p.z - x * q + z * c]; }
  private put(who: Person, p: P2, yaw?: number) { const o = this.npcs.get(who); if (o) return o; const [x, z] = this.open(p[0], p[1]), n = new Npc(this.g, who, x, z); n.yaw = yaw ?? n.yawTo(this.g.hero); this.npcs.set(who, n); return n; }
  /** Those who should be standing somewhere right now. */
  private people() {
    this.put('maren', [32.5, 904]); if (this.own('aliso')) { const c = this.g.war.zone('aliso').spots.chief; this.put('oria', [c[0] + 3, c[1] + 2]); this.put('tello', [c[0] + 5.2, c[1] + 3.4]); } if (this.own('shrine')) this.put('berta', this.local('shrine', 3.4, 7.5)); if (this.has('ysolde_libre') && this.own('mine')) this.put('ysolde', this.g.war.zone('mine').spots.chief); if (this.has('corvo') && this.own('port')) this.put('corvo', this.g.war.zone('port').spots.chief);
    if (this.step === 'hroald' && !this.has('hroald')) { const r = this.g.war.route('shrine', 'watch'), z = this.g.war.zone('watch').p, p = r?.reverse().find((q) => len(q[0] - z.x, q[1] - z.z) > z.r + 32); if (p) this.put('hroald', p); }
  }
  /** Where the crack stands, if one is open. */
  private crack(): [number, number, string] | null { if (this.at('berta') > 0) { const s = this.local('shrine', -4.6, 9.5); if (this.step === 'trono') { const c = this.g.war.zone('castle').spots.chief; if (this.g.hero.distTo({ x: c[0], z: c[1] }) < 160) return [c[0], c[1] + 5, 'trono']; } return [s[0], s[1], 'grieta']; } return null; }
  get goal(): Goal | null {
    if (!this.active) return null; const s = this.step, d = STEPS[s], w = this.g.war, z = (id: string): P2 => [w.zone(id).p.x, w.zone(id).p.z], who = (p: Person, q: P2): P2 => { const n = this.npcs.get(p); return n ? [n.x, n.z] : q; }; if (s === 'libre') return null; let p: P2, hint = d.hint;
    switch (s) { case 'maren': case 'maren2': p = who('maren', [32, 904]); break; case 'dianas': { const t = this.targets.filter((m) => m.alive); p = t[0] ? [t[0].x, t[0].z] : [36, 890]; hint = `${d.hint}. Quedan ${t.length}`; break; } case 'aliso': p = z('aliso'); break; case 'oria': case 'noche': p = who('oria', z('aliso')); break; case 'tello': p = who('tello', z('aliso')); break; case 'obras': { const n = this.works(); p = z('aliso'); hint = w.near?.p.id === 'aliso' ? `${d.hint}. Llevas ${n} de 3` : 'Vuelve a la aldea'; break; } case 'asalto': case 'columnas': p = z('aliso'); if (!this.own('aliso')) return { title: 'Recupera Aliso', hint: 'La Corona ha tomado la aldea', x: p[0], z: p[1] }; if (s === 'columnas') hint = `Columna ${Math.min(3, this.column || 1)} de 3`; break; case 'santuario': p = z('shrine'); break; case 'berta': case 'berta2': p = who('berta', z('shrine')); break; case 'grieta': case 'trono': { const c = this.crack(); p = c && c[2] === s ? [c[0], c[1]] : s === 'trono' ? w.zone('castle').spots.chief : z('shrine'); break; } case 'molino': p = z('mill'); break; case 'mina': p = z('mine'); break; case 'puerto': p = z('port'); break; case 'coloso': p = z('circle'); break; case 'hroald': p = who('hroald', z('watch')); break; case 'paso': p = z('watch'); break; case 'puerta': p = [w.zone('castle').p.x, w.zone('castle').p.z + 58]; break; default: p = w.zone('castle').spots.chief; }
    return { title: d.title, hint, x: p[0], z: p[1] };
  }
  private works() { const w = this.g.war.zone('aliso'), n = this.g.works.list.filter((p) => p.zone === w).length; return Math.min(3, n + w.built.length * 3); }

  // ---- the course --------------------------------------------------------------------------------------------------
  private done(): boolean {
    const w = this.g.war; switch (this.step) { case 'dianas': return this.dianas >= 3; case 'aliso': return this.own('aliso'); case 'obras': return this.works() >= 3; case 'asalto': return w.repelled > this.wins && this.own('aliso'); case 'santuario': return this.own('shrine'); case 'grieta': return this.has('ciervo'); case 'molino': return this.own('mill'); case 'mina': return this.own('mine') && this.has('ysolde'); case 'puerto': return this.own('port') && this.has('corvo'); case 'coloso': return this.has('oso'); case 'columnas': return this.column > 3; case 'hroald': return this.has('hroald') || this.has('hroald_duelo') || this.has('hroald_guerra') || this.own('watch'); case 'paso': return this.own('watch'); case 'puerta': return w.gate <= 0; case 'aldric': return this.has('aldric') && this.own('castle'); case 'trono': return this.has('dormir') || this.has('apagar'); default: return false; }
  }
  private next() { const i = ORDER.indexOf(this.step), was = STEPS[this.step].act; this.step = ORDER[Math.min(i + 1, ORDER.length - 1)]; this.g.audio.play('built', 0.4); this.enter(this.step, STEPS[this.step].act !== was); this.g.store(); }
  private enter(s: StepId, act: boolean) {
    const g = this.g, w = g.war; this.people(); this.wait = 0; if (act) this.card(ACTS[STEPS[s].act]);
    // the pass can change hands with its captain still standing
    if (this.at('puerta') >= 0 && !this.has('hroald') && !g.mobs.some((m) => m.alive && m.place === 'duel')) { this.flags.add('hroald').add('cuervo'); this.gift('ojo'); }
    if (s === 'puerta') g.weather.set('tormenta', 5);
    if (s === 'dianas') this.setTargets(); else if (s === 'asalto') { this.wins = w.repelled; g.after(5, () => { if (this.step === 'asalto' && !w.raid) w.startRaid('aliso', 5, 300); }); } else if (s === 'columnas') { this.column = 0; this.wins = w.repelled; } else if (s === 'oria') { g.after(3.5, () => this.whisper('brann')); }
  }
  card(a: { act: string; title: string; text: string; page?: boolean }, after?: () => void) { const g = this.g; g.input.enabled = false; g.hud.card.show(a, () => { if (!g.hud.panel && !this.scene) g.input.enabled = true; after?.(); }); }
  private setTargets() { const g = this.g; this.targets = this.targets.filter((m) => m.alive); for (let k = this.dianas + this.targets.length; k < 3; k++) { const [x, z] = this.open(30 + k * 6, 886 - (k % 2) * 6, 4), m = g.spawn('dummy', 1, x, z, 1); m.yaw = 0; m.asleep = false; m.place = 'dummy'; this.targets.push(m); } }

  update(dt: number, real: number) {
    if (!this.active) return; if (this.first) { const f = this.first; this.first = null; f(); } const g = this.g, h = g.hero; for (const [k, n] of this.npcs) { if (n.dist < 160 || n.distTo(h) < 160) n.update(dt); if (n.gone < 0) { n.dispose(); this.npcs.delete(k); } }
    if (this.queue.length && !this.scene && !g.hud.card.on && (this.queue[0].t -= real) <= 0) { const q = this.queue.shift()!, p = this.person(q.who); g.hud.arms.whisper(p.name, q.text, p.tone); g.audio.voice.say(q.who, q.text, 0.85); }
    if (this.scene) { this.film(real); return; } if (g.rift.on) return; this.sparks(dt); if ((this.t -= real) > 0) return; this.t = 0.25; if (this.step === 'columnas') this.columns(); if (this.done()) { this.wait += 0.25; if (this.wait >= (this.step === 'dianas' ? 0.5 : 1.75) && !h.dead) this.next(); }
    else if (this.step === 'dianas') this.setTargets(); else if (this.step === 'asalto' && this.own('aliso') && !g.war.raid && (this.wait += 0.25) > 12) { this.wait = 0; g.war.startRaid('aliso', 5, 300); } if (this.own('aliso') !== this.npcs.has('oria') || (this.own('shrine') && !this.npcs.has('berta'))) { if (!this.own('aliso')) for (const w of ['oria', 'tello'] as Person[]) { this.npcs.get(w)?.dispose(); this.npcs.delete(w); } this.people(); }
  }
  /** Three columns against Aliso, one after another. */
  private columns() { const g = this.g, w = g.war; if (w.raid || !this.own('aliso')) return; if (this.column && w.repelled > this.wins) { this.wins = w.repelled; if (this.column >= 3) { this.column = 4; return; } } else if (this.column && this.wait === 0) { /* lost: the same one comes back */ this.column--; } if ((this.wait += 0.25) < (this.column ? 9 : 5)) return; this.wait = 0; this.column++; w.startRaid('aliso', 6 + this.column * 2 - (this.has('corvo_quema') ? 2 : 0), 250); this.whisper(`columna${Math.min(3, this.column)}` as 'columna1'); }
  whisper(k: keyof typeof WHISPER, t = 0.4) { const [who, text] = WHISPER[k] as [Who, string]; this.queue.push({ who, text, t }); }

  // ---- called by the rules ----------------------------------------------------------------------------------------------
  /** Prompts of people, cracks and memories. */
  offer(say: Say) {
    if (!this.active || this.scene || this.g.hud.card.on) return; const g = this.g, h = g.hero, talkStep: Partial<Record<StepId, Person>> = { maren: 'maren', maren2: 'maren', oria: 'oria', berta: 'berta', berta2: 'berta', tello: 'tello', noche: 'oria', hroald: 'hroald' };
    if (h.riding) return; for (const n of this.npcs.values()) if (n.distTo(h) < 3.1 && Math.abs(n.y - h.y) < 2 && n.gone === 0) { if (g.calm < 2.5) return; const due = talkStep[this.step] === n.who, chat = this.chat(n.who), job = due ? null : g.errands.due(n.who); if (job) { say('E', `Hablar con ${n.name}`, () => g.errands.meet(job.e, job.s, n)); return; } if (!due && !chat) continue; say('E', `Hablar con ${n.name}`, () => { if (due) this.converse(this.step, n, () => this.finish(this.step)); else this.play(chat!, n, () => { if (n.who === 'oria') g.hud.open('arms'); }); }); return; }
    const c = this.crack(); if (c && len(c[0] - h.x, c[1] - h.z) < 2.8) say('E', c[2] === this.step ? 'Entrar en la grieta' : 'Entrar en el Umbral', () => this.cross(c[2]));
  }
  private chat(w: Person): Line[] | null { let b: Line[] | null = null; for (const [from, l] of CHAT[w] ?? []) if (this.at(from as StepId) >= 0) b = l; return b; }
  private cross(id: string) {
    const g = this.g, lv = g.hero.level; g.war.prompt = null;
    if (id === 'grieta' && this.step === 'grieta') { g.rift.enter({ title: 'La grieta del Ciervo', waves: 4, boss: 'hound', level: Math.max(1, lv - 1), done: () => { this.flags.add('ciervo'); g.hero.agile.can.wings = true; this.gift('aliento'); this.whisper('ciervo', 2); this.next(); } }); this.whisper('umbral', 5); }
    else if (id === 'trono') { g.rift.enter({ title: 'La Brasa', waves: 5, boss: 'ena', level: Math.max(5, lv), end: () => this.last(), done: () => this.epilogue() }); this.whisper('abajo', 5); }
    else g.rift.enter({ title: 'El Umbral', waves: 0, level: Math.max(1, lv) });
  }
  slain(m: Mob) { if (!this.active) return; const g = this.g; if (m.spec.id === 'dummy') { this.dianas++; return; } if (m.spec.id === 'colossus') { this.flags.add('oso'); g.after(4, () => { this.gift('rugido'); this.whisper('coloso'); }); } }
  /** Someone who matters goes down on one knee instead of dying. */
  spare(m: Mob): boolean {
    if (!this.active || m.side !== 1) return false; const g = this.g, who = this.chief(m); if (!who || this.has(who)) return false; this.flags.add(who); m.hp = 1; m.act = null; m.leave = 0.01; g.stop(0.12); g.slowmo(0.3, 1.2); g.audio.play('victory', 0.6); g.hero.gain(m.spec.xp * 2); for (let i = 0; i < 3; i++) g.drop({ kind: 'shard', n: 3 }, m); g.drop({ kind: 'gold', n: 60 + m.level * 12 }, m); g.war.slain(m); const z = g.war.zones.find((o) => o.p.id === m.place), duel = m.place === 'duel';
    for (const o of g.mobs) if (o !== m && o.side === 1 && o.alive && ((z && o.place === z.p.id) || o.distTo(m) < 45)) o.leave = 0.9 + Math.random(); if (z) z.left = []; if (duel) { const w = g.war.zone('watch'); w.left = []; for (const o of g.mobs) if (o.place === 'watch') o.leave = 0.9; }
    this.npcs.get(who)?.dispose(); const n = new Npc(g, who, m.x, m.z, m.y); n.kneel = true; n.yaw = m.yaw; this.npcs.set(who, n); g.hero.rig.stage(n, 3); const scene = who === 'hroald' ? (this.has('hroald_guerra') ? 'hroald3' : 'hroald2') : who; g.after(2, () => this.converse(scene, n, () => this.finish(who))); return true;
  }
  private chief(m: Mob): 'ysolde' | 'corvo' | 'hroald' | 'aldric' | null { return m.spec.id === 'king' ? 'aldric' : m.spec.id !== 'captain' ? null : m.title.startsWith('Ysolde') ? 'ysolde' : m.title.startsWith('Corvo') ? 'corvo' : m.title.startsWith('Hroald') ? 'hroald' : null; }
  /** Dresses the captains who have a name. */
  dress(m: Mob) { const w = this.chief(m); if (!w || w === 'aldric' || !m.fig) return; const p = PEOPLE[w]; m.fig.parts = [...p.parts!, p.helm!, ...(p.helm === 'wolfHelm' ? [] : [`@${w}`]), 'maul']; m.fig.cape = p.parts!.includes('cape'); m.fig.tint = [...p.tint!]; }

  // ---- after a conversation -------------------------------------------------------------------------------------------------
  private finish(id: string) {
    const g = this.g, w = g.war, h = g.hero; switch (id) {
      case 'maren': this.gift('colmillo'); this.next(); break; case 'maren2': this.next(); break;
      case 'oria': this.gift('enjambre'); h.agile.can.hook = true; g.hud.arms.fresh('garra'); w.res.wood += 40; this.next(); break; case 'berta': case 'berta2': this.next(); break;
      case 'ysolde': this.gift('trueno'); if (this.has('ysolde_presa')) { w.res.iron += 120; w.res.gold += 80; for (let k = 0; k < 2; k++) { const p = this.open(h.x + 2 + k, h.z + 2); w.enlist('swordsman', p[0], p[1], 2, ['Minero Ruy', 'Minera Alda'][k]); } this.npcs.get('ysolde')!.gone = 3; g.hud.toast('Dos mineros se unen a ti', 'gold'); } else { this.npcs.get('ysolde')!.kneel = false; g.hud.toast('La mina rinde un tercio más', 'gold'); } break;
      case 'corvo': this.npcs.get('corvo')!.kneel = false; g.hud.toast(this.has('corvo_quema') ? 'Los asaltos llegarán con menos gente' : 'El puerto rinde la mitad más', 'gold'); if (this.has('corvo_quema')) this.burn(); break;
      case 'tello': if (this.has('tello_arco')) { const n = this.npcs.get('tello')!; const m = w.enlist('bowman', n.x + 1, n.z, 3, 'Tello'); m.fig!.scale = 0.85; g.hud.toast('Tello se une a ti', 'gold'); } this.next(); break; case 'noche': this.flags.add('lobo'); this.next(); break;
      case 'hroald': { const n = this.npcs.get('hroald')!; if (!this.has('hroald')) { this.npcs.delete('hroald'); n.dispose(); if (this.has('hroald_duelo')) this.duel(n); this.next(); } else { this.gift('ojo'); this.flags.add('cuervo'); n.gone = 4; } break; }
      case 'aldric': { const n = this.npcs.get('aldric')!; n.kneel = true; break; }
    } g.store();
  }
  private duel(n: Npc) { const g = this.g, w = g.war, z = w.zone('watch'), i = z.left.indexOf('captain'); if (i >= 0) z.left.splice(i, 1); for (const o of g.mobs) if (o.place === 'watch' && o.spec.id === 'captain') o.leave = 0.01; w.order({ kind: 'hold', x: g.hero.x, z: g.hero.z }); const m = g.spawn('captain', 1, n.x, n.z, Math.max(5, g.hero.level)); m.title = 'Hroald, Guardián del Paso'; m.place = 'duel'; m.max = m.hp = Math.round(m.max * 1.5); this.dress(m); m.rouse(g.hero, 0); g.hud.banner('Duelo', 'Hroald, Guardián del Paso', true); g.audio.play('horn', 0.6); }
  private burn() { const z = this.g.war.zone('port').p; for (let k = 0; k < 6; k++) this.g.after(1 + k * 0.7, () => { const x = z.x + 40 + Math.random() * 60, q = z.z - 50 + Math.random() * 100; this.g.fx.boom(x, 3, q, 5, [1, 0.45, 0.1]); this.g.audio.at('boomG', x, 3, q, 1); }); }
  /** At the bottom of the Umbral, with what is left of Ena. */
  private last() { const g = this.g, h = g.hero, a = h.camYaw, n = new Npc(g, 'ena', h.x + Math.sin(a) * 3, h.z + Math.cos(a) * 3, h.y); n.yaw = a + Math.PI; this.npcs.set('ena', n); g.after(0.6, () => this.converse('final', n, () => { n.gone = 1.2; g.after(1.3, () => { this.npcs.delete('ena'); n.dispose(); g.rift.leave(true); }); })); }
  private epilogue() { const g = this.g, e = this.has('apagar') ? 'apagar' : 'dormir'; const a = this.npcs.get('aldric'); if (a) a.gone = 2; this.card(this.has('lena_dicha') ? { ...ENDINGS[e], text: `${ENDINGS[e].text} ${WOODCUTTER}` } : ENDINGS[e], () => { this.next(); g.war.won = true; g.store(); g.hud.open('win'); }); }

  // ---- conversations ------------------------------------------------------------------------------------------------------------
  converse(id: string, npc: Walker | null, after?: () => void) { this.play(SCENES[id], npc, after); }
  play(lines: Line[], npc: Walker | null, after?: () => void) { const g = this.g, h = g.hero; if (this.scene || h.dead) { if (h.dead) { g.after(2, () => this.play(lines, npc, after)); } return; } if (h.riding) h.dismount(); if (g.mode === 'command') g.toggleCommand(); if (g.works.pick) g.works.choose(null); this.scene = { lines: lines.filter((l) => !l.if || this.has(l.if) || g.errands.done.has(l.if)), i: 0, npc, after }; g.mode = 'talk'; g.input.enabled = false; g.input.release(); h.vx = h.vz = 0; if (npc) { npc.attendTo(); npc.cast = !npc.kneel; npc.yaw = npc.yawTo(h); h.yaw = h.yawTo(npc); h.face = h.yaw; } this.shot = { t: 0, side: 1, who: '' }; g.hud.stage(true); this.line(); }
  private line() {
    const s = this.scene!, l = s.lines[s.i]; if (!l) { this.end(); return; } const p = this.person(l.who); if (l.who !== 'vecino') this.met.add(l.who === 'bestia' ? this.beast : l.who); if (this.shot.who !== l.who) this.shot = { t: 0, side: -this.shot.side, who: l.who };
    this.g.audio.voice.say(l.who, l.text, 1, l.who === 'vecino' && s.npc ? this.g.audio.voiceOf(s.npc) : undefined); this.g.hud.talk.say({ name: p.name, role: p.role, text: l.text, tone: p.tone, pitch: p.pitch }, (l.pick ?? []).map((c) => c.text), (i) => { if (i >= 0) { const c = l.pick![i]; if (c.set) this.flags.add(c.set); if (c.then) s.lines.splice(s.i + 1, 0, ...c.then); } s.i++; this.line(); });
  }
  private end() { const g = this.g, s = this.scene!; if (s.npc) s.npc.cast = false; this.scene = null; for (const n of this.npcs.values()) n.cast = false; g.audio.voice.stop(); g.hud.talk.close(); g.hud.stage(false); g.mode = 'fight'; g.input.clear(); if (!g.hud.card.on) g.input.enabled = true; g.hero.camYaw = g.hero.yaw; g.hero.invuln = Math.max(g.hero.invuln, 0.8); s.after?.(); if (!g.hud.panel) g.input.lock(); }
  /** Over the shoulder of whoever listens, with a slow push in. */
  private film(real: number) {
    const g = this.g, s = this.scene!, h = g.hero, C = g.engine.view.camera, n = this.npcs.get(this.shot.who as Person) ?? s.npc; this.shot.t += real; h.invuln = 0.5; if (!n) return; const glow = 1 + 0.25 * Math.sin(g.time * 7); const beast = ['bestia', 'lobo', 'oso', 'cuervo', 'ciervo'].includes(this.shot.who), sub: Unit = beast ? h : n, oth: Unit = beast ? n : h, a = oth.yawTo(sub), side = this.shot.side * (beast ? 0.75 : 0.62), t = Math.min(1, this.shot.t / 9), low = n.kneel && !beast ? 0.75 : 0;
    const d = Math.max(1.6, Math.min(3, oth.distTo(sub))), k = beast ? 1.7 : (1.4 - t * 0.24) * (0.45 + 0.55 * (sub.fig?.scale ?? 1)), head = sub.y + 1.74 * (sub.fig?.scale ?? 1) - low, fx = Math.sin(a), fz = Math.cos(a), X = sub.x - fx * Math.min(d - 0.3, k) - fz * side, Z = sub.z - fz * Math.min(d - 0.3, k) + fx * side, Y = head + (beast ? -0.2 : 0.02) + low * 0.6; const dx = X - sub.x, dy = Y - head, dz = Z - sub.z, l = len3(dx, dy, dz) || 1, free = Math.min(l, g.solids.ray(sub.x, head, sub.z, dx / l, dy / l, dz / l, l + 0.2) - 0.2), q = Math.max(0.6, free) / l; C.position.set(sub.x + dx * q, head + dy * q, sub.z + dz * q); C.fov = 38 - t * 3; const L = g.engine.view.lens, sharp = g.settings.blur && g.engine.view.spec.dof ? 1 : 0; L.focus = l * q; L.near = 0.5 * sharp; L.far = 1.1 * sharp; g.fx.lamps.push({ x: C.position.x - fz * side * 1.5, y: head + 0.75, z: C.position.z + fx * side * 1.5, r: 5, c: [1.5, 1.12, 0.78] }, { x: sub.x + fx * 1.1 + fz * side, y: head + 0.5, z: sub.z + fz * 1.1 - fx * side, r: 3.2, c: g.rift.on ? [2.2 * glow, 0.7 * glow, 0.2] : [0.5, 0.68, 1] }); C.lookAt(sub.x - fz * side * 0.26, head - 0.2, sub.z + fx * side * 0.26); const all: Walker[] = [...this.npcs.values()]; if (s.npc && !all.includes(s.npc)) all.push(s.npc); for (const o of all) { const f = o.fig!, loud = g.audio.voice.on, on = (loud || (g.settings.voices === 'off' && g.hud.talk.speaking)) && o === n && !beast; o.speak(real, on); const m = !on ? 0 : loud ? g.audio.voice.mouth() * 0.95 : Math.max(0, Math.sin(g.time * 17 + Math.sin(g.time * 5.3) * 2)) * (0.45 + 0.4 * Math.sin(g.time * 3.1)); f.jaw += (m - f.jaw) * Math.min(1, real * 24); f.headPitch += (((o.kneel ? -0.32 : 0) + (on ? Math.sin(g.time * 2.3) * 0.05 : 0)) - f.headPitch) * Math.min(1, real * 6); f.headYaw += ((on ? Math.sin(g.time * 1.4) * 0.07 : 0) - f.headYaw) * Math.min(1, real * 6); }
  }

  // ---- memories -------------------------------------------------------------------------------------------------------------------
  private findEchoes() {
    const g = this.g, S = g.solids, high = (cx: number, cz: number, r: number, skip = 0): [number, number, number] | null => { const l: Array<[number, number, number]> = []; for (let x = -r; x <= r; x += 1.5) for (let z = -r; z <= r; z += 1.5) { const X = cx + x, Z = cz + z, y = S.floor(X, Z, 1e4, 0.05), gy = g.ground.y(X, Z); if (y > gy + 2.4 && S.floor(X + 0.4, Z, 1e4, 0.05) > y - 0.3 && S.floor(X - 0.4, Z, 1e4, 0.05) > y - 0.3 && S.floor(X, Z + 0.4, 1e4, 0.05) > y - 0.3) l.push([X, y, Z]); } l.sort((a, b) => b[1] - a[1]); return l[Math.floor(l.length * skip)] ?? null; };
    this.echoAt = ECHOES.map((e): [number, number, number] | null => { if (e.zone === 'bridge') return high(BRIDGE.x, BRIDGE.z, 36); if (e.zone === 'peak') { let b: [number, number, number] = [0, -99, 0]; for (let x = -1300; x < 1300; x += 26) for (let z = -1300; z < 1300; z += 26) { const y = g.ground.y(x, z); if (y > b[1]) b = [x, y, z]; } for (let k = 0; k < 24; k++) for (const [i, j] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const y = g.ground.y(b[0] + i, b[2] + j); if (y > b[1]) b = [b[0] + i, y, b[2] + j]; } return b; } const p = g.war.zone(e.zone === 'keep' ? 'castle' : e.zone).p; if (e.zone === 'keep') return high(p.x, p.z, 26); return high(p.x, p.z, e.zone === 'castle' ? 60 : p.r * 0.9, e.zone === 'castle' ? 0.12 : 0) ?? [p.x, g.ground.y(p.x, p.z), p.z]; });
  }
  echoSpot(i: number) { return this.echoAt[i]; }
  each(f: (u: Unit) => void) { for (const n of this.npcs.values()) f(n); }
  /** Memories shimmer up high; the crack burns where it opened. */
  private sparks(dt: number) {
    const g = this.g, h = g.hero, f = g.fx; this.echoAt.forEach((p, i) => { if (!p || this.echoes.has(i)) return; const d = len3(p[0] - h.x, p[1] - h.y, p[2] - h.z); if (d > 150) return; f.beams.push({ x: p[0], y: p[1] + 0.2, z: p[2], h: 5, w: 0.16, c: [0.5, 0.9, 1.3], a: 0.32 }); if (Math.random() < dt * 14) f.emit(5, p[0], p[1] + 0.9, p[2], { v: 0.25, up: 0.5, s: 0.08, life: 1.1, c: [0.6, 1, 1.5], r: 0.35 }); if (d < 30 && Math.random() < dt * 0.35) g.audio.at('eco', p[0], p[1] + 1, p[2], 0.4); if (d < 2.1 && !h.dead) { this.echoes.add(i); const e = ECHOES[i]; h.arms.shards += 4; g.audio.play('eco', 0.9); f.emit(5, p[0], p[1] + 1, p[2], { n: 40, v: 2.6, up: 1.4, s: 0.12, life: 1.2, c: [0.6, 1, 1.5], r: 0.3 }); g.hud.arms.whisper(e.title, e.text, '#a9e2ff', 9); g.hud.toast(`Eco ${this.echoes.size} de ${ECHOES.length}`, 'gold'); if (this.echoes.size === ECHOES.length) { h.points += 2; g.hud.banner('Todos los ecos', 'Ganas dos puntos de talento'); } g.store(); } });
    const c = this.crack(); if (!c) return; const d = len(c[0] - h.x, c[1] - h.z); if (d > 170) return; const y = g.ground.y(c[0], c[1]), a = Math.atan2(h.x - c[0], h.z - c[1]), rx = -Math.cos(a), rz = Math.sin(a), t = g.time; let px = 0, py = 0.05; for (let k = 1; k <= 7; k++) { const q = k / 7, x = Math.sin(k * 2.3 + Math.floor(t * 7) * 0.7) * 0.2 * Math.sin(q * 3.14), Y = q * 2.9, w = Math.sin(q * 3.14) * 0.22 + 0.03; g.bolts.line(c[0] + rx * px, y + py, c[1] + rz * px, c[0] + rx * x, y + Y, c[1] + rz * x, w, [2, 0.62, 0.14], L.beam, 1); px = x; py = Y; }
    f.lamps.push({ x: c[0], y: y + 1.5, z: c[1], r: 13, c: [9, 2.8, 0.6] }); if (Math.random() < dt * 26) f.emit(2, c[0] + (Math.random() - 0.5) * 0.7, y + Math.random() * 2.8, c[1] + (Math.random() - 0.5) * 0.7, { v: 0.5, up: 0.9, s: 0.07, life: 1.2, c: [1.5, 0.45, 0.1] }); f.beams.push({ x: c[0], y, z: c[1], h: 16, w: 0.5, c: [1.4, 0.4, 0.1], a: 0.3 });
  }

  // ---- journal --------------------------------------------------------------------------------------------------------------------------
  journal(): JournalData {
    const now = ORDER.indexOf(this.step); return {
      acts: ACTS.map((a, k) => ({ name: `${a.act}. ${a.title}`, steps: ORDER.slice(0, now + 1).filter((s) => STEPS[s].act === k).map((s) => { const d = STEPS[s], cur = s === this.step && s !== 'libre'; return { title: d.title || 'La isla sigue', text: cur ? `${d.hint}.` : d.note, state: cur ? ('now' as const) : ('done' as const) }; }) })).filter((a) => a.steps.length),
      echoes: ECHOES.map((e, i) => ({ title: e.title, text: this.echoes.has(i) ? e.text : null, place: e.place })), voices: VOICES.map((v) => ({ name: v.name, text: v.text, got: v.id === this.beast || this.has(v.id) })), errands: this.g.errands.journal(), follow: (id) => { this.g.errands.track = id; this.g.hud.redraw(); }, people: (Object.keys(PEOPLE) as Person[]).filter((w) => this.met.has(w) && PEOPLE[w].about).map((w) => ({ name: PEOPLE[w].name, text: PEOPLE[w].about })),
    };
  }
  /** Seen from the war: what the choices changed. */
  yield(z: Zone) { return z.p.id === 'mine' && this.has('ysolde_libre') ? 1.34 : z.p.id === 'port' && this.has('corvo_barcos') ? 1.5 : 1; }
}
