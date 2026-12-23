import type { CastRenderer, Clip, Tint } from './cast.js';
import { bend, point, spin, twirl } from './limb.js';
import { len, len3, len4 } from '../world/metric.js';

const mulQ = (o: Float32Array, i: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) => {
  o[i] = ax * bw + aw * bx + ay * bz - az * by;
  o[i + 1] = ay * bw + aw * by + az * bx - ax * bz;
  o[i + 2] = az * bw + aw * bz + ax * by - ay * bx;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
/** A hand sent to a place in the world, in metres; `from` a bone when it goes along with it. */
export interface Hold {
  /** How far the hand obeys, 0 to 1. */ w: number; from: number; x: number; y: number; z: number;
  /** Direction of whatever is held, in the space of the hand's slot, and where it should point in the world. All zeros: the hand keeps its own. */
  ax: number; ay: number; az: number; dx: number; dy: number; dz: number;
  /** The thing is strapped to the forearm, which only rolls to face that way. */ strapped: boolean;
}
const hold = (): Hold => ({ w: 0, from: -1, x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 0, strapped: false });
/** Height of a surface under a foot. */
export type Floor = (x: number, z: number, y: number) => number;
/** Thigh, shin, foot and toes. */
const LEGS = [12, 16];
interface Layer { clip: Clip; t: number; speed: number; w: number; fade: number; out: boolean; hold?: boolean; loop?: boolean }

/** Upper-body membership per animated bone (hips … toes). */
const UPPER = [0, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0];
export const BONE = { hips: 0, spine: 1, chest: 2, head: 3, upperarmL: 4, lowerarmL: 5, handL: 6, slotL: 7, upperarmR: 8, lowerarmR: 9, handR: 10, slotR: 11, upperlegL: 12, lowerlegL: 13, footL: 14, toesL: 15, upperlegR: 16, lowerlegR: 17, footR: 18, toesR: 19, cape: 20 } as const;

/** An animated human: base locomotion, an action layer and a few simulated extras. */
export class Figure {
  readonly row: number;
  x = 0; y = 0; z = 0; yaw = 0; lean = 0; roll = 0;
  scale = 1;
  parts: string[];
  tint: Tint = [1, 1, 1];
  flash = 0; blood = 0; wet = 0; glow = 0;
  /** Mouth open and lids closed, 0 to 1. */ jaw = 0; blink = 0; private winkT = 1 + Math.random() * 4;
  pitch = 0; twist = 0; headYaw = 0; headPitch = 0; crouch = 0;
  /** Sit astride: overrides the legs. */
  riding = 0;
  /** Set each frame while the feet should meet the ground; null lets them hang. */
  floor: Floor | null = null;
  readonly left = hold(); readonly right = hold();
  private plant = 0; private sink = 0; private readonly step = new Float32Array(6);
  cape: boolean;
  /** World transforms of the last pose. */
  readonly wq: Float32Array; readonly wp: Float32Array;
  private base: Layer[] = [];
  private act: Layer | null = null; private actPrev: Layer | null = null; private actUpper = true;
  private readonly lq: Float32Array; private readonly hip = new Float32Array(3);
  private readonly pt = new Float32Array(9); private readonly pv = new Float32Array(9); private capeOn = false;
  private skip = 0; private skipDt = 0;

  constructor(private readonly r: CastRenderer, parts: string[], tint?: Tint) {
    this.row = r.alloc(); this.parts = parts; this.cape = parts.includes('cape'); if (tint) this.tint = tint;
    const n = r.data.bones.length; this.wq = new Float32Array(n * 4); this.wp = new Float32Array(n * 3); this.lq = new Float32Array(r.data.NB * 4);
    this.play('Idle', 0);
  }
  dispose() { this.r.release(this.row); }
  has(name: string) { return this.base.length > 0 && this.base[this.base.length - 1].clip.name === name; }
  /** Cross-fade the locomotion layer. */
  play(name: string, fade = 0.18, speed = 1) {
    const top = this.base[this.base.length - 1];
    if (top && top.clip.name === name) { top.speed = speed; return; }
    const clip = this.r.data.clips[name]; if (!clip) throw new Error('clip ' + name);
    // keep feet in phase between gaits
    const t = top && top.clip.loop && clip.loop ? (top.t / top.clip.dur) * clip.dur : 0;
    this.base.push({ clip, t, speed, w: fade <= 0 ? 1 : 0, fade: fade <= 0 ? 1e6 : 1 / fade, out: false });
    if (this.base.length > 3) this.base.shift();
  }
  /** One-shot action; `upper` lets the legs keep running. */
  action(name: string, speed = 1, upper = true, from = 0, fade = 0.07) {
    const clip = this.r.data.clips[name]; if (!clip) throw new Error('clip ' + name);
    this.actPrev = this.act; if (this.actPrev) this.actPrev.out = true;
    this.act = { clip, t: from, speed, w: 0, fade: 1 / fade, out: false }; this.actUpper = upper;
  }
  stopAction(fade = 0.15) { if (this.act) { this.act.out = true; this.act.fade = 1 / fade; } }
  setActionSpeed(v: number) { if (this.act) this.act.speed = v; }
  /** Stay on the last frame instead of blending back. */
  holdAction() { if (this.act) this.act.hold = true; }
  loopAction() { if (this.act) this.act.loop = true; }
  get acting() { return this.act && !this.act.out ? this.act.clip.name : ''; }
  get actionTime() { return this.act ? this.act.t : 0; }

  private sample(c: Clip, t: number, w: number, first: boolean, mask: boolean) {
    const D = this.r.data, NB = D.NB, f = Math.min(c.n - 1.0001, Math.max(0, (t / c.dur) * (c.n - 1))), i = Math.floor(f), k = f - i, A = (c.start + i) * NB * 4, B = A + NB * 4, q = D.quat, o = this.lq;
    for (let b = 0; b < NB; b++) {
      const wt = mask ? w * UPPER[b] : w; if (wt <= 0) continue;
      const a = A + b * 4, e = B + b * 4, sg = q[a] * q[e] + q[a + 1] * q[e + 1] + q[a + 2] * q[e + 2] + q[a + 3] * q[e + 3] < 0 ? -k : k;
      const x = q[a] * (1 - k) + q[e] * sg, y = q[a + 1] * (1 - k) + q[e + 1] * sg, z = q[a + 2] * (1 - k) + q[e + 2] * sg, v = q[a + 3] * (1 - k) + q[e + 3] * sg, j = b * 4;
      if (first) { o[j] = x; o[j + 1] = y; o[j + 2] = z; o[j + 3] = v; }
      else { const s = o[j] * x + o[j + 1] * y + o[j + 2] * z + o[j + 3] * v < 0 ? -wt : wt, r = 1 - wt; o[j] = o[j] * r + x * s; o[j + 1] = o[j + 1] * r + y * s; o[j + 2] = o[j + 2] * r + z * s; o[j + 3] = o[j + 3] * r + v * s; }
    }
    const p = D.pos, pa = (c.start + i) * 3, h = this.hip; for (let j = 0; j < 3; j++) { const v = p[pa + j] * (1 - k) + p[pa + 3 + j] * k; if (first) h[j] = v; else if (!mask) h[j] += (v - h[j]) * w; }
  }
  private turn(b: number, ax: number, ay: number, az: number, ang: number) {
    const s = Math.sin(ang / 2), o = this.lq, i = b * 4; mulQ(o, i, o[i], o[i + 1], o[i + 2], o[i + 3], ax * s, ay * s, az * s, Math.cos(ang / 2));
  }
  /** Rotation applied in the parent frame. */
  private pre(b: number, ax: number, ay: number, az: number, ang: number) {
    const s = Math.sin(ang / 2), o = this.lq, i = b * 4; mulQ(o, i, ax * s, ay * s, az * s, Math.cos(ang / 2), o[i], o[i + 1], o[i + 2], o[i + 3]);
  }

  /** `dist` throttles far figures; `wind` moves the cape. */
  update(dt: number, dist: number, visible: boolean, time: number) {
    this.flash = Math.max(0, this.flash - dt * 7);
    for (let i = 0; i < this.base.length; i++) { const l = this.base[i]; l.t += dt * l.speed; if (l.clip.loop) l.t %= l.clip.dur; else l.t = Math.min(l.t, l.clip.dur); l.w = Math.min(1, l.w + dt * l.fade); }
    while (this.base.length > 1 && this.base[1].w >= 1) this.base.shift();
    if (this.actPrev && this.spent(this.actPrev, dt)) this.actPrev = null;
    if (this.act && this.spent(this.act, dt)) this.act = null;
    if (!visible) { this.capeOn = false; return; }
    this.skipDt += dt; if (dist > 45 && ++this.skip % (dist > 110 ? 4 : 2)) return; dt = this.skipDt; this.skipDt = 0;
    for (let i = 0; i < this.base.length; i++) { const l = this.base[i]; this.sample(l.clip, l.t, l.w, i === 0, false); }
    if (this.actPrev) this.sample(this.actPrev.clip, this.actPrev.t, this.actPrev.w, false, this.actUpper);
    if (this.act) this.sample(this.act.clip, this.act.t, this.act.w, false, this.actUpper);
    const D = this.r.data, L = this.lq;
    if (this.riding > 0) { const k = this.riding, h = this.hip; h[0] *= 1 - k; h[1] += (0.79 - h[1]) * k; h[2] *= 1 - k; for (let i = 0; i < 2; i++) { const b = LEGS[i], s = i ? -1 : 1; this.pre(b, 1, 0, 0, -1.05 * k); this.pre(b, 0, 0, 1, s * 0.62 * k); this.turn(b + 1, 1, 0, 0, 1.15 * k); } }
    if (this.pitch) { this.pre(1, 1, 0, 0, this.pitch * 0.4); this.pre(2, 1, 0, 0, this.pitch * 0.5); }
    if (this.twist) { this.pre(1, 0, 1, 0, this.twist * 0.5); this.pre(2, 0, 1, 0, this.twist * 0.5); }
    if (this.headYaw || this.headPitch) { this.pre(3, 0, 1, 0, this.headYaw); this.pre(3, 1, 0, 0, this.headPitch); }
    const S = this.scale, cy = Math.cos(this.yaw / 2), sy = Math.sin(this.yaw / 2), cl = Math.cos(this.lean / 2), sl = Math.sin(this.lean / 2), cr = Math.cos(this.roll / 2), sr = Math.sin(this.roll / 2);
    // root = yaw · lean(x) · roll(z)
    const rx = cy * sl * cr + sy * cl * sr, ry = sy * cl * cr - cy * sl * sr, rz = cy * cl * sr - sy * sl * cr, rw = cy * cl * cr + sy * sl * sr, Q = this.wq, P = this.wp, off = D.offset;
    for (let b = 0; b < D.NB; b++) {
      const i = b * 4, a = D.parent[b]; const n = 1 / len4(L[i], L[i + 1], L[i + 2], L[i + 3]);
      const lx = (L[i] *= n), ly = (L[i + 1] *= n), lz = (L[i + 2] *= n), lw = (L[i + 3] *= n);
      let qx, qy, qz, qw, ox, oy, oz, px, py, pz;
      if (a < 0) { qx = rx; qy = ry; qz = rz; qw = rw; ox = this.hip[0]; oy = this.hip[1] - this.crouch * 0.32; oz = this.hip[2]; px = this.x; py = this.y + this.sink; pz = this.z; }
      else { const j = a * 4; qx = Q[j]; qy = Q[j + 1]; qz = Q[j + 2]; qw = Q[j + 3]; ox = off[b * 3]; oy = off[b * 3 + 1]; oz = off[b * 3 + 2]; px = P[a * 3]; py = P[a * 3 + 1]; pz = P[a * 3 + 2]; }
      Q[i] = qx * lw + qw * lx + qy * lz - qz * ly; Q[i + 1] = qy * lw + qw * ly + qz * lx - qx * lz; Q[i + 2] = qz * lw + qw * lz + qx * ly - qy * lx; Q[i + 3] = qw * lw - qx * lx - qy * ly - qz * lz;
      const tx = 2 * (qy * oz - qz * oy), ty = 2 * (qz * ox - qx * oz), tz = 2 * (qx * oy - qy * ox);
      const X = px + S * (ox + qw * tx + qy * tz - qz * ty), Y = py + S * (oy + qw * ty + qz * tx - qx * tz), Z = pz + S * (oz + qw * tz + qx * ty - qy * tx);
      P[b * 3] = X; P[b * 3 + 1] = Y; P[b * 3 + 2] = Z;
    }
    if (this.riding > 0.5) this.stirrups(); this.feet(dt); if (this.right.w > 0.01) this.hand(this.right, 8); if (this.left.w > 0.01) this.hand(this.left, 4);
    if (this.cape) this.simCape(Math.min(dt, 0.05), time); this.r.skin(this.row, 0, this.cape ? D.bones.length : D.NB, Q, P, D.restQ, D.restP, S);
    this.r.set(this.row, 0, this.tint[0], this.tint[1], this.tint[2], this.row * 0.37);
    this.r.set(this.row, 1, this.flash, this.blood, this.wet, this.glow); if ((this.winkT -= dt) < 0) { this.winkT = 1.4 + Math.random() * 4.5; this.blink = 1.9; } this.blink = Math.max(0, this.blink - dt * 9); this.r.set(this.row, 2, this.jaw, Math.min(1, this.blink), 0, 0);
  }

  /** Moves an action on; true once it has faded out. */
  private spent(a: Layer, dt: number) {
    a.t += dt * a.speed;
    if (a.loop) a.t %= a.clip.dur; else if (a.hold) a.t = Math.min(a.t, a.clip.dur); else if (a.t >= a.clip.dur - 0.12 && !a.out) { a.out = true; a.fade = 1 / 0.16; }
    a.w = a.out ? a.w - dt * a.fade : Math.min(1, a.w + dt * a.fade); return a.w <= 0;
  }
  /** Hangs a bone from its parent again after the parent has moved. */
  private hang(b: number) {
    const D = this.r.data, Q = this.wq, P = this.wp, L = this.lq, a = D.parent[b], j = a * 4, i = b * 4, o = b * 3, S = this.scale, v = spin(Q, j, D.offset[o], D.offset[o + 1], D.offset[o + 2]);
    P[o] = P[a * 3] + v[0] * S; P[o + 1] = P[a * 3 + 1] + v[1] * S; P[o + 2] = P[a * 3 + 2] + v[2] * S; mulQ(Q, i, Q[j], Q[j + 1], Q[j + 2], Q[j + 3], L[i], L[i + 1], L[i + 2], L[i + 3]);
  }

  /**
   * Each foot looks for the ground beneath it: the leg bends or stretches, the sole lies along the slope
   * and the hips come down until the lower foot arrives. The stride of the clip rides on top.
   */
  private feet(dt: number) {
    const F = this.floor, k = 1 - Math.exp(-dt * 12); this.plant += ((F ? 1 : 0) - this.plant) * (1 - Math.exp(-dt * (F ? 9 : 18))); if (this.plant < 0.01) { this.plant = 0; this.sink = 0; this.step.fill(0); return; }
    const Q = this.wq, P = this.wp, S = this.scale, T = this.step, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), w = this.plant, was = this.sink - this.crouch * 0.32 * S; let low = 9;
    for (let i = 0; i < 2; i++) {
      const b = LEGS[i], f = (b + 2) * 3, x = P[f], z = P[f + 2], t = i * 3; let up = 0, nose = 0, edge = 0;
      if (F) {
        const y = F(x, z, this.y); up = y - this.y; if (up < -0.5 * S || up > 0.5 * S) up = 0; // a drop, or a wall
        const r = 0.16 * S, a = F(x + sn * r, z + cs * r, this.y) - y, c = F(x - cs * r, z + sn * r, this.y) - y; nose = Math.abs(a) < r * 0.9 ? Math.atan2(a, r) : 0; edge = Math.abs(c) < r * 0.9 ? Math.atan2(c, r) : 0;
      }
      T[t] += (up - T[t]) * k; T[t + 1] += (nose - T[t + 1]) * k; T[t + 2] += (edge - T[t + 2]) * k; low = Math.min(low, T[t]);
      // the clip was drawn over flat ground: its height above the sole is kept
      const lift = P[f + 1] - was - this.y, down = 1 - Math.min(1, Math.max(0, (lift / S - 0.14) / 0.16)); if (Math.abs(T[t] - was) > 1e-3) bend(Q, P, b, b + 1, b + 2, x, P[f + 1] + (T[t] - was) * w, z, sn, 0, cs);
      if (down > 0) { twirl(Q, b + 2, -cs, 0, sn, T[t + 1] * w * down); twirl(Q, b + 2, -sn, 0, -cs, T[t + 2] * w * down); } this.hang(b + 3);
    }
    this.sink += (Math.max(-0.42 * S, Math.min(0.08 * S, low)) * w - this.sink) * k;
  }

  /** In the saddle: soles in the stirrups, knees forward and out. */
  private stirrups() {
    const Q = this.wq, P = this.wp, S = this.scale, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    for (let i = 0; i < 2; i++) { const b = LEGS[i], s = i ? -1 : 1; bend(Q, P, b, b + 1, b + 2, P[0] + S * (cs * 0.35 * s + sn * 0.05), P[1] - 0.72 * S, P[2] + S * (-sn * 0.35 * s + cs * 0.05), sn + cs * s * 0.5, 0, cs - sn * s * 0.5, 0.6); this.hang(b + 3); }
  }

  private hand(h: Hold, b: number) {
    const Q = this.wq, P = this.wp, w = h.w, c = b + 2, s = b + 3, side = b === 4 ? 1 : -1, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let x = h.x, y = h.y, z = h.z; if (h.from >= 0) { x += P[h.from * 3]; y += P[h.from * 3 + 1]; z += P[h.from * 3 + 2]; }
    const led = h.dx !== 0 || h.dy !== 0 || h.dz !== 0;
    if (led && !h.strapped) { const v = spin(Q, s * 4, h.ax, h.ay, h.az); point(Q, c, v[0], v[1], v[2], h.dx, h.dy, h.dz, w); }
    // the wrist stands off the palm by whatever the hand measures
    const D = this.r.data.offset, o = s * 3, v = spin(Q, c * 4, D[o], D[o + 1], D[o + 2]), S = this.scale, wx = x - v[0] * S, wy = y - v[1] * S, wz = z - v[2] * S, C = c * 3;
    bend(Q, P, b, b + 1, c, P[C] + (wx - P[C]) * w, P[C + 1] + (wy - P[C + 1]) * w, P[C + 2] + (wz - P[C + 2]) * w, side * cs * 0.7, -1, -side * sn * 0.7, 1.4);
    if (led && h.strapped) {
      const e = b + 1, E = e * 3; let fx = P[C] - P[E], fy = P[C + 1] - P[E + 1], fz = P[C + 2] - P[E + 2]; const l = 1 / (len3(fx, fy, fz) || 1); fx *= l; fy *= l; fz *= l;
      const n = spin(Q, e * 4, h.ax, h.ay, h.az), nx = n[0], ny = n[1], nz = n[2], kx = fy * nz - fz * ny, ky = fz * nx - fx * nz, kz = fx * ny - fy * nx, a = Math.atan2(kx * h.dx + ky * h.dy + kz * h.dz, nx * h.dx + ny * h.dy + nz * h.dz) * w;
      twirl(Q, e, fx, fy, fz, a); twirl(Q, c, fx, fy, fz, a);
    }
    this.hang(s);
  }

  /** Point in the space of a bone, in metres from its joint, to world. */
  point(b: number, lx: number, ly: number, lz: number, out: { x: number; y: number; z: number }) {
    const Q = this.wq, i = b * 4, x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3], S = this.scale, tx = 2 * (y * lz - z * ly), ty = 2 * (z * lx - x * lz), tz = 2 * (x * ly - y * lx);
    out.x = this.wp[b * 3] + S * (lx + w * tx + y * tz - z * ty); out.y = this.wp[b * 3 + 1] + S * (ly + w * ty + z * tx - x * tz); out.z = this.wp[b * 3 + 2] + S * (lz + w * tz + x * ty - y * tx);
    return out;
  }

  private simCape(dt: number, time: number) {
    const D = this.r.data, S = this.scale, c = BONE.chest, Q = this.wq, P = this.wp, off = D.offset, o = 20 * 3, a = spin(Q, c * 4, off[o], off[o + 1], off[o + 2]);
    let ax = P[c * 3] + S * a[0], ay = P[c * 3 + 1] + S * a[1], az = P[c * 3 + 2] + S * a[2]; const bk = spin(Q, c * 4, 0, 0, -1), hl = len(bk[0], bk[2]) || 1, bx = bk[0] / hl, bz = bk[2] / hl, seg = 0.37 * S; const T = this.pt, V = this.pv;
    if (!this.capeOn || len3(T[0] - ax, T[1] - ay, T[2] - az) > 3) { this.capeOn = true; for (let k = 0; k < 3; k++) { T[k * 3] = V[k * 3] = ax + bx * 0.05 * (k + 1); T[k * 3 + 1] = V[k * 3 + 1] = ay - seg * (k + 1); T[k * 3 + 2] = V[k * 3 + 2] = az + bz * 0.05 * (k + 1); } }
    const g0 = Math.sin(time * 1.7 + this.row) * 0.5 + Math.sin(time * 4.1 + this.row * 2) * 0.35, ox = ax, oz = az, top = ay, drop = Math.max(0.1, ay - P[1]), hx = P[0] + bx * 0.12 * S - ax, hz = P[2] + bz * 0.12 * S - az; let qa = 20;
    for (let k = 0; k < 3; k++, qa++) {
      const j = k * 3, damp = 0.93, vx = (T[j] - V[j]) * damp, vy = (T[j + 1] - V[j + 1]) * damp, vz = (T[j + 2] - V[j + 2]) * damp; V[j] = T[j]; V[j + 1] = T[j + 1]; V[j + 2] = T[j + 2];
      T[j] += vx + (0.8 * (1.4 + g0) * 1.1) * dt * dt * 3; T[j + 1] += vy - 15 * dt * dt; T[j + 2] += vz + 0.6 * (1.4 + g0) * dt * dt * 3;
      // never pass through the back or the calves
      const need = (0.05 + 0.055 * (k + 1)) * S, t = Math.min(1, Math.max(0, (top - T[j + 1]) / drop)), d = (T[j] - ox - hx * t) * bx + (T[j + 2] - oz - hz * t) * bz; if (d < need) { T[j] += bx * (need - d); T[j + 2] += bz * (need - d); }
      let dx = T[j] - ax, dy = T[j + 1] - ay, dz = T[j + 2] - az; const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; T[j] = ax + dx * seg; T[j + 1] = ay + dy * seg; T[j + 2] = az + dz * seg;
      if (T[j + 1] < this.y + 0.06) T[j + 1] = this.y + 0.06;
      // frame: -Y along the segment, +Z toward the wearer
      const Yx = -dx, Yy = -dy, Yz = -dz; let Zx = -bx, Zy = 0, Zz = -bz; const dt2 = Zx * Yx + Zz * Yz; Zx -= Yx * dt2; Zy -= Yy * dt2; Zz -= Yz * dt2; const zl = len3(Zx, Zy, Zz) || 1; Zx /= zl; Zy /= zl; Zz /= zl;
      const Xx = Yy * Zz - Yz * Zy, Xy = Yz * Zx - Yx * Zz, Xz = Yx * Zy - Yy * Zx, tr = Xx + Yy + Zz, qi = qa * 4;
      if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; Q[qi + 3] = s / 4; Q[qi] = (Yz - Zy) / s; Q[qi + 1] = (Zx - Xz) / s; Q[qi + 2] = (Xy - Yx) / s; }
      else if (Xx > Yy && Xx > Zz) { const s = Math.sqrt(1 + Xx - Yy - Zz) * 2; Q[qi + 3] = (Yz - Zy) / s; Q[qi] = s / 4; Q[qi + 1] = (Yx + Xy) / s; Q[qi + 2] = (Zx + Xz) / s; }
      else if (Yy > Zz) { const s = Math.sqrt(1 + Yy - Xx - Zz) * 2; Q[qi + 3] = (Zx - Xz) / s; Q[qi] = (Yx + Xy) / s; Q[qi + 1] = s / 4; Q[qi + 2] = (Zy + Yz) / s; }
      else { const s = Math.sqrt(1 + Zz - Xx - Yy) * 2; Q[qi + 3] = (Xy - Yx) / s; Q[qi] = (Zx + Xz) / s; Q[qi + 1] = (Zy + Yz) / s; Q[qi + 2] = s / 4; }
      P[qa * 3] = ax; P[qa * 3 + 1] = ay; P[qa * 3 + 2] = az;
      ax = T[j]; ay = T[j + 1]; az = T[j + 2];
    }
  }
  /** `plain` draws the sculpted head, by far the finest part, in its light version. */
  submit(low: boolean, plain = low) { for (const p of this.parts) this.r.push(p, this.row, p[0] === '@' ? plain : low); }
}
