import { CELL, HALF, RES, type WorldData } from './layout.js';

/** CPU view of the same fields the shaders read, so feet and grass agree with the ground that is drawn: two flat triangles to a square, split along +x+z. */
export class Ground {
  constructor(readonly data: WorldData) {}
  y(x: number, z: number): number {
    const u = (x + HALF) / CELL, v = (z + HALF) / CELL;
    if (u < 0 || v < 0 || u >= RES - 1 || v >= RES - 1) return -30;
    const i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * RES + i, h = this.data.height, a = h[k], d = h[k + RES + 1], b = h[fx > fz ? k + 1 : k + RES];
    return fx > fz ? a + (b - a) * fx + (d - b) * fz : a + (b - a) * fz + (d - b) * fx;
  }
  /** Upward component of the surface normal: 1 is flat. */
  up(x: number, z: number): number {
    const gx = (this.y(x + 1, z) - this.y(x - 1, z)) / 2, gz = (this.y(x, z + 1) - this.y(x, z - 1)) / 2;
    return 1 / Math.sqrt(1 + gx * gx + gz * gz);
  }
  gradient(x: number, z: number): [number, number] {
    return [(this.y(x + 1.2, z) - this.y(x - 1.2, z)) / 2.4, (this.y(x, z + 1.2) - this.y(x, z - 1.2)) / 2.4];
  }
  private splat(x: number, z: number, c: number): number {
    const n = RES / 2, i = Math.round((x + HALF) / (CELL * 2)), j = Math.round((z + HALF) / (CELL * 2));
    return i < 0 || j < 0 || i >= n || j >= n ? 0 : this.data.splat[(j * n + i) * 4 + c] / 255;
  }
  road(x: number, z: number) { return this.splat(x, z, 0); }
  forest(x: number, z: number) { return this.splat(x, z, 1); }
  yard(x: number, z: number) { return this.splat(x, z, 3); }
  /** Near 1 in sown land. */ crop(x: number, z: number) { return this.splat(x, z, 0) > 0.05 ? 0 : this.splat(x, z, 2); }
  /** 0 where things grow, 0.5 on bare earth and 1 on cobbles. */
  worn(x: number, z: number): number { const i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL); return i < 0 || j < 0 || i >= RES || j >= RES ? 0 : 1 - this.data.normal[(j * RES + i) * 4 + 3] / 255; }
  /** Digs the ground out from under a floor, so that it never shows between the boards. */
  sink(x: number, z: number, r: number, depth: (x: number, z: number) => number, top: number) {
    const m = r + CELL, h = this.data.height, i1 = Math.min(RES - 1, Math.ceil((x + m + HALF) / CELL)), j1 = Math.min(RES - 1, Math.ceil((z + m + HALF) / CELL));
    for (let j = Math.max(0, Math.floor((z - m + HALF) / CELL)); j <= j1; j++) for (let i = Math.max(0, Math.floor((x - m + HALF) / CELL)); i <= i1; i++) { const k = j * RES + i; if (h[k] > top && depth(i * CELL - HALF, j * CELL - HALF) > -0.1) h[k] = top; }
  }
  /** Nothing grows under a floor, nor right against the walls. `depth` gives the metres inside the footprint. */
  tread(x: number, z: number, r: number, depth: (x: number, z: number) => number) {
    const n = RES / 2, c = CELL * 2, m = r + c * 2, i1 = Math.min(n - 1, Math.ceil((x + m + HALF) / c)), j1 = Math.min(n - 1, Math.ceil((z + m + HALF) / c)), s = this.data.splat;
    for (let j = Math.max(0, Math.floor((z - m + HALF) / c)); j <= j1; j++) for (let i = Math.max(0, Math.floor((x - m + HALF) / c)); i <= i1; i++) {
      const v = 135 * Math.min(1, Math.max(0, (depth(i * c - HALF, j * c - HALF) + 2 * c) / (1.1 * c))), k = (j * n + i) * 4 + 3; if (v > s[k]) s[k] = v;
    }
    const w = this.data.normal, a = r + CELL * 2, i2 = Math.min(RES - 1, Math.ceil((x + a + HALF) / CELL)), j2 = Math.min(RES - 1, Math.ceil((z + a + HALF) / CELL));
    for (let j = Math.max(0, Math.floor((z - a + HALF) / CELL)); j <= j2; j++) for (let i = Math.max(0, Math.floor((x - a + HALF) / CELL)); i <= i2; i++) {
      const d = depth(i * CELL - HALF, j * CELL - HALF), v = d > -0.4 ? 150 : 128 * Math.min(1, Math.max(0, (d + 1.7) / 1.1)), k = (j * RES + i) * 4 + 3; if (255 - v < w[k]) w[k] = 255 - v;
    }
  }
}
