import { CHAT, SCENES, WHISPER, type Line, type Mood } from '../../src/realm/game/tale';
import { CALLS, COMMON, ERRANDS, NEWCOMERS, PRYING, SOULS } from '../../src/realm/game/town';
import { CRIES, KIN, SHOUTS, SOUND, type Shout } from '../../src/realm/game/voice';

/** Something to be recorded: the handful it travels in, whose voice it is, and what is said. */
export interface Job { pack: string; voice: string; text: string; mood?: Mood }
const HEROES = ['guardian', 'berserker', 'arcanist'], { men, women, old, kids, foes } = KIN, folk = [...men, ...women], all = [...folk, ...old];
/** Which families shout what. */
const WHO: Record<Shout, string[]> = { hello: [...all, ...kids], flee: [...all, ...kids], day: [...all, ...kids], night: all, yes: folk, hands: folk, work: folk, fight: folk, done: folk, hire: folk, spot: foes, cold: foes, horn: foes, rout: foes };

/** Every line of the game with everybody who says it, once each. */
export function script(): Job[] {
  const out = new Map<string, Job>(), add = (pack: string, voice: string, text: string, mood?: Mood) => { const k = `${pack}|${voice}|${text}|${mood}`; if (!out.has(k)) out.set(k, { pack, voice, text, mood }); };
  const own = (pack: string, text: string, mood?: Mood) => { for (const h of HEROES) add(`${pack}-${h}`, h, text, mood); };
  const walk = (pack: string, l: Line[], npc = '') => { for (const x of l) { if (x.who === 'yo') own(pack, x.text, x.mood); else add(pack, x.who === 'vecino' ? SOUND[npc] : x.who, x.text, x.mood); for (const p of x.pick ?? []) { own(pack, p.text); if (p.then) walk(pack, p.then, npc); } } };
  for (const [k, l] of Object.entries(SCENES)) walk(k, l);
  for (const [k, l] of Object.entries(CHAT)) for (const [f, x] of l!) walk(`${k}-${f}`, x);
  for (const [w, t] of Object.values(WHISPER)) add('susurros', w, t);
  for (const s of [...Object.values(SOULS).flat(), ...NEWCOMERS]) for (const o of s.says) add(`p-${s.name}`, SOUND[s.name], typeof o === 'string' ? o : o.t);
  for (const e of ERRANDS) { walk(`e-${e.id}`, e.ask, e.who); own(`e-${e.id}`, e.yes); for (const s of e.stages) if (s.k === 'tell' || s.k === 'give') walk(`e-${e.id}`, s.lines, s.who); }
  own('e', 'Ahora no puedo.');
  for (const t of [...COMMON.map((o) => o.t), ...PRYING, ...CALLS]) for (const v of all) add(`c-${v}`, v, t);
  for (const [k, l] of Object.entries(SHOUTS)) for (const v of WHO[k as Shout]) for (const t of l) add(`g-${v}`, v, t);
  for (const [k, n] of Object.entries(CRIES)) for (const v of [...HEROES, ...folk, ...foes]) for (let i = 0; i < n; i++) add(`q-${v}`, v, `${k} ${i}`);
  return [...out.values()];
}
