import { M, type Builder } from '../gfx/build.js';
import { cresset } from './ware.js';

type V = [number, number, number];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Goes through the points of a list as `k` runs from 0 to 1. */
const through = (l: readonly number[], k: number) => { const f = clamp(k, 0, 1) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(f)); return mix(l[i], l[i + 1], f - i); };

/** Four stone arches over the river, the frame at water level and the road at `deck`. */
export function bridge(b: Builder, half: number, w: number, deck: number) {
  const spans = 4, L = (half * 2) / spans, pier = 2.4, W = w / 2 + 0.55, R = (L - pier) / 2, foot = 0.4, rise = deck - 2, end = half + 3, top = deck - 0.22, N = 35, ends = { solid: false } as const;
  // the curve measured along itself, so that every wedge comes out as wide as the next
  const P = (a: number): [number, number] => [-Math.cos(a) * R, foot + Math.sin(a) * rise], run = [0], K = 240; for (let i = 1; i <= K; i++) { const p = P(((i - 1) / K) * Math.PI), q = P((i / K) * Math.PI); run.push(run[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const S = run[K], on = (s: number, out: number): [number, number] => { s = clamp(s, 0, S); let i = Math.max(1, Math.floor((s / S) * K * 0.8)); while (i > 1 && run[i - 1] > s) i--; while (i < K && run[i] < s) i++; const a = ((i - 1 + (s - run[i - 1]) / (run[i] - run[i - 1])) / K) * Math.PI, [x, y] = P(a), nx = -Math.cos(a) * rise, ny = Math.sin(a) * R, l = Math.hypot(nx, ny); return [x + (nx / l) * out, y + (ny / l) * out]; };
  b.bed(0, 0, end * 2 + 2.4, W * 2 + 2.6); b.box(0, deck - 0.75, 0, end * 2, 0.75, W * 2 - 0.12, M.cobble, { solid: true });
  for (let s = 0; s <= spans; s++) b.box(-half + s * L, -9, 0, pier, deck + 8.6, W * 2 - 0.08, M.stone, { solid: true });
  // the face of it, one wall from bank to bank
  const wall = (e: number, x0: number, y0: number, x1: number, y1: number) => b.quad([x0, y0, W * e], [x1, y1, W * e], [x1, top, W * e], [x0, top, W * e], [0, 0, e], M.stone, 1, [x0, -y0, x1, -y1, x1, -top, x0, -top], undefined, 'none');
  for (const e of [-1, 1]) {
    wall(e, -end, -1.5, -half - pier / 2, -1.5); wall(e, half + pier / 2, -1.5, end, -1.5); for (let s = 0; s <= spans; s++) { const x = -half + s * L; wall(e, x - pier / 2, -9, x + pier / 2, -9); }
    for (let s = 0; s < spans; s++) { const cx = -half + (s + 0.5) * L; for (let k = 0; k < 28; k++) { const p = on((k / 28) * S, 0.4), q = on(((k + 1) / 28) * S, 0.4), x0 = clamp(p[0], -R, R), x1 = clamp(q[0], -R, R); if (x1 - x0 > 0.004) wall(e, cx + x0, p[1], cx + x1, q[1]); } }
  }
  for (let s = 0; s < spans; s++) {
    const cx = -half + (s + 0.5) * L, H = 11; for (let k = 0; k < H; k++) { const p = on((k / H) * S, 0), q = on(((k + 1) / H) * S, 0), x0 = cx + p[0], x1 = cx + q[0]; b.hard([[x0, p[1], -W], [x0, p[1], W], [x1, q[1], W], [x1, q[1], -W]]); for (const e of [-1, 1]) if (x1 - x0 > 0.02) b.hard([[x0, p[1], W * e], [x1, q[1], W * e], [x1, deck, W * e], [x0, deck, W * e]]); }
    // courses that run from bank to bank under the vault, then the wedges that show at its mouth
    b.drape((u, v) => { const [x, y] = on(v * S, 0.02); return [cx + x, y, mix(W - 0.35, 0.35 - W, u)]; }, 2, 44, M.stone, [0.94, 0.95, 0.97], { uv: (u, v) => [u * (W * 2 - 0.7), v * S], ao: (u, v) => 0.6 + 0.3 * Math.abs(u - 0.5) * 2 + 0.1 * Math.abs(v - 0.5) });
    b.lesser(() => { for (const e of [-1, 1]) for (let k = 0; k < N; k++) {
      const key = k === (N - 1) / 2, s0 = (k / N) * S, l = S / N, d = key ? 0.84 : (k % 2 ? 0.66 : 0.54) + b.q() * 0.05, f = key ? 0.15 : 0.075 + b.q() * 0.03, c = 0.86 + b.q() * 0.3, g = (b.q() - 0.5) * 0.08, r = b.q() * 9, n = b.q() * 9, Z = [-0.5, f - 0.04, f, f, f - 0.04, -0.04], O = [0, 0, 0.035, d - 0.035, d, d], U = [0.006 / l, 0.045 / l, 1 - 0.045 / l, 1 - 0.006 / l];
      b.drape((u, v) => { const t = e > 0 ? u : 1 - u, rim = clamp(1 - Math.min(t, 1 - t) * 3, 0, 1), o = through(O, v), [x, y] = on(s0 + through(U, t) * l, o + rim * 0.022 * (1 - (2 * o) / d)); return [cx + x, y, e * (W + through(Z, v) - rim * 0.03)]; }, 3, 5, M.rock, [1.2 * c * (1 + g), 1.15 * c, 1.06 * c * (1 - g)], { uv: (u, v) => [u * l * 1.6 + r, v * 1.5 + n], ao: (u, v) => (u === 0 || u === 1 ? 0.55 : v < 0.1 ? 0.75 : 1) });
    } });
  }
  // cutwaters: a prow of masonry against the current on both sides, under three steps of slabs
  for (let s = 1; s < spans; s++) for (const e of [-1, 1]) {
    const cx = -half + s * L, h = deck - 2.7, bow = (t: number, k: number): [number, number] => { const q = 2 * t - 1; return [(q * k * pier) / 2, W + 1.9 * k * (1.06 - Math.sqrt(q * q + 0.0137))]; }, side = (u: number) => (e > 0 ? u : 1 - u);
    b.drape((u, v) => { const [x, z] = bow(side(u), 1); return [cx + x, mix(-8, h, v), z * e]; }, 14, 2, M.stone, 1, { uv: (u, v) => [u * 4.5, -mix(-8, h, v)] }); for (const q of [-1, 1]) b.hard([[cx + (q * pier) / 2, -8, W * e], [cx, -8, (W + 1.85) * e], [cx, h, (W + 1.85) * e], [cx + (q * pier) / 2, h, W * e]]);
    for (const [i, k] of [1.09, 0.8, 0.5].entries()) { const y = h + i * 0.3, c = 1.05 + b.q() * 0.14, Y = [0, 0.03, 0.26, 0.3, 0.34], G = [0.985, 1, 1, 0.975, 0]; b.drape((u, v) => { const q = through(G, v), [x, z] = bow(side(u), k * Math.max(0.02, q)); return [cx + x, y + through(Y, v), z * e]; }, 14, 4, M.rock, [1.12 * c, 1.08 * c, c], { uv: (u, v) => [u * 5 * k, v * 2.4] }); }
  }
  for (const e of [-1, 1]) {
    // a moulding under the parapet, the parapet and its coping, all of it cut to length on the spot
    const row = (x0: number, x1: number, size: number, put: (x: number, l: number) => void) => { for (let x = x0; x < x1 - 0.02;) { let l = size * (0.75 + b.q() * 0.6); if (x1 - x - l < size * 0.5) l = x1 - x; put(x + l / 2, l); x += l; } }, z = e * (W - 0.25), tone = (): V => { const k = 0.88 + b.q() * 0.28; return [1.16 * k, 1.11 * k, 1.03 * k]; };
    row(-end, end, 1.35, (x, l) => b.box(x, deck - 0.27, e * (W + 0.03), l - 0.012, 0.25, 0.32 + b.q() * 0.02, M.rock, { t: tone(), bev: 0.035, ...ends }));
    b.solid(0, deck, z, end * 2, 1.12, 0.46); b.box(0, deck - 0.02, z, end * 2, 1, 0.42, M.stone, ends);
    for (let s = -1; s <= spans; s++) row(s < 0 ? -end - 0.05 : -half + s * L + 0.5, s < spans ? (s < 0 ? -half - 0.5 : -half + (s + 1) * L - 0.5) : end + 0.05, 1.05, (x, l) => b.box(x, deck + 0.95 + b.q() * 0.012, z, l - 0.01, 0.17, 0.6 + b.q() * 0.03, M.rock, { t: tone(), bev: 0.045, rot: (b.q() - 0.5) * 0.02, ...ends }));
    b.solid(0, deck, e * (W - 0.6), end * 2, 0.09, 0.28); row(-end, end, 0.95, (x, l) => b.box(x, deck - 0.05, e * (W - 0.6), l - 0.012, 0.14, 0.28, M.rock, { t: tone(), bev: 0.03, ...ends }));
    for (let s = 0; s <= spans; s++) {
      const x = -half + s * L, m = e * (W - 0.2); b.solid(x, deck, m, 1, 1.4, 0.82); for (let i = 0; i < 3; i++) b.box(x + (b.q() - 0.5) * 0.02, deck + i * 0.42, m, 0.98 + b.q() * 0.04, 0.414, 0.78 + b.q() * 0.04, M.rock, { t: tone(), bev: 0.035, ...ends }); b.box(x, deck + 1.26, m, 1.16, 0.15, 0.98, M.rock, { t: tone(), bev: 0.05, ...ends });
      if (s % 2 === 0) { b.box(x, deck + 1.41, m, 0.42, 0.08, 0.42, M.rock, { t: tone(), bev: 0.025, ...ends }); cresset(b, x, deck + 1.6, m, 1.15); b.fire(x, deck + 1.87, m, 0.45); }
      else b.turned(x, deck + 1.41, m, [[0.2, 0], [0.21, 0.05], [0.13, 0.09], [0.12, 0.13], [0.2, 0.19], [0.255, 0.3], [0.26, 0.39], [0.2, 0.5], [0.11, 0.565], [0, 0.585]], M.rock, { t: tone(), seg: 18, solid: false });
    }
  }
}
