import { CELL, HALF, RES, type WorldData } from './layout.js';

/** CPU view of the same fields the shaders read, so feet and grass agree. */
export class Ground {
  constructor(readonly data: WorldData) {}
  y(x: number, z: number): number {
    const u = (x + HALF) / CELL, v = (z + HALF) / CELL;
    if (u < 0 || v < 0 || u >= RES - 1 || v >= RES - 1) return -30;
    const i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * RES + i, h = this.data.height;
    return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + RES] * (1 - fx) + h[k + RES + 1] * fx) * fz;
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
}
