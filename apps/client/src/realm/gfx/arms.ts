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
export const REST = [0.205, -0.235, -0.03]; const POLE = [0.46, -0.86, -0.22];
/** Places the elbow may take, in radians: the first one, how far apart and how many. */ const LOW = -0.45, TURN = 0.21, TURNS = 11;
/** Metres from there to the farthest a hand goes with the shoulder behind it. */ export const FAR = 0.66;
const unit = (a: Float32Array, i = 0) => { const l = len3(a[i], a[i + 1], a[i + 2]) || 1; a[i] /= l; a[i + 1] /= l; a[i + 2] /= l; return l; };

/** Flesh between the bones of each finger and what it closes on, little finger first, and then the thumb's. */
const FLESH = [[0.0135, 0.0108, 0.0091], [0.0185, 0.0136, 0.0103], [0.02, 0.0148, 0.0101], [0.0172, 0.015, 0.0105], [0, 0.0112, 0.0106]];
/** How far each joint of a finger bends, and how little. */
const MOST = [1.45, 1.85, 1.15], LEAST = [-0.1, 0.12, 0.1];
/** Numbers in a shape of the hand: a direction for each bone, and how far each bone of the thumb rolls about itself. */
const SHAPE = 48, ROLL = 45;

/** Shapes of the hand, worked out from its joints. `glove`: what it wears over the skin. */
export class Grips {
  readonly open: Fingers; readonly loose: Fingers; readonly flat: Fingers; readonly point: Fingers; readonly cradle: Fingers; readonly stroke: Fingers;
  /** Middle of a bar that lies in the palm of the hand at rest. */ readonly slot: number[];
  private readonly fists = new Map<number, Fingers>();
  constructor(readonly joints: number[][][], private readonly glove = 0) {
    const k = [0, 1, 2].map((c) => (joints[2][0][c] + joints[3][0][c]) / 2); this.slot = [k[0] - 0.019, k[1] - 0.0418, -0.003];
    const fan = (a: [number, number, number], spread: number, thumb: number[][], roll: number) => { const o = new Float32Array(SHAPE); for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const q = a[j] - (1.5 - f) * 0.05, s = (f - 1.5) * spread; o.set([Math.cos(q), Math.sin(q), s], (f * 3 + j) * 3); } thumb.forEach((d, j) => o.set(d, (12 + j) * 3)); for (let i = 0; i < ROLL; i += 3) unit(o, i); o.set([roll * 0.35, roll * 0.75, roll], ROLL); return o; };
    this.open = fan([-0.16, -0.42, -0.6], 0.07, [[0.5, -0.55, 0.67], [0.76, -0.34, 0.55], [0.86, -0.28, 0.42]], 0.25);
    this.loose = fan([-0.42, -0.95, -1.35], 0.02, [[0.55, -0.62, 0.56], [0.82, -0.45, 0.36], [0.93, -0.36, 0.09]], 0.4);
    this.flat = fan([0.1, 0.02, -0.05], 0.13, [[0.46, -0.36, 0.81], [0.62, -0.16, 0.77], [0.74, -0.06, 0.67]], 0);
    this.stroke = fan([-0.04, -0.1, -0.12], 0.02, [[0.6, -0.55, 0.58], [0.88, -0.32, 0.36], [0.95, -0.2, 0.24]], 0.2);
    this.cradle = fan([-0.5, -1.2, -1.9], 0.03, [[0.45, -0.62, 0.64], [0.56, -0.5, 0.66], [0.64, -0.45, 0.62]], 0.3);
    this.point = this.fist(0.0165).slice(); this.point.set(this.open.subarray(27, 36), 27); for (let j = 0; j < 3; j++) this.point.set([Math.cos(-0.04 - j * 0.1), Math.sin(-0.04 - j * 0.1), 0.02], 27 + j * 3);
  }
  /** How far out of the palm lies the middle of something this thick, against that of a common handle. */
  spare(r: number) { return r - 0.0195 + this.glove; }
  /** Closed round a bar of this radius that crosses the palm: bone after bone, each finger turns until its flesh touches it. */
  fist(r: number): Fingers {
    const known = this.fists.get(r); if (known) return known; const o = new Float32Array(SHAPE), S = this.slot, off = this.spare(r), G = this.glove;
    for (let f = 0; f < 4; f++) {
      const J = this.joints[f]; let x = J[0][0] - S[0], y = J[0][1] - S[1] + off, was = 0, mid = 0;
      for (let j = 0; j < 3; j++) {
        const L = len3(J[j + 1][0] - J[j][0], J[j + 1][1] - J[j][1], J[j + 1][2] - J[j][2]), D = r + G + FLESH[f][j]; let a = Math.atan2(-y, -x) + Math.asin(Math.min(1, D / Math.hypot(x, y))) - was; a = Math.atan2(Math.sin(a), Math.cos(a));
        // the last joint only bends so far as the one before it does
        const most = j < 2 ? MOST[j] : Math.min(MOST[2], 0.35 + 0.55 * mid), b = Math.max(LEAST[j], Math.min(most, -a)); if (j === 1) mid = b; was -= b; o.set([Math.cos(was), Math.sin(was), j ? 0 : (1.5 - f) * 0.03], (f * 3 + j) * 3); unit(o, (f * 3 + j) * 3); x += Math.cos(was) * L; y += Math.sin(was) * L;
      }
    }
    // the thumb comes round the other way, beside the first finger
    const J = this.joints[4]; o.set([0.42, -0.8, 0.43], 36); unit(o, 36); const l = (j: number) => len3(J[j + 1][0] - J[j][0], J[j + 1][1] - J[j][1], J[j + 1][2] - J[j][2]); let x = J[0][0] - S[0] + o[36] * l(0), y = J[0][1] - S[1] + off + o[37] * l(0);
    for (let j = 1; j < 3; j++) { const i = 36 + j * 3, a = Math.atan2(-y, -x) - Math.asin(Math.min(1, (r + G + FLESH[4][j]) / Math.hypot(x, y))); o.set([Math.cos(a), Math.sin(a), j > 1 ? -0.12 : 0], i); unit(o, i); x += o[i] * l(j); y += o[i + 1] * l(j); }
    o.set([0.32, 0.65, 0.8], ROLL); this.fists.set(r, o); return o;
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
  /** Whoever points something ahead draws the shoulder back, and the forearm comes from behind the hand. */ behind = 0; private rear = 0;
  /** How far the elbow has gone out and up from where it hangs, turning about the line from shoulder to wrist. */ private lift = 0.2;
  /** Frames since it was last in sight. */ private away = 9;
  readonly row: number;
  // solved: axes of the hand (knuckles, back, thumb), of what it holds, and of the two halves of the arm
  private readonly H = new Float32Array(9); readonly B = new Float32Array(9); private readonly F = new Float32Array(9); private readonly U = new Float32Array(9);
  private readonly w = new Float32Array(3); private readonly e = new Float32Array(3); private readonly s = new Float32Array(3); private readonly f = new Float32Array([-0.3, 0.35, 0.88]);
  private readonly k = new Float32Array(9); private readonly p = new Float32Array(3); private readonly c = new Float32Array(3); private readonly t = new Float32Array(3); private readonly o: number[]; /** Where the held thing points and its middle, as asked for, and how badly each place of the elbow suits the wrist. */ private readonly d = new Float32Array(3); private readonly q = new Float32Array(3); private readonly ill = new Float32Array(TURNS); private readonly long: [number, number];

  constructor(private readonly r: CastRenderer, private readonly side: 1 | -1, private readonly grips: Grips) {
    this.row = r.alloc(); this.want = grips.loose; this.now = grips.loose.slice(); const P = r.data.restP, at = (b: number, c: number) => P[b * D3 + c];
    this.o = [0, 1, 2].map((c) => grips.slot[c] - at(WRIST, c)); this.long = [at(ELBOW, 0) - at(SHOULDER, 0), at(WRIST, 0) - at(ELBOW, 0)];
  }

  /** Finds elbow and shoulder for the hand as it stands, and moves the fingers on. */
  solve(dt: number) {
    const h = this.hand, H = this.H, B = this.B, F = this.F, f = this.f, w = this.w, e = this.e, s = this.s, [la, lb] = this.long, o = this.o; const near = 1 - Math.exp(-dt * this.haste);
    for (let i = 0; i < SHAPE; i++) this.now[i] += (this.want[i] - this.now[i]) * near; for (let i = 0; i < ROLL; i += 3) unit(this.now, i); const off = (this.off += (this.spare - this.off) * near), g3 = this.c; this.rear += (this.behind - this.rear) * near;
    B[6] = h[3]; B[7] = h[4]; B[8] = h[5]; unit(B, 6);
    if (this.strapped) {
      // the forearm goes where the shield wants it, and the elbow with it
      H[0] = h[6]; H[1] = h[7]; H[2] = h[8]; unit(H, 0); const k = B[6] * H[0] + B[7] * H[1] + B[8] * H[2]; B[6] -= H[0] * k; B[7] -= H[1] * k; B[8] -= H[2] * k; unit(B, 6); H[6] = B[6]; H[7] = B[7]; H[8] = B[8]; back(H); B.set(H); F.set(H);
      for (let c = 0; c < 3; c++) { g3[c] = h[c]; w[c] = h[c] - H[c] * o[0] - H[3 + c] * o[1] - H[6 + c] * o[2]; e[c] = w[c] - H[c] * lb; } let dx = e[0] - REST[0], dy = e[1] - REST[1], dz = e[2] - REST[2]; const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; s[0] = e[0] - dx * la; s[1] = e[1] - dy * la; s[2] = e[2] - dz * la; f[0] = H[0]; f[1] = H[1]; f[2] = H[2];
    } else {
      // the elbow goes where the wrist has least to bend; between two places as good as each other it stays by the one it is near
      const V = this.ill, D = this.d; D[0] = B[6]; D[1] = B[7]; D[2] = B[8]; let at = 0; for (let i = 0; i < TURNS; i++) { const a = LOW + i * TURN; V[i] = this.pose(a, off, 3) + (a - 0.2) ** 2 * 0.14 + (a - this.lift) ** 2 * 0.1; if (V[i] < V[at]) at = i; }
      let to = at; if (at > 0 && at < TURNS - 1) { const l = V[at - 1], r = V[at + 1], c = l + r - 2 * V[at]; if (c > 1e-6) to += (0.5 * (l - r)) / c; } to = LOW + to * TURN;
      this.lift += (to - this.lift) * (this.away > 1 ? 1 : 1 - Math.exp(-dt * 11)); this.pose(this.lift, off, 6); h[0] = this.q[0]; h[1] = this.q[1]; h[2] = this.q[2];
    }
    if (!this.strapped) { F[0] = f[0]; F[1] = f[1]; F[2] = f[2]; roll(F, H[3], H[4], H[5], H[6], H[7], H[8]); }
    // the upper arm bends towards the forearm, and gives in to half of its turn
    const U = this.U; U[0] = e[0] - s[0]; U[1] = e[1] - s[1]; U[2] = e[2] - s[2]; unit(U, 0); const k = f[0] * U[0] + f[1] * U[1] + f[2] * U[2]; let ix = f[0] - U[0] * k, iy = f[1] - U[1] * k, iz = f[2] - U[2] * k; const il = len3(ix, iy, iz); if (il < 0.05) { ix = F[6]; iy = F[7]; iz = F[8]; } else { ix /= il; iy /= il; iz /= il; }
    const bx = iy * U[2] - iz * U[1], by = iz * U[0] - ix * U[2], bz = ix * U[1] - iy * U[0]; roll(U, bx + F[3], by + F[4], bz + F[5], ix, iy, iz);
  }

  /**
   * The whole arm with its elbow turned this far, told by nothing but what is asked of the hand: were it to start from how the arm was a moment ago,
   * hand and elbow would chase each other from one picture to the next. Gives how badly the wrist takes it.
   */
  private pose(turn: number, off: number, rounds: number): number {
    const h = this.hand, H = this.H, B = this.B, D = this.d, f = this.f, w = this.w, o = this.o, g3 = this.c, g = h[9], q = this.q; let ill = 0; q[0] = w[0] = g3[0] = h[0]; q[1] = w[1] = g3[1] = h[1]; q[2] = w[2] = g3[2] = h[2]; this.reach(turn);
    for (let n = 0; n < rounds; n++) {
      // the knuckles follow the forearm unless told where to look; which way the forearm comes depends on them in turn
      B[6] = D[0]; B[7] = D[1]; B[8] = D[2]; const bx = f[0] * (1 - g) + h[6] * g, by = (f[1] - 0.3) * (1 - g) + h[7] * g, bz = (f[2] + 0.1) * (1 - g) + h[8] * g, k = bx * B[6] + by * B[7] + bz * B[8]; B[0] = bx - B[6] * k; B[1] = by - B[7] * k; B[2] = bz - B[8] * k; if (unit(B, 0) < 1e-3) { B[0] = B[8]; B[1] = 0; B[2] = -B[6]; unit(B, 0); } back(B);
      const side = Math.max(0, Math.abs(Math.asin(Math.max(-1, Math.min(1, f[0] * B[6] + f[1] * B[7] + f[2] * B[8])))) - 0.55), flex = Math.atan2(f[0] * B[3] + f[1] * B[4] + f[2] * B[5], f[0] * B[0] + f[1] * B[1] + f[2] * B[2]); ill = side * side * 1.5 + flex * flex * 0.6; this.ease(f);
      // a handle lies askew across the palm before the wrist bends that far
      const ax = f[0] * B[0] + f[1] * B[1] + f[2] * B[2], az = f[0] * B[6] + f[1] * B[7] + f[2] * B[8], a = askew(Math.atan2(az, Math.max(ax, 1e-3))), c = Math.cos(a), z = Math.sin(a); for (let i = 0; i < 3; i++) { H[i] = B[i] * c + B[6 + i] * z; H[3 + i] = B[3 + i]; H[6 + i] = B[6 + i] * c - B[i] * z; }
      for (let i = 0; i < 3; i++) { g3[i] = q[i] + H[3 + i] * off; w[i] = g3[i] - H[i] * o[0] - H[3 + i] * o[1] - H[6 + i] * o[2]; }
      this.reach(turn);
    }
    return ill;
  }
  /** Shoulder, elbow and forearm for the wrist where it is, with the elbow turned this far out and up from where it hangs. */
  private reach(turn: number) {
      const q3 = this.q, f = this.f, w = this.w, e = this.e, s = this.s, g3 = this.c, [la, lb] = this.long;
      s[0] = REST[0]; s[1] = REST[1] - this.rear * 0.05; s[2] = REST[2] - this.rear * 0.17; let dx = w[0] - s[0], dy = w[1] - s[1], dz = w[2] - s[2], l = len3(dx, dy, dz) || 1; const far = (la + lb) * 0.975, low = 0.2; if (l > far + 0.12) { const q = 1 - (far + 0.12) / l; for (let i = 0; i < 3; i++) { const v = (i ? (i > 1 ? dz : dy) : dx) * q; q3[i] -= v; g3[i] -= v; w[i] -= v; } dx = w[0] - s[0]; dy = w[1] - s[1]; dz = w[2] - s[2]; l = far + 0.12; }
      if (l > far || l < low) { const q = 1 - (l > far ? far : low) / l; s[0] += dx * q; s[1] += dy * q; s[2] += dz * q; l = l > far ? far : low; dx = w[0] - s[0]; dy = w[1] - s[1]; dz = w[2] - s[2]; }
      dx /= l; dy /= l; dz /= l; const m = (la * la + l * l - lb * lb) / (2 * l), up = Math.sqrt(Math.max(0, la * la - m * m)), d = POLE[0] * dx + POLE[1] * dy + POLE[2] * dz; let px = POLE[0] - dx * d, py = POLE[1] - dy * d, pz = POLE[2] - dz * d; const pl = len3(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl; const qx = dy * pz - dz * py, qy = dz * px - dx * pz, qz = dx * py - dy * px;
      const lc = Math.cos(turn), ls = Math.sin(turn); px = px * lc + qx * ls; py = py * lc + qy * ls; pz = pz * lc + qz * ls;
      e[0] = s[0] + dx * m + px * up; e[1] = s[1] + dy * m + py * up; e[2] = s[2] + dz * m + pz * up; f[0] = w[0] - e[0]; f[1] = w[1] - e[1]; f[2] = w[2] - e[2]; unit(f);
  }

  /** A wrist bends so far and no more: what is asked beyond that turns the hand about what it holds, and then what it holds. */
  private ease(f: Float32Array) {
    const B = this.B; let ax = f[0] * B[0] + f[1] * B[1] + f[2] * B[2]; const ay = f[0] * B[3] + f[1] * B[4] + f[2] * B[5], az = f[0] * B[6] + f[1] * B[7] + f[2] * B[8], flex = Math.atan2(ay, ax), over = Math.abs(flex) - 0.6;
    if (over > 0) { const b = Math.sign(flex) * over, c = Math.cos(b), n = Math.sin(b); for (let i = 0; i < 3; i++) { const x = B[i], y = B[3 + i]; B[i] = x * c + y * n; B[3 + i] = y * c - x * n; } ax = Math.hypot(ax, ay) * Math.cos(0.6); }
    const dev = Math.atan2(az, Math.max(ax, 1e-3)), more = Math.abs(dev - askew(dev)) - 0.62; if (more > 0) { const c = Math.cos(more), n = Math.sin(more) * Math.sign(dev); for (let i = 0; i < 3; i++) { const x = B[i], z = B[6 + i]; B[i] = x * c + z * n; B[6 + i] = z * c - x * n; } }
  }
  /** Writes the arm into its row, `cam` being the axes of the lens in the world. */
  write(cam: ArrayLike<number>) {
    const P = this.r.data.restP, h = this.hand, g = this.c, J = this.grips.joints, S = this.grips.slot, N = this.now, t = this.t; if (this.row < 0) return;
    this.put(cam, SHOULDER, this.U, this.s, P, SHOULDER * D3); this.put(cam, ELBOW, this.F, this.e, P, ELBOW * D3); this.put(cam, WRIST, this.H, g, S, 0); this.put(cam, HELD, this.B, h, SLOT, 0); this.put(cam, HELD + 4, this.B, h, SLOT, 0);
    for (let f = 0; f < 5; f++) {
      const j0 = J[f]; let x = j0[0][0] - S[0], y = j0[0][1] - S[1], z = j0[0][2] - S[2];
      for (let j = 0; j < 3; j++) {
        const a = j0[j], b = j0[j + 1], lx = b[0] - a[0], ly = b[1] - a[1], lz = b[2] - a[2], L = len3(lx, ly, lz), i = (f * 3 + j) * 3, cx = N[i], cy = N[i + 1], cz = N[i + 2]; this.bend(lx / L, ly / L, lz / L, cx, cy, cz, f === 4 ? N[ROLL + j] : 0);
        const H = this.H; for (let c = 0; c < 3; c++) t[c] = g[c] + H[c] * x + H[3 + c] * y + H[6 + c] * z; this.put(cam, FIRST[f] + j, this.k, t, a, 0); x += cx * L; y += cy * L; z += cz * L;
      }
    }
    if (this.away > 1) this.r.still(this.row); this.away = 0;
  }
  rest() { this.away++; }

  /** Axes of a bone of a finger: those of the hand after the shortest turn from one direction to another, and then a roll about the last. */
  private bend(ax: number, ay: number, az: number, bx: number, by: number, bz: number, roll: number) {
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, c = ax * bx + ay * by + az * bz, q = 1 / (1 + Math.max(c, -0.98)), H = this.H, K = this.k;
    // columns of the turn, then through the hand
    let m0 = c + x * x * q, m1 = z + x * y * q, m2 = -y + x * z * q, m3 = -z + x * y * q, m4 = c + y * y * q, m5 = x + y * z * q, m6 = y + x * z * q, m7 = -x + y * z * q, m8 = c + z * z * q;
    if (roll) { const C = Math.cos(roll), n = Math.sin(roll), v = 1 - C, r0 = C + bx * bx * v, r1 = bz * n + bx * by * v, r2 = -by * n + bx * bz * v, r3 = -bz * n + bx * by * v, r4 = C + by * by * v, r5 = bx * n + by * bz * v, r6 = by * n + bx * bz * v, r7 = -bx * n + by * bz * v, r8 = C + bz * bz * v, a = m0, b = m1, d = m2, e = m3, f = m4, g = m5, h = m6, i = m7, k = m8; m0 = r0 * a + r3 * b + r6 * d; m1 = r1 * a + r4 * b + r7 * d; m2 = r2 * a + r5 * b + r8 * d; m3 = r0 * e + r3 * f + r6 * g; m4 = r1 * e + r4 * f + r7 * g; m5 = r2 * e + r5 * f + r8 * g; m6 = r0 * h + r3 * i + r6 * k; m7 = r1 * h + r4 * i + r7 * k; m8 = r2 * h + r5 * i + r8 * k; }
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
  constructor(private readonly cast: CastRenderer, private readonly name: string, readonly lens: T.PerspectiveCamera) { this.grips = new Grips(cast.data.hand[name], name === 'guardian' ? 0.0022 : 0); this.l = new Arm(cast, 1, this.grips); this.r = new Arm(cast, -1, this.grips); }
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
