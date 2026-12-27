import type { Beast } from '../gfx/beast.js';
import type { CastData } from '../gfx/cast.js';
import { ARM, type Figure } from '../gfx/figure.js';
import { len3 } from '../world/metric.js';

/**
 * A blow as the weapon gives it. The clip says when the arm is drawn back, when the edge comes alive and when it is
 * spent; the edge then sweeps from where it was to where it is, and hurts whatever part of a body it runs into.
 */

/**
 * Moments of a clip in seconds and how far from the body the weapon reaches on its way through. `aim` is how much the
 * trunk turns for it to go through whoever stands straight ahead, and `pinch` how much two arms close on them.
 */
export interface Arc { back: number; live: number; hit: number; dead: number; dur: number; reach: number; aim: number; pinch: number }
/** From the hips to each hand's slot, and to the kicking foot. */
const CHAIN = { R: [0, 1, 2, 8, 9, 10, 11], L: [0, 1, 2, 4, 5, 6, 7], F: [0, 16, 17, 18, 19] } as const;
export type Limb = keyof typeof CHAIN;
/** And to the left shoulder. */ const OTHER = [0, 1, 2, 4] as const;

const Q = new Float64Array(4), V = new Float64Array(3);
const turned = (x: number, y: number, z: number) => { const [a, b, c, w] = Q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); V[0] = x + w * tx + b * tz - c * ty; V[1] = y + w * ty + c * tx - a * tz; V[2] = z + w * tz + a * ty - b * tx; };
const times = (x: number, y: number, z: number, w: number) => { const [a, b, c, d] = Q; Q[0] = a * w + d * x + b * z - c * y; Q[1] = b * w + d * y + c * x - a * z; Q[2] = c * w + d * z + a * y - b * x; Q[3] = d * w - a * x - b * y - c * z; };

/** Where the last joint of a chain is in a frame of the pictures: `Q` keeps the way it is turned. */
function joint(D: CastData, f: number, chain: readonly number[], out: Float64Array) {
  let x = D.pos[f * 3], y = D.pos[f * 3 + 1], z = D.pos[f * 3 + 2]; Q[0] = Q[1] = Q[2] = 0; Q[3] = 1;
  for (let i = 0; i < chain.length; i++) { const b = chain[i], q = (f * D.NB + b) * 4; if (i) { turned(D.offset[b * 3], D.offset[b * 3 + 1], D.offset[b * 3 + 2]); x += V[0]; y += V[1]; z += V[2]; } times(D.quat[q], D.quat[q + 1], D.quat[q + 2], D.quat[q + 3]); }
  out[0] = x; out[1] = y; out[2] = z;
}
const HELD = new Float64Array(3), FREE = new Float64Array(3);
/** Where the far end of a weapon `L` metres long goes, frame by frame, for a body that stands at the origin. */
export function course(D: CastData, clip: string, limb: Limb, L: number): Float32Array {
  const c = D.clip(clip), chain = CHAIN[limb], out = new Float32Array(c.n * 3), end = chain[chain.length - 1] * 4, R = D.restQ, both = L > 1 && limb === 'R' && clip.startsWith('2H_Melee');
  for (let f = 0; f < c.n; f++) {
    joint(D, c.start + f, chain, HELD); let [x, y, z] = HELD;
    if (limb !== 'F') { times(-R[end], -R[end + 1], -R[end + 2], R[end + 3]); turned(0, 0, L); x += V[0]; y += V[1]; z += V[2]; }
    if (both) { // a haft in two hands goes no further than the left arm lets it, as in `Figure.clasp`
      const ux = V[0] / L, uy = V[1] / L, uz = V[2] / L; joint(D, c.start + f, OTHER, FREE); const sx = FREE[0] - HELD[0], sy = FREE[1] - HELD[1], sz = FREE[2] - HELD[2], t = sx * ux + sy * uy + sz * uz, off = len3(sx - ux * t, sy - uy * t, sz - uz * t), m = Math.sqrt(Math.max(0, ARM * ARM - off * off)), s = Math.max(0.12, Math.min(0.5, Math.max(t - m, Math.min(t + m, 0.42))));
      const ex = sx - ux * s, ey = sy - uy * s, ez = sz - uz * s, l = len3(ex, ey, ez) || 1, k = Math.min(0.24, Math.max(0, l - ARM)) / l; x += ex * k; y += ey * k; z += ez * k;
    }
    out[f * 3] = x; out[f * 3 + 1] = y; out[f * 3 + 2] = z;
  }
  return out;
}

/** Reads the moments of a blow from the way the weapon moves; `hit` when somebody already knows it. */
export function arcOf(D: CastData, clip: string, limb: Limb, L: number, hit?: number): Arc {
  const c = D.clip(clip), P = course(D, clip, limb, L), dt = c.dur / (c.n - 1), v = new Float32Array(c.n); let best = 0, at = Math.round(c.n * 0.4);
  for (let f = 1; f < c.n; f++) { const i = f * 3, dx = P[i] - P[i - 3], dy = P[i + 1] - P[i - 2], dz = P[i + 2] - P[i - 1]; v[f] = len3(dx, dy, dz) / dt; if (f > c.n * 0.12) { const s = v[f] * (dz > 0 || dy < 0 ? 1.25 : 0.8); if (s > best) { best = s; at = f; } } }
  if (hit !== undefined) at = Math.min(c.n - 2, Math.max(1, Math.round(hit / dt)));
  let a = at, z = at; while (a > 1 && v[a - 1] > v[at] * 0.4) a--; while (z < c.n - 1 && v[z + 1] > v[at] * 0.35) z++;
  let back = a, low = 1e9; for (let i = Math.max(1, a - Math.round(0.35 / dt)); i <= a; i++) if (v[i] < low) { low = v[i]; back = i; }
  let reach = 0; for (let f = a; f <= z; f++) { const r = Math.hypot(P[f * 3], P[f * 3 + 2]); if (P[f * 3 + 2] > 0 && r > reach) reach = r; }
  // a wide cut wants its target well inside the sweep; a chop or a thrust, right on its line
  let lo = 9, hi = -9; for (let f = a; f <= z; f++) for (let s = 0; s < 8; s++) { const u = s / 8, i = (f - 1) * 3, x = P[i] + (P[i + 3] - P[i]) * u, y = P[i + 2] + (P[i + 5] - P[i + 2]) * u; if (y <= 0 || Math.hypot(x, y) < reach * 0.72) continue; const q = Math.atan2(x, y); lo = Math.min(lo, q); hi = Math.max(hi, q); }
  const to = Math.atan2(P[at * 3], P[at * 3 + 2]), wide = hi - lo > 0.7, two = clip.startsWith('Dual'), aim = two ? 0 : wide ? Math.min(hi - 0.3, Math.max(lo + 0.3, 0)) : Math.max(lo, Math.min(hi, to));
  return { back: Math.min(back, a) * dt, live: Math.max(0, a - 1) * dt, hit: at * dt, dead: z * dt, dur: c.dur, reach, aim: aim && -aim, pinch: two ? (clip.includes('Stab') ? 0.34 : 0.21) : 0 };
}

/** Seconds the weapon takes from its highest point to the blow, when the clip runs at `speed`. */
export const stroke = (a: Arc, speed: number) => Math.min(0.24, Math.max(0.055, (a.hit - a.back) / (speed * 1.2)));

/**
 * Second of the clip shown `t` seconds into a blow that lands at `at` and is over at `end`: the arm goes back and slows
 * down, waits, comes through faster and faster, runs on past the blow and takes its time to return.
 */
export function moment(a: Arc, t: number, at: number, end: number, speed: number): number {
  const S = Math.min(at * 0.5, stroke(a, speed)), lead = at - S;
  if (t < lead) { const q = Math.min(1, t / (lead * 0.74)); return Math.max(0, a.back - 0.03) * (1 - (1 - q) ** 2.2) + Math.min(a.back, 0.03) * (t / lead); }
  if (t < at) { const q = (t - lead) / S; return a.back + (a.hit - a.back) * (q * 0.45 + q * q * 0.55); }
  const F = Math.max(0.03, (a.dead - a.hit) / (speed * 1.45)); if (t < at + F) return a.hit + ((t - at) / F) * (a.dead - a.hit);
  const R = Math.max(0.12, end + 0.1 - at - F), q = Math.min(1, (t - at - F) / R); return a.dead + (a.dur - a.dead) * (1 - (1 - q) ** 1.7);
}

// ---- bodies ---------------------------------------------------------------------------------------------------------
/** What a blade can meet in a body: from one point to another, and how thick it is there. */
export type Part = 'head' | 'chest' | 'arm' | 'leg' | 'shield';
const HUMAN: ReadonlyArray<readonly [number, number, number, Part]> = [[0, 2, 0.17, 'chest'], [2, 3, 0.185, 'chest'], [4, 5, 0.075, 'arm'], [5, 6, 0.06, 'arm'], [8, 9, 0.075, 'arm'], [9, 10, 0.06, 'arm'], [12, 13, 0.1, 'leg'], [13, 14, 0.08, 'leg'], [16, 17, 0.1, 'leg'], [17, 18, 0.08, 'leg']];
/** The trunk of each animal at rest: where it begins and ends, how high it is and how thick. */
const TRUNK: Record<Beast['kind'], readonly [number, number, number, number]> = { wolf: [0.3, -0.36, 0.55, 0.16], horse: [0.55, -0.6, 1.25, 0.3], deer: [0.4, -0.45, 0.92, 0.19] };
const E = { x: 0, y: 0, z: 0 }, G = { x: 0, y: 0, z: 0 };
/** Two segments at their nearest: how far along each, and the squared gap. */
let s0 = 0, t0 = 0;
function near(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number): number {
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = dx - cx, vy = dy - cy, vz = dz - cz, wx = ax - cx, wy = ay - cy, wz = az - cz, a = ux * ux + uy * uy + uz * uz, e = vx * vx + vy * vy + vz * vz, f = vx * wx + vy * wy + vz * wz, c = ux * wx + uy * wy + uz * wz, b = ux * vx + uy * vy + uz * vz, d = a * e - b * b;
  s0 = d > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / d)) : e > 1e-9 || a < 1e-9 ? 0 : Math.min(1, Math.max(0, -c / a)); t0 = e > 1e-9 ? (b * s0 + f) / e : 0; if (t0 < 0) { t0 = 0; s0 = a > 1e-9 ? Math.min(1, Math.max(0, -c / a)) : 0; } else if (t0 > 1) { t0 = 1; s0 = a > 1e-9 ? Math.min(1, Math.max(0, (b - c) / a)) : 0; }
  const x = wx + ux * s0 - vx * t0, y = wy + uy * s0 - vy * t0, z = wz + uz * s0 - vz * t0; return x * x + y * y + z * z;
}

/** Where an edge has met a body: the point on its skin, how fast the edge came through it, and what it met. */
export interface Contact { x: number; y: number; z: number; vx: number; vy: number; vz: number; part: Part; /** Share of the frame gone by. */ t: number }

const BLADE = new Float32Array(6);
/** Where the edge is `k` of the way from one frame to the next: it goes round the shoulders that swing it, which go forward with the blow, and not straight across. */
function swept(from: Float32Array, to: Float32Array, k: number) {
  const ox = from[6] + (to[6] - from[6]) * k, oy = from[7] + (to[7] - from[7]) * k, oz = from[8] + (to[8] - from[8]) * k;
  for (let e = 0; e < 6; e += 3) {
    const ax = from[e] - from[6], ay = from[e + 1] - from[7], az = from[e + 2] - from[8], bx = to[e] - to[6], by = to[e + 1] - to[7], bz = to[e + 2] - to[8], ra = len3(ax, ay, az), rb = len3(bx, by, bz), c = (ax * bx + ay * by + az * bz) / Math.max(1e-6, ra * rb);
    if (ra < 0.25 || rb < 0.25 || c > 0.997) { for (let i = e; i < e + 3; i++) BLADE[i] = from[i] + (to[i] - from[i]) * k; continue; }
    const r = ra + (rb - ra) * k;
    // half a turn or nearly: there it can only have gone round level
    if (c < -0.9) { const turn = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) * k, C = Math.cos(turn), N = Math.sin(turn); BLADE[e] = ox + ((ax * C - az * N) * r) / ra; BLADE[e + 1] = from[e + 1] + (to[e + 1] - from[e + 1]) * k; BLADE[e + 2] = oz + ((ax * N + az * C) * r) / ra; continue; }
    const w = Math.acos(c), n = Math.sin(w), u = (Math.sin((1 - k) * w) / n / ra) * r, v = (Math.sin(k * w) / n / rb) * r; BLADE[e] = ox + ax * u + bx * v; BLADE[e + 1] = oy + ay * u + by * v; BLADE[e + 2] = oz + az * u + bz * v;
  }
}
/**
 * An edge that goes from one place to another in a frame against a body in its present pose. `from` and `to` are nine
 * numbers each: heel, tip, and the point between the shoulders that both go round. `fat` is what the edge measures, plus whatever is
 * granted to the one who strikes; with `guard`, a raised shield is in the way too.
 */
export function meet(from: Float32Array, to: Float32Array, dt: number, body: { fig: Figure | null; beast: Beast | null }, fat: number, guard: boolean, out: Contact): boolean {
  const sweep = Math.max(len3(to[3] - from[3], to[4] - from[4], to[5] - from[5]), len3(to[0] - from[0], to[1] - from[1], to[2] - from[2])), n = Math.min(14, Math.max(1, Math.ceil(sweep / 0.09))), f = body.fig, b = body.beast, L = BLADE;
  for (let i = 1; i <= n; i++) {
    swept(from, to, i / n); let best = 0;
    const part = (cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, r: number, name: Part) => {
      const d2 = near(L[0], L[1], L[2], L[3], L[4], L[5], cx, cy, cz, dx, dy, dz), R = r + fat; if (d2 > R * R) return; const d = Math.sqrt(d2), deep = R - d; if (deep <= best) return; best = deep;
      // on the skin, where the edge comes in
      const px = cx + (dx - cx) * t0, py = cy + (dy - cy) * t0, pz = cz + (dz - cz) * t0, ex = L[0] + (L[3] - L[0]) * s0, ey = L[1] + (L[4] - L[1]) * s0, ez = L[2] + (L[5] - L[2]) * s0, q = Math.min(1, r / Math.max(d, 1e-3)); out.vx = ((to[0] - from[0]) * (1 - s0) + (to[3] - from[3]) * s0) / dt; out.vy = ((to[1] - from[1]) * (1 - s0) + (to[4] - from[4]) * s0) / dt; out.vz = ((to[2] - from[2]) * (1 - s0) + (to[5] - from[5]) * s0) / dt;
      if (d > r * 0.35) { out.x = px + (ex - px) * q; out.y = py + (ey - py) * q; out.z = pz + (ez - pz) * q; } else { const v = len3(out.vx, out.vy, out.vz) || 1; out.x = px - (out.vx / v) * r; out.y = py - (out.vy / v) * r; out.z = pz - (out.vz / v) * r; } out.part = name; out.t = i / n;
    };
    if (f) {
      const P = f.wp, S = f.scale; for (const [p, q, r, name] of HUMAN) part(P[p * 3], P[p * 3 + 1], P[p * 3 + 2], P[q * 3], P[q * 3 + 1], P[q * 3 + 2], r * S, name); f.point(3, 0, 0.05, 0.01, E); f.point(3, 0, 0.2, 0.01, G); part(E.x, E.y, E.z, G.x, G.y, G.z, 0.115 * S, 'head');
      if (guard && best > 0 && f.parts.includes('shield')) { best = 0; part(P[21], P[22], P[23], P[21], P[22], P[23], 0.36 * S, 'shield'); best = Math.max(best, 1e-3); } else if (guard && f.parts.includes('shield')) part(P[21], P[22], P[23], P[21], P[22], P[23], 0.3 * S, 'shield');
    } else if (b) { const S = b.scale, [front, rear, y, r] = TRUNK[b.kind], J = b.rig.j; b.point(0, 0, y, front, E); b.point(1, 0, y, rear, G); part(E.x, E.y, E.z, G.x, G.y, G.z, r * S, 'chest'); b.point(2, J[2][0], J[2][1], J[2][2], E); b.point(4, 0, J[4][1] - 0.03, J[4][2] + r, G); part(E.x, E.y, E.z, G.x, G.y, G.z, r * 0.62 * S, 'head'); }
    if (best > 0) return true;
  }
  return false;
}
