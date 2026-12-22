import * as T from 'three';
import { Builder, M, type BoxOpt, type Fire } from '../gfx/build.js';
import type { View } from '../gfx/view.js';
import type { Solids } from './solids.js';

/** El Umbral: the shooter arena, black ruins floating far above the island. All layout numbers are local to UMBRAL. */
export const UMBRAL = { x: -1250, y: 260, z: 1250 } as const; // centre of the main deck, world metres

export interface Arena {
  meshes: T.Mesh[];
  fires: Fire[];
  spawns: Array<[number, number, number]>;
  hooks: Array<[number, number, number]>;
  gifts: [number, number, number];
  start: [number, number, number, number];
  boss: [number, number, number];
  /** Height of the walkable deck under a point, or null over the void. Pure arithmetic. */
  deck(x: number, z: number): number | null;
  radius: number;
}

type V = [number, number, number];
/** Walkable rectangle in world metres; `y` is the world height of its top. */
interface Rect { x0: number; x1: number; z0: number; z1: number; y: number }

const GROUP = 30000, LIP = 0.01, TAU = Math.PI * 2;
const EMBER: V = [2, 0.62, 0.16], HOT: V = [2, 1.05, 0.28], PLASTER: V = [0.5, 0.42, 0.38];
const FLOOR: V = [0.5, 0.46, 0.44], STONE: V = [0.46, 0.42, 0.4], DARK: V = [0.36, 0.33, 0.32], WOOD: V = [0.4, 0.33, 0.28], CHAR: V = [0.27, 0.23, 0.21], ROCK: V = [0.34, 0.29, 0.28];

export function umbral(view: View, solids: Solids): Arena {
  const b = new Builder(solids, UMBRAL.x, UMBRAL.y, UMBRAL.z, 0, GROUP, 41), rects: Rect[] = [], hooks: V[] = [];
  const rnd = (a: number, c: number) => a + b.r() * (c - a);
  const shade = (t: V, k = 0.16): V => { const j = 1 - k / 2 + b.r() * k; return [t[0] * j, t[1] * j, t[2] * j]; };
  const at = (x: number, y: number, z: number): V => [UMBRAL.x + x, UMBRAL.y + y, UMBRAL.z + z];

  const deck = (x: number, z: number): number | null => {
    let y = -Infinity;
    for (let i = 0; i < rects.length; i++) { const r = rects[i]; if (r.y > y && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) y = r.y; }
    return y === -Infinity ? null : y;
  };

  // ---- basic parts -----------------------------------------------------------------
  /** Box given by its footprint bounds, resting on `y`. */
  const block = (x0: number, x1: number, z0: number, z1: number, y: number, h: number, layer: number, o: BoxOpt = {}) => b.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, h, z1 - z0, layer, { solid: true, ...o });
  /** A walkable slab: solid, registered for `deck`, drawn in tiles so the floor is not one flat colour. */
  const floor = (x0: number, x1: number, z0: number, z1: number, y: number, o: { th?: number; layer?: number; t?: V; tile?: number } = {}) => {
    const th = o.th ?? 1.2, layer = o.layer ?? M.cobble, t = o.t ?? FLOOR, tile = o.tile ?? 6, nx = Math.ceil((x1 - x0) / tile), nz = Math.ceil((z1 - z0) / tile), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
    b.solid((x0 + x1) / 2, y - th, (z0 + z1) / 2, x1 - x0 + LIP * 2, th, z1 - z0 + LIP * 2);
    rects.push({ x0: UMBRAL.x + x0 - LIP, x1: UMBRAL.x + x1 + LIP, z0: UMBRAL.z + z0 - LIP, z1: UMBRAL.z + z1 + LIP, y: UMBRAL.y + y });
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) b.box(x0 + (i + 0.5) * w, y - th, z0 + (k + 0.5) * d, w, th, d, layer, { t: shade(t, 0.3) });
    if (y - th <= 0.4) b.quad([x0, y - th, z0], [x1, y - th, z0], [x1, y - th, z1], [x0, y - th, z1], [0, -1, 0], M.rock, ROCK, [0, 0, x1 - x0, 0, x1 - x0, z1 - z0, 0, z1 - z0]); // Builder.box omits low bottoms
  };
  /** Torn-off land under a deck: stacked, narrowing rock plus a few hanging shards. */
  const under = (x: number, y: number, z: number, r: number, depth: number, shards = 5) => {
    let top = y, rad = r;
    for (const [share, shrink] of [[0.2, 0.78], [0.27, 0.66], [0.25, 0.55], [0.28, 0.12]]) {
      const h = depth * share, low = rad * shrink, ox = rnd(-0.06, 0.06) * r, oz = rnd(-0.06, 0.06) * r;
      b.drum(x + ox, top - h, z + oz, low, rad, h + 0.05, 9, M.rock, { t: shade(ROCK, 0.35), ao: 0.55, cap: false }); top -= h; rad = low * rnd(0.9, 1.04);
    }
    for (let k = 0; k < shards; k++) { const a = (k / shards) * TAU + b.r(), q = r * rnd(0.5, 0.82), h = depth * rnd(0.25, 0.6), w = r * rnd(0.1, 0.24); b.drum(x + Math.cos(a) * q, y - h - 0.6, z + Math.sin(a) * q, 0.05, w, h, 6, M.rock, { t: shade(ROCK, 0.4), ao: 0.7, cap: false }); }
  };
  const crate = (x: number, y: number, z: number, s = 1.2) => { const r = rnd(-0.35, 0.35); b.box(x, y, z, s, s, s, M.wood, { t: shade(WOOD), rot: r, solid: true }); b.in(x, y, z, r, () => { for (const i of [-1, 1]) for (const k of [-1, 1]) b.box((i * s) / 2, 0, (k * s) / 2, 0.1, s + 0.02, 0.1, M.iron); }); };
  const barrel = (x: number, y: number, z: number) => { b.drum(x, y, z, 0.34, 0.44, 0.6, 8, M.wood, { t: shade(WOOD), cap: false }); b.drum(x, y + 0.6, z, 0.44, 0.34, 0.6, 8, M.wood, { t: shade(WOOD) }); for (const h of [0.2, 0.92]) b.drum(x, y + h, z, 0.42, 0.42, 0.07, 8, M.iron, { cap: false }); b.solid(x, y, z, 0.84, 1.2, 0.84, 0, true); };
  const brazier = (x: number, y: number, z: number) => { b.drum(x, y, z, 0.26, 0.12, 0.7, 6, M.iron, { cap: false }); b.drum(x, y + 0.7, z, 0.14, 0.34, 0.34, 8, M.iron); b.solid(x, y, z, 0.66, 1.04, 0.66, 0, true); b.fire(x, y + 1.06, z, 0.7); };
  /** Masonry with a broken crest: the body is solid, the teeth on top are decoration. */
  const ruin = (x0: number, x1: number, z0: number, z1: number, y: number, h: number, layer: number = M.stone, t: V = STONE) => {
    block(x0, x1, z0, z1, y, h, layer, { t: shade(t) });
    const alongX = x1 - x0 >= z1 - z0, L = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / 1.1));
    for (let k = 0; k < n; k++) { const a = (k + 0.5) / n, s = rnd(0.45, 0.95) * (L / n); b.box(alongX ? x0 + a * L : (x0 + x1) / 2, y + h, alongX ? (z0 + z1) / 2 : z0 + a * L, alongX ? s : x1 - x0, rnd(0.06, 0.34), alongX ? z1 - z0 : s, layer, { t: shade(t, 0.3) }); }
    if (h > 2) block(x0 - 0.04, x1 + 0.04, z0 - 0.04, z1 + 0.04, y, 0.35, M.stone, { t: DARK, solid: false });
  };
  const low = (x0: number, x1: number, z0: number, z1: number, y: number, h = 1.2) => ruin(x0, x1, z0, z1, y, h - 0.05);
  /** A thin glowing line on a deck. */
  const crack = (x0: number, z0: number, x1: number, z1: number, y: number, w: number) => b.box((x0 + x1) / 2, y, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 0.05, rnd(0.02, 0.04), w, M.plaster, { t: shade(EMBER, 0.2), rot: Math.atan2(-(z1 - z0), x1 - x0) });
  /** Grows a branching fissure while it stays on the same deck height. Returns the segments spent. */
  const fissure = (x: number, y: number, z: number, a: number, n: number, w: number): number => {
    let used = 0;
    for (let k = 0; k < n; k++) {
      a += rnd(-0.7, 0.7); const l = rnd(0.7, 1.7), nx = x + Math.cos(a) * l, nz = z + Math.sin(a) * l, h = deck(UMBRAL.x + nx, UMBRAL.z + nz);
      if (h === null || Math.abs(h - UMBRAL.y - y) > 0.01) break;
      crack(x, z, nx, nz, y, Math.max(0.06, w - k * 0.014)); used++; x = nx; z = nz;
      if (k === 2 && w > 0.1) used += fissure(x, y, z, a + (b.r() < 0.5 ? -1.1 : 1.1), 3, w - 0.05);
    }
    return used;
  };

  // ---- main deck: stepped octagon, about 46 m across ---------------------------------
  floor(-18, 18, -18, 18, 0, { tile: 6 });
  floor(-23, -18, -12, 12, 0); floor(18, 23, -11, 13, 0); floor(-12, 11, 18, 23, 0); floor(-11, 12, -23, -18, 0);
  under(0, -1.2, 0, 19.5, 19, 11); for (const [x, z] of [[-17, 0], [17, 1], [0, 17], [0, -17]]) under(x, -1.2, z, 6, 9, 3);
  // altar ring around the gifts spot, flush enough to walk over
  for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, c = ((k + 1) / 16) * TAU; crack(Math.cos(a) * 2.6, Math.sin(a) * 2.6, Math.cos(c) * 2.6, Math.sin(c) * 2.6, 0, 0.14); }
  // tall cover: two screens, two tower stumps, two long side walls (both runnable)
  ruin(-12.5, -7.5, 7.4, 8.6, 0, 4); ruin(7.5, 12.5, -8.6, -7.4, 0, 4);
  ruin(7.8, 10.2, 7.8, 10.2, 0, 5); ruin(-10.2, -7.8, -10.2, -7.8, 0, 3.4);
  ruin(-17.5, -16.5, -5, 2.6, 0, 3.3, M.plaster, PLASTER); ruin(16.5, 17.5, -2.6, 5, 0, 3.3);
  // low cover, shoot over and vault
  low(-6.5, -3.5, 3.6, 4.4, 0); low(3.5, 6.5, -4.4, -3.6, 0); low(5.4, 6.2, 2.5, 5.5, 0, 1.3); low(-6.2, -5.4, -5.5, -2.5, 0, 1.3);
  low(-2, 2, -8.4, -7.6, 0, 1.1); low(-2, 2, 6.4, 7.2, 0, 1.1); low(11.5, 14.5, 15.1, 15.9, 0); low(-14.5, -11.5, -15.9, -15.1, 0);
  low(-14, -13.2, -2, 1.5, 0, 1.2); low(13.2, 14, -1.5, 2, 0, 1.2);
  crate(-15, 0, 10, 1.3); crate(15.6, 0, -10.6, 1.3); crate(16.9, 0, -11, 1.1); crate(-20.5, 0, -9, 1.2); barrel(20.5, 0, 9); barrel(21.4, 0, 8.3); barrel(-9.5, 0, 20.5); crate(8.5, 0, -20.5, 1.2);
  for (const [x, z] of [[-17, 16.5], [17, -16.5], [16.5, 17], [-16.5, -17]]) brazier(x, 0, z);
  // fallen beams and a toppled column drum, scattered flat as dressing
  for (const [x, z, a] of [[-19, 9, 0.6], [14, 19.5, -0.4], [18, -8, 1.3], [-3, -21, 0.1]]) b.beam([x, 0.12, z], [x + Math.cos(a) * 2.6, 0.12, z + Math.sin(a) * 2.6], 0.24, M.wood, CHAR);
  // charred cloth on the screens
  for (const [x, y, z, yaw] of [[-10, 3.8, 7.35, Math.PI], [10, 3.8, -7.35, 0], [9, 4.6, 7.75, Math.PI], [-16.45, 3, -1, Math.PI / 2], [16.45, 3, 1, -Math.PI / 2]]) b.in(x, 0, z, yaw, () => { b.flag(0, y, 0, 1.3, 2.4); b.beam([-0.85, y, 0.02], [0.85, y, 0.02], 0.09, M.iron); });

  // ---- west: half a village house (deck +1.6), two bridges -----------------------------
  const HY = 1.6;
  floor(-45, -29, -7, 11, HY, { layer: M.dirt, t: [0.5, 0.44, 0.42] }); under(-37, HY - 1.2, 2, 9, 12, 6);
  for (const [z0, z1] of [[-5, -1.8], [6.8, 10]]) for (let k = 0; k < 4; k++) {
    const x1 = -23 - k * 1.5, y = (k + 1) * 0.4;
    floor(x1 - 1.5, x1, z0, z1, y, { th: 0.8, layer: M.wood, t: WOOD });
    for (const z of [z0 + 0.08, z1 - 0.08]) { b.box(x1 - 0.75, y - 0.8, z, 0.14, 1.7, 0.14, M.wood, { t: CHAR }); if (k < 3) b.beam([x1 - 0.75, y + 0.85, z], [x1 - 2.25, y + 1.25, z], 0.05, M.iron); }
  }
  /** Timber-framed wall of the house, along X in its own frame. */
  const framed = (x: number, z: number, yaw: number, L: number, h: number, windows: number[]) => b.in(x, HY, z, yaw, () => {
    block(-L / 2, L / 2, -0.25, 0.25, 0, 0.7, M.stone, { t: STONE }); block(-L / 2, L / 2, -0.2, 0.2, 0.7, h - 0.7, M.plaster, { t: shade(PLASTER) });
    for (const s of [-1, 1]) {
      for (let k = 0; k <= Math.round(L / 1.5); k++) { const px = -L / 2 + 0.1 + (k * (L - 0.2)) / Math.round(L / 1.5); b.box(px, 0.7, s * 0.22, 0.18, h - 0.7 + rnd(0, 0.6), 0.08, M.wood, { t: CHAR }); }
      for (const y of [0.7, 2.7, h - 0.2]) b.box(0, y, s * 0.23, L, 0.18, 0.08, M.wood, { t: CHAR, along: true });
      b.beam([-L / 2 + 0.2, 0.9, s * 0.23], [-L / 2 + 1.4, 2.7, s * 0.23], 0.09, M.wood, CHAR, 0.15);
    }
    for (const px of windows) for (const s of [-1, 1]) { b.box(px, 1.35, s * 0.24, 0.7, 0.95, 0.04, M.glow, { t: [0.62, 0.5, 0.5] }); b.box(px, 1.35, s * 0.27, 0.06, 0.95, 0.04, M.wood, { t: CHAR }); b.box(px, 1.82, s * 0.27, 0.7, 0.06, 0.04, M.wood, { t: CHAR }); b.box(px, 1.22, s * 0.3, 0.95, 0.12, 0.16, M.wood, { t: WOOD }); }
  });
  framed(-44.5, 2.5, Math.PI / 2, 11, 4.8, [-2.8, 2.2]); framed(-40.6, 8.2, 0, 7.4, 3.8, [-0.8, 1.9]); framed(-42.2, -3.2, 0, 4.2, 2.8, []);
  ruin(-44.3, -43.2, 0.4, 2, HY, 6.4); // chimney
  // torn roof: a few rows of tiles over the back wall and bare rafters reaching into nothing
  b.quad([-45.2, HY + 4.5, -0.5], [-45.2, HY + 4.5, 8.4], [-42.6, HY + 6.1, 7.2], [-42.6, HY + 6.1, 1.4], [-0.52, 0.85, 0], M.tile, [0.42, 0.3, 0.28], [0, 0, 9, 0, 7.8, -3, 2, -3]);
  for (let k = 0; k < 7; k++) { const z = -2.6 + k * 1.75, l = rnd(2.4, 5.2); b.beam([-45.1, HY + 4.6, z], [-45.1 + l, HY + 4.6 + l * 0.6, z + rnd(-0.2, 0.2)], 0.16, M.wood, CHAR); }
  b.beam([-42.6, HY + 6.15, -2.8], [-42.4, HY + 6, 8.6], 0.2, M.wood, CHAR);
  for (const z of [1, 4.5]) b.beam([-44.3, HY + 3, z], [-38 - rnd(0, 2), HY + 2.9, z + rnd(-0.3, 0.3)], 0.22, M.wood, CHAR);
  low(-36, -35.2, 0.5, 3.5, HY); low(-40, -37.6, 3.4, 4.2, HY, 1.1); crate(-31, HY, 2.5); crate(-31.2, HY + 1.2, 2.4, 0.8); barrel(-43.3, HY, 6.8); barrel(-42.3, HY, 7.1);
  b.beam([-39.5, HY + 0.1, -1], [-36.5, HY + 0.1, 0.4], 0.2, M.wood, CHAR);
  brazier(-30.4, HY, 10); brazier(-43.6, HY, -5.8);

  // ---- east: bow of a burnt ship (deck -2), two bridges ---------------------------------
  const SY = -2, BZ = -2.5;
  floor(30, 40, -12, 7, SY, { layer: M.wood, t: WOOD, tile: 3.2 }); floor(40, 44, -9, 4, SY, { layer: M.wood, t: WOOD, tile: 3.2 }); floor(44, 48, -6, 1, SY, { layer: M.wood, t: WOOD, tile: 3.2 });
  for (const [z0, z1] of [[-10, -6.6], [2.6, 6]]) for (let k = 0; k < 5; k++) {
    const x0 = 23 + k * 1.4, y = -(k + 1) * 0.4;
    floor(x0, x0 + 1.4, z0, z1, y, { th: 0.8, layer: M.wood, t: CHAR });
    for (const z of [z0 + 0.08, z1 - 0.08]) b.box(x0 + 0.7, y - 0.8, z, 0.14, 1.7, 0.14, M.wood, { t: CHAR });
  }
  // hull: strakes from the deck outline down to a keel, both sides
  const OUT: Array<[number, number]> = [[30, 9.6], [36, 10], [40, 9.2], [44, 6.6], [48, 3.6], [52, 0]];
  const hull = (i: number, q: number, s: number): V => { const [x, w] = OUT[i], v = q / 4, keel = SY - 6 + Math.max(0, i - 2) * 1.5; return [x - v * (i > 2 ? (i - 2) * 0.9 : 0), SY - 0.05 - (SY - 0.05 - keel) * v, BZ + s * w * (1 - v * v * 0.85)]; };
  for (let i = 0; i < OUT.length - 1; i++) for (let q = 0; q < 4; q++) for (const s of [-1, 1]) b.quad(hull(i, q, s), hull(i + 1, q, s), hull(i + 1, q + 1, s), hull(i, q + 1, s), [0, -0.45, s * 0.9], M.wood, shade(q % 2 ? CHAR : WOOD, 0.3), [i * 4, q * 0.9, i * 4 + 4, q * 0.9, i * 4 + 4, q * 0.9 + 0.9, i * 4, q * 0.9 + 0.9]);
  for (let i = 0; i < OUT.length - 1; i++) for (const s of [-1, 1]) for (const q of [0, 2, 4]) b.beam(hull(i, q, s), hull(i + 1, q, s), q ? 0.18 : 0.3, M.wood, CHAR);
  b.beam([50.4, SY - 1.8, BZ], [52.4, SY + 3.4, BZ], 0.55, M.wood, CHAR); b.beam([51.6, SY + 1.6, BZ], [58.5, SY + 4, BZ], 0.28, M.wood, CHAR);
  for (let k = 0; k < 9; k++) { const z = -11.4 + k * 2.1; b.beam([30.1, SY - 0.6, z], [30 - rnd(0.6, 2.4), SY - rnd(1.6, 4.5), z + rnd(-0.5, 0.5)], rnd(0.14, 0.32), M.wood, CHAR, 0.12); }
  under(37.5, SY - 1.3, BZ, 6.5, 11, 4);
  // gunwales
  for (const z of [-11.8, 6.8]) { low(31.5, 34.5, z - 0.2, z + 0.2, SY, 1.1); low(36, 40, z - 0.2, z + 0.2, SY, 1.1); }
  low(40.2, 43.8, -8.9, -8.5, SY, 1.1); low(40.2, 43.8, 3.5, 3.9, SY, 1.1); low(44.2, 47, -5.9, -5.5, SY, 1.1); low(44.2, 47, 0.5, 0.9, SY, 1.1);
  // mast stump with yard and torn sail, plus the upper mast hanging over the void
  b.drum(37.5, SY, BZ, 0.55, 0.42, 9.5, 8, M.wood, { t: CHAR }); b.solid(37.5, SY, BZ, 1.1, 9.5, 1.1, 0, true);
  b.beam([37.5, SY + 8.2, BZ - 5], [37.5, SY + 7.4, BZ + 5], 0.24, M.wood, CHAR);
  b.in(37.75, 0, BZ, Math.PI / 2, () => { for (const [x, h] of [[-3.6, 3.4], [-1.4, 4.6], [1.2, 2.6], [3.4, 3.8]]) b.flag(x, SY + 7.6, 0, 2, h, 1, M.cloth); });
  b.beam([37.5, SY + 9.3, BZ], [45, SY + 5, BZ - 10.5], 0.4, M.wood, CHAR); b.beam([43, SY + 6.2, BZ - 12], [46.5, SY + 4.2, BZ - 6.5], 0.18, M.wood, CHAR);
  b.in(44, 0, BZ - 9.2, 0.62, () => b.flag(0, SY + 5.4, 0, 1.6, 3));
  for (const s of [-1, 1]) b.beam([37.5, SY + 9, BZ], [38, SY + 1, BZ + s * 9.2], 0.05, M.cloth, CHAR);
  ruin(33, 34, -4.5, -0.5, SY, 3.2, M.wood, WOOD); // cabin bulkhead
  block(40.5, 42.5, -4.8, -3.4, SY, 1.15, M.wood, { t: CHAR }); barrel(39, SY, 2.8); barrel(39.9, SY, 2.4); crate(32, SY, 0.8); crate(41.5, SY, 0.4, 1.1);
  brazier(31, SY, -4.5); brazier(46.6, SY, BZ);

  // ---- north: fragment of a throne hall (deck +4.4), reached by jumps, walls or hooks --------
  const TY = 4.4;
  floor(-9, 11, 31, 47, TY, { layer: M.stone, t: [0.52, 0.46, 0.44], tile: 4 }); under(1, TY - 1.2, 39, 9.5, 14, 6);
  floor(-4, 6, 41, 47, TY + 0.4, { th: 0.4, layer: M.stone, t: STONE }); floor(-3, 5, 42.2, 47, TY + 0.8, { th: 0.4, layer: M.stone, t: STONE }); floor(-2, 4, 43.4, 47, TY + 1.2, { th: 0.4, layer: M.stone, t: STONE });
  for (const [x, z, h] of [[-6, 34, 6], [8, 34, 2.8], [-6, 38.5, 6], [8, 38.5, 6], [-6, 43, 2.6], [8, 43, 6]]) {
    block(x - 0.8, x + 0.8, z - 0.8, z + 0.8, TY, 0.3, M.stone, { t: DARK, solid: false });
    b.drum(x, TY + 0.3, z, 0.58, 0.48, h - 0.3, 10, M.stone, { t: shade(STONE) }); b.solid(x, TY, z, 1.16, h, 1.16, 0, true);
    if (h > 5) b.box(x, TY + h, z, 1.4, 0.4, 1.4, M.stone, { t: DARK }); else b.drum(x, TY + h, z, 0.45, 0.06, rnd(0.3, 0.7), 5, M.stone, { t: STONE });
  }
  b.beam([-6, TY + 6.6, 34], [-6, TY + 6.6, 38.5], 0.6, M.stone, STONE, 0.45); b.beam([8, TY + 6.6, 38.5], [8, TY + 6.6, 43], 0.6, M.stone, STONE, 0.45);
  for (const [x, z] of [[-6, 36.2], [8, 40.7]]) b.in(x, 0, z, Math.PI / 2, () => { b.flag(0, TY + 6.3, 0, 1.6, 3); });
  // the throne
  block(0.2, 1.8, 45.2, 46.2, TY + 1.2, 0.7, M.stone, { t: DARK }); block(0.2, 1.8, 45.9, 46.3, TY + 1.9, 2, M.stone, { t: DARK });
  for (const x of [0.3, 1.7]) { b.box(x, TY + 1.9, 45.6, 0.22, 0.5, 0.8, M.iron); b.drum(x, TY + 3.9, 46.1, 0.18, 0.02, 0.7, 4, M.iron); }
  // broken stained window: stone jambs, iron tracery, a few panes still lit
  for (const [x, h] of [[-2.6, 7.4], [4.6, 5.6]]) ruin(x - 0.45, x + 0.45, 46.2, 47, TY, h);
  b.beam([-2.6, TY + 7.3, 46.6], [1, TY + 9.6, 46.6], 0.4, M.stone, STONE); b.beam([1, TY + 9.6, 46.6], [3, TY + 8.4, 46.6], 0.4, M.stone, STONE);
  for (const x of [-1.2, 0.3, 1.8, 3.2]) b.beam([x, TY + 3.6, 46.65], [x, TY + (x > 2 ? 6 : 8), 46.65], 0.09, M.iron);
  for (const y of [3.6, 5.4, 7.1]) b.beam([-2.2, TY + y, 46.65], [y > 6 ? 2 : 4.2, TY + y, 46.65], 0.09, M.iron);
  for (const [x, y] of [[-1.9, 3.7], [-0.45, 5.5], [1.05, 3.7], [2.5, 3.7], [-1.9, 5.5], [1.05, 7.2]]) b.box(x, TY + y, 46.7, 1.3, 1.55, 0.05, M.glow, { t: [rnd(0.6, 1.6), rnd(0.2, 0.7), rnd(0.2, 0.9)] });
  for (const [x, y, z] of [[2.5, 5.6, 46.6], [-0.4, 7.4, 46.6]]) b.beam([x, TY + y, z], [x + 0.9, TY + y + 1, z], 0.07, M.plaster, HOT);
  low(-2.5, 0, 36.6, 37.4, TY); low(2.5, 5, 36.6, 37.4, TY); low(-8.4, -7.2, 40, 40.8, TY, 1.1);
  b.drum(3.4, TY + 0.42, 33.2, 0.45, 0.45, 0.5, 8, M.stone, { t: STONE }); b.beam([2, TY + 0.4, 32.4], [4.6, TY + 0.4, 33], 0.8, M.stone, STONE);
  brazier(-3.2, TY + 0.4, 41.8); brazier(5.2, TY + 0.4, 41.8);

  // ---- south: crooked watch tower (deck +6, lookout +12.6), the highest point --------------
  const WY = 6, TOP = WY + 6.6;
  floor(-10, 6, -47, -31, WY, { layer: M.cobble, tile: 4 }); under(-2, WY - 1.2, -39, 8.5, 15, 6);
  b.solid(-4, WY, -41, 4.8, TOP - WY - 0.4, 4.8);
  for (let k = 0; k < 4; k++) { const h = (TOP - WY - 0.4) / 4, lean = [0, 0.12, 0.2, 0.08][k]; b.box(-4 - lean, WY + k * h, -41 + lean, 4.9, h + 0.02, 4.9, M.stone, { t: shade(STONE, 0.3), rot: [0, 0.05, -0.04, 0.02][k] }); b.box(-4 - lean, WY + (k + 1) * h - 0.18, -41 + lean, 5.15, 0.18, 5.15, M.stone, { t: DARK, rot: [0, 0.05, -0.04, 0.02][k] }); }
  for (const [y, x] of [[2, -5], [4.2, -3]]) b.box(x, WY + y, -38.45, 0.2, 1.1, 0.12, M.plaster, { t: HOT });
  block(-7, -1.5, -43.5, -36.6, TOP - 0.4, 0.4, M.stone, { t: STONE }); // lookout floor, juts towards the arena
  for (const x of [-6, -4, -2.4]) b.beam([x, TOP - 1.9, -38.6], [x, TOP - 0.45, -36.8], 0.24, M.wood, CHAR);
  block(-7, -1.5, -36.9, -36.6, TOP, 0.9, M.stone, { t: DARK }); block(-7, -6.7, -43.5, -36.9, TOP, 0.9, M.stone, { t: DARK }); block(-6.7, -4.5, -43.5, -43.2, TOP, 0.9, M.stone, { t: DARK });
  for (const [x, z, h] of [[-6.8, -43.3, 3.4], [-6.8, -36.8, 2.4], [-1.7, -36.8, 1.7]]) b.box(x, TOP, z, 0.34, h, 0.34, M.wood, { t: CHAR });
  b.beam([-6.8, TOP + 3.3, -43.3], [-6.8, TOP + 2.35, -36.8], 0.2, M.wood, CHAR); b.beam([-6.8, TOP + 3.3, -43.3], [-2.6, TOP + 4.1, -41.5], 0.2, M.wood, CHAR);
  b.quad([-7.6, TOP + 2.5, -44], [-7.6, TOP + 2.1, -37.6], [-4.4, TOP + 4.1, -39], [-4.4, TOP + 4.3, -43], [-0.5, 0.86, 0], M.tile, [0.4, 0.3, 0.3], [0, 0, 6.4, 0, 5, -3.6, 1, -3.6]);
  b.in(-4, 0, -36.55, 0, () => b.flag(0, TOP + 0.5, 0, 1.6, 3.6));
  // rubble steps up the east face: two mantles of 2.2 m and a last one onto the lookout
  ruin(-1.5, 0.3, -43.5, -41, WY, 2.2); ruin(-1.5, 0.3, -41, -38.5, WY, 4.4);
  low(1.6, 4.4, -37.4, -36.6, WY); low(-9.4, -8.6, -40.5, -37.5, WY); ruin(3.6, 4.6, -44, -40, WY, 3);
  crate(-6.5, WY, -33, 1.2); barrel(0.5, WY, -45.6);
  brazier(5, WY, -32); brazier(-9, WY, -46);

  // ---- wall-run slabs on narrow rocks, chained around the outer ring ----------------------
  /** x, z, base height, length, height, direction towards the next island (dx, dz). */
  const SLABS: Array<[number, number, number, number, number, number, number]> = [
    [28.4, 14.9, -1, 11, 6, -25, 26], [18, 25.7, 1.5, 11, 6.5, -25, 26], [-27.8, 18.3, 0, 11, 6, 27, 24], [-16.6, 28.3, 2, 10, 6, 27, 24],
    [15, -29, 3, 11, 6.5, 28, 25], [26.2, -19, -1, 10, 6, 28, 25], [-18.5, -27.2, 2.5, 12, 7, -26, 30], [-29, -15.1, 0, 11, 6, -26, 30]];
  SLABS.forEach(([x, z, y, L, h, dx, dz], i) => b.in(x, y, z, Math.atan2(-dz, dx), () => {
    block(-L / 2, L / 2, -0.5, 0.5, 0, h, i % 2 ? M.plaster : M.stone, { t: i % 2 ? shade(PLASTER) : shade(STONE) });
    block(-L / 2 - 0.1, L / 2 + 0.1, -0.56, 0.56, 0, 0.45, M.stone, { t: DARK, solid: false });
    for (let k = 0; k < L; k += 1.2) b.box(-L / 2 + k + 0.6, h, 0, rnd(0.5, 1.1), rnd(0.06, 0.4), 1, M.stone, { t: shade(DARK, 0.3) });
    for (const s of [-1, 1]) {
      for (const e of [-L / 2 + 0.2, L / 2 - 0.2]) b.box(e, 0, s * 0.53, 0.26, h, 0.08, M.wood, { t: CHAR });
      let px = rnd(-L / 3, L / 3), py = 0.5; // a vein of ember climbing each face
      for (let k = 0; k < 4; k++) { const nx = Math.max(-L / 2 + 0.5, Math.min(L / 2 - 0.5, px + rnd(-1.1, 1.1))), ny = py + rnd(0.7, (h - 1) / 3.2); b.beam([px, py, s * 0.515], [nx, ny, s * 0.515], 0.08, M.plaster, EMBER, 0.03); if (k === 1) b.beam([nx, ny, s * 0.515], [nx + rnd(0.6, 1.3), ny + rnd(0.2, 0.9), s * 0.515], 0.06, M.plaster, EMBER, 0.03); px = nx; py = ny; }
    }
    if (i % 3 === 0) for (const s of [-1, 1]) b.flag(L * 0.22 * s, h - 0.5, s * 0.6, 1.3, 2.6, s);
    for (const s of [-1, 1]) b.drum(s * L * 0.27, -rnd(3.5, 6), 0, 0.1, rnd(1.1, 1.6), 1, 6, M.rock, { t: ROCK, cap: false });
    for (let k = -1; k <= 1; k++) { const d = rnd(2.2, 4.5) + (k ? 0 : 2); b.drum(k * L * 0.3, -d, 0, 0.15, L * 0.17, d + 0.02, 7, M.rock, { t: shade(ROCK, 0.35), ao: 0.6, cap: false }); }
  }));

  // ---- stepping platforms -----------------------------------------------------------------
  /** x, z, top, size */
  const PADS: Array<[number, number, number, number]> = [
    [-6, 27.5, 2, 4], [7.5, 27, 2.4, 3.5], [3.5, -26.5, 2.2, 3.5], [10, -37.5, 4.2, 4], [-8.5, -26.5, 3, 3.5], [27.5, 26, 7, 4],
    [-33, 27, -1, 4.5], [-31, -27, 5, 4], [33, -28, -1.2, 4.5], [-44, -18, 4, 5], [42, 19, 1, 5], [-21, 39, 6.4, 3.5]];
  for (const [x, z, y, s] of PADS) {
    floor(x - s / 2, x + s / 2, z - s / 2, z + s / 2, y, { th: 0.6, layer: M.stone, t: STONE, tile: 2.5 }); under(x, y - 0.6, z, s * 0.46, s * 1.3, 2);
    for (const [i, k] of [[-1, -1], [1, 1]]) b.box(x + i * (s / 2 - 0.1), y - 0.75, z + k * (s / 2 - 0.1), 0.34, 0.8, 0.34, M.wood, { t: CHAR });
  }

  // ---- hanging lanterns to hook onto ------------------------------------------------------
  const HOOKS: V[] = [[-13, 11, 12], [13, 12, 13], [12, 10, -13], [-13, 13, -12], [-37, HY + 12, 2], [38, SY + 13, 5], [1, TY + 12, 37], [-1, WY + 15, -37], [27, 18, 27], [-27, 13, 27], [-27, 15, -27], [27, 12, -27]];
  for (const [x, y, z] of HOOKS) {
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, c = ((k + 1) / 8) * TAU; b.beam([x + Math.cos(a) * 0.55, y + Math.sin(a) * 0.55, z], [x + Math.cos(c) * 0.55, y + Math.sin(c) * 0.55, z], 0.13, M.iron); b.beam([x, y + Math.sin(a) * 0.55, z + Math.cos(a) * 0.55], [x, y + Math.sin(c) * 0.55, z + Math.cos(c) * 0.55], 0.1, M.iron); }
    b.box(x, y - 0.22, z, 0.3, 0.44, 0.3, M.plaster, { t: HOT, rot: 0.78 }); b.beam([x, y + 0.55, z], [x, y + 4.6, z], 0.08, M.iron);
    b.drum(x, y + 4.5, z, 0.3, 1.1, 0.7, 6, M.rock, { t: ROCK, cap: false }); b.drum(x, y + 5.2, z, 1.1, 0.2, 0.8, 6, M.rock, { t: ROCK });
    b.solid(x, y - 0.55, z, 1.1, 1.1, 1.1, 0, true); b.fire(x, y - 0.05, z, 0.45); hooks.push(at(x, y, z));
  }

  // ---- drifting debris far out, for depth --------------------------------------------------
  for (let k = 0; k < 34; k++) {
    const a = (k / 34) * TAU + rnd(-0.08, 0.08), d = rnd(62, 118), x = Math.cos(a) * d, z = Math.sin(a) * d, y = rnd(-28, 26), r = rnd(1.2, 4.6);
    b.drum(x, y, z, r, r * rnd(0.4, 0.8), r * rnd(0.3, 0.9), 7, M.rock, { t: shade(ROCK, 0.5) }); b.drum(x + rnd(-0.4, 0.4), y - r * 1.4, z, 0.1, r, r * 1.4, 7, M.rock, { t: shade(ROCK, 0.5), ao: 0.6, cap: false });
    if (k % 3 === 0) b.beam([x - r, y + r, z + rnd(-3, 3)], [x + rnd(1, 5), y + r + rnd(-3, 5), z + rnd(-3, 3)], rnd(0.25, 0.6), M.wood, CHAR);
    if (k % 5 === 0) b.box(x, y + r * 0.5, z, rnd(2, 5), rnd(2, 6), 0.6, M.plaster, { t: PLASTER, rot: rnd(0, 3) });
  }

  // ---- ember fissures over the floors -------------------------------------------------------
  /** x, deck height, z, heading */
  const ROOTS: Array<[number, number, number, number]> = [
    [-3, 0, 2, 2.4], [3, 0, -1, -0.5], [1, 0, 3, 1.2], [-2, 0, -3, -2], [-12, 0, 14, -0.4], [13, 0, -14, 2.6], [-20, 0, 5, -1], [19, 0, 8, 3.6], [2, 0, 19, -2.2], [-4, 0, -19, 0.8],
    [12, 0, 4, 0.3], [-11, 0, -4, 3.3], [-33, HY, 4, 2.8], [-38, HY, -5, 0.2], [35, SY, -7, 0.4], [36, SY, 4, -0.6], [1, TY, 33, 1.5], [-3, TY, 40, -2.4], [2, WY, -34, 3.4], [-8, WY, -34, -1.3]];
  let veins = 0;
  for (const [x, y, z, a] of ROOTS) { if (veins < 165) veins += fissure(x, y, z, a, 6, 0.16); if (veins < 165) veins += fissure(x, y, z, a + Math.PI + rnd(-0.6, 0.6), 4, 0.13); }

  const spawn = (y: number, list: Array<[number, number]>) => list.map(([x, z]) => at(x, y, z));
  const spawns = [
    ...spawn(0, [[-15, 14.5], [16, 12], [-6, 19.5], [6, 20], [-20, 5], [-20, -3], [20.5, -4], [20, 3], [-16, -13], [14.5, -15.5], [-6, -20], [4, -20], [-6, 12], [6, -11]]),
    ...spawn(HY, [[-33, 0], [-40, 1], [-33, -5], [-38, 6], [-34, 6.5]]), ...spawn(SY, [[35.5, -8], [35, 3], [43, -1], [45, -2.5]]),
    ...spawn(TY, [[-3, 34], [6, 34.5], [1, 39.5], [-3, 39]]), ...spawn(WY, [[2.5, -34], [-6, -35], [3, -45.5], [-8, -43]])];
  const radius = Math.ceil(Math.max(...rects.map((r) => Math.hypot(Math.max(Math.abs(r.x0 - UMBRAL.x), Math.abs(r.x1 - UMBRAL.x)), Math.max(Math.abs(r.z0 - UMBRAL.z), Math.abs(r.z1 - UMBRAL.z))))));
  const mesh = b.mesh(view, { value: new T.Vector3(0.5, 0.06, 0.03) });
  return { meshes: [mesh], fires: b.fires, spawns, hooks, gifts: at(0, 0, 0), start: [...at(0, 0, -14), 0], boss: at(0, 0, 12), deck, radius };
}
