import type { CastRenderer, Tint } from './cast.js';

type V = [number, number, number];
interface Rig { j: V[]; stride: [number, number, number]; seat: V; swing: number }
const PAR = [-1, 0, 0, 2, 3, 1, 5, 0, 7, 8, 0, 10, 11, 1, 13, 14, 1, 16, 17];
const legs = (f: [V, V, V], b: [V, V, V]): V[] => [f, b].flatMap((l) => [1, -1].flatMap((s) => l.map(([x, y, z]) => [x * s, y, z] as V)));
type Kind = 'horse' | 'wolf' | 'deer';
const RIG: Record<Kind, Rig> = {
  deer: { j: [[0, 0.86, 0], [0, 0.9, -0.28], [0, 0.98, 0.34], [0, 1.28, 0.55], [0, 1.47, 0.64], [0, 0.98, -0.52], [0, 0.9, -0.6], ...legs([[0.085, 0.84, 0.29], [0.09, 0.5, 0.29], [0.088, 0.16, 0.3]], [[0.095, 0.88, -0.39], [0.103, 0.57, -0.37], [0.1, 0.36, -0.5]])], stride: [1.25, 2.1, 4.8], seat: [0, 1.1, 0], swing: 0.6 },
  horse: { j: [[0, 1.2, 0], [0, 1.3, -0.4], [0, 1.4, 0.5], [0, 1.78, 0.88], [0, 2.0, 1.04], [0, 1.44, -0.8], [0, 1.15, -1.0], ...legs([[0.15, 1.18, 0.42], [0.155, 0.78, 0.4], [0.155, 0.4, 0.41]], [[0.15, 1.24, -0.58], [0.165, 0.82, -0.56], [0.16, 0.54, -0.74]])], stride: [1.9, 3, 5.6], seat: [0, 1.66, -0.09], swing: 0.52 },
  wolf: { j: [[0, 0.62, 0], [0, 0.63, -0.26], [0, 0.7, 0.3], [0, 0.82, 0.5], [0, 0.86, 0.57], [0, 0.66, -0.47], [0, 0.55, -0.66], ...legs([[0.085, 0.6, 0.24], [0.09, 0.36, 0.22], [0.09, 0.14, 0.25]], [[0.085, 0.62, -0.38], [0.095, 0.4, -0.33], [0.092, 0.22, -0.45]])], stride: [0.95, 1.5, 2.5], seat: [0, 0.8, 0], swing: 0.62 },
};
const REST = new Float32Array(19 * 4).map((_, i) => (i % 4 === 3 ? 1 : 0));

/** Turns of each joint, shared by every animal, and when each leg lands. */
const RX = new Float32Array(19), RY = new Float32Array(19), RZ = new Float32Array(19), WALK = [0.25, 0.75, 0, 0.5], TROT = [0, 0.5, 0.5, 0], GALLOP = [0.48, 0.6, 0, 0.12];
/** Procedural four-legged gait: walk, trot and gallop blended by ground speed. */
export class Beast {
  readonly row: number;
  x = 0; y = 0; z = 0; yaw = 0; slope = 0; bank = 0; scale = 1; speed = 0;
  tint: Tint = [1, 1, 1]; flash = 0; blood = 0; glow = 0;
  /** Seconds left of a bite or a kick. */
  lunge = 0; dead = 0; rear = 0; turn = 0; /** Head down to the grass. */ graze = 0; /** Meshes to draw; the animal alone by default. */ parts: string[];
  readonly rig: Rig;
  private ph = Math.random() * 6; private gait = 0; private t = Math.random() * 9;
  private readonly q = new Float32Array(19 * 4); private readonly p = new Float32Array(19 * 3); private readonly rp: Float32Array;
  constructor(private readonly r: CastRenderer, readonly kind: Kind, tint?: Tint) { this.parts = [kind]; this.row = r.alloc(); this.rig = RIG[kind]; this.rp = new Float32Array(this.rig.j.flat()); if (tint) this.tint = tint; }
  dispose() { this.r.release(this.row); }

  update(dt: number, visible: boolean) {
    const g = this.rig, S = this.scale, v = Math.abs(this.speed) / S, deer = this.kind === 'deer', horse = this.kind !== 'wolf', a = deer ? 1.7 : horse ? 2.4 : 1.3, b = deer ? 5.5 : horse ? 8 : 4.2;
    this.flash = Math.max(0, this.flash - dt * 7); this.lunge = Math.max(0, this.lunge - dt); this.t += dt;
    const want = v < a ? v / a : v < b ? 1 + (v - a) / (b - a) : 2; this.gait += (want - this.gait) * Math.min(1, dt * 7);
    const k = this.gait, str = k < 1 ? g.stride[0] + (g.stride[1] - g.stride[0]) * k * 0.4 : g.stride[1] + (g.stride[2] - g.stride[1]) * (k - 1); this.ph = (this.ph + (dt * this.speed) / S / str) % 1;
    if (!visible) return;
    const TAU = Math.PI * 2, run = Math.max(0, Math.min(1, k - 1)), go = Math.min(1, k * 1.6), rx = RX.fill(0), ry = RY.fill(0), rz = RZ.fill(0), D = Math.min(1, this.dead);
    const off = (i: number) => { const w = WALK[i], t = TROT[i], l = GALLOP[i]; return k < 1 ? (k < 0.55 ? w : t) : run > 0.5 ? l : t; };
    let bob = Math.sin(this.ph * TAU * 2) * 0.025 * go * (1 - run) + Math.sin(this.ph * TAU + 0.6) * (deer ? 0.19 : horse ? 0.09 : 0.06) * run; bob *= horse ? 1 : 0.7;
    const br = Math.sin(this.t * 1.6), gp = Math.sin(this.ph * TAU) * 0.13 * run;
    rx[0] = gp - this.rear * 0.85; rx[1] = -gp * 0.8 + run * 0.05; rz[0] = Math.sin(this.ph * TAU) * 0.03 * go * (1 - run);
    rx[2] = (horse ? 0.1 + 0.42 * run : 0.1 * go + 0.15 * run) - gp * 0.8 + br * 0.015; rx[3] = Math.sin(this.ph * TAU * 2) * 0.05 * go; rx[4] = (horse ? -0.12 * run : -0.1) + Math.sin(this.t * 0.7) * 0.03;
    if (this.graze > 0.01) { const k = this.graze, nib = Math.sin(this.t * 5.3) * 0.05; rx[2] += k * 1.42; rx[3] += k * (0.62 + nib); rx[4] -= k * (0.2 + nib); }
    ry[2] = this.turn * 0.35; ry[3] = this.turn * 0.25; ry[1] = -this.turn * 0.15;
    rx[5] = (horse ? 0.25 : 0.2) * go + run * 0.55; rz[5] = Math.sin(this.t * 1.9) * 0.12; rz[6] = Math.sin(this.t * 1.9 - 0.8) * 0.2; rx[6] = run * 0.2;
    for (let i = 0; i < 4; i++) {
      const f = i < 2, o = 7 + i * 3, p = ((this.ph + off(i)) % 1) * TAU, sw = g.swing * (0.35 * Math.min(1, k * 2) + 0.65 * run + 0.25 * go), s = Math.sin(p), lift = Math.max(0, Math.cos(p)) * go * (0.75 + 0.6 * run);
      rx[o] = -s * sw * (f ? 1 : 0.85) - (f ? lift * 0.25 : 0) - this.rear * (f ? 0.5 : -0.85); rx[o + 1] = f ? lift * 1.15 + this.rear * 1.5 : lift * 0.55; rx[o + 2] = f ? lift * 0.7 : -lift * 0.35 + Math.max(0, s) * 0.15 * go;
    }
    if (this.lunge > 0) { const l = Math.sin(Math.min(1, this.lunge / 0.45) * Math.PI); rx[0] -= l * 0.28; rx[2] += l * 0.15; rx[4] -= l * 0.5; bob += l * 0.14; }
    const cy = Math.cos(this.yaw / 2), sy = Math.sin(this.yaw / 2), roll = this.bank + D * 1.45, Q = this.q, P = this.p, J = g.j;
    for (let i = 0; i < 19; i++) {
      const a = PAR[i], ex = rx[i] * (1 - D * 0.7) + (i === 0 ? this.slope : 0) + (D && i > 6 ? D * 0.25 * ((i % 3) - 1) : 0), ey = ry[i], ez = rz[i] + (i === 0 ? roll : 0);
      const c1 = Math.cos(ex / 2), s1 = Math.sin(ex / 2), c2 = Math.cos(ey / 2), s2 = Math.sin(ey / 2), c3 = Math.cos(ez / 2), s3 = Math.sin(ez / 2);
      const lx = s1 * c2 * c3 + c1 * s2 * s3, ly = c1 * s2 * c3 - s1 * c2 * s3, lz = c1 * c2 * s3 + s1 * s2 * c3, lw = c1 * c2 * c3 - s1 * s2 * s3;
      let qx = 0, qy = sy, qz = 0, qw = cy, px = this.x, py = this.y, pz = this.z, ox = J[i][0], oy = J[i][1] + bob - D * (J[0][1] - (deer ? 0.17 : horse ? 0.3 : 0.14)), oz = J[i][2] + (this.lunge > 0 ? Math.sin(Math.min(1, this.lunge / 0.45) * Math.PI) * 0.45 : 0);
      if (i === 0 && this.rear) { oy += this.rear * 0.4; oz -= this.rear * 0.25; }
      if (a >= 0) { const j = a * 4; qx = Q[j]; qy = Q[j + 1]; qz = Q[j + 2]; qw = Q[j + 3]; ox = J[i][0] - J[a][0]; oy = J[i][1] - J[a][1]; oz = J[i][2] - J[a][2]; px = P[a * 3]; py = P[a * 3 + 1]; pz = P[a * 3 + 2]; }
      const n = i * 4; Q[n] = qx * lw + qw * lx + qy * lz - qz * ly; Q[n + 1] = qy * lw + qw * ly + qz * lx - qx * lz; Q[n + 2] = qz * lw + qw * lz + qx * ly - qy * lx; Q[n + 3] = qw * lw - qx * lx - qy * ly - qz * lz;
      const tx = 2 * (qy * oz - qz * oy), ty = 2 * (qz * ox - qx * oz), tz = 2 * (qx * oy - qy * ox);
      P[i * 3] = px + S * (ox + qw * tx + qy * tz - qz * ty); P[i * 3 + 1] = py + S * (oy + qw * ty + qz * tx - qx * tz); P[i * 3 + 2] = pz + S * (oz + qw * tz + qx * ty - qy * tx);
    }
    this.r.skin(this.row, 0, 19, Q, P, REST, this.rp, S);
    this.r.set(this.row, 0, this.tint[0], this.tint[1], this.tint[2], this.row * 0.37); this.r.set(this.row, 1, this.flash, this.blood, 0, this.glow);
  }
  /** Where the rider sits, in world space. */
  seat(out: { x: number; y: number; z: number }) {
    const Q = this.q, [sx, sy, sz] = this.rig.seat, j = this.rig.j[0], ox = sx - j[0], oy = sy - j[1], oz = sz - j[2], S = this.scale, tx = 2 * (Q[1] * oz - Q[2] * oy), ty = 2 * (Q[2] * ox - Q[0] * oz), tz = 2 * (Q[0] * oy - Q[1] * ox);
    out.x = this.p[0] + S * (ox + Q[3] * tx + Q[1] * tz - Q[2] * ty); out.y = this.p[1] + S * (oy + Q[3] * ty + Q[2] * tx - Q[0] * tz); out.z = this.p[2] + S * (oz + Q[3] * tz + Q[0] * ty - Q[1] * tx); return out;
  }
  submit(low: boolean) { for (const p of this.parts) this.r.push(p, this.row, low); }
}
