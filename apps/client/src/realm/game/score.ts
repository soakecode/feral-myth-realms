/*
 * The music. Short tunes written as [degree, eighths], four bars of six eighths each, with a chord under every bar.
 * Lute, flute, strings and hand drums play them; the mood of the moment picks scale, tempo and who takes part.
 */
export type Mood = 'day' | 'night' | 'fight' | 'deep' | 'deepfight';
type Tune = { notes: Array<[number, number]>; chords: number[] };
export interface Note { inst: 'laud' | 'flauta' | 'cuerda' | 'drum' | 'pandero' | 'sonaja'; f: number; at: number; v: number; len: number }
const DORIAN = [0, 2, 3, 5, 7, 9, 10], AEOLIAN = [0, 2, 3, 5, 7, 8, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const DAY: Tune[] = [
  { notes: [[4, 3], [5, 1], [4, 2], [2, 3], [3, 1], [2, 2], [1, 2], [2, 2], [0, 2], [1, 6]], chords: [0, 0, 3, 4] }, { notes: [[0, 2], [2, 2], [4, 2], [6, 3], [5, 1], [4, 2], [5, 2], [3, 2], [1, 2], [2, 6]], chords: [0, 6, 3, 2] },
  { notes: [[7, 3], [6, 1], [5, 2], [4, 4], [2, 2], [3, 3], [2, 1], [1, 2], [0, 6]], chords: [0, 0, 6, 0] }, { notes: [[4, 2], [2, 1], [3, 1], [4, 2], [5, 2], [6, 2], [4, 2], [3, 3], [4, 1], [2, 2], [0, 6]], chords: [2, 6, 3, 0] },
];
const NIGHT: Tune[] = [{ notes: [[2, 4], [1, 2], [0, 6], [4, 3], [3, 1], [2, 2], [1, 6]], chords: [0, 5, 3, 4] }, { notes: [[0, 3], [1, 3], [2, 4], [4, 2], [3, 3], [2, 3], [0, 6]], chords: [0, 2, 5, 0] }, { notes: [[7, 6], [6, 2], [4, 4], [5, 3], [4, 1], [2, 2], [1, 6]], chords: [0, 4, 5, 4] }];
const DEEP: Tune[] = [{ notes: [[0, 6], [1, 6], [0, 4], [-1, 2], [0, 6]], chords: [0, 1, 6, 0] }, { notes: [[4, 4], [5, 2], [4, 6], [1, 4], [2, 2], [0, 6]], chords: [0, 5, 1, 0] }];
const FIGHT: Tune[] = [
  { notes: [[0, 1], [0, 1], [2, 1], [4, 2], [2, 1], [5, 2], [4, 1], [2, 3], [6, 2], [5, 1], [4, 1], [3, 1], [2, 1], [4, 3], [0, 3]], chords: [0, 5, 6, 0] }, { notes: [[7, 3], [6, 1], [7, 1], [6, 1], [5, 3], [4, 3], [3, 1], [4, 1], [5, 1], [4, 2], [2, 1], [0, 6]], chords: [0, 3, 5, 0] }, { notes: [[4, 2], [4, 1], [5, 2], [4, 1], [7, 3], [6, 3], [5, 2], [4, 1], [3, 2], [2, 1], [1, 3], [2, 1], [1, 1], [0, 1]], chords: [0, 2, 3, 4] },
];
const pick = <T>(l: T[], r: () => number) => l[Math.floor(r() * l.length)];

/** One phrase: every note with its moment, and how long until the next phrase may start. */
export function phrase(mood: Mood, k: number, heat: number, rnd: () => number = Math.random): { notes: Note[]; secs: number; gap: number } {
  const war = mood === 'fight' || mood === 'deepfight', deep = mood === 'deep' || mood === 'deepfight', scale = deep ? PHRYGIAN : mood === 'day' ? DORIAN : AEOLIAN, root = deep ? 82.41 : mood === 'night' ? 110 : 146.83, e = { day: 0.33, night: 0.45, fight: 0.185, deep: 0.56, deepfight: 0.168 }[mood], out: Note[] = [];
  const hz = (d: number, oct = 0) => root * 2 ** (oct + Math.floor(d / 7) + scale[((d % 7) + 7) % 7] / 12), add = (inst: Note['inst'], f: number, at: number, v: number, len: number) => out.push({ inst, f, at: at * e + (war ? 0 : rnd() * 0.018), v, len: len * e });
  const T = mood === 'day' ? DAY[k % DAY.length] : mood === 'night' ? NIGHT[k % NIGHT.length] : war ? pick(FIGHT, rnd) : DEEP[k % DEEP.length], sings = war ? heat > 0.45 || k % 2 === 1 : k % 3 !== 2, low = (c: number) => (c > 3 ? c - 7 : c);
  T.chords.forEach((c, b) => {
    const t = b * 6, r = low(c);
    if (war) {
      for (const [q, v] of [[0, 1], [2, 0.55], [3, 0.8], [5, 0.6]] as const) add('laud', hz(q === 5 ? r + 4 : r, deep ? 0 : -1), t + q, 0.3 * v, 2.4); add('drum', deep ? 0.86 : 1, t, 0.62, 3); add('drum', deep ? 0.86 : 1, t + 3, 0.38, 3); if (heat > 0.3) add('drum', 1.12, t + 5, 0.3, 2);
      if (heat > 0.2) add('pandero', 1, t + (b % 2 ? 4 : 3), 0.3, 2); if (heat > 0.55) for (let q = 0; q < 6; q++) add('sonaja', 1, t + q, q % 3 ? 0.07 : 0.14, 1); add('cuerda', hz(r, deep ? 0 : -1), t, 0.12 + heat * 0.08, 6.6); if (heat > 0.6) add('cuerda', hz(r + 4, deep ? 0 : -1), t, 0.1, 6.6); return;
    }
    add('cuerda', hz(r, deep ? 0 : -1), t, deep ? 0.17 : 0.1, 7.5); add('cuerda', hz(r + (b === 3 ? 7 : 4), deep ? 0 : -1), t, deep ? 0.1 : 0.07, 7.5); if (deep) { if (b % 2 === 0) add('drum', 0.7, t, 0.2, 5); return; }
    // broken chord, never quite the same
    const steps = mood === 'night' ? [0, 4, 9] : [0, 4, 7, 9, 7, 4]; steps.forEach((s, q) => { if (q && rnd() < 0.14) return; add('laud', hz(r + s, -1 + (s >= 9 ? 0 : 0)), t + q * (6 / steps.length), (q ? 0.13 : 0.21) * (mood === 'night' ? 0.85 : 1), 6); });
  });
  if (sings) { let t = 0; const inst = war || k % 4 === 1 ? 'laud' : 'flauta'; for (const [d, n] of T.notes) { add(inst, hz(d, deep ? 1 : war ? 1 : mood === 'night' ? 1 : inst === 'laud' ? 1 : 1), t, inst === 'laud' ? 0.24 : 0.12, inst === 'laud' ? n + 3 : n * 0.96); t += n; } }
  return { notes: out, secs: 24 * e, gap: war ? 0 : deep ? 1.5 : k % 3 === 2 ? 9 + rnd() * 10 : 0 };
}
