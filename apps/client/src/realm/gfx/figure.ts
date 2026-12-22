import type { CastRenderer, Clip, Tint } from './cast.js';

const mulQ = (o: Float32Array, i: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) => {
  o[i] = ax * bw + aw * bx + ay * bz - az * by;
  o[i + 1] = ay * bw + aw * by + az * bx - ax * bz;
  o[i + 2] = az * bw + aw * bz + ax * by - ay * bx;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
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
    for (const l of this.base) { l.t += dt * l.speed; if (l.clip.loop) l.t %= l.clip.dur; else l.t = Math.min(l.t, l.clip.dur); l.w = Math.min(1, l.w + dt * l.fade); }
    while (this.base.length > 1 && this.base[1].w >= 1) this.base.shift();
    for (const k of ['actPrev', 'act'] as const) {
      const a = this[k]; if (!a) continue; a.t += dt * a.speed;
      if (a.loop) a.t %= a.clip.dur; else if (a.hold) a.t = Math.min(a.t, a.clip.dur); else if (a.t >= a.clip.dur - 0.12 && !a.out) { a.out = true; a.fade = 1 / 0.16; }
      a.w = a.out ? a.w - dt * a.fade : Math.min(1, a.w + dt * a.fade); if (a.w <= 0) this[k] = null;
    }
    if (!visible) { this.capeOn = false; return; }
    this.skipDt += dt; if (dist > 45 && ++this.skip % (dist > 110 ? 4 : 2)) return; dt = this.skipDt; this.skipDt = 0;
    this.base.forEach((l, i) => this.sample(l.clip, l.t, l.w, i === 0, false));
    if (this.actPrev) this.sample(this.actPrev.clip, this.actPrev.t, this.actPrev.w, false, this.actUpper);
    if (this.act) this.sample(this.act.clip, this.act.t, this.act.w, false, this.actUpper);
    const D = this.r.data, L = this.lq;
    if (this.riding > 0) { const k = this.riding; for (const [b, s] of [[12, 1], [16, -1]] as const) { this.pre(b, 1, 0, 0, -1.05 * k); this.pre(b, 0, 0, 1, s * 0.62 * k); this.turn(b + 1, 1, 0, 0, 1.15 * k); } }
    if (this.pitch) { this.pre(1, 1, 0, 0, this.pitch * 0.4); this.pre(2, 1, 0, 0, this.pitch * 0.5); }
    if (this.twist) { this.pre(1, 0, 1, 0, this.twist * 0.5); this.pre(2, 0, 1, 0, this.twist * 0.5); }
    if (this.headYaw || this.headPitch) { this.pre(3, 0, 1, 0, this.headYaw); this.pre(3, 1, 0, 0, this.headPitch); }
    const S = this.scale, cy = Math.cos(this.yaw / 2), sy = Math.sin(this.yaw / 2), cl = Math.cos(this.lean / 2), sl = Math.sin(this.lean / 2), cr = Math.cos(this.roll / 2), sr = Math.sin(this.roll / 2);
    // root = yaw · lean(x) · roll(z)
    const rx = cy * sl * cr + sy * cl * sr, ry = sy * cl * cr - cy * sl * sr, rz = cy * cl * sr - sy * sl * cr, rw = cy * cl * cr + sy * sl * sr, Q = this.wq, P = this.wp, off = D.offset;
    for (let b = 0; b < D.NB; b++) {
      const i = b * 4, a = D.parent[b]; const n = 1 / Math.hypot(L[i], L[i + 1], L[i + 2], L[i + 3]);
      const lx = L[i] * n, ly = L[i + 1] * n, lz = L[i + 2] * n, lw = L[i + 3] * n;
      let qx, qy, qz, qw, ox, oy, oz, px, py, pz;
      if (a < 0) { qx = rx; qy = ry; qz = rz; qw = rw; ox = this.hip[0]; oy = this.hip[1] - this.crouch * 0.32; oz = this.hip[2]; px = this.x; py = this.y; pz = this.z; }
      else { const j = a * 4; qx = Q[j]; qy = Q[j + 1]; qz = Q[j + 2]; qw = Q[j + 3]; ox = off[b * 3]; oy = off[b * 3 + 1]; oz = off[b * 3 + 2]; px = P[a * 3]; py = P[a * 3 + 1]; pz = P[a * 3 + 2]; }
      mulQ(Q, i, qx, qy, qz, qw, lx, ly, lz, lw);
      const tx = 2 * (qy * oz - qz * oy), ty = 2 * (qz * ox - qx * oz), tz = 2 * (qx * oy - qy * ox);
      const X = px + S * (ox + qw * tx + qy * tz - qz * ty), Y = py + S * (oy + qw * ty + qz * tx - qx * tz), Z = pz + S * (oz + qw * tz + qx * ty - qy * tx);
      P[b * 3] = X; P[b * 3 + 1] = Y; P[b * 3 + 2] = Z;
      this.r.write(this.row, b, Q, i, X, Y, Z, D.restQ, D.restP, S);
    }
    if (this.cape) this.simCape(Math.min(dt, 0.05), time);
    this.r.set(this.row, 0, this.tint[0], this.tint[1], this.tint[2], this.row * 0.37);
    this.r.set(this.row, 1, this.flash, this.blood, this.wet, this.glow); if ((this.winkT -= dt) < 0) { this.winkT = 1.4 + Math.random() * 4.5; this.blink = 1.9; } this.blink = Math.max(0, this.blink - dt * 9); this.r.set(this.row, 2, this.jaw, Math.min(1, this.blink), 0, 0);
  }

  /** Point in the space of a bone, in metres from its joint, to world. */
  point(b: number, lx: number, ly: number, lz: number, out: { x: number; y: number; z: number }) {
    const Q = this.wq, i = b * 4, x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3], S = this.scale, tx = 2 * (y * lz - z * ly), ty = 2 * (z * lx - x * lz), tz = 2 * (x * ly - y * lx);
    out.x = this.wp[b * 3] + S * (lx + w * tx + y * tz - z * ty); out.y = this.wp[b * 3 + 1] + S * (ly + w * ty + z * tx - x * tz); out.z = this.wp[b * 3 + 2] + S * (lz + w * tz + x * ty - y * tx);
    return out;
  }

  private simCape(dt: number, time: number) {
    const D = this.r.data, S = this.scale, c = BONE.chest, Q = this.wq, P = this.wp, off = D.offset, i = c * 4, x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3];
    const rot = (ax: number, ay: number, az: number): [number, number, number] => { const tx = 2 * (y * az - z * ay), ty = 2 * (z * ax - x * az), tz = 2 * (x * ay - y * ax); return [ax + w * tx + y * tz - z * ty, ay + w * ty + z * tx - x * tz, az + w * tz + x * ty - y * tx]; };
    const o = 20 * 3, a = rot(off[o], off[o + 1], off[o + 2]), bk = rot(0, 0, -1), hl = Math.hypot(bk[0], bk[2]) || 1, bx = bk[0] / hl, bz = bk[2] / hl, seg = 0.37 * S;
    let ax = P[c * 3] + S * a[0], ay = P[c * 3 + 1] + S * a[1], az = P[c * 3 + 2] + S * a[2]; const T = this.pt, V = this.pv;
    if (!this.capeOn || Math.hypot(T[0] - ax, T[1] - ay, T[2] - az) > 3) { this.capeOn = true; for (let k = 0; k < 3; k++) { T[k * 3] = V[k * 3] = ax + bx * 0.05 * (k + 1); T[k * 3 + 1] = V[k * 3 + 1] = ay - seg * (k + 1); T[k * 3 + 2] = V[k * 3 + 2] = az + bz * 0.05 * (k + 1); } }
    const g0 = Math.sin(time * 1.7 + this.row) * 0.5 + Math.sin(time * 4.1 + this.row * 2) * 0.35, ox = ax, oz = az; let qa = 20;
    for (let k = 0; k < 3; k++, qa++) {
      const j = k * 3, damp = 0.93, vx = (T[j] - V[j]) * damp, vy = (T[j + 1] - V[j + 1]) * damp, vz = (T[j + 2] - V[j + 2]) * damp; V[j] = T[j]; V[j + 1] = T[j + 1]; V[j + 2] = T[j + 2];
      T[j] += vx + (0.8 * (1.4 + g0) * 1.1) * dt * dt * 3; T[j + 1] += vy - 15 * dt * dt; T[j + 2] += vz + 0.6 * (1.4 + g0) * dt * dt * 3;
      // never pass through the back or the calves
      const need = (0.05 + 0.055 * (k + 1)) * S, d = (T[j] - ox) * bx + (T[j + 2] - oz) * bz; if (d < need) { T[j] += bx * (need - d); T[j + 2] += bz * (need - d); }
      let dx = T[j] - ax, dy = T[j + 1] - ay, dz = T[j + 2] - az; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; T[j] = ax + dx * seg; T[j + 1] = ay + dy * seg; T[j + 2] = az + dz * seg;
      if (T[j + 1] < this.y + 0.06) T[j + 1] = this.y + 0.06;
      // frame: -Y along the segment, +Z toward the wearer
      const Yx = -dx, Yy = -dy, Yz = -dz; let Zx = -bx, Zy = 0, Zz = -bz; const dt2 = Zx * Yx + Zz * Yz; Zx -= Yx * dt2; Zy -= Yy * dt2; Zz -= Yz * dt2; const zl = Math.hypot(Zx, Zy, Zz) || 1; Zx /= zl; Zy /= zl; Zz /= zl;
      const Xx = Yy * Zz - Yz * Zy, Xy = Yz * Zx - Yx * Zz, Xz = Yx * Zy - Yy * Zx, tr = Xx + Yy + Zz, qi = qa * 4;
      if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; Q[qi + 3] = s / 4; Q[qi] = (Yz - Zy) / s; Q[qi + 1] = (Zx - Xz) / s; Q[qi + 2] = (Xy - Yx) / s; }
      else if (Xx > Yy && Xx > Zz) { const s = Math.sqrt(1 + Xx - Yy - Zz) * 2; Q[qi + 3] = (Yz - Zy) / s; Q[qi] = s / 4; Q[qi + 1] = (Yx + Xy) / s; Q[qi + 2] = (Zx + Xz) / s; }
      else if (Yy > Zz) { const s = Math.sqrt(1 + Yy - Xx - Zz) * 2; Q[qi + 3] = (Zx - Xz) / s; Q[qi] = (Yx + Xy) / s; Q[qi + 1] = s / 4; Q[qi + 2] = (Zy + Yz) / s; }
      else { const s = Math.sqrt(1 + Zz - Xx - Yy) * 2; Q[qi + 3] = (Xy - Yx) / s; Q[qi] = (Zx + Xz) / s; Q[qi + 1] = (Zy + Yz) / s; Q[qi + 2] = s / 4; }
      this.r.write(this.row, qa, Q, qi, ax, ay, az, D.restQ, D.restP, S);
      ax = T[j]; ay = T[j + 1]; az = T[j + 2];
    }
  }
  submit(low: boolean) { for (const p of this.parts) this.r.push(p, this.row, low); }
}
