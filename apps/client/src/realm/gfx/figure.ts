import { features, level, rounded, type CastRenderer, type Clip, type Tint } from './cast.js';
import { SHOT, TREAD } from './gait.js';
import { bend, hang, point, spin, twirl } from './limb.js';
import { Mien } from './mien.js';
import { NOCK, SHELF, type Taste } from './packs.js';
import { LEGS, Soles, type Floor } from './soles.js';
import { len, len3, len4 } from '../world/metric.js';

const mulQ = (o: Float32Array, i: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number) => {
  o[i] = ax * bw + aw * bx + ay * bz - az * by;
  o[i + 1] = ay * bw + aw * by + az * bx - ax * bz;
  o[i + 2] = az * bw + aw * bz + ax * by - ay * bx;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
/** Bodies that wear a pelt over the shoulders, too fine to be worth it from afar. */ export const FURS: Record<string, string> = { guardian: '+wolf', berserker: '+bear', bearHood: '+hood', wolfHelm: '+mane', coat: '+trim', 'coat~': '+trim~', bow: '+string' };
/** A hand sent to a place in the world, in metres; `from` a bone when it goes along with it. */
export interface Hold {
  /** How far the hand obeys, 0 to 1. */ w: number; from: number; x: number; y: number; z: number;
  /** Direction of whatever is held, in the space of the hand's slot, and where it should point in the world. All zeros: the hand keeps its own. */
  ax: number; ay: number; az: number; dx: number; dy: number; dz: number;
  /** The thing is strapped to the forearm, which only rolls to face that way. */ strapped: boolean;
}
const hold = (): Hold => ({ w: 0, from: -1, x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0, dx: 0, dy: 0, dz: 0, strapped: false });
export type { Floor };
const conj = new Float32Array(4), CONJ = (q: Float32Array, i: number) => { conj[0] = -q[i]; conj[1] = -q[i + 1]; conj[2] = -q[i + 2]; conj[3] = q[i + 3]; return conj; };
/** Ways of standing whose feet stay where they are; other clips move them about by themselves. */
const STILL = /^(Stand|Talk|Listen|Idle|Unarmed_Idle|2H_Melee_Idle|Knead|Stir|Tinker|Warm|Hammer|Pick|Strike|Sweep|Bear|Bow)/, rests = new Map<string, boolean>(), still = (n: string) => { let v = rests.get(n); if (v === undefined) rests.set(n, (v = STILL.test(n))); return v; };
interface Layer { clip: Clip; t: number; speed: number; w: number; fade: number; out: boolean; hold?: boolean; loop?: boolean; /** A blow: the hand closes hard and the weapon goes where the clip takes it. */ firm?: boolean; /** A second gait in step with the first, and how much of it. */ mate?: Clip; k: number }

/** Upper-body membership per animated bone (hips … toes). */
const UPPER = [0, 0.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0], arm = (b: number) => UPPER.map((_, i) => (i >= b && i < b + 4 ? 1 : 0)), LEFT = arm(4), RIGHT = arm(8);
export const BONE = { hips: 0, spine: 1, chest: 2, head: 3, upperarmL: 4, lowerarmL: 5, handL: 6, slotL: 7, upperarmR: 8, lowerarmR: 9, handR: 10, slotR: 11, upperlegL: 12, lowerlegL: 13, footL: 14, toesL: 15, upperlegR: 16, lowerlegR: 17, footR: 18, toesR: 19, cape: 20 } as const;

/** Somewhere to work points out. */ const SPOT = { x: 0, y: 0, z: 0 };
/** How far a shoulder comes down with its arm, in metres. */ const SLOPE = 0.032;
/** How far the clothed front of the hips, the belly, the chest and the collar stands from their joints. */
const DEEP = [0.17, 0.185, 0.215, 0.19];
/** How far from its shoulder a hand can close round something, in metres. */ export const ARM = 0.585;
/** Metres from the grip to the far end of what a hand holds. */
export const SPAN: Record<string, number> = { sword: 0.965, axe: 0.52, axeL: 0.52, maul: 1.09, spear: 1.39, staff: 1.02 };
/** What stands around a body: it moves a point out of itself, and tells how far a line goes. */
export interface Walls { clear(p: { x: number; y: number; z: number }, r: number): boolean; ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number }
/** How far a blade tips in the hand when there is nothing to fear. */
const GRIP: Record<string, number> = { sword: -0.45, axe: -0.6 };
/** Long hafts: metres from the grip to the end that goes on the ground, how the hand lies under one on the shoulder (below the joint, ahead of it, up and back along the haft, how far down the haft it holds) and where it balances. */
const HAFT: Record<string, readonly number[]> = { staff: [0.871, 0.28, 0.33, 0.78, -0.62, -0.2, 0.08], spear: [0.814, 0.28, 0.33, 0.78, -0.62, -0.2, 0.29], maul: [0.482, 0.14, 0.39, 0.58, -0.81, -0.2, 0.3] };
/** Clips that need both arms for themselves, and gestures that do not make a hand let go of what it holds. */
const BUSY = /^(Swim|Lie|Climb|Hang|Death)/, SOCIAL = /^(Talk|Listen|Heat|Point|Shrug|Wave|Bow|Reach|Clap|Hurrah|Laugh|Stretch|Handle|Sip)/, TASTES: Record<Taste, readonly string[]> = { flask: ['+flask', '+flaskL'], loaf: ['+loaf', '+loafL'], horn: ['+horn', '+hornL'] }, known = new Map<string, number>();
const trait = (n: string) => { let v = known.get(n); if (v === undefined) known.set(n, (v = (BUSY.test(n) ? 1 : 0) + (SOCIAL.test(n) && n !== 'BowShoot' ? 2 : 0))); return v; }, takes = (a: Layer | null) => (a && !(trait(a.clip.name) & 2) ? a.w : 0), smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** An animated human: base locomotion, an action layer and a few simulated extras. */
export class Figure {
  readonly row: number;
  x = 0; y = 0; z = 0; yaw = 0; lean = 0; roll = 0;
  scale = 1;
  parts: string[];
  tint: Tint = [1, 1, 1];
  flash = 0; blood = 0; wet = 0; glow = 0; /** How far the rime has grown over it. */ frost = 0;
  /** Seen from inside: 1 leaves out the head, 2 the arms as well, 3 everything. The shadow stays whole. */ eyes = 0;
  /** 0 to 1 as it thins out in front of a lens that has no room. */ veil = 0;
  /** Heading of the hips against that of the chest: legs step where the body goes. */ hipYaw = 0;
  /** A blow or a sudden effort: the trunk gives and swings back, in radians forward, round and to its left. */ private readonly give = new Float32Array(6);
  jar(fore: number, round: number, side: number) { const g = this.give; g[3] += fore; g[4] += round; g[5] += side; }
  /** The pose is that of this frame. */ fresh = false;
  /** Mouth open, 0 to 1. */ jaw = 0; readonly mien = new Mien();
  pitch = 0; twist = 0; /** Shoulders turned into a blow while the eyes stay on it, and both arms closing on the same spot. */ brace = 0; pinch = 0; headYaw = 0; headPitch = 0; crouch = 0; /** A back that has bent with the years, or with sorrow. */ stoop = 0;
  /** Arms kept up over whatever the legs do: the stance they take from, and how much of it. */ guard = ''; ready = 0; private guarded = 0; private stance: Clip | null = null;
  /** Whatever is in the hand tips up or down in an easy grip, in radians; with one in each hand, both do. */ grip = 0; pair = false; private heftR = 0; private heftL = 0;
  /** How much of it hurries along with its skirt gathered up: both hands close on the cloth. */ private gathers = 0;
  /** The long haft it carries, how it goes: leant on, over the shoulder, trailing; where the body was, how fast it goes, and how far the hand has slid along. */ private haft: readonly number[] | null = null; private heavy = false; private readonly bears = new Float32Array(7); private slid = 0; private readonly load = hold();
  /** Sit astride: overrides the legs. */
  riding = 0;
  /** Set each frame while the feet should meet the ground; null lets them hang. */
  floor: Floor | null = null;
  /** Set while hands and blades should keep out of whatever stands around. */ walls: Walls | null = null; private readonly shy = new Float32Array(8); private readonly extra = new Float32Array(2);
  readonly left = hold(); readonly right = hold(); /** Both hands on a long haft, and how much of the left one is there. */ private readonly aid = hold(); private both = 0; private long = false;
  /** Carries a bow; how far the right hand is on its string, and seconds since it let go. */ private bow = false; private pull = 0; private loosed = 9;
  /** What keeps the feet on the ground. */ readonly soles = new Soles();
  cape: boolean; /** Shoulders and hips against a grown body's. */ private readonly slim: number;
  /** World transforms of the last pose. */
  readonly wq: Float32Array; readonly wp: Float32Array;
  private base: Layer[] = [];
  private act: Layer | null = null; private actPrev: Layer | null = null; private actUpper = true;
  private readonly lq: Float32Array; private readonly hip = new Float32Array(3);
  private readonly pt = new Float32Array(9); private readonly pv = new Float32Array(9); private readonly hook = new Float32Array(3); private readonly face = new Float32Array(9); private capeOn = false;
  private skip = 0; private skipDt = 0; private worn: string[] | null = null; private dyed: Tint | null = null;

  constructor(private readonly r: CastRenderer, parts: string[], tint?: Tint) {
    this.row = r.alloc(); this.parts = parts; this.cape = parts.includes('cape'); this.slim = parts.some((p) => p.endsWith('^')) ? 0.83 : 1; if (tint) this.tint = tint;
    const n = r.data.bones.length; this.wq = new Float32Array(n * 4); this.wp = new Float32Array(n * 3); this.lq = new Float32Array(r.data.NB * 4);
    this.play('Idle', 0); this.base[0].t = Math.random() * this.base[0].clip.dur; // no two people breathe in step
  }
  dispose() { this.r.release(this.row); }
  has(name: string) { return this.base.length > 0 && this.base[this.base.length - 1].clip.name === name; }
  /** Cross-fade the locomotion layer. */
  play(name: string, fade = 0.18, speed = 1) {
    const top = this.base[this.base.length - 1];
    if (top && top.clip.name === name) { top.speed = speed; return; }
    const clip = this.r.data.clip(name);
    // keep feet in phase between gaits
    const t = top && top.clip.loop && clip.loop ? (top.t / top.clip.dur) * clip.dur : 0;
    this.base.push({ clip, t, speed, w: fade <= 0 ? 1 : 0, fade: fade <= 0 ? 1e6 : 1 / fade, out: false, k: 0 });
    if (this.base.length > 3) this.base.shift();
  }
  /** Walking and running as one thing: two neighbouring gaits in step, `k` of the way from `a` to `b`, at `rate` strides a second. */
  gait(a: string, b: string, k: number, rate: number, fade = 0.24) {
    const D = this.r.data, A = D.clip(a), B = D.clip(b), top = this.base[this.base.length - 1];
    if (top?.mate && (top.clip === A || top.mate === A || top.clip === B)) { top.t *= A.dur / top.clip.dur; top.clip = A; top.mate = B; top.k = k; top.speed = rate * A.dur; return; }
    // out of a stand, the first foot leaves the ground from where it already is
    const ph = top?.mate ? top.t / top.clip.dur : Math.random() < 0.5 ? 0.3 : 0.8; this.base.push({ clip: A, mate: B, k, t: ph * A.dur, speed: rate * A.dur, w: 0, fade: 1 / fade, out: false }); if (this.base.length > 3) this.base.shift();
  }
  /** Where the feet are in their stride, 0 to 1 from the moment the left heel lands; negative when not walking. */
  get beat() { const top = this.base[this.base.length - 1]; return top?.mate ? top.t / top.clip.dur : -1; }
  /** What goes to the lips in a `Sip` or a `Quaff`. */ taste: Taste = 'flask';
  /** Which hand has it, 1 the right one and 2 the left one, and how firmly. */
  get nip() { const n = this.act?.clip.name; return n === 'Quaff' ? 1 : n === 'Sip' ? 2 : 0; }
  private get nipped() { const a = this.act, k = a && this.nip ? a.t / a.clip.dur : 0; return smooth(0.07, 0.13, k) * (1 - smooth(0.87, 0.93, k)); }
  /** One-shot action; `upper` lets the legs keep running. */
  action(name: string, speed = 1, upper = true, from = 0, fade = 0.07) {
    const spare = this.haft && !this.heftL; if (name === 'Taste') name = spare ? 'Sip' : 'Quaff'; else if (spare && name === 'Interact') name = 'Handle'; // a right hand that leans on a haft leaves it to the left one
    const clip = this.r.data.clip(name);
    this.actPrev = this.act; if (this.actPrev) this.actPrev.out = true;
    this.act = { clip, t: from, speed, w: 0, fade: 1 / fade, out: false, k: 0 }; this.actUpper = upper;
  }
  stopAction(fade = 0.15) { if (this.act) { this.act.out = true; this.act.fade = 1 / fade; } }
  setActionSpeed(v: number) { if (this.act) this.act.speed = v; }
  /** Shows second `t` of the present action, which no longer runs on its own. */
  seek(t: number) { if (this.act) { this.act.firm = true; this.act.speed = 0; this.act.t = Math.min(t, this.act.clip.dur - 0.13); } }
  /** Stay on the last frame instead of blending back. */
  holdAction() { if (this.act) this.act.hold = true; }
  loopAction() { if (this.act) this.act.loop = true; }
  get acting() { return this.act && !this.act.out ? this.act.clip.name : ''; }
  get actionTime() { return this.act ? this.act.t : 0; } get actionSpan() { return this.act ? this.act.clip.dur : 1; }

  private sample(c: Clip, t: number, w: number, first: boolean, mask: readonly number[] | null) {
    const D = this.r.data, NB = D.NB, f = Math.min(c.n - 1.0001, Math.max(0, (t / c.dur) * (c.n - 1))), i = Math.floor(f), k = f - i, A = (c.start + i) * NB * 4, B = A + NB * 4, q = D.quat, o = this.lq;
    for (let b = 0; b < NB; b++) {
      const wt = mask ? w * mask[b] : w; if (wt <= 0) continue;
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

  /** Tips what a hand holds, blade up, about the line that crosses the palm. */
  private tilt(b: number, a: number) { const v = spin(CONJ(this.r.data.restQ, b * 4), 0, 0, 1, 0); this.turn(b, v[0], v[1], v[2], b === 11 ? a : -a); }
  /** `dist` throttles far figures; `wind` moves the cape. */
  update(dt: number, dist: number, visible: boolean, time: number) {
    this.flash = Math.max(0, this.flash - dt * 7);
    for (let i = 0; i < this.base.length; i++) { const l = this.base[i]; l.t += dt * l.speed; if (l.clip.loop) l.t %= l.clip.dur; else l.t = Math.min(l.t, l.clip.dur); l.w = Math.min(1, l.w + dt * l.fade); }
    while (this.base.length > 1 && this.base[1].w >= 1) this.base.shift();
    let up = 0; for (let i = 0; i < this.base.length; i++) { const l = this.base[i], v = l.clip.name === 'Scurry' ? 1 : l.mate?.name === 'Scurry' ? l.k : 0; up = i ? up + (v - up) * l.w : v; } this.gathers = up;
    if (this.actPrev && this.spent(this.actPrev, dt)) this.actPrev = null;
    if (this.act && this.spent(this.act, dt)) this.act = null;
    this.fresh = false; const G = this.give; if (G[3] || G[4] || G[5] || G[0] || G[1] || G[2]) { let on = false; for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 0.012) { const h = Math.min(0.012, left); for (let i = 0; i < 3; i++) { G[i + 3] += (-210 * G[i] - 19 * G[i + 3]) * h; G[i] = Math.max(-0.7, Math.min(0.7, G[i] + G[i + 3] * h)); } } for (let i = 0; i < 3; i++) if (Math.abs(G[i]) > 4e-4 || Math.abs(G[i + 3]) > 4e-3) on = true; if (!on) G.fill(0); }
    if (!visible) { this.capeOn = false; return; }
    this.skipDt += dt; if (dist > 26 && ++this.skip % (dist > 110 ? 4 : dist > 60 ? 3 : 2)) return; dt = this.skipDt; this.skipDt = 0; this.fresh = true;
    for (let i = 0; i < this.base.length; i++) { const l = this.base[i]; if (!l.mate || l.k <= 0) { this.sample(l.clip, l.t, l.w, i === 0, null); continue; } const b = i ? l.w * l.k : l.k; if (b < 1) this.sample(l.clip, l.t, i ? 1 - (1 - l.w) / (1 - b) : 1, i === 0, null); this.sample(l.mate, (l.t / l.clip.dur) * l.mate.dur, b, i === 0 && b >= 1, null); }
    // what weighs in a hand hardly swings with the step
    if (this.heftR || this.heftL) { const c = this.r.data.clip('Stand'); if (this.heftR) this.sample(c, 0, this.heftR, false, RIGHT); if (this.heftL) this.sample(c, 0, this.heftL, false, LEFT); }
    this.guarded += ((this.guard ? this.ready : 0) - this.guarded) * (1 - Math.exp(-dt * 7)); if (this.guard && this.guard !== this.stance?.name) this.stance = this.r.data.clip(this.guard); if (this.stance && this.guarded > 0.01) this.sample(this.stance, (time + this.row * 0.37) % this.stance.dur, this.guarded, false, UPPER);
    if (this.actPrev) this.sample(this.actPrev.clip, this.actPrev.t, this.actPrev.w, false, this.actUpper ? UPPER : null);
    if (this.act) this.sample(this.act.clip, this.act.t, this.act.w, false, this.actUpper ? UPPER : null);
    const D = this.r.data, L = this.lq;
    if (this.riding > 0) { const k = this.riding, h = this.hip; h[0] *= 1 - k; h[1] += (0.79 - h[1]) * k; h[2] *= 1 - k; }
    if (this.hipYaw && this.riding < 0.01) { this.pre(0, 0, 1, 0, this.hipYaw); this.pre(1, 0, 1, 0, -this.hipYaw * 0.55); this.pre(2, 0, 1, 0, -this.hipYaw * 0.45); }
    if (this.brace) { const b = this.brace; this.pre(1, 0, 1, 0, b * 0.45); this.pre(2, 0, 1, 0, b * 0.55); this.pre(3, 0, 1, 0, -b * 0.8); }
    if (this.pinch) { this.pre(4, 0, 1, 0, -this.pinch); this.pre(8, 0, 1, 0, this.pinch); }
    if (this.pitch) { this.pre(1, 1, 0, 0, this.pitch * 0.4); this.pre(2, 1, 0, 0, this.pitch * 0.5); }
    if (this.twist) { this.pre(1, 0, 1, 0, this.twist * 0.5); this.pre(2, 0, 1, 0, this.twist * 0.5); }
    if (G[0] || G[1] || G[2]) { this.pre(1, 1, 0, 0, G[0] * 0.55); this.pre(2, 1, 0, 0, G[0] * 0.6); this.pre(1, 0, 1, 0, G[1] * 0.5); this.pre(2, 0, 1, 0, G[1] * 0.6); this.pre(1, 0, 0, 1, -G[2] * 0.55); this.pre(2, 0, 0, 1, -G[2] * 0.45); this.pre(3, 1, 0, 0, G[3] * 0.012 - G[0] * 0.35); this.pre(3, 0, 1, 0, -G[1] * 0.4); this.pre(3, 0, 0, 1, G[2] * 0.3); }
    if (this.stoop) { this.pre(1, 1, 0, 0, this.stoop * 0.5); this.pre(2, 1, 0, 0, this.stoop * 0.5); this.pre(3, 1, 0, 0, this.stoop * -0.6); }
    if (this.grip || this.haft) { const g = (this.haft ? (this.heavy ? -0.72 : 1.2) * Math.max(takes(this.act), takes(this.actPrev), 1 - Math.max(0, this.bears[0])) : this.grip) * (1 - Math.max(this.guarded, this.act?.firm ? this.act.w : 0, this.actPrev?.firm ? this.actPrev.w : 0)); if (g) this.tilt(11, this.nip === 1 ? g * (1 - this.act!.w) : g); if (this.pair) this.tilt(7, g); }
    if (this.headYaw || this.headPitch) { this.pre(3, 0, 1, 0, this.headYaw); this.pre(3, 1, 0, 0, this.headPitch); }
    const S = this.scale, cy = Math.cos(this.yaw / 2), sy = Math.sin(this.yaw / 2), cl = Math.cos(this.lean / 2), sl = Math.sin(this.lean / 2), cr = Math.cos(this.roll / 2), sr = Math.sin(this.roll / 2);
    // root = yaw · lean(x) · roll(z)
    const rx = cy * sl * cr + sy * cl * sr, ry = sy * cl * cr - cy * sl * sr, rz = cy * cl * sr - sy * sl * cr, rw = cy * cl * cr + sy * sl * sr, Q = this.wq, P = this.wp, off = D.offset;
    for (let b = 0; b < D.NB; b++) {
      const i = b * 4, a = D.parent[b]; const n = 1 / len4(L[i], L[i + 1], L[i + 2], L[i + 3]);
      const lx = (L[i] *= n), ly = (L[i + 1] *= n), lz = (L[i + 2] *= n), lw = (L[i + 3] *= n);
      let qx, qy, qz, qw, ox, oy, oz, px, py, pz;
      if (a < 0) { qx = rx; qy = ry; qz = rz; qw = rw; ox = this.hip[0]; oy = this.hip[1] - this.crouch * 0.32; oz = this.hip[2]; px = this.x; py = this.y + this.soles.sink; pz = this.z; }
      else {
        const j = a * 4; qx = Q[j]; qy = Q[j + 1]; qz = Q[j + 2]; qw = Q[j + 3]; ox = off[b * 3]; oy = off[b * 3 + 1]; oz = off[b * 3 + 2]; px = P[a * 3]; py = P[a * 3 + 1]; pz = P[a * 3 + 2];
        if (this.slim < 1 && (b === 4 || b === 8 || b === 12 || b === 16)) ox *= this.slim;
        // the body was sculpted with its arms out: as they come down the shoulders slope and draw in
        if (b === 4 || b === 8) { const c = (b + 1) * 3, d = (2 * ((lx * ly + lw * lz) * off[c] + (ly * lz - lw * lx) * off[c + 2]) + (1 - 2 * (lx * lx + lz * lz)) * off[c + 1]) / 0.28, k = Math.min(1, Math.max(0, (0.1 - d) / 0.9)); oy -= SLOPE * k; ox += (b === 4 ? -0.35 : 0.35) * SLOPE * k; }
      }
      Q[i] = qx * lw + qw * lx + qy * lz - qz * ly; Q[i + 1] = qy * lw + qw * ly + qz * lx - qx * lz; Q[i + 2] = qz * lw + qw * lz + qx * ly - qy * lx; Q[i + 3] = qw * lw - qx * lx - qy * ly - qz * lz;
      const tx = 2 * (qy * oz - qz * oy), ty = 2 * (qz * ox - qx * oz), tz = 2 * (qx * oy - qy * ox);
      const X = px + S * (ox + qw * tx + qy * tz - qz * ty), Y = py + S * (oy + qw * ty + qz * tx - qx * tz), Z = pz + S * (oz + qw * tz + qx * ty - qy * tx);
      P[b * 3] = X; P[b * 3 + 1] = Y; P[b * 3 + 2] = Z;
    }
    if (this.eyes) this.behind(dt); else this.back = 0;
    if (this.riding > 0.5) this.stirrups(); this.feet(dt); this.slid = 0; if (this.haft || this.grip) this.carry(dt); if (this.right.w > 0.01) this.hand(this.right, 8); if (this.left.w > 0.01) this.hand(this.left, 4); this.fend(dt); if (this.slid) { const v = spin(CONJ(D.restQ, 44), 0, 0, 0, 1), u = spin(Q, 44, v[0], v[1], v[2]), k = this.slid * S; P[33] -= u[0] * k; P[34] -= u[1] * k; P[35] -= u[2] * k; } if (this.long) this.clasp(dt); else if (this.bow) this.string(dt);
    if (this.cape) this.simCape(Math.min(dt, 0.05), time); this.r.skin(this.row, 0, this.cape ? D.bones.length : this.bow ? D.NB + 2 : D.NB, Q, P, D.restQ, D.restP, S);
    this.r.set(this.row, 0, this.tint[0], this.tint[1], this.tint[2], this.row * 0.37); if (this.parts !== this.worn || this.tint !== this.dyed) { this.grip = 0; this.haft = null; for (const p of this.parts) { this.grip ||= GRIP[p] ?? 0; this.haft ??= HAFT[p] ?? null; } this.heavy = this.parts.includes('maul'); this.bears[0] = -1; this.pair = this.parts.includes('axeL'); this.bow = this.parts.includes('bow'); this.heftR = this.bow ? 0 : this.haft ? 0.82 : this.grip ? 0.3 : 0; this.heftL = this.parts.includes('shield') ? 0.55 : this.bow ? 0.5 : this.pair ? 0.3 : 0; this.long = !this.heftL && this.parts.some((p) => SPAN[p] > 1); if (!this.long) this.both = 0; this.worn = this.parts; this.dyed = this.tint; this.r.own(this.row, this.parts, this.tint); }
    this.r.set(this.row, 1, this.flash, this.blood, this.frost > 0 ? 1 + this.frost : this.wet, this.glow); const M = this.mien, m = M.w; M.tick(dt, this.jaw); this.r.set(this.row, 2, 0, 0, this.eyes, this.veil); const nip = this.nip, shut = nip ? this.nipped : 0; this.r.set(this.row, 4, this.heftL ? 1 : Math.max(this.gathers * 0.85, this.both, nip === 2 ? shut : 0), this.heftR ? 1 : Math.max(this.gathers * 0.85, this.pull * 0.9, nip === 1 ? shut : 0), M.x, M.y); this.r.set(this.row, 5, m[0], m[1], m[2], m[3]); this.r.set(this.row, 6, m[4], m[5], m[6], m[7]); this.r.set(this.row, 7, m[8], m[9], m[10], m[11]);
  }

  /** Moves an action on; true once it has faded out. */
  private spent(a: Layer, dt: number) {
    a.t += dt * a.speed;
    if (a.loop) a.t %= a.clip.dur; else if (a.hold) a.t = Math.min(a.t, a.clip.dur); else if (a.t >= a.clip.dur - 0.12 && !a.out) { a.out = true; a.fade = 1 / 0.16; }
    a.w = a.out ? a.w - dt * a.fade : Math.min(1, a.w + dt * a.fade); return a.w <= 0;
  }
  /** Hangs a bone from its parent again after the parent has moved. */
  private hang(b: number) { hang(this.r.data, this.wq, this.wp, this.lq, this.scale, b); }

  /** The legs, once the clip has drawn them: see `Soles`. A blow that takes the whole body moves the feet its own way. */
  private feet(dt: number) {
    const s = this.soles, top = this.base[this.base.length - 1], a = top.mate && TREAD[top.clip.name]; if (a) s.walk(a, TREAD[top.mate!.name] ?? a, top.k, top.t / top.clip.dur, top.speed / top.clip.dur); else s.stay(!still(top.clip.name));
    s.step(this, this.r.data, this.lq, this.floor, dt, this.actUpper ? 0 : Math.min(1, Math.max(0, this.act?.w ?? 0, this.actPrev?.w ?? 0)));
  }

  /** For whoever looks out of this head: how far ahead of the feet the eyes are, and which way they look. */ readonly front = new Float32Array(3); /** How far the body is drawn behind where it stands, to keep out of its own sight. */ back = 0;
  /** Keeps the breastbone under the chin: a body that leans never comes in front of its own eyes. */
  private behind(dt: number) {
    const P = this.wp, F = this.front, S = this.scale; let need = 0; for (let i = 0; i < 4; i++) need = Math.max(need, (P[i * 3] - this.x) * F[1] + (P[i * 3 + 2] - this.z) * F[2] + DEEP[i] * S - F[0]);
    this.back = Math.max(need, this.back - dt * 0.35); if (this.back > 0) for (let b = 0; b < this.r.data.NB; b++) { P[b * 3] -= F[1] * this.back; P[b * 3 + 2] -= F[2] * this.back; }
  }
  /** Where the feet go in the saddle, in world space: left and right ankle. */ readonly irons = new Float32Array(6);
  /** In the saddle: soles in the stirrups, heels down, knees forward and out. */
  private stirrups() {
    const Q = this.wq, P = this.wp, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const R = this.r.data.restQ, I = this.irons, hy = Math.sin(this.yaw / 2), hc = Math.cos(this.yaw / 2), up = -0.1, ux = Math.sin(up), uc = Math.cos(up);
    for (let i = 0; i < 2; i++) {
      const b = LEGS[i], s = i ? -1 : 1, f = (b + 2) * 4; bend(Q, P, b, b + 1, b + 2, I[i * 3], I[i * 3 + 1], I[i * 3 + 2], sn + cs * s * 0.75, 0.1, cs - sn * s * 0.75, 0.3);
      // toes a little out and a little up
      const o = s * 0.12, oy = hy * Math.cos(o) + hc * Math.sin(o), oc = hc * Math.cos(o) - hy * Math.sin(o); mulQ(Q, f, oc * ux, oy * uc, -oy * ux, oc * uc, R[f], R[f + 1], R[f + 2], R[f + 3]); this.hang(b + 3);
    }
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

  /** Whatever the hand holds when there is nothing to fear. A staff walks with whoever leans on it; a spear stands on its end, goes over the shoulder on the march, and at a run trails level by the hip; a maul rests on the shoulder. Blades hang low, clear of the legs. */
  private carry(dt: number) {
    const B = this.bears, H = this.load, F = this.haft, P = this.wp, Q = this.wq, S = this.scale, top = this.base[this.base.length - 1], sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), new_ = B[0] < 0, q = new_ ? 1 : 1 - Math.exp(-dt * 6);
    const gone = len(this.x - B[3], this.z - B[4]) / S; if (new_) B[5] = 0; else if (dt > 1e-4 && gone < 1.5) B[5] += (gone / dt - B[5]) * (1 - Math.exp(-dt * 9)); B[3] = this.x; B[4] = this.z; const v = B[5], ok = trait(top.clip.name) & 1 ? 0 : 1, astride = Math.min(1, this.riding);
    B[0] = new_ ? ok : B[0] + (ok - B[0]) * q; const w = B[0] * (1 - Math.min(1, this.guarded * 1.3)) * (1 - takes(this.act)) * (1 - takes(this.actPrev)) * (1 - Math.min(1, this.right.w)) * (F ? 1 : 1 - astride); if (w < 0.01) return;
    let u = spin(CONJ(this.r.data.restQ, 44), 0, 0, 0, 1); H.ax = u[0]; H.ay = u[1]; H.az = u[2];
    if (!F) { // a blade: the wrist lets it down and out
      const go = smooth(1.5, 3, v), low = -0.6 + 0.4 * go; for (let i = this.pair ? 0 : 1; i < 2; i++) { const c = i ? 10 : 6, s = i ? 1 : -1, o = -0.1 * s, C = c * 3, out = -0.07 * s * go * w * S; if (!i) { u = spin(CONJ(this.r.data.restQ, 28), 0, 0, 0, 1); u = spin(Q, 28, u[0], u[1], u[2]); } else u = spin(Q, 44, H.ax, H.ay, H.az); point(Q, c, u[0], u[1], u[2], cs * o + sn * 0.8, low, -sn * o + cs * 0.8, w * 0.6); if (go > 0.01) bend(Q, P, c - 2, c - 1, c, P[C] + cs * out, P[C + 1], P[C + 2] - sn * out, -cs * s, -0.6, sn * s, 0.4); this.hang(c + 1); }
      return;
    }
    const seated = astride > 0.5 || (!top.mate && /^(Sit|Kneel)/.test(top.clip.name)), staff = F === HAFT.staff, over = seated || staff ? 0 : this.heavy ? 1 : smooth(0.3, 0.9, v), trail = seated || this.heavy ? 0 : smooth(2.2, 3.3, v); B[1] = new_ ? over : B[1] + (over - B[1]) * q; B[2] = new_ ? trail : B[2] + (trail - B[2]) * q;
    const p = top.mate ? top.t / top.clip.dur : 0, rate = top.speed / top.clip.dur, swing = top.mate ? smooth(0.15, 0.7, v) : 0, turn = Math.cos(6.2832 * p) * swing, sh = Math.min(1.5, Math.max(0.6, (P[25] - this.y) / S)), kt = B[2], ko = B[1] * (1 - kt), kp = Math.max(0, 1 - kt - ko); let r = 0, y = 0, f = 0, dr = 0, dy = 0, df = 0, slide = 0;
    if (kp > 0.001) { // its end on the ground, a step at a time
      const L = rate > 0.05 ? Math.min(1.8, v / rate) * swing : 0, k = (p - 0.56) / 0.44, e = k > 0 ? k * k * (3 - 2 * k) : 0, zb = 0.25 - 0.08 * swing + L * (k > 0 ? 0.56 * e - 0.28 : 0.28 - p), rise = k > 0 ? 0.1 * Math.sin(3.1416 * k) * swing : 0, h = Math.min(1.14, Math.max(0.52, sh - 0.34)), fh = 0.24 + 0.1 * turn, rb = 0.26, rh = 0.36;
      const gx = this.x + (sn * zb - cs * rb) * S, gz = this.z + (cs * zb + sn * rb) * S, g = this.floor ? (this.floor(gx, gz, this.y) - this.y) / S : 0, yb = (Math.abs(g) < 0.4 ? g : 0) + rise, tall = Math.sqrt(Math.max(0.1, h * h - (fh - zb) * (fh - zb) - 0.01)); r += rh * kp; f += fh * kp; y += (yb + tall) * kp; dr += ((rh - rb) / h) * kp; df += ((fh - zb) / h) * kp; dy += (tall / h) * kp; slide += (h - F[0]) * kp;
    }
    if (ko > 0.001) { const ax = (P[24] - this.x) / S, az = (P[26] - this.z) / S; r += (sn * az - cs * ax + 0.02) * ko; f += (sn * ax + cs * az + F[2] + 0.02 * turn) * ko; y += (sh - F[1] + 0.012 * Math.cos(12.566 * p) * swing) * ko; dr += 0.03 * ko; dy += F[3] * ko; df += F[4] * ko; slide += F[5] * ko; }
    if (kt > 0.001) { r += 0.35 * kt; f += (0.12 + 0.15 * turn) * kt; y += (sh - 0.5 + 0.03 * Math.abs(turn)) * kt; dr += 0.03 * kt; dy += (0.24 + 0.05 * turn) * kt; df += 0.97 * kt; slide += F[6] * kt; }
    H.w = w; H.x = this.x + (sn * f - cs * r) * S; H.y = this.y + y * S; H.z = this.z + (cs * f + sn * r) * S; const l = 1 / (len3(dr, dy, df) || 1); H.dx = (sn * df - cs * dr) * l; H.dy = dy * l; H.dz = (cs * df + sn * dr) * l; this.hand(H, 8); this.slid = slide * w;
  }

  /** On guard, and in a blow that takes both arms, the left hand holds the haft ahead of the right one. It slides along it as far as the arm allows; past that, the haft comes in to meet it. */
  private clasp(dt: number) {
    const a = this.act, blow = a && a.clip.name.startsWith('2H_Melee') ? a.w : 0, busy = a && !blow ? a.w : 0, want = this.left.w > 0.01 || this.riding > 0.01 ? 0 : Math.max(blow, Math.min(1, Math.max(0, (this.guarded - 0.28) / 0.34)) * (1 - busy));
    this.both += (want - this.both) * (1 - Math.exp(-dt * 11)); if (!want && this.both < 0.01) { this.both = 0; return; }
    const Q = this.wq, P = this.wp, S = this.scale, R = this.r.data.restQ, H = this.aid; let v = spin(CONJ(R, 44), 0, 0, 0, 1); v = spin(Q, 44, v[0], v[1], v[2]); const ux = v[0], uy = v[1], uz = v[2], sx = (P[12] - P[33]) / S, sy = (P[13] - P[34]) / S, sz = (P[14] - P[35]) / S;
    const t = sx * ux + sy * uy + sz * uz, off = len3(sx - ux * t, sy - uy * t, sz - uz * t), m = Math.sqrt(Math.max(0, ARM * ARM - off * off)), s = Math.max(0.12, Math.min(0.5, Math.max(t - m, Math.min(t + m, 0.42))));
    let ex = sx - ux * s, ey = sy - uy * s, ez = sz - uz * s; const l = len3(ex, ey, ez) || 1, lack = Math.max(0, l - ARM), k = (Math.min(0.24, lack) * this.both * S) / l; ex *= k; ey *= k; ez *= k;
    if (lack > 0.002) { const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); bend(Q, P, 8, 9, 10, P[30] + ex, P[31] + ey, P[32] + ez, -cs * 0.7, -1, sn * 0.7, 0.8); this.hang(11); }
    H.w = this.both * (1 - Math.min(1, Math.max(0, lack - 0.24) / 0.12)); H.x = P[33] + ux * s * S; H.y = P[34] + uy * s * S; H.z = P[35] + uz * s * S; v = spin(CONJ(R, 28), 0, 0, 0, 1); H.ax = v[0]; H.ay = v[1]; H.az = v[2]; H.dx = ux; H.dy = uy; H.dz = uz; if (H.w > 0.01) this.hand(H, 4);
  }

  /** A bow with its string: the fingers take it where it hangs, it follows them to the cheek, and springs back when they open. An arrow waits on it. */
  private string(dt: number) {
    const a = this.act, f = a && a.clip.name === 'BowShoot' ? a.t / a.clip.dur : -1, took = f < 0 ? (!a && (this.has('BowReady') || (this.guard === 'BowCarry' && this.guarded > 0.4)) ? 1 : 0) : f < SHOT.loose || f > 0.9 ? 1 : 0, gone = f >= SHOT.loose && f <= 0.9;
    this.loosed = gone ? this.loosed + dt : 0; if (gone) this.pull *= Math.exp(-dt * 40); else this.pull += (took - this.pull) * (1 - Math.exp(-dt * 9));
    const Q = this.wq, P = this.wp, S = this.scale, D = this.r.data, R = D.restQ, B = D.restP, H = this.aid, L = (x: number, y: number, z: number) => { const v = spin(CONJ(R, 28), 0, x, y, z); return spin(Q, 28, v[0], v[1], v[2]); };
    let v = L(-1, 0, 0); const hum = gone ? 0.03 * Math.exp(-13 * this.loosed) * Math.cos(74 * this.loosed) * S : 0, bx = v[0] * hum, by = v[1] * hum, bz = v[2] * hum; v = L(NOCK[0], NOCK[1], NOCK[2]); let x = P[21] + v[0] * S + bx, y = P[22] + v[1] * S + by, z = P[23] + v[2] * S + bz;
    const own = f < 0 ? 0 : Math.min(1, Math.max(0, (f - SHOT.up) / 0.07)) * (f < SHOT.loose ? 1 : 0), w = this.pull * (1 - own); v = L(0, 0, 1); const ux = v[0], uy = v[1], uz = v[2];
    if (w > 0.01) { H.w = w; H.x = x - ux * 0.012 * S; H.y = y - uy * 0.012 * S; H.z = z - uz * 0.012 * S; v = spin(CONJ(R, 44), 0, 0, 0, 1); H.ax = v[0]; H.ay = v[1]; H.az = v[2]; H.dx = ux; H.dy = uy; H.dz = uz; this.hand(H, 8); }
    if (own > 0) { x += (P[33] + ux * 0.012 * S - x) * own; y += (P[34] + uy * 0.012 * S - y) * own; z += (P[35] + uz * 0.012 * S - z) * own; }
    // the limbs and the string hang from the hand that holds the bow; what is drawn, from the nock
    const c = CONJ(R, 28), q = this.turned, ox = 0.8 + NOCK[0], oy = 1.434 + NOCK[1], oz = NOCK[2]; mulQ(q, 0, Q[28], Q[29], Q[30], Q[31], c[0], c[1], c[2], c[3]); mulQ(Q, 80, q[0], q[1], q[2], q[3], R[80], R[81], R[82], R[83]); v = spin(q, 0, ox - B[60], oy - B[61], oz - B[62]); P[60] = x - v[0] * S; P[61] = y - v[1] * S; P[62] = z - v[2] * S;
    v = L(SHELF[0], SHELF[1], SHELF[2]); let dx = P[21] + v[0] * S - x, dy = P[22] + v[1] * S - y, dz = P[23] + v[2] * S - z; const l = 1 / (len3(dx, dy, dz) || 1); dx *= l; dy *= l; dz *= l; v = spin(q, 0, 1, 0, 0); let ax = v[1] * dz - v[2] * dy, ay = v[2] * dx - v[0] * dz, az = v[0] * dy - v[1] * dx, aw = 1 + v[0] * dx + v[1] * dy + v[2] * dz; const m = 1 / (len4(ax, ay, az, aw) || 1); ax *= m; ay *= m; az *= m; aw *= m;
    mulQ(q, 0, ax, ay, az, aw, q[0], q[1], q[2], q[3]); mulQ(Q, 84, q[0], q[1], q[2], q[3], R[84], R[85], R[86], R[87]); v = spin(q, 0, ox - B[63], oy - B[64], oz - B[65]); P[63] = x - v[0] * S; P[64] = y - v[1] * S - (gone || this.pull < 0.6 ? 500 : 0); P[65] = z - v[2] * S;
  }
  private readonly turned = new Float32Array(4);

  /** Arms draw in and blades come up when a wall is in their way; a blow goes where it goes. */
  private fend(dt: number) {
    const W = this.walls, O = this.shy; if (!W) { if (O[3] || O[7] || O[0] || O[4]) O.fill(0); return; }
    const Q = this.wq, P = this.wp, S = this.scale, q = 1 - Math.exp(-dt * 16), at = this.act && !/^(Aim|Block|Walk|Sit)/.test(this.act.clip.name) ? 1 - this.act.w : 1;
    for (let i = 0; i < 2; i++) {
      const b = i ? 8 : 4, c = b + 2, s = b + 3, C = c * 3, k = i * 4, own = at * (1 - Math.min(1, (i ? this.right : this.left).w * 2)), p = this.point(s, 0, 0, 0, SPOT), x = p.x, y = p.y, z = p.z; W.clear(p, 0.065 * S);
      O[k] += ((p.x - x) * own - O[k]) * q; O[k + 1] += ((p.y - y) * own - O[k + 1]) * q; O[k + 2] += ((p.z - z) * own - O[k + 2]) * q; const out = len3(O[k], O[k + 1], O[k + 2]);
      if (out > 0.004) { bend(Q, P, b, b + 1, c, P[C] + O[k], P[C + 1] + O[k + 1], P[C + 2] + O[k + 2], 0, -1, 0, 0.3); this.hang(s); }
      let L = 0; for (const n of this.parts) if (SPAN[n] && (n === 'axeL') === !i) L = SPAN[n]; if (!L) continue;
      // the blade: as steep as it takes for the point to stay on this side of the wall
      const d = spin(CONJ(this.r.data.restQ, s * 4), 0, 0, 0, 1), e = this.point(s, d[0], d[1], d[2], SPOT), gx = P[s * 3], gy = P[s * 3 + 1], gz = P[s * 3 + 2], ux = (e.x - gx) / S, uy = (e.y - gy) / S, uz = (e.z - gz) / S, h = len(ux, uz), far = L * S + 0.04; let want = 0;
      if (own > 0.05 && h > 0.05) { const t = W.ray(gx, gy, gz, ux, uy, uz, far); if (t < far) { const el = Math.atan2(uy, h), E = Math.acos(Math.min(1, Math.max(-0.12, (t * h - 0.11) / (L * S)))); want = (el < -0.35 && Math.sin(E) * far < gy - this.y - 0.03 ? -E - el - this.extra[i] : Math.min(1.68, E + this.extra[i]) - el) * own; } else this.extra[i] = 0; }
      O[k + 3] += (want - O[k + 3]) * q; if (Math.abs(O[k + 3]) > 0.01 && h > 0.05) { twirl(Q, c, -uz / h, 0, ux / h, O[k + 3]); this.hang(s); // still in the way of something, as in a corner: farther yet
        if (want) { const v = spin(CONJ(this.r.data.restQ, s * 4), 0, 0, 0, 1), n = this.point(s, v[0], v[1], v[2], SPOT), X = P[s * 3], Y = P[s * 3 + 1], Z = P[s * 3 + 2]; if (W.ray(X, Y, Z, (n.x - X) / S, (n.y - Y) / S, (n.z - Z) / S, L * S) < L * S - 0.01) this.extra[i] = Math.min(1.3, this.extra[i] + dt * 5); }
      }
    }
  }

  /** Point in the space of a bone, in metres from its joint, to world. */
  point(b: number, lx: number, ly: number, lz: number, out: { x: number; y: number; z: number }) {
    const Q = this.wq, i = b * 4, x = Q[i], y = Q[i + 1], z = Q[i + 2], w = Q[i + 3], S = this.scale, tx = 2 * (y * lz - z * ly), ty = 2 * (z * lx - x * lz), tz = 2 * (x * ly - y * lx);
    out.x = this.wp[b * 3] + S * (lx + w * tx + y * tz - z * ty); out.y = this.wp[b * 3 + 1] + S * (ly + w * ty + z * tx - x * tz); out.z = this.wp[b * 3 + 2] + S * (lz + w * tz + x * ty - y * tx);
    return out;
  }

  private simCape(dt: number, time: number) {
    const D = this.r.data, S = this.scale, c = BONE.chest, Q = this.wq, P = this.wp, off = D.offset, o = 20 * 3, a = spin(Q, c * 4, off[o], off[o + 1], off[o + 2]);
    let ax = P[c * 3] + S * a[0], ay = P[c * 3 + 1] + S * a[1], az = P[c * 3 + 2] + S * a[2]; const B = this.face, seg = 0.37 * S, T = this.pt, W = this.pv, H = this.hook, bk = spin(Q, c * 4, 0, 0, -1), kx = bk[0], kz = bk[2], hp = spin(Q, 0, 0, 0, -1), qx = hp[0], qz = hp[2];
    // which way each third of it faces: the shoulders turn the top, the hips the rest, and the cloth takes its time
    const fresh = !this.capeOn || len3(H[0] - ax, H[1] - ay, H[2] - az) > 2.5, soon = fresh ? 1 : 1 - Math.exp(-6 * dt); for (let j = 0; j < 9; j += 3) { const w = 0.6 + j / 15; let x = kx + (qx - kx) * w, z = kz + (qz - kz) * w; const l = len(x, z) || 1; x /= l; z /= l; let ux = B[j] + (x - B[j]) * soon, uz = B[j + 2] + (z - B[j + 2]) * soon; const m = len(ux, uz) || 1; ux /= m; uz /= m;
      const lag = ux * x + uz * z; if (lag < 0.6) { const e = ux * z - uz * x > 0 ? 0.8 : -0.8; ux = x * 0.6 + z * e; uz = z * 0.6 - x * e; } B[j] = ux; B[j + 2] = uz; } // never more than a quarter turn behind
    if (fresh) { this.capeOn = true; H[0] = ax; H[1] = ay; H[2] = az; W.fill(0); for (let k = 0; k < 3; k++) { T[k * 3] = ax + B[k * 3] * 0.05 * (k + 1); T[k * 3 + 1] = ay - seg * (k + 1); T[k * 3 + 2] = az + B[k * 3 + 2] * 0.05 * (k + 1); } }
    // short even steps, whatever the frame takes; the cloth trails because the air holds it back
    const n = dt > 0 ? Math.min(5, Math.ceil(dt * 100)) : 0, h = n ? dt / n : 0, keep = Math.exp(-4.4 * h), gust = 1.4 + Math.sin(time * 1.7 + this.row) * 0.5 + Math.sin(time * 4.1 + this.row * 2) * 0.35, drop = Math.max(0.1, ay - P[1]), ux = P[0] + B[6] * 0.12 * S - ax, uz = P[2] + B[8] * 0.12 * S - az;
    const cx = n ? (ax - H[0]) / dt : 0, cy = n ? (ay - H[1]) / dt : 0, cz = n ? (az - H[2]) / dt : 0, rise = 0.02 + 0.36 * Math.min(1, Math.max(0, (-cy - 5) / 9)); // it goes above the shoulders only in a fall
    for (let i = 1; i <= n; i++) {
      const f = i / n, sx = H[0] + (ax - H[0]) * f, sy = H[1] + (ay - H[1]) * f, sz = H[2] + (az - H[2]) * f; let px = sx, py = sy, pz = sz, ex = 0, ey = -1, ez = 0;
      for (let j = 0; j < 9; j += 3) {
        const ox = T[j], oy = T[j + 1], oz = T[j + 2], bx = B[j], bz = B[j + 2]; let x = ox + (W[j] * keep + 2.64 * gust * h) * h, z = oz + (W[j + 2] * keep + 1.8 * gust * h) * h; const y = oy + (W[j + 1] * keep - 15 * h) * h;
        // never through the back or the calves
        const need = (0.05 + 0.055 * (j / 3 + 1)) * S, t = Math.min(1, Math.max(0, (sy - y) / drop)), push = Math.max(0, need - (x - sx - ux * t) * bx - (z - sz - uz * t) * bz); x += bx * push; z += bz * push;
        let dx = x - px, dy = y - py, dz = z - pz, l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        // heavy cloth folds only so far on itself
        const bend = 0.35 - dx * ex - dy * ey - dz * ez; if (j && bend > 0) { dx += ex * bend * 1.3; dy += ey * bend * 1.3; dz += ez * bend * 1.3; l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; }
        // hung from both shoulders, it swings sideways less than a cord would
        const side = dz * bx - dx * bz, over = side > 0.55 ? side - 0.55 : side < -0.55 ? side + 0.55 : 0; if (over) { dx += bz * over; dz -= bx * over; l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; }
        if (dy > rise) { l = len(dx, dz); const q = Math.sqrt(1 - rise * rise); if (l > 0.02) { dx *= q / l; dz *= q / l; } else { dx = bx * q; dz = bz * q; } dy = rise; }
        T[j] = px + dx * seg; T[j + 1] = Math.max(this.y + 0.06, py + dy * seg); T[j + 2] = pz + dz * seg;
        // what the body pushes aside is laid down, not thrown
        let vx = (T[j] - ox - bx * push * 0.8) / h - cx, vy = (T[j + 1] - oy) / h - cy, vz = (T[j + 2] - oz - bz * push * 0.8) / h - cz; const v = len3(vx, vy, vz), m = v > 5 ? 5 / v : 1; vx *= m; vy *= m; vz *= m; W[j] = vx + cx; W[j + 1] = vy + cy; W[j + 2] = vz + cz;
        px = T[j]; py = T[j + 1]; pz = T[j + 2]; ex = dx; ey = dy; ez = dz;
      }
    }
    H[0] = ax; H[1] = ay; H[2] = az; let qa = 20;
    for (let k = 0; k < 3; k++, qa++) {
      const j = k * 3, bx = B[j], bz = B[j + 2]; let dx = T[j] - ax, dy = T[j + 1] - ay, dz = T[j + 2] - az; const l = len3(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      // -Y runs along the cloth and X across the back: that one stays sound however high the cloth flies
      const Yx = -dx, Yy = -dy, Yz = -dz; let Xx = -bz, Xy = 0, Xz = bx; const across = Xx * Yx + Xz * Yz; Xx -= Yx * across; Xy -= Yy * across; Xz -= Yz * across; const xl = len3(Xx, Xy, Xz) || 1; Xx /= xl; Xy /= xl; Xz /= xl;
      const Zx = Xy * Yz - Xz * Yy, Zy = Xz * Yx - Xx * Yz, Zz = Xx * Yy - Xy * Yx, tr = Xx + Yy + Zz, qi = qa * 4;
      if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; Q[qi + 3] = s / 4; Q[qi] = (Yz - Zy) / s; Q[qi + 1] = (Zx - Xz) / s; Q[qi + 2] = (Xy - Yx) / s; }
      else if (Xx > Yy && Xx > Zz) { const s = Math.sqrt(1 + Xx - Yy - Zz) * 2; Q[qi + 3] = (Yz - Zy) / s; Q[qi] = s / 4; Q[qi + 1] = (Yx + Xy) / s; Q[qi + 2] = (Zx + Xz) / s; }
      else if (Yy > Zz) { const s = Math.sqrt(1 + Yy - Xx - Zz) * 2; Q[qi + 3] = (Zx - Xz) / s; Q[qi] = (Yx + Xy) / s; Q[qi + 1] = s / 4; Q[qi + 2] = (Zy + Yz) / s; }
      else { const s = Math.sqrt(1 + Zz - Xx - Yy) * 2; Q[qi + 3] = (Xy - Yx) / s; Q[qi] = (Zx + Xz) / s; Q[qi + 1] = (Zy + Yz) / s; Q[qi + 2] = s / 4; }
      P[qa * 3] = ax; P[qa * 3 + 1] = ay; P[qa * 3 + 2] = az;
      ax = T[j]; ay = T[j + 1]; az = T[j + 2];
    }
  }
  /** `l`: how many lines of the picture a metre of it takes up. The head, by far the finest part, has levels of its own. */
  submit(l: number) { const at = level(l), face = features(l), near = rounded(l), nip = this.nip && this.nipped > 0.5 ? this.nip : 0; if (nip) this.r.push(TASTES[this.taste][nip - 1], this.row, at); for (const p of this.parts) { if (nip === 1 && (p in HAFT || p in GRIP)) continue; this.r.push(p, this.row, p[0] !== '@' ? at : face, near); const fur = at < 3 && FURS[p]; if (fur) this.r.push(fur, this.row, at); } }
}
