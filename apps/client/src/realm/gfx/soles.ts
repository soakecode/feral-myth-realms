import type { CastData } from './cast.js';
import type { Tread } from './gait.js';
import { bend, hang, spin, twirl } from './limb.js';
import { len } from '../world/metric.js';

/** Height of a surface under a foot. */
export type Floor = (x: number, z: number, y: number) => number;
/** What the feet need to know of the body they carry. */
export interface Walker { x: number; y: number; z: number; yaw: number; hipYaw: number; lean: number; roll: number; scale: number; crouch: number; readonly wq: Float32Array; readonly wp: Float32Array }

/** Thigh, shin, foot and toes. */
export const LEGS = [12, 16];
/** From the ankle to the tip of the boot, to the ball of the foot and to the back of the heel, how high it is over the sole, and how far a leg reaches: metres, for a body of scale 1. */
const TIP = 0.2, BALL = 0.135, HEEL = 0.075, ANKLE = 0.095, REACH = 0.834;
/** Farther than this from the soles of a body, up or down, there is nothing to step on. */ const DEPTH = 0.62;
/** What tells a step from a slope, and how finely a tread is felt for. */ const RISER = 0.05, GRAIN = 0.04;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const U = new Float32Array(3);
/** One foot: planted on a spot of the world, or on its way to the next. */
class Foot {
  on = true; /** Share of the swing gone by, and where it began. */ q = 0; q0 = 0; /** Seconds of a step taken on its own, away from any gait. */ own = 0; wait = 0;
  /** The spot the ball of the foot holds, its height, and which way the toes pointed there. */ x = 0; z = 0; h = 0; yaw = 0;
  /** From where the clip has the foot to where it is, now and when it left the ground. */ ox = 0; oz = 0; ox0 = 0; oz0 = 0; h0 = 0; turn = 0;
  /** Where it is going: the place the body asks for, what it found there and how far from it a sole fits. */ bx = 1e9; bz = 1e9; tx = 0; tz = 0; h1 = 0; shift = 0; deep = 0; nose1 = 0; edge1 = 0; set = false;
  nose = 0; edge = 0; raise = 0; tip = 0; /** A height that changed at once is made good little by little. */ base = 0; slip = 0; mark = false;
  // worked out anew every frame
  X = 0; Y = 0; Z = 0; u = -1; lift = 0; w = 0; gx = 0; gz = 0; cx = 0; cz = 0;
}

/**
 * Feet that hold on to the ground. In each stride a foot comes down on one spot of the world and stays there while the
 * body goes over it; then it travels to the next, over whatever stands in between. On stairs that spot is a tread, far
 * enough from the riser for the toes and from the edge for the ball of the foot. The hips come down just as much as the
 * lower leg needs once its heel has come up. What the clip draws rides on top of all this.
 */
export class Soles {
  /** How deep the treads underfoot are, in metres; 0 on open ground. */ tread = 0;
  /** Metres the hips have come down. */ sink = 0;
  private plant = 0; private grip = 0; private px = NaN; private pz = 0; private py = 0; private vx = 0; private vz = 0; private vy = 0; private facing = 0; private readonly feet = [new Foot(), new Foot()];
  // the gait: how far the stride has gone since the left foot came down, strides a second and the marks the feet leave
  private going = false; private went = false; private free = true; private beat = 0; private rate = 1; private at = 0; private duty = 0.6; private wide = 0.08; private front = 0; private span = 1;

  /** A gait between two, `k` of the way. */
  walk(a: Tread, b: Tread, k: number, beat: number, rate: number) { this.going = true; this.free = false; this.beat = beat; this.rate = Math.max(0.05, rate); this.at = a.at + (b.at - a.at) * k; this.duty = a.duty + (b.duty - a.duty) * k; this.wide = a.wide + (b.wide - a.wide) * k; this.front = a.front + (b.front - a.front) * k; this.span = a.span + (b.span - a.span) * k; }
  /** On the spot; `free` when the clip moves the feet about by itself. */
  stay(free: boolean) { this.going = false; this.free = free; }
  /** A foot as it stands: 0 the left one. */
  foot(i: number): { readonly on: boolean; readonly x: number; readonly z: number; readonly h: number } { return this.feet[i]; }

  /** `loose`: how much a movement of the whole body has taken over the legs. */
  step(B: Walker, D: CastData, L: Float32Array, F: Floor | null, dt: number, loose: number) {
    this.plant += ((F ? 1 : 0) - this.plant) * damp(F ? 9 : 18, dt); if (this.plant < 0.01) { this.plant = this.sink = this.grip = this.tread = 0; this.px = NaN; return; }
    if (dt <= 0) dt = 1e-4; const Q = B.wq, P = B.wp, S = B.scale, w = this.plant, y = B.y, was = this.sink, sn = Math.sin(B.yaw), cs = Math.cos(B.yaw), head = B.yaw + B.hipYaw, dx = Math.sin(head), dz = Math.cos(head), feet = this.feet; this.facing = head;
    if (!(this.px === this.px) || len(B.x - this.px, B.z - this.pz) > 1.2 || Math.abs(y - this.py) > 1.2) this.fresh(y); else { const k = damp(14, dt); this.vx += ((B.x - this.px) / dt - this.vx) * k; this.vz += ((B.z - this.pz) / dt - this.vz) * k; this.vy += (clamp((y - this.py) / dt, -4, 4) - this.vy) * k; } this.px = B.x; this.py = y; this.pz = B.z;
    this.grip += ((this.free ? 0 : 1 - loose) - this.grip) * damp(this.free ? 14 : 10, dt); const hold = this.grip * w, slack = this.grip < 0.05;
    // legs that cover less ground than the clip draws, as on stairs, come down nearer
    const stretch = this.going ? clamp((this.vx * dx + this.vz * dz) / (this.rate * this.span * S || 1), 0, 1.35) : 1, lc = Math.cos(B.lean), ls = Math.sin(B.lean), rc = Math.cos(B.roll), rs = Math.sin(B.roll);
    // where the clip has a joint with the body upright: a lean must not take the feet off the ground
    const upright = (j: number) => { const ux = P[j] - B.x, uy = P[j + 1] - y - was, uz = P[j + 2] - B.z, ax = ux * cs - uz * sn, az = ux * sn + uz * cs, ay = uy * lc + az * ls, lz = az * lc - uy * ls, lx = ax * rc + ay * rs; U[0] = B.x + lx * cs + lz * sn; U[1] = ay * rc - ax * rs; U[2] = B.z - lx * sn + lz * cs; };
    for (let i = 0; i < 2; i++) {
      const f = feet[i], A = (LEGS[i] + 2) * 3, side = i ? -1 : 1; upright(A); f.cx = U[0]; f.cz = U[2]; f.lift = U[1] + B.crouch * 0.32 * S; f.u = -1;
      if (this.going) { const u = this.beat + (i ? 0.5 : 0) - this.at; f.u = u - Math.floor(u); }
      // it rolls from heel to toe over the ball of the foot: that is what stays where it came down
      const down = f.u >= 0 && f.u < this.duty, gw = side * this.wide * S; f.turn = f.on && !slack ? clamp(angle(f.yaw - head), -0.75, 0.75) : f.turn * Math.exp(-dt * 14); upright(A + 3); const tc = Math.cos(f.turn), ts = Math.sin(f.turn), bx = U[0] - f.cx, bz = U[2] - f.cz; f.gx = f.cx + bx * tc + bz * ts; f.gz = f.cz + bz * tc - bx * ts;
      if (this.went && !this.going && !f.on) this.leave(f, f.q);
      if (this.going && !(f.own && down)) {
        if (down) { if (!f.on) this.land(f, F, y); f.own = 0; }
        else {
          const q = (f.u - this.duty) / (1 - this.duty); if (f.on || f.own || q < f.q - 0.3) this.leave(f, q); f.q = q;
          const t = Math.min(0.7, ((1 - q) * (1 - this.duty)) / this.rate), fw = this.front * S, X = B.x + this.vx * t + gw * dz, Z = B.z + this.vz * t - gw * dx, s = ease(f.q0, 1, q); this.seek(f, F, X + fw * stretch * dx, Z + fw * stretch * dz, y + this.vy * t, dx, dz, S, q, dt);
          f.ox = f.ox0 * (1 - s) + (f.tx - X - fw * dx) * s; f.oz = f.oz0 * (1 - s) + (f.tz - Z - fw * dz) * s;
        }
      } else if (!f.on) { // a step of its own, to come under the hips again
        f.q = Math.min(1, f.q + dt / (f.own || 0.26)); const t = (1 - f.q) * (f.own || 0.26), X = f.cx + this.vx * t, Z = f.cz + this.vz * t, s = ease(f.q0, 1, f.q); this.seek(f, F, X, Z, y + this.vy * t, dx, dz, S, f.q, dt); f.ox = f.ox0 * (1 - s) + (f.tx - X) * s; f.oz = f.oz0 * (1 - s) + (f.tz - Z) * s; if (f.q >= 1) this.land(f, F, y);
      }
      if (slack) { const h = this.level(F, f.cx, f.cz, y); f.x = f.gx; f.z = f.gz; f.ox = f.oz = f.turn = 0; f.yaw = head; if (Math.abs(h - f.h) > 0.03) f.mark = true; f.h = h; f.nose1 = f.edge1 = 0; f.on = true; }
      else if (f.on) { // held where it came down, unless the body has gone too far
        let ox = f.x - f.gx, oz = f.z - f.gz; const l = len(ox, oz), most = (this.going ? 0.34 : 0.42) * S, far = Math.min(l - most, len(f.x - B.x, f.z - B.z) - Math.max(0.5 * S, len(f.gx - B.x, f.gz - B.z)));
        if (far > 0 && this.going && feet[1 - i].on) { this.leave(f, 0); f.own = 0.2; } else if (far > 0) { ox *= 1 - far / l; oz *= 1 - far / l; f.x = f.gx + ox; f.z = f.gz + oz; const h = this.level(F, f.x, f.z, y); if (Math.abs(h - f.h) > 0.03) f.mark = true; f.h = h; } f.ox = ox; f.oz = oz;
      }
    }
    this.went = this.going; if (!this.going && !slack) this.settle(head, S, dt);
    let drop = -9; for (let i = 0; i < 2; i++) {
      const f = feet[i], b = LEGS[i], G = (b + 2) * 4, H = b * 3, d = f.h1 - f.h0; let base = f.h, high = 0; f.X = f.cx + f.ox * this.grip; f.Z = f.cz + f.oz * this.grip;
      if (f.on) { f.w = f.u >= 0 ? 1 - 0.5 * ease(0.8, 1, f.u / this.duty) : 1; f.nose += (f.nose1 - f.nose) * damp(16, dt); f.edge += (f.edge1 - f.edge) * damp(16, dt); }
      else { const hop = Math.min(1, Math.abs(d) / (0.3 * S)) * hold; base = f.h0 + d * (d > 0 ? ease(0, 0.7, f.q) : ease(0.3, 1, f.q));
        // up a step a foot rises before it goes forward, and keeps no more height over the tread than it needs
        if (!f.own && d > 0.05 && this.going) { const k = hop * (1 - ease(0.04, 0.34, f.q)) * 0.8; f.X += (f.x - dx * BALL * S - f.X) * k; f.Z += (f.z - dz * BALL * S - f.Z) * k; } if (f.lift > ANKLE * S) f.lift -= (f.lift - ANKLE * S) * 0.62 * hop * (d > 0 ? 1 : 0.5);
        f.w = ease(0.62, 1, f.q); if (f.own) high = (0.03 * S + 0.12 * len(f.tx - f.cx - f.ox0, f.tz - f.cz - f.oz0)) * Math.sin(Math.PI * f.q); f.nose += (f.nose1 - f.nose) * damp(9, dt); f.edge += (f.edge1 - f.edge) * damp(9, dt); }
      if (f.mark) { f.mark = false; f.slip += f.base - base; } f.slip *= Math.exp(-dt * 22); f.base = base; base += f.slip;
      // the foot itself: upright whatever the body leans, as the clip pitches it, but flat or toes first when it changes level
      if (B.lean || B.roll) { twirl(Q, b + 2, cs, 0, -sn, -B.lean * hold); twirl(Q, b + 2, sn, 0, cs, -B.roll * hold); }
      const o = (b + 3) * 3, v = spin(Q, G, D.offset[o], D.offset[o + 1], D.offset[o + 2]), pitch = Math.atan2(v[1], len(v[0], v[2])) + 0.449, steep = this.going ? Math.min(1, Math.abs(d) / 0.16) * hold : 0; let turn = 0;
      if (steep > 0.05) { turn = ((d > 0 ? Math.min(pitch, 0.02) : -0.2) - pitch) * steep * (f.on ? 1 - ease(0.05, 0.18, f.u) : ease(0.2, 0.6, f.q)); twirl(Q, b + 2, -dz, 0, dx, turn); } if (f.turn) twirl(Q, b + 2, 0, 1, 0, f.turn * hold);
      let Y = base + f.lift + high;
      if (!f.on && hold > 0.2) { // over whatever stands between one spot and the next
        const p = pitch + turn, up = Math.sin(p) * S, c = Math.cos(p) * S, tip = Y + up * TIP - ANKLE * S, x = f.X + dx * c * TIP, z = f.Z + dz * c * TIP, run = Math.min(0.2, 0.05 * len(this.vx, this.vz) + 0.05) * S * (1 - f.q) * (this.vx * dx + this.vz * dz < 0 ? -1 : 1);
        const need = 0.012 * S + Math.max(this.level(F, x, z, y) - tip, this.level(F, x + dx * run, z + dz * run, y) - tip, this.level(F, f.X - dx * c * HEEL, f.Z - dz * c * HEEL, y) - (Y - up * HEEL - ANKLE * S)); f.raise = need > f.raise ? f.raise + (need - f.raise) * damp(34, dt) : Math.max(0, need, f.raise * Math.exp(-dt * 10));
      } else f.raise *= Math.exp(-dt * 26);
      Y += f.raise;
      // how far below the hips are asked to go, once the heel has done its part
      const r = REACH * S, more = P[H + 1] - Y - Math.sqrt(Math.max(1e-3, r * r - (f.X - P[H]) ** 2 - (f.Z - P[H + 2]) ** 2)), most = f.on && f.u >= 0 ? 0.085 * S * ease(0.25, 0.7, f.u / this.duty) : 0; f.tip += (clamp(more, 0, most) - f.tip) * damp(20, dt); f.Y = Y + f.tip; drop = Math.max(drop, (more - f.tip) * f.w + (f.w - 1) * 0.25 * S);
    }
    const goal = clamp(was - drop, -0.45 * S, 0) * w; this.sink += (goal - this.sink) * damp(goal < this.sink ? 17 : 9, dt); const move = this.sink - was; if (move) for (let b = 1; b < P.length; b += 3) P[b] += move;
    for (let i = 0; i < 2; i++) {
      const f = feet[i], b = LEGS[i], A = (b + 2) * 3, low = (1 - ease(0.14, 0.3, f.lift / S)) * w, up = f.tip > 1e-3 ? Math.asin(Math.min(0.9, f.tip / (BALL * S))) * w : 0;
      bend(Q, P, b, b + 1, b + 2, P[A] + (f.X - P[A]) * w, P[A + 1] + (f.Y - P[A + 1]) * w, P[A + 2] + (f.Z - P[A + 2]) * w, dx, 0, dz);
      twirl(Q, b + 2, -dz, 0, dx, f.nose * low - up); if (f.edge) twirl(Q, b + 2, -dx, 0, -dz, f.edge * low); hang(D, Q, P, L, S, b + 3); if (up) twirl(Q, b + 3, -dz, 0, dx, up);
    }
    this.tread = Math.max(feet[0].deep, feet[1].deep);
  }

  /** Somewhere else all at once: both feet come down where the clip has them. */
  private fresh(y: number) { this.vx = this.vz = this.vy = 0; this.went = this.going; for (const f of this.feet) { f.on = false; f.q = 1; f.q0 = f.own = f.wait = f.ox = f.oz = f.ox0 = f.oz0 = f.turn = f.raise = f.tip = f.slip = f.shift = f.deep = 0; f.h = f.h0 = f.h1 = f.base = y; f.bx = 1e9; f.set = false; } }
  private level(F: Floor | null, x: number, z: number, y: number) { if (!F) return y; const h = F(x, z, y); return Math.abs(h - y) > DEPTH ? y : h; }
  private leave(f: Foot, q: number) { f.on = false; f.q = q; f.q0 = Math.min(0.9, q); f.ox0 = f.ox; f.oz0 = f.oz; f.h0 = f.h1 = f.h; f.bx = 1e9; f.set = false; f.own = 0; f.mark = true; }
  private land(f: Foot, F: Floor | null, y: number) { f.on = true; f.x = f.gx + f.ox; f.z = f.gz + f.oz; f.h = f.set && len(f.cx + f.ox - f.tx, f.cz + f.oz - f.tz) < 0.08 ? f.h1 : this.level(F, f.x, f.z, y); f.yaw = this.facing + f.turn; f.own = f.wait = 0; f.mark = true; }

  /** Looks for the next spot: once as the foot leaves, and again if the body turns out to go elsewhere. */
  private seek(f: Foot, F: Floor | null, x: number, z: number, y: number, dx: number, dz: number, S: number, q: number, dt: number) {
    if (len(x - f.bx, z - f.bz) > (q > 0.8 ? 0.3 : q > 0.45 ? 0.14 : 0.06) * S) { const h = f.h1; f.bx = x; f.bz = z; this.fit(f, F, x, z, y, dx, dz, S); if (Math.abs(h - f.h1) > 0.02) f.mark = true; }
    const k = f.set ? damp(30, dt) : 1; f.set = true; f.tx += (f.bx + f.shift * dx - f.tx) * k; f.tz += (f.bz + f.shift * dz - f.tz) * k;
  }
  /** How far from a place, along the foot, a whole sole has room between a riser and the next edge, and how high it is there. */
  private fit(f: Foot, F: Floor | null, x: number, z: number, y: number, dx: number, dz: number, S: number) {
    f.shift = f.deep = f.nose1 = f.edge1 = 0; f.h1 = y; if (!F) return; let h = F(x, z, y), base = 0;
    if (Math.abs(h - y) > DEPTH) for (let i = 1; i < 9; i++) { const o = (i & 1 ? -0.07 : 0.07) * ((i + 1) >> 1), v = F(x + dx * o * S, z + dz * o * S, y); if (Math.abs(v - y) <= DEPTH) { h = v; base = o; break; } }
    if (Math.abs(h - y) > DEPTH) return; f.h1 = h;
    const X = x + dx * base * S, Z = z + dz * base * S, a = (F(X + dx * TIP * S, Z + dz * TIP * S, y) - h) / S, c = (F(X - dx * 0.12 * S, Z - dz * 0.12 * S, y) - h) / S;
    if (Math.abs(a) < 0.12 && Math.abs(c) < 0.075 && Math.abs(a / TIP + c / 0.12) < 0.35) { const l = (F(X - dz * 0.07 * S, Z + dx * 0.07 * S, y) - h) / S; f.shift = base * S; f.nose1 = Math.atan2(a - c, TIP + 0.12); f.edge1 = Math.abs(l) < 0.06 ? Math.atan2(l, 0.07) : 0; return; }
    // a step: how much of it there is ahead of the foot and behind it
    let fore = 9, rear = 9, up = false, high = false, last = h; for (let i = 1; i < 10; i++) { const v = F(X + dx * i * GRAIN * S, Z + dz * i * GRAIN * S, y); if (Math.abs(v - last) > RISER) { fore = (i - 0.5) * GRAIN; up = v > last; break; } last = v; }
    last = h; for (let i = 1; i < 10; i++) { const v = F(X - dx * i * GRAIN * S, Z - dz * i * GRAIN * S, y); if (Math.abs(v - last) > RISER) { rear = (i - 0.5) * GRAIN; high = v > last; break; } last = v; }
    const hi = fore > 8 ? 9 : up ? fore - TIP - 0.02 : fore - BALL + 0.01, lo = rear > 8 ? -9 : high ? HEEL + 0.015 - rear : -rear - 0.015, go = lo > hi ? (up ? hi : (lo + hi) / 2) : clamp(0, lo, hi); f.shift = (base + clamp(go, -0.24, 0.24)) * S; if (fore < 8 && rear < 8) f.deep = (fore + rear) * S;
  }

  /** Standing: a foot left behind, or turned too far, takes a step while the other holds. */
  private settle(head: number, S: number, dt: number) {
    const [a, b] = this.feet; if (!a.on || !b.on) return; let best = 1, who: Foot | null = null;
    for (const f of this.feet) { const e = len(f.ox - f.shift * Math.sin(head), f.oz - f.shift * Math.cos(head)) / (0.12 * S), k = Math.max(e, Math.abs(angle(f.yaw - head)) / 0.42); f.wait = k > 1 ? f.wait + dt : 0; if (k > best && f.wait > (k > 2 ? 0.02 : 0.12)) { best = k; who = f; } }
    if (who) { this.leave(who, 0); who.own = clamp(0.36 - 0.05 * best, 0.2, 0.32); }
  }
}
