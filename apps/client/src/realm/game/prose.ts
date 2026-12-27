import type { Mood } from './tale.js';

/** How a sentence is meant: told, asked for a yes or a no, asked with a word of its own, exclaimed, or left hanging. */
export type Turn = 'say' | 'ask' | 'wh' | 'cry' | 'trail';
/** What is said in one breath, with the *weight* still marked, and the seconds of silence after it. */
export interface Phrase { text: string; turn: Turn; rest: number }
/** What a state of mind does to a voice: how high, how fast, how loud, and how long the silences are. */
export interface Tone { f0: number; rate: number; loud: number; rest: number }

const tone = (o: Partial<Tone> = {}): Tone => ({ f0: 1, rate: 1, loud: 1, rest: 1, ...o });
const PLAIN = tone(), MOODS: Record<Mood, Tone> = {
  warm: tone({ rate: 0.96, loud: 0.95, rest: 1.1 }), bright: tone({ f0: 1.07, rate: 1.05, rest: 0.8 }), low: tone({ f0: 0.96, rate: 0.93, loud: 0.86, rest: 1.2 }), sad: tone({ f0: 0.95, rate: 0.87, loud: 0.8, rest: 1.45 }),
  tired: tone({ f0: 0.94, rate: 0.89, loud: 0.88, rest: 1.35 }), urgent: tone({ f0: 1.12, rate: 1.17, loud: 1.1, rest: 0.5 }), dry: tone({ f0: 0.98, rate: 1.02, rest: 1.05 }), stern: tone({ f0: 0.97, rate: 0.95, loud: 1.08, rest: 1.05 }),
};
export const toneOf = (m?: Mood) => (m ? MOODS[m] : PLAIN);

/** The same words always come out the same way: numbers from 0 to 1 that hang from the text. */
export function dice(text: string) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }

const ASKED = /^(qué|quién|quiénes|cuál|cuáles|cómo|cuándo|cuánto|cuánta|cuántos|cuántas|dónde|adónde)$/;
const words = (t: string) => t.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
export function turnOf(t: string): Turn {
  if (t.includes('?')) return words(t.slice(t.lastIndexOf('¿') + 1)).slice(0, 3).some((w) => ASKED.test(w)) ? 'wh' : 'ask';
  return t.includes('!') ? 'cry' : /(\.\.\.|…)[^\p{L}]*$/u.test(t) ? 'trail' : 'say';
}

/** The words without their marks. */
export const bare = (t: string) => t.replace(/\*/g, '');

const REST: Record<Turn, number> = { say: 0.34, ask: 0.42, wh: 0.4, cry: 0.28, trail: 0.66 };
/** Cuts a speech where one stops for breath: after a full stop, a question or a cry. */
export function phrases(text: string, mood?: Mood): Phrase[] {
  const cut = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…][»”)*]*)\s(?=[«“(¿¡*]*[\p{Lu}\d])/u).filter((t) => /[\p{L}\d]/u.test(t)), r = dice(text), k = toneOf(mood).rest;
  return cut.map((t, i) => { const turn = turnOf(t), next = cut[i + 1]; return { text: t, turn, rest: next === undefined ? 0.3 * k : REST[turn] * k * (0.84 + r() * 0.36) * (t.length < 9 ? 0.66 : 1) * (next.length < 14 ? 0.8 : 1) }; });
}
/** Seconds it takes to read something without hurrying. */
export const reading = (t: string) => Math.max(1.15, 0.6 + t.length / 15.5);
/** Seconds it takes to say it. */
export const telling = (t: string, mood?: Mood) => Math.max(0.5, 0.2 + t.length * 0.064) / toneOf(mood).rate;
