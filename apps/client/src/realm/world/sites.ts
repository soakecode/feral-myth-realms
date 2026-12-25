import { Builder, M, type Hole } from '../gfx/build.js';
import { house } from './house.js';
import { gateRoom, keep, mapTable, tower, type TowerDoor } from './keep.js';
import { HOMES } from './layout.js';
import { barrel, cart, crate, log, rails, stall, well, wheel, woodpile } from './props.js';
import { lantern, Plan, Ring, rug, stock, thing, wall, hurry } from './rooms.js';

type V = [number, number, number];
export interface Spots {
  /** x, z, yaw, quality and, off the ground, height: local to the place. */
  chests: Array<[x: number, z: number, yaw: number, tier: number, y?: number]>;
  /** Sentries standing on platforms: x, y, z, yaw. */
  posts: Array<[number, number, number, number]>;
  /** Free lots for the owner's buildings. */
  plots: Array<[number, number, number]>;
  /** Where the holding's leader waits. */
  chief: [number, number];
}
const TAU = Math.PI * 2;

// ---- parts -------------------------------------------------------------------------
export function campfire(b: Builder, x: number, z: number) {
  const g = b.ground(x, z); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, s = 0.24 + b.r() * 0.12; b.box(x + Math.cos(a) * 0.75, g - 0.06, z + Math.sin(a) * 0.75, s, 0.22 + b.r() * 0.1, s, M.rock, { rot: a + b.r() }); }
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.3; b.beam([x + Math.cos(a) * 0.6, g + 0.05, z + Math.sin(a) * 0.6], [x - Math.cos(a) * 0.08, g + 0.5, z - Math.sin(a) * 0.08], 0.13, M.bark, 0.5); }
  b.fire(x, g + 0.18, z, 1); b.solid(x, g - 0.2, z, 1.6, 0.95, 1.6, 0, true);
  for (const a of [0.6, 2.7, 4.6]) { b.beam([x + Math.cos(a) * 2 - Math.sin(a) * 0.8, g + 0.2, z + Math.sin(a) * 2 + Math.cos(a) * 0.8], [x + Math.cos(a) * 2 + Math.sin(a) * 0.8, g + 0.2, z + Math.sin(a) * 2 - Math.cos(a) * 0.8], 0.38, M.bark);
    const sx = x + Math.cos(a) * 2, sz = z + Math.sin(a) * 2, h = b.ground(sx, sz); b.solid(sx, h - 0.3, sz, 0.34, 0.68, 1.7, -a); for (const q of [-0.42, 0.42]) b.perch('seat', sx - Math.sin(a) * q, h + 0.4, sz + Math.cos(a) * q, Math.atan2(x - sx, z - sz)); }
  for (const a of [1.65, 3.7, 5.6]) b.perch('stand', x + Math.cos(a) * 1.9, b.ground(x + Math.cos(a) * 1.9, z + Math.sin(a) * 1.9), z + Math.sin(a) * 1.9, Math.atan2(-Math.cos(a), -Math.sin(a)));
}
export function torch(b: Builder, x: number, z: number, h = 2.1) { const g = b.ground(x, z); b.box(x, g - 0.3, z, 0.12, h + 0.3, 0.12, M.wood, { t: 0.6 }); b.drum(x, g + h, z, 0.1, 0.2, 0.26, 6, M.iron); b.fire(x, g + h + 0.24, z, 0.42); b.solid(x, g - 0.3, z, 0.18, h + 0.7, 0.18, 0, true, true); }
function wallTorch(b: Builder, x: number, y: number, z: number) { b.beam([x, y - 0.35, z], [x, y, z + 0.34], 0.07, M.iron); b.drum(x, y, z + 0.36, 0.08, 0.16, 0.2, 6, M.iron); b.fire(x, y + 0.2, z + 0.36, 0.4); }
/** Bell of cloth over a ridge pole, open at the front, with cots along the sides. */
export function tent(b: Builder, w = 4.2, l = 4.8, h = 2.9, name = 'Tienda', gear = 'coffer') {
  const W = w / 2, L = l / 2, sl = Math.hypot(W, h), N = h / sl, K = W / sl, sag = (v: number) => W * (1 - v) - Math.sin(v * Math.PI) * 0.13; const n0 = b.r() < 0.5;
  for (const s of [-1, 1]) {
    b.skin((u, v) => [s * sag(v / h), v, u], () => [N * s, K, 0], [-L, 0, L], [0, h * 0.25, h * 0.5, h * 0.75, h], [], M.cloth, 1.12, { bent: true, ao: (v) => 0.6 + Math.min(1, v / h * 2) * 0.4 }); for (const z of [-L, L]) b.beam([(W + 0.05) * s, 0, z], [-0.1 * s, h + 0.18, z], 0.08, M.wood);
    b.quad([W * s, 0, L], [W * 0.62 * s, 0, L + 0.24], [0, h, L], [0, h, L], [0, 0, 1], M.cloth, 1.05, [0, 0, 0.8, 0, W, -h, W, -h], [0.6, 0.6, 1, 1]); for (const z of [-L * 0.7, 0, L * 0.7]) b.beam([(W - 0.1) * s, 0.35, z], [(W + 0.9) * s, 0, z], 0.025, M.cloth, 0.7);
    b.solid(s * (W - 0.35), 0, 0, 0.7, 1.1, l); b.solid(s * (W - 0.88), 1.1, 0, 0.6, 0.9, l); b.solid(s * W * 0.8, 0, L, W * 0.38, 1.5, 0.16);
  }
  b.quad([-W, 0, -L], [W, 0, -L], [0, h, -L], [0, h, -L], [0, 0, -1], M.cloth, 1, [0, 0, w, 0, W, -h, W, -h], [0.6, 0.6, 1, 1]); b.solid(0, 0, -L, w, h * 0.8, 0.16); b.beam([0, h + 0.02, -L - 0.3], [0, h + 0.02, L + 0.4], 0.1, M.wood); b.plot(0, 0, w + 0.3, l + 0.3);
  const P = new Plan(b, 'tent', W, L, 0, h, (n, p) => { n.box(0, 0.015, 0, w * 0.86, 0.02, l * 0.92, M.cloth, { t: 0.62 }); for (const s of [-1, 1]) if (s > 0 || n0) n.in(s * 1.22, 0.03, -L + 0.25, 0, () => cot(n, p)); if (!n0) n.in(-W + 0.85, 0.03, -0.6, Math.PI / 2, () => stockOne(n, p, gear)); n.in(0, 0.03, -L + 0.3, 0, () => stockOne(n, p, 'coffer')); lantern(n, 0, h - 0.05, 0.3, 0.35); n.in(0, 0.03, 0.4, 0, () => rug(n, 1, 1.7)); });
  P.open = true; P.name = name; P.storeys = [{ y: b.here().y }]; P.gap(b, 0, 0, L, 1.6); return P;
}
/** The leader's tent: a ring of cloth under a cone, with a table for the maps. */
export function pavilion(b: Builder, r = 3.6, name = 'Pabellón de mando') {
  const g = 0.95 / r, N = 16, us = Array.from({ length: N + 1 }, (_, k) => (g + (k / N) * (TAU - g * 2)) * r); b.skin((a, v) => [Math.sin(a / r) * r, v, Math.cos(a / r) * r], (a) => [Math.sin(a / r), 0, Math.cos(a / r)], us, [0, 2.3], [], M.cloth, 1.18, { bent: true, ao: (v) => 0.7 + v * 0.13 });
  b.drum(0, 2.3, 0, r + 0.35, 0.12, 2.3, 16, M.cloth, { t: 1.25 }); b.drum(0, 1.95, 0, r + 0.37, r + 0.36, 0.4, 16, M.banner, { cap: false }); b.box(0, 0, 0, 0.14, 6.4, 0.14, M.wood, { solid: true }); b.flag(0.5, 6.3, 0, 0.95, 0.8);
  for (const s of [-1, 1]) { const x = Math.sin(g) * r, z = Math.cos(g) * r; b.quad([x * s, 0, z], [(x + 0.62) * s, 0, z + 0.55], [(x + 0.4) * s, 2.3, z + 0.3], [x * s, 2.3, z], [s * -0.6, 0, 0.8], M.cloth, 1.05, [0, 0, 0.8, 0, 0.8, -2.3, 0, -2.3], [0.6, 0.6, 1, 1]); b.box(x * s, 0, z, 0.1, 2.4, 0.1, M.wood); }
  for (let k = 0; k < 12; k++) { const q = (TAU - g * 2) / 12, a = g + (k + 0.5) * q; b.solid(Math.sin(a) * r, -0.5, Math.cos(a) * r, 2 * r * Math.tan(q / 2) + 0.1, 3, 0.18, a); } for (let k = 0; k < 14; k++) { const a = ((k + 0.5) / 14) * TAU; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > g + 0.15) b.beam([Math.sin(a) * (r + 0.35), 2.3, Math.cos(a) * (r + 0.35)], [Math.sin(a) * (r + 1.7), 0, Math.cos(a) * (r + 1.7)], 0.035, M.cloth, 0.7); }
  const P = new Plan(b, 'pavilion', r, 0, 0, 4.4, (n, p) => { n.drum(0, -0.06, 0, r - 0.1, r - 0.1, 0.08, 16, M.cloth, { t: [0.62, 0.4, 0.34] }); const R = new Ring(n, p, 0.02, r - 0.05); R.block(0, g + 0.2); n.in(0, 0.02, -r * 0.33, 0, () => n.in(0, 0, 0, 0, () => mapTable(n, p, r > 3.2 ? 0.8 : 0.62))); R.block(Math.PI, 0.5); hurry(stock(R, n, p, r > 3.2 ? 'cot rack coffer armour desk barrels' : 'cot coffer rack barrels')); lantern(n, 0.5, 3.3, 0.5, 0.6); });
  P.open = true; P.name = name; P.storeys = [{ y: b.here().y }]; b.plot(0, 0, (r + 0.2) * 2, (r + 0.2) * 2, true); P.gap(b, 0, 0, r, 1.7); return P;
}
const cot = (n: Builder, p: Plan) => stockOne(n, p, 'cot'), stockOne = (n: Builder, p: Plan, k: string) => hurry(stock({ put: (_w, _d, _t, draw) => (draw(), true), mid: (_w, _d, draw) => (draw(), true) }, n, p, k));
export function palisade(b: Builder, pts: Array<[number, number]>, gaps: number[] = [], h = 3.3) {
  for (let i = 0; i < pts.length - 1; i++) {
    if (gaps.includes(i)) continue; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.34), yaw = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, g = b.ground(x, z), H = h + (b.r() - 0.5) * 0.4, r = 0.155 + b.r() * 0.03, c = 0.8 + b.r() * 0.35; b.drum(x, g - 0.5, z, r, r, H + 0.5, 5, M.bark, { t: c, cap: false }); b.drum(x, g + H, z, r, 0.015, 0.4, 5, M.wood, { t: 1.5 * c, cap: false }); }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, g = b.ground(mx, mz); b.solid(mx, g - 2, mz, 0.5, h + 2.4, L + 0.3, yaw);
    b.beam([ax, b.ground(ax, az) + h * 0.72, az], [bx, b.ground(bx, bz) + h * 0.72, bz], 0.16, M.wood);
  }
}
/** Watchtower: a frame of timber with stairs that climb inside it and a post for an archer. */
export function woodTower(b: Builder, h = 6.8) {
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { b.beam([i * 1.85, -0.6, j * 1.85], [i * 1.5, h + 2.5, j * 1.5], 0.26, M.wood, 0.8); b.solid(i * 1.75, -0.5, j * 1.75, 0.34, h + 0.5, 0.34); }
  for (const y of [0.4, h * 0.5]) for (let s = 0; s < 4; s++) if (s || y > 1) b.in(0, 0, 0, (s * Math.PI) / 2, () => { const a = 1.85 - (y / h) * 0.3, c = 1.85 - ((y + h * 0.42) / h) * 0.3; b.beam([-a, y, a], [c, y + h * 0.42, c], 0.12, M.wood, 0.7); b.beam([a, y, a], [-c, y + h * 0.42, c], 0.12, M.wood, 0.7); if (y < 1) b.solid(0, -0.5, 1.75, 3.4, 1.7, 0.14, 0, false, true); });
  // stairs: up one side, a corner, up the next; they come out on the right of the deck
  const run = 0.25, half = 1.05, wide = 0.68, side = 2 * (half - wide / 2), per = Math.round(side / run), turn = per + 1, n = Math.round((h + 0.16) / 0.215), rise = (h + 0.16) / n, at = (k: number): [number, number, number] => { const m = ((k % (turn * 4)) + turn * 4) % (turn * 4), s = Math.floor(m / turn), q = m % turn, u = q === per ? half : -half + wide / 2 + (q + 0.5) * run, v = half; return s === 0 ? [v, -u, 0] : s === 1 ? [-u, -v, 1] : s === 2 ? [-v, u, 0] : [u, v, 1]; }, off = turn * 4 * 9 + per - 1 - (n - 1);
  for (let k = 0; k < n; k++) { const [x, z, s] = at(k + off), y = (k + 1) * rise, corner = (k + off) % turn === per, w = corner ? wide : s ? run + 0.03 : wide, d = corner ? wide : s ? wide : run + 0.03; b.box(x, y - 0.06, z, w, 0.06, d, M.wood, { t: 1.05 }); b.solid(x, y - 0.2, z, w + 0.02, 0.2, d + 0.02); if (corner) b.beam([x, y - 0.06, z], [x * 1.5, y - 0.4, z * 1.5], 0.1, M.wood, 0.7); }
  for (let k = 2; k < n - 2; k += 2) { const [x, z] = at(k + off), [u, v] = at(k + 2 + off), y = (k + 1) * rise + 0.85, f = 0.66; b.beam([x * f, y, z * f], [u * f, y + rise * 2, v * f], 0.05, M.wood, 0.8); b.box(x * f, y - 0.85, z * f, 0.045, 0.85, 0.045, M.wood, { t: 0.7 }); }
  const x0 = half - wide / 2 - 0.02, x1 = half + wide / 2 + 0.03, z0 = -half + 0.3 - 0.75, z1 = 1.15; b.skin((u, v) => [u, h + 0.16, v], () => [0, 1, 0], [-1.85, 1.85], [-1.85, 1.85], [{ x: (x0 + x1) / 2, y: z0 + 0.75, w: x1 - x0, h: z1 - z0 - 0.75 }], M.wood, 1, { uv: (u, v) => [v, u] }); b.skin((u, v) => [u, h, v], () => [0, -1, 0], [-1.85, 1.85], [-1.85, 1.85], [{ x: (x0 + x1) / 2, y: z0 + 0.75, w: x1 - x0, h: z1 - z0 - 0.75 }], M.wood, 0.6, { uv: (u, v) => [v, u] });
  b.solid((x0 - 1.85) / 2, h, 0, x0 + 1.85, 0.16, 3.7); b.solid((x1 + 1.85) / 2, h, 0, 1.85 - x1, 0.16, 3.7); b.solid((x0 + x1) / 2, h, (z1 + 1.85) / 2, x1 - x0, 0.16, 1.85 - z1); b.solid((x0 + x1) / 2, h, (z0 + 0.75 - 1.85) / 2, x1 - x0, 0.16, z0 + 0.75 + 1.85); b.box(x0 - 0.05, h + 0.16, 0.2, 0.06, 0.8, 1.7, M.wood, { t: 0.8 }); b.solid(x0 - 0.05, h + 0.16, 0.2, 0.08, 0.85, 1.7, 0, false, true);
  for (let s = 0; s < 4; s++) b.in(0, 0, 0, (s * Math.PI) / 2, () => { b.box(0, h + 0.16, 1.8, 3.7, 0.95, 0.08, M.wood, { t: 0.9 }); b.solid(0, h + 0.16, 1.8, 3.7, 1, 0.12, 0, false, true); }); b.hip(3.3, 3.3, h + 2.5, 1.5, M.tile, 0.5);
}
export function forge(b: Builder) {
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(i * 2.8, -0.4, j * 2.1, 0.26, 3.1, 0.26, M.wood, { solid: true }); b.gable(5.8, 4.4, 2.7, 1.9, M.tile, M.wood, { over: 0.55 });
  b.box(-1.5, -0.3, -1.2, 2.1, 1.3, 1.5, M.stone, { solid: true }); b.box(-1.5, 1, -1.5, 1.6, 4.4, 0.95, M.stone); b.fire(-1.5, 1.02, -0.85, 0.55); b.drum(1, 0, 0.3, 0.3, 0.26, 0.62, 8, M.bark, { solid: true }); b.box(1, 0.62, 0.3, 0.62, 0.2, 0.24, M.iron); b.box(1.25, 0.78, 0.3, 0.5, 0.07, 0.18, M.iron); barrel(b, 2.1, -1.4); b.box(-0.2, 0, -2.1, 5.6, 2.6, 0.16, M.wood, { solid: true }); b.perch('work', 1.05, 0, 1.1, Math.PI, 'Hammer'); b.perch('stand', -0.2, 0, -0.9, -Math.PI / 2);
}
function curtain(b: Builder, x0: number, z0: number, x1: number, z1: number, h: number, th = 3) {
  const L = Math.hypot(x1 - x0, z1 - z0); b.in((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0), () => {
    b.box(0, -3, 0, L, h + 3, th, M.stone, { solid: true }); b.quad([-L / 2, -1, th / 2 + 0.55], [L / 2, -1, th / 2 + 0.55], [L / 2, 3, th / 2], [-L / 2, 3, th / 2], [0, 0.13, 0.99], M.stone, 0.95, [0, 1, L, 1, L, -3, 0, -3]); b.box(0, h - 0.95, 0, L, 0.32, th + 0.3, M.stone, { t: 0.82 });
    b.box(0, h, 0, L, 0.05, th, M.cobble); b.box(0, h, th / 2 - 0.22, L, 0.85, 0.45, M.stone); b.solid(0, h, th / 2 - 0.2, L, 1.7, 0.5);
    const n = Math.round(L / 1.95); for (let k = 0; k < n; k++) { const x = -L / 2 + ((k + 0.5) * L) / n; b.box(x, h + 0.85, th / 2 - 0.22, 1.05, 0.95, 0.45, M.stone); b.box(x, h + 1.8, th / 2 - 0.22, 1.15, 0.1, 0.55, M.stone, { t: 0.8 }); }
    const m = Math.floor(L / 9); for (let k = 1; k < m; k++) { const x = -L / 2 + (k * L) / m; if (k % 2) { b.box(x, -2, th / 2 + 0.25, 1.5, h - 0.6, 1, M.stone, { t: 0.92 }); } else { b.box(x, h * 0.5, th / 2 + 0.02, 0.14, 1.4, 0.08, M.stone, { t: 0.08 }); b.flag(x, h - 1.1, th / 2 + 0.1, 1.5, 4.2); } }
    for (let k = 1; k < m; k += 2) wallTorch(b, -L / 2 + ((k + 0.5) * L) / m, 3, -th / 2 - 0.36);
  });
}
function stairs(b: Builder, h: number, w = 2) { const n = Math.ceil(h / 0.4); for (let k = 0; k < n; k++) b.box(0, -1, -(k + 0.5) * 0.52, w, 1 + ((k + 1) * h) / n, 0.53, M.stone, { solid: true, t: 0.95 }); }
/** Boards from one point to another: something to look at and something to step on. */
function plank(b: Builder, a: V, c: V, w = 1) {
  const dx = c[0] - a[0], dz = c[2] - a[2], L = Math.hypot(dx, dz), n = Math.ceil(L / 0.45), yaw = Math.atan2(dx, dz); b.beam(a, c, w, M.wood, 1.05, 0.09);
  for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = a[0] + dx * t, z = a[2] + dz * t, y = a[1] + (c[1] - a[1]) * t; b.solid(x, y - 0.22, z, w, 0.26, L / n + 0.04, yaw); if (k % 2) b.box(x, y + 0.03, z, w * 0.92, 0.035, 0.05, M.wood, { rot: yaw, t: 0.8 }); }
}

/** Gate leaves, separate from the walls so a siege can bring them down. */
export function gateLeaves(b: Builder) { for (const s of [-1, 1]) { b.box(s * 1.38, -0.2, 0, 2.7, 6.2, 0.28, M.wood, { t: 0.72 }); for (const y of [0.7, 2.4, 4.1, 5.4]) b.box(s * 1.38, y, 0.17, 2.6, 0.2, 0.06, M.iron); for (let k = 0; k < 5; k++) b.box(s * (0.3 + k * 0.54), 0.2, 0.17, 0.09, 5.6, 0.05, M.iron); } b.solid(0, -1, 0, 5.6, 8, 0.9); }

// ---- places -----------------------------------------------------------------------------
function castle(b: Builder, S: Spots) {
  const H = 10, X = 62, F = 58, K = -56, GX = 8.6, GZ = F + 1.2, IN = 4.9, C: Array<[number, number]> = [[-X, F], [X, F], [X + 6, 0], [X, K], [-X, K], [-X - 6, 0]];
  const run = (i: number, j: number) => { const [x0, z0] = C[j], [x1, z1] = C[i], l = Math.hypot(x1 - x0, z1 - z0), u = ((x1 - x0) / l) * IN, v = ((z1 - z0) / l) * IN; curtain(b, x0 + u, z0 + v, x1 - u, z1 - v, H); }; for (const [i, j] of [[1, 2], [2, 3], [3, 4], [4, 5], [5, 0]]) run(i, j); curtain(b, -X + IN, F, -11.95, F, H); curtain(b, 11.95, F, X - IN, F, H);
  // corner towers: in from the yard, up inside and out on to the walls
  const names = ['Torre del Lobo', 'Torre del Cuervo', 'Torre de la Leña', 'Torre del Oso', 'Torre del Ciervo', 'Torre Ciega'], stores = [['barrels crates sacks', 'bunk bunk coffer', '*table rack', 'desk coffer bunk'], ['rack crates armour', 'bunk bunk coffer', '*table barrels', 'bookcase desk'], ['sacks sacks barrels', '*table crates', 'rack barrels'], ['casks barrels crates', 'bunk bunk coffer', '*table armour', 'coffer coffer bunk'], ['altar', 'bookcase desk', '*table barrels', 'bed coffer'], ['crates crates sacks', 'bunk coffer', 'rack crates']];
  C.forEach(([x, z], k) => b.in(x, 0, z, 0, () => {
    const low = k === 2 || k === 5, to = (p: [number, number], q: [number, number]) => { const dx = p[0] - q[0], dz = p[1] - q[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, s = -q[0] * uz + q[1] * ux > 0 ? -0.24 : 0.24; return Math.atan2(ux * 5.4 + -uz * s * -1, uz * 5.4 + ux * s * -1); }, next = k === 0 ? ([-GX, F] as [number, number]) : k === 1 ? C[2] : C[(k + 1) % 6], prev = k === 0 ? C[5] : k === 1 ? ([GX, F] as [number, number]) : C[k - 1];
    const T = tower(b, 5.4, low ? 16 : 18.5, { roof: !low, floors: low ? [0, 5, H] : [0, 5, H, 14.3], doors: [{ a: Math.atan2(-x, -z), y: 0 }, { a: to(prev, C[k]), y: H }, { a: to(next, C[k]), y: H }], fill: stores[k], name: names[k] }); T.zone = 'castle';
  }));
  // gatehouse with a real passage and the windlass over it
  for (const s of [-1, 1]) {
    b.in(s * GX, 0, GZ, 0, () => { const doors: TowerDoor[] = [{ a: Math.PI, y: 0 }, { a: (-s * Math.PI) / 2, y: H, bare: true }, { a: s * 1.92, y: H }]; tower(b, 4.3, 17, { roof: true, seg: 14, floors: [0, 5, H], doors, fill: ['rack barrels', 'bunk bunk coffer', 'crates'], name: s < 0 ? 'Torre de la puerta oeste' : 'Torre de la puerta este' }); });
    b.box(s * 4.025, -2, F - 0.5, 2.45, 9, 8, M.stone, { solid: true }); b.in(s * 3.1, 3.2, F + 3.6, 0, () => wallTorch(b, 0, 0, -0.1)); b.box(s * 4.75, H, F - 1.93, 1, 3.2, 5.14, M.stone, { solid: true }); b.box(s * 4.75, H, F + 2.64, 1, 3.2, 1.72, M.stone, { solid: true }); b.box(s * 4.75, H + 2.1, GZ, 1, 1.1, 1.16, M.stone, { solid: true });
  }
  b.box(0, 6.6, F - 0.5, 10.5, 3.4, 8, M.stone, { solid: true }); const slits: Hole[] = [-1.5, 0, 1.5].map((x) => ({ x, y: 1, w: 0.4, h: 1.1 })); for (const q of [0, Math.PI]) b.in(0, H, F - 0.5, q, () => { wall(b, 10.5, 3.2, 4, 0.6, slits, M.stone, 1); for (const h of slits) b.quad([h.x - 0.2, 1, 3.7], [h.x + 0.2, 1, 3.7], [h.x + 0.2, 2.1, 3.7], [h.x - 0.2, 2.1, 3.7], [0, 0, 1], M.glow, 0.6, undefined, undefined, 'none'); });
  b.in(0, 0, F - 0.5, 0, () => gateRoom(b, H, 8.6, 8, 1.7)); b.box(0, H + 3, F - 0.5, 10.5, 0.2, 8, M.cobble, { solid: true });
  for (let k = 0; k < 7; k++) { const a = Math.PI * (k / 7), c = Math.PI * ((k + 1) / 7); b.beam([Math.cos(a) * 2.95, 4.2 + Math.sin(a) * 2.5, F + 3.55], [Math.cos(c) * 2.95, 4.2 + Math.sin(c) * 2.5, F + 3.55], 0.55, M.stone, 1.2, 0.5); }
  for (let k = 0; k < 5; k++) b.box(-4 + k * 2, 13.2, F + 3.2, 1.05, 1.6, 0.5, M.stone); b.flag(0, 9.6, F + 3.7, 2.6, 3.4); b.box(0, 5.9, F - 3.2, 5.6, 0.7, 0.3, M.iron);
  S.posts.push([-20, H, F, 0], [20, H, F, 0], [-40, H, F, 0], [40, H, F, 0], [-GX, 17.14, GZ, 0], [GX, 17.14, GZ, 0]);
  for (const s of [-1, 1]) b.in(s * 34, 0, F - 3.1, (s * -Math.PI) / 2, () => stairs(b, H));
  b.in(0, 0, -30, 0, () => { keep(b); for (const s of [-1, 1]) b.in(s * 3.4, 4.2, 10.75, 0, () => wallTorch(b, 0, 0, 0)); });
  // bailey
  b.in(-46, 0, 12, Math.PI / 2, () => house(b, 16, 7.5, 2, { stone: true, kind: 'barracks', name: 'Cuartel de la guardia' })); b.in(47, 0, 14, -Math.PI / 2, () => house(b, 14, 7, 1, { stone: true, kind: 'kitchen', name: 'Cocinas del castillo' })); b.in(46, 0, -28, -Math.PI / 2, () => house(b, 11, 7, 2, { stone: true, kind: 'armoury', name: 'Armería real' })); b.in(-45, 0, -28, Math.PI / 2, () => forge(b)); b.in(-24, 0, 30, 0, () => well(b));
  for (const [x, z] of [[-14, 6], [14, 6], [-14, 34], [14, 34], [-30, -8], [30, -8]]) torch(b, x, z, 2.4); for (let k = 0; k < 5; k++) { barrel(b, 36 + (k % 3) * 0.8, 40 + (k >> 1) * 0.9); crate(b, -37 + k * 1.1, 45, 0.7 + b.r() * 0.3); }
  for (let k = 0; k < 4; k++) b.in(26 + k * 2.6, b.ground(26, 28), 28, 0, () => dummy(b));
  S.chests.push([3.3, -36.7, 0, 4, 1.84], [-13.5, -40, 0.8, 3, 10], [51, -10, -1.5, 3]); S.chief = [0, -4]; S.plots.push([-26, -6, 0.6], [26, 12, -0.6]);
}
/** Straw man on a post, to practise on. */
function dummy(b: Builder) { b.box(0, -0.3, 0, 0.14, 1.9, 0.14, M.wood); b.box(0, 1.1, 0, 1.1, 0.12, 0.12, M.wood); b.drum(0, 0.75, 0, 0.24, 0.2, 0.75, 7, M.thatch, { solid: true }); b.drum(0, 1.52, 0, 0.13, 0.1, 0.26, 7, M.thatch); b.solid(0, -0.3, 0, 0.2, 1.1, 0.2, 0, true); b.perch('work', 0, 0, 1.25, Math.PI, 'Strike'); }
function village(b: Builder, S: Spots) {
  for (const [x, z, a, w, d, f, roof, kind, name] of HOMES.village) b.in(x, b.ground(x, z), z, a, () => house(b, w, d, f, { roof: M[roof], kind, name, stone: kind === 'chapel' }));
  b.in(0, b.ground(0, 0), 0, 0.4, () => well(b)); b.in(9, b.ground(9, 9), 9, -2.3, () => stall(b)); b.in(-9, b.ground(-9, 10), 10, 2.2, () => stall(b, true, 'bread')); b.in(-12, b.ground(-12, -11), -11, 0.8, () => stall(b, false, 'cloth')); b.in(14, b.ground(14, -13), -13, -0.9, () => forge(b)); b.in(17, b.ground(17, 6), 6, 0.5, () => cart(b)); b.in(-40, b.ground(-40, 8), 8, 2, () => cart(b));
  for (const [x, z] of [[-7, -20], [8, -22], [22, 9], [-18, 7], [5, 22], [-6, 40], [8, 41]]) torch(b, x, z); for (let k = 0; k < 9; k++) barrel(b, 21 + (k % 3) * 0.75 + (k > 5 ? -46 : 0), -15 + (k >> 1) * 0.8 + (k > 5 ? 24 : 0)); for (let k = 0; k < 6; k++) crate(b, 11 + k * 0.95, 14 + b.r(), 0.6 + b.r() * 0.35);
  for (const [x, z] of [[-55, 5], [44, -18], [47, -24]]) { const g = b.ground(x, z); b.drum(x, g, z, 1.5, 1.35, 1.1, 10, M.thatch, { solid: true, cap: false }); b.drum(x, g + 1.1, z, 1.45, 0.1, 1.2, 10, M.thatch); }
  // field fences
  rails(b, -62, 34, -40, 40); rails(b, -62, 34, -64, 14); rails(b, 44, 34, 62, 28); rails(b, 62, 28, 64, 6);
  for (const s of [-1, 1]) { b.box(s * 4.2, b.ground(s * 4.2, 50) - 0.5, 50, 0.3, 5, 0.3, M.wood, { solid: true, thin: true }); b.flag(s * 4.2, b.ground(s * 4.2, 50) + 4.3, 50.2, 0.95, 2.6); }
  S.chests.push([-4, -29, 0.2, 2], [36, 8, -1.6, 1]); S.plots.push([-8, 28, 2.9], [14, 34, -2.7], [40, -36, -2.2], [-38, -36, 2.2], [-60, -4, 1.6], [61, 8, -1.6]); S.chief = [2, -14];
}
function camp(b: Builder, S: Spots) {
  const n = 12, R = 27, P: Array<[number, number]> = []; for (let k = 0; k <= n; k++) { const a = ((k + 0.5) / n) * TAU; P.push([Math.sin(a) * R, Math.cos(a) * R]); } palisade(b, P, [n - 1, 5]);
  for (const s of [-1, 1]) b.in(s * 9.4, b.ground(s * 9.4, 23), 23, 0, () => woodTower(b)); S.posts.push([-9.4, b.ground(-9.4, 23) + 6.96, 23, 0], [9.4, b.ground(9.4, 23) + 6.96, 23, 0]);
  b.in(0, b.ground(0, -15), -15, 0, () => pavilion(b)); for (const [x, z, a] of [[-15, -8, 1.2], [-17, 3, 1.5], [15, -8, -1.2], [17, 3, -1.6], [-10, -19, 0.6], [11, -19, -0.6]]) b.in(x, b.ground(x, z), z, a, () => tent(b));
  campfire(b, 0, 1); for (const [x, z] of [[-5, 19], [5, 19], [-6, -9], [6, -9]]) torch(b, x, z); for (let k = 0; k < 6; k++) { barrel(b, 8 + (k % 3) * 0.8, 10 + (k >> 1)); crate(b, -10 - (k % 2), 10 + k * 0.5, 0.75); }
  b.in(-19, b.ground(-19, 11), 11, 0.7, () => cart(b)); b.box(3, b.ground(3, 8) - 0.5, 8, 0.2, 7.5, 0.2, M.wood); b.flag(3.8, b.ground(3, 8) + 6.9, 8, 1.5, 2.2);
  S.chests.push([3.2, -10.4, 0, 2], [-18, -13, 1, 1]); S.plots.push([-20, 38, 0], [22, 35, 0]); S.chief = [0, -8];
}
/** A hill of broken rock with the way in cut through its face. */
function hill(b: Builder, rx: number, rz: number, h: number, mouth: Hole[]) {
  const R = rz, f = (v: number) => Math.pow(1 - Math.pow(Math.max(0, v) / h, 2), 0.6), rough = (a: number, v: number) => { const q = Math.min(1, Math.max(0, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * R - 2.2) / 3); return 1 + q * (0.075 * Math.sin(a * 5.1 + v * 0.9) + 0.06 * Math.sin(a * 11.3 - v * 1.7) + 0.045 * Math.sin(a * 23 + v * 2.9)); }, at = (u: number, v: number): V => { const a = u / R, k = f(v) * rough(a, v); return [Math.sin(a) * rx * k, v, Math.cos(a) * rz * k]; };
  const us = Array.from({ length: 41 }, (_, k) => (-Math.PI + (k / 40) * TAU) * R), nor = (u: number, v: number): V => { const e = 0.25, p = at(u + e, v), q = at(u - e, v), r = at(u, Math.min(h - 0.05, v + e)), s = at(u, v - e), x = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], y = [r[0] - s[0], r[1] - s[1], r[2] - s[2]], n: V = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
  b.skin(at, nor, us, [-3, -1.2, 0, 1.4, 2.8, 4.2, 5.8, 7.4, 8.8, 10, 11, 11.7, h - 0.02].map((v) => (v > 0 ? (v / 12) * h : v)), mouth, M.rock, 0.88, { bent: true });
  for (let k = 0; k < 18; k++) { const a = (k / 18) * TAU + 0.17; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * R < 3) continue; for (const [y0, y1] of [[-3, h * 0.35], [h * 0.35, h * 0.62], [h * 0.62, h * 0.82]]) { const p = at(a * R, (y0 + y1) / 2 + (y0 < 0 ? 1.5 : 0)), l = Math.hypot(p[0], p[2]), yaw = Math.atan2(p[0] / rx, p[2] / rz); b.solid(p[0] * (1 - 1.4 / l), y0, p[2] * (1 - 1.4 / l), (rx * TAU) / 18 + 1.2, y1 - y0, 2.8, yaw); } } b.solid(0, h * 0.8, 0, rx * 0.9, h * 0.13, rz * 0.9);
}
function mine(b: Builder, S: Spots) {
  const ZC = -38, RZ = 14, FZ = ZC + RZ, HW = 1.55, CW = 5, Z1 = FZ - 7, Z2 = FZ - 19, CH = 4.2; // the gallery runs back from the face and opens into a chamber
  b.in(0, 0, ZC, 0, () => hill(b, 18, RZ, 12, [{ x: 0, y: 0, w: HW * 2, h: 3, door: true }])); for (const s of [-1, 1]) b.box(s * 1.75, -0.5, FZ - 0.05, 0.36, 3.7, 0.4, M.wood, { solid: true }); b.box(0, 3.05, FZ - 0.05, 4.7, 0.4, 0.44, M.wood, { along: true }); b.box(0, 3.45, FZ - 0.6, 5.2, 0.12, 1.6, M.wood, { along: true, t: 0.8 }); b.fire(-2.3, 2.3, FZ + 0.35, 0.4); b.beam([-2.3, 1.9, FZ - 0.1], [-2.3, 2.25, FZ + 0.35], 0.07, M.iron);
  for (const s of [-1, 1]) { b.solid(s * (HW + 1.4), -2, (FZ + Z1) / 2 - 0.2, 2.8, 8, FZ - Z1 - 0.2); b.solid(s * (CW + 1.5), -2, (Z1 + Z2) / 2, 3, 9, Z1 - Z2 + 2); b.solid(s * (CW + HW) / 2, -2, Z1 + 0.75, CW - HW, 9, 1.5); } b.solid(0, -2, Z2 - 1.5, CW * 2 + 3, 9, 3); b.solid(0, 3, (FZ + Z1) / 2 - 0.6, 4, 3, FZ - Z1 - 1); b.solid(0, CH, (Z1 + Z2) / 2, CW * 2 + 2, 3.4, Z1 - Z2 + 1);
  b.in(0, 0, (FZ + Z2) / 2, 0, () => {
    const o = (FZ + Z2) / 2, z = (v: number) => v - o, P = new Plan(b, 'mine', CW + 0.8, (FZ - Z2) / 2 + 0.4, 0, CH + 0.4, (n, p) => {
      const nz = (a: number, c: number) => Math.sin(a * 2.3 + c * 1.1) * 0.13 + Math.sin(a * 5.7 - c * 3.1) * 0.08, tone = [1.05, 0.95, 0.88] as V, tube = (z0: number, z1: number, w: number, h: number, holes: Hole[], back: boolean) => {
        const L = z0 - z1, m = (z0 + z1) / 2; for (const s of [-1, 1]) n.skin((u, v) => [s * (w + (Math.abs(u) > L / 2 - 0.2 ? 0 : nz(u + s * 9, v)) - Math.max(0, v - h * 0.6) * 0.3), v, m + u], () => [-s, 0, 0], [-L / 2, L / 2], [-0.05, h + 0.1], [], M.rock, tone, { cell: 0.7 }); n.skin((u, v) => [u, h + nz(u, v) * 1.4 + 0.1 - Math.abs(u / w) ** 3 * 0.5, m + v], () => [0, -1, 0], [-w - 0.1, w + 0.1], [-L / 2, L / 2], [], M.rock, tone, { cell: 0.8 }); n.skin((u, v) => [u, 0.012, m + v], () => [0, 1, 0], [-w - 0.15, w + 0.15], [-L / 2, L / 2], [], M.dirt, 0.85, { cell: 0.9 });
        if (back) n.skin((u, v) => [u, v, z1 + nz(u, v)], () => [0, 0, 1], [-w - 0.1, w + 0.1], [-0.05, h + 0.2], [], M.rock, tone, { cell: 0.7 }); if (holes.length) n.skin((u, v) => [u, v, z0], () => [0, 0, -1], [-w - 0.1, w + 0.1], [-0.05, h + 0.2], holes, M.rock, tone, { cell: 0.7 }); };
      tube(z(FZ + 0.1), z(Z1), HW, 2.95, [], false); tube(z(Z1), z(Z2), CW, CH, [{ x: 0, y: -0.05, w: HW * 2 - 0.1, h: 2.9 }], true); const c = n.w([0, 1.5, z(FZ)]), i = n.w([0, 1.5, z(FZ) - 1]); p.panes.push({ x: c[0], y: c[1], z: c[2], nx: i[0] - c[0], nz: i[2] - c[2], a: 8, k: 0.8, y0: c[1] - 5, y1: c[1] + 5 });
      for (const [q, w, h] of [[FZ - 2.4, HW, 2.85], [FZ - 4.6, HW, 2.85], [Z1 - 0.2, HW, 2.85], [Z1 - 4, CW - 0.2, CH - 0.15], [Z1 - 8, CW - 0.2, CH - 0.15]]) { for (const s of [-1, 1]) n.box(s * (w - 0.12), 0, z(q), 0.24, h, 0.24, M.wood, { t: 0.6 }); n.box(0, h - 0.24, z(q), w * 2, 0.26, 0.26, M.wood, { t: 0.6, along: true }); for (const s of [-1, 1]) n.beam([s * (w - 0.2), h - 0.9, z(q)], [s * (w - 0.95), h - 0.2, z(q)], 0.14, M.wood, 0.55); if (w > 3) for (const s of [-1, 1]) n.box(s * 1.9, 0, z(q), 0.24, h, 0.24, M.wood, { t: 0.6, solid: true }); }
      for (const s of [-0.45, 0.45]) n.beam([s, 0.06, z(FZ)], [s, 0.06, z(Z2 + 1.6)], 0.09, M.iron); for (let k = 0; k < 16; k++) n.box(0, 0.005, z(FZ - 0.5 - k * 1.08), 1.5, 0.05, 0.22, M.wood); n.in(0, 0.05, z(Z2 + 2.6), 0, () => { n.box(0, 0.3, 0, 1.1, 0.7, 1.6, M.iron, { solid: true }); n.box(0, 0.9, 0, 0.95, 0.22, 1.4, M.rock, { t: [1.3, 0.8, 0.55] }); for (const [a, e] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) n.drum(a * 0.5, 0.02, e * 0.5, 0.17, 0.17, 0.3, 8, M.iron); });
      for (let k = 0; k < 26; k++) { const s = k % 2 ? 1 : -1, q = Z1 - 1 - n.r() * 10, r = 0.14 + n.r() * 0.22; n.box(s * (CW - 0.05), 0.3 + n.r() * 2.4, z(q), r, r, r, M.rock, { t: k % 3 ? [1.9, 0.95, 0.5] : [1.5, 1.35, 1.1], rot: n.r() * 3 }); } for (const [s, q] of [[-1, Z1 - 2.4], [1, Z1 - 5.8], [-1, Z1 - 9.6], [1, Z1 - 10.4]]) { n.drum(s * (CW - 0.8), 0, z(q), 0.75, 0.2, 0.5, 8, M.rock, { t: [1.4, 0.9, 0.6] }); pp(p, n, 'work', s * (CW - 1.35), 0, z(q) + 0.8, (s * Math.PI) / 2); }
      n.in(CW - 0.15, 0.012, z(Z1 - 2.6), -Math.PI / 2, () => stockOne(n, p, 'tools')); n.in(-CW + 0.15, 0.012, z(Z1 - 6), Math.PI / 2, () => stockOne(n, p, 'crates')); n.in(CW - 0.2, 0.012, z(Z1 - 8.2), -Math.PI / 2, () => stockOne(n, p, 'barrels')); n.in(-2.9, 0.012, z(Z1 - 9.8), 0, () => stockOne(n, p, 'coffer')); thing(n, p, 'read', 2.9, 1, z(Z2) + 0.7, 'Leer los nombres de la pared', 2);
      for (const [x, q, h] of [[1.1, FZ - 3.4, 2.75], [-1.1, Z1 + 0.4, 2.75], [2.4, Z1 - 2.6, CH - 0.2], [-2.4, Z1 - 6, CH - 0.2], [2.2, Z1 - 9.6, CH - 0.2]]) lantern(n, x, h, z(q), 0.35);
    }); P.name = 'Galería vieja'; P.sky = 0.08; P.storeys = [{ y: b.here().y }]; P.area = 140; P.gap(b, 0, 0, z(FZ), HW * 2); b.plot(0, z(ZC), 34, RZ * 2 - 1);
  });
  const r0 = FZ + 0.2; for (const s of [-0.45, 0.45]) b.beam([s, b.ground(0, r0) + 0.06, r0], [s, b.ground(0, 2) + 0.06, 2], 0.09, M.iron); for (let k = 0; k < 24; k++) b.box(0, b.ground(0, r0 + k * 1.08) - 0.04, r0 + k * 1.08, 1.5, 0.09, 0.22, M.wood);
  b.in(0, b.ground(0, -8), -8, 0, () => { b.box(0, 0.35, 0, 1.1, 0.75, 1.7, M.iron, { solid: true }); b.box(0, 1, 0, 0.95, 0.25, 1.5, M.rock, { t: [1.2, 0.8, 0.6] }); });
  for (const [x, z, a] of [[-18, -6, 1.3], [-19, 6, 1.6], [23, 3, -1.8]]) b.in(x, b.ground(x, z), z, a, () => tent(b, 4.2, 4.8, 2.9, 'Tienda de mineros')); b.in(18, b.ground(18, -9), -9, -1.4, () => house(b, 8, 5.6, 1, { stone: true, kind: 'study', name: 'Casa de la capataz' })); campfire(b, -8, 6); b.in(10, b.ground(10, 14), 14, 0.4, () => woodTower(b)); S.posts.push([10, b.ground(10, 14) + 6.96, 14, 0.4]);
  for (const [x, z] of [[-4, -18], [4, -18], [6, 4], [-10, 18]]) torch(b, x, z); for (const [x, z] of [[8, -2], [9.5, 0.5], [7, 1]]) { const g = b.ground(x, z); b.drum(x, g - 0.1, z, 1.3, 0.3, 0.9, 8, M.rock, { t: [1.1, 0.75, 0.6] }); } b.in(-12, b.ground(-12, -12), -12, 1, () => cart(b));
  b.box(5, b.ground(5, 18) - 0.5, 18, 0.2, 7, 0.2, M.wood, { solid: true, thin: true }); b.flag(5.8, b.ground(5, 18) + 6.3, 18, 1.5, 2.2); S.chests.push([14, -17, -1.2, 2], [-3.4, -41.6, 0.4, 2, 0.02]); S.plots.push([-24, 20, 2.2], [15, 32, -2.8]); S.chief = [2, -4];
}
const pp = (p: Plan, n: Builder, k: 'work' | 'stand', x: number, y: number, z: number, yaw: number) => { const w = n.w([x, y, z]); p.perches.push({ k, x: w[0], y: w[1], z: w[2], yaw: n.here().yaw + yaw, who: null, how: k === 'work' ? 'Pick' : undefined }); };
function mill(b: Builder, S: Spots) {
  b.in(-6, b.ground(-6, -10), -10, 0.2, () => { for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.box(-6 + k * 4, -0.4, s * 3.4, 0.3, 3.8, 0.3, M.wood, { solid: true }); b.gable(13, 7.4, 3.4, 2.7, M.tile, M.wood, { over: 0.8 }); b.box(0, 0.5, 0, 9, 0.3, 0.8, M.wood, { solid: true, along: true }); log(b, [-3.5, 1.15, 0], [2.5, 1.15, 0], 0.36); b.drum(3.2, 0.8, -0.03, 0.02, 0.02, 0.1, 4, M.iron); wheel(b, 3, 1, 0, 0.7); for (const s of [-1, 1]) b.perch('work', -1 + s, 0, s * 1.2, s > 0 ? Math.PI : 0, 'Knead'); });
  for (const [x, z, a, n] of [[14, -12, 0.3, 5], [20, -2, 1.5, 4], [-20, 2, 1.2, 5], [4, 14, 0.2, 3]]) b.in(x, b.ground(x, z), z, a, () => woodpile(b, n, 5)); b.in(-20, b.ground(-20, -18), -18, 1.3, () => house(b, 8, 6, 1, { roof: M.thatch, kind: 'lodge', name: 'Barracón de los leñadores' })); b.in(18, b.ground(18, 14), 14, -1.8, () => tent(b, 4.2, 4.8, 2.9, 'Tienda de leñadores')); b.in(30, b.ground(30, -10), -10, -1.2, () => tent(b)); campfire(b, 8, 4); b.in(-8, b.ground(-8, 9), 9, 0.7, () => cart(b, false));
  b.in(-14, b.ground(-14, 20), 20, 0, () => woodTower(b)); S.posts.push([-14, b.ground(-14, 20) + 6.96, 20, 0]); for (const [x, z] of [[0, -3], [-13, -3], [6, 22]]) torch(b, x, z); for (let k = 0; k < 8; k++) { const x = 26 - k * 1.7, z = 24 + b.r() * 4, g = b.ground(x, z); b.drum(x, g - 0.2, z, 0.34, 0.28, 0.6, 8, M.bark, { solid: true }); }
  b.box(-2, b.ground(-2, 18) - 0.5, 18, 0.2, 7, 0.2, M.wood, { solid: true, thin: true }); b.flag(-1.2, b.ground(-2, 18) + 6.3, 18, 1.5, 2.2); S.chests.push([-14, -14, 0.8, 1], [22, 3, -1.6, 2]); S.plots.push([-28, 12, 1.6], [-10, 34, 3]); S.chief = [2, 0];
}
/** A square sail with the wind in it, made of as many widths of cloth. */
function canvas(b: Builder, x: number, y: number, z: number, w: number, h: number, n: number, dyes: V[]) {
  const D = w * 0.17, at = (u: number, v: number): V => [x + (u - 0.5) * w * (1 - 0.07 * v), y - v * h, z + D * (1 - (2 * u - 1) ** 2) ** 0.8 * Math.sin(Math.PI * Math.min(1, 0.03 + v * 0.74))], nor = (u: number, v: number): V => { const e = 0.02, a = at(Math.max(0, u - e), v), c = at(Math.min(1, u + e), v), d = at(u, Math.max(0, v - e)), f = at(u, Math.min(1, v + e)), p = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = [d[0] - f[0], d[1] - f[1], d[2] - f[2]], N: V = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...N) || 1; return [N[0] / l, N[1] / l, N[2] / l]; };
  b.leaf = 20; for (let k = 0; k < n; k++) b.skin(at, nor, [k / n, (k + 1) / n], [0, 0.2, 0.4, 0.6, 0.8, 1], [], M.cloth, dyes[k % dyes.length], { bent: true, uv: (u, v) => [0.4 + (u * n - k) * 0.7, 9 - v * h] }); b.leaf = 0;
  for (const v of [0.34, 0.62]) for (let k = 0; k < n * 2; k++) { const p = at((k + 0.5) / n / 2, v); b.beam([p[0], p[1], p[2] + 0.02], [p[0], p[1] - 0.34, p[2] + 0.05], 0.022, M.cloth, 0.6); } // reefing cords
}
/** A round board shield looking along +z, painted in gores, with its iron boss. */
function targe(b: Builder, r: number, one: V, two: V) {
  const P = (k: number, q: number, z: number): V => [Math.cos((k / 12) * Math.PI * 2) * q, Math.sin((k / 12) * Math.PI * 2) * q, z]; for (let k = 0; k < 12; k += 2) { const p = P(k, r, 0), q = P(k + 1, r, 0), s = P(k + 2, r, 0); b.quad([0, 0, 0.05], p, q, s, [0, 0, 1], M.wood, k % 4 ? one : two, [0, 0, p[0], p[1], q[0], q[1], s[0], s[1]], [1, 0.72, 0.72, 0.72], 'none'); }
  for (let k = 0; k < 12; k += 3) { const p = P(k, 0.095, 0.045), q = P(k + 3, 0.095, 0.045), d = P(k + 1.5, 1, 0.8); b.quad(p, q, P(k + 3, 0.03, 0.115), P(k, 0.03, 0.115), d, M.iron, 1, undefined, [0.7, 0.7, 1, 1], 'none'); } b.quad(P(0, 0.03, 0.115), P(3, 0.03, 0.115), P(6, 0.03, 0.115), P(9, 0.03, 0.115), [0, 0, 1], M.iron, 1, undefined, undefined, 'none');
}
/** Clinker-built hull lofted from stations, `L` metres long, with a deck to walk on. `way`: where along it the rail opens, and on which side. */
export function ship(b: Builder, L: number, B: number, sail = true, dragon = false, way: [at: number, side: 1 | -1] | null = null) {
  const n = 14, sec = (t: number) => { const k = Math.pow(Math.sin(Math.PI * Math.min(0.985, Math.max(0.015, t))), 0.62); return { w: (B / 2) * k, top: 1.15 + 1.7 * Math.pow(Math.abs(t - 0.5) * 2, 2.6) * (dragon ? 1.25 : 1), keel: -0.85 + 1.5 * Math.pow(Math.abs(t - 0.5) * 2, 5) }; }, R = 6;
  const pt = (t: number, q: number, s: number): [number, number, number] => { const c = sec(t), v = q / R; return [s * c.w * Math.pow(Math.sin((v * Math.PI) / 2), 0.7), c.keel + (c.top - c.keel) * (1 - Math.cos((v * Math.PI) / 2)) ** 0.8, (t - 0.5) * L]; };
  for (let i = 0; i < n; i++) for (let q = 0; q < R; q++) for (const s of [-1, 1]) { const a = i / n, e = (i + 1) / n; b.quad(pt(a, q, s), pt(e, q, s), pt(e, q + 1, s), pt(a, q + 1, s), [s * 0.8, -0.5 + q * 0.14, 0], M.wood, q % 2 ? 0.75 : 0.95, [0, a * L, 0, e * L, 0.32, e * L, 0.32, a * L]); }
  for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, p = pt(a, R, 1), q = pt(e, R, 1), y = 0.35; b.quad([-p[0] * 0.92, y, p[2]], [p[0] * 0.92, y, p[2]], [q[0] * 0.92, y, q[2]], [-q[0] * 0.92, y, q[2]], [0, 1, 0], M.wood, 1.1, [0, 0, p[0] * 2, 0, q[0] * 2, L / n, 0, L / n], [0.7, 0.7, 0.7, 0.7]); for (const s of [-1, 1]) b.beam([p[0] * s, p[1], p[2]], [q[0] * s, q[1], q[2]], 0.15, M.wood, 0.7); }
  for (const e of [0, 1]) { const p = pt(e, 0, 1), y = sec(e).top; b.beam([0, p[1] - 0.1, p[2]], [0, y + 1.2, p[2] + (e ? 0.7 : -0.7)], 0.26, M.wood, 0.7); if (dragon) { const z = p[2] + (e ? 0.7 : -0.7); b.beam([0, y + 1.1, z], [0, y + 1.7, z + (e ? 0.75 : -0.35)], 0.24, M.wood, 0.9); } }
  if (sail) { b.box(0, 0, 0.4, 0.24, L * 0.52, 0.24, M.wood); b.beam([-B * 0.95, L * 0.46, 0.4], [B * 0.95, L * 0.46, 0.4], 0.16, M.wood); canvas(b, 0, L * 0.455, 0.5, B * 1.75, L * 0.3, L > 15 ? 8 : 6, dragon ? [[1.15, 1.05, 0.86], [0.82, 0.2, 0.14]] : [[1.2, 1.08, 0.88], [1.12, 0.98, 0.76]]); for (const s of [-1, 1]) for (const z of [-L * 0.3, L * 0.32]) b.beam([0, L * 0.5, 0.4], [s * sec(0.5).w * 0.9, 1.1, z], 0.035, M.cloth, 0.5); b.flag(0.6, L * 0.55, 0.4, 1.1, 0.6); }
  if (dragon) for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { const t = 0.24 + k * 0.085, c = sec(t); b.in(s * (c.w + 0.08), c.top - 0.32, (t - 0.5) * L, (s * Math.PI) / 2, () => { targe(b, 0.39, k % 2 ? [1.5, 1.35, 1.05] : [0.5, 0.42, 0.36], k % 3 ? [1.35, 0.3, 0.2] : [0.36, 0.52, 0.78]); }); }
  for (let i = 1; i < n - 1; i++) { const a = i / n, e = (i + 1) / n, p = pt(a, R, 1), q = pt(e, R, 1), w = Math.min(p[0], q[0]) * 0.92 + 0.12; b.solid(0, -0.9, (p[2] + q[2]) / 2, w * 2, 1.25, L / n + 0.02); for (const s of [-1, 1]) { if (way && way[1] === s && Math.abs((a + e) / 2 - way[0]) < 0.6 / n) continue; b.solid(((p[0] + q[0]) / 2) * s, 0, (p[2] + q[2]) / 2, 0.24, Math.max(p[1], q[1]) + 0.02, Math.hypot(q[0] - p[0], q[2] - p[2]) + 0.12, Math.atan2((q[0] - p[0]) * s, q[2] - p[2])); } } for (const e of [1, n - 1]) { const p = pt(e / n, R, 1); b.solid(0, 0, p[2], p[0] * 2, p[1], 0.3); }
  if (sail) b.solid(0, 0, 0.4, 0.3, L * 0.52, 0.3, 0, true); for (const t of L > 12 ? [0.24, 0.33, 0.62, 0.71, 0.8] : [0.35, 0.65]) { const c = sec(t), z = (t - 0.5) * L; b.box(0, 0.62, z, c.w * 1.8, 0.07, 0.32, M.wood, { t: 0.85, along: true }); b.box(0, 0.35, z, 0.1, 0.27, 0.2, M.wood, { t: 0.7 }); b.solid(0, 0.35, z, c.w * 1.8, 0.35, 0.34); for (const s of [-1, 1]) if (b.ground(s * c.w * 0.5, z + 0.45) < 0.35) b.perch('seat', s * c.w * 0.5, 0.72, z, 0); }
}
function port(b: Builder, S: Spots) {
  for (const [x, z, a, w, d, f, , kind, name] of HOMES.port) b.in(x, b.ground(x, z), z, a, () => house(b, w, d, f, { stone: true, kind, name }));
  let shore = 20; while (shore < 150 && b.ground(0, shore) > -3.1) shore += 1.5; // sea level is 3.6 below the yard
  const y = -1.9; for (const x of [-10, 12]) { const L = 46, z0 = shore - 12; b.box(x, y - 0.12, z0 + L / 2, 4, 0.14, L, M.wood, { solid: true }); for (let k = 0; k <= 11; k++) for (const s of [-1, 1]) { b.drum(x + s * 1.9, y - 6, z0 + (k * L) / 11, 0.17, 0.15, k % 3 ? 6.1 : 7, 6, M.bark); } for (let k = 0; k < 6; k++) b.box(x, y - (k + 1) * -0.3, z0 - k * 0.55 + 0.2, 3.4, 0.2, 0.6, M.wood, { solid: true }); for (const k of [0.35, 0.8]) { b.box(x + 1.6, y, z0 + L * k, 0.12, 2, 0.12, M.wood); b.drum(x + 1.6, y + 2, z0 + L * k, 0.1, 0.18, 0.24, 6, M.iron); b.fire(x + 1.6, y + 2.24, z0 + L * k, 0.4); } crate(b, x - 1, z0 + 20, 0.8, y); barrel(b, x - 1.2, z0 + 22, y); }
  b.in(1.2, -3.35, shore + 20, 0, () => ship(b, 21, 5.6, true, false, [0.464, -1])); b.in(20, -3.35, shore + 12, 0.1, () => ship(b, 9, 2.6, false)); plank(b, [-8.1, y, shore + 19.2], [-1.35, -2.35, shore + 19.2], 1.1); b.box(-0.9, -3, shore + 19.2, 0.7, 0.34, 1, M.wood, { solid: true });
  b.in(26, b.ground(26, 10), 10, 0, () => { b.box(0, -0.5, 0, 0.5, 7.5, 0.5, M.wood, { solid: true }); b.beam([0, 6.6, -1.5], [0, 8.6, 5.5], 0.32, M.wood); b.beam([0, 3, 0], [0, 7.7, 2.6], 0.2, M.wood); b.beam([0, 8.5, 5.3], [0, 3, 5.3], 0.04, M.cloth, 0.4); b.box(0, 2.1, 5.3, 1, 0.9, 1, M.wood); });
  for (let k = 0; k < 14; k++) (k % 2 ? crate : barrel)(b, 8 + (k % 5) * 1.05, 14 + Math.floor(k / 5) * 1.05); b.in(-4, b.ground(-4, 6), 6, 0.6, () => stall(b, true, 'fish')); b.in(8, b.ground(8, -6), -6, -0.7, () => stall(b, false, 'pots')); b.in(-12, b.ground(-12, 16), 16, 2.6, () => cart(b)); campfire(b, 10, -14);
  for (const [x, z] of [[0, 20], [-14, -2], [18, 2], [-2, -22]]) torch(b, x, z); b.box(-6, b.ground(-6, -8) - 0.5, -8, 0.2, 8, 0.2, M.wood); b.flag(-5, b.ground(-6, -8) + 7.3, -8, 1.8, 2.6);
  b.in(-40, b.ground(-40, -24), -24, 0.9, () => woodTower(b)); S.posts.push([-40, b.ground(-40, -24) + 6.96, -24, -2]); S.chests.push([16, -24, 0, 2], [-10, shore + 28, 3, 3]); S.plots.push([36, 14, -1.5], [-44, 16, 1.6], [-10, -54, 0]); S.chief = [2, 2];
}
function shrine(b: Builder, S: Spots) {
  b.drum(0, -1.2, 0, 11, 10.8, 1.5, 24, M.stone, { solid: true, t: 1.05 }); b.drum(0, 0.3, 0, 9, 8.9, 0.34, 24, M.stone, { solid: true, t: 1.1 }); b.drum(0, 0.64, 0, 3, 2.9, 0.4, 16, M.stone, { solid: true, t: 1.2 }); b.box(0, 1.04, 0, 1.5, 1.05, 0.8, M.stone, { t: 1.25, solid: true }); b.box(0, 2.09, 0, 1.8, 0.16, 1.05, M.stone, { t: 1.3 });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.39, x = Math.sin(a) * 7.6, z = Math.cos(a) * 7.6, h = [5.4, 5.4, 2.6, 5.4, 5.4, 1.5, 5.4, 3.7][k]; b.box(x, 0.64, z, 1.35, 0.35, 1.35, M.stone, { rot: a, t: 1.1 }); b.drum(x, 0.98, z, 0.48, 0.4, h, 11, M.stone, { solid: true, t: 1.2 }); if (h > 5) { b.box(x, 0.98 + h, z, 1.2, 0.36, 1.2, M.stone, { rot: a, t: 1.15 }); const n = (k + 1) % 8, hn = [5.4, 5.4, 2.6, 5.4, 5.4, 1.5, 5.4, 3.7][n]; if (hn > 5) { const c = (n / 8) * TAU + 0.39; b.beam([x, 1.62 + h, z], [Math.sin(c) * 7.6, 1.62 + h, Math.cos(c) * 7.6], 0.75, M.stone, 1.15, 0.62); } } }
  b.beam([5.5, 0.9, 4], [8.6, 0.5, 8.6], 0.8, M.stone, 1.1); for (const a of [0.8, 2.4, 3.9, 5.5]) { b.drum(Math.sin(a) * 4.6, 0.64, Math.cos(a) * 4.6, 0.3, 0.42, 0.9, 8, M.stone, { solid: true }); b.fire(Math.sin(a) * 4.6, 1.56, Math.cos(a) * 4.6, 0.5); }
  b.box(-13, b.ground(-13, 8) - 0.5, 8, 0.2, 6.5, 0.2, M.wood); b.flag(-12.3, b.ground(-13, 8) + 5.8, 8, 1.3, 2); S.chests.push([0, -4, 0, 3]); S.plots.push([20, 24, -2.6], [-26, 6, 1.3]); S.chief = [0, 6];
}
function circle(b: Builder, S: Spots) {
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU, x = Math.sin(a) * 19, z = Math.cos(a) * 19; if (k === 0) continue; const h = 4.4 + b.r() * 2.2, g = b.ground(x, z), w = 1.7 + b.r() * 0.7; b.box(x, g - 1, z, w, h + 1, 0.95 + b.r() * 0.3, M.rock, { rot: a + (b.r() - 0.5) * 0.3, solid: true, t: 0.95 }); if (k % 3 === 1 && k < 12) { const c = ((k + 1) / 14) * TAU; b.beam([x, g + h + 0.35, z], [Math.sin(c) * 19, g + h + 0.35, Math.cos(c) * 19], 0.9, M.rock, 0.95, 0.75); } }
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.5, x = Math.sin(a) * 30, z = Math.cos(a) * 30; b.box(x, b.ground(x, z) - 0.6, z, 1.2, 2 + b.r() * 1.6, 0.8, M.rock, { rot: b.r() * 3, solid: true }); } for (const a of [0.35, -0.35, 2.2, -2.2]) torch(b, Math.sin(a) * 15, Math.cos(a) * 15, 1.6);
  b.drum(0, b.ground(0, 0) - 0.6, 0, 5.2, 5, 0.72, 16, M.rock, { t: 0.8 }); S.chests.push([0, -14, 0, 4]); S.chief = [0, 0];
}
function landing(b: Builder, S: Spots) {
  let shore = 10; while (shore < 140 && b.ground(0, -shore) > -6.15) shore += 1; // the place faces inland, so the sea is behind it
  b.in(6, -5.9, -shore - 5, 0.12, () => { ship(b, 23, 5, true, true, [0.75, -1]); const z = 5.75, x = -6.4, g = b.ground(x, z); plank(b, [x, Math.max(g, 0.1) + 0.05, z], [-1.9, 1.15, z], 1.1); b.box(-1.35, 0.35, z, 0.7, 0.4, 1, M.wood, { solid: true }); }); b.in(-16, -5.85, -shore - 2, -0.22, () => ship(b, 15, 3.6, false, true));
  for (const [x, z, a] of [[-12, -6, 1.2], [-13, 4, 1.7], [14, -18, -0.9]]) b.in(x, b.ground(x, z), z, a, () => tent(b, 4.2, 4.8, 2.9, 'Tienda')); b.in(13, b.ground(13, 7), 7, -2, () => pavilion(b, 3.3, 'Pabellón de tu gente')); campfire(b, 0, 0); for (const [x, z] of [[-6, 14], [6, 14], [0, -14]]) torch(b, x, z);
  for (let k = 0; k < 8; k++) (k % 2 ? barrel : crate)(b, 5 + (k % 4) * 0.95, -11 - Math.floor(k / 4) * 1); b.in(-7, b.ground(-7, -11), -11, 0.5, () => cart(b)); b.box(-3, b.ground(-3, 10) - 0.5, 10, 0.2, 7, 0.2, M.wood, { solid: true, thin: true }); b.flag(-2.2, b.ground(-3, 10) + 6.3, 10, 1.5, 2.2); S.chests.push([8, 1, -2.2, 1]); S.plots.push([-24, 18, 2.4], [26, 20, -2.4]); S.chief = [3, 5];
}
/** Four stone arches over the river. Frame origin sits at water level. */
export function bridge(b: Builder, half: number, w: number, deck: number) {
  const spans = 4, L = (half * 2) / spans, pier = 2.4, W = w / 2 + 0.55; b.box(0, deck - 0.75, 0, half * 2 + 6, 0.75, W * 2, M.cobble, { solid: true });
  for (let s = 0; s <= spans; s++) { const x = -half + s * L; b.box(x, -9, 0, pier, deck + 8.2, W * 2, M.stone); if (s && s < spans) for (const e of [-1, 1]) { b.quad([x - pier / 2, -8, W * e], [x, -8, (W + 1.9) * e], [x, deck - 2.6, (W + 1.9) * e], [x - pier / 2, deck - 2.6, W * e], [-0.8, 0, 0.6 * e], M.stone, 1, [0, 0, 2.2, 0, 2.2, -13, 0, -13]); b.quad([x + pier / 2, -8, W * e], [x, -8, (W + 1.9) * e], [x, deck - 2.6, (W + 1.9) * e], [x + pier / 2, deck - 2.6, W * e], [0.8, 0, 0.6 * e], M.stone, 1, [0, 0, 2.2, 0, 2.2, -13, 0, -13]); b.quad([x - pier / 2, deck - 2.6, W * e], [x, deck - 2.6, (W + 1.9) * e], [x + pier / 2, deck - 2.6, W * e], [x, deck - 1, W * e], [0, 0.6, 0.8 * e], M.stone, 0.9, [0, 0, 1, 1, 2, 0, 1, -1]); } }
  for (let s = 0; s < spans; s++) { const x0 = -half + s * L + pier / 2, x1 = x0 + L - pier, n = 12, y = (k: number) => 0.4 + (deck - 2) * Math.sqrt(Math.max(0, 1 - Math.pow((k / n) * 2 - 1, 2))); for (let k = 0; k < n; k++) { const a = x0 + ((x1 - x0) * k) / n, c = x0 + ((x1 - x0) * (k + 1)) / n, ya = y(k), yc = y(k + 1); for (const e of [-1, 1]) { b.quad([a, ya, W * e], [c, yc, W * e], [c, deck - 0.7, W * e], [a, deck - 0.7, W * e], [0, 0, e], M.stone, 1, [a, -ya, c, -yc, c, -deck, a, -deck]); b.beam([a, ya + 0.22, W * e], [c, yc + 0.22, W * e], 0.5, M.stone, 1.2, 0.3); } b.quad([a, ya, -W], [a, ya, W], [c, yc, W], [c, yc, -W], [0, -1, 0], M.stone, 0.7, [0, 0, 7, 0, 7, 1.2, 0, 1.2], [0.5, 0.5, 0.5, 0.5]); } }
  for (const e of [-1, 1]) { b.box(0, deck, e * (W - 0.25), half * 2 + 6, 0.95, 0.42, M.stone, { solid: true }); b.box(0, deck + 0.95, e * (W - 0.25), half * 2 + 6.1, 0.14, 0.56, M.stone, { t: 0.85, along: false }); for (let s = 0; s <= spans; s++) { const x = -half + s * L; b.box(x, deck, e * (W - 0.2), 1, 1.35, 0.8, M.stone, { t: 1.05 }); if (s % 2 === 0) { b.drum(x, deck + 1.35, e * (W - 0.2), 0.12, 0.26, 0.3, 7, M.iron); b.fire(x, deck + 1.65, e * (W - 0.2), 0.45); } } }
}
export const SITE: Record<string, (b: Builder, s: Spots) => void> = { castle, village, camp, mine, mill, port, shrine, circle, landing };

// ---- what the player can raise -----------------------------------------------------------------
export const RAISE: Record<string, (b: Builder) => void> = {
  market: (b) => { b.in(-3, 0, 0.6, 0.2, () => stall(b)); b.in(3, 0, 0.6, -0.2, () => stall(b)); b.in(0, 0, -3.4, 0, () => stall(b, false)); for (let k = 0; k < 6; k++) crate(b, -2 + k * 0.85, 3.4, 0.6); barrel(b, 4.6, 2.6); barrel(b, 5.2, 2.1); torch(b, 0, 2); },
  barracks: (b) => { house(b, 13, 7, 2, { stone: true, kind: 'barracks', name: 'Cuartel', bare: true }); for (const s of [-1, 1]) { b.flag(s * 4.4, 5.6, 4.05, 1.2, 2.8); torch(b, s * 2.4, 5.4); } for (let k = 0; k < 3; k++) b.in(-7.8, 0, 5 + k * 2, 0, () => dummy(b)); },
  tower: (b) => { tower(b, 2.9, 11, { roof: true, seg: 12, th: 0.65, way: 'core', floors: [0], doors: [{ a: 0, y: 0 }], name: 'Torre de vigía' }); },
  forge: (b) => { forge(b); torch(b, 3.6, 3); crate(b, -3.6, 2.6); },
  healer: (b) => { house(b, 8, 6, 1, { roof: M.thatch, wall: [1.35, 1.3, 1.2], kind: 'healer', name: 'Casa de curas', bare: true }); b.in(6, 0, 3.4, 0, () => tent(b)); campfire(b, 2.4, 6.4); },
  farm: (b) => { house(b, 9, 6, 1, { roof: M.thatch, kind: 'farm', name: 'Granja' }); for (const [x, z] of [[7.4, 1], [8, 4.2]]) { b.drum(x, 0, z, 1.4, 1.25, 1, 10, M.thatch, { solid: true, cap: false }); b.drum(x, 1, z, 1.35, 0.1, 1.1, 10, M.thatch); } b.in(-6.8, 0, 3, 0.4, () => cart(b)); },
};
