import { M, type Builder, type Ring, type TintIn } from '../gfx/build.js';
import { mound, tub } from './ware.js';

/** Kitchen gardens: what grows in rows behind the houses, the earth it stands in, the hurdles round it and the bees that see to it. */
type V = [number, number, number];
type P2 = [number, number];
const TAU = Math.PI * 2, TURN = 2.4;
const near = (b: Builder, t: V, k = 0.24): V => { const q = 1 - k / 2 + b.q() * k, w = (b.q() - 0.5) * k * 0.6; return [t[0] * q * (1 + w), t[1] * q, t[2] * q * (1 - w)]; };

// ---- leaves ---------------------------------------------------------------------------------
interface Form { /** Share of its length that is stalk. */ stalk?: number; /** Where along it is widest. */ mid?: number; /** How far its sides rise from the rib. */ cup?: number; /** Waves along the edge. */ ruff?: number; n?: number; sway?: number }
/** One leaf: it leaves the root pointing up, arches over and falls. `a` says which way, `up` and `fall` how steeply it starts and ends. */
export function leaf(b: Builder, x: number, y: number, z: number, a: number, len: number, wide: number, up: number, fall: number, t: TintIn, o: Form = {}) {
  const c = Math.cos(a), s = Math.sin(a), stalk = o.stalk ?? 0, mid = ((o.mid ?? 0.5) - stalk) / (1 - stalk), cup = o.cup ?? 0.3, ruff = o.ruff ?? 0, ph = b.q() * TAU, roll = (b.q() - 0.5) * 0.45, sway = o.sway ?? 0.05;
  const half = (v: number) => { const q = (v - stalk) / (1 - stalk); return q <= 0 ? 0.07 : 0.07 * (1 - q) + 0.93 * Math.sin((q < mid ? q / mid : (1 - q) / (1 - mid)) * Math.PI * 0.5) ** 0.85; };
  b.lesser(() => b.drape((u, v) => { const e = (u - 0.5) * 2, w = e * half(v) * wide * 0.5, r = len * v; return [x + c * r - s * w, y + len * (up * v - (up + fall) * 0.5 * v * v) + Math.abs(w) * cup + ruff * wide * Math.abs(e) * Math.sin(v * 11 + ph + (e > 0 ? 1.7 : 0)) + w * roll, z + s * r + c * w]; }, 2, o.n ?? 4, M.leaf, t, { share: true, uv: (u, v) => [u * wide, v * len], ao: (_u, v) => 0.5 + 0.5 * Math.min(1, v * 3), wind: (_u, v) => sway * v }));
}
const GREEN: V = [0.42, 0.64, 0.27], BLUE: V = [0.5, 0.68, 0.46], PURPLE: V = [0.58, 0.37, 0.5];
export const HEADS: readonly V[] = [GREEN, BLUE, PURPLE];
/** A heart of leaves folded one over another and the open ones round it. */
export function cabbage(b: Builder, x: number, y: number, z: number, s: number, t: V) {
  const a = b.q() * TAU, R = 0.1 * s, h: V = [t[0] * 1.3, t[1] * 1.22, t[2] * 1.2]; b.lesser(() => { for (let k = 0; k < 5; k++) { const g0 = a + k * TURN, r = R * (0.94 + k * 0.022); b.drape((u, v) => { const g = g0 - (u - 0.5) * 2.3 * (1 - 0.25 * v), e = v * 2 - 0.5, q = r * (1 + 0.05 * Math.sin(u * 9 + k) * v); return [x + Math.cos(g) * Math.cos(e) * q, y + R * 0.85 + Math.sin(e) * q * 0.92, z + Math.sin(g) * Math.cos(e) * q]; }, 4, 4, M.leaf, near(b, h, 0.14), { share: true, uv: (u, v) => [u * 0.2, v * 0.2] }); } });
  for (let k = 0; k < 8; k++) leaf(b, x, y + 0.01, z, a + k * TURN, (0.25 - k * 0.008) * s, 0.21 * s, 0.55 + (k % 3) * 0.38, 0.35, near(b, t), { stalk: 0.08, mid: 0.66, cup: 0.42, ruff: 0.05, n: 5, sway: 0.02 });
}
const leek = (b: Builder, x: number, y: number, z: number, s: number) => { const a = b.q() * TAU; b.tube([[x, y - 0.03, z], [x, y + 0.05 * s, z], [x, y + 0.13 * s, z]], (k) => (0.017 - 0.002 * k) * s, M.leaf, [0.98, 1.04, 0.78], 7); for (let k = 0; k < 7; k++) leaf(b, x, y + (0.07 + k * 0.012) * s, z, a + (k % 2) * Math.PI + (b.q() - 0.5) * 0.35, (0.23 - k * 0.012) * s, 0.04 * s, 2.3 + k * 0.28, 0.9, near(b, [0.46, 0.66, 0.46]), { mid: 0.2, cup: 0.9, n: 5 }); };
const turnip = (b: Builder, x: number, y: number, z: number, s: number) => { const a = b.q() * TAU; mound(b, x, y - 0.02, z, 0.05 * s, 0.05 * s, 0.05 * s, M.wax, [0.9, 0.5, 0.72], 10, 3, 0.02); for (let k = 0; k < 8; k++) leaf(b, x, y + 0.02 * s, z, a + k * TURN, (0.2 - k * 0.006) * s, 0.085 * s, 2.1 - (k % 3) * 0.5, 0.9, near(b, GREEN), { stalk: 0.28, mid: 0.72, ruff: 0.09, n: 6 }); };
/** Ribbed and sunk at the stalk. */
export function pumpkin(b: Builder, x: number, y: number, z: number, r: number, t: V = [1.12, 0.62, 0.24]) {
  const c = near(b, t, 0.3), p = b.q() * TAU, h = r * 0.74; b.lesser(() => { b.drape((u, v) => { const g = -u * TAU, e = (v - 0.5) * Math.PI, q = Math.cos(e) ** 0.75, k = r * q * (0.9 + 0.1 * Math.abs(Math.sin(g * 4 + p)) ** 0.6); return [x + Math.cos(g) * k, y + h * (1 + Math.sin(e) * (1 - 0.24 * (1 - q))), z + Math.sin(g) * k]; }, 24, 8, M.wax, c, { uv: (u, v) => [u * r * 5, v * r * 3], tone: (u) => 0.82 + 0.2 * Math.abs(Math.sin(-u * TAU * 4 + p)) ** 0.5, ao: (_u, v) => (v < 0.2 ? 0.6 : v > 0.93 ? 0.75 : 1) }); b.tube([[x, y + h * 1.7, z], [x + 0.006, y + h * 1.76 + 0.03, z], [x + 0.03, y + h * 1.76 + 0.05, z + 0.01]], (k) => 0.013 - 0.004 * k, M.wood, 0.75, 6); });
}
/** It creeps along the ground with a leaf at every joint. */
function gourd(b: Builder, x: number, y: number, z: number, s: number) {
  const a = b.q() * TAU, p: V[] = [[x, y, z]]; let g = a; for (let k = 1; k < 7; k++) { g += (b.q() - 0.5) * 1.1; const q = p[k - 1], X = q[0] + Math.cos(g) * 0.1 * s, Z = q[2] + Math.sin(g) * 0.1 * s; p.push([X, b.ground(X, Z) + 0.05 + (y - b.ground(x, z)) * 0.6, Z]); } b.tube(p, 0.007, M.leaf, [0.5, 0.62, 0.34], 5);
  for (let k = 0; k < 7; k++) leaf(b, p[k][0], p[k][1], p[k][2], g + k * 2.1, (0.2 + b.q() * 0.05) * s, 0.25 * s, 1.15, 0.7, near(b, GREEN), { stalk: 0.36, mid: 0.68, cup: 0.22, ruff: 0.08, n: 5 }); if (b.q() < 0.65) pumpkin(b, x + Math.cos(a + 2.4) * 0.13, y - 0.05, z + Math.sin(a + 2.4) * 0.13, 0.15 * s * (0.8 + b.q() * 0.45));
}
/** Poles leaning on each other with beans climbing them. */
function beans(b: Builder, x: number, z0: number, z1: number) {
  const n = Math.round((z1 - z0) / 0.62), g = b.ground(x, (z0 + z1) / 2); for (let k = 0; k <= n; k++) for (const s of [-1, 1]) {
    const z = z0 + ((z1 - z0) * k) / n, A: V = [x + s * 0.26, g - 0.1, z + (b.q() - 0.5) * 0.06], B: V = [x - s * 0.05, g + 1.8 + b.q() * 0.1, z + (b.q() - 0.5) * 0.05], at = (h: number, r = 0, a = 0): V => [A[0] + (B[0] - A[0]) * h + Math.cos(a) * r, A[1] + (B[1] - A[1]) * h, A[2] + (B[2] - A[2]) * h + Math.sin(a) * r], top = 0.72 + b.q() * 0.24, ph = b.q() * TAU, wound: V[] = []; b.tube([A, at(0.5, 0.008, ph), B], (q) => 0.014 - 0.005 * q, M.bark, 0.85, 6);
    for (let i = 0; i <= 14; i++) { const h = 0.05 + ((top - 0.05) * i) / 14; wound.push(at(h, 0.018, ph + h * 24)); } b.tube(wound, 0.0042, M.leaf, [0.5, 0.64, 0.34], 4);
    for (let j = 0; j < 10; j++) { const h = 0.08 + ((top - 0.08) * (j + b.q() * 0.5)) / 10, a = ph + j * TURN, p = at(h, 0.018, a); leaf(b, p[0], p[1], p[2], a, 0.12 + b.q() * 0.05, 0.125, 0.55, 1.5, near(b, [0.48, 0.7, 0.3]), { stalk: 0.24, mid: 0.5, cup: -0.14, n: 4, sway: 0.1 }); if (j > 2 && j % 3 === 0) b.tube([p, [p[0] + Math.cos(a + 1) * 0.02, p[1] - 0.06, p[2] + Math.sin(a + 1) * 0.02], [p[0] + Math.cos(a + 1) * 0.02, p[1] - 0.13, p[2] + Math.sin(a + 1) * 0.03]], (q) => 0.0065 * Math.sin((0.1 + q * 0.85) * Math.PI) + 0.001, M.leaf, [0.56, 0.78, 0.36], 5); }
  }
  b.tube([[x, g + 1.72, z0 - 0.12], [x + 0.01, g + 1.7, (z0 + z1) / 2], [x, g + 1.73, z1 + 0.12]], 0.013, M.bark, 0.8, 6); b.solid(x, g - 0.2, (z0 + z1) / 2, 0.5, 1.8, z1 - z0, 0, false, true);
}

// ---- earth and hurdles ------------------------------------------------------------------------
/** Earth turned over in ridges, one for each row, crumbling into the grass where it ends. */
function tilled(b: Builder, rows: readonly number[], z0: number, z1: number, wide: number) {
  const x0 = rows[0] - wide, x1 = rows[rows.length - 1] + wide, W = x1 - x0, L = z1 - z0, ph = b.q() * 9, high = (x: number, z: number) => { let h = 0; for (const r of rows) { const d = Math.abs(x - r) / 0.31; if (d < 1) h = Math.max(h, 0.13 * Math.cos(d * Math.PI * 0.5) ** 0.8); } return h + 0.016 * Math.sin(x * 23 + z * 5 + ph) * Math.sin(z * 9 + ph * 2) + 0.012 * Math.sin(z * 21 - x * 7); };
  const edge = (x: number, z: number) => { const d = Math.min(x - x0, x1 - x, z - z0, z1 - z) + 0.05 * Math.sin(x * 9 + z * 11 + ph), k = Math.min(1, Math.max(0, d / 0.17)); return k * k * (3 - 2 * k); };
  b.drape((u, v) => { const x = x0 + u * W, z = z1 - v * L, k = edge(x, z); return [x, b.ground(x, z) - 0.07 * (1 - k) + (0.02 + high(x, z)) * k, z]; }, Math.round(W / 0.1), Math.round(L / 0.2), M.dirt, 1, { uv: (u, v) => [u * W, v * L], ts: (u, v) => { const q = 0.5 + 0.2 * Math.min(1, high(x0 + u * W, z1 - v * L) / 0.12); return [q, q * 0.95, q * 0.9]; }, ao: (u, v) => 0.62 + 0.38 * Math.min(1, high(x0 + u * W, z1 - v * L) / 0.1) });
}
/** Hurdles: stakes with rods woven between them. `gate` leaves a stretch open: which side and from where to where along it. */
export function wattle(b: Builder, pts: P2[], h = 0.72, gate?: [side: number, from: number, to: number]) {
  const rods = Math.round(h / 0.058); for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, runs: P2[] = gate && gate[0] === i ? [[0, gate[1]], [gate[2], L]] : [[0, L]];
    for (const [f, t] of runs) {
      const D = t - f; if (D < 0.2) continue; const n = Math.max(1, Math.round(D / 0.43)), at: V[] = []; for (let k = 0; k <= n; k++) { const q = f + (D * k) / n, x = x0 + ux * q, z = z0 + uz * q, g = b.ground(x, z), tall = h + 0.05 + b.q() * 0.12, lx = (b.q() - 0.5) * 0.05, lz = (b.q() - 0.5) * 0.05; at.push([x, g, z]); b.tube([[x, g - 0.2, z], [x + lx * 0.5, g + tall * 0.5, z + lz * 0.5], [x + lx, g + tall, z + lz], [x + lx, g + tall + 0.004, z + lz]], (q2) => (q2 > 0.9 ? 0.002 : 0.023 - 0.004 * q2), M.bark, 0.8 + b.q() * 0.3, 6); }
      b.lesser(() => { for (let j = 0; j < rods; j++) { const y = 0.05 + ((j + 0.2) * (h - 0.05)) / rods, r = 0.016 + b.q() * 0.008, pts2: V[] = [], T = 0.66 + b.q() * 0.55, wild = b.q() < 0.3 ? 0.03 : 0.01; for (let k = 0; k <= n; k++) { const s = ((k + j) % 2 ? 1 : -1) * (0.022 + r * 0.5), e = k === 0 ? -0.04 - b.q() * 0.05 : k === n ? 0.04 + b.q() * 0.05 : 0; pts2.push([at[k][0] - uz * s + ux * e, at[k][1] + y + (b.q() - 0.5) * wild, at[k][2] + ux * s + uz * e]); } b.tube(pts2, r, M.bark, [T * 1.06, T, T * 0.9], 5); } });
      for (let k = 0; k < n; k += 2) { const p = at[k], q = at[Math.min(n, k + 2)]; b.solid((p[0] + q[0]) / 2, Math.min(p[1], q[1]) - 0.3, (p[2] + q[2]) / 2, 0.1, h + 0.34 + Math.abs(p[1] - q[1]), Math.hypot(q[0] - p[0], q[2] - p[2]) + 0.06, Math.atan2(ux, uz), false, true); }
    }
  }
}
/** A fenced kitchen garden, `w` across and `d` deep, with the gate at the front. */
export function garden(b: Builder, w: number, d: number, sort = 0) {
  b.bed(0, 0, w - 0.2, d - 0.2); const W = w / 2, D = d / 2; wattle(b, [[-W, D], [W, D], [W, -D], [-W, -D], [-W, D]], 0.7, [0, W - 0.55, W + 0.55]);
  const n = Math.max(2, Math.floor((w - 0.9) / 0.78)), gap = (w - 0.9) / n, z0 = -D + 0.4, z1 = D - 0.72, L = z1 - z0, rows = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap); tilled(b, rows, z0 - 0.12, z1 + 0.12, 0.4);
  rows.forEach((x, i) => {
    const k = (i + sort) % 5; if (k === 3) { beans(b, x, z0 + 0.25, z1 - 0.25); return; } const step = [0.48, 0.19, 0.3, 1, 0.7][k], m = Math.floor(L / step);
    for (let j = 0; j < m; j++) { if (b.q() < 0.07) continue; const z = z0 + (j + 0.5) * (L / m), X = x + (b.q() - 0.5) * 0.05, y = b.ground(X, z) + 0.13, s = 0.85 + b.q() * 0.35; if (k === 0) cabbage(b, X, y - 0.02, z, s, i % 2 ? BLUE : i % 3 ? GREEN : PURPLE); else if (k === 1) leek(b, X, y, z, s); else if (k === 2) turnip(b, X, y, z, s); else gourd(b, X, y, z, s); }
  });
  { const x = W - 0.36, z = D - 0.42, g = b.ground(x, z); tub(b, x, g, z, 0.115, 0.145, 0.25, 0.85, { h: 0.78, layer: M.glaze, t: [0.24, 0.34, 0.36] }); const p: V[] = []; for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI; p.push([x + Math.cos(a) * 0.145, g + 0.235 + Math.sin(a) * 0.03, z + Math.sin(a) * 0.15]); } b.tube(p, 0.006, M.iron, 1, 5); b.solid(x, g - 0.05, z, 0.27, 0.31, 0, 0, true); }
  { const x = -W + 0.3, z = D - 0.36, g = b.ground(x, z); b.beam([x, g + 0.16, z], [x - 0.13, g + 1.18, z + 0.1], 0.03, M.wood, 0.95, 0.03, false); b.beam([x + 0.012, g + 0.18, z - 0.01], [x + 0.045, g - 0.08, z - 0.035], 0.15, M.iron, 0.9, 0.02, false); b.beam([x - 0.2, g + 1.18, z + 0.1], [x - 0.06, g + 1.18, z + 0.1], 0.028, M.wood, 0.85, 0.028, false); }
  b.perch('work', (0.5 - (n % 2) / 2) * gap + 0.39, b.ground(0, 0), D - 0.6, Math.PI, 'Knead');
}
/** Forgotten: the fence down in places and the weeds grown through. */
export function ruined(b: Builder, w: number, d: number) { const W = w / 2, D = d / 2; wattle(b, [[-W, D], [-W, -D], [W * 0.2, -D]], 0.58); wattle(b, [[W, -D * 0.2], [W, D], [W * 0.5, D]], 0.46); for (let k = 0; k < 11; k++) { const x = (b.r() - 0.5) * w * 0.8, z = (b.r() - 0.5) * d * 0.8, y = b.ground(x, z), dock = k % 3 === 0, s = 0.8 + b.q() * 0.5; for (let j = 0; j < (dock ? 7 : 9); j++) if (dock) leaf(b, x, y, z, j * TURN, (0.26 + b.q() * 0.1) * s, 0.12 * s, 1.5, 0.9, near(b, [0.46, 0.56, 0.24]), { stalk: 0.2, mid: 0.6, ruff: 0.1, n: 5 }); else leaf(b, x + (b.q() - 0.5) * 0.12, y + 0.06 * j, z + (b.q() - 0.5) * 0.12, j * TURN, 0.15 * s, 0.07, 0.5, 0.9, near(b, [0.4, 0.55, 0.24]), { stalk: 0.12, mid: 0.4, n: 3 }); } }
/** A flower on its stalk, with a pair of leaves. */
export function bloom(b: Builder, x: number, y: number, z: number, h: number, t: V, r = 0.034) {
  const a = b.q() * TAU, lx = Math.cos(a) * h * 0.18, lz = Math.sin(a) * h * 0.18; b.tube([[x, y - 0.02, z], [x + lx * 0.3, y + h * 0.55, z + lz * 0.3], [x + lx, y + h, z + lz]], 0.0032, M.leaf, [0.4, 0.56, 0.26], 4); for (let k = 0; k < 6; k++) leaf(b, x + lx, y + h, z + lz, a + (k / 6) * TAU, r, r * 0.95, 0.7, 0.3, near(b, t, 0.16), { mid: 0.62, cup: 0.3, n: 2, sway: 0.02 }); mound(b, x + lx, y + h, z + lz, r * 0.27, r * 0.3, r * 0.27, M.wax, [1.1, 0.8, 0.26], 6, 2); for (const s of [0.6, 2.9]) leaf(b, x, y + h * 0.12, z, a + s, h * 0.42, h * 0.12, 1.6, 0.5, near(b, GREEN), { n: 3 });
}

// ---- bees -------------------------------------------------------------------------------------
/** Straw hives: a rope of straw wound round on itself and sewn, each with its way in below. */
export function hives(b: Builder, n = 3) {
  const L = n * 0.62 + 0.24, g = b.ground(0, 0), C = 13, H = 0.36, prof: Ring[] = [[0.2, 0]]; for (let i = 0; i <= C * 2; i++) { const v = i / (C * 2), r = 0.216 * (1 - v ** 2.7) ** 0.58; prof.push([Math.max(0.006, r + (i % 2 ? 0.007 : -0.004)), H * v]); } prof.push([0, H + 0.004]);
  b.box(0, g + 0.4, 0.09, L, 0.055, 0.27, M.wood, { along: true, t: 0.85 }); b.box(0, g + 0.398, -0.17, L - 0.03, 0.055, 0.24, M.wood, { along: true, t: 0.78 }); for (const s of [-1, 1]) for (const e of [-1, 1]) b.beam([s * (L / 2 - 0.26), g + 0.4, e * 0.12], [s * (L / 2 - 0.18), g - 0.15, e * 0.24], 0.07, M.bark, 0.75);
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * 0.62 + (b.q() - 0.5) * 0.04, y = g + 0.455, q = 0.94 + b.q() * 0.12, t: V = [1.22 * q, 1.02 * q, 0.7 * q]; b.turned(x, y, 0, prof, M.thatch, { t, seg: 22, off: 0.015, solid: false, ao: (i) => (i % 2 ? 1 : 0.72) });
    b.lesser(() => { b.turned(x, y + 0.028, 0.196, [[0.034, 0], [0.034, 0.024], [0.034, 0.024], [0, 0.024]], M.thatch, { t: 0.07, dir: [0, 0, 1], seg: 10, solid: false }); for (let j = 0; j < 12; j++) { const a = j * 0.52 + b.q() * 0.2, i = 2 + ((j * 7) % (C * 2 - 8)), [r, h] = prof[i]; b.tube([[x + Math.sin(a) * r, y + h - 0.012, Math.cos(a) * r], [x + Math.sin(a + 0.03) * (r + 0.008), y + h + 0.012, Math.cos(a + 0.03) * (r + 0.008)], [x + Math.sin(a + 0.06) * r * 0.985, y + h + 0.036, Math.cos(a + 0.06) * r * 0.985]], 0.003, M.bark, 0.9, 4); } });
    if (k === n - 1) b.turned(x, y + 0.12, 0, [[0.29, 0], [0.2, 0.15], [0.09, 0.32], [0.045, 0.38], [0.055, 0.42], [0.07, 0.5], [0, 0.49]], M.thatch, { t: [0.98, 0.84, 0.62], seg: 18, off: 0.04, solid: false }); // a cap of straw for the rain
  }
  b.solid(0, g + 0.455, 0, L - 0.2, 0.36, 0.43);
}
