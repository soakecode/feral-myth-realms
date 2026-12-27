import { level, type CastRenderer, type Tint } from './cast.js';

type V = [number, number, number];
export type Kind = 'horse' | 'wolf' | 'deer';
/** Joints at rest in the order of the bones, and where the tips of the front and hind feet stand. */
export interface Rig { j: number[][]; toe: number[] }
interface Way {
  seat: V; /** Height of the hips. */ h: number;
  /** Walking, trotting and galloping: how high a foot goes, and how far knee and hock fold on the way. */ lift: V; knee: V; hock: V;
  /** How much the back arches and how high the body flies at a gallop. */ arch: number; fly: number; /** Neck held lower as it goes faster. */ neck: number; /** Where the body lies once dead. */ lie: number;
}
const WAYS: Record<Kind, Way> = {
  horse: { seat: [0, 1.66, -0.09], h: 1.24, lift: [0.07, 0.13, 0.19], knee: [0.8, 1.35, 1.6], hock: [0.5, 0.85, 1], arch: 0.09, fly: 0.05, neck: 0.34, lie: 0.3 },
  wolf: { seat: [0, 0.8, 0], h: 0.64, lift: [0.07, 0.11, 0.2], knee: [0.7, 1.1, 1.5], hock: [0.45, 0.7, 1], arch: 0.33, fly: 0.075, neck: 0.3, lie: 0.13 },
  deer: { seat: [0, 1.1, 0], h: 0.95, lift: [0.08, 0.16, 0.3], knee: [0.85, 1.4, 1.75], hock: [0.55, 0.9, 1.2], arch: 0.2, fly: 0.095, neck: 0.1, lie: 0.17 },
};
/** Bones: trunk, neck, head, tail, three to a leg (front left, front right, hind left, hind right), four feet, and ears or jaw. */
export const PAR = [-1, 0, 0, 2, 3, 1, 5, 0, 7, 8, 0, 10, 11, 1, 13, 14, 1, 16, 17, 9, 12, 15, 18, 4], N = 24, REST = new Float32Array(N * 4).map((_, i) => (i % 4 === 3 ? 1 : 0));
/** When each foot lands, in turns of a stride: one after another, by diagonals, and in a rush. */
const WALK = [0.25, 0.75, 0, 0.5], TROT = [0.5, 1, 0, 0.5], GALLOP = [0.38, 0.52, 0, 0.14], TAU = Math.PI * 2;
const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v), ss = (v: number) => { v = sat(v); return v * v * (3 - 2 * v); }, three = (v: V, g: number) => (g < 1 ? v[0] + (v[1] - v[0]) * g : v[1] + (v[2] - v[1]) * (g - 1));
const RX = new Float32Array(N), RY = new Float32Array(N), RZ = new Float32Array(N);

/** A four-legged animal: feet that stay where they land, and legs that work out how to reach them. */
export class Beast {
  readonly row: number;
  x = 0; y = 0; z = 0; yaw = 0; slope = 0; bank = 0; scale = 1; speed = 0;
  tint: Tint = [1, 1, 1]; flash = 0; blood = 0; glow = 0; frost = 0;
  /** The pose is that of this frame. */ fresh = false; /** How far down its bite goes, in radians. */ low = 0; /** Seconds left of a bite or a kick. */ lunge = 0; dead = 0; rear = 0; turn = 0; /** Head down to the grass. */ graze = 0; /** Off the ground, legs gathered. */ air = 0;
  /** Where it looks, against where it faces. */ gaze = 0; /** Feet that have landed so far. */ steps = 0; /** Meshes to draw; the animal alone by default. */ parts: string[];
  readonly rig: Rig & Way;
  /** Trunk knocked forward, round and sideways, and how fast. */ private readonly give = new Float32Array(6);
  jar(fore: number, round: number, side: number) { const g = this.give; g[3] += fore; g[4] += round; g[5] += side; }
  private ph = Math.random(); private gait = 0; private go = 0; private look = 0; private wag = 0; private t = Math.random() * 90;
  private readonly q = new Float32Array(N * 4); private readonly p = new Float32Array(N * 3); private readonly rp: Float32Array;
  constructor(private readonly r: Pick<CastRenderer, 'alloc' | 'release' | 'skin' | 'set' | 'push'> & { data: { rigs: Record<Kind, Rig> } }, readonly kind: Kind, tint?: Tint) { this.parts = kind === 'horse' ? ['horse', '+crin'] : kind === 'wolf' ? ['wolf', '+lobo'] : [kind]; this.row = r.alloc(); this.rig = { ...r.data.rigs[kind], ...WAYS[kind] }; this.rp = new Float32Array(this.rig.j.flat()); if (tint) this.tint = tint; }
  dispose() { this.r.release(this.row); }
  /** When a foot lands in the present gait. */
  private land(i: number) { const g = this.gait; return g < 1 ? WALK[i] + (TROT[i] - WALK[i]) * g : TROT[i] + (GALLOP[i] - TROT[i]) * (g - 1); }

  update(dt: number, visible: boolean) {
    const g = this.rig, S = this.scale, h = g.h, v = Math.abs(this.speed) / S, u = v / Math.sqrt(9.81 * h), D = Math.min(1, this.dead), moving = D ? 0 : v > 0.12 ? 1 : 0, spin = D || moving ? 0 : Math.min(1, Math.abs(this.turn) * 1.4);
    this.flash = Math.max(0, this.flash - dt * 7); this.lunge = Math.max(0, this.lunge - dt); this.t += dt;
    const want = u < 0.75 ? ss((u - 0.6) / 0.15) * 0.5 : u < 0.9 ? 0.5 + ss((u - 0.75) / 0.15) * 0.5 : 1 + ss((u - 1.45) / 0.5); this.gait += (want - this.gait) * Math.min(1, dt * 3.2);
    const goal = Math.max(moving, spin * 0.8); this.go += (goal > this.go ? 1 : -1) * Math.min(Math.abs(goal - this.go), dt * (goal > this.go ? 5 : 2.2)); this.look += (this.gaze - this.look) * Math.min(1, dt * 3); this.wag += (this.turn - this.wag) * Math.min(1, dt * 2.6);
    // length of a stride, and the share of it that a foot spends on the ground
    const go = this.go, L = h * (u < 0.46 ? 0.5 + 2.1 * u : 1 + 1.02 * u), duty = Math.min(0.64, 0.82 / (1 + 1.02 * u)), was = this.ph, rate = v / L > 0.05 ? v / L : spin * 0.85 || (go > 0.02 ? 0.8 : 0); this.ph += dt * rate * (this.speed < 0 ? -1 : 1);
    if (go > 0.3 && D < 0.1 && this.air < 0.5) for (let i = 0; i < 4; i++) { const o = this.land(i); if (Math.floor(this.ph - o) !== Math.floor(was - o)) this.steps++; } this.ph -= Math.floor(this.ph) * (this.ph > 64 || this.ph < -64 ? 1 : 0);
    const G = this.give; if (G[3] || G[4] || G[5] || G[0] || G[1] || G[2]) { let on = false; for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.012) { const s = Math.min(0.012, left); for (let i = 0; i < 3; i++) { G[i + 3] += (-190 * G[i] - 17 * G[i + 3]) * s; G[i] = Math.max(-0.6, Math.min(0.6, G[i] + G[i + 3] * s)); } } for (let i = 0; i < 6; i++) if (Math.abs(G[i]) > (i < 3 ? 4e-4 : 4e-3)) on = true; if (!on) G.fill(0); }
    this.fresh = visible; if (!visible) return;
    const k = this.gait, run = Math.max(0, k - 1), trot = k < 1 ? k : 2 - k, step = 1 - Math.min(1, k), horse = this.kind === 'horse', deer = this.kind === 'deer', wolf = this.kind === 'wolf', a = this.ph * TAU, rx = RX.fill(0), ry = RY.fill(0), rz = RZ.fill(0), J = g.j, idle = 1 - go;
    const bite = this.lunge > 0 ? Math.sin(Math.min(1, this.lunge / 0.45) * Math.PI) : 0, up = this.rear, eat = this.graze, br = Math.sin(this.t * (1.5 + go)), beat = Math.cos(a * 2 - duty * TAU), leap = Math.cos(a - 1.9);
    // the trunk: two beats to a trot, one flight to a gallop, a back that arches and stretches with it
    const bob = go * h * (-0.018 * beat * (0.5 * step + trot) - g.fly * leap * run - 0.012 * trot - 0.035 * run) + br * 0.0022 * h - eat * (horse ? 0.06 : 0.085) * h, arch = go * run * g.arch;
    rx[0] = go * run * (deer ? 0.13 : 0.085) * Math.sin(a - 1.65) - up * 0.85 - bite * 0.3 + eat * (horse ? 0.19 : 0.26); rx[1] = -arch * Math.cos(a + 0.2) * 1.2 - rx[0] * 0.35 * (1 - up) + bite * 0.2;
    rz[0] = go * step * 0.028 * Math.sin(a + 0.4); rz[1] = go * (step * 0.05 + trot * 0.03) * Math.sin(a - 0.5); ry[1] = -this.wag * 0.16 + go * step * 0.05 * Math.cos(a); ry[0] = go * run * 0.02 * Math.sin(a);
    rx[0] -= G[0] * 0.5; ry[0] += G[1] * 0.45; rz[0] -= G[2] * 0.7; ry[2] -= G[1] * 0.6; ry[3] -= G[1] * 0.4;
    // the neck pays for what the trunk does, nods at a walk and stretches at a gallop
    rx[2] = 0.06 * go + g.neck * run * go + (wolf ? 0.16 * go * (1 - run) : 0) - rx[0] * 0.75 + go * step * 0.045 * Math.sin(a * 2 + 0.8) + br * 0.012; rx[3] = go * step * 0.03 * Math.sin(a * 2 + 0.3) - rx[0] * 0.2 + run * go * 0.05;
    rx[4] = -(rx[2] + rx[3] + rx[0]) * 0.55 + Math.sin(this.t * 0.7) * 0.025 * idle + (horse ? -0.06 * run : 0); const lk = Math.max(-1.5, Math.min(1.5, this.look)); ry[2] = this.wag * 0.3 + lk * 0.3; ry[3] = this.wag * 0.24 + lk * 0.34; ry[4] = this.wag * 0.12 + lk * 0.32;
    if (eat > 0.01) { const nib = Math.sin(this.t * 5.3) * 0.035 * Math.max(0, Math.sin(this.t * 0.8) + 0.5); rx[2] = rx[2] * (1 - eat) + eat * (horse ? 1.35 : 1.57); rx[3] = rx[3] * (1 - eat) + eat * (0.22 + nib); rx[4] = rx[4] * (1 - eat) + eat * (-1 - nib); ry[2] += eat * 0.16 * Math.sin(this.t * 0.31); }
    if (bite) { rx[2] += this.low * bite * 0.62; rx[3] += this.low * bite * 0.5; rx[4] -= this.low * bite * 0.25; }
    // ears that turn to what they hear, or a jaw
    if (wolf) rx[23] = -0.02 + 0.15 * go * run * (1 + 0.5 * Math.sin(this.t * 17)) + 0.75 * Math.sin(Math.min(1, bite * 1.2) * Math.PI * 0.9); else { const n = Math.sin(this.t * 0.9) * Math.sin(this.t * 0.37 + 2), flick = Math.max(0, Math.sin(this.t * 0.53 + this.row) - 0.93) * 9 * Math.sin(this.t * 31); rx[23] = -0.42 * run * go - up * 0.4 + 0.1 * n * idle + flick * 0.18; ry[23] = (0.3 * n * idle + flick * 0.12) * (1 - run); }
    const sway = Math.sin(this.t * 1.9), sw = Math.max(0, Math.sin(this.t * 0.47 + this.row)); rx[5] = (horse ? 0.16 * go + 0.5 * run : wolf ? 0.22 * go + 0.75 * run : -0.5 * go * run) * 1 + bite * 0.4 + go * run * 0.12 * Math.sin(a + 1); rx[6] = (horse ? 0.1 * go + 0.25 * run : wolf ? 0.2 * run : -0.4 * run) + go * run * 0.16 * Math.sin(a); rz[5] = sway * (0.05 + 0.13 * sw * idle) + go * step * 0.08 * Math.sin(a) - this.wag * 0.1; rz[6] = Math.sin(this.t * 1.9 - 0.8) * (0.08 + 0.24 * sw * idle) + go * step * 0.1 * Math.sin(a - 0.7) - this.wag * 0.16;

    // legs, all in the plane of the body: y up from the ground, z ahead
    const sl = Math.sin(this.slope) * J[0][1] * 0.5, H = J[0][1] + bob - (1 - Math.cos(this.slope)) * J[0][1] * 0.6 + up * 0.33 * h * 0.8 + bite * 0.1 * h, Z = -sl - up * 0.16 * h + bite * 0.5 * h, E = go * (spin && !moving ? 0 : duty * L) * (this.speed < 0 ? -1 : 1), tan = Math.min(L * (1 - duty), 1.25 * duty * L) * go * (this.speed < 0 ? -1 : 1), hi = go * h * (spin && !moving ? 0.05 : three(g.lift, k)), lie = Math.sin(this.t * 0.11 + this.row * 1.7);
    const c0 = Math.cos(rx[0]), s0 = Math.sin(rx[0]), ry1 = J[1][1] - J[0][1], rz1 = J[1][2] - J[0][2], Ry = H + ry1 * c0 - rz1 * s0, Rz = Z + ry1 * s0 + rz1 * c0, r1 = rx[0] + rx[1], c1 = Math.cos(r1), s1 = Math.sin(r1);
    for (let i = 0; i < 4; i++) {
      const f = i < 2, o = 7 + i * 3, w = 19 + i, U = J[o], K = J[o + 1], C = J[o + 2], F = J[w], toe = g.toe[f ? 0 : 1], from = f ? J[0] : J[1], cc = f ? c0 : c1, ns = f ? s0 : s1, dy = U[1] - from[1], dz = U[2] - from[2]; let Py = (f ? H : Ry) + dy * cc - dz * ns, Pz = (f ? Z : Rz) + dy * ns + dz * cc;
      // where the tip of the foot is, and how far the foot has rolled over it
      let e = this.ph - this.land(i); e -= Math.floor(e); let ty = 0, tz = toe + (f ? eat * (i ? -0.05 : 0.17) * h : 0), roll: number, fold = 0; const r0 = wolf ? 0.75 : 0.6, r2 = wolf ? 1.2 : 1.3, back = this.speed < 0;
      if (e < duty) { const q = e / duty; tz += E * (0.5 - q); roll = back ? 0 : r0 * go * Math.min(1, u * 2.5) * ss((q - 0.68) / 0.32); }
      else { const q = (e - duty) / (1 - duty), q2 = q * q, q3 = q2 * q; tz += E * (3 * q2 - 2 * q3 - 0.5) - tan * (q3 - 2 * q2 + q) - tan * (q3 - q2); ty = hi * Math.sin(Math.PI * Math.pow(q, f ? 0.8 : 0.9)); fold = go * (q < 0.42 ? ss(q / 0.42) : 1 - ss((q - 0.42) / 0.5)); const b = Math.min(1, u * 2.5) * go; roll = back ? 0.3 * fold : q < 0.32 ? b * (r0 + (r2 - r0) * ss(q / 0.32)) : b * (r2 - (r2 + 0.12) * ss((q - 0.32) / 0.5) + 0.12 * ss((q - 0.86) / 0.14)); }
      // at rest one hind foot is let off, now the left, now the right
      if (!f && idle > 0.01 && !wolf) { const ease = idle * ss((i === 2 ? lie : -lie) * 4 - 1.6) * (1 - eat); tz += ease * 0.1 * h; roll += ease * 0.55; rz[1] += ease * (i === 2 ? 0.035 : -0.035); }
      const ry0 = F[1], rz0 = F[2] - toe, cr = Math.cos(roll), sr = Math.sin(roll), Fy = ty + ry0 * cr - rz0 * sr, Fz = tz + ry0 * sr + rz0 * cr;
      // thigh and shin with the cannon folded by so much: two sides of a triangle and the way to the fetlock
      const by = C[1] - K[1], bz = C[2] - K[2], cy = F[1] - C[1], cz = F[2] - C[2], ay = K[1] - U[1], az = K[2] - U[2], la = Math.hypot(ay, az); let bend = f ? fold * three(g.knee, k) : -fold * three(g.hock, k) + 0.05, my = 0, mz = 0, lm = 0, Dy = Fy - Py, Dz = Fz - Pz, d = Math.hypot(Dy, Dz);
      for (let n = 0; n < 3; n++) { const c = Math.cos(bend), s = Math.sin(bend); my = by + cy * c - cz * s; mz = bz + cy * s + cz * c; lm = Math.hypot(my, mz); if (d < (la + lm) * 0.999) break; if (f) { if (bend > 0) bend *= 0.3; else break; } else bend += 0.24; }
      const far = (la + lm) * 0.9985; if (d > far) { const over = Math.min(f ? 0.13 * h : 0.05 * h, d - far); Py += (Dy / d) * over; Pz += (Dz / d) * over; Dy = Fy - Py; Dz = Fz - Pz; d = Math.min(far, Math.hypot(Dy, Dz)); }
      const lo = Math.abs(la - lm) * 1.01 + 1e-4; d = Math.max(lo, d); const A = Math.acos(Math.max(-1, Math.min(1, (la * la + d * d - lm * lm) / (2 * la * d)))), pa = Math.atan2(Dz, -Dy) + (f ? -A : A), Ky = -Math.cos(pa) * la, Kz = Math.sin(pa) * la, D2y = -Math.cos(Math.atan2(Dz, -Dy)) * d, D2z = Math.sin(Math.atan2(Dz, -Dy)) * d;
      const ta = Math.atan2(az, -ay) - pa, tb = Math.atan2(mz, -my) - Math.atan2(D2z - Kz, -(D2y - Ky));
      let r00 = ta - (f ? rx[0] : r1), r01 = tb - ta, r02 = bend, r03 = roll - tb - bend; r01 -= Math.round(r01 / TAU) * TAU; r03 -= Math.round(r03 / TAU) * TAU; r00 -= Math.round(r00 / TAU) * TAU;
      // off the ground it folds them instead
      const free = f ? Math.max(up, bite * 0.8, this.air) : this.air; if (free > 0.01) { const m = ss(free), pad = up * 0.25 * Math.sin(this.t * 7 + i * 2.4), t0 = f ? (up ? -0.25 : -0.45) : 0.45, t1 = f ? (up ? -0.8 + pad : bite ? -0.45 : -0.6) : 0.35, t2 = f ? (up ? 1.6 - pad : bite ? 0.3 : 1.35) : -0.75, t3 = f ? 0.45 : 0.5; r00 += (t0 - r00) * m; r01 += (t1 - r01) * m; r02 += (t2 - r02) * m; r03 += (t3 - r03) * m; }
      // and dead they are only weight
      if (D) { const m = D, s = i % 2 ? 1 : -1; r00 += ((f ? -0.35 : 0.3) + s * 0.14 - r00) * m; r01 += ((f ? 0.3 : 0.05) - r01) * m; r02 += ((f ? 0.35 : -0.15) - r02) * m; r03 += (0.35 - r03) * m; rz[o] = -D * (i % 2 ? 0.16 : -0.05); }
      if (!D) { rz[o] = -rz[0] - (f ? 0 : rz[1]); ry[o] = -ry[0] - (f ? 0 : ry[1]); } rx[o] = r00; rx[o + 1] = r01; rx[o + 2] = r02; rx[w] = r03; const back0 = f ? H : Ry, back1 = f ? Z : Rz, gy = Py - back0, gz = Pz - back1; this.gy[i] = gy * cc + gz * ns; this.gz[i] = -gy * ns + gz * cc; // the socket, against the bone it hangs from
    }
    const sy = Math.sin(this.yaw / 2), cy = Math.cos(this.yaw / 2), Q = this.q, P = this.p; let bx = 0, by = sy, bz = 0, bw = cy; { const ex = this.slope * (1 - D), ez = this.bank + D * 1.5, c1 = Math.cos(ex / 2), s1 = Math.sin(ex / 2), c3 = Math.cos(ez / 2), s3 = Math.sin(ez / 2), lx = s1 * c3, ly = -s1 * s3, lz = c1 * s3, lw = c1 * c3; bx = cy * lx + sy * lz; by = cy * ly + sy * lw; bz = cy * lz - sy * lx; bw = cy * lw - sy * ly; }
    for (let i = 0; i < N; i++) {
      const a = PAR[i], c1 = Math.cos(rx[i] / 2), s1 = Math.sin(rx[i] / 2), c2 = Math.cos(ry[i] / 2), s2 = Math.sin(ry[i] / 2), c3 = Math.cos(rz[i] / 2), s3 = Math.sin(rz[i] / 2), lx = s1 * c2 * c3 + c1 * s2 * s3, ly = c1 * s2 * c3 - s1 * c2 * s3, lz = c1 * c2 * s3 + s1 * s2 * c3, lw = c1 * c2 * c3 - s1 * s2 * s3;
      let qx = bx, qy = by, qz = bz, qw = bw, px = this.x, py = this.y, pz = this.z, ox = 0, oy = H * (1 - D), oz = Z * (1 - D);
      if (a >= 0) { const j = a * 4; qx = Q[j]; qy = Q[j + 1]; qz = Q[j + 2]; qw = Q[j + 3]; ox = J[i][0] - J[a][0]; oy = J[i][1] - J[a][1]; oz = J[i][2] - J[a][2]; px = P[a * 3]; py = P[a * 3 + 1]; pz = P[a * 3 + 2]; const l = i === 7 ? 0 : i === 10 ? 1 : i === 13 ? 2 : i === 16 ? 3 : -1; if (l >= 0 && !D) { oy = this.gy[l]; oz = this.gz[l]; } } else py += D * g.lie * S;
      const n = i * 4; Q[n] = qx * lw + qw * lx + qy * lz - qz * ly; Q[n + 1] = qy * lw + qw * ly + qz * lx - qx * lz; Q[n + 2] = qz * lw + qw * lz + qx * ly - qy * lx; Q[n + 3] = qw * lw - qx * lx - qy * ly - qz * lz;
      const tx = 2 * (qy * oz - qz * oy), ty = 2 * (qz * ox - qx * oz), tz = 2 * (qx * oy - qy * ox);
      P[i * 3] = px + S * (ox + qw * tx + qy * tz - qz * ty); P[i * 3 + 1] = py + S * (oy + qw * ty + qz * tx - qx * tz); P[i * 3 + 2] = pz + S * (oz + qw * tz + qx * ty - qy * tx);
    }
    this.r.skin(this.row, 0, N, Q, P, REST, this.rp, S);
    this.r.set(this.row, 0, this.tint[0], this.tint[1], this.tint[2], this.row * 0.37); this.r.set(this.row, 1, this.flash, this.blood, this.frost > 0 ? 1 + this.frost : 0, this.glow);
  }
  private readonly gy = new Float32Array(4); private readonly gz = new Float32Array(4);
  /** A point of the resting animal that hangs from one of its bones, in world space. */
  point(b: number, x: number, y: number, z: number, out: { x: number; y: number; z: number }) {
    const Q = this.q, n = b * 4, j = this.rig.j[b], ox = x - j[0], oy = y - j[1], oz = z - j[2], S = this.scale, qx = Q[n], qy = Q[n + 1], qz = Q[n + 2], qw = Q[n + 3], tx = 2 * (qy * oz - qz * oy), ty = 2 * (qz * ox - qx * oz), tz = 2 * (qx * oy - qy * ox);
    out.x = this.p[b * 3] + S * (ox + qw * tx + qy * tz - qz * ty); out.y = this.p[b * 3 + 1] + S * (oy + qw * ty + qz * tx - qx * tz); out.z = this.p[b * 3 + 2] + S * (oz + qw * tz + qx * ty - qy * tx); return out;
  }
  /** What a rider feels: the beat of a trot, 0 to 1, and how much of a gallop there is. */
  get lilt(): [number, number] { const k = this.gait, trot = this.go * (k < 1 ? k : 2 - k); this.sway[0] = trot * (0.5 - 0.5 * Math.cos((this.ph - 0.1) * TAU)); this.sway[1] = this.go * Math.max(0, k - 1); return this.sway; }
  private readonly sway: [number, number] = [0, 0];
  /** Where the rider sits, in world space. */
  seat(out: { x: number; y: number; z: number }) { const s = this.rig.seat; return this.point(0, s[0], s[1], s[2], out); }
  /** `l`: how many lines of the picture a metre of it takes up. */
  submit(l: number) { const at = level(l); for (const p of this.parts) if (at < 3 || p !== '+lobo') this.r.push(p, this.row, at); }
}
