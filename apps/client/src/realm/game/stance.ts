import type { Matrix4 } from 'three';
import { FAR, PARTS_OF_HAND, REST, ViewArms, type Arm, type Hand } from '../gfx/arms.js';
import { GRIP, SHAPES, type GunId } from '../gfx/foci.js';
import type { HeroId } from './defs.js';
import type { Game } from './game.js';
import type { Hero } from './hero.js';
import { damp, ease } from './motion.js';
import { stroke } from './blow.js';
import { clamp, type Act } from './unit.js';
import { len, len3 } from '../world/metric.js';

/**
 * What the hero's hands do as the hero sees them. Each hand is told by itself, out to its own side, up and ahead of
 * the eye, so the same words serve for both.
 */

/** A moment of a movement: when (1 is the blow, 2 the way back done), where the hand is, where what it holds points and, when it matters, where the knuckles look. */
type Key = readonly number[];
interface Left { /** The left hand goes along the shaft held in the right one, this far from it or as far as it can reach. */ shaft?: number; /** The free hand opens. */ open?: boolean }
interface Move extends Left { r?: readonly Key[]; l?: readonly Key[] }
interface Pair { r: Key; l: Key }
interface Style {
  /** What is in each hand, and how thick it is. */ right: string[]; left: string[]; thick: [number, number];
  /** With someone to fight, at ease, and at full run. */ ready: Pair; calm: Pair; run: Pair;
  /** Poses that last: guard, a blow being gathered, a charge, a leap. */ hold: Partial<Record<'guard' | 'gather' | 'bash' | 'leap', Pair & Left>>;
  moves: Record<string, Move>;
}

/** A shield, by its middle, the way it faces and the way the forearm lies behind it. */
const plate = (t: number, c: readonly [number, number, number], n: readonly [number, number, number], f: readonly [number, number, number]): Key => {
  const l = len3(...n), y = n.map((v) => v / l), k = f[0] * y[0] + f[1] * y[1] + f[2] * y[2], q = f.map((v, i) => v - y[i] * k), m = len3(q[0], q[1], q[2]), x = q.map((v) => v / m), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return [t, ...c.map((v, i) => v + x[i] * 0.14 - y[i] * 0.106 - z[i] * 0.02), ...z, ...x];
};
const UPRIGHT: Key = [0.6, 0.21, 0.05, 0.46, -0.12, 0.99, 0.02], AGAIN: Key = [1.35, 0.22, 0.03, 0.46, -0.12, 0.99, 0.05], BACK: [number, number, number] = [-0.85, 0.36, 0.2];
/** Drinking: the weapon goes down out of sight, a flask comes up in its place. */
const DRINK: Move = { r: [[0.32, 0.3, -0.56, 0.4, 0, 0.9, 0.3], [0.72, 0.1, -0.2, 0.34, -0.25, 0.9, -0.3], [1, 0.05, -0.125, 0.27, -0.2, -0.2, -0.95], [1.32, 0.045, -0.1, 0.255, -0.16, -0.62, -0.77], [1.66, 0.28, -0.56, 0.38, 0, 0.9, 0.2]] };
/** Something at hand to be opened, pulled or taken: the weapon out of the way first. */
const REACH: Move = { r: [[0.3, 0.3, -0.56, 0.4, 0, 0.9, 0.3], [0.78, 0.1, -0.17, 0.56, -0.25, 0.95, -0.1, -0.3, 0.05, 0.95], [1.2, 0.1, -0.18, 0.55, -0.25, 0.95, -0.1, -0.3, 0.05, 0.95], [1.66, 0.28, -0.56, 0.38, 0, 0.9, 0.2]] };
const DIAGONAL: Key[] = [[0.5, 0.35, 0.03, 0.34, 0.42, 0.8, -0.42], [0.8, 0.29, 0.03, 0.45, 0.28, 0.93, 0.2, -0.7, -0.2, 0.3], [1, 0.12, -0.07, 0.55, -0.4, 0.42, 0.81, -0.85, -0.5, 0], [1.16, -0.11, -0.18, 0.52, -0.82, -0.12, 0.55, -0.5, -0.8, -0.3], [1.42, -0.18, -0.27, 0.45, -0.94, -0.3, 0.14]];
const BACKHAND: Key[] = [[0.48, -0.15, -0.09, 0.42, -0.92, 0.34, -0.18], [0.8, -0.1, -0.08, 0.5, -0.8, 0.28, 0.53, 0.4, 0.1, 0.9], [1, 0.08, -0.09, 0.58, 0, 0.17, 0.985, 0.95, 0.1, 0], [1.16, 0.3, -0.11, 0.5, 0.8, 0.1, 0.59, 0.6, 0, -0.8], [1.42, 0.38, -0.14, 0.4, 0.96, 0.18, -0.05]];
const OVERHEAD: Key[] = [[0.5, 0.19, 0.16, 0.31, 0.08, 0.5, -0.86, 0, 0.88, 0.48], [0.8, 0.15, 0.13, 0.46, 0.03, 0.98, 0.05, 0, -0.05, 1], [1, 0.06, -0.03, 0.6, -0.05, 0.42, 0.9, 0, -0.9, 0.42], [1.16, 0.03, -0.2, 0.55, -0.1, -0.3, 0.95, 0, -0.95, -0.3], [1.44, 0.03, -0.25, 0.49, -0.16, -0.42, 0.89, 0, -0.89, -0.42]];

const STYLES: Record<HeroId, Style> = {
  guardian: {
    right: ['sword'], left: ['shield'], thick: [0.0165, 0.0142],
    ready: { r: [0, 0.255, -0.205, 0.5, -0.05, 0.86, 0.51], l: plate(0, [0.43, -0.5, 0.5], [0.3, -0.04, 0.95], [-0.8, 0.38, 0.2]) },
    calm: { r: [0, 0.31, -0.262, 0.47, 0.3, 0.82, 0.48], l: plate(0, [0.5, -0.62, 0.45], [0.42, -0.1, 0.9], [-0.8, 0.38, 0.2]) },
    run: { r: [0, 0.28, -0.24, 0.43, -0.4, 0.82, 0.4], l: plate(0, [0.47, -0.55, 0.47], [0.36, -0.06, 0.93], [-0.8, 0.38, 0.2]) },
    hold: {
      guard: { r: [0, 0.33, -0.17, 0.4, 0.14, 0.96, -0.22], l: plate(0, [0.25, -0.3, 0.54], [0.1, 0.05, 0.99], [-0.88, 0.32, 0.1]) },
      gather: { r: [0, 0.3, -0.19, 0.27, -0.12, 0.12, 0.985, -0.1, -0.92, 0.38], l: plate(0, [0.38, -0.44, 0.52], [0.24, 0, 0.97], [-0.8, 0.38, 0.2]) },
      bash: { r: [0, 0.36, -0.2, 0.36, 0.22, 0.92, -0.32], l: plate(0, [0.1, -0.16, 0.62], [0, 0, 1], [-0.9, 0.3, 0]) },
      leap: { r: [0, 0.14, 0.17, 0.36, 0, 0.6, -0.8, 0, 0.82, 0.55], l: plate(0, [0.38, -0.36, 0.5], [0.3, 0.1, 0.95], [-0.8, 0.38, 0.2]) },
    },
    moves: {
      '1H_Melee_Attack_Slice_Diagonal': { r: DIAGONAL, l: [plate(1, [0.5, -0.56, 0.46], [0.45, -0.1, 0.89], BACK)] },
      '1H_Melee_Attack_Slice_Horizontal': { r: BACKHAND, l: [plate(0.6, [0.5, -0.58, 0.46], [0.45, -0.1, 0.89], BACK), plate(1.1, [0.47, -0.54, 0.47], [0.4, -0.08, 0.91], BACK)] },
      '1H_Melee_Attack_Chop': { r: OVERHEAD, l: [plate(0.5, [0.42, -0.42, 0.5], [0.3, 0.05, 0.95], BACK), plate(1.15, [0.48, -0.6, 0.48], [0.42, -0.1, 0.9], BACK)] },
      '1H_Melee_Attack_Stab': { r: [[0.4, 0.31, -0.19, 0.2, -0.12, 0.1, 0.985, -0.1, -0.92, 0.38], [1, 0.08, -0.12, 0.66, -0.06, 0.05, 1, -0.2, -0.9, 0.38], [1.3, 0.09, -0.125, 0.64, -0.06, 0.07, 1, -0.2, -0.9, 0.38]], l: [plate(1, [0.5, -0.58, 0.42], [0.5, -0.1, 0.86], BACK)] },
      '2H_Melee_Attack_Chop': { r: [[0.5, 0.14, 0.17, 0.36, 0, 0.6, -0.8, 0, 0.82, 0.55]] },
      Slam: { r: [[1, 0.05, -0.22, 0.56, -0.05, -0.45, 0.89, 0, -0.89, -0.45], [1.5, 0.05, -0.27, 0.51, -0.1, -0.5, 0.86, 0, -0.86, -0.5]], l: [plate(1, [0.44, -0.6, 0.5], [0.2, 0.35, 0.91], BACK)] },
      Cheer: { r: [UPRIGHT, AGAIN], l: [plate(0.7, [0.42, -0.4, 0.48], [0.5, 0.1, 0.86], [-0.7, 0.62, 0.2]), plate(1.35, [0.42, -0.42, 0.48], [0.5, 0.1, 0.86], [-0.7, 0.62, 0.2])] },
      Interact: REACH,
      Drink: DRINK,
    },
  },
  berserker: {
    right: ['axe'], left: ['axeL'], thick: [0.0182, 0.0182],
    ready: { r: [0, 0.255, -0.21, 0.5, -0.07, 0.88, 0.47], l: [0, 0.27, -0.23, 0.47, -0.04, 0.9, 0.42] },
    calm: { r: [0, 0.32, -0.27, 0.47, 0.28, 0.84, 0.46], l: [0, 0.33, -0.285, 0.45, 0.3, 0.84, 0.44] },
    run: { r: [0, 0.28, -0.23, 0.44, -0.2, 0.9, 0.38], l: [0, 0.29, -0.24, 0.43, -0.18, 0.9, 0.4] },
    hold: {
      gather: { r: [0, 0.35, -0.02, 0.32, 0.45, 0.72, -0.52], l: [0, -0.02, -0.16, 0.44, -0.86, 0.48, 0.2] },
      leap: { r: [0, 0.17, 0.17, 0.35, 0.05, 0.6, -0.8, 0, 0.82, 0.55], l: [0, 0.18, 0.16, 0.36, 0.05, 0.62, -0.78, 0, 0.82, 0.55] },
    },
    moves: {
      Dualwield_Melee_Attack_Slice: { r: DIAGONAL, l: [[0.85, 0.33, 0.02, 0.36, 0.42, 0.8, -0.42], [1.1, 0.27, 0.02, 0.46, 0.25, 0.94, 0.2, -0.7, -0.2, 0.3], [1.24, 0.08, -0.07, 0.56, -0.28, 0.34, 0.9, -0.85, -0.5, 0], [1.42, -0.12, -0.2, 0.5, -0.82, -0.2, 0.52, -0.5, -0.8, -0.3]] },
      Dualwield_Melee_Attack_Chop: { r: OVERHEAD, l: [[0.55, 0.2, 0.14, 0.31, 0.08, 0.5, -0.86, 0, 0.88, 0.48], [0.88, 0.17, 0.11, 0.46, 0.03, 0.98, 0.05, 0, -0.05, 1], [1.08, 0.09, -0.05, 0.58, -0.05, 0.42, 0.9, 0, -0.9, 0.42], [1.24, 0.06, -0.26, 0.52, -0.1, -0.48, 0.87, 0, -0.87, -0.48], [1.5, 0.05, -0.3, 0.47, -0.15, -0.64, 0.75, 0, -0.75, -0.64]] },
      Dualwield_Melee_Attack_Stab: { r: BACKHAND, l: BACKHAND.map((k) => [k[0], k[1] + 0.02, k[2] - 0.05, k[3] - 0.05, ...k.slice(4)]) },
      '2H_Melee_Attack_Spin': { r: [[0.4, 0.36, -0.03, 0.31, 0.7, 0.32, -0.63], [1, 0.05, -0.08, 0.58, -0.4, 0.13, 0.9, -1, 0, 0], [1.2, -0.2, -0.11, 0.47, -0.97, 0.1, 0.2, -0.3, 0, -0.95], [1.45, -0.22, -0.16, 0.42, -0.9, 0.2, -0.3]], l: [[0.4, -0.15, -0.1, 0.42, -0.9, 0.22, 0.3], [1, 0.14, -0.11, 0.56, 0.2, 0.1, 0.97, 1, 0, 0], [1.2, 0.36, -0.12, 0.42, 0.96, 0.1, 0.15, 0.3, 0, -0.95], [1.45, 0.38, -0.16, 0.38, 0.9, 0.25, -0.2]] },
      Throw: { r: [[0.5, 0.34, 0.12, 0.24, 0.14, 0.58, -0.8, 0, 0.82, 0.56], [1, 0.06, -0.01, 0.66, -0.05, 0.25, 0.97, 0, -0.96, 0.25], [1.18, 0.03, -0.17, 0.62, -0.1, -0.4, 0.91, 0, -0.9, -0.4], [1.55, 0.26, -0.55, 0.42, -0.05, 0.9, 0.4]], l: [[0.8, 0.22, -0.16, 0.5, -0.2, 0.92, 0.32]] },
      '2H_Melee_Attack_Chop': { r: [[0.5, 0.17, 0.17, 0.35, 0.05, 0.6, -0.8, 0, 0.82, 0.55]], l: [[0.5, 0.18, 0.16, 0.36, 0.05, 0.62, -0.78, 0, 0.82, 0.55]] },
      Slam: { r: [[1, 0.09, -0.21, 0.56, -0.08, -0.45, 0.89, 0, -0.89, -0.45], [1.5, 0.09, -0.26, 0.51, -0.1, -0.5, 0.86, 0, -0.86, -0.5]], l: [[1, 0.1, -0.22, 0.55, -0.08, -0.45, 0.89, 0, -0.89, -0.45], [1.5, 0.1, -0.27, 0.5, -0.1, -0.5, 0.86, 0, -0.86, -0.5]] },
      Cheer: { r: [[0.6, 0.19, 0.03, 0.46, -0.34, 0.94, 0.05], [1.35, 0.2, 0.01, 0.46, -0.36, 0.93, 0.08]], l: [[0.64, 0.19, 0.01, 0.48, -0.34, 0.94, 0.05], [1.35, 0.2, 0, 0.48, -0.36, 0.93, 0.08]] },
      Interact: REACH,
      Drink: DRINK,
    },
  },
  arcanist: {
    right: ['staff'], left: [], thick: [0.0205, 0.0205],
    ready: { r: [0, 0.27, -0.205, 0.5, -0.15, 0.74, 0.655], l: [0, 0.3, -0.5, 0.36, -0.5, 0.75, -0.2, -0.2, -0.1, 0.95] },
    calm: { r: [0, 0.3, -0.215, 0.49, -0.05, 0.985, 0.17], l: [0, 0.3, -0.52, 0.34, -0.5, 0.75, -0.2, -0.2, -0.1, 0.95] },
    run: { r: [0, 0.29, -0.225, 0.46, -0.3, 0.9, 0.3], l: [0, 0.28, -0.27, 0.42, -0.4, 0.85, 0.1, -0.3, 0.3, 0.9] },
    hold: { gather: { r: [0, 0.165, -0.21, 0.28, -0.24, 0.17, 0.955], l: [0, 0, 0, 0, 0, 0, 1], shaft: 0.27 } },
    moves: {
      Spellcast_Shoot0: { r: [[0.45, 0.3, -0.14, 0.37, 0.04, 0.95, -0.3], [1, 0.17, -0.13, 0.63, -0.2, 0.42, 0.885], [1.35, 0.19, -0.15, 0.59, -0.18, 0.5, 0.85]], l: [[0.5, 0.2, -0.21, 0.36, -0.3, 0.9, -0.3, -0.3, 0.3, 0.9], [1, 0.17, -0.11, 0.54, -0.95, 0.2, 0.15, -0.1, 0.88, 0.45], [1.3, 0.18, -0.13, 0.52, -0.95, 0.2, 0.15, -0.1, 0.88, 0.45]], open: true },
      Spellcast_Shoot1: { r: [[0.45, 0.12, -0.09, 0.42, -0.55, 0.78, 0.3], [1, 0.25, -0.13, 0.61, 0.02, 0.45, 0.89], [1.35, 0.28, -0.15, 0.56, 0.08, 0.55, 0.83]], l: [[0.5, 0.3, -0.22, 0.4, 0.1, 0.95, -0.2, -0.4, 0.2, 0.9], [1, 0.3, -0.2, 0.48, 0.1, 0.95, -0.2, -0.3, 0.3, 0.9]], open: true },
      Spellcast_Shoot2: { r: [[0.5, 0.2, 0.06, 0.36, 0.03, 0.72, -0.69], [1, 0.12, -0.1, 0.65, -0.12, 0.3, 0.95], [1.35, 0.13, -0.13, 0.61, -0.13, 0.38, 0.92]], l: [[0.5, 0.18, -0.04, 0.38, -0.7, 0.4, -0.5, 0, 0.9, 0.3], [1, 0.12, -0.12, 0.58, -0.95, 0.2, 0.15, -0.1, 0.88, 0.45], [1.3, 0.13, -0.14, 0.55, -0.95, 0.2, 0.15, -0.1, 0.88, 0.45]], open: true },
      '2H_Melee_Attack_Stab': { r: [[0.4, 0.19, -0.205, 0.19, -0.2, 0.15, 0.968], [1, 0.1, -0.15, 0.46, -0.11, 0.09, 0.99], [1.3, 0.11, -0.155, 0.43, -0.12, 0.1, 0.99]], shaft: 0.29 },
      '2H_Melee_Attack_Chop': { r: [[0.55, 0.16, 0.03, 0.45, -0.02, 1, 0.02], [1, 0.16, -0.3, 0.47, -0.02, 0.99, 0.12], [1.45, 0.16, -0.28, 0.47, -0.02, 0.99, 0.1]], l: [[0.6, 0.2, -0.02, 0.46, -0.95, 0.1, -0.1, 0, 0.93, 0.35], [1, 0.24, -0.17, 0.52, -1, 0.05, 0, 0, 0.12, 0.99], [1.45, 0.24, -0.18, 0.51, -1, 0.05, 0, 0, 0.12, 0.99]], open: true },
      Spellcast_Raise: { r: [[0.7, 0.21, 0.04, 0.47, -0.06, 0.99, -0.08], [1.3, 0.21, 0.02, 0.47, -0.06, 0.99, -0.05]], l: [[0.7, 0.2, 0, 0.48, 0.95, 0.1, 0.25, -0.2, 0.42, 0.88], [1.3, 0.2, 0.03, 0.48, 0.95, 0.1, 0.25, -0.2, 0.42, 0.88]], open: true },
      Cheer: { r: [UPRIGHT, AGAIN], l: [[0.7, 0.2, 0, 0.48, 0.95, 0.1, 0.25, -0.2, 0.42, 0.88], [1.35, 0.2, 0.02, 0.48, 0.95, 0.1, 0.25, -0.2, 0.42, 0.88]], open: true },
      Interact: { l: [[0.75, 0.05, -0.13, 0.6, -0.3, 0.94, 0.1, -0.22, 0.02, 0.97], [1.2, 0.05, -0.13, 0.59, -0.3, 0.94, 0.1, -0.22, 0.02, 0.97]], open: true },
      Drink: DRINK,
    },
  },
};

const N = PARTS_OF_HAND, S1 = N + 1;
const set = (o: Hand, k: Key) => { for (let i = 0; i < 6; i++) o[i] = k[i + 1]; const e = k.length > 7; o[6] = e ? k[7] : 0; o[7] = e ? k[8] : 0; o[8] = e ? k[9] : 1; o[9] = e ? 1 : 0; };
const mix = (o: Hand, a: Hand, b: Hand, k: number) => { for (let i = 0; i < N; i++) o[i] = a[i] + (b[i] - a[i]) * k; };
/** The moments of a movement as one table: how it was when it started, its own, and how it waits when over. */
const TAB = new Float32Array(S1 * 12);
/** One smooth line through all of them, whatever the time between one and the next. */
function along(out: Hand, keys: readonly Key[], t: number, from: Hand, rest: Hand) {
  const n = keys.length + 2; TAB[0] = 0; TAB.set(from, 1); for (let k = 0; k < keys.length; k++) { const o = (k + 1) * S1, q = keys[k], e = q.length > 7; TAB[o] = q[0]; for (let i = 1; i < 7; i++) TAB[o + i] = q[i]; TAB[o + 7] = e ? q[7] : TAB[o + 7 - S1]; TAB[o + 8] = e ? q[8] : TAB[o + 8 - S1]; TAB[o + 9] = e ? q[9] : TAB[o + 9 - S1]; TAB[o + 10] = e ? 1 : 0; } const z = (n - 1) * S1; TAB[z] = 2; TAB.set(rest, z + 1);
  let k = 0; while (k < n - 2 && t >= TAB[(k + 1) * S1]) k++;
  const a = k * S1, b = a + S1, ta = TAB[a], tb = TAB[b], d = Math.max(1e-4, tb - ta), u = clamp((t - ta) / d, 0, 1), u2 = u * u, u3 = u2 * u, h1 = 2 * u3 - 3 * u2 + 1, h2 = u3 - 2 * u2 + u, h3 = 3 * u2 - 2 * u3, h4 = u3 - u2;
  for (let i = 1; i < S1; i++) { const ma = k ? ((TAB[b + i] - TAB[a - S1 + i]) / (tb - TAB[a - S1])) * d : 0, mb = k < n - 2 ? ((TAB[b + S1 + i] - TAB[a + i]) / (TAB[b + S1] - ta)) * d : 0; out[i - 1] = h1 * TAB[a + i] + h2 * ma + h3 * TAB[b + i] + h4 * mb; }
  out[9] = clamp(out[9], 0, 1);
}

const NOTHING: string[] = [], FLASK = ['+flask'], LOAF = ['+loaf'];
class Side {
  readonly rest = new Float32Array(N); readonly from = new Float32Array(N); readonly out = new Float32Array(N); readonly goal = new Float32Array(N);
  constructor(readonly arm: Arm, readonly right: boolean) {}
}

export class Stance {
  readonly arms: ViewArms; private readonly S: Style; private readonly r: Side; private readonly l: Side; private readonly tmp = new Float32Array(N);
  /** What the hands are at, the object that started it and how long ago it was. */ private at = ''; private by: unknown = null; private t = 0; private k = 1; private span = 0.2;
  private alert = 0; private run = 0; private dip = 0; private sx = 0; private sy = 0; private slam = 0; private leapt = false; private rush = 0; private idle = 0; private shot = 0; /** A knock that comes through the arms, and how far on is the one that gave it. */ private jolt = 0; private knock = 0; /** How far the blade has gone into what it has just met, while time stands still. */ private bit = 0;
  constructor(private readonly g: Game, private readonly h: Hero) { const id = h.def.id; this.S = STYLES[id]; this.arms = new ViewArms(g.engine.cast, id, g.foci.lens); this.r = new Side(this.arms.r, true); this.l = new Side(this.arms.l, false); this.arms.l.strapped = id === 'guardian'; }

  /** The hands are told from the eye; otherwise the body shows its own. */
  get on() { const h = this.h; return h.firstEye && this.g.mode === 'fight' && !h.riding && !h.seat && !!this.g.engine.wardrobe?.armed; }

  /** After the camera has moved and any focus has been placed. */
  update(dt: number, real: number) {
    const h = this.h, g = this.g, A = this.arms; if (!this.on || h.scoped) { A.hide(); this.k = 1; this.at = ''; return; }
    const v = len(h.vx, h.vz), I = g.input; this.idle = h.act || h.blocking || h.charge > 0 || h.aiming > 0.2 || h.whirl > 0 || h.lunging ? 0 : this.idle + dt;
    this.alert += ((g.calm < 5 || this.idle < 5 ? 1 : 0) - this.alert) * damp(this.idle < 0.1 ? 14 : 3.2, dt); this.run += ((v > 6.2 && h.grounded && !h.act && !h.blocking ? 1 : 0) - this.run) * damp(9, dt);
    const each = 0.0011 / Math.max(0.2, real * 60); this.sx += (clamp(I.dx * each, -0.05, 0.05) - this.sx) * damp(13, dt); this.sy += (clamp(I.dy * each, -0.05, 0.05) - this.sy) * damp(13, dt); this.rush += ((h.dodge > 0.05 ? 1 : 0) - this.rush) * damp(16, dt);
    const f = h.fig!, hit = f.acting === 'Block_Hit' || f.acting === 'Hit_A' || f.acting === 'Hit_B' ? f.actionTime : 0; if (hit && (!this.knock || hit < this.knock)) this.jolt = f.acting === 'Block_Hit' ? 1 : 0.6; this.knock = hit; this.jolt -= this.jolt * damp(11, dt);
    A.l.strapped = false; const gun = h.arms.held; A.r.behind = gun ? 1 : 0; if (gun) { this.at = ''; this.k = 0; this.span = 0.01; this.carry(dt, gun); return; }
    this.dip = h.arms.stow; A.l.strapped = h.def.id === 'guardian'; const S = this.S; if (h.agile.swimming) { this.swim(dt); return; }
    for (const s of [this.r, this.l]) { const w = s.right ? 'r' : 'l'; set(s.rest, S.calm[w]); set(this.tmp, S.ready[w]); mix(s.rest, s.rest, this.tmp, this.alert); if (this.run > 0.01) { set(this.tmp, S.run[w]); mix(s.rest, s.rest, this.tmp, this.run); } }
    this.does(dt, real); const m = S.moves[this.at], q = S.hold[this.at as 'guard'], shaft = m?.shaft ?? q?.shaft;
    if (this.at === 'whirl') this.spin(); else for (const s of [this.r, this.l]) {
      const keys = m && (s.right ? m.r : m.l); if (keys) { along(s.out, keys, this.t, s.from, s.rest); continue; }
      if (q) set(s.goal, s.right ? q.r : q.l); else s.goal.set(s.rest); mix(s.out, s.from, s.goal, ease(this.k));
    }
    if (shaft) { const a = this.r.out, b = this.tmp, w = m ? clamp(Math.min(1, this.k * 3), 0, 1) * (1 - ease((this.t - 1.45) / 0.5)) : ease(this.k), l = len3(a[3], a[4], a[5]) || 1; let far = shaft; while (far > 0.1 && len3(-a[0] - (a[3] / l) * far - REST[0], a[1] + (a[4] / l) * far - REST[1], a[2] + (a[5] / l) * far - REST[2]) > FAR) far -= 0.01; b[0] = -(a[0] + (a[3] / l) * far); b[1] = a[1] + (a[4] / l) * far; b[2] = a[2] + (a[5] / l) * far; b[3] = -a[3]; b[4] = a[4]; b[5] = a[5]; b[6] = 0; b[7] = 0; b[8] = 1; b[9] = 0; mix(this.l.out, this.l.out, b, w); this.k = Math.min(1, this.k); }
    // steps, breath, falls and quick looks go into both hands alike
    const p = h.rig.stride, b = h.grounded ? Math.min(1, v / 5) : 0, sway = Math.sin(p), still = this.at === 'guard' ? 0.5 : 1, x = (sway * 0.0105 * b - this.sx * 0.75) * still - h.rig.lag * 0.5, y = (-sway * sway * 0.012 * b + this.sy * 0.6 + Math.sin(g.engine.time * 1.4) * 0.0028) * still + clamp(-h.vy * 0.0045, -0.045, 0.06) - (1 - h.rig.hands + this.dip) * 0.36 - this.rush * 0.075 - f.crouch * 0.012 + Math.min(0, h.agile.dip) * 0.35 - this.jolt * 0.03;
    for (const s of [this.r, this.l]) {
      const o = s.out, H = s.arm.hand, e = s.right ? 1 : -1, pump = Math.sin(p) * e * this.run * b, turn = (-this.sx * 1.9 - h.rig.lag * 3 + sway * 0.012 * b) * e * still, nod = this.sy * 1.3 * still + pump * 0.1 + this.jolt * 0.16; H.set(o);
      H[0] += x * e + pump * 0.012; H[1] += y + pump * 0.018; H[2] += pump * 0.05 + Math.abs(this.sx) * -0.2 - this.rush * 0.05 - this.jolt * 0.085;
      for (let i = 3; i < 9; i += 3) { const X = H[i], Y = H[i + 1], Z = H[i + 2]; H[i] = X + Z * turn; H[i + 1] = Y + Z * nod; H[i + 2] = Z - X * turn - Y * nod; }
    }
    // what each hand closes on
    const busy = this.t > 0.3 && this.t < 1.66, drinks = this.at === 'Drink' && busy, thrown = (this.at === 'Throw' && this.t > 0.98 && this.t < 1.55) || (m === REACH && busy); this.grip(A.r, drinks ? (this.h.fig!.taste === 'loaf' ? 0.034 : 0.0145) : S.thick[0], thrown); if (S.left.length || shaft) this.grip(A.l, S.thick[1], false); else { A.l.want = m?.open || q?.open ? A.grips.flat : A.grips.open; A.l.spare = 0; A.l.haste = 13; }
    this.draw(dt, S.left, thrown ? NOTHING : drinks ? (this.h.fig!.taste === 'loaf' ? LOAF : FLASK) : S.right);
  }
  private draw(dt: number, left: string[], right: string[]) { const C = this.g.engine.view.camera; C.updateMatrixWorld(); this.arms.draw(dt, C.matrixWorld, this.h.fig!.row, left, right); }
  private grip(a: Arm, r: number, open: boolean) { const G = this.arms.grips; a.want = open ? G.flat : G.fist(r); a.spare = open ? 0 : G.spare(r); a.haste = open ? 30 : 22; }

  /** The hands draw back for as long as the arm does, and come through as fast. */
  private wound(a: Act) { const S = Math.min(a.at * 0.5, stroke(a.arc!, a.s.speed)), lead = a.at - S; return a.t < lead ? 0.5 * (1 - (1 - a.t / lead) ** 2) : 0.5 + 0.5 * ((a.t - lead) / S) ** 1.3; }
  /** Finds out what the hero is at; a change starts from wherever the hands are. */
  private does(dt: number, real: number) {
    const h = this.h, S = this.S, a = h.act, f = h.fig!; let at = '', by: unknown = null, t = 0, span = 0.22;
    if (this.leapt && !h.aloft) this.slam = 0.62; this.leapt = h.aloft; this.slam = Math.max(0, this.slam - dt);
    if (a) { at = a.s.clip; if (at === 'Spellcast_Shoot') { if (a !== this.by) this.shot = (this.shot + 1) % 3; at += this.shot; } by = a; t = a.t < a.at ? (a.arc ? this.wound(a) : a.t / a.at) : 1 + (a.t - a.at) / Math.max(0.05, a.full - a.at); if (a !== this.by) this.bit = 0; if (a.arc && a.hit.size && t < 1) { this.bit = Math.min(1, this.bit + real / 0.04); t += (1 - t) * this.bit; } }
    else if (h.aloft) { at = 'leap'; span = 0.16; }
    else if (this.slam > 0) { at = 'Slam'; const u = 0.62 - this.slam; t = u < 0.085 ? u / 0.085 : 1 + (u - 0.085) / 0.535; }
    else if (h.lunging) { at = 'bash'; span = 0.1; } else if (h.whirl > 0) { at = 'whirl'; span = 0.14; }
    else if (h.sipping > 0) { at = 'Drink'; t = 2 - (h.sipping / 1.4) * 2; }
    else if (f.nip) { at = 'Drink'; t = (f.actionTime / f.actionSpan) * 2; }
    else if (f.acting && S.moves[f.acting === 'Handle' ? 'Interact' : f.acting]) { at = f.acting === 'Handle' ? 'Interact' : f.acting; t = (f.actionTime / f.actionSpan) * 2; if (at === this.at && t < this.t - 0.2) this.by = 0; }
    else if (h.blocking) { at = 'guard'; span = 0.13; } else if (S.hold.gather && (h.charge > 0 || (h.def.id === 'arcanist' && h.aiming > 0.3))) { at = 'gather'; span = 0.2; }
    if (!S.moves[at] && !S.hold[at as 'guard'] && at !== 'whirl') at = '';
    if (at !== this.at || by !== this.by) { for (const s of [this.r, this.l]) s.from.set(s.out); this.at = at; this.by = by; this.k = 0; this.span = span; } this.t = t; this.k = Math.min(1, this.k + dt / this.span);
  }
  /** Both axes go round and round: one crosses while the other opens. */
  private spin() { const w = ease(this.k); for (const s of [this.r, this.l]) { const a = this.g.time * 15 + (s.right ? 0 : 2.6), c = Math.cos(a), n = Math.sin(a), o = this.tmp; o[0] = 0.14 + c * 0.22; o[1] = -0.1 + n * 0.025 + (s.right ? 0.02 : -0.03); o[2] = 0.48 + Math.max(0, n) * 0.1; o[3] = c * 0.98; o[4] = 0.12; o[5] = 0.3 + 0.7 * Math.abs(n); o[6] = n < 0 ? 1 : -1; o[7] = 0; o[8] = 0; o[9] = 0.6; mix(s.out, s.from, o, w); } }
  /** Arms out, round and back again, palms outwards. */
  private swim(dt: number) {
    const G = this.arms.grips, h = this.h, v = len(h.vx, h.vz), t = (this.g.time * (0.55 + Math.min(0.5, v * 0.13))) % 1, p = t < 0.42 ? ease(t / 0.42) : 1, q = t < 0.42 ? 0 : ease((t - 0.42) / 0.58), reach = Math.min(1, 0.35 + v * 0.3);
    for (const s of [this.r, this.l]) { const H = s.arm.hand; H[0] = 0.13 - p * 0.07 + Math.sin(q * Math.PI) * 0.36 * reach; H[1] = -0.21 + p * 0.06 * (1 - q) - Math.sin(q * Math.PI) * 0.05 - (1 - h.rig.hands) * 0.4; H[2] = 0.36 + p * 0.27 * reach * (1 - q); H[3] = -0.85 + q * 0.5; H[4] = -0.35 * Math.sin(q * Math.PI) - 0.1; H[5] = 0.3; H[6] = -0.1 + Math.sin(q * Math.PI) * 0.8; H[7] = 0.1; H[8] = 0.9; H[9] = 0.85; s.arm.want = G.stroke; s.arm.spare = 0; s.arm.haste = 9; s.out.set(H); }
    this.arms.l.strapped = false; this.at = 'swim'; this.k = 0; this.draw(dt, NOTHING, NOTHING);
  }

  /** Both hands on a focus: the right one round the grip, the left one under the stock. */
  private carry(dt: number, gun: { id: GunId; m: Matrix4; pull: number; slide: number }) {
    const e = gun.m.elements, S = SHAPES[gun.id], G = this.arms.grips, R = this.arms.r, L = this.arms.l; const P = (H: Hand, i: number, x: number, y: number, z: number, w: number, s: number) => { H[i] = (e[0] * x + e[4] * y + e[8] * z + e[12] * w) * s; H[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] * w; H[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] * w; };
    const [, uy, uz] = GRIP.up, [, gy, gz] = GRIP.at; P(R.hand, 0, 0, gy, gz, 1, 1); P(R.hand, 3, 0, uy, uz, 0, 1); P(R.hand, 6, 0, -uz, uy, 0, 1); R.hand[9] = 1; R.want = G.trigger(GRIP.r); R.spare = G.spare(GRIP.r); R.haste = 26; R.strapped = false;
    const drop = gun.pull, h = L.hand;
    if (S.fore) { const [x, y, z] = S.fore, r = S.girth!; P(h, 0, x, y + r - drop * 0.2, z - drop * 0.12 - gun.slide, 1, -1); /* the stock lies along the palm from below: thumb towards the muzzle on this side, fingers up the other */ P(h, 3, 0, 0, 1, 0, -1); P(h, 6, 0.8, -0.15, 0.52, 0, -1); L.want = drop > 0.1 ? G.loose : G.fist(r); L.spare = drop > 0.1 ? 0 : G.spare(r); }
    else { const r = 0.041; P(h, 0, 0, gy - 0.011 - drop * 0.2, gz + 0.004 - drop * 0.12, 1, -1); P(h, 3, 0, uy, uz, 0, -1); P(h, 6, 0.6, -uz * 0.8, uy * 0.8, 0, -1); L.want = drop > 0.1 ? G.loose : G.fist(r); L.spare = drop > 0.1 ? 0 : G.spare(r); }
    h[9] = 1; L.haste = 15; for (const s of [this.r, this.l]) s.out.set(s.arm.hand); this.draw(dt, NOTHING, NOTHING);
  }
}
