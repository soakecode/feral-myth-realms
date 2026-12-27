import type { Hero } from './hero.js';
import type { Game } from './game.js';
import { free } from './lens.js';
import { damp, ease, waver } from './motion.js';
import { caps } from './pad.js';
import { phrases } from './prose.js';
import type { Cue, Frame, Line, Named, Who } from './tale.js';
import { angle, before, clamp, hands, SPEAKS, Walker, type Part, type Unit } from './unit.js';
import { ownVoice, type Speech } from './voice.js';
import { U } from '../gfx/glsl.js';
import { len, len3 } from '../world/metric.js';
import type { Perch } from '../world/rooms.js';

/*
 * Conversations that take place somewhere. The script says who speaks, what they do and where they go; from that this file walks
 * people side by side, seats them, brings others in, points the lens and moves on by itself when each line has been said.
 */

export type P2 = [number, number];
export interface Spot { x: number; y: number; z: number }
/** A place of the script: where two people end up, the way there when it is not the shortest one, and what there is to see or to sit on. */
export interface Mark { x: number; z: number; way?: P2[]; see?: Spot; seats?: [Perch, Perch] }
/** Height of the floor for a body of radius `r` that comes from height `y`; null where it does not fit. */
export type Footing = (x: number, z: number, y: number, r: number) => number | null;
/** What a scene needs to know from the story. */
export interface Stage {
  person(w: Who): { name: string; role: string; tone: string };
  /** Whoever it is, if they are about; `null` for a voice without a body. */ body(w: Who): Walker | null;
  mark(name: string, from: P2): Mark | null; sight(name: string): Spot | null;
  /** Someone who comes in from out of sight. */ bring(w: Named, x: number, z: number): Walker | null;
  /** Those with a name who are somewhere near. */ about(): Iterable<Walker>;
  has(flag: string): boolean; set(flag: string): void; met(w: Who): void; end(see: Spot | null): void;
}

/** Metres from one step of a way to the next, from its middle to each of the two who walk it, and between the two when it only lets one through. */
const STEP = 0.3, SIDE = 0.44, FILE = 1.05;

/** Step by step from one point to another between whatever stands about, with elbow room where there is any; as near as it gets when there is no way through. */
export function thread(a: P2, b: P2, y: number, footing: Footing): { l: P2[]; y: number } {
  const C = 0.35, L = len(b[0] - a[0], b[1] - a[1]), key = (i: number, j: number) => (i + 2048) * 4096 + j + 2048; interface Node { i: number; j: number; y: number; g: number; f: number; from: Node | null; done: boolean } const first: Node = { i: 0, j: 0, y, g: 0, f: L, from: null, done: false }, all = new Map<number, Node | null>([[key(0, 0), first]]), heap: Node[] = [first]; let best = first, near = L;
  const push = (n: Node) => { let i = heap.push(n) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], e = heap.pop()!; if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; const l = 2 * i + 1; for (const q of [l, l + 1]) if (q < heap.length && heap[q].f < heap[m].f) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  for (let spent = 0; heap.length && spent < 9000; ) {
    const n = pop(); if (n.done) continue; n.done = true; spent++; const x = a[0] + n.i * C, z = a[1] + n.j * C, d = len(b[0] - x, b[1] - z); if (d < near) { near = d; best = n; } if (d < C * 0.75) break;
    for (let k = 0; k < 8; k++) {
      const di = [1, 1, 0, -1, -1, -1, 0, 1][k], dj = [0, 1, 1, 1, 0, -1, -1, -1][k], i = n.i + di, j = n.j + dj, X = a[0] + i * C, Z = a[1] + j * C, q = key(i, j), old = all.get(q); if (old === null || old?.done) continue; if (len(X - a[0], Z - a[1]) + len(X - b[0], Z - b[1]) > L * 1.3 + 9) continue;
      const h = footing(X, Z, n.y, 0.36); if (h === null) { if (!old) all.set(q, null); continue; } const g = n.g + C * (k & 1 ? 1.414 : 1) * (footing(X, Z, n.y, 0.62) === null ? 2.2 : footing(X, Z, n.y, 0.98) === null ? 1.35 : 1); if (old && old.g <= g) continue; const m: Node = { i, j, y: h, g, f: g + len(X - b[0], Z - b[1]), from: n, done: false }; all.set(q, m); push(m);
    }
  }
  const l: P2[] = []; for (let n: Node | null = best; n; n = n.from) l.unshift([a[0] + n.i * C, a[1] + n.j * C]); if (near < C) l.push([b[0], b[1]]); return { l, y: best.y };
}

/** A way for two: its corners are rounded off and it keeps clear of whatever stands beside it. */
export class Track {
  readonly xs: number[] = []; readonly ys: number[] = []; readonly zs: number[] = []; /** 1 where two fit side by side, 0 where only one does. */ readonly room: number[] = []; readonly length: number; private readonly out = { x: 0, y: 0, z: 0, tx: 0, tz: 1, room: 1 };
  constructor(points: P2[], y: number, footing: Footing) {
    let P: P2[] = [points[0]], h = y; for (let i = 1; i < points.length; i++) { const r = thread(P[P.length - 1], points[i], h, footing); P.push(...r.l.slice(1)); h = r.y; } P = Track.even(P);
    // corners go round, as people do, as long as there is somewhere to put the feet
    for (let turn = 0; turn < 3; turn++) { h = y; const H = P.map(([x, z]) => (h = footing(x, z, h, 0.3) ?? h)); for (let n = 0; n < 30; n++) for (let i = 1; i < P.length - 1; i++) { const x = P[i][0] * 0.5 + (P[i - 1][0] + P[i + 1][0]) * 0.25, z = P[i][1] * 0.5 + (P[i - 1][1] + P[i + 1][1]) * 0.25; if (footing(x, z, H[i], 0.42) !== null || footing(P[i][0], P[i][1], H[i], 0.42) === null) P[i] = [x, z]; } P = Track.even(P); }
    h = y; const wide = P.map((p, i) => { h = footing(p[0], p[1], h, 0.3) ?? h; this.ys.push(h); const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = len(b[0] - a[0], b[1] - a[1]) || 1, nx = ((b[1] - a[1]) / l) * SIDE, nz = (-(b[0] - a[0]) / l) * SIDE; return footing(p[0] + nx, p[1] + nz, h, 0.32) !== null && footing(p[0] - nx, p[1] - nz, h, 0.32) !== null; });
    P.forEach((p, i) => { this.xs.push(p[0]); this.zs.push(p[1]); let n = 0; for (let k = -5; k <= 5; k++) n += +(wide[clamp(i + k, 0, P.length - 1)] ?? true); this.room.push(clamp((n - 6) / 5, 0, 1)); }); this.length = Math.max(0, P.length - 1) * STEP;
  }
  /** The same line in equal steps. */
  static even(l: P2[]): P2[] { const o: P2[] = [[l[0][0], l[0][1]]]; let left = STEP; for (let i = 1; i < l.length; i++) { let [x, z] = l[i - 1]; const [bx, bz] = l[i]; for (let d = len(bx - x, bz - z); d >= left; d = len(bx - x, bz - z)) { x += ((bx - x) / d) * left; z += ((bz - z) / d) * left; o.push([x, z]); left = STEP; } left -= len(bx - x, bz - z); } if (o.length < 2) o.push([l[l.length - 1][0], l[l.length - 1][1]]); return o; }
  /** Where it is after `s` metres, and which way it goes there. The answer is reused. */
  at(s: number) {
    const n = this.xs.length - 1, q = clamp(s / STEP, 0, n), i = Math.min(n - 1, Math.floor(q)), k = q - i, o = this.out, a = Math.max(0, i - 2), b = Math.min(n, i + 3), dx = this.xs[b] - this.xs[a], dz = this.zs[b] - this.zs[a], l = len(dx, dz) || 1; o.tx = dx / l; o.tz = dz / l; o.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * k; o.z = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * k; o.y = this.ys[i] + (this.ys[i + 1] - this.ys[i]) * k; o.room = this.room[i] + (this.room[i + 1] - this.room[i]) * k;
    const over = s < 0 ? s : s > this.length ? s - this.length : 0; if (over) { o.x += o.tx * over; o.z += o.tz * over; } return o;
  }
}

/** Somebody on stage. */
interface Actor { u: Unit; part: Part; /** Which side of the way they keep to. */ lane: number; /** Their face, without the bounce of the steps. */ head: Spot; fresh: boolean; /** Where they stand when nobody takes them anywhere. */ spot: P2 | null; haste: number; /** Seconds until their eyes wander off or come back. */ glance: number; off: boolean; /** Off the stage, for good. */ gone: boolean }
interface Shot { f: Frame; who: Actor; to: Actor | null; see: Spot | null; t: number; side: number; /** Where the picture was set up. */ x: number; y: number; z: number; /** The way a wide one looks, which stays as it was. */ hold?: [number, number, number, number] }
/** Another way to look at the same thing, for long speeches. */
const COVER: Record<Frame, Frame> = { wide: 'two', two: 'over', over: 'close', close: 'over', ahead: 'side', side: 'ahead', behind: 'ahead', beyond: 'close' };
/** What to turn to when something stands in the way of a picture. */
const SPARE: Record<Frame, Frame[]> = { wide: ['two', 'over'], two: ['over', 'close'], over: ['close', 'two'], close: ['over', 'two', 'ahead'], ahead: ['side', 'close', 'behind'], side: ['ahead', 'close', 'behind'], behind: ['ahead', 'side'], beyond: ['close', 'over'] };
/** Pictures that only make sense on the way, and those that only do on the spot. */
const GOING = (f: Frame) => f === 'ahead' || f === 'side' || f === 'behind', STAYING = (f: Frame) => f === 'two' || f === 'over', BOTH = (f: Frame) => f === 'two' || f === 'wide' || f === 'ahead' || f === 'side';
const BEASTS = new Set<Who>(['bestia', 'lobo', 'oso', 'cuervo', 'ciervo']);

export class Scene {
  private i = -1; private l: Line | null = null; /** The present line has begun to be said, and seconds spent waiting to say it. */ private said = false; private late = 0; private t = 0; private held = 0; private hinted = false; private asked = false;
  private readonly hero: Actor; private readonly npc: Actor | null; private readonly guests: Actor[] = []; private readonly known = new Set<Who>(); private lastWho: Actor;
  private track: Track | null = null; private end: Mark | null = null; private s = 0; private v = 0; private pace = 1; private single = 1; private first = 0; private swept = 0; private fixed = 0; private see: Spot | null = null; private gesture: Cue['do']; private doT = 0; private phrase = -1;
  private shot: Shot; private cut = true; private readonly P: Spot = { x: 0, y: 0, z: 0 }; private readonly Q: Spot = { x: 0, y: 0, z: 0 }; private fov = 36; private focus = 2; private deep = 0; private near = 0; private pan = 0; private tilt = 0; private readonly mid: Spot = { x: 0, y: 0, z: 0 }; /** Seconds since they stopped, and until the picture is looked over again. */ private rest = 0; private check = 0; over = false;

  constructor(private readonly g: Game, private readonly S: Stage, private readonly lines: Line[], npc: Walker | null, private readonly known0: ReadonlySet<Who>) {
    const h = g.hero; this.hero = this.join(h); this.npc = npc ? this.join(npc) : null; this.lastWho = this.npc ?? this.hero;
    if (npc) { npc.attendTo(); if (npc.still) this.npc!.part.seat = npc.doing.q; if (h.seat) this.hero.part.seat = h.seat; const d = h.distTo(npc), a = npc.yawTo(h), near = 1.5 * Math.max(1, (npc.spec.scale + 1) / 2); if (d > near + 0.35 || d < 1.05) this.hero.spot = this.stand(npc.x + Math.sin(a) * near, npc.z + Math.cos(a) * near, npc.y); }
    this.shot = { f: 'two', who: this.lastWho, to: this.hero, see: null, t: 0, side: Math.random() < 0.5 ? 1 : -1, x: 0, y: 0, z: 0 }; for (const a of this.cast) this.regard(a, 1); g.audio.voice.prepare(this.call(lines)); this.next();
  }
  private get cast() { return [this.hero, ...(this.npc ? [this.npc] : []), ...this.guests]; }
  private join(u: Unit): Actor { const part: Part = { vx: 0, vz: 0, face: null, eyes: null, seat: null, clip: '', says: false }; u.part = part; return { u, part, lane: 1, head: { x: u.x, y: u.y + 1.6, z: u.z }, fresh: false, spot: null, haste: 1.1, glance: 2 + Math.random() * 2, off: false, gone: false }; }
  private actor(w: Who): Actor | null { if (w === 'yo' || BEASTS.has(w)) return null; const b = this.S.body(w) ?? this.npc?.u; return this.cast.find((a) => a.u === b) ?? this.npc; }
  /** The nearest place to a point where somebody fits. */
  private stand(x: number, z: number, y: number): P2 { for (let k = 0; k < 24; k++) { const a = k * 2.4, d = k * 0.09, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (this.footing(X, Z, y, 0.36) !== null) return [X, Z]; } return [x, z]; }
  private readonly footing: Footing = (x, z, y, r) => { const S = this.g.solids, f = S.floor(x, z, y, 0.3); return f < -0.7 || f < y - 1.1 || S.blocked(x, z, r, f, 1.75, 0.3) ? null : f; };

  // ---- the course of it ---------------------------------------------------------------------------------------------
  private next() {
    const g = this.g; do this.i++; while (this.lines[this.i]?.if && !this.S.has(this.lines[this.i].if!)); const l = (this.l = this.lines[this.i] ?? null); this.said = false; this.late = 0; if (!l) { this.finish(); return; }
    if (l.leave) this.leave(l.leave); if (l.enter) this.enter(l.enter); if (l.up) this.raise(); if (l.kneel) { const n = this.npc?.u; if (n) { const a = n.yaw + 0.62; this.hero.spot = this.stand(n.x + Math.sin(a) * 1.12, n.z + Math.cos(a) * 1.12, n.y); } this.hero.part.clip = 'Kneel'; }
    if (!this.ready(l)) g.hud.talk.hush(); else this.speak(l);
  }
  /** Whether what a line waits for has happened. */
  private ready(l: Line) {
    if ((l.there || l.sit) && this.track) return false; if (l.sit && this.cast.some((a) => a.part.seat && a.u.settled < 0.7)) return false; if (l.up && this.cast.some((a) => a.u.settled > 0.02 || (a === this.npc && this.late < 0.7 && !!l.up))) return false;
    if (l.enter) { const a = this.guests.find((o) => o.u === this.S.body(l.enter!)); if (a?.spot && len(a.spot[0] - a.u.x, a.spot[1] - a.u.z) > 2.2) return false; } return true;
  }
  /** Whose voice it is, when the script alone does not tell. */
  private voice(w: Who): Speech | undefined { return w === 'yo' ? ownVoice(this.g.hero.def.id) : w === 'vecino' && this.npc ? this.g.audio.voiceOf(this.npc.u) : undefined; }
  /** Brings the recordings of everything that may be said here. */
  private call(l: Line[]): Array<{ who: Who; text: string; mood?: Line['mood']; own?: Speech }> { return l.flatMap((q) => [{ who: q.who, text: q.text, mood: q.mood, own: this.voice(q.who) }, ...(q.pick ?? []).flatMap((c) => [{ who: 'yo' as const, text: c.text, own: this.voice('yo') }, ...this.call(c.then ?? [])])]); }
  private speak(l: Line) {
    const g = this.g, S = this.S, V = g.audio.voice, p = S.person(l.who), first = !this.known.has(l.who); this.known.add(l.who); this.said = true; S.met(l.who); this.see = (l.at ? S.sight(l.at) : null) ?? (l.there ? (this.end?.see ?? null) : null); if (l.go) this.depart(l.go, l.pace); this.plan();
    const a = this.actor(l.who), beat = l.beat ?? 0; V.say(l.who, l.text, 1, l.mood, this.voice(l.who), beat, l.who === 'yo' ? this.hero.head : (a?.head ?? null)); this.phrase = -1; this.gesture = l.do; this.doT = 0.12;
    if (beat > 0.3) g.hud.talk.hush(); g.hud.talk.say({ name: p.name, role: first && !this.known0.has(l.who) ? p.role : '', parts: phrases(l.text).map((q) => q.text), tone: p.tone }, (l.pick ?? []).map((c) => c.text), (i) => this.answer(i), V, g.settings.wait);
    this.look(l, a); if (a) this.lastWho = a;
  }
  private answer(i: number) {
    const l = this.l!; if (i >= 0) { const c = l.pick![i], s = this.g.settings, aloud = s.speaks !== 'off' && !s.mute && s.master * s.speech > 0; if (c.set) this.S.set(c.set); this.lines.splice(this.i + 1, 0, ...(aloud ? [{ who: 'yo' as const, text: c.text }] : []), ...(c.then ?? [])); } this.next();
  }
  private finish() {
    if (this.over) return; this.over = true; for (const a of this.cast) if (!a.gone) this.release(a); for (const q of this.end?.seats ?? []) if (q.who === this.g.hero && this.g.hero.seat !== q) q.who = null; const h = this.g.hero, S = this.see, e = S ?? this.npc?.head ?? null; if (e) { h.camYaw = h.yawTo(e); h.camPitch = 0.1; } this.S.end(S);
  }
  private release(a: Actor) { const u = a.u; a.gone = true; u.part = null; if (u.fig) u.fig.jaw = 0; if (u !== this.g.hero && !u.still) (u as Walker).quit(); }

  // ---- who comes and goes -----------------------------------------------------------------------------------------------
  /** They come running from wherever they were, or from behind the lens. */
  private enter(w: Named) {
    const M = this.middle(), C = this.g.engine.view.camera, old = this.S.body(w), far = !old || len(old.x - M.x, old.z - M.z) > 13 || len(old.x - M.x, old.z - M.z) < 3.4; let x = old?.x ?? 0, z = old?.z ?? 0;
    if (far) { const a = Math.atan2(C.position.x - M.x, C.position.z - M.z); let ok = false; for (let k = 0; k < 20 && !ok; k++) { const b = a + (k % 2 ? 1 : -1) * k * 0.16, r = 9.5 - k * 0.12; x = M.x + Math.sin(b) * r; z = M.z + Math.cos(b) * r; ok = this.g.nav.open(x, z) && this.footing(x, z, this.g.ground.y(x, z) + 0.2, 0.4) !== null; } }
    const b = this.S.bring(w, x, z); if (!b || this.cast.some((o) => o.u === b)) return; if (far) { b.x = x; b.z = z; b.y = this.g.solids.floor(x, z, this.g.ground.y(x, z) + 0.6); } b.attendTo(); const n = this.join(b), A = this.hero.u, B = this.npc?.u ?? A, seated = A.settled > 0.5;
    // before those who sit; at the open side of those who stand
    const f = seated ? A.yaw : Math.atan2(-(B.z - A.z), B.x - A.x) + (this.shot.side > 0 ? Math.PI : 0), d = seated ? 1.75 : 1.35, k = len(x - M.x - Math.sin(f) * d, z - M.z - Math.cos(f) * d) < len(x - M.x + Math.sin(f) * d, z - M.z + Math.cos(f) * d) || seated ? 1 : -1;
    n.spot = this.stand(M.x + Math.sin(f) * d * k, M.z + Math.cos(f) * d * k, A.y); n.haste = 2.9; this.guests.push(n);
  }
  private leave(w: Named) { const a = this.guests.find((o) => o.u === this.S.body(w)); if (!a) return; const M = this.middle(), b = Math.atan2(a.u.x - M.x, a.u.z - M.z); a.spot = null; this.guests.splice(this.guests.indexOf(a), 1); this.release(a); (a.u as Walker).visit(a.u.x + Math.sin(b) * 9, a.u.z + Math.cos(b) * 9, 5); }
  /** Everyone to their feet, with a hand for whoever is on their knees. */
  private raise() { const n = this.npc?.u as Walker | undefined; if (n?.kneel) { n.kneel = false; this.hero.u.fig?.action('Reach', 0.9, true, 0, 0.25); } for (const a of this.cast) { a.part.seat = null; if (a.part.clip === 'Kneel') a.part.clip = ''; } }

  // ---- walking together ------------------------------------------------------------------------------------------------------
  private depart(name: string, pace = 0) {
    const g = this.g, h = this.hero.u, n = this.npc?.u ?? h, M = this.middle(), m = this.S.mark(name, [M.x, M.z]); this.end = m; this.fixed = pace; for (const a of this.cast) { a.spot = null; a.part.seat = null; } if (!m) return;
    const way = m.way ?? g.nav.path(M.x, M.z, m.x, m.z, 9000) ?? [], T = new Track([[M.x, M.z], ...way, [m.x, m.z]], h.y, this.footing); this.s = this.v = 0; if (T.length < 0.8) { this.arrive(); return; } this.track = T; this.single = T.at(0).room;
    const o = T.at(0.6), side = (u: Unit) => (u.x - o.x) * o.tz - (u.z - o.z) * o.tx, l = side(h) >= side(n) ? 1 : -1; this.hero.lane = l; if (this.npc) this.npc.lane = -l; if (h === n) this.hero.lane = 0;
    // whoever is ahead sets off first when they stand one behind the other, and the other comes up beside them
    const fore = (u: Unit) => (u.x - o.x) * o.tx + (u.z - o.z) * o.tz; this.first = fore(h) > fore(n) + 0.25 ? 1 : 0; if (h !== n) this.single = Math.min(this.single, clamp(Math.abs(side(h) - side(n)) / (2 * SIDE), 0, 1));
    // of a way much longer than what there is to say, only the last part is seen
    const most = Math.max(4.5, this.words() * (pace || clamp(n.spec.walk, 0.72, 1.2)) + 1.5); if (T.length > most + 4) { this.s = T.length - most; this.v = 0.9; this.single = T.at(this.s).room; this.first = 0; g.hud.fade(); this.place(); g.war.gather(); } this.sweep(0, this.t < 0.2 || this.s > 0);
  }
  /** Puts everyone at their place on the way. */
  private place() { const T = this.track!; [this.npc, this.hero].forEach((a, i) => { if (!a) return; const p = T.at(this.s - (i === this.first ? 0 : FILE * (1 - this.single))), o = a.lane * SIDE * this.single, u = a.u; u.x = p.x + p.tz * o; u.z = p.z - p.tx * o; u.y = this.g.solids.floor(u.x, u.z, p.y + 0.3); u.yaw = Math.atan2(p.tx, p.tz); u.vx = p.tx * this.v; u.vz = p.tz * this.v; a.fresh = false; this.regard(a, 1); }); this.cut = true; }
  /** Bystanders make room for those who come along, and for the lens in front of them. */
  private sweep(real: number, now = false) {
    const T = this.track, S = this.g.solids; if (!T || (!now && (this.swept -= real) > 0)) return; this.swept = 0.35; const at = { ...T.at(this.s) };
    for (const l of [this.S.about(), this.g.war.folk, this.g.mobs]) for (const u of l) {
      if (!(u instanceof Walker) || u.hidden || u.part || u.still || !u.alive || len(u.x - at.x, u.z - at.z) > 13) continue;
      for (let d = 0; d < 10; d += 0.8) {
        const p = T.at(this.s + d), x = u.x - p.x, z = u.z - p.z; if (Math.abs(x * p.tx + z * p.tz) > 0.5 || Math.abs(x * p.tz - z * p.tx) > 1.4) continue;
        for (const k of x * p.tz - z * p.tx < 0 ? [-1, 1] : [1, -1]) { const X = p.x + p.tz * k * 2.3, Z = p.z - p.tx * k * 2.3; if (this.footing(X, Z, u.y, 0.35) === null) continue; const yaw = Math.atan2(p.x - X, p.z - Z); if (now) { u.x = X; u.z = Z; u.y = S.floor(X, Z, u.y, 0.6); u.yaw = yaw; u.vx = u.vz = 0; } else u.visit(X, Z, 3 + Math.random() * 3, yaw); break; } break;
      }
    }
  }
  /** Fast enough to arrive with the last word said on the way, within what is natural for whoever leads. */
  private plan() {
    const T = this.track; if (!T) return; const old = this.npc?.u.spec.walk ?? 1.2; this.pace = this.fixed || clamp((T.length - this.s) / Math.max(1, this.words()), Math.min(0.72, old * 0.84), Math.min(1.42, old * 1.16));
  }
  /** Seconds it takes to say what is left before everyone has to be there. */
  private words() {
    const V = this.g.audio.voice, some = (l: Line): number => (l.beat ?? 0) + 0.15 + V.takes(l.text, l.mood, this.voice(l.who)) + (l.pick ? 3.2 + l.pick.reduce((s, c) => s + V.takes(c.text, undefined, this.voice('yo')) + (c.then ?? []).reduce((q, x) => q + some(x), 0), 0) / l.pick.length : 0); let t = 0;
    for (let k = this.i; k < this.lines.length; k++) { const l = this.lines[k]; if (k > this.i && (l.there || l.sit)) break; if (!l.if || this.S.has(l.if)) t += some(l); } return t;
  }
  /** The player sets the pace: forward to hurry, back to linger. */
  private push() { const I = this.g.input; if (this.g.hud.talk.asking) return 1; const y = clamp(+(I.has('KeyW') || I.has('ArrowUp')) - +(I.has('KeyS') || I.has('ArrowDown')) + I.stick[1], -1, 1); return y > 0.2 ? 1 + 0.45 * y : y < -0.2 ? Math.max(0, 1 + y * 1.15) : 1; }
  private legs(real: number) {
    this.sweep(real);
    const T = this.track; if (T) {
      const left = T.length - this.s, pair = this.npc ? [this.npc, this.hero] : [this.hero]; let want = Math.min(this.pace * this.push(), Math.sqrt(2.4 * Math.max(0, left - 0.03)));
      this.single += (T.at(this.s + 0.8).room - this.single) * damp(2.2, real); if (this.single > 0.97) this.first = 0; const lead = (i: number) => (i === this.first ? 0 : -FILE * (1 - this.single));
      pair.forEach((a, i) => { const p = T.at(this.s + lead(i)), e = (p.x - a.u.x) * p.tx + (p.z - a.u.z) * p.tz; if (e > 0.4) want *= Math.max(0, 1 - (e - 0.4) / 0.8); }); this.v += clamp(want - this.v, -2.6 * real, 1.25 * real); this.s = Math.min(T.length, this.s + Math.max(0, this.v) * real);
      pair.forEach((a, i) => {
        const p = T.at(this.s + lead(i)), o = a.lane * SIDE * this.single, ex = p.x + p.tz * o - a.u.x, ez = p.z - p.tx * o - a.u.z, e = len(ex, ez), q = Math.min(1, 0.85 / Math.max(0.01, e * 2.1)) * 2.1, yaw = Math.atan2(p.tx, p.tz); let vx = p.tx * this.v + ex * q, vz = p.tz * this.v + ez * q; const back = vx * p.tx + vz * p.tz; if (back < 0) { vx -= p.tx * back; vz -= p.tz * back; }
        // the shoulders come round before the feet set off
        const f = len(vx, vz) > 0.25 && e > 0.25 ? Math.atan2(vx, vz) : yaw, turn = Math.cos(Math.min(1.571, Math.abs(angle(f - a.u.yaw)))); vx *= 0.15 + 0.85 * turn; vz *= 0.15 + 0.85 * turn; a.part.vx = vx; a.part.vz = vz; a.part.face = f;
      }); if (left < 0.05 || (left < 0.5 && this.v < 0.06 && this.push() > 0.4)) this.arrive();
    } else for (const a of this.cast) { a.part.vx = a.part.vz = 0; if (a.part.seat || a.u.settled > 0) continue; if (a.spot) this.to(a, a.spot[0], a.spot[1]); else this.keep(a); }
    for (const a of this.guests) if (T && a.spot) this.to(a, a.spot[0], a.spot[1]); this.apart();
  }
  /** Nobody walks through anybody: they slow down and step to the side. */
  private apart() {
    const C = this.cast, W = 0.78; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const a = C[i], b = C[j], x = b.u.x - a.u.x, z = b.u.z - a.u.z, d = len(x, z) || 0.01; if (d > W) continue; const nx = x / d, nz = z / d, w = clamp((W - d) / 0.2, 0, 1), push = (W - d) * 1.6;
      const yields = (P: Part, s: number) => { const v = Math.max(0, (P.vx * nx + P.vz * nz) * s) * w; P.vx -= (nx * (v + push) - nz * v * 0.7) * s; P.vz -= (nz * (v + push) + nx * v * 0.7) * s; }; if (a.u.settled < 0.1 && !a.part.seat) yields(a.part, 1); if (b.u.settled < 0.1 && !b.part.seat) yields(b.part, -1);
    }
  }
  /** Over to their spot. */
  private to(a: Actor, x: number, z: number) {
    const u = a.u, dx = x - u.x, dz = z - u.z, d = len(dx, dz); if (d < 0.1) { a.spot = null; a.haste = 1.1; return; } const v = Math.min(a.haste, 0.18 + d * 1.5), back = d < 0.7 && !!a.part.eyes, f = Math.atan2(dx, dz), k = back ? 1 : 0.2 + 0.8 * Math.max(0, Math.cos(angle(f - u.yaw))); a.part.vx = (dx / d) * v * k; a.part.vz = (dz / d) * v * k; if (back) this.keep(a); else a.part.face = f;
  }
  /** Turned towards whoever has their attention, and to the view when there is one. */
  private keep(a: Actor) { const e = a.part.eyes, u = a.u; if (!e) return; const to = Math.atan2(e.x - u.x, e.z - u.z), S = this.see, v = S ? Math.atan2(S.x - u.x, S.z - u.z) : to, y = S && e !== S ? v + angle(to - v) * 0.4 : to; if (a.part.face === null || Math.abs(angle(y - a.part.face)) > 0.3) a.part.face = y; }
  private arrive() {
    const E = this.end; this.track = null; this.v = 0; if (!E) return; const h = this.hero, n = this.npc; if (!E.seats) { h.part.face = n ? n.u.yaw : h.u.yaw; return; }
    const [p, q] = E.seats; // each to a seat they can reach without passing before the other
    const cost = (a: Actor, s: Perch, b: Actor, t: Perch) => { const at = (o: Actor, c: Perch, k: number) => { const f = before(c); return [o.u.x + (c.x + Math.sin(c.yaw) * f - o.u.x) * k, o.u.z + (c.z + Math.cos(c.yaw) * f - o.u.z) * k]; }; let near = 0.8; for (let k = 0; k <= 1; k += 0.125) { const A = at(a, s, k), B = at(b, t, k); near = Math.min(near, len(A[0] - B[0], A[1] - B[1])); } return len(a.u.x - s.x, a.u.z - s.z) + len(b.u.x - t.x, b.u.z - t.z) - near * 2; }, swap = !!n && cost(h, p, n, q) < cost(h, q, n, p); h.part.seat = swap ? p : q; if (n) n.part.seat = swap ? q : p;
  }
  /** Between the two of them. */
  private middle(): Spot { const a = this.hero.u, b = this.npc?.u ?? a, m = this.mid; m.x = (a.x + b.x) / 2; m.y = (a.y + b.y) / 2; m.z = (a.z + b.z) / 2; return m; }

  // ---- eyes, hands and mouths ----------------------------------------------------------------------------------------------------
  private regard(a: Actor, k: number) {
    const u = a.u, f = u.fig, s = f?.scale ?? 1, down = (u as Walker).kneel || a.part.clip === 'Kneel', y = (f ? f.y : u.y) + s * (down ? 1.2 : 1.63 - 0.4 * u.settled - (f?.stoop ?? 0) * 0.3), H = a.head, x = f && a.fresh ? f.x : u.x, z = f && a.fresh ? f.z : u.z; if (!a.fresh) { H.x = x; H.y = y; H.z = z; a.fresh = true; return; } H.x += (x - H.x) * Math.min(1, k * 1.6); H.z += (z - H.z) * Math.min(1, k * 1.6); H.y += (y - H.y) * k;
  }
  private play(real: number) {
    const g = this.g, V = g.audio.voice, l = this.l, a = l && this.said ? (l.who === 'yo' ? this.hero : this.actor(l.who)) : null, on = V.on; if (V.index !== this.phrase) { this.phrase = V.index; if (a && this.v > 0.3 && this.phrase >= 0 && !this.gesture && Math.random() < 0.6) a.u.fig?.action(a.u.settled > 0.5 ? 'SitTalk' : hands(l!.mood, Math.random() * 12), 1, true, Math.random() * 2, 0.45); }
    for (const o of this.cast) {
      this.regard(o, damp(9, real)); const f = o.u.fig!, says = o === a && on, m = says ? V.mouth() * 0.95 : 0; o.part.says = o === a && !V.over; o.part.mood = o === a ? (l!.mood ?? 'calm') : l?.mood === 'sad' || l?.mood === 'tired' ? 'low' : 'heed'; f.mien.say(says ? V.lips : null, g.audio.heard); f.jaw += (m - f.jaw) * Math.min(1, real * 24); if (o !== a && this.v > 0.3 && SPEAKS.has(f.acting)) f.stopAction(0.4);
      // nobody stares: now and then the eyes go to the way ahead, or to nothing in particular
      if ((o.glance -= real) < 0) { o.off = !o.off; o.glance = o.off ? 0.7 + Math.random() * (this.v > 0.3 ? 1.6 : 0.8) : 2.2 + Math.random() * 3.4; }
      const to = o === this.lastWho || o === a ? (this.guests.length && this.l?.at ? (this.actor(this.l.at as Who) ?? this.hero) : o === this.hero ? this.npc : this.hero) : (a ?? this.lastWho); o.part.eyes = this.see && !(o === a && this.phrase > 0 && !o.off) ? this.see : o.off && o !== this.hero ? null : to && to !== o ? to.head : null;
    }
    if (this.gesture && a && this.phrase >= 0 && !a.u.still && (this.doT -= real) <= 0) { const turned = !this.see || Math.abs(angle(a.u.yawTo(this.see) - a.u.yaw)) < 0.45 || this.doT < -1.4; if (turned) { a.u.fig?.action(this.gesture, 1, true, 0, 0.24); this.gesture = undefined; } else a.part.face = a.u.yawTo(this.see!); }
  }

  // ---- the lens ---------------------------------------------------------------------------------------------------------------------
  /** Chooses where a line is seen from. */
  private look(l: Line, a: Actor | null) {
    const h = this.hero, n = this.npc, who = a ?? h, near = l.at ? this.actorAt(l.at) : null, to = who === h ? n : near && near !== who ? near : h, walk = !!this.track, was = this.shot; let f = l.shot;
    if (!a && l.who !== 'yo') f = 'close'; else if (l.who === 'yo') f = walk ? 'ahead' : 'over'; else if (l.go && walk && !f) f = 'wide';
    f ??= walk ? (was.f === 'ahead' ? 'side' : 'ahead') : was.who === who && was.t < 4 ? was.f : was.f === 'over' ? 'close' : was.f === 'close' ? 'two' : 'over';
    if (GOING(f) && !walk) f = f === 'behind' ? 'over' : f === 'side' ? 'two' : 'close'; if (STAYING(f) && walk) f = f === 'two' ? 'ahead' : 'close'; if (f === 'beyond' && !this.see) f = 'close'; if (!this.g.settings.scenes && (f === 'wide' || f === 'beyond')) f = walk ? 'ahead' : 'two'; this.setup(f, who, to);
  }
  private actorAt(w: string) { const b = this.S.body(w as Who); return b ? (this.cast.find((a) => a.u === b) ?? null) : null; }
  private setup(f: Frame, who: Actor, to: Actor | null, anew = false) {
    const o = this.shot; if (!this.cut && !anew && o.f === f && o.who === who && o.to === to) return; const M = this.middle(), first = f === 'side' && this.single > 0.5 ? -who.lane || o.side : o.side || 1; let top = -9, best = o;
    // on the side of the line it was, unless something stands there; and if it stands on both, another picture
    for (const q of [f, ...SPARE[f]]) { if (this.track ? STAYING(q) : GOING(q)) continue; for (const s of [first, -first]) { this.shot = { f: q, who, to, see: this.see, t: 0, side: s, x: M.x, y: M.y, z: M.z }; const v = this.worth() - (q === f ? 0 : 0.15) - (s === first ? 0 : 0.1); if (v > top) { top = v; best = this.shot; } if (top > 0.78) break; } if (top > 0.62) break; }
    if (anew && best.f === o.f && best.side === o.side) { this.shot = o; return; } this.shot = best; this.cut = true;
  }
  /** What a picture is worth, now and a couple of metres further on. */
  private worth() {
    const T = this.track, now = this.score(); if (now < 0.3 || !T) return now; const S = this.shot, m = Math.min(2.2, T.length - this.s), a = T.at(this.s), x = a.x, z = a.z, b = T.at(this.s + m), dx = b.x - x, dz = b.z - z, t = m / Math.max(0.6, this.v), go = (k: number) => { for (const o of this.cast) { o.head.x += dx * k; o.head.z += dz * k; } this.s += m * k; S.t += t * k; }; go(1); const then = this.score(); go(-1); return Math.min(now, then + 0.12);
  }
  /** 1 when nothing comes between the lens and those it is meant to show. */
  private score() {
    this.compose(); const S = this.shot, W = this.g.solids, p = this.P, q = { ...p }, A = S.who, a = A.head, two = BOTH(S.f); this.fit(q); let v = 1 - len3(q.x - p.x, q.y - p.y, q.z - p.z) / Math.max(0.5, len3(p.x - this.Q.x, p.y - this.Q.y, p.z - this.Q.z));
    const hid = (h: Spot, short = 0.3) => { const x = h.x - q.x, y = h.y - q.y, z = h.z - q.z, d = len3(x, y, z) || 1; return W.ray(q.x, q.y, q.z, x / d, y / d, z / d, d, true) < d - short; }, way = (h: Spot) => Math.atan2(h.x - q.x, h.z - q.z), ax = a.x - q.x, az = a.z - q.z, al = len(ax, az) || 1;
    if (S.f === 'beyond') { const E = S.see!; if (hid(E, len(E.x - q.x, E.z - q.z) * 0.4)) v -= 0.45; for (const o of this.cast) { const d = len(o.head.x - q.x, o.head.z - q.z); if (d < 0.8 || (d < 9 && Math.abs(angle(way(o.head) - way(E))) < 0.24)) v -= 0.5; } }
    else { if (hid(a)) v -= 0.8; if (two && S.to && hid(S.to.head)) v -= 0.4; for (const o of this.cast) { if (o === A) continue; const x = o.head.x - q.x, z = o.head.z - q.z, k = (x * ax + z * az) / (al * al), off = Math.abs(x * az - z * ax) / al; if (k > 0.05 && k < 0.96 && off < 0.34 && !(o === S.to && S.f === 'over')) v -= 0.55; else if (two && S.f !== 'side' && Math.abs(angle(way(o.head) - way(a))) < 0.075) v -= 0.3; } }
    // whoever sits is seen from the front
    const Y = A.part.seat?.yaw; if (S.f === 'wide' && Y !== undefined && (q.x - a.x) * Math.sin(Y) + (q.z - a.z) * Math.cos(Y) < 0) v -= 0.4;
    for (const l of [this.g.war.folk, this.g.mobs] as Unit[][]) if (l.some((u) => { if (u.hidden || u.part) return false; const x = u.x - q.x, z = u.z - q.z, k = clamp((x * ax + z * az) / (al * al), 0, 0.9); return Math.abs(u.y + 1 - q.y) < 1.6 && len(x - ax * k, z - az * k) < (k > 0 ? 0.5 : 1.1); })) v -= 0.45;
    return v;
  }
  /** Out of whatever stands in the way. */
  private fit(p: Spot) { const o = BOTH(this.shot.f) ? this.Q : this.shot.who.head; free(this.g.solids, p, o.x, this.shot.who.head.y, o.z, 0.2); }
  /** Where the lens and what it looks at would be, before anything gets in its way. */
  private compose() {
    const S = this.shot, A = S.who, B = S.to, a = A.head, b = B?.head ?? a, P = this.P, Q = this.Q, T = this.track, scale = A.u.fig?.scale ?? 1, seated = A.u.settled > 0.5 && !!A.part.seat, d = len(b.x - a.x, b.z - a.z) || 1; let ux = (b.x - a.x) / d, uz = (b.z - a.z) / d; if (d < 0.05 || !B) { ux = Math.sin(A.u.yaw); uz = Math.cos(A.u.yaw); }
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2, eyes = (my + Math.max(a.y, b.y)) / 2, fx = Math.sin(A.u.yaw), fz = Math.cos(A.u.yaw), slow = ease(Math.min(1, S.t / 14)); let nx = -uz * S.side, nz = ux * S.side; if (seated && B && B.u.settled > 0.5) { nx = fx; nz = fz; }
    this.fov = 34; let foc = -1; const set = (o: Spot, x: number, y: number, z: number) => { o.x = x; o.y = y; o.z = z; };
    switch (S.f) {
      case 'over':
        if (!B) { set(P, a.x + fx * 1.5, a.y, a.z + fz * 1.5); set(Q, a.x, a.y - 0.08, a.z); break; }
        // past the one who listens: behind the shoulder, or past the profile of whoever shares the bench
        if (seated && B.u.settled > 0.5) { set(P, b.x + ux * 0.86 + fx * 0.56, b.y + 0.08, b.z + uz * 0.86 + fz * 0.56); set(Q, a.x + ux * 0.16, a.y - 0.11, a.z + uz * 0.16); this.fov = 30; }
        else { /* from beside the taller one, when the other is on their knees or not grown up yet */ const low = clamp((b.y - a.y - 0.06) / 0.22, 0, 1), far = Math.max(0.62, 1.05 - d * 0.1) - slow * 0.08, back = far + (0.34 - far) * low, out = 0.46 + 0.52 * low; set(P, b.x + ux * back + nx * out, Math.max(b.y, a.y - 0.12) + 0.1 - 0.08 * low, b.z + uz * back + nz * out); set(Q, a.x + nx * 0.14, a.y - 0.12, a.z + nz * 0.14); this.fov = 31; } break;
      case 'close': if (T) { const p = T.at(this.s), L = A.lane || S.side, w = 0.46 + (1 - this.single) * 0.5, r = 1.72; set(P, a.x + (p.tx * Math.cos(w) + p.tz * L * Math.sin(w)) * r, a.y + 0.01, a.z + (p.tz * Math.cos(w) - p.tx * L * Math.sin(w)) * r); set(Q, a.x - p.tz * L * 0.1, a.y - 0.09, a.z + p.tx * L * 0.1); this.fov = 30; } else { const r = (1.42 - slow * 0.2) * (0.5 + 0.5 * scale), w = seated && B && B.u.settled > 0.5 ? 0.62 : S.side * 0.5; let x = ux, z = uz; if (seated && B && B.u.settled > 0.5) { x = fx * Math.cos(w) + ux * Math.sin(w); z = fz * Math.cos(w) + uz * Math.sin(w); } else { const c = Math.cos(w), s = Math.sin(w); x = ux * c - uz * s; z = uz * c + ux * s; } set(P, a.x + x * r, a.y + 0.03, a.z + z * r); set(Q, a.x + z * 0.05 * S.side, a.y - 0.07, a.z - x * 0.05 * S.side); this.fov = 30; break; }
      case 'ahead': if (T) { const p = T.at(this.s + 2.9), o = (0.3 + (1 - this.single) * 1.25) * S.side; set(P, p.x + p.tz * o, eyes - 0.06, p.z - p.tx * o); set(Q, mx, eyes - 0.17, mz); this.fov = 33; } else { set(P, mx + fx * 2.9, my, mz + fz * 2.9); set(Q, mx, my - 0.15, mz); } break;
      case 'side': { const p = T ? T.at(this.s) : null, tx = p?.tx ?? fx, tz = p?.tz ?? fz; set(P, mx + tz * 1.7 * S.side + tx * 2.15, eyes - 0.02, mz - tx * 1.7 * S.side + tz * 2.15); set(Q, mx + tx * 0.1, eyes - 0.17, mz + tz * 0.1); this.fov = 31; break; }
      case 'behind': { const p = T ? T.at(this.s - 2.5) : null; if (p) { set(P, p.x + p.tz * 0.5 * S.side, my + 0.2, p.z - p.tx * 0.5 * S.side); const q = T!.at(this.s + 5); set(Q, q.x, my - 0.22, q.z); } this.fov = 42; foc = 2.5; break; }
      case 'beyond': { const E = S.see!, ex = E.x - a.x, ez = E.z - a.z, el = len(ex, ez) || 1, x = ex / el, z = ez / el, w = 0.62 + 0.55 * clamp((8 - el) / 5, 0, 1); set(P, a.x - x * 1.55 + z * w * S.side, a.y + 0.16, a.z - z * 1.55 - x * w * S.side); set(Q, E.x, E.y, E.z); this.fov = 40; foc = S.t < 0.9 ? 1.6 : Math.min(40, el); break; }
      case 'wide': { const k = ease(Math.min(1, S.t / 9)), q = A.part.seat ?? B?.part.seat, sx = q ? Math.sin(q.yaw) : nx, sz = q ? Math.cos(q.yaw) : nz, [wx, wz, tx, tz] = (S.hold ??= [sx, sz, T ? T.at(this.s).tx : -sz * S.side, T ? T.at(this.s).tz : sx * S.side]); set(P, S.x + (mx - S.x) * 0.6 + wx * (5.4 - k) + tx * 1.9, my + 0.95 - k * 0.55, S.z + (mz - S.z) * 0.6 + wz * (5.4 - k) + tz * 1.9); set(Q, mx, my - 0.35, mz); this.fov = 40; break; }
      default: { const r = (seated ? 2.35 - slow * 0.3 : Math.max(2.35, d * 1.25 + 0.9) - slow * 0.35) + Math.abs(a.y - b.y) * 1.2, k = B ? 0.12 : 0; set(P, mx + nx * r - ux * (0.45 - slow * 0.9), eyes + (seated ? 0.02 : -0.05), mz + nz * r - uz * (0.45 - slow * 0.9)); set(Q, mx + (a.x - mx) * k, eyes - (seated ? 0.2 : 0.16), mz + (a.z - mz) * k); this.fov = 33; }
    }
    this.focus = foc > 0 ? foc : len3(a.x - P.x, a.y - P.y, a.z - P.z);
  }
  private film(real: number) {
    const g = this.g, V = g.engine.view, C = V.camera, I = g.input, set = g.settings; let S = this.shot; S.t += real; if (this.said && !g.audio.voice.over && set.scenes && S.t > (this.track ? 8.5 : 7) && this.phrase > 0 && this.phrase !== this.fresh && S.f !== 'beyond' && this.l!.text.length > 120) { this.fresh = this.phrase; let f = COVER[S.f]; if (!this.track && GOING(f)) f = 'two'; if (this.track && STAYING(f)) f = 'ahead'; this.setup(f, S.who, S.to); }
    // the picture changes when they stop, and when something has come in between
    this.rest = this.track ? 0 : this.rest + real; if (this.rest > 0.2 && GOING(this.shot.f)) this.setup(this.cast.some((a) => a.part.seat) ? 'wide' : 'two', S.who, S.to); else if (this.shot.t > 0.9 && (this.check -= real) < 0) { this.check = 0.3; if (this.score() < 0.3) this.setup(this.shot.f, S.who, S.to, true); }
    S = this.shot; this.compose(); const P = this.P, Q = this.Q, H = S.who.head, fov = this.fov;
    // the player may look about, and the picture comes back
    this.pan = clamp(this.pan - I.dx * 0.0016 * I.sens, -0.42, 0.42) * Math.exp(-real * 0.9); this.tilt = clamp(this.tilt + I.dy * 0.0013 * I.sens, -0.16, 0.2) * Math.exp(-real * 0.9); if (Math.abs(this.pan) + Math.abs(this.tilt) > 1e-3) { const dx = P.x - Q.x, dz = P.z - Q.z, c = Math.cos(this.pan), s = Math.sin(this.pan); if (S.f === 'beyond' || S.f === 'behind') { const ex = -dx, ez = -dz; Q.x = P.x + ex * c + ez * s; Q.z = P.z + ez * c - ex * s; } else { P.x = Q.x + dx * c + dz * s; P.z = Q.z + dz * c - dx * s; } P.y += this.tilt * 1.4; }
    this.fit(P);
    const k = this.cut ? 1 : damp(11, real), c = C.position; if (this.cut) { c.set(P.x, P.y, P.z); this.eye.x = Q.x; this.eye.y = Q.y; this.eye.z = Q.z; C.fov = fov; this.deep = this.focus; } else { c.x += (P.x - c.x) * k; c.y += (P.y - c.y) * k; c.z += (P.z - c.z) * k; const e = this.eye, q = S.f === 'beyond' ? 1 : k; e.x += (Q.x - e.x) * q; e.y += (Q.y - e.y) * q; e.z += (Q.z - e.z) * q; C.fov += (fov - C.fov) * damp(4, real); this.deep += (this.focus - this.deep) * damp(3.2, real); const o = BOTH(S.f) ? this.eye : H; free(g.solids, c, o.x, H.y, o.z, 0.12); } this.cut = false;
    // held by hand, by someone with a steady pulse
    const e = this.eye, w = set.scenes ? Math.min(1, set.shake) * (this.track ? 1.5 : 1) : 0, r = len3(e.x - c.x, e.y - c.y, e.z - c.z), t = this.t; C.near = 0.1; C.lookAt(e.x + waver(t * 0.42, 3) * 0.006 * r * w, e.y + waver(t * 0.5, 5) * 0.005 * r * w, e.z + waver(t * 0.42, 7) * 0.006 * r * w);
    const L = V.lens, sharp = set.blur && V.spec.dof ? 1 : 0; L.focus = this.deep; this.near += ((S.f === 'wide' ? 0.2 : 0.55) * sharp - this.near) * damp(6, real); L.near = this.near; L.far = (S.f === 'close' || S.f === 'over' ? 1.15 : S.f === 'two' || S.f === 'side' || S.f === 'ahead' ? 0.8 : S.f === 'beyond' ? 0.1 : 0.35) * sharp;
    // a warm light by the lens and a cold one behind, as faint as the hour lets them be seen
    const dx = c.x - H.x, dz = c.z - H.z, dl = len(dx, dz) || 1, fx = dx / dl, fz = dz / dl, s = S.side, glow = 1 + 0.25 * Math.sin(g.time * 7), near = Math.min(dl, 2), day = clamp(U.uSunDir.value.y * 4, 0, 1) * +!g.rift.on, k0 = 1 - (0.86 - 0.5 * clamp(-1.5 * (fx * U.uSunDir.value.x + fz * U.uSunDir.value.z), 0, 1)) * day, k1 = 1 - 0.5 * day; /* a white sheet held up to a face with the sun behind it */ if (S.f !== 'beyond' && S.f !== 'wide') g.fx.lamps.push({ x: H.x + fx * near * 0.8 - fz * s * 1.1, y: H.y + 0.7, z: H.z + fz * near * 0.8 + fx * s * 1.1, r: 4.6, c: [1.25 * k0, 0.95 * k0, 0.68 * k0] }, { x: H.x - fx * 1.1 + fz * s, y: H.y + 0.55, z: H.z - fz * 1.1 - fx * s, r: 3.2, c: g.rift.on ? [2.2 * glow, 0.7 * glow, 0.2] : [0.5 * k1, 0.68 * k1, k1] });
  }
  private readonly eye: Spot = { x: 0, y: 0, z: 0 }; /** The last sentence at which the picture changed on its own. */ private fresh = -1;

  // ---- frame ---------------------------------------------------------------------------------------------------------------------------
  update(real: number) {
    if (this.over) return; const g = this.g, I = g.input, T = g.hud.talk; this.t += real; g.hero.invuln = 0.5;
    const down = !T.asking && (I.has('Space') || I.has('KeyE') || I.has('Enter') || I.has('NumpadEnter') || I.has('M0') || T.finger); this.held = down ? this.held + real : 0; T.tip(`Mantén ${I.pad ? caps('A', I.ps) : I.touch ? 'pulsado' : 'Espacio'} para saltar`, (this.held - 0.25) / 0.8, real, !this.hinted || (down && this.held < 0.1)); this.hinted = true; if (this.held > 1.05) { this.skip(); if (this.over) return; }
    // the pointer is there to choose with, and out of the way the rest of the time
    if (T.asking !== this.asked) { this.asked = T.asking; if (this.asked) I.release(); else I.lock(); }
    if (!this.said && this.l) { this.late += real; if (this.ready(this.l)) this.speak(this.l); else if (this.late > 15) this.snap(); }
    T.update(real, I); if (this.over) return; this.legs(real); this.play(real); this.film(real);
  }
  /** Everything where it was going to end up. */
  private snap() {
    const h = this.hero; if (this.track) { this.s = this.track.length; this.v = 0; this.single = 1; this.place(); this.arrive(); }
    for (const a of this.cast) { if (a.spot) { a.u.x = a.spot[0]; a.u.z = a.spot[1]; a.u.y = this.g.solids.floor(a.u.x, a.u.z, this.floorAt(a.u.x, a.u.z), 0.6); a.u.vx = a.u.vz = 0; a.spot = null; a.fresh = false; } const q = a.part.seat; if (q && a.u.settled < 1) { (a.u as Walker | Hero).plant(q); a.fresh = false; } else if (!q && a.u.settled > 0) { if (a === h) (a.u as Hero).getUp(true); else (a.u as Walker).rise(true); a.fresh = false; } } this.cut = true;
  }
  private floorAt(x: number, z: number) { const d = this.g.rift.deck(x, z); return d ?? this.g.ground.y(x, z) + 0.9; }
  /** On to the next question, or to the end. */
  private skip() {
    const g = this.g; this.held = 0; g.hud.fade(); g.audio.voice.stop(); g.hud.talk.hush(true); if (this.said && this.l?.pick) { g.hud.talk.rush(); return; }
    for (;;) { if (this.l?.go && !this.said) this.depart(this.l.go); this.snap(); this.i++; const l = (this.l = this.lines[this.i] ?? null); this.said = false; if (!l) { this.finish(); return; } if (l.if && !this.S.has(l.if)) continue; if (l.up) this.raise(); if (l.kneel) this.hero.part.clip = 'Kneel'; if (l.leave) this.leave(l.leave); if (l.enter) this.enter(l.enter); this.S.met(l.who); if (l.pick) { this.snap(); this.speak(l); g.audio.voice.stop(); g.hud.talk.rush(); return; } }
  }
}
