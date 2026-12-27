import type { Audio } from './audio.js';
import type { HeroId } from './defs.js';
import type { Settings } from './game.js';
import { bare, dice, phrases, reading, telling, toneOf, type Phrase, type Turn } from './prose.js';
import { named, recorded, type Take } from './reel.js';
import type { Mood, Who } from './tale.js';

/** Whose voice this is among the recordings and, where a device reads aloud by itself, which one to borrow and how to bend it. */
export interface Speech { cast: string; sex: 'f' | 'm' | 'x'; /** Pitch of a borrowed voice against its own, and pace. */ lift?: number; rate?: number; /** Which one to borrow, when several will do, and whether it should be a woman's: a boy's voice has not broken yet. */ turn?: number; high?: boolean }
type P3 = { x: number; y: number; z: number };
const PEOPLE: Record<Exclude<Who, 'vecino' | 'yo'>, Speech> = {
  maren: { cast: 'maren', sex: 'f', lift: 1.03, turn: 0 }, oria: { cast: 'oria', sex: 'f', lift: 0.88, rate: 0.98, turn: 1 }, tello: { cast: 'tello', sex: 'm', rate: 1.08, lift: 1.24, turn: 0, high: true }, berta: { cast: 'berta', sex: 'f', rate: 0.89, lift: 0.8, turn: 0 },
  ysolde: { cast: 'ysolde', sex: 'f', lift: 0.93, rate: 1.02, turn: 1 }, corvo: { cast: 'corvo', sex: 'm', lift: 1.06, turn: 0 }, hroald: { cast: 'hroald', sex: 'm', rate: 0.93, lift: 0.84, turn: 1 }, aldric: { cast: 'aldric', sex: 'm', rate: 0.88, lift: 0.76, turn: 0 },
  ena: { cast: 'ena', sex: 'f', rate: 0.93, lift: 1.36, turn: 1 }, bestia: { cast: 'bestia', sex: 'x' }, lobo: { cast: 'lobo', sex: 'x' }, oso: { cast: 'oso', sex: 'x' }, cuervo: { cast: 'cuervo', sex: 'x' }, ciervo: { cast: 'ciervo', sex: 'x' },
};
/** The hero answers aloud. */
export const ownVoice = (id: HeroId): Speech => ({ cast: id, sex: 'm', lift: { guardian: 0.95, berserker: 0.86, arcanist: 1.02 }[id], turn: 2 });
/** Neighbours sound like their kin: three men, three women, two old people, a boy, a girl, and three soldiers under a helmet. */
export const KIN = { men: ['hA', 'hB', 'hC'], women: ['mA', 'mB', 'mC'], old: ['vH', 'vM'], kids: ['nO', 'nA'], foes: ['sA', 'sB', 'sC'] };
export const SOUND: Record<string, string> = { Elvira: 'vM', Sancha: 'mB', Lope: 'vH', Bras: 'nO', Mencía: 'mA', Nuño: 'hC', Teresa: 'mC', Nela: 'nA', Gonzalo: 'hA', Blasa: 'mB', Fermín: 'hB', Luz: 'nA', Rodrigo: 'hB', Inés: 'mA', Evaristo: 'hA', Cosme: 'vH', Pío: 'nO', Martina: 'mC', Baltasar: 'hB', Jacinta: 'mB', Carmela: 'nA', Damián: 'hC', Rosalía: 'mA', Quico: 'hA', Aurora: 'mC', Simón: 'vH', Bruno: 'hB', Casilda: 'mB', Martín: 'hC', Ovidio: 'hA', Olalla: 'mB', Genaro: 'hB', Petra: 'mA', Isidro: 'hC', Tomé: 'hA', Ramiro: 'hC', Leonor: 'mA', Bermudo: 'hB', Dulce: 'mC', Gaspar: 'hA', Sabina: 'mB', Tristán: 'hC', Juana: 'mA' };
/** Who answers for somebody whose voice never said such a thing. */
const FOR: Record<string, string> = { vH: 'hB', vM: 'mB', nO: 'hC', nA: 'mC' };
/** A voice of the family, for a device that has to read it itself. */
export const speechOf = (cast: string, turn: number): Speech => { const f = 'mvn'.includes(cast[0]) && cast !== 'vH' && cast !== 'nO', kid = cast[0] === 'n'; return { cast, sex: f ? 'f' : 'm', lift: kid ? 1.28 : cast[0] === 'v' ? 0.84 : cast[0] === 's' ? 0.82 : 0.94 + (turn % 5) * 0.03, turn, high: kid }; };
/** What a line is called when this voice says it, or its nearest kin; empty if none of them did. */
export function keyOf(cast: string, text: string) { const k = named(cast, text); if (recorded(k)) return k; const o = FOR[cast] ? named(FOR[cast], text) : ''; return o && recorded(o) ? o : ''; }

const FEMALE = /helena|laura|elvira|m[oó]nica|marisol|paulina|sabina|dalia|luc[ií]a|abril|conchita|ximena|estrella|irene|triana|vera|isabela|mar[ií]a|google/i, MALE = /pablo|jorge|juan|diego|[aá]lvaro|ra[uú]l|carlos|enrique|dar[ií]o|tom[aá]s|andr[eé]s|arnau|el[ií]as|sa[uú]l|teo|gerardo|sergio/i, REAL = /natural|neural|premium|enhanced|mejorada/i;
/** The voices of a device already leave some silence behind each sentence. */
const LENT = 0.45;
const good = (v: SpeechSynthesisVoice) => (/^es[-_]es/i.test(v.lang) ? 4 : 0) + (REAL.test(v.name) ? 6 : 0) + (v.localService ? 2 : 0);

/** What people shout to each other in the open. */
export const SHOUTS = {
  hello: ['¡Buenas!', '¿Qué tal?', 'Me alegro de verte.', 'Todo tranquilo por aquí.', '¿Otra vez por aquí?', 'Hola, hola.', 'Ten cuidado por ahí.', 'Aquí seguimos.'],
  yes: ['¡Voy!', '¡Vamos!', 'Enseguida.', 'Vale.', 'Voy contigo.', '¡Hecho!'], hands: ['Ya voy.', 'Vale, voy.', 'Dime.', 'Voy para allá.', 'Aquí estoy.'], work: ['Vamos allá.', 'Venga, a trabajar.', 'Yo me encargo.', 'Traigo lo que pueda.', 'Manos a la obra.'],
  fight: ['¡A por ellos!', '¡Vamos, vamos!', '¡Por los nuestros!', '¡Adelante!', '¡Que no pasen!'], spot: ['¡Ahí está!', '¡Te he visto!', '¡A las armas!', '¡Por el rey!', '¡Que no escape!', '¡Alto ahí!'], cold: ['Frío.', 'Más leña.', 'Ven.', 'Tengo frío.'], done: ['Listo.', 'Una carga más.', 'Esto ya está.'], horn: ['¡El cuerno!', '¡Avisad a los demás!', '¡Tocad el cuerno!'], rout: ['¡Corred!', '¡Retirada!', '¡Vámonos de aquí!', '¡Yo me largo!'], flee: ['¡Socorro!', '¡Nos atacan!', '¡Corred!', '¡Ayuda!'], day: ['Buenos días.', 'Hola.', 'Que te vaya bien.', 'Gracias por todo.'], night: ['Buenas noches.', 'Qué frío hace.', 'Ten cuidado ahí fuera.'], hire: ['Cuenta conmigo.', 'Vale, vamos.', 'Vamos allá.'],
};
export type Shout = keyof typeof SHOUTS;
/** What comes out of anyone who fights, and how many of each were recorded: a heavy blow, one that lands on them, and the last one. */
export const CRIES = { push: 4, hurt: 4, fall: 3 };
export type Cry = keyof typeof CRIES;

const aloud = (t: string) => bare(t).replace(/[«»“”]/g, ''), LILT: Record<Turn, number> = { say: 1, ask: 1.02, wh: 1.01, cry: 1.06, trail: 0.97 };

/**
 * Whoever is speaking, one sentence at a time. A line is heard as it was recorded, from end to end, while the words follow it; when the
 * recording cannot be had, a voice of the device reads it sentence by sentence; and when nothing may sound, it takes the time one needs to read it.
 */
export class Voice {
  private readonly api = typeof speechSynthesis === 'undefined' ? null : speechSynthesis; private list: SpeechSynthesisVoice[] = []; /** The device offers voices and none of them answers. */ private deaf = false;
  private parts: Phrase[] = []; private i = -1; private at: 'idle' | 'rest' | 'wait' | 'tell' = 'idle'; /** Seconds left of what it is at, and seconds into it. */ private t = 0; private since = 0; private held = false; private o: Speech = PEOPLE.maren; private mood: Mood | undefined; private loud = 1; private from: P3 | null = null; private turn = 0;
  /** The recording: on its way, here, or null when there is none to be had; its sound; and whether it is being heard. */ private take: Take | null | undefined = null; private sound: AudioBuffer | null = null; private rolling = false;
  private lent: SpeechSynthesisVoice | null = null; private now: SpeechSynthesisUtterance | null = null; private began = 0;
  private readonly fill = () => { this.list = (this.api?.getVoices() ?? []).filter((v) => /^es/i.test(v.lang)).sort((a, b) => good(b) - good(a)); };
  constructor(private readonly a: Audio, private readonly s: () => Settings) { this.fill(); this.api?.addEventListener?.('voiceschanged', this.fill); }
  /** Among the voices as good as the best one, each person keeps theirs. */
  private borrowed(o: Speech) { if (o.sex === 'x') return null; const l = this.list.filter((v) => (o.sex === 'f' || o.high ? FEMALE : MALE).test(v.name)), b = l.filter((v) => good(v) >= good(l[0]) - 1); return b.length ? b[(o.turn ?? 0) % b.length] : null; }
  /** What it would be said with right now. */
  private means(): 'cast' | 'lent' | 'none' { const s = this.s(); return s.speaks === 'off' || s.mute || !s.speech || !s.master ? 'none' : this.take !== null && this.a.awake ? 'cast' : this.lent && !this.deaf ? 'lent' : 'none'; }
  private who(w: Who, own?: Speech) { return own ?? PEOPLE[w as Exclude<Who, 'vecino' | 'yo'>] ?? PEOPLE.maren; }

  /** Starts to speak, cutting off whatever was being said; `beat` seconds go by first. It is heard from `from`, when somebody stands there. */
  say(who: Who, text: string, loud = 1, mood?: Mood, own?: Speech, beat = 0, from: P3 | null = null) {
    this.stop(); const o = (this.o = this.who(who, own)), key = named(o.cast, text, mood), id = this.turn, R = this.a.reel; this.mood = mood; this.loud = loud * toneOf(mood).loud; this.from = from; this.parts = phrases(text, mood); this.i = -1; this.lent = this.borrowed(o); this.sound = null; this.take = this.s().speaks === 'cast' && recorded(key) ? undefined : null;
    if (this.take === undefined) void R.want(key).then(async (t) => { const b = t && (await R.sound(key, t)); if (id !== this.turn) return; this.sound = b; this.take = b ? t : null; }); this.go('rest', beat);
  }
  /** Has these lines brought before anybody needs them. */
  prepare(lines: Array<{ who: Who; text: string; mood?: Mood; own?: Speech }>) { if (this.s().speaks === 'cast') this.a.reel.prepare(lines.map((l) => named(this.who(l.who, l.own).cast, l.text, l.mood))); }
  private go(at: Voice['at'], t: number) { this.at = at; this.t = t; this.since = 0; }
  /** Every frame. */
  update(real: number) {
    if (this.at === 'idle' || this.held) return; this.since += real; const c = this.take?.cut, k = this.i * 2;
    // the recording keeps the time: words and silences follow what is heard
    if (this.rolling && c) { const s = this.a.heard; if (s < 0) { this.rolling = false; this.t -= real; } else { this.t = (this.at === 'tell' ? c[k + 1] : c[k + 2]) - s; this.a.face(this.from); } } else this.t -= real;
    if (this.at === 'rest') { if (this.t <= 0) this.next(); }
    else if (this.at === 'wait') {
      if (this.now) { if (this.t <= 0) { this.deaf = true; this.cut(); this.i--; this.next(); } }
      else if (this.sound && c) { if (this.a.tell(this.sound, 1.05 * this.loud, c[k], this.from)) { this.rolling = true; this.go('tell', c[k + 1] - c[k]); } else this.go('tell', reading(this.parts[this.i].text)); }
      else if (this.take === null || this.t <= 0) { this.take = null; this.i--; this.next(); }
    } else if (this.t <= 0) { const p = this.parts[this.i], last = this.i >= this.parts.length - 1; if (this.rolling) { if (last) this.rolling = false; this.go('rest', last ? p.rest : 0.01); } else { this.cut(); this.go('rest', p.rest * (this.lent ? LENT : 1)); } }
  }
  private next() {
    const p = this.parts[++this.i]; if (!p) { this.at = 'idle'; return; } if (this.rolling) { const c = this.take!.cut; this.go('tell', c[this.i * 2 + 1] - c[this.i * 2]); return; } const how = this.means(); if (how === 'none') { this.go('tell', reading(bare(p.text))); return; } if (how === 'cast') { this.go('wait', 6); return; } this.go('wait', 2.6);
    const s = this.s(), t = aloud(p.text), r = dice(t), v = this.lent!, u = new SpeechSynthesisUtterance(t), k = toneOf(this.mood), n = t.length; u.voice = v; u.lang = v.lang; u.pitch = Math.min(1.6, Math.max(0.5, (this.o.lift ?? 1) * (1 + (k.f0 - 1) * 0.8) * LILT[p.turn] * (0.975 + r() * 0.05))); u.rate = Math.min(1.35, Math.max(0.7, (this.o.rate ?? 1) * k.rate * 1.04 * (n < 14 ? 0.95 : n > 70 ? 1.05 : 1) * (0.97 + r() * 0.06))); u.volume = Math.min(1, s.master * s.speech * 1.5 * this.loud);
    u.onstart = () => { if (this.now === u) { this.began = performance.now(); this.go('tell', telling(t, this.mood) * 2.4 + 4); } }; u.onend = u.onerror = () => { if (this.now === u && this.at === 'tell') this.t = 0; }; this.now = u; this.api!.speak(u);
  }
  private cut() { this.now = null; this.rolling = false; if (this.api?.speaking || this.api?.pending) this.api.cancel(); this.a.hush(); }
  stop() { this.turn++; this.cut(); this.at = 'idle'; this.parts = []; this.i = -1; this.take = null; this.sound = null; }
  /** On to the next sentence; false when there are no more. */
  skip() { if (this.at === 'idle') return false; this.cut(); if (this.i >= this.parts.length - 1) { this.at = 'idle'; return false; } this.go('rest', 0.06); return true; }
  /** No more sound, though the words keep their time. */
  quiet() { if (this.at !== 'wait' && this.at !== 'tell' && !this.rolling) return; const i = Math.max(0, this.i); this.cut(); this.go('tell', reading(this.parts[i].text) * 0.6); }
  /** The game is put aside and taken up again. A recording stops where it is and goes on from there; a sentence the device was reading is said again from the start. */
  hold(on: boolean) { if (on === this.held) return; this.held = on; if (!on || this.at === 'idle' || this.rolling) return; this.cut(); if (this.at !== 'rest') { this.i--; this.go('rest', 0.4); } }

  /** The sentence that is out, or was the last one to be; -1 before the first. */
  get index() { return Math.min(this.i, this.parts.length - 1); }
  get over() { return this.at === 'idle'; }
  /** Somebody can be heard, or read, at this moment. */
  get on() { return this.at === 'tell'; }
  /** What the lips do in the recording that is being heard. */
  get lips() { return this.rolling && this.at === 'tell' ? this.take!.lips : null; }
  /** Seconds a line takes, more or less. */
  takes(text: string, mood?: Mood, own?: Speech) { const mute = this.means() === 'none', t = own && this.a.reel.at(named(own.cast, text, mood)); return t && !mute ? t.secs + 0.3 : phrases(text, mood).reduce((s, p) => s + p.rest + (mute ? reading(p.text) : telling(p.text, mood)), 0); }
  /** Seconds until everything has been said. */
  get left() {
    if (this.at === 'idle') return 0; const mute = this.means() === 'none', c = this.take?.cut; if (this.rolling && c) return Math.max(0, c[c.length - 1] - this.a.heard) + 0.3; let s = this.at === 'rest' ? this.t : 0;
    for (let k = Math.max(0, this.at === 'rest' ? this.i + 1 : this.i); k < this.parts.length; k++) { const p = this.parts[k], n = mute ? reading(p.text) : telling(p.text, this.mood); s += p.rest + Math.max(0.1, k === this.i && this.at === 'tell' ? n - this.since : n); } return s;
  }
  /** How open the mouth is while a voice of the device speaks, or nobody does. */
  mouth() { if (this.at !== 'tell' || this.rolling) return 0; const t = this.now ? (performance.now() - this.began) / 1000 : this.since; return Math.max(0, Math.sin(t * 17 + Math.sin(t * 5.3) * 2)) * (0.5 + 0.35 * Math.sin(t * 3.1)); }
  dispose() { this.stop(); this.api?.removeEventListener?.('voiceschanged', this.fill); }
}
