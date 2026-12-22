import { Builder, M, type TintIn } from '../gfx/build.js';

export interface Spots {
  /** x, z, yaw, quality: local to the place. */
  chests: Array<[number, number, number, number]>;
  /** Sentries standing on platforms: x, y, z, yaw. */
  posts: Array<[number, number, number, number]>;
  /** Free lots for the owner's buildings. */
  plots: Array<[number, number, number]>;
  /** Where the holding's leader waits. */
  chief: [number, number];
}
const TAU = Math.PI * 2, LIME: TintIn[] = [[1.32, 1.27, 1.15], [1.28, 1.14, 0.94], [1.2, 1.2, 1.14], [1.3, 1.08, 0.86]];

// ---- parts -------------------------------------------------------------------------
export function windowAt(b: Builder, x: number, y: number, z: number, w = 0.8, h = 1, shutters = true) {
  b.box(x, y, z - 0.03, w, h, 0.06, M.glow, { t: [0.4 + b.r(), 0.4 + b.r(), 0.4 + b.r()] });
  b.box(x, y - 0.1, z + 0.03, w + 0.28, 0.11, 0.2, M.wood, { t: 0.75, along: true }); b.box(x, y + h, z + 0.02, w + 0.22, 0.12, 0.12, M.wood, { t: 0.75, along: true });
  for (const s of [-1, 1]) b.box(x + s * (w / 2 + 0.05), y, z + 0.02, 0.1, h, 0.1, M.wood, { t: 0.75 });
  b.box(x, y, z + 0.01, 0.05, h, 0.05, M.wood, { t: 0.6 }); b.box(x, y + h * 0.52, z + 0.01, w, 0.05, 0.05, M.wood, { t: 0.6 });
  if (shutters) for (const s of [-1, 1]) b.box(x + s * (w + 0.12), y, z + 0.05, w * 0.52, h, 0.05, M.wood, { t: [0.62, 0.8, 0.86] });
}
export function doorAt(b: Builder, x: number, y: number, z: number, w = 1.05, h = 2.1) {
  b.box(x, y, z, w, h, 0.1, M.wood, { t: 0.7 }); b.box(x, y - 0.16, z + 0.45, w + 0.5, 0.16, 0.9, M.stone);
  for (const s of [-1, 1]) b.box(x + s * (w / 2 + 0.09), y, z + 0.03, 0.18, h, 0.2, M.wood, { t: 0.55 }); b.box(x, y + h, z + 0.03, w + 0.4, 0.2, 0.24, M.wood, { t: 0.55, along: true });
  for (const k of [0.3, 0.78]) b.box(x - 0.06, y + h * k, z + 0.06, w * 0.82, 0.07, 0.03, M.iron); b.box(x + w * 0.36, y + h * 0.48, z + 0.09, 0.06, 0.14, 0.07, M.iron);
}
export function house(b: Builder, w: number, d: number, floors: number, o: { roof?: number; wall?: TintIn; stone?: boolean; chimney?: boolean } = {}) {
  const roof = o.roof ?? M.tile, wt = o.wall ?? LIME[Math.floor(b.r() * 4)], F = 2.65, top = 0.5 + floors * F, rise = d * (roof === M.thatch ? 0.52 : 0.46);
  b.solid(0, -1.5, 0, w + 0.2, top + 1.5, d + 0.2); b.solid(0, top, 0, w, rise * 0.75, d * 0.45);
  b.box(0, -1.5, 0, w + 0.3, 2, d + 0.3, M.stone, { t: 0.95 });
  for (let f = 0; f < floors; f++) {
    const j = f ? 0.32 : 0, W = w + j * 2, D = d + j * 2, y = 0.5 + f * F, layer = o.stone && !f ? M.stone : M.plaster, tint = o.stone && !f ? 1 : wt;
    b.box(0, y, 0, W, F, D, layer, { t: tint, ao: f ? 0.75 : 1 });
    if (f) for (let k = 0; k <= Math.floor(W / 0.9); k++) b.box(-W / 2 + 0.12 + k * 0.9 * ((W - 0.24) / (Math.floor(W / 0.9) * 0.9)), y - 0.2, 0, 0.16, 0.2, D + 0.24, M.wood, { t: 0.55 });
    for (let side = 0; side < 4; side++) b.in(0, 0, 0, (side * Math.PI) / 2, () => {
      const L = side % 2 ? D : W, z = (side % 2 ? W : D) / 2, n = Math.max(2, Math.round(L / 1.45)), g = L / n, front = side === 0 && !f;
      const door = front ? Math.floor(n / 2) : -1, wood = 0.62;
      if (layer === M.plaster) {
        for (let k = 0; k <= n; k++) if (!(front && (k === door || k === door + 1)) || true) b.box(Math.max(-L / 2 + 0.1, Math.min(L / 2 - 0.1, -L / 2 + k * g)), y, z + 0.02, k === 0 || k === n ? 0.24 : 0.17, F, 0.09, M.wood, { t: wood });
        b.box(0, y, z + 0.03, L, 0.2, 0.1, M.wood, { t: wood, along: true }); b.box(0, y + F - 0.2, z + 0.03, L + 0.1, 0.22, 0.12, M.wood, { t: wood, along: true });
        for (const s of [0, n - 1]) { const a = -L / 2 + s * g, up = s === 0; b.beam([up ? a + 0.1 : a + g - 0.1, y + 0.2, z + 0.02], [up ? a + g - 0.1 : a + 0.1, y + F - 0.2, z + 0.02], 0.08, M.wood, wood, 0.16); }
      }
      for (let k = 0; k < n; k++) { const x = -L / 2 + (k + 0.5) * g; if (k === door) doorAt(b, x, y, z + 0.06, Math.min(1.05, g - 0.3)); else if (k > 0 && k < n - 1 && (k + f + side) % 2 === (front ? (door + 1) % 2 : 0)) windowAt(b, x, y + 0.95, z + 0.03, Math.min(0.72, g * 0.5), 0.95, f === 0 && g > 1.3); }
    });
  }
  const j = floors > 1 ? 0.32 : 0; b.gable(w + j * 2, d + j * 2, top, rise, roof, M.plaster, { wt, over: 0.6 });
  if (o.chimney !== false) { const cx = w * 0.28 * (b.r() < 0.5 ? -1 : 1); b.box(cx, top - 0.5, -d * 0.2, 0.85, rise + 1.7, 0.75, M.stone); b.box(cx, top + rise + 1.1, -d * 0.2, 1.05, 0.2, 0.95, M.stone, { t: 0.8 }); }
}
export function barrel(b: Builder, x: number, z: number, y = 0) { const g = b.ground(x, z) * (y ? 0 : 1) + y, t = 0.8 + b.r() * 0.4; b.drum(x, g, z, 0.27, 0.34, 0.42, 9, M.wood, { t, cap: false }); b.drum(x, g + 0.42, z, 0.34, 0.27, 0.42, 9, M.wood, { t }); for (const h of [0.14, 0.62]) b.drum(x, g + h, z, 0.325, 0.325, 0.06, 9, M.iron, { cap: false }); b.solid(x, g, z, 0.6, 0.84, 0.6, 0, true); }
export function crate(b: Builder, x: number, z: number, s = 0.8, y = 0) { const g = b.ground(x, z) * (y ? 0 : 1) + y, r = b.r() * 0.8; b.box(x, g, z, s, s, s, M.wood, { rot: r, solid: true }); b.in(x, g, z, r, () => { for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box((i * s) / 2, 0, (j * s) / 2, 0.09, s + 0.02, 0.09, M.wood, { t: 0.6 }); }); }
export function campfire(b: Builder, x: number, z: number) {
  const g = b.ground(x, z); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, s = 0.24 + b.r() * 0.12; b.box(x + Math.cos(a) * 0.75, g - 0.06, z + Math.sin(a) * 0.75, s, 0.22 + b.r() * 0.1, s, M.rock, { rot: a + b.r() }); }
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.3; b.beam([x + Math.cos(a) * 0.6, g + 0.05, z + Math.sin(a) * 0.6], [x - Math.cos(a) * 0.08, g + 0.5, z - Math.sin(a) * 0.08], 0.13, M.bark, 0.5); }
  b.fire(x, g + 0.18, z, 1);
  for (const a of [0.6, 2.7, 4.6]) b.beam([x + Math.cos(a) * 2 - Math.sin(a) * 0.8, g + 0.2, z + Math.sin(a) * 2 + Math.cos(a) * 0.8], [x + Math.cos(a) * 2 + Math.sin(a) * 0.8, g + 0.2, z + Math.sin(a) * 2 - Math.cos(a) * 0.8], 0.38, M.bark);
}
export function torch(b: Builder, x: number, z: number, h = 2.1) { const g = b.ground(x, z); b.box(x, g - 0.3, z, 0.12, h + 0.3, 0.12, M.wood, { t: 0.6 }); b.drum(x, g + h, z, 0.1, 0.2, 0.26, 6, M.iron); b.fire(x, g + h + 0.24, z, 0.42); }
function wallTorch(b: Builder, x: number, y: number, z: number) { b.beam([x, y - 0.35, z], [x, y, z + 0.34], 0.07, M.iron); b.drum(x, y, z + 0.36, 0.08, 0.16, 0.2, 6, M.iron); b.fire(x, y + 0.2, z + 0.36, 0.4); }
export function tent(b: Builder, w = 2.8, l = 3.8, h = 2.2) {
  const W = w / 2, L = l / 2, sl = Math.hypot(W, h), N = h / sl, K = W / sl;
  for (const s of [-1, 1]) { b.quad([W * s, 0, -L], [W * s, 0, L], [0, h, L], [0, h, -L], [N * s, K, 0], M.cloth, 1.12, [0, 0, l, 0, l, -sl, 0, -sl], [0.6, 0.6, 1, 1]); for (const z of [-L, L]) b.beam([W * 1.0 * s, 0, z], [-0.1 * s, h + 0.18, z], 0.07, M.wood); }
  b.quad([-W, 0, -L], [W, 0, -L], [0, h, -L], [0, h, -L], [0, 0, -1], M.cloth, 1, [0, 0, w, 0, W, -h, W, -h], [0.6, 0.6, 1, 1]);
  for (const s of [-1, 1]) b.quad([W * s, 0, L], [W * 0.42 * s, 0, L + 0.18], [0, h, L], [0, h, L], [0, 0, 1], M.cloth, 1.05, [0, 0, 0.8, 0, W, -h, W, -h], [0.6, 0.6, 1, 1]);
  b.beam([0, h + 0.02, -L - 0.2], [0, h + 0.02, L + 0.2], 0.08, M.wood); b.box(0, 0.02, 0, w * 0.8, 0.05, l * 0.9, M.dirt, { t: 0.6 }); b.solid(0, 0, 0, w * 0.75, h * 0.8, l * 0.95);
}
export function pavilion(b: Builder, r = 3.6) {
  b.drum(0, 0, 0, r, r, 2.3, 14, M.cloth, { t: 1.18, cap: false }); b.drum(0, 2.3, 0, r + 0.35, 0.12, 2.3, 14, M.cloth, { t: 1.25 }); b.drum(0, 1.95, 0, r + 0.37, r + 0.36, 0.4, 14, M.banner, { cap: false });
  b.box(0, 4.5, 0, 0.1, 1.9, 0.1, M.wood); b.flag(0.5, 6.3, 0, 0.95, 0.8); b.box(0, 0, r - 0.02, 1.3, 2, 0.1, M.cloth, { t: 0.25 }); b.solid(0, 0, 0, r * 2, 2.6, r * 2, 0, true);
  for (let k = 0; k < 14; k++) { const a = ((k + 0.5) / 14) * TAU; b.beam([Math.cos(a) * (r + 0.35), 2.3, Math.sin(a) * (r + 0.35)], [Math.cos(a) * (r + 1.7), 0, Math.sin(a) * (r + 1.7)], 0.035, M.cloth, 0.7); }
}
export function palisade(b: Builder, pts: Array<[number, number]>, gaps: number[] = [], h = 3.3) {
  for (let i = 0; i < pts.length - 1; i++) {
    if (gaps.includes(i)) continue; const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.34), yaw = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, g = b.ground(x, z), H = h + (b.r() - 0.5) * 0.4, r = 0.155 + b.r() * 0.03, c = 0.8 + b.r() * 0.35; b.drum(x, g - 0.5, z, r, r, H + 0.5, 5, M.bark, { t: c, cap: false }); b.drum(x, g + H, z, r, 0.015, 0.4, 5, M.wood, { t: 1.5 * c, cap: false }); }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, g = b.ground(mx, mz); b.solid(mx, g - 2, mz, 0.5, h + 2.4, L + 0.3, yaw);
    b.beam([ax, b.ground(ax, az) + h * 0.72, az], [bx, b.ground(bx, bz) + h * 0.72, bz], 0.16, M.wood);
  }
}
export function woodTower(b: Builder, h = 6.8) {
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { b.beam([i * 1.75, -0.6, j * 1.75], [i * 1.3, h + 2.5, j * 1.3], 0.26, M.wood, 0.8); b.solid(i * 1.6, -0.5, j * 1.6, 0.4, h, 0.4); }
  for (const y of [0.4, h * 0.5]) for (let s = 0; s < 4; s++) b.in(0, 0, 0, (s * Math.PI) / 2, () => { const a = 1.72 - (y / h) * 0.4, c = 1.72 - ((y + h * 0.42) / h) * 0.4; b.beam([-a, y, a], [c, y + h * 0.42, c], 0.13, M.wood, 0.7); b.beam([a, y, a], [-c, y + h * 0.42, c], 0.13, M.wood, 0.7); });
  b.box(0, h, 0, 3.6, 0.16, 3.6, M.wood, { solid: true });
  for (let s = 0; s < 4; s++) b.in(0, 0, 0, (s * Math.PI) / 2, () => { b.box(0, h + 0.16, 1.72, 3.5, 0.95, 0.08, M.wood, { t: 0.9 }); b.solid(0, h + 0.16, 1.72, 3.5, 1, 0.1, 0, false, true); });
  b.hip(3.1, 3.1, h + 2.5, 1.5, M.tile, 0.5); for (let k = 0; k < h / 0.36; k++) b.box(0, 0.3 + k * 0.36, 2.02, 0.6, 0.06, 0.06, M.wood, { t: 1.2 }); for (const s of [-1, 1]) b.beam([s * 0.32, 0, 2.05], [s * 0.32, h + 0.9, 2], 0.08, M.wood);
}
function wheel(b: Builder, x: number, y: number, z: number, r: number) { for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, c = ((k + 1) / 10) * TAU; b.beam([x, y + Math.sin(a) * r, z + Math.cos(a) * r], [x, y + Math.sin(c) * r, z + Math.cos(c) * r], 0.08, M.wood, 0.7, 0.1); if (k % 2) b.beam([x, y, z], [x, y + Math.sin(a) * r, z + Math.cos(a) * r], 0.05, M.wood); } }
export function cart(b: Builder, load = true) { b.box(0, 0.75, 0, 1.5, 0.08, 2.6, M.wood, { along: true }); for (const s of [-1, 1]) { b.box(s * 0.75, 0.8, 0, 0.06, 0.45, 2.6, M.wood); wheel(b, s * 0.92, 0.55, 0.1, 0.55); b.beam([s * 0.45, 0.8, 1.3], [s * 0.4, 0.55, 3.1], 0.08); } if (load) for (let k = 0; k < 4; k++) b.box((k % 2) * 0.7 - 0.35, 0.82, k * 0.55 - 0.9, 0.6, 0.45, 0.5, k % 3 ? M.cloth : M.wood, { rot: b.r() }); b.solid(0, 0, 0, 1.9, 1.3, 2.7); }
export function well(b: Builder) { b.drum(0, -0.6, 0, 1.15, 1.08, 1.5, 12, M.stone, { cap: false, solid: true }); b.drum(0, 0.9, 0, 1.2, 1.2, 0.12, 12, M.stone, { t: 0.85 }); b.box(0, 0.95, 0, 1.5, 0.09, 1.5, M.wood, { t: 0.12, rot: 0.78 }); for (const s of [-1, 1]) b.box(s * 0.95, 0.9, 0, 0.16, 1.8, 0.16, M.wood); b.beam([-1.1, 2.2, 0], [1.1, 2.2, 0], 0.14, M.wood); b.gable(2.5, 1.7, 2.65, 0.8, M.tile, M.wood, { over: 0.25 }); }
export function stall(b: Builder, cloth = true) { for (const [i, j, h] of [[-1, 1, 2.2], [1, 1, 2.2], [-1, -1, 2.75], [1, -1, 2.75]]) b.box(i * 1.5, -0.2, j * 1, 0.1, h + 0.2, 0.1, M.wood); const l = Math.hypot(2.7, 0.62); b.quad([-1.7, 2.12, 1.35], [1.7, 2.12, 1.35], [1.7, 2.82, -1.3], [-1.7, 2.82, -1.3], [0, 0.97, 0.24], cloth ? M.banner : M.cloth, 1.1, [0, 0, 3.4, 0, 3.4, -l, 0, -l]); b.box(0, 0.82, 0.7, 3, 0.08, 0.85, M.wood, { along: true, solid: true }); for (const s of [-1, 1]) b.box(s * 1.35, 0, 0.7, 0.1, 0.82, 0.7, M.wood); for (let k = 0; k < 6; k++) b.box(-1.2 + k * 0.48, 0.9, 0.7 + (b.r() - 0.5) * 0.3, 0.32, 0.16 + b.r() * 0.18, 0.32, k % 2 ? M.thatch : M.cloth, { rot: b.r(), t: [0.8 + b.r() * 0.7, 0.6 + b.r() * 0.6, 0.5] }); }
export function woodpile(b: Builder, n = 5, l = 4, r = 0.34) { for (let k = 0, row = n, y = r; row > 0; row--, y += r * 1.72) for (let i = 0; i < row; i++, k++) { const x = (i - (row - 1) / 2) * r * 2; log(b, [x, y, -l / 2 + b.r() * 0.3], [x, y, l / 2 - b.r() * 0.3], r); } b.solid(0, 0, 0, n * r * 2, n * r * 1.75, l); }
export function log(b: Builder, a: [number, number, number], c: [number, number, number], r: number) { b.beam(a, c, r * 1.75, M.bark, 0.95, r * 1.4); b.beam(a, c, r * 1.4, M.bark, 0.95, r * 1.75); }
export function forge(b: Builder) {
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(i * 2.8, -0.4, j * 2.1, 0.26, 3.1, 0.26, M.wood, { solid: true }); b.gable(5.8, 4.4, 2.7, 1.9, M.tile, M.wood, { over: 0.55 });
  b.box(-1.5, -0.3, -1.2, 2.1, 1.3, 1.5, M.stone, { solid: true }); b.box(-1.5, 1, -1.5, 1.6, 4.4, 0.95, M.stone); b.fire(-1.5, 1.02, -0.85, 0.55); b.drum(1, 0, 0.3, 0.3, 0.26, 0.62, 8, M.bark, { solid: true }); b.box(1, 0.62, 0.3, 0.62, 0.2, 0.24, M.iron); b.box(1.25, 0.78, 0.3, 0.5, 0.07, 0.18, M.iron); barrel(b, 2.1, -1.4); b.box(-0.2, 0, -2.1, 5.6, 2.6, 0.16, M.wood, { solid: true });
}
export function stoneTower(b: Builder, r: number, h: number, o: { roof?: boolean; seg?: number; torches?: boolean } = {}) {
  const s = o.seg ?? 16; b.drum(0, -3, 0, r + 0.75, r + 0.05, 5.2, s, M.stone, { cap: false, t: 0.95 }); b.drum(0, 2, 0, r, r - 0.12, h - 2, s, M.stone, { cap: false }); b.solid(0, -3, 0, (r + 0.15) * 2, h + 3, (r + 0.15) * 2, 0, true);
  b.drum(0, h * 0.55, 0, r + 0.08, r + 0.08, 0.3, s, M.stone, { t: 0.85, cap: false }); b.drum(0, h - 1, 0, r - 0.1, r + 0.55, 1, s, M.stone, { cap: false, t: 0.9, ao: 0.6 }); b.drum(0, h, 0, r + 0.55, r + 0.55, 0.14, s, M.cobble);
  const n = Math.round((r * TAU) / 1.9); for (let k = 0; k < n; k++) { const a = (k / n) * TAU; b.in(Math.sin(a) * (r + 0.32), h, Math.cos(a) * (r + 0.32), a, () => { b.box(0, 0, 0, ((r + 0.6) * TAU) / n + 0.05, 0.85, 0.45, M.stone); b.box(0, 0.85, 0, 1.02, 0.95, 0.45, M.stone); b.box(0, 1.8, 0, 1.12, 0.1, 0.55, M.stone, { t: 0.8 }); }); }
  for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU + 0.3; b.in(Math.sin(a) * (r - 0.1), 3 + (k % 3) * (h - 6) * 0.33, Math.cos(a) * (r - 0.1), a, () => { b.box(0, 0, 0.06, 0.14, 1.3, 0.14, M.stone, { t: 0.08 }); b.box(0, -0.12, 0.06, 0.5, 0.12, 0.2, M.stone, { t: 0.8 }); }); }
  if (o.roof) { b.drum(0, h + 1.8, 0, r + 0.75, 0.05, r * 1.75, s, M.tile); b.box(0, h + 1.7 + r * 1.75, 0, 0.1, 2.4, 0.1, M.wood); b.flag(0.62, h + 3.9 + r * 1.75, 0, 1.2, 0.95); }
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

/** Gate leaves, separate from the walls so a siege can bring them down. */
export function gateLeaves(b: Builder) { for (const s of [-1, 1]) { b.box(s * 1.38, -0.2, 0, 2.7, 6.2, 0.28, M.wood, { t: 0.72 }); for (const y of [0.7, 2.4, 4.1, 5.4]) b.box(s * 1.38, y, 0.17, 2.6, 0.2, 0.06, M.iron); for (let k = 0; k < 5; k++) b.box(s * (0.3 + k * 0.54), 0.2, 0.17, 0.09, 5.6, 0.05, M.iron); } b.solid(0, -1, 0, 5.6, 8, 0.9); }

// ---- places -----------------------------------------------------------------------------
function castle(b: Builder, S: Spots) {
  const H = 10, X = 62, F = 58, K = -56, C: Array<[number, number]> = [[-X, F], [X, F], [X + 6, 0], [X, K], [-X, K], [-X - 6, 0]];
  for (const [i, j] of [[1, 2], [2, 3], [3, 4], [4, 5], [5, 0]]) curtain(b, C[j][0], C[j][1], C[i][0], C[i][1], H); curtain(b, -X, F, -8, F, H); curtain(b, 8, F, X, F, H);
  C.forEach(([x, z], k) => b.in(x, 0, z, 0, () => stoneTower(b, 5.4, k === 2 || k === 5 ? 16 : 18.5, { roof: k !== 2 && k !== 5 })));
  // gatehouse with a real passage
  for (const s of [-1, 1]) { b.in(s * 7.4, 0, F + 2.4, 0, () => stoneTower(b, 4.3, 17, { roof: true, seg: 14 })); b.box(s * 5, -2, F - 0.5, 4.4, 9, 8, M.stone, { solid: true }); b.in(s * 3.1, 3.2, F + 3.6, 0, () => wallTorch(b, 0, 0, -0.1)); }
  b.box(0, 6.6, F - 0.5, 10, 6.6, 8, M.stone, { solid: true }); for (let k = 0; k < 7; k++) { const a = Math.PI * (k / 7), c = Math.PI * ((k + 1) / 7); b.beam([Math.cos(a) * 2.95, 4.2 + Math.sin(a) * 2.5, F + 3.55], [Math.cos(c) * 2.95, 4.2 + Math.sin(c) * 2.5, F + 3.55], 0.55, M.stone, 1.2, 0.5); }
  for (let k = 0; k < 5; k++) { b.box(-4 + k * 2, 13.2, F + 3.2, 1.05, 1.6, 0.5, M.stone); b.box(-2 + k, 9.4, F + 3.52, 0.12, 1.3, 0.1, M.stone, { t: 0.08 }); } b.flag(0, 12.6, F + 3.7, 2.6, 4.6); b.box(0, 5.9, F - 3.2, 5.6, 0.7, 0.3, M.iron);
  S.posts.push([-20, H, F, 0], [20, H, F, 0], [-40, H, F, 0], [40, H, F, 0], [-7.4, 17.1, F + 2.4, 0], [7.4, 17.1, F + 2.4, 0]);
  for (const s of [-1, 1]) b.in(s * 34, 0, F - 3.1, (s * -Math.PI) / 2, () => stairs(b, H));
  // the keep
  b.in(0, 0, -30, 0, () => {
    const W = 27, D = 20, T = 25; b.box(0, -3, 0, W, T + 3, D, M.stone, { solid: true }); b.box(0, -3, 0, W + 1.3, 5, D + 1.3, M.stone, { t: 0.92 }); for (const y of [8.5, 16.5, T - 1]) b.box(0, y, 0, W + 0.5, 0.36, D + 0.5, M.stone, { t: 0.8 });
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.in((i * W) / 2, 0, (j * D) / 2, 0, () => stoneTower(b, 3, T + 5, { roof: true, seg: 12 }));
    for (let s = 0; s < 4; s++) b.in(0, 0, 0, (s * Math.PI) / 2, () => { const L = s % 2 ? D : W, z = (s % 2 ? W : D) / 2, n = Math.floor(L / 2); for (let k = 0; k < n; k++) { b.box(-L / 2 + (k + 0.5) * (L / n), T, z - 0.1, 1.05, 1.8, 0.5, M.stone); } for (const y of [10, 18]) for (let k = -1; k <= 1; k++) { const x = (k * L) / 3.6; b.box(x, y, z + 0.02, 1.2, 3.2, 0.1, M.glow, { t: [0.4 + b.r(), 0.5, 0.5] }); for (const q of [-1, 1]) b.box(x + q * 0.72, y - 0.1, z + 0.08, 0.24, 3.5, 0.3, M.stone, { t: 1.15 }); b.box(x, y + 3.2, z + 0.08, 1.7, 0.35, 0.36, M.stone, { t: 1.15 }); b.box(x, y - 0.3, z + 0.1, 1.8, 0.22, 0.42, M.stone, { t: 0.9 }); b.box(x, y, z + 0.09, 0.09, 3.2, 0.08, M.iron); b.box(x, y + 1.7, z + 0.09, 1.2, 0.08, 0.08, M.iron); } });
    b.hip(W - 4, D - 4, T + 0.4, 7.5, M.tile, 0.3); for (let k = 0; k < 6; k++) b.box(0, -1, D / 2 + 4.6 - k * 0.7, 8 - k * 0.3, 1.2 + k * 0.28, 0.72, M.stone, { solid: true, t: 1.05 }); b.box(0, 1.6, D / 2 + 0.7, 3.4, 4.6, 0.3, M.wood, { t: 0.6 }); for (const y of [2.4, 3.8, 5.2]) b.box(0, y, D / 2 + 0.88, 3.2, 0.16, 0.06, M.iron); for (const s of [-1, 1]) { b.box(s * 2.1, 1.4, D / 2 + 0.75, 0.8, 5.4, 0.9, M.stone, { t: 1.2 }); b.flag(s * 5.6, 15.4, D / 2 + 0.7, 2.2, 7.5); b.in(s * 3.4, 4.2, D / 2 + 0.75, 0, () => wallTorch(b, 0, 0, 0)); }
    b.box(0, 6.4, D / 2 + 0.75, 5.2, 0.8, 1, M.stone, { t: 1.2 });
  });
  // bailey
  b.in(-46, 0, 12, Math.PI / 2, () => house(b, 16, 7.5, 2, { stone: true })); b.in(47, 0, 14, -Math.PI / 2, () => house(b, 14, 7, 1, { stone: true })); b.in(46, 0, -28, -Math.PI / 2, () => house(b, 11, 7, 2, { stone: true })); b.in(-45, 0, -28, Math.PI / 2, () => forge(b)); b.in(-24, 0, 30, 0, () => well(b));
  for (const [x, z] of [[-14, 6], [14, 6], [-14, 34], [14, 34], [-30, -8], [30, -8]]) torch(b, x, z, 2.4); for (let k = 0; k < 5; k++) { barrel(b, 36 + (k % 3) * 0.8, 40 + (k >> 1) * 0.9); crate(b, -37 + k * 1.1, 45, 0.7 + b.r() * 0.3); }
  for (let k = 0; k < 4; k++) b.in(26 + k * 2.6, b.ground(26, 28), 28, 0, () => { b.box(0, -0.3, 0, 0.14, 1.9, 0.14, M.wood); b.box(0, 1.1, 0, 1.1, 0.12, 0.12, M.wood); b.drum(0, 0.75, 0, 0.24, 0.2, 0.75, 7, M.thatch, { solid: true }); });
  S.chests.push([0, -10, 0, 4], [-50, -6, 1.5, 3], [51, -10, -1.5, 3]); S.chief = [0, -4]; S.plots.push([-26, -6, 0.6], [26, 12, -0.6]);
}
function village(b: Builder, S: Spots) {
  const H: Array<[number, number, number, number, number, number, number]> = [[-24, 20, 1.2, 9, 6.4, 2, M.tile], [-31, -4, 1.7, 8, 6, 1, M.thatch], [-22, -27, 2.4, 9.5, 6.6, 2, M.tile], [2, -36, 3.0, 11, 7.4, 2, M.tile], [26, -26, -2.4, 8, 6, 1, M.thatch], [34, -2, -1.6, 9, 6.4, 2, M.tile], [27, 23, -0.9, 8, 6, 1, M.thatch], [-46, 24, 1.3, 7.5, 5.6, 1, M.thatch], [-48, -20, 1.9, 7.5, 5.6, 1, M.thatch], [50, 20, -1.3, 7.5, 5.8, 1, M.thatch]];
  for (const [x, z, a, w, d, f, r] of H) b.in(x, b.ground(x, z), z, a, () => house(b, w, d, f, { roof: r }));
  b.in(0, b.ground(0, 0), 0, 0.4, () => well(b)); b.in(9, b.ground(9, 9), 9, -2.3, () => stall(b)); b.in(-9, b.ground(-9, 10), 10, 2.2, () => stall(b)); b.in(-12, b.ground(-12, -11), -11, 0.8, () => stall(b, false)); b.in(14, b.ground(14, -13), -13, -0.9, () => forge(b)); b.in(17, b.ground(17, 6), 6, 0.5, () => cart(b)); b.in(-40, b.ground(-40, 8), 8, 2, () => cart(b));
  for (const [x, z] of [[-7, -20], [8, -22], [22, 9], [-18, 7], [5, 22], [-6, 40], [8, 41]]) torch(b, x, z); for (let k = 0; k < 9; k++) barrel(b, 21 + (k % 3) * 0.75 + (k > 5 ? -46 : 0), -15 + (k >> 1) * 0.8 + (k > 5 ? 24 : 0)); for (let k = 0; k < 6; k++) crate(b, 11 + k * 0.95, 14 + b.r(), 0.6 + b.r() * 0.35);
  for (const [x, z] of [[-55, 5], [44, -18], [47, -24]]) { const g = b.ground(x, z); b.drum(x, g, z, 1.5, 1.35, 1.1, 10, M.thatch, { solid: true, cap: false }); b.drum(x, g + 1.1, z, 1.45, 0.1, 1.2, 10, M.thatch); }
  // field fences
  const fence = (x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.2); let p: [number, number, number] | null = null; for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n, g = b.ground(x, z); b.box(x, g - 0.4, z, 0.13, 1.5, 0.13, M.wood); if (p) for (const h of [0.45, 0.88]) b.beam([p[0], p[1] + h, p[2]], [x, g + h, z], 0.09); p = [x, g, z]; } };
  fence(-62, 34, -40, 40); fence(-62, 34, -64, 14); fence(44, 34, 62, 28); fence(62, 28, 64, 6);
  for (const s of [-1, 1]) { b.box(s * 4.2, b.ground(s * 4.2, 50) - 0.5, 50, 0.3, 5, 0.3, M.wood); b.flag(s * 4.2, b.ground(s * 4.2, 50) + 4.3, 50.2, 0.95, 2.6); }
  S.chests.push([-4, -29, 0.2, 2], [36, 8, -1.6, 1]); S.plots.push([-8, 28, 2.9], [14, 34, -2.7], [40, -36, -2.2], [-38, -36, 2.2], [-60, -4, 1.6], [58, 2, -1.6]); S.chief = [2, -14];
}
function camp(b: Builder, S: Spots) {
  const n = 12, R = 27, P: Array<[number, number]> = []; for (let k = 0; k <= n; k++) { const a = ((k + 0.5) / n) * TAU; P.push([Math.sin(a) * R, Math.cos(a) * R]); } palisade(b, P, [n - 1, 5]);
  for (const s of [-1, 1]) b.in(s * 9.4, b.ground(s * 9.4, 23), 23, 0, () => woodTower(b)); S.posts.push([-9.4, b.ground(-9.4, 23) + 6.96, 23, 0], [9.4, b.ground(9.4, 23) + 6.96, 23, 0]);
  b.in(0, b.ground(0, -15), -15, 0, () => pavilion(b)); for (const [x, z, a] of [[-15, -8, 1.2], [-17, 3, 1.5], [15, -8, -1.2], [17, 3, -1.6], [-10, -19, 0.6], [11, -19, -0.6]]) b.in(x, b.ground(x, z), z, a, () => tent(b));
  campfire(b, 0, 1); for (const [x, z] of [[-5, 19], [5, 19], [-6, -9], [6, -9]]) torch(b, x, z); for (let k = 0; k < 6; k++) { barrel(b, 8 + (k % 3) * 0.8, 10 + (k >> 1)); crate(b, -10 - (k % 2), 10 + k * 0.5, 0.75); }
  b.in(-19, b.ground(-19, 11), 11, 0.7, () => cart(b)); b.box(3, b.ground(3, 8) - 0.5, 8, 0.2, 7.5, 0.2, M.wood); b.flag(3.8, b.ground(3, 8) + 6.9, 8, 1.5, 2.2);
  S.chests.push([3.2, -10.4, 0, 2], [-18, -13, 1, 1]); S.plots.push([-9, 34, 0], [22, 30, 0]); S.chief = [0, -8];
}
function mine(b: Builder, S: Spots) {
  b.in(0, 0, -26, 0, () => { for (const [x, z, r, h] of [[0, -9, 12, 9], [-9, -7, 8, 6], [10, -8, 9, 7], [0, -14, 14, 12]]) b.drum(x, -3, z, r, r * 0.45, h + 3, 9, M.rock, { t: 0.8 + b.r() * 0.2 }); b.solid(0, -2, -9, 26, 12, 12); b.box(0, -0.5, 1.4, 3.4, 3.5, 4, M.rock, { t: 0.05 }); for (const s of [-1, 1]) for (const z of [3.4, 1.6]) b.box(s * 1.8, -0.5, z, 0.32, 3.7, 0.32, M.wood); for (const z of [3.4, 1.6]) b.box(0, 3.1, z, 4.6, 0.36, 0.36, M.wood, { along: true }); b.fire(-2.1, 2.3, 3.9, 0.4); });
  for (const s of [-0.45, 0.45]) b.beam([s, b.ground(0, -22) + 0.06, -22], [s, b.ground(0, 2) + 0.06, 2], 0.09, M.iron); for (let k = 0; k < 22; k++) b.box(0, b.ground(0, -22 + k * 1.1) - 0.04, -22 + k * 1.1, 1.5, 0.09, 0.22, M.wood);
  b.in(0, b.ground(0, -8), -8, 0, () => { b.box(0, 0.35, 0, 1.1, 0.75, 1.7, M.iron, { solid: true }); b.box(0, 1, 0, 0.95, 0.25, 1.5, M.rock, { t: [1.2, 0.8, 0.6] }); });
  for (const [x, z, a] of [[-18, -6, 1.3], [-19, 6, 1.6], [18, 8, -1.8]]) b.in(x, b.ground(x, z), z, a, () => tent(b)); b.in(17, b.ground(17, -9), -9, -1.4, () => house(b, 8, 5.6, 1, { stone: true })); campfire(b, -8, 6); b.in(10, b.ground(10, 14), 14, 0.4, () => woodTower(b)); S.posts.push([10, b.ground(10, 14) + 6.96, 14, 0.4]);
  for (const [x, z] of [[-4, -18], [4, -18], [6, 4], [-10, 18]]) torch(b, x, z); for (const [x, z] of [[8, -2], [9.5, 0.5], [7, 1]]) { const g = b.ground(x, z); b.drum(x, g - 0.1, z, 1.3, 0.3, 0.9, 8, M.rock, { t: [1.1, 0.75, 0.6] }); } b.in(-12, b.ground(-12, -12), -12, 1, () => cart(b));
  b.box(5, b.ground(5, 18) - 0.5, 18, 0.2, 7, 0.2, M.wood); b.flag(5.8, b.ground(5, 18) + 6.3, 18, 1.5, 2.2); S.chests.push([14, -14, -1.2, 2], [-3.5, -21, 0.2, 2]); S.plots.push([-24, 20, 2.2], [26, 20, -2.2]); S.chief = [2, -4];
}
function mill(b: Builder, S: Spots) {
  b.in(-6, b.ground(-6, -10), -10, 0.2, () => { for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.box(-6 + k * 4, -0.4, s * 3.4, 0.3, 3.8, 0.3, M.wood, { solid: true }); b.gable(13, 7.4, 3.4, 2.7, M.tile, M.wood, { over: 0.8 }); b.box(0, 0.5, 0, 9, 0.3, 0.8, M.wood, { solid: true, along: true }); log(b, [-3.5, 1.15, 0], [2.5, 1.15, 0], 0.36); b.drum(3.2, 0.8, -0.03, 0.02, 0.02, 0.1, 4, M.iron); wheel(b, 3, 1, 0, 0.7); });
  for (const [x, z, a, n] of [[14, -12, 0.3, 5], [20, -2, 1.5, 4], [-20, 2, 1.2, 5], [4, 14, 0.2, 3]]) b.in(x, b.ground(x, z), z, a, () => woodpile(b, n, 5)); b.in(-20, b.ground(-20, -18), -18, 1.3, () => house(b, 8, 6, 1, { roof: M.thatch })); b.in(18, b.ground(18, 14), 14, -1.8, () => tent(b)); b.in(24, b.ground(24, 8), 8, -1.5, () => tent(b)); campfire(b, 8, 4); b.in(-8, b.ground(-8, 9), 9, 0.7, () => cart(b, false));
  b.in(-14, b.ground(-14, 20), 20, 0, () => woodTower(b)); S.posts.push([-14, b.ground(-14, 20) + 6.96, 20, 0]); for (const [x, z] of [[0, -3], [-13, -3], [6, 22]]) torch(b, x, z); for (let k = 0; k < 8; k++) { const x = 26 - k * 1.7, z = 24 + b.r() * 4, g = b.ground(x, z); b.drum(x, g - 0.2, z, 0.34, 0.28, 0.6, 8, M.bark, { solid: true }); }
  b.box(-2, b.ground(-2, 18) - 0.5, 18, 0.2, 7, 0.2, M.wood); b.flag(-1.2, b.ground(-2, 18) + 6.3, 18, 1.5, 2.2); S.chests.push([-14, -14, 0.8, 1], [22, 3, -1.6, 2]); S.plots.push([-28, 12, 1.6], [2, 30, 3]); S.chief = [2, 0];
}
/** Clinker-built hull lofted from stations, `L` metres long. */
export function ship(b: Builder, L: number, B: number, sail = true, dragon = false) {
  const n = 14, sec = (t: number) => { const k = Math.pow(Math.sin(Math.PI * Math.min(0.985, Math.max(0.015, t))), 0.62); return { w: (B / 2) * k, top: 1.15 + 1.7 * Math.pow(Math.abs(t - 0.5) * 2, 2.6) * (dragon ? 1.25 : 1), keel: -0.85 + 1.5 * Math.pow(Math.abs(t - 0.5) * 2, 5) }; }, R = 6;
  const pt = (t: number, q: number, s: number): [number, number, number] => { const c = sec(t), v = q / R; return [s * c.w * Math.pow(Math.sin((v * Math.PI) / 2), 0.7), c.keel + (c.top - c.keel) * (1 - Math.cos((v * Math.PI) / 2)) ** 0.8, (t - 0.5) * L]; };
  for (let i = 0; i < n; i++) for (let q = 0; q < R; q++) for (const s of [-1, 1]) { const a = i / n, e = (i + 1) / n; b.quad(pt(a, q, s), pt(e, q, s), pt(e, q + 1, s), pt(a, q + 1, s), [s * 0.8, -0.5 + q * 0.14, 0], M.wood, q % 2 ? 0.75 : 0.95, [0, a * L, 0, e * L, 0.32, e * L, 0.32, a * L]); }
  for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, p = pt(a, R, 1), q = pt(e, R, 1), y = 0.35; b.quad([-p[0] * 0.92, y, p[2]], [p[0] * 0.92, y, p[2]], [q[0] * 0.92, y, q[2]], [-q[0] * 0.92, y, q[2]], [0, 1, 0], M.wood, 1.1, [0, 0, p[0] * 2, 0, q[0] * 2, L / n, 0, L / n], [0.7, 0.7, 0.7, 0.7]); for (const s of [-1, 1]) b.beam([p[0] * s, p[1], p[2]], [q[0] * s, q[1], q[2]], 0.15, M.wood, 0.7); }
  for (const e of [0, 1]) { const p = pt(e, 0, 1), y = sec(e).top; b.beam([0, p[1] - 0.1, p[2]], [0, y + 1.2, p[2] + (e ? 0.7 : -0.7)], 0.26, M.wood, 0.7); if (dragon) { const z = p[2] + (e ? 0.7 : -0.7); b.beam([0, y + 1.1, z], [0, y + 1.7, z + (e ? 0.75 : -0.35)], 0.24, M.wood, 0.9); } }
  if (sail) { b.box(0, 0, 0.4, 0.24, L * 0.52, 0.24, M.wood); b.beam([-B * 0.95, L * 0.46, 0.4], [B * 0.95, L * 0.46, 0.4], 0.16, M.wood); b.flag(0, L * 0.45, 0.6, B * 1.75, L * 0.3, 1, M.cloth); for (const s of [-1, 1]) for (const z of [-L * 0.3, L * 0.32]) b.beam([0, L * 0.5, 0.4], [s * sec(0.5).w * 0.9, 1.1, z], 0.035, M.cloth, 0.5); b.flag(0.6, L * 0.55, 0.4, 1.1, 0.6); }
  if (dragon) for (let k = 0; k < 7; k++) for (const s of [-1, 1]) { const t = 0.24 + k * 0.085, c = sec(t); b.in(s * (c.w + 0.08), c.top - 0.32, (t - 0.5) * L, (s * Math.PI) / 2, () => { b.drum(0, 0, 0, 0.02, 0.02, 0.01, 3, M.iron); b.box(0, -0.35, 0, 0.7, 0.7, 0.07, k % 2 ? M.banner : M.wood); b.box(0, -0.09, 0.05, 0.18, 0.18, 0.07, M.iron); }); }
}
function port(b: Builder, S: Spots) {
  for (const [x, z, a, w, d, f] of [[-26, -12, 1.2, 12, 7.5, 2], [-30, 8, 1.6, 9, 6.4, 2], [-20, 28, 2.2, 9, 6, 1], [20, -30, 0, 14, 7.5, 1], [-6, -36, 0.2, 9, 6.4, 2], [34, -14, -0.4, 8, 6, 1]]) b.in(x, b.ground(x, z), z, a, () => house(b, w, d, f, { stone: true }));
  let shore = 20; while (shore < 150 && b.ground(0, shore) > -3.1) shore += 1.5; // sea level is 3.6 below the yard
  const y = -1.9; for (const x of [-10, 12]) { const L = 46, z0 = shore - 12; b.box(x, y - 0.12, z0 + L / 2, 4, 0.14, L, M.wood, { solid: true }); for (let k = 0; k <= 11; k++) for (const s of [-1, 1]) { b.drum(x + s * 1.9, y - 6, z0 + (k * L) / 11, 0.17, 0.15, k % 3 ? 6.1 : 7, 6, M.bark); } for (let k = 0; k < 6; k++) b.box(x, y - (k + 1) * -0.3, z0 - k * 0.55 + 0.2, 3.4, 0.2, 0.6, M.wood, { solid: true }); for (const k of [0.35, 0.8]) { b.box(x + 1.6, y, z0 + L * k, 0.12, 2, 0.12, M.wood); b.drum(x + 1.6, y + 2, z0 + L * k, 0.1, 0.18, 0.24, 6, M.iron); b.fire(x + 1.6, y + 2.24, z0 + L * k, 0.4); } crate(b, x - 1, z0 + 20, 0.8, y); barrel(b, x - 1.2, z0 + 22, y); }
  b.in(1.2, -3.35, shore + 20, 0, () => ship(b, 21, 5.6)); b.in(20, -3.35, shore + 12, 0.1, () => ship(b, 9, 2.6, false));
  b.in(26, b.ground(26, 10), 10, 0, () => { b.box(0, -0.5, 0, 0.5, 7.5, 0.5, M.wood, { solid: true }); b.beam([0, 6.6, -1.5], [0, 8.6, 5.5], 0.32, M.wood); b.beam([0, 3, 0], [0, 7.7, 2.6], 0.2, M.wood); b.beam([0, 8.5, 5.3], [0, 3, 5.3], 0.04, M.cloth, 0.4); b.box(0, 2.1, 5.3, 1, 0.9, 1, M.wood); });
  for (let k = 0; k < 14; k++) (k % 2 ? crate : barrel)(b, 8 + (k % 5) * 1.05, 14 + Math.floor(k / 5) * 1.05); b.in(-4, b.ground(-4, 6), 6, 0.6, () => stall(b)); b.in(8, b.ground(8, -6), -6, -0.7, () => stall(b, false)); b.in(-12, b.ground(-12, 16), 16, 2.6, () => cart(b)); campfire(b, 10, -14);
  for (const [x, z] of [[0, 20], [-14, -2], [18, 2], [-2, -22]]) torch(b, x, z); b.box(-6, b.ground(-6, -8) - 0.5, -8, 0.2, 8, 0.2, M.wood); b.flag(-5, b.ground(-6, -8) + 7.3, -8, 1.8, 2.6);
  b.in(-40, b.ground(-40, -24), -24, 0.9, () => woodTower(b)); S.posts.push([-40, b.ground(-40, -24) + 6.96, -24, -2]); S.chests.push([16, -24, 0, 2], [-10, shore + 28, 3, 3]); S.plots.push([36, 14, -1.5], [-44, 16, 1.6], [-10, -54, 0]); S.chief = [2, 2];
}
function shrine(b: Builder, S: Spots) {
  b.drum(0, -1.2, 0, 11, 10.8, 1.5, 24, M.stone, { solid: true, t: 1.05 }); b.drum(0, 0.3, 0, 9, 8.9, 0.34, 24, M.stone, { solid: true, t: 1.1 }); b.drum(0, 0.64, 0, 3, 2.9, 0.4, 16, M.stone, { solid: true, t: 1.2 }); b.box(0, 1.04, 0, 1.5, 1.05, 0.8, M.stone, { t: 1.25, solid: true }); b.box(0, 2.09, 0, 1.8, 0.16, 1.05, M.stone, { t: 1.3 });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.39, x = Math.sin(a) * 7.6, z = Math.cos(a) * 7.6, h = [5.4, 5.4, 2.6, 5.4, 5.4, 1.5, 5.4, 3.7][k]; b.box(x, 0.64, z, 1.35, 0.35, 1.35, M.stone, { rot: a, t: 1.1 }); b.drum(x, 0.98, z, 0.48, 0.4, h, 11, M.stone, { solid: true, t: 1.2 }); if (h > 5) { b.box(x, 0.98 + h, z, 1.2, 0.36, 1.2, M.stone, { rot: a, t: 1.15 }); const n = (k + 1) % 8, hn = [5.4, 5.4, 2.6, 5.4, 5.4, 1.5, 5.4, 3.7][n]; if (hn > 5) { const c = (n / 8) * TAU + 0.39; b.beam([x, 1.62 + h, z], [Math.sin(c) * 7.6, 1.62 + h, Math.cos(c) * 7.6], 0.75, M.stone, 1.15, 0.62); } } }
  b.beam([5.5, 0.9, 4], [8.6, 0.5, 8.6], 0.8, M.stone, 1.1); for (const a of [0.8, 2.4, 3.9, 5.5]) { b.drum(Math.sin(a) * 4.6, 0.64, Math.cos(a) * 4.6, 0.3, 0.42, 0.9, 8, M.stone, { solid: true }); b.fire(Math.sin(a) * 4.6, 1.56, Math.cos(a) * 4.6, 0.5); }
  b.box(-13, b.ground(-13, 8) - 0.5, 8, 0.2, 6.5, 0.2, M.wood); b.flag(-12.3, b.ground(-13, 8) + 5.8, 8, 1.3, 2); S.chests.push([0, -4, 0, 3]); S.plots.push([22, 14, -2], [-20, -16, 1]); S.chief = [0, 6];
}
function circle(b: Builder, S: Spots) {
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU, x = Math.sin(a) * 19, z = Math.cos(a) * 19; if (k === 0) continue; const h = 4.4 + b.r() * 2.2, g = b.ground(x, z), w = 1.7 + b.r() * 0.7; b.box(x, g - 1, z, w, h + 1, 0.95 + b.r() * 0.3, M.rock, { rot: a + (b.r() - 0.5) * 0.3, solid: true, t: 0.95 }); if (k % 3 === 1 && k < 12) { const c = ((k + 1) / 14) * TAU; b.beam([x, g + h + 0.35, z], [Math.sin(c) * 19, g + h + 0.35, Math.cos(c) * 19], 0.9, M.rock, 0.95, 0.75); } }
  for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.5, x = Math.sin(a) * 30, z = Math.cos(a) * 30; b.box(x, b.ground(x, z) - 0.6, z, 1.2, 2 + b.r() * 1.6, 0.8, M.rock, { rot: b.r() * 3, solid: true }); } for (const a of [0.35, -0.35, 2.2, -2.2]) torch(b, Math.sin(a) * 15, Math.cos(a) * 15, 1.6);
  b.drum(0, b.ground(0, 0) - 0.6, 0, 5.2, 5, 0.72, 16, M.rock, { t: 0.8 }); S.chests.push([0, -14, 0, 4]); S.chief = [0, 0];
}
function landing(b: Builder, S: Spots) {
  let shore = 10; while (shore < 140 && b.ground(0, -shore) > -6.15) shore += 1; // the place faces inland, so the sea is behind it
  b.in(6, -5.9, -shore - 5, 0.12, () => { ship(b, 23, 5, true, true); b.solid(0, 0, 0, 4.4, 2.2, 19); }); b.in(-16, -5.85, -shore - 2, -0.22, () => ship(b, 15, 3.6, false, true));
  for (const [x, z, a] of [[-12, -6, 1.2], [-13, 4, 1.7], [13, -6, -1.3]]) b.in(x, b.ground(x, z), z, a, () => tent(b)); b.in(13, b.ground(13, 7), 7, -2, () => pavilion(b, 2.9)); campfire(b, 0, 0); for (const [x, z] of [[-6, 14], [6, 14], [0, -14]]) torch(b, x, z);
  for (let k = 0; k < 8; k++) (k % 2 ? barrel : crate)(b, 5 + (k % 4) * 0.95, -11 - Math.floor(k / 4) * 1); b.in(-7, b.ground(-7, -11), -11, 0.5, () => cart(b)); b.box(-3, b.ground(-3, 10) - 0.5, 10, 0.2, 7, 0.2, M.wood); b.flag(-2.2, b.ground(-3, 10) + 6.3, 10, 1.5, 2.2); S.chests.push([8, 1, -2.2, 1]); S.plots.push([-24, 18, 2.4], [26, 20, -2.4]); S.chief = [3, 5];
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
  barracks: (b) => { house(b, 13, 7, 2, { stone: true }); for (const s of [-1, 1]) { b.flag(s * 4.4, 5.6, 4.05, 1.2, 2.8); torch(b, s * 2.4, 5.4); } for (let k = 0; k < 3; k++) b.in(-7.8, 0, 5 + k * 2, 0, () => { b.box(0, -0.3, 0, 0.14, 1.9, 0.14, M.wood); b.drum(0, 0.75, 0, 0.24, 0.2, 0.75, 7, M.thatch, { solid: true }); }); },
  tower: (b) => stoneTower(b, 2.9, 11, { roof: true, seg: 12 }),
  forge: (b) => { forge(b); torch(b, 3.6, 3); crate(b, -3.6, 2.6); },
  healer: (b) => { house(b, 8, 6, 1, { roof: M.thatch, wall: [1.35, 1.3, 1.2] }); b.in(6, 0, 3.4, 0, () => tent(b)); campfire(b, 2.4, 6.4); },
  farm: (b) => { house(b, 9, 6, 1, { roof: M.thatch }); for (const [x, z] of [[7.4, 1], [8, 4.2]]) { b.drum(x, 0, z, 1.4, 1.25, 1, 10, M.thatch, { solid: true, cap: false }); b.drum(x, 1, z, 1.35, 0.1, 1.1, 10, M.thatch); } b.in(-6.8, 0, 3, 0.4, () => cart(b)); },
};
