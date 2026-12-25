import type { Tint } from '../gfx/cast.js';

/** How a villager looks: clothes, face, dye and height. */
export interface Outfit { body: string; head: string; tint: Tint; scale: number; /** Age and voice: children, women and men do not sound or walk the same. */ kind: 'man' | 'woman' | 'child' | 'old' }
const o = (kind: Outfit['kind'], body: string, head: number, tint: Tint, scale = 1): Outfit => ({ kind, body, head: `@folk${head}`, tint, scale });
/** Dyes a village can make: walnut, moss, madder, woad, weld, sloe, raw wool. */
const WALNUT: Tint = [0.235, 0.13, 0.062], MOSS: Tint = [0.155, 0.18, 0.068], MADDER: Tint = [0.37, 0.068, 0.04], WOAD: Tint = [0.075, 0.13, 0.25], WELD: Tint = [0.58, 0.35, 0.085], SLOE: Tint = [0.145, 0.095, 0.18], RAW: Tint = [0.66, 0.55, 0.39], ASH: Tint = [0.16, 0.152, 0.15];
export const WEAR: Outfit[] = [
  o('man', 'tunic', 1, WALNUT), o('woman', 'dress', 2, WOAD, 0.95), o('man', 'smith', 5, ASH, 1.02), o('woman', 'dress', 3, MADDER, 0.96), o('old', 'robe', 4, SLOE, 0.95),
  o('man', 'tunic', 6, MOSS, 1.01), o('woman', 'dress~', 7, WELD, 0.94), o('man', 'coat', 8, WALNUT, 1.02), o('old', 'dress', 9, ASH, 0.91), o('man', 'smith~', 6, MADDER, 0.98),
  o('woman', 'tunic~', 3, MOSS, 0.94), o('man', 'tunic~', 5, WOAD, 0.99), o('woman', 'robe~', 7, WALNUT, 0.95), o('man', 'coat~', 1, MOSS, 0.98), o('woman', 'dress', 10, MOSS, 0.97), o('old', 'tunic', 4, RAW, 0.94),
];
/** Everyone in the ranks has a face of their own under the same hat. */ export const faced = (parts: readonly string[]) => parts.map((p) => (p === '@guard' ? `@guard${1 + Math.floor(Math.random() * 5)}` : p));
/** Faces with a woman's voice. */ export const WOMEN = new Set(['@folk2', '@folk3', '@folk7', '@folk9', '@folk10']);
/** Children only run about: nobody sends them to work. */
export const KIDS: Outfit[] = [o('child', 'tunic~', 11, WELD, 0.72), o('child', 'dress~', 12, MADDER, 0.69), o('child', 'tunic~', 11, WOAD, 0.78), o('child', 'dress~', 12, MOSS, 0.74)];
