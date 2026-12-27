/**
 * Movement written by hand: how people walk, run, wait, talk, sit and work.
 * Feet follow a path on the ground and the knees do as they must, so nobody skates; hands can be sent to a place.
 * Angles in degrees; metres; the left side is +X, forward is +Z.
 */
type V = [number, number, number]; type Q = [number, number, number, number];
const { sin, cos, PI, sqrt, max, min, abs } = Math, TAU = PI * 2, RAD = PI / 180;
const mul = (a: Q, b: Q): Q => [a[0] * b[3] + a[3] * b[0] + a[1] * b[2] - a[2] * b[1], a[1] * b[3] + a[3] * b[1] + a[2] * b[0] - a[0] * b[2], a[2] * b[3] + a[3] * b[2] + a[0] * b[1] - a[1] * b[0], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], inv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const rx = (d: number): Q => [sin((d * RAD) / 2), 0, 0, cos((d * RAD) / 2)], ry = (d: number): Q => [0, sin((d * RAD) / 2), 0, cos((d * RAD) / 2)], rz = (d: number): Q => [0, 0, sin((d * RAD) / 2), cos((d * RAD) / 2)];
/** Bowed forward, turned to the left, tipped to the right shoulder. */ const lean3 = (v: V): Q => mul(ry(v[1]), mul(rx(v[0]), rz(-v[2])));
const turnV = (q: Q, v: V): V => { const tx = 2 * (q[1] * v[2] - q[2] * v[1]), ty = 2 * (q[2] * v[0] - q[0] * v[2]), tz = 2 * (q[0] * v[1] - q[1] * v[0]); return [v[0] + q[3] * tx + q[1] * tz - q[2] * ty, v[1] + q[3] * ty + q[2] * tx - q[0] * tz, v[2] + q[3] * tz + q[0] * ty - q[1] * tx]; };
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], by = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], size = (a: V) => sqrt(dot(a, a)) || 1e-9, unit = (a: V) => by(a, 1 / size(a));
/** The part of `a` square to the unit vector `n`. */ const square = (a: V, n: V) => unit(sub(a, by(n, dot(a, n))));
/** Rotation whose columns are x, y and z. */
const frame = (x: V, y: V, z: V): Q => {
  const t = x[0] + y[1] + z[2]; if (t > 0) { const s = sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, k: number) => a + (b - a) * k, ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth curve through values spread evenly over 0 to 1; `ring` joins the ends. */
const along = (k: number[], t: number, ring = false) => { const n = k.length, u = ring ? (t - Math.floor(t)) * n : clamp(t, 0, 1) * (n - 1), i = min(Math.floor(u), ring ? n - 1 : n - 2), f = u - i, g = (j: number) => (ring ? k[(j + n) % n] : k[clamp(j, 0, n - 1)]), a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };

// ---- the skeleton at rest, arms out ------------------------------------------------------------------
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18];
const J: V[] = [[0, 0.93, 0], [0, 1.05, 0], [0, 1.22, 0], [0, 1.56, 0], [0.185, 1.47, -0.01], [0.465, 1.47, -0.01], [0.735, 1.47, 0], [0.8, 1.434, 0], [-0.185, 1.47, -0.01], [-0.465, 1.47, -0.01], [-0.735, 1.47, 0], [-0.8, 1.434, 0], [0.095, 0.94, 0], [0.1, 0.5, 0.01], [0.1, 0.095, -0.02], [0.105, 0.03, 0.115], [-0.095, 0.94, 0], [-0.1, 0.5, 0.01], [-0.1, 0.095, -0.02], [-0.105, 0.03, 0.115]];

/** An arm: swung forward, spread, turned inwards, bent; or its wrist sent to a place, measured from between the shoulders. */
export interface Arm { s?: number; a?: number; t?: number; e?: number; /** Wrist bent towards the palm, and palm turned about the forearm. */ w?: number; p?: number; /** What is held, tipped from square to the forearm towards where it points. */ d?: number; at?: V; /** The same, but measured from the floor under the body; then `out` is told in the same way. */ to?: V; /** Where the elbow points. */ out?: V; /** Where the thumb looks: the forearm rolls until it does. */ thumb?: V; /** With a thumb: where the hand points, whatever the forearm does; the shorter, the less it counts. */ aim?: V }
/** A leg: where the ankle is on the floor under the body, toes up or heel up, toes out. */
export interface Leg { at: V; pitch?: number; yaw?: number; toe?: number }
export interface Pose { hip: V; pelvis?: V; spine?: V; chest?: V; /** The way the face points, whatever the body does. */ head?: V; L: Arm; R: Arm; l: Leg; r: Leg; /** Knees apart. */ knees?: number }

const G: Q[] = J.map(() => [0, 0, 0, 1]), P: V[] = J.map(() => [0, 0, 0]);
const place = (b: number) => { P[b] = add(P[PARENT[b]], turnV(G[PARENT[b]], sub(J[b], J[PARENT[b]]))); };
/** Two bones that reach for a point, bending towards `pole`. */
const reach = (H: V, A: V, a: number, b: number, pole: V): [V, V, V] => { const w = sub(A, H), d = clamp(size(w), abs(a - b) + 0.02, a + b - 0.0015), e = unit(w), c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), k = square(pole, e), t = add(by(e, c), by(k, sqrt(1 - c * c))), K = add(H, by(t, a)); return [t, unit(sub(add(H, by(e, d)), K)), k]; };
function pose(p: Pose, rest: Q[]): { hip: V; q: Q[] } {
  G[0] = lean3(p.pelvis ?? [0, 0, 0]); P[0] = p.hip; place(1); G[1] = mul(G[0], lean3(p.spine ?? [0, 0, 0])); place(2); G[2] = mul(G[1], lean3(p.chest ?? [0, 0, 0])); place(3); G[3] = p.head ? lean3(p.head) : G[2];
  for (const side of [1, -1]) {
    const u = side > 0 ? 4 : 8, A = side > 0 ? p.L : p.R; place(u);
    if (A.at || A.to) {
      const a0: V = [side, 0, 0], f0: V = [0, 0, 1], n0 = cross(a0, f0), T = A.to ?? add(add(P[2], turnV(G[2], [0, 0.25, 0])), turnV(G[2], A.at!)), [t, s] = reach(P[u], T, 0.28, 0.27, A.to ? A.out! : turnV(G[2], A.out ?? [side * 0.6, -1, -0.5])), B0 = inv(frame(a0, f0, n0)), f = square(s, t), n = cross(t, f), fore = mul(frame(s, cross(n, s), n), B0); let p = A.p ?? 0; if (A.thumb) { const z = turnV(fore, f0), w = square(A.thumb, s); p = Math.atan2(dot(cross(z, w), s), dot(z, w)) / RAD; }
      G[u] = mul(frame(t, f, n), B0); place(u + 1); G[u + 1] = mul(fore, rx(side * p * 0.5)); place(u + 2); G[u + 2] = mul(G[u + 1], mul(rx(side * p * 0.5), mul(rz(-side * (A.w ?? 0)), ry(side * (A.d ?? 0)))));
      const m = A.thumb && A.aim ? Math.min(1, size(A.aim)) : 0; if (m > 0.01) { const x = unit(add(by(s, 1 - m), A.aim!)), y = square(A.thumb!, x); G[u + 2] = mul(frame(x, y, cross(x, y)), B0); }
    } else { G[u] = mul(G[2], mul(rx(-(A.s ?? 0)), mul(rz(-side * (90 - (A.a ?? 8))), rx(side * -(A.t ?? 8))))); place(u + 1); G[u + 1] = mul(G[u], mul(ry(-side * (A.e ?? 15)), rx(side * (A.p ?? 0) * 0.5))); place(u + 2); G[u + 2] = mul(G[u + 1], mul(rx(side * (A.p ?? 0) * 0.5), rz(-side * (A.w ?? 5)))); }
    place(u + 3); G[u + 3] = G[u + 2];
    const h = side > 0 ? 12 : 16, F = side > 0 ? p.l : p.r, yaw = side * (F.yaw ?? 7), foot = mul(ry(yaw), rx(-(F.pitch ?? 0))); place(h); const lead = ry(yaw * 0.7 + (p.pelvis?.[1] ?? 0) * 0.3 + side * (p.knees ?? 0)), [t, s] = reach(P[h], F.at, 0.4401, 0.4061, turnV(lead, [0, 0.25, 1]));
    // thigh and shin share the hinge of the knee; the small offsets of the resting bones are taken out first
    const hinge = unit(cross(turnV(lead, [0, 0, 1]), t)), set = (dir: V, r0: V): Q => { const y0 = unit(by(r0, -1)), x0 = square([1, 0, 0], y0), z0 = cross(x0, y0), y1 = by(dir, -1), x1 = square(dot(hinge, turnV(lead, [1, 0, 0])) < 0 ? by(hinge, -1) : hinge, y1); return mul(frame(x1, y1, cross(x1, y1)), inv(frame(x0, y0, z0))); };
    G[h] = set(t, sub(J[h + 1], J[h])); place(h + 1); G[h + 1] = set(s, sub(J[h + 2], J[h + 1])); place(h + 2); G[h + 2] = foot; place(h + 3); G[h + 3] = mul(foot, rx(-(F.toe ?? 0)));
  }
  return { hip: p.hip, q: G.map((g, b) => { const a = PARENT[b]; return a < 0 ? mul(g, rest[b]) : mul(mul(inv(rest[a]), mul(inv(G[a]), g)), rest[b]); }) };
}

// ---- walking and running ---------------------------------------------------------------------------------
interface Step { /** Metres and seconds of two steps. */ L: number; T: number; hip?: number; bob?: number; sway?: number; width?: number; yaw?: number; list?: number; lean?: number; stoop?: number; arm?: number; elbow?: number; spread?: number; lift?: number; /** How high the heel comes up behind when running, against the usual. */ kick?: number; toes?: number; duty?: number; chest?: number; /** Arms doing something else. */ hold?: (f: number) => [Arm, Arm] }
const ANKLE = 0.095, BALL = 0.135, HEEL = 0.05;
/** The path of one foot, from the moment its heel lands. */
function tread(o: Step, f: number, front: number): Omit<Leg, 'at'> & { y: number; z: number } {
  const d = o.duty ?? 0.62, flat = front - o.L * f, lift = o.lift ?? 1, up = 50 * lift + 6; const land = (a: number): [number, number] => [-HEEL + HEEL * cos(a * RAD) - ANKLE * sin(a * RAD), ANKLE * cos(a * RAD) + HEEL * sin(a * RAD)], rise = (a: number): [number, number] => [BALL - BALL * cos(a * RAD) + 0.065 * sin(a * RAD), 0.03 + 0.065 * cos(a * RAD) + BALL * sin(a * RAD)];
  const hit = 17 * lift; if (f < 0.1) { const a = hit * (1 - ease(0, 0.1, f)), [z, y] = land(a); return { z: flat + z, y, pitch: a, toe: 0 }; } if (f < d * 0.62) return { z: flat, y: ANKLE, pitch: 0, toe: 0 };
  if (f < d) { const k = (f - d * 0.62) / (d * 0.38), a = up * k ** 1.7, [z, y] = rise(a); return { z: flat + z, y, pitch: -a, toe: a }; }
  const q = (f - d) / (1 - d), [z0, y0] = rise(up), [z1, y1] = land(hit), A = front - o.L * d + z0, B = front + z1, m = -o.L * (1 - d), h = q * q * (3 - 2 * q), z = A + (B - A) * h + (q * (1 - q) * (1 - q)) * m * 0.55 - q * q * (1 - q) * m * 0.12, y = along([y0, y0 + 0.022 * lift, 0.118 + 0.035 * lift, 0.104 + 0.014 * lift, 0.103 + 0.018 * lift, y1], q);
  return { z, y, pitch: along([-up, -up * 0.95, -up * 0.42, -2, hit * 0.75, hit], q), toe: up * max(0, 1 - q * 3.2) };
}
function walk(o: Step) {
  const { hip = 0.908, bob = 0.019, sway = 0.021, width = 0.075, yaw = 5.5, list = 3.6, lean = 2.5, stoop = 0, arm = 20, elbow = 17, spread = 8, toes = 8, chest = 1 } = o, front = o.L * 0.235;
  return (f: number): Pose => {
    const c = cos(TAU * f), s = sin(TAU * (f - 0.03)), l = tread(o, f, front), r = tread(o, (f + 0.5) % 1, front), beat = sin(TAU * 2 * f), swing = (k: number): Arm => { const v = -cos(TAU * (f - 0.025)) * k; return { s: arm * v * (v > 0 ? 0.95 : 1.1) + stoop * 0.5, a: spread + 1.5 * abs(v), t: 12, e: elbow + arm * 0.5 * max(0, v) + 3 * sin(TAU * f) * k, w: 6 - 5 * sin(TAU * (f - 0.08)) * k, p: 14 }; }, [L, R] = o.hold ? o.hold(f) : [swing(1), swing(-1)];
    return { hip: [sway * s, hip - bob * cos(TAU * 2 * (f - 0.02)), 0.006 * beat], pelvis: [2 + lean * 0.3, -yaw * c, -list * s], spine: [lean * 0.5 + stoop * 0.5, yaw * 0.8 * c, list * 0.75 * s], chest: [lean * 0.4 + stoop * 0.6 - 1.2 * chest + 0.6 * beat, yaw * 0.95 * c, list * 0.55 * s], head: [stoop * 0.35 + 1.2 * cos(TAU * 2 * f), yaw * 0.12 * c, -0.8 * s], L, R, l: { at: [width + (o.lift ?? 1) * 0.006, l.y, l.z], pitch: l.pitch, toe: l.toe, yaw: toes }, r: { at: [-width - (o.lift ?? 1) * 0.006, r.y, r.z], pitch: r.pitch, toe: r.toe, yaw: toes } };
  };
}
/** Both feet leave the ground; the heel comes up behind and the knee drives forward. */
function run(o: Step) {
  const { hip = 0.872, bob = 0.03, sway = 0.012, width = 0.05, yaw = 8, list = 4, lean = 8, arm = 38, elbow = 82, spread = 13, toes = 4, duty: d = 0.36, lift = 1, kick = 1 } = o, front = o.L * d * 0.4, up = (y: number) => ANKLE + (y - ANKLE) * kick;
  const foot = (f: number): Leg => {
    const flat = front - o.L * f, off = 58, y0 = 0.03 + 0.065 * cos(off * RAD) + BALL * sin(off * RAD), z0 = BALL - BALL * cos(off * RAD) + 0.065 * sin(off * RAD); if (f < d) { const k = f / d, a = off * ease(0.42, 1.06, k) ** 1.25, h = 7 * (1 - ease(0, 0.18, k)); return { at: [width, a > 0.1 ? 0.03 + 0.065 * cos(a * RAD) + BALL * sin(a * RAD) : ANKLE + h * 0.0008, flat + BALL - BALL * cos(a * RAD) + 0.065 * sin(a * RAD)], pitch: h - a, toe: a, yaw: toes }; }
    const q = (f - d) / (1 - d), a = front - o.L * d + z0, w = min(1, o.L / 3); return { at: [width + 0.012 * sin(PI * q), along([y0, up(mix(0.27, 0.42, w * lift)), up(mix(0.26, 0.47, w * lift)), up(mix(0.2, 0.33, w * lift)), up(0.17), ANKLE + 0.012], q), along([a, a - 0.03 - 0.1 * w, -0.17 - 0.03 * w, 0.17 + 0.06 * w, front + 0.12 * w, front], q)], pitch: along([-off, -78 * lift, -58 * lift, -16, 6, 7], q), toe: off * max(0, 1 - q * 4), yaw: toes };
  };
  return (f: number): Pose => {
    const c = cos(TAU * (f - 0.06)), s = sin(TAU * (f - 0.03)), l = foot(f), r = foot((f + 0.5) % 1), y = cos(TAU * 2 * (f - d / 2)), swing = (k: number): Arm => { const v = -cos(TAU * (f - 0.07)) * k; return { s: arm * v - 6, a: spread - 4 * v, t: 26 + 10 * v, e: elbow + 14 * v, w: 4, p: 20 }; }; r.at[0] *= -1; const [L, R] = o.hold ? o.hold(f) : [swing(1), swing(-1)];
    return { hip: [sway * s, hip - bob * y, 0.01 * sin(TAU * 2 * f)], pelvis: [5 + lean * 0.3, -yaw * c, -list * s], spine: [lean * 0.5, yaw * 1.0 * c, list * 0.7 * s], chest: [lean * 0.35 + 1.2 * y, yaw * 1.1 * c, list * 0.5 * s], head: [lean * 0.25 + 1.5 * y, yaw * 0.12 * c, 0], L, R, l, r };
  };
}

// ---- standing about ------------------------------------------------------------------------------------------
/** Weight on one leg and then on the other, breath, a glance here and there. `t` runs once through the whole clip. */
interface Wait { shift?: number; breaths?: number; look?: number; stoop?: number; width?: number; nod?: number; arms?: (t: number, breath: number, w: number) => [Arm, Arm]; bow?: number; feet?: number; from?: number }
const hang = (t: number, b: number, w: number): [Arm, Arm] => [{ s: 2 + 1.6 * sin(TAU * t + 1) - w, a: 8 + b * 0.8 + max(0, -w) * 2, t: 14, e: 15 + 3 * sin(TAU * t), w: 9, p: 16 }, { s: 1 + 1.6 * sin(TAU * t + 2.4) + w, a: 8 + b * 0.8 + max(0, w) * 2, t: 14, e: 16 + 3 * sin(TAU * t + 2), w: 9, p: 16 }];
/** A drink or a bite: the hand goes to the belt for it, brings it to the lips and tips it back. What it holds looks out past the thumb. */
const sip = (side: 1 | -1) => (t: number): Pose => {
  const u = ease(0, 0.13, t) * (1 - ease(0.87, 1, t)), v = ease(0.13, 0.37, t) * (1 - ease(0.66, 0.87, t)), k = ease(0.33, 0.46, t) * (1 - ease(0.58, 0.7, t)), q = (70 * u + 106 * v + 18 * k) * RAD, flip = (p: V): V => [p[0] * side, p[1], p[2]];
  // the thumb, the fingers square to it with the palm turned in, and from both the wrist that puts the neck of a flask at the lips
  const z = unit([-0.1 * v, sin(q), cos(q)]), x = unit(cross([1, 0, 0.25], z)), y = cross(z, x), lips: V = [0, 0.115, 0.15], at = lips.map((m, i) => mix(mix([0.25, -0.5, 0.07][i], [0.2, -0.45, 0.12][i], u), m - z[i] * 0.078 - x[i] * 0.065 + y[i] * 0.036, v)) as V;
  const busy: Arm = { at: flip(at), out: flip([1, mix(-0.5, -0.8, v), mix(-0.5, 0.2, v)]), thumb: flip(z), aim: flip(by(x, u)), w: 6 * (1 - u) }, idle = hang(0, 0, 0)[side > 0 ? 1 : 0]; return wait({ shift: 0, look: 0, bow: -6 * k, arms: () => (side > 0 ? [busy, idle] : [idle, busy]) })(0);
};
function wait(o: Wait = {}) {
  const { shift = 1, breaths = 2, look = 1, stoop = 0, width = 0.105, nod = 0, bow = 0, feet = 0.03, from = 0 } = o;
  return (t0: number): Pose => {
    const t = t0 + from, w = Math.tanh(2.4 * sin(TAU * t)) * shift, b = sin(TAU * breaths * t), x = 0.034 * w, L = -w * 3.4, [aL, aR] = (o.arms ?? hang)(t, b, w), y = 9 * look * sin(TAU * t + 0.7) * (0.6 + 0.4 * sin(TAU * 2 * t)) + 5 * look * sin(TAU * 3 * t + 2);
    return { hip: [x, 0.9275 - 0.007 * abs(w) - stoop * 0.0009 - bow * 0.0012, -0.012 - bow * 0.0016], pelvis: [1.5 + bow * 0.4, 3 * w, L], spine: [1 + stoop * 0.5 + bow * 0.35 - b * 0.35, -1.5 * w, -L * 0.7], chest: [stoop * 0.55 + bow * 0.35 - b * 0.95, y * 0.12 - 1.2 * w, -L * 0.55], head: [stoop * 0.2 + bow * 0.7 + 1.5 * sin(TAU * t + 2) + nod * max(0, sin(TAU * 4 * t)) * (0.5 + 0.5 * sin(TAU * t)), y, 1.4 * sin(TAU * t + 0.4)], L: aL, R: aR, l: { at: [width, ANKLE, feet * 0.5], yaw: 11 }, r: { at: [-width, ANKLE, -feet], yaw: 13 } };
  };
}

// ---- sitting, lying and working ----------------------------------------------------------------------------------
/** On a seat whose top is `h` over the floor; the hips are over the origin. */
const seated = (o: { h?: number; arms: (t: number, b: number) => [Arm, Arm]; bow?: number; look?: number; nod?: number; feet?: number }) => (t: number): Pose => { const b = sin(TAU * 2 * t), h = o.h ?? 0.44, y = 11 * (o.look ?? 1) * sin(TAU * t + 0.9) + 5 * (o.look ?? 1) * sin(TAU * 3 * t), k = o.bow ?? 6, [L, R] = o.arms(t, b); return { hip: [0.006 * sin(TAU * t), h + 0.092, 0], pelvis: [-9 + k * 0.4, 1.5 * sin(TAU * t), 0], spine: [6 + k * 0.45 - b * 0.4, 0, 0], chest: [5 + k * 0.5 - b, y * 0.14, 0], head: [2 + k * 0.45 + 2 * sin(TAU * t + 1) + (o.nod ?? 0) * max(0, sin(TAU * 5 * t)), y, 1.5 * sin(TAU * t)], L, R, l: { at: [0.13, ANKLE, 0.43 + (o.feet ?? 0)], yaw: 10 }, r: { at: [-0.12, ANKLE, 0.37], yaw: 14 }, knees: 4 }; };
/** The right hand goes to the table and to the mouth; the left stays on the table. */
const supper = (n: number, drink = false) => (t: number, b: number): [Arm, Arm] => { const u = ease(0.12, 0.34, (t * n) % 1) * (1 - ease(0.55, 0.8, (t * n) % 1)); return [{ at: [0.13, -0.235 + b * 0.002, 0.33], out: [1, -0.6, -0.2], p: 40, w: 0 }, { at: [mix(-0.13, -0.035, u), mix(-0.225, drink ? 0.085 : 0.05, u), mix(0.36, drink ? 0.185 : 0.165, u)], out: [-1, -0.55, 0], p: mix(40, drink ? -10 : -30, u), w: mix(0, drink ? -20 : 25, u) }]; };
const lying = (side: number) => (t: number): Pose => { const b = sin(TAU * 2 * t); // hips over the origin, head towards -Z once the pelvis is tipped back
  return { hip: [0, 0.115, 0], pelvis: [-90, side * 24, 0], spine: [6 - b * 0.7, side * 8, 0], chest: [7 - b * 1.3, 0, 0], head: [-74, side * 46, 0], L: { s: 26, a: 16, t: 40, e: 70, p: 10 }, R: { s: 22, a: 12, t: 46, e: 82, p: 10 }, l: { at: [0.1 + side * 0.05, 0.12, 0.74], pitch: 62, yaw: 16 }, r: { at: [-0.06, 0.1, 0.8], pitch: 60, yaw: 10 }, knees: 8 }; };
/** Both hands at a bench, a trough or an oven, `y` below the shoulders. */
const bench = (y: number, f: (t: number) => [V, V], bow = 16, tip = 0) => wait({ shift: 0.45, look: 0.25, bow, arms: (t) => { const [a, c] = f(t); return [{ at: [0.12 + a[0], y + a[1], 0.33 + a[2]], out: [1, -0.4, -0.3], p: 40, w: 4 }, { at: [-0.12 + c[0], y + c[1], 0.33 + c[2]], out: [-1, -0.4, -0.3], p: tip ? 0 : 40, w: 4, d: tip }]; } });
/** On both knees: bowed, or with the face up and one hand out to whoever listens. */
const kneeling = (plead = false) => (t: number): Pose => { const b = sin(TAU * 2 * t), u = plead ? max(0, sin(TAU * 2 * t)) ** 1.4 : 0; return { hip: [0, 0.5, -0.06], pelvis: [6, 0, 0], spine: [(plead ? 4 : 8) - b * 0.4, 0, 0], chest: [(plead ? 2 : 8) - b, u * 5, 0], head: [(plead ? 0 : 30) + 2 * sin(TAU * t) + (plead ? 4 * max(0, sin(TAU * 5 * t)) : 0), 3 * sin(TAU * t), 0], L: { at: [0.03, -0.2 + b * 0.003, 0.22], out: [1, -0.8, 0], p: 60, w: 6 }, R: { at: [mix(-0.03, -0.18, u), mix(-0.2, -0.1, u) + b * 0.003, mix(0.22, 0.34, u)], out: [-1, -0.8, 0], p: mix(60, -30, u), w: mix(6, -10, u) }, l: { at: [0.11, 0.18, -0.41], pitch: -70, toe: 62, yaw: 4 }, r: { at: [-0.11, 0.18, -0.41], pitch: -70, toe: 62, yaw: 4 }, knees: 3 }; };
/** Two hands on a long handle. */
const broom = (t: number): [Arm, Arm] => { const s = sin(TAU * 4 * t); return [{ at: [0.09 + 0.09 * s, -0.36 + 0.02 * s, 0.3 - 0.02 * s], out: [1, -0.5, -0.3], p: 10, w: 0 }, { at: [-0.06 + 0.035 * s, -0.13, 0.27], out: [-1, -0.3, -0.2], p: 10, w: 0, d: -14 }]; };
/** Side on to the mark: the bow comes up, `d` tells how far the string is drawn, `l` how far the hand has flown back once it lets go and `q` how far it goes to the hip for another arrow. */
const archer = (up: number, d: number, l: number, q: number, b: number): Pose => {
  const turn = mix(-46, -52, up), chest = mix(-6, -20, d) - 2 * l, k = 1 - d, three = (a: V, z: V, t: number): V => [mix(a[0], z[0], t), mix(a[1], z[1], t), mix(a[2], z[2], t)];
  const bow = three([0.17, 1.06, 0.37], three([0.02, 1.515 + b * 0.002, 0.56], [-0.01, 1.538 + b * 0.0015, 0.712 + l * 0.008], d), up), string = three([-0.07, 1.555, 0.34], [-0.1, 1.587 + b * 0.001, 0.02], d), hand = three(three([-0.05, 1.03, 0.27], three(string, [-0.2, 1.57, -0.1], l), up), [-0.235, 1.12, -0.1], q);
  return { hip: [0, 0.915, 0], pelvis: [2, turn, 0], spine: [2 - 3 * d, -12, 0], chest: [mix(5, -2, up) - b * 0.6, chest, 0], head: [mix(5, 1, up) + 5 * q, mix(-3, -7, up) - 16 * q, 3 * d],
    L: { to: bow, out: [mix(0.8, 0.25, up), -1, mix(-0.3, 0.1, up)], thumb: [mix(-0.5, 0, up), mix(0.8, 1, up), mix(0.5, 0, up)], aim: [0, 0, up], w: 4 * k * (1 - up) }, R: { to: hand, out: [-0.6 - q, mix(-0.7, 0.3, up), -1], thumb: [mix(-0.3, 0, up), 1, 0], aim: [0, 0, up * (1 - q)], w: 6 * (1 - up) },
    l: { at: [0.045, ANKLE, 0.19], yaw: -34 }, r: { at: [-0.05, ANKLE, -0.2], yaw: 78 } };
};
/** On the way somewhere with an arrow on the string: the bow low and across, for the arms only. */
const carry = (b: number): Pose => ({ hip: [0, 0.925, 0], pelvis: [2, 0, 0], spine: [3, -3, 0], chest: [4 - b * 0.6, -6, 0], head: [2, 7, 0], L: { to: [0.19, 1.07, 0.34], out: [0.8, -1, -0.3], thumb: [-0.5, 0.8, 0.5], w: 4 }, R: { to: [-0.03, 1.035, 0.26], out: [-0.8, -0.8, -0.8], thumb: [-0.3, 1, 0], w: 6 }, l: { at: [0.1, ANKLE, 0.03], yaw: -8 }, r: { at: [-0.1, ANKLE, -0.03], yaw: 8 } });
/** Moments of a shot, as shares of the whole: the bow is up, the string is home at the cheek, and it goes. */ export const SHOT = { up: 0.2, home: 0.44, loose: 0.55 };
const strike = (t: number, n: number) => { const u = (t * n) % 1; return u < 0.55 ? ease(0, 0.5, u) : 1 - ease(0.55, 0.68, u) * 1.06 + ease(0.68, 0.9, u) * 0.06; };

/** One movement: its length in seconds, how many frames are worth keeping, and the pose at any moment from 0 to 1. */
export interface Move { name: string; dur: number; n: number; loop: boolean; f: (t: number) => Pose }
type Entry = [name: string, seconds: number, frames: number, f: (t: number) => Pose, once?: boolean];
/** Straps of a load on the back; something held against the chest; a long skirt gathered in both hands, clear of the feet. */
const straps = (): [Arm, Arm] => [{ at: [0.105, -0.115, 0.17], out: [0.9, -1, -0.1], p: 0, w: 16 }, { at: [-0.105, -0.115, 0.17], out: [-0.9, -1, -0.1], p: 0, w: 16 }], load = (): [Arm, Arm] => [{ at: [0.15, -0.3, 0.27], out: [1, -0.7, -0.5], p: -50, w: -6 }, { at: [-0.15, -0.3, 0.27], out: [-1, -0.7, -0.5], p: -50, w: -6 }], gather = (f: number): [Arm, Arm] => { const s = 0.022 * cos(TAU * f), b = 0.01 * cos(TAU * 2 * f); return [{ at: [0.2, -0.41 + b, 0.19 - s], out: [1, -0.2, -0.9], p: 24, w: 6 }, { at: [-0.2, -0.41 + b, 0.19 + s], out: [-1, -0.2, -0.9], p: 24, w: 6 }]; };
const G_WALK: Record<string, Step> = {
  Shift: { L: 0.2, T: 0.98, hip: 0.924, bob: 0.005, sway: 0.019, width: 0.088, yaw: 1.5, list: 1.6, lean: 1, arm: 3, elbow: 15, lift: 0.36, toes: 10 },
  Walk: { L: 1.42, T: 1.06 }, WalkF: { L: 1.3, T: 0.98, width: 0.055, yaw: 7.5, list: 5, arm: 17, spread: 10, bob: 0.017, toes: 5, elbow: 20 }, Stroll: { L: 1.04, T: 1.2, hip: 0.918, bob: 0.013, arm: 12, yaw: 4, lift: 0.82, elbow: 14 }, StrollF: { L: 0.98, T: 1.14, hip: 0.918, bob: 0.012, width: 0.058, yaw: 6, list: 4.6, arm: 11, spread: 9, lift: 0.8, toes: 5 },
  Old: { L: 0.72, T: 1.2, hip: 0.892, bob: 0.009, width: 0.1, sway: 0.03, yaw: 3, list: 3, stoop: 17, arm: 7, elbow: 32, lift: 0.5, toes: 15 }, Skip: { L: 1.5, T: 0.82, hip: 0.9, bob: 0.03, arm: 30, elbow: 30, spread: 14, yaw: 8, lift: 1.12, lean: 4 }, March: { L: 1.46, T: 1.08, width: 0.085, arm: 23, elbow: 22, spread: 11, lean: 1, chest: 2.4, yaw: 5, sway: 0.024 },
  Haul: { L: 1.12, T: 1.12, hip: 0.893, lean: 13, stoop: 5, width: 0.095, bob: 0.013, lift: 0.85, hold: straps }, Carry: { L: 1.12, T: 1.08, hip: 0.902, lean: -3, width: 0.09, bob: 0.012, lift: 0.85, hold: load },
};
const G_RUN: Record<string, Step> = { Jog: { L: 2.02, T: 0.74, duty: 0.42, bob: 0.027, arm: 28, elbow: 74, lean: 5, hip: 0.884, lift: 0.7 }, Scurry: { L: 1.72, T: 0.52, duty: 0.44, bob: 0.017, lean: 7, hip: 0.89, lift: 0.5, kick: 0.45, yaw: 6, hold: gather }, Run: { L: 3.02, T: 0.655 }, Sprint: { L: 3.7, T: 0.57, duty: 0.31, arm: 42, lean: 13, yaw: 10, bob: 0.032 } };
const BACK: Step = { ...G_WALK.Stroll, lean: -2, arm: 9 }, RETREAT: Step = { ...G_RUN.Jog, L: 1.55, lean: -4, arm: 14 }, ALL = Object.entries({ ...G_WALK, ...G_RUN, Back: BACK, Retreat: RETREAT });
/** Metres covered by two steps of each gait, and metres a second at its own pace, for someone of ordinary height. */
export const STRIDE: Record<string, number> = Object.fromEntries(ALL.map(([k, o]) => [k, o.L])), PACE: Record<string, number> = Object.fromEntries(ALL.map(([k, o]) => [k, o.L / o.T]));

/** How the left foot treads: the share of the stride at which it comes down and for which it stays, metres to the side of the hips and ahead of them where it does, and metres of ground a stride covers, negative going backwards. */
export interface Tread { at: number; duty: number; wide: number; front: number; span: number }
const mark = (o: Step, runs: boolean, back: boolean): Tread => { const duty = o.duty ?? (runs ? 0.36 : 0.62), front = o.L * (runs ? duty * 0.4 : 0.235); return { at: back ? 1 - duty : 0, duty, wide: runs ? (o.width ?? 0.05) : (o.width ?? 0.075) + (o.lift ?? 1) * 0.006, front: back ? front - o.L * duty : front, span: back ? -o.L : o.L }; };
export const TREAD: Record<string, Tread> = Object.fromEntries([...Object.entries(G_WALK).map(([k, o]) => [k, mark(o, false, false)]), ...Object.entries(G_RUN).map(([k, o]) => [k, mark(o, true, false)]), ['Back', mark(BACK, false, true)], ['Retreat', mark(RETREAT, true, true)]]);

const LIST: Entry[] = [
  ...Object.entries(G_WALK).map(([k, o]): Entry => [k, o.T, 32, walk(o)]), ...Object.entries(G_RUN).map(([k, o]): Entry => [k, o.T, 26, run(o)]), ['Back', BACK.T, 32, (t) => walk(BACK)((1 - t) % 1)], ['Retreat', RETREAT.T, 26, (t) => run(RETREAT)((1 - t) % 1)],
  ['SitEat', 6, 72, seated({ arms: supper(2), bow: 13, look: 0.35 })], ['SitDrink', 9, 80, seated({ arms: supper(1, true), bow: 8 })], ['Lie', 8, 40, lying(1)], ['Kneel', 8, 40, kneeling()], ['KneelTalk', 6, 100, kneeling(true)],
  ['Knead', 3, 60, bench(-0.33, (t) => { const s = sin(TAU * 2 * t); return [[-0.02, -0.02 * max(0, s), 0.07 * s], [0.02, -0.02 * max(0, s), 0.07 * s]]; }, 22)], ['Stir', 3.2, 60, bench(-0.25, (t) => [[0.06, -0.03, -0.02], [0.1 + 0.055 * cos(TAU * 2 * t), 0.02, 0.05 * sin(TAU * 2 * t)]], 14, -26)], ['Tinker', 5, 90, bench(-0.27, (t) => { const k = max(0, sin(TAU * 5 * t)); return [[-0.05, 0, -0.02], [0.05 + 0.02 * sin(TAU * 3 * t), 0.02 + 0.045 * k, -0.02 + 0.02 * k]]; }, 20)], ['Warm', 6, 90, bench(-0.16, (t) => { const s = 0.018 * sin(TAU * 4 * t); return [[-0.045 + s, 0, 0.05], [0.045 - s, 0.01, 0.05]]; }, 8)],
  ['Hammer', 2.6, 78, (t) => { const u = strike(t, 2); return wait({ shift: 0.2, look: 0.1, bow: 19 - 7 * u, arms: () => [{ at: [0.05, -0.3, 0.36], out: [1, -0.5, -0.2], p: 30, w: 0 }, { at: [mix(-0.04, -0.2, u), mix(-0.3, 0.12, u), mix(0.42, 0.16, u)], out: [-1, -0.35, -0.3], p: 0, w: mix(-4, -16, u), d: mix(48, 12, u) }] })(0); }],
  // a pick swung with both hands over the shoulder, and a sword against a post
  ['Pick', 3.6, 100, (t) => { const u = strike(t, 2); return wait({ shift: 0.15, look: 0.08, bow: 25 - 31 * u, width: 0.15, arms: () => [{ at: [mix(0.0, -0.03, u), mix(-0.13, 0.25, u), mix(0.3, 0.27, u)], out: [1, -0.5, -0.2], p: 10, w: 0 }, { at: [mix(-0.06, -0.12, u), mix(-0.22, 0.38, u), mix(0.48, 0.1, u)], out: [-1, -0.35, -0.1], p: 0, w: 0, d: mix(82, 14, u) }] })(0); }], ['Strike', 3.4, 96, (t) => { const u = strike(t, 2); return wait({ shift: 0.35, look: 0.08, bow: 13 - 12 * u, width: 0.14, arms: () => [{ at: [0.14, -0.14, 0.27], out: [1, -0.8, -0.2], p: 20, w: 0 }, { at: [mix(-0.05, -0.27, u), mix(-0.1, 0.27, u), mix(0.46, 0.02, u)], out: [-1, -0.3, -0.2], p: 0, w: 0, d: mix(56, -8, u) }] })(0); }], ['Sweep', 4, 96, wait({ arms: broom, look: 0.2, bow: 11, shift: 0.7 })], ['Bear', 7, 48, wait({ arms: load, look: 0.7, shift: 0.5 })],
  ['Wave', 1.9, 44, (t) => { const u = ease(0, 0.22, t) * (1 - ease(0.78, 1, t)), h = hang(0, 0, 0); return wait({ shift: 0, look: 0, arms: () => [h[0], { s: mix(1, 62, u), a: mix(8, 44, u), t: mix(14, -40, u), e: mix(16, 92 + 13 * sin(TAU * 3.5 * t), u), w: mix(9, -6, u), p: mix(16, 60, u) }] })(0); }, true], ['Point', 2, 44, (t) => { const u = ease(0, 0.25, t) * (1 - ease(0.72, 1, t)), h = hang(0, 0, 0); return wait({ shift: 0, look: 0, arms: () => [h[0], { s: mix(1, 80, u), a: mix(8, 20, u), t: mix(14, 0, u), e: mix(16, 9, u), w: mix(9, 0, u), p: 20 }] })(0); }, true], 
  // clapping, and a fist shaken in the air
  ['Clap', 2.4, 100, (t) => { const u = ease(0, 0.16, t) * (1 - ease(0.84, 1, t)), k = Math.abs(sin(Math.PI * 7 * t)) ** 0.8, x = mix(0.25, 0.026 + 0.08 * k, u), y = mix(-0.5, -0.1 + 0.012 * k, u), z = mix(0.07, 0.31, u); return wait({ shift: 0, look: 0, bow: 3 * u, arms: () => [{ at: [x, y - 0.012 * u, z], out: [1, -0.7, -0.2], p: mix(16, -48, u), w: mix(9, -4, u) }, { at: [-x, y + 0.012 * u, z], out: [-1, -0.7, -0.2], p: mix(16, 6, u), w: mix(9, -4, u) }] })(0); }, true],
  ['Hurrah', 2.2, 72, (t) => { const u = ease(0, 0.16, t) * (1 - ease(0.82, 1, t)), k = sin(TAU * 3 * t); return wait({ shift: 0, look: 0, bow: -4 * u, arms: () => [{ s: mix(2, 24, u), a: mix(8, 14, u), t: 14, e: mix(15, 84 + 8 * k, u), w: mix(9, 4, u), p: mix(16, 0, u) }, { s: mix(1, 148 + 9 * k, u), a: mix(8, 15, u), t: mix(14, 0, u), e: mix(16, 36 - 20 * k, u), w: mix(9, 0, u), p: mix(16, 10, u) }] })(0); }, true],
  ['BowReady', 5, 50, (t) => archer(0, 0, 0, 0, sin(TAU * t))], ['BowCarry', 4, 24, (t) => carry(sin(TAU * t))], ['BowShoot', 2, 80, (t) => archer(ease(0, SHOT.up, t) * (1 - ease(0.7, 0.96, t)), ease(SHOT.up - 0.02, SHOT.home, t) * (1 - ease(0.7, 0.9, t)), ease(SHOT.loose, SHOT.loose + 0.035, t) * (1 - ease(0.66, 0.86, t)), ease(0.6, 0.74, t) * (1 - ease(0.78, 0.92, t)), sin(TAU * 1.5 * t)), true],
  ['Bow', 1.8, 40, (t) => { const u = ease(0, 0.4, t) * (1 - ease(0.55, 1, t)); return wait({ shift: 0, look: 0, bow: 26 * u })(0); }, true], ['Reach', 1.7, 40, (t) => { const u = ease(0, 0.35, t) * (1 - ease(0.65, 1, t)); return wait({ shift: 0, look: 0, bow: 20 * u, arms: () => { const h = hang(0, 0, 0); return [h[0], { s: mix(1, 62, u), a: mix(8, 10, u), t: mix(14, 6, u), e: mix(16, 24, u), w: mix(9, 14, u), p: mix(16, 24, u) }]; } })(0); }, true],
  // the same with the left hand, for whoever leans on something with the other: seeing to a thing in front, and a drink
  ['Handle', 1.7, 40, (t) => { const u = ease(0, 0.35, t) * (1 - ease(0.65, 1, t)), k = sin(TAU * 2 * t) * u; return wait({ shift: 0, look: 0, bow: 15 * u, arms: () => [{ s: mix(2, 52, u), a: mix(8, 8, u), t: mix(14, 14, u), e: mix(15, 30 + 7 * k, u), w: mix(9, 14, u), p: mix(16, 26 + 16 * k, u) }, hang(0, 0, 0)[1]] })(0); }, true],
  ['Sip', 1.9, 56, sip(1), true], ['Quaff', 1.9, 56, sip(-1), true],
];
export const MOVES: readonly Move[] = LIST.map(([name, dur, n, f, once]) => ({ name, dur, n: n + 1, loop: !once, f }));
/** Writes a movement as frames of joint turns from `start` on, just as those that came with the rig. */
export function write(m: Move, restQ: ArrayLike<number>, pos: Float32Array, quat: Float32Array, start: number) {
  const rest: Q[] = PARENT.map((_, b) => [restQ[b * 4], restQ[b * 4 + 1], restQ[b * 4 + 2], restQ[b * 4 + 3]]), n = m.n - 1;
  for (let i = 0; i <= n; i++) { const r = pose(m.f(m.loop ? (i % n) / n : i / n), rest); pos.set(r.hip, (start + i) * 3); for (let b = 0; b < r.q.length; b++) quat.set(r.q[b], ((start + i) * PARENT.length + b) * 4); }
}
