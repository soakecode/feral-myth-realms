import { len4 } from '../world/metric.js';

/** Limbs that reach: two bones solved over world transforms kept in flat arrays. Nothing here allocates. */

const R = new Float32Array(4);
/** Shortest turn from one direction to another, left in `R`. */
const between = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
  const l = Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = l + ax * bx + ay * by + az * bz;
  if (w < l * 1e-4) { // straight back: any perpendicular will do
    w = 0; if (Math.abs(ax) > Math.abs(az)) { x = -ay; y = ax; z = 0; } else { x = 0; y = -az; z = ay; }
  }
  const n = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); R[0] = x * n; R[1] = y * n; R[2] = z * n; R[3] = w * n;
};
/** Turns a bone by `R`, in world space. */
const turn = (Q: Float32Array, b: number) => {
  const i = b * 4, x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3], a = R[0], c = R[1], d = R[2], e = R[3];
  Q[i] = e * x + a * w + c * z - d * y; Q[i + 1] = e * y - a * z + c * w + d * x; Q[i + 2] = e * z + a * y - c * x + d * w; Q[i + 3] = e * w - a * x - c * y - d * z;
};
const V = new Float32Array(3);
/** Vector turned by the quaternion at `i`, left in the array returned. */
export const spin = (Q: ArrayLike<number>, i: number, x: number, y: number, z: number) => {
  const a = Q[i], b = Q[i + 1], c = Q[i + 2], w = Q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  V[0] = x + w * tx + b * tz - c * ty; V[1] = y + w * ty + c * tx - a * tz; V[2] = z + w * tz + a * ty - b * tx; return V;
};
/** Turns bone `b` about a world axis of length 1. */
export const twirl = (Q: Float32Array, b: number, x: number, y: number, z: number, a: number) => { const s = Math.sin(a / 2); R[0] = x * s; R[1] = y * s; R[2] = z * s; R[3] = Math.cos(a / 2); turn(Q, b); };
/** Turns bone `b` so that one direction of it comes to lie along another, by `k` of the way. */
export const point = (Q: Float32Array, b: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, k: number) => {
  between(ax, ay, az, bx, by, bz); if (k < 1) { const s = R[3] < 0 ? -1 : 1; R[0] *= k * s; R[1] *= k * s; R[2] *= k * s; R[3] = 1 - k + R[3] * k * s; const n = 1 / len4(R[0], R[1], R[2], R[3]); R[0] *= n; R[1] *= n; R[2] *= n; R[3] *= n; } turn(Q, b);
};

/** Hangs a bone from its parent again after the parent has moved. */
export function hang(D: { parent: ArrayLike<number>; offset: ArrayLike<number> }, Q: Float32Array, P: Float32Array, L: Float32Array, S: number, b: number) {
  const a = D.parent[b], j = a * 4, i = b * 4, o = b * 3, v = spin(Q, j, D.offset[o], D.offset[o + 1], D.offset[o + 2]); P[o] = P[a * 3] + v[0] * S; P[o + 1] = P[a * 3 + 1] + v[1] * S; P[o + 2] = P[a * 3 + 2] + v[2] * S;
  const ax = Q[j], ay = Q[j + 1], az = Q[j + 2], aw = Q[j + 3], bx = L[i], by = L[i + 1], bz = L[i + 2], bw = L[i + 3]; Q[i] = ax * bw + aw * bx + ay * bz - az * by; Q[i + 1] = ay * bw + aw * by + az * bx - ax * bz; Q[i + 2] = az * bw + aw * bz + ax * by - ay * bx; Q[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/**
 * Bends the limb `a`→`b`→`c` until `c` lies on the target, or as near as its length allows.
 * It keeps the side the joint already bends to; `p` pulls the joint its way with the strength `pull`.
 * The last bone keeps its own orientation.
 */
export function bend(Q: Float32Array, P: Float32Array, a: number, b: number, c: number, tx: number, ty: number, tz: number, px: number, py: number, pz: number, pull = 0.12) {
  const A = a * 3, B = b * 3, C = c * 3, ax = P[A], ay = P[A + 1], az = P[A + 2], ux = P[B] - ax, uy = P[B + 1] - ay, uz = P[B + 2] - az, vx = P[C] - P[B], vy = P[C + 1] - P[B + 1], vz = P[C + 2] - P[B + 2], la = Math.sqrt(ux * ux + uy * uy + uz * uz), lb = Math.sqrt(vx * vx + vy * vy + vz * vz);
  let dx = tx - ax, dy = ty - ay, dz = tz - az; const raw = Math.sqrt(dx * dx + dy * dy + dz * dz); if (raw < 1e-5 || la < 1e-5 || lb < 1e-5) return;
  const d = Math.min((la + lb) * 0.9985, Math.max(Math.abs(la - lb) + 1e-3, raw)); dx /= raw; dy /= raw; dz /= raw;
  // where the joint goes: along the line to the target, and out to its own side
  const e = pull * la; let nx = ux + px * e, ny = uy + py * e, nz = uz + pz * e; const o = nx * dx + ny * dy + nz * dz; nx -= dx * o; ny -= dy * o; nz -= dz * o; let n = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (n < 1e-5) { nx = dy; ny = -dx; nz = 0; n = Math.sqrt(nx * nx + ny * ny) || 1; if (n < 1e-5) { nx = 1; n = 1; } }
  const along = (la * la + d * d - lb * lb) / (2 * d), out = Math.sqrt(Math.max(0, la * la - along * along)) / n, jx = dx * along + nx * out, jy = dy * along + ny * out, jz = dz * along + nz * out;
  between(ux, uy, uz, jx, jy, jz); turn(Q, a); turn(Q, b); const w = spin(R, 0, vx, vy, vz), wx = w[0], wy = w[1], wz = w[2];
  between(wx, wy, wz, dx * d - jx, dy * d - jy, dz * d - jz); turn(Q, b);
  P[B] = ax + jx; P[B + 1] = ay + jy; P[B + 2] = az + jz; P[C] = ax + dx * d; P[C + 1] = ay + dy * d; P[C + 2] = az + dz * d;
}
