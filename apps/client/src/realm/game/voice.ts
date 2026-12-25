import type { Audio } from './audio.js';
import type { Settings } from './game.js';
import type { Throat } from './speech.js';
import type { Who } from './tale.js';
import type { HeroId } from './defs.js';

/** How everyone sounds. Beasts and the dead never borrow a human voice. */
export type Speech = Throat & { sex: 'f' | 'm' | 'x'; /** pitch and pace for a borrowed voice */ lift?: number };
const PEOPLE: Record<Exclude<Who, 'vecino'>, Speech> = {
  maren: { sex: 'f', f0: 198, tract: 1.15, breath: 0.16, range: 1.1, lift: 1 }, oria: { sex: 'f', f0: 172, tract: 1.1, rough: 0.15, lift: 0.82, rate: 0.98 }, tello: { sex: 'm', f0: 215, tract: 1.2, range: 1.35, rate: 1.1, lift: 1.45 }, berta: { sex: 'f', f0: 178, tract: 1.13, breath: 0.34, rough: 0.2, rate: 0.86, range: 0.8, lift: 0.74 },
  ysolde: { sex: 'f', f0: 182, tract: 1.1, range: 0.75, lift: 0.9, rate: 1.02 }, corvo: { sex: 'm', f0: 118, tract: 1.01, range: 1.35, rate: 0.98, lift: 1.05 }, hroald: { sex: 'm', f0: 92, tract: 0.95, rough: 0.22, rate: 0.9, range: 0.8, lift: 0.72 }, aldric: { sex: 'm', f0: 82, tract: 0.92, rough: 0.42, breath: 0.24, rate: 0.82, range: 0.7, lift: 0.5 },
  ena: { sex: 'f', f0: 262, tract: 1.27, breath: 0.3, rate: 0.88, range: 0.9, lift: 1.5 }, bestia: { sex: 'x', f0: 62, tract: 0.8, rough: 0.7, breath: 0.4, rate: 0.8, range: 0.7 }, lobo: { sex: 'x', f0: 66, tract: 0.82, rough: 0.65, breath: 0.35, rate: 0.84, range: 0.8 }, oso: { sex: 'x', f0: 50, tract: 0.74, rough: 0.75, breath: 0.3, rate: 0.76, range: 0.6 }, cuervo: { sex: 'x', f0: 128, tract: 1.06, rough: 0.8, breath: 0.4, rate: 1, range: 1.5 }, ciervo: { sex: 'x', f0: 88, tract: 0.88, breath: 0.6, rough: 0.12, rate: 0.8, range: 0.6 },
};
export const HERO: Record<HeroId, Throat> = { guardian: { f0: 104, tract: 0.97, rough: 0.12 }, berserker: { f0: 92, tract: 0.93, rough: 0.35 }, arcanist: { f0: 122, tract: 1.02, breath: 0.2 } };
const FEMALE = /helena|laura|elvira|m[oó]nica|marisol|paulina|sabina|dalia|lucia|luc[ií]a|abril|conchita|ximena|google/i, MALE = /pablo|jorge|juan|diego|[aá]lvaro|ra[uú]l|carlos|enrique|dar[ií]o|tom[aá]s|andr[eé]s/i;

/** What people shout to each other in the open. */
export const SHOUTS = {
  hello: ['Buen día.', 'Buenas.', 'A la paz.', 'Anda con ojo.', '¿Otra vez por aquí?', 'Hoy huele a pan.', 'Que dure la calma.', 'Da gusto verte.'],
  yes: ['¡Voy!', 'A la orden.', 'Enseguida.', 'Contigo.', 'Como mandes.', '¡Hecho!'], hands: ['Ya voy.', 'Como digas.', 'Dime.', 'Voy para allá.', 'Aquí estoy.'], work: ['A por ello.', 'Al tajo.', 'Yo me encargo.', 'Traigo lo que pueda.', 'Manos a la obra.'],
  fight: ['¡A por ellos!', '¡Al ataque!', '¡Por Vorna!', '¡Adelante!', '¡Sin miedo!'], spot: ['¡Intruso!', '¡Ahí está!', '¡A las armas!', '¡Por la Corona!', '¡Que no escape!', '¡Alto!'], cold: ['Frío.', 'Más leña.', 'Ven.', 'Tengo frío.'], done: ['Ahí queda.', 'Una carga más.', 'Esto ya está.'], horn: ['¡El cuerno!', '¡Pedid ayuda!', '¡Tocad el cuerno!'], rout: ['¡Huid!', '¡Retirada!', '¡Estamos perdidos!', '¡Yo me voy de aquí!'], flee: ['¡Socorro!', '¡Nos atacan!', '¡Corred!', '¡Ayuda!'], day: ['Buenos días.', 'Hola.', 'Que te vaya bien.', 'Gracias por todo.'], night: ['Buenas noches.', 'Hace frío.', 'Ten cuidado ahí fuera.'], hire: ['A tu servicio.', 'Cuenta conmigo.', 'Vamos allá.'],
};
export type Shout = keyof typeof SHOUTS;

/** Conversation: a Spanish voice of the device when there is one that fits, the island's own otherwise. */
export class Voice {
  private readonly api = typeof speechSynthesis === 'undefined' ? null : speechSynthesis; private list: SpeechSynthesisVoice[] = []; private turn = 0; private talking = false; private began = 0; private now: SpeechSynthesisUtterance | null = null;
  private readonly fill = () => { const good = (v: SpeechSynthesisVoice) => (/^es[-_]es/i.test(v.lang) ? 4 : 0) + (/natural|neural|premium|enhanced/i.test(v.name) ? 3 : 0) + (v.localService ? 2 : 0); this.list = (this.api?.getVoices() ?? []).filter((v) => /^es/i.test(v.lang)).sort((a, b) => good(b) - good(a)); };
  constructor(private readonly a: Audio, private readonly s: () => Settings) { this.fill(); this.api?.addEventListener?.('voiceschanged', this.fill); }
  private borrowed({ sex }: Speech) { if (this.s().voices !== 'system') return null; return sex === 'x' ? null : this.list.find((v) => (sex === 'f' ? FEMALE : MALE).test(v.name)) ?? null; }
  /** Says a line aloud, cutting off whatever was being said. */
  say(who: Who, text: string, loud = 1, own?: Speech) {
    this.stop(); const s = this.s(); if (s.voices === 'off' || s.mute || !s.speech || !s.master) return; const o = own ?? PEOPLE[who as Exclude<Who, 'vecino'>]; if (!o) return; const v = this.borrowed(o), id = this.turn; if (!v || !this.api) { void this.a.speech(text, o, null, 1.05 * loud, o.sex === 'x' ? 0.5 : 0.1, () => id === this.turn); return; }
    const u = new SpeechSynthesisUtterance(text.replace(/[«»]/g, '')); u.voice = v; u.lang = v.lang; u.pitch = o.lift ?? 1; u.rate = Math.min(1.25, (o.rate ?? 1) * 1.06); u.volume = Math.min(1, s.master * s.speech * 1.5 * loud); u.onstart = () => { if (this.now === u) { this.talking = true; this.began = performance.now(); } }; u.onend = u.onerror = () => { if (this.now === u) this.talking = false; }; this.now = u; this.api.speak(u);
  }
  stop() { this.turn++; this.now = null; this.talking = false; if (this.api?.speaking || this.api?.pending) this.api.cancel(); this.a.hush(); }
  get on() { return this.talking || this.a.saying; }
  /** How open the mouth is right now. */
  mouth() { if (this.talking) { const t = (performance.now() - this.began) / 1000; return Math.max(0, Math.sin(t * 16 + Math.sin(t * 5.3) * 2)) * (0.5 + 0.35 * Math.sin(t * 3.1)); } return this.a.mouth(); }
  dispose() { this.stop(); this.api?.removeEventListener?.('voiceschanged', this.fill); }
}
