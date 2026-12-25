import * as T from 'three';
import type { CastRenderer } from './cast.js';
import { len3 } from '../world/metric.js';

/**
 * The arms of the hero as the hero sees them. Everything is told from the eye: out to the arm's own side, up and
 * ahead, in metres. Both are worked out as left arms and the right one is then turned into its mirror image, so that
 * whatever is said of one hand can be said of the other.
 */

/** 0–2: middle of what the hand holds; 3–5: where that points, past the thumb; 6–8: where the knuckles look, and 9: how much they heed it, against following the forearm. */
export type Hand = Float32Array;
export const PARTS_OF_HAND = 10;
/** Direction of every bone of the fingers as seen from the hand: ahead, back of the hand, thumb. From the little finger to the thumb, three bones each. */
export type Fingers = Float32Array;

const D3 = 3, SLOT = [0.8, 1.434, 0], ELBOW = 5, WRIST = 6, HELD = 7, SHOULDER = 4;
/** First bone of each finger in a row of the bone texture, little finger first and the thumb last. */
const FIRST = [12, 15, 18, 21, 0];
/** Where a shoulder is, seen from the eye. It comes forward with an arm that reaches out. */
const REST = [0.205, -0.235, -0.03], POLE = [0.46, -0.86, -0.22];
const unit = (a: Float32Array, i = 0) => { const l = len3(a[i], a[i + 1], a[i + 2]) || 1; a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; return l; };

/** Shapes of the hand, worked out from the joints of the sculpted one. */
export class Grips {
  readonly open: Fingers; readonly loose: Fingers; readonly flat: Fingers; readonly point: Fingers; readonly cradle: Fingers; readonly stroke: Fingers;
  private readonly fists = new Map<number, Fingers>();
  constructor(private readonly joints: number[][][]) {
    const fan = (a: [number, number, number], spread: number, thumb: number[][]) => { const o = new Float32Array(45); for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const q = a[j] - (1.5 - f) * 0.05, s = (f - 1.5) * spread; o.set([Math.cos(q), Math.sin(q), s], (f * 3 + j) * 3); } thumb.forEach((d, j) => o.set(d, (12 + j) * 3)); for (let i = 0; i < 45; i += 3) unit(o, i); return o; };
    this.open = fan([-0.16, -0.42, -0.6], 0.07, [[0.6, -0.4, 0.69], [0.76, -0.24, 0.6], [0.86, -0.12, 0.5]]);
    this.loose = fan([-0.42, -0.95, -1.35], 0.02, [[0.7, -0.45, 0.55], [0.87, -0.35, 0.36], [0.96, -0.25, 0.09]]);
    this.flat = fan([0.1, 0.02, -0.05], 0.13, [[0.52, -0.2, 0.83], [0.6, -0.06, 0.8], [0.7, 0.02, 0.71]]);
    this.stroke = fan([-0.04, -0.1, -0.12], 0.02, [[0.74, -0.42, 0.52], [0.9, -0.24, 0.36], [0.96, -0.12, 0.24]]);
    this.cradle = fan([-0.5, -1.2, -1.9], 0.03, [[0.55, -0.5, 0.67], [0.6, -0.42, 0.68], [0.66, -0.4, 0.63]]);
    this.point = this.fist(0.0165).slice(); this.point.set(this.open.subarray(27, 36), 27); for (let j = 0; j < 3; j++) this.point.set([Math.cos(-0.04 - j * 0.1), Math.sin(-0.04 - j * 0.1), 0.02], 27 + j * 3);
  }
  /** How far beyond the middle of a closed fist lies that of something this thick. */
  static spare(r: number) { return Math.max(0, r - 0.0195); }
  /** Closed round a bar of this radius that crosses the palm: each joint comes to lie at its own distance from it. */
  fist(r: number): Fingers {
    const known = this.fists.get(r); if (known) return known; const o = new Float32Array(45);
    for (let f = 0; f < 4; f++) {
      const J = this.joints[f]; let x = J[0][0] - SLOT[0], y = J[0][1] - SLOT[1] + Grips.spare(r);
      for (let j = 0; j < 3; j++) {
        const L = Math.hypot(J[j + 1][0] - J[j][0], J[j + 1][1] - J[j][1]), R = r + [0.0152, 0.0125, 0.0108][j], d = Math.hypot(x, y), c = (R * R - d * d - L * L) / (2 * L * d), a = Math.atan2(y, x) - Math.acos(Math.max(-1, Math.min(1, c)));
        o.set([Math.cos(a), Math.sin(a), j ? 0 : (1.5 - f) * 0.035], (f * 3 + j) * 3); unit(o, (f * 3 + j) * 3); x += Math.cos(a) * L; y += Math.sin(a) * L;
      }
    }
    o.set([0.573, -0.658, 0.488, 0.518, -0.856, 0.01, 0.833, -0.417, -0.367], 36); for (let i = 36; i < 45; i += 3) unit(o, i);
    this.fists.set(r, o); return o;
  }
  /** The same with the first finger inside a trigger guard. */
  trigger(r: number): Fingers { const k = r + 1, known = this.fists.get(k); if (known) return known; const o = this.fist(r).slice(); o.set([0.86, -0.5, 0.02, 0.5, -0.86, 0, 0.1, -0.99, 0], 27); for (let i = 27; i < 36; i += 3) unit(o, i); this.fists.set(k, o); return o; }
}

export class Arm {
  readonly hand: Hand = new Float32Array(PARTS_OF_HAND);
  /** Where the fingers are going and how fast they get there. */ want: Fingers; haste = 16;
  private readonly now: Fingers;
  /** What it carries is strapped to the forearm, so hand and forearm turn as one. */ strapped = false;
  /** How far out of the palm lies the middle of something thick. */ spare = 0; private off = 0;
  /** How far the elbow has gone out and up from where it hangs, turning about the line from shoulder to wrist. */ private lift = 0.2;
  /** Frames since it was last in sight. */ private away = 9;
  readonly row: number;
  // solved: axes of the hand (knuckles, back, thumb), of what it holds, and of the two halves of the arm
  private readonly H = new Float32Array(9); readonly B = new Float32Array(9); private readonly F = new Float32Array(9); private readonly U = new Float32Array(9);
  private readonly w = new Float32Array(3); private readonly e = new Float32Array(3); private readonly s = new Float32Array(3); private readonly f = new Float32Array([-0.3, 0.35, 0.88]);
  private readonly k = new Float32Array(9); private readonly p = new Float32Array(3); private readonly c = new Float32Array(3); private readonly t = new Float32Array(3); private readonly o: number[]; private readonly long: [number, number];

  constructor(private readonly r: CastRenderer, private readonly side: 1 | -1, grips: Grips) {
    this.row = r.alloc(); this.want = grips.loose; this.now = grips.loose.slice(); const P = r.data.restP, at = (b: number, c: number) => P[b * D3 + c];
    this.o = [0, 1, 2].map((c) => SLOT[c] - at(WRIST, c)); this.long = [at(ELBOW, 0) - at(SHOULDER, 0), at(WRIST, 0) - at(ELBOW, 0)];
  }

  /** Finds elbow and shoulder for the hand as it stands, and moves the fingers on. */
  solve(dt: number) {
    const h = this.hand, H = this.H, B = this.B, F = this.F, f = this.f, w = this.w, e = this.e, s = this.s, [la, lb] = this.long, o = this.o; const near = 1 - Math.exp(-dt * this.haste);
    for (let i = 0; i < 45; i++) this.now[i] += (this.want[i] - this.now[i]) * near; for (let i = 0; i < 45; i += 3) unit(this.now, i); const off = (this.off += (this.spare - this.off) * near), g3 = this.c;
    B[6] = h[3]; B[7] = h[4]; B[8] = h[5]; unit(B, 6);
    if (this.strapped) {
      // the forearm goes where the shield wants it, and the elbow with it
      H[0] = h[6]; H[1] = h[7]; H[2] = h[8]; unit(H, 0); const k = B[6] * H[0] + B[7] * H[1] + B[8] * H[2]; B[6] -= H[0] * k; B[7] -= H[1] * k; B[8] -= H[2] * k; unit(B, 6); H[6] = B[6]; H[7] = B[7]; H[8] = B[8]; back(H); B.set(H); F.set(H);
      for (let c = 0; c < 3; c++) { g3[c] = h[c]; w[c] = h[c] - H[c] * o[0] - H[3 + c] * o[1] - H[6 + c] * o[2]; e[c] = w[c] - H[c] * lb; } let dx = e[0] - REST[0], dy = e[1] - REST[1], dz = e[2] - REST[2]; const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; s[0] = e[0] - dx * la; s[1] = e[1] - dy * la; s[2] = e[2] - dz * la; f[0] = H[0]; f[1] = H[1]; f[2] = H[2];
    } else for (let n = 0; n < 4; n++) {
      // the knuckles follow the forearm unless told where to look; which way the forearm comes depends on them in turn
      const g = h[9], bx = f[0] * (1 - g) + h[6] * g, by = (f[1] - 0.3) * (1 - g) + h[7] * g, bz = (f[2] + 0.1) * (1 - g) + h[8] * g, k = bx * B[6] + by * B[7] + bz * B[8]; B[0] = bx - B[6] * k; B[1] = by - B[7] * k; B[2] = bz - B[8] * k; if (unit(B, 0) < 1e-3) { B[0] = B[8]; B[1] = 0; B[2] = -B[6]; unit(B, 0); } back(B); this.ease(f);
      // a handle lies askew across the palm before the wrist bends that far
      const ax = f[0] * B[0] + f[1] * B[1] + f[2] * B[2], az = f[0] * B[6] + f[1] * B[7] + f[2] * B[8], a = askew(Math.atan2(az, Math.max(ax, 1e-3))), c = Math.cos(a), z = Math.sin(a); for (let i = 0; i < 3; i++) { H[i] = B[i] * c + B[6 + i] * z; H[3 + i] = B[3 + i]; H[6 + i] = B[6 + i] * c - B[i] * z; }
      for (let i = 0; i < 3; i++) { g3[i] = h[i] + H[3 + i] * off; w[i] = g3[i] - H[i] * o[0] - H[3 + i] * o[1] - H[6 + i] * o[2]; }
      s[0] = REST[0]; s[1] = REST[1]; s[2] = REST[2]; let dx = w[0] - s[0], dy = w[1] - s[1], dz = w[2] - s[2], l = len3(dx, dy, dz) || 1; const far = (la + lb) * 0.975, low = 0.2; if (l > far + 0.12) { const q = 1 - (far + 0.12) / l; for (let i = 0; i < 3; i++) { const v = (i ? (i > 1 ? dz : dy) : dx) * q; h[i] -= v; g3[i] -= v; w[i] -= v; } dx = w[0] - s[0]; dy = w[1] - s[1]; dz = w[2] - s[2]; l = far + 0.12; }
      if (l > far || l < low) { const q = 1 - (l > far ? far : low) / l; s[0] += dx * q; s[1] += dy * q; s[2] += dz * q; l = l > far ? far : low; dx = w[0] - s[0]; dy = w[1] - s[1]; dz = w[2] - s[2]; }
      dx /= l; dy /= l; dz /= l; const m = (la * la + l * l - lb * lb) / (2 * l), up = Math.sqrt(Math.max(0, la * la - m * m)), d = POLE[0] * dx + POLE[1] * dy + POLE[2] * dz; let px = POLE[0] - dx * d, py = POLE[1] - dy * d, pz = POLE[2] - dz * d; const pl = len3(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl; const qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px;
      if (n === 0) this.settle(dt, dx * m, dy * m, dz * m, px * up, py * up, pz * up, qx * up, qy * up, qz * up); const lc = Math.cos(this.lift), ls = Math.sin(this.lift); px = px * lc + qx * ls; py = py * lc + qy * ls; pz = pz * lc + qz * ls;
      e[0] = s[0] + dx * m + px * up; e[1] = s[1] + dy * m + py * up; e[2] = s[2] + dz * m + pz * up; f[0] = w[0] - e[0]; f[1] = w[1] - e[1]; f[2] = w[2] - e[2]; unit(f);
    }
    if (!this.strapped) { F[0] = f[0]; F[1] = f[1]; F[2] = f[2]; roll(F, H[3], H[4], H[5], H[6], H[7], H[8]); }
    // the upper arm bends towards the forearm, and gives in to half of its turn
    const U = this.U; U[0] = e[0] - s[0]; U[1] = e[1] - s[1]; U[2] = e[2] - s[2]; unit(U, 0); const k = f[0] * U[0] + f[1] * U[1] + f[2] * U[2]; let ix = f[0] - U[0] * k, iy = f[1] - U[1] * k, iz = f[2] - U[2] * k; const il = len3(ix, iy, iz); if (il < 0.05) { ix = F[6]; iy = F[7]; iz = F[8]; } else { ix /= il; iy /= il; iz /= il; }
    const bx = iy * U[2] - iz * U[1], by = iz * U[0] - ix * U[2], bz = ix * U[1] - iy * U[0]; roll(U, bx + F[3], by + F[4], bz + F[5], ix, iy, iz);
  }

  /** A wrist bends so far and no more: what is asked beyond that turns the hand about what it holds, and then what it holds. */
  private ease(f: Float32Array) {
    const B = this.B; let ax = f[0] * B[0] + f[1] * B[1] + f[2] * B[2]; const ay = f[0] * B[3] + f[1] * B[4] + f[2] * B[5], az = f[0] * B[6] + f[1] * B[7] + f[2] * B[8], flex = Math.atan2(ay, ax), over = Math.abs(flex) - 0.6;
    if (over > 0) { const b = Math.sign(flex) * over, c = Math.cos(b), n = Math.sin(b); for (let i = 0; i < 3; i++) { const x = B[i], y = B[3 + i]; B[i] = x * c + y * n; B[3 + i] = y * c - x * n; } ax = Math.hypot(ax, ay) * Math.cos(0.6); }
    const dev = Math.atan2(az, Math.max(ax, 1e-3)), more = Math.abs(dev - askew(dev)) - 0.62; if (more > 0) { const c = Math.cos(more), n = Math.sin(more) * Math.sign(dev); for (let i = 0; i < 3; i++) { const x = B[i], z = B[6 + i]; B[i] = x * c + z * n; B[6 + i] = z * c - x * n; } }
  }
  /** Lets the elbow go where the wrist has least to bend: `m` halfway along, `p` hanging and `q` out and up, all seen from the shoulder. */
  private settle(dt: number, mx: number, my: number, mz: number, px: number, py: number, pz: number, qx: number, qy: number, qz: number) {
    const h = this.hand, B = this.B, s = this.s, w = this.w, g = h[9]; let best = 1e9, at = 0;
    for (let i = 0; i < 11; i++) {
      const a = -0.45 + i * 0.21, c = Math.cos(a), n = Math.sin(a); let fx = w[0] - s[0] - mx - px * c - qx * n, fy = w[1] - s[1] - my - py * c - qy * n, fz = w[2] - s[2] - mz - pz * c - qz * n; const l = len3(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
      let x = fx * (1 - g) + h[6] * g, y = (fy - 0.3) * (1 - g) + h[7] * g, z = (fz + 0.1) * (1 - g) + h[8] * g; const k = x * B[6] + y * B[7] + z * B[8]; x -= B[6] * k; y -= B[7] * k; z -= B[8] * k; const u = len3(x, y, z) || 1; x /= u; y /= u; z /= u;
      const ahead = fx * x + fy * y + fz * z, side = fx * B[6] + fy * B[7] + fz * B[8], out = fx * (B[7] * z - B[8] * y) + fy * (B[8] * x - B[6] * z) + fz * (B[6] * y - B[7] * x), dev = Math.max(0, Math.abs(Math.asin(Math.max(-1, Math.min(1, side)))) - 0.55), flex = Math.atan2(out, ahead), v = dev * dev * 1.5 + flex * flex * 0.6 + (a - 0.2) * (a - 0.2) * 0.14; if (v < best) { best = v; at = a; }
    }
    this.lift += (at - this.lift) * (1 - Math.exp(-dt * 11));
  }

  /** Writes the arm into its row, `cam` being the axes of the lens in the world. */
  write(cam: ArrayLike<number>) {
    const P = this.r.data.restP, h = this.hand, g = this.c, J = this.r.data.hand, N = this.now, t = this.t; if (this.row < 0) return;
    this.put(cam, SHOULDER, this.U, this.s, P, SHOULDER * D3); this.put(cam, ELBOW, this.F, this.e, P, ELBOW * D3); this.put(cam, WRIST, this.H, g, SLOT, 0); this.put(cam, HELD, this.B, h, SLOT, 0); this.put(cam, HELD + 4, this.B, h, SLOT, 0);
    for (let f = 0; f < 5; f++) {
      const j0 = J[f]; let x = j0[0][0] - SLOT[0], y = j0[0][1] - SLOT[1], z = j0[0][2] - SLOT[2];
      for (let j = 0; j < 3; j++) {
        const a = j0[j], b = j0[j + 1], lx = b[0] - a[0], ly = b[1] - a[1], lz = b[2] - a[2], L = len3(lx, ly, lz), i = (f * 3 + j) * 3, cx = N[i], cy = N[i + 1], cz = N[i + 2]; this.bend(lx / L, ly / L, lz / L, cx, cy, cz);
        const H = this.H; for (let c = 0; c < 3; c++) t[c] = g[c] + H[c] * x + H[3 + c] * y + H[6 + c] * z; this.put(cam, FIRST[f] + j, this.k, t, a, 0); x += cx * L; y += cy * L; z += cz * L;
      }
    }
    if (this.away > 1) this.r.still(this.row); this.away = 0;
  }
  rest() { this.away++; }

  /** Axes of a bone of a finger: those of the hand after the shortest turn from one direction to another. */
  private bend(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, c = ax * bx + ay * by + az * bz, q = 1 / (1 + Math.max(c, -0.98)), H = this.H, K = this.k;
    // columns of the turn, then through the hand
    const m0 = c + x * x * q, m1 = z + x * y * q, m2 = -y + x * z * q, m3 = -z + x * y * q, m4 = c + y * y * q, m5 = x + y * z * q, m6 = y + x * z * q, m7 = -x + y * z * q, m8 = c + z * z * q;
    for (let i = 0; i < 3; i++) { const a = H[i], b = H[3 + i], d = H[6 + i]; K[i] = a * m0 + b * m1 + d * m2; K[3 + i] = a * m3 + b * m4 + d * m5; K[6 + i] = a * m6 + b * m7 + d * m8; }
  }
  /** One bone: `A` takes the axes of the rest pose to its own, and `rest` goes to `at`. Kept as a place relative to the eye, along the axes of the world. */
  private put(cam: ArrayLike<number>, bone: number, A: Float32Array, at: ArrayLike<number>, rest: ArrayLike<number>, ro: number) {
    const s = this.side, a = this.r.bones, o = this.r.place(this.row, bone), rx = rest[ro], ry = rest[ro + 1], rz = rest[ro + 2];
    // in the mirror whatever crosses from one side to the other changes sign
    const m0 = A[0], m1 = A[3] * s, m2 = A[6] * s, m3 = A[1] * s, m4 = A[4], m5 = A[7], m6 = A[2] * s, m7 = A[5], m8 = A[8], tx = (at[0] - A[0] * rx - A[3] * ry - A[6] * rz) * s, ty = at[1] - A[1] * rx - A[4] * ry - A[7] * rz, tz = at[2] - A[2] * rx - A[5] * ry - A[8] * rz;
    for (let r = 0; r < 3; r++) { const l = -cam[r], u = cam[4 + r], f = -cam[8 + r], i = o + r * 4; a[i] = l * m0 + u * m3 + f * m6; a[i + 1] = l * m1 + u * m4 + f * m7; a[i + 2] = l * m2 + u * m5 + f * m8; a[i + 3] = l * tx + u * ty + f * tz; }
  }
  /** A point along what the hand holds, right, up and ahead of the eye. */
  tip(len: number, out: { x: number; y: number; z: number }) { const h = this.hand, B = this.B; out.x = -(h[0] + B[6] * len) * this.side; out.y = h[1] + B[7] * len; out.z = h[2] + B[8] * len; return out; }
}
/** How far a handle turns in the palm to spare the wrist: easily at first, then less and less. */
const askew = (a: number) => { const k = Math.abs(a) * 0.55; return Math.sign(a) * (k < 0.45 ? k : 0.45 + (k - 0.45) * 0.8); };
/** Completes a frame from its first and third axes. */
function back(A: Float32Array) { A[3] = A[7] * A[2] - A[8] * A[1]; A[4] = A[8] * A[0] - A[6] * A[2]; A[5] = A[6] * A[1] - A[7] * A[0]; }
/** Completes a frame from its first axis and roughly its second; where those two agree, from its third. */
function roll(A: Float32Array, x: number, y: number, z: number, u: number, v: number, w: number) {
  let k = x * A[0] + y * A[1] + z * A[2]; A[3] = x - A[0] * k; A[4] = y - A[1] * k; A[5] = z - A[2] * k;
  if (unit(A, 3) < 0.2) { k = u * A[0] + v * A[1] + w * A[2]; A[6] = u - A[0] * k; A[7] = v - A[1] * k; A[8] = w - A[2] * k; unit(A, 6); back(A); return; }
  A[6] = A[1] * A[5] - A[2] * A[4]; A[7] = A[2] * A[3] - A[0] * A[5]; A[8] = A[0] * A[4] - A[1] * A[3];
}

/** Both arms, and the lens they are seen through. */
export class ViewArms {
  readonly grips: Grips; readonly l: Arm; readonly r: Arm; shown = false;
  constructor(private readonly cast: CastRenderer, private readonly name: string, readonly lens: T.PerspectiveCamera) { this.grips = new Grips(cast.data.hand); this.l = new Arm(cast, 1, this.grips); this.r = new Arm(cast, -1, this.grips); }
  /** `body` is the row of the hero, whose skin, dyes and wounds they share. */
  draw(dt: number, cam: T.Matrix4, body: number, left: readonly string[], right: readonly string[]) {
    const c = this.cast; this.shown = true;
    for (let i = 0; i < 2; i++) { const a = i ? this.r : this.l, held = i ? right : left; if (a.row < 0) continue; a.solve(dt); a.write(cam.elements); c.dress(a.row, body); c.push(this.name + (i ? 'ArmR' : 'Arm'), a.row, 0); for (let k = 0; k < held.length; k++) c.push(held[k], a.row, 0); }
  }
  hide() { this.shown = false; this.l.rest(); this.r.rest(); }
  /** Where a point along a weapon is for whoever draws in the world: the arms are seen through a narrower lens than the island. */
  tip(side: 'L' | 'R', len: number, cam: T.PerspectiveCamera, out: { x: number; y: number; z: number }) {
    const w = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((this.lens.fov * Math.PI) / 360), m = cam.matrixWorld.elements, o = (side === 'L' ? this.l : this.r).tip(len, out), x = o.x * w, y = o.y * w, z = -o.z;
    out.x = m[0] * x + m[4] * y + m[8] * z + m[12]; out.y = m[1] * x + m[5] * y + m[9] * z + m[13]; out.z = m[2] * x + m[6] * y + m[10] * z + m[14]; return out;
  }
}
