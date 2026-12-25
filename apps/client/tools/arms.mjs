// The left arm of each hero as its owner sees it, a palm away from the eyes: the same clothes as the body, sculpted
// three times finer, with a bone in every finger. The right one is its mirror image.
// Arms lie along +X with the back of the hand up; the hand rests half open and closes as it is asked to.
import { Model, cap, ell, box, disp, worn, furry, cut, noise, smooth, clamp, mix } from './sdf.mjs';
import { arm, forearm, sleeve, crest, SKIN, HIDE } from './bodies.mjs';

const cloth = 0, leather = 1, metal = 2, fur = 3, skin = 4, mail = 6, glow = 8;
const len2 = Math.hypot, X0 = 0.36, unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Bones of a view arm, by their place in a row of the bone texture: three for each finger, from the little one to the thumb. */
export const ARM_BONES = ['t0', 't1', 't2', '', 'upperarmL', 'lowerarmL', 'handL', 'slotL', '', '', '', '', 'l0', 'l1', 'l2', 'r0', 'r1', 'r2', 'm0', 'm1', 'm2', 'i0', 'i1', 'i2'];

// ---- the hand --------------------------------------------------------------------------------------------
/** Knuckle, two joints and tip of every finger, little one first, half open; the thumb stands apart. */
const FINGERS = [['l', -0.034, 0.8, 0.0096, 0.16], ['r', -0.0116, 0.96, 0.0106, 0.05], ['m', 0.0112, 1.03, 0.0111, 0], ['i', 0.0332, 0.95, 0.0108, -0.07]].map(([id, z, s, r, more], i) => { let q = [0.8115 - Math.abs(z - 0.006) * 0.1, 1.4775 - Math.abs(z - 0.006) * 0.12, z]; const p = [q]; for (const [L, a] of [[0.044, -0.36], [0.028, -0.86], [0.022, -1.24]]) { q = [q[0] + Math.cos(a - more) * L * s, q[1] + Math.sin(a - more) * L * s, q[2] + (i - 1.5) * 0.0011]; p.push(q.map((v) => +v.toFixed(5))); } return { id, z, r: [r * 1.02, r * 0.97, r * 0.9, r * 0.8], p }; });
const THUMB = { id: 't', z: 0.045, r: [0.015, 0.0129, 0.0115, 0.0095], p: [[0.742, 1.4595, 0.0265], [0.7685, 1.4425, 0.048], [0.7985, 1.4305, 0.0605], [0.8255, 1.4235, 0.063]] };
/** Joints of the hand at rest, for whoever has to move them. */
export const HAND = [...FINGERS, THUMB].map((f) => f.p);
/** The side of a bone of a finger that looks away from the palm. */
const outer = (f, i) => { const d = unit(sub(f.p[i + 1], f.p[i])), n = f.id === 't' ? [0.05, 0.5, 0.86] : [0, 1, 0], k = dot(n, d); return unit(n.map((v, q) => v - d[q] * k)); };
/** Which bones a point of the hand follows. */
const follow = (x, y, z) => {
  const w = {}, e = smooth(0.42, 0.51, x), h = smooth(0.702, 0.766, x); if (x < 0.735) return { upperarmL: 1 - e, lowerarmL: e * (1 - h), handL: e * h };
  let best = 9, at = 0, who = null; for (const f of [...FINGERS, THUMB]) for (let j = 0; j < 3; j++) { const a = f.p[j], v = sub(f.p[j + 1], a), L2 = dot(v, v), q = [x - a[0], y - a[1], z - a[2]], t = dot(q, v) / L2, c = clamp(t, 0, 1), d = Math.hypot(q[0] - v[0] * c, q[1] - v[1] * c, q[2] - v[2] * c) - f.r[j] * 0.9; if (d < best) { best = d; at = j + (j ? c : Math.min(t, 1)); who = f; } }
  let free = who.id === 't' ? smooth(-0.05, 0.42, at) * smooth(0.012, 0.0015, best) : smooth(-0.3, 0.22, at); const j = Math.min(2, Math.max(0, Math.floor(at))), k = at - j;
  let a = 1, next = null; if (k < 0.2 && j > 0) { a = 0.5 + k * 2.5; next = j - 1; } else if (k > 0.8 && j < 2) { a = 0.5 + (1 - k) * 2.5; next = j + 1; }
  w[who.id + j] = free * a; if (next !== null) w[who.id + next] = free * (1 - a); w.handL = (1 - free) * h; w.lowerarmL = (1 - free) * (1 - h); return w;
};
const along = { skin: follow }, /** A cuff gives way: its mouth stays round the forearm however the hand bends. */ yields = { skin: (x) => { const h = smooth(0.643, 0.748, x); return { lowerarmL: 1 - h, handL: h }; } }, end = (m, fine = 2.4) => { m.fine = fine; m.bend ??= (x) => smooth(0.42, 0.51, x) + smooth(0.702, 0.766, x); for (const g of m.groups) for (const p of g.parts) p.side = 1; return m; }, from = (x0) => (p) => cut(p, (x) => x0 - x);
/** Flesh of a hand: long bones fanned out from the wrist, the pads of the palm, fingers and thumb. */
function flesh(g = 0, palm = false) {
  const p = [cap([0.7, 1.4705, 0.0095], [0.752, 1.4705, 0.011], 0.0218 + g, 0.0216 + g), cap([0.7, 1.4705, -0.0095], [0.752, 1.4705, -0.012], 0.0212 + g, 0.0212 + g)];
  for (const f of FINGERS) { const k = f.p[0]; p.push(cap([0.747, 1.4725, f.z * 0.6], k, 0.0142 + g, f.r[0] + 0.0013 + g), ell([k[0] + 0.001, k[1] + 0.0005, k[2]], [f.r[0] + 0.0028 + g, f.r[0] + 0.0022 + g, f.r[0] + 0.0006 + g])); }
  p.push(ell([0.7585, 1.4535, 0.0225], [0.03 + g, 0.0165 + g, 0.0185 + g]), ell([0.764, 1.4565, -0.0245], [0.036 + g, 0.0132 + g, 0.0145 + g]), ell([0.789, 1.4615, 0.0], [0.017 + g, 0.0092 + g, 0.041 + g]), ell([0.779, 1.4555, 0.0385], [0.0175 + g, 0.0115 + g, 0.0115 + g])); if (palm) return p;
  for (const f of [...FINGERS, THUMB]) for (let i = 0; i < 3; i++) { const a = f.p[i], b = f.p[i + 1]; p.push(cap(a, b, f.r[i] + g, f.r[i + 1] + g)); if (i) p.push(ell(a, [f.r[i] + 0.0009 + g, f.r[i] + 0.0009 + g, f.r[i] * 0.98 + g])); }
  return p;
}
/** Where a point is along the back of the hand: how far from the bone that leads to its finger. */
const spoke = (x, z) => { const t = clamp((x - 0.747) / 0.062, 0, 1); let d = 9; for (const f of FINGERS) d = Math.min(d, Math.abs(z - mix(f.z * 0.6, f.z, t))); return d; };
/** Creases where skin and gloves fold: across the joints, round the wrist and at the root of the thumb. */
const joints = (x, y, z) => { let v = 0; for (const f of FINGERS) { if (Math.abs(z - f.z) > 0.0125) continue; for (let i = 1; i < 3; i++) { const k = f.p[i], d = len2(x - k[0], y - k[1]); if (d < 0.02) v += Math.cos(d * 900) * 0.42 * smooth(0.02, 0.008, d); } } const w = smooth(0.012, 0, Math.abs(x - 0.735)); return v + crest(x * 70, y * 34, z * 34) * (0.25 + 1.4 * w) + crest(x * 26 + 4, y * 22, z * 22) * 0.5; };
const thread = (s) => Math.abs(((s * 230 + 40) % 1) - 0.5) < 0.34;

// ---- plates ---------------------------------------------------------------------------------------------------
/** Overlapping lames over the outer side of a bone of a finger: `n` of them, each with its lip. */
const lames = (f, i, n, out = 0.0034) => { const a = f.p[i], b = f.p[i + 1], ra = f.r[i], rb = f.r[i + 1], v = sub(b, a), L2 = dot(v, v), L = Math.sqrt(L2), N = outer(f, i); return { bone: f.id + i, f: (x, y, z) => { const q = [x - a[0], y - a[1], z - a[2]], t = dot(q, v) / L2, c = clamp(t, 0, 1), d = Math.hypot(q[0] - v[0] * c, q[1] - v[1] * c, q[2] - v[2] * c), s = t * n, lip = s - Math.floor(s); return Math.max(d - mix(ra, rb, c) - out - (lip > 0.7 && t > 0 && t < 1 ? 0.0015 : 0), -t * L - 0.002, (t - 1) * L - 0.001, -0.001 - dot(q, N)) * 0.8; }, c: a.map((q, k) => (q + b[k]) / 2), R: L / 2 + ra + out + 0.004 }; };
/** A round plate over a joint, so that nothing shows when it bends. */
const cop = (f, i, out = 0.0043) => { const c = f.p[i], r = f.r[i] + out, N = unit(outer(f, i - 1).map((v, k) => v + outer(f, i)[k])); return { ...cut(ell(c, [r, r, r * 0.96]), (x, y, z) => -0.002 - dot([x - c[0], y - c[1], z - c[2]], N)), bone: f.id + (i - 1) }; };
/** A ring round the arm at `x`, oval as it is. */
const hoop = (x, ry, rz, r, y0 = 1.47) => ({ f: (px, y, z) => { const a = Math.atan2((y - y0) / ry, z / rz), cy = Math.sin(a) * ry, cz = Math.cos(a) * rz; return Math.hypot(px - x, y - y0 - cy, z - cz) - r; }, c: [x, y0, 0], R: Math.max(ry, rz) + r });
/** A sleeve of metal or hide between two stations, oval, `t` thick (0: solid). */
const tube = (x0, x1, [ay, az], [by, bz], t = 0, y0 = 1.47) => ({ f: (x, y, z) => { const k = clamp((x - x0) / (x1 - x0), 0, 1), s = smooth(0, 1, k) * 0.35 + k * 0.65, ry = mix(ay, by, s), rz = mix(az, bz, s), q = Math.hypot((y - y0) / ry, z / rz), d = (q - 1) * Math.min(ry, rz); return Math.max(t ? Math.abs(d) - t : d, x0 - x, x - x1) * 0.92; }, c: [(x0 + x1) / 2, y0, 0], R: Math.hypot((x1 - x0) / 2, Math.max(ay, az, by, bz)) + t + 0.002 });

export function guardianArm() {
  const m = Object.assign(new Model(), { bend: (x) => smooth(0.42, 0.51, x) + smooth(0.643, 0.748, x) }), steel = (x, y, z) => { const n = 1 + 0.1 * noise(x * 40, y * 40, z * 40); return [0.4 * n, 0.41 * n, 0.43 * n]; }, brass = [0.52, 0.37, 0.17], hide = [0.085, 0.058, 0.038];
  // mail over the elbow, a quilted sleeve under the plates
  m.add({ mat: mail, k: 0.03, col: [0.21, 0.21, 0.225], ...along }, worn(arm(0.008).concat(forearm(0.006)).map((p) => cut(p, (x) => Math.max(X0 - x, x - 0.528))), 0.003, sleeve));
  m.add({ mat: leather, col: [0.12, 0.078, 0.046], skin: (x, y, z) => (x < 0.62 ? follow(x, y, z) : yields.skin(x)) }, tube(0.5, 0.73, [0.047, 0.049], [0.0275, 0.032]));
  // vambrace: two shells hinged on one side and strapped on the other, a ridge down the back
  const R = (x, a, b) => mix(a, b, (x - 0.53) / 0.182), ridge = (x, y, z) => { const a = Math.atan2(z, y - 1.47); return Math.max(0, 1 - Math.abs(a) * 7) * 1.5 + 0.55 * Math.max(0, Math.cos(a * 9)) ** 5 * smooth(1.25, 0.7, Math.abs(a)) * smooth(0.545, 0.58, x) * smooth(0.7, 0.66, x); };
  m.add({ mat: metal, bone: 'lowerarm', col: steel }, cut(disp(tube(0.53, 0.712, [0.0535, 0.0545], [0.0345, 0.0385]), 0.0024, ridge), (x, y) => Math.max(x - 0.64, 0.0009 - Math.abs(y - 1.466))));
  m.add({ mat: metal, bone: 'lowerarm', k: 0.003, col: steel }, hoop(0.5335, 0.0545, 0.0555, 0.0042), hoop(0.5425, 0.0546, 0.0556, 0.0026));
  m.add({ mat: metal, bone: 'lowerarm', col: brass, k: 0.002 }, ...[0.565, 0.615].flatMap((x) => { const r = R(x, 0.0545, 0.0405); return [box([x, 1.4665, r + 0.0005], [0.0125, 0.0068, 0.0028], 0.002), cap([x - 0.0115, 1.4665, r + 0.0034], [x + 0.0115, 1.4665, r + 0.0034], 0.0026)]; }));
  m.add({ mat: leather, bone: 'lowerarm', col: [0.1, 0.06, 0.034], k: 0.002 }, ...[0.565, 0.6].map((x) => cut(tube(x - 0.0075, x + 0.0075, [R(x, 0.0555, 0.0385), R(x, 0.0565, 0.0425)], [R(x, 0.0555, 0.0385) - 0.001, R(x, 0.0565, 0.0425) - 0.001], 0.0013), (a, y, z) => z - 0.004)));
  m.add({ mat: metal, bone: 'lowerarm', col: brass }, ...[0.565, 0.6].map((x) => cut(box([x, 1.478, -R(x, 0.0575, 0.0435)], [0.0105, 0.0095, 0.0026], 0.002), (a, y) => 0.0062 - Math.max(Math.abs(a - x), Math.abs(y - 1.478)))));
  // elbow: a round cop with its fan
  m.add({ mat: metal, bone: 'lowerarm', k: 0.008, col: steel }, cut(ell([0.468, 1.472, -0.01], [0.049, 0.056, 0.06]), (x, y) => 1.44 - y), disp(ell([0.462, 1.466, -0.074], [0.034, 0.042, 0.01]), 0.0022, (x, y) => Math.cos(Math.atan2(y - 1.466, x - 0.462) * 9)));
  // glove under the steel: at the wrist it bends just as the cuff does, or it would show through it
  const under = { skin: (x, y, z) => { const w = follow(x, y, z), was = w.lowerarmL ?? 0, low = Math.min(was, 1 - smooth(0.643, 0.748, x)); return was > low ? { ...w, lowerarmL: low, handL: (w.handL ?? 0) + was - low } : w; } };
  m.add({ mat: leather, k: 0.0085, col: (x, y, z) => hide.map((c) => c * (1 + 0.2 * noise(x * 60, y * 60, z * 60))), ...under }, worn(flesh(-0.0002), 0.001, joints));
  // cuff: a bell riveted to the hand, fluted, drawn to a point over the forearm; past the wrist there is no room inside
  const bell = (x, y, z) => 0.8 * Math.abs(Math.cos(Math.atan2(z, y - 1.47) * 6)) ** 0.7 * smooth(1, 0.25, (x - 0.62) / 0.13), tip = (y, z) => 0.634 - 0.034 * Math.max(0, 1 - Math.abs(Math.atan2(z, y - 1.47)) * 1.05) ** 1.4, B = [0.596, 0.752, [0.061, 0.066], [0.0315, 0.0405]];
  m.add({ mat: metal, ...yields, col: steel, k: 0.001 }, cut(disp(tube(...B, 0.0021), 0.0022, bell), (x, y, z) => tip(y, z) - x), cut(tube(...B), (x) => 0.668 - x));
  m.add({ mat: metal, ...yields, col: brass }, { f: (x, y, z) => { const k = clamp((x - 0.596) / 0.156, 0, 1), s = smooth(0, 1, k) * 0.35 + k * 0.65, ry = mix(0.0625, 0.033, s), rz = mix(0.0675, 0.042, s), q = Math.hypot((y - 1.47) / ry, z / rz); return Math.hypot((q - 1) * Math.min(ry, rz), (x - tip(y, z) - 0.001) * 0.85) - 0.0034; }, c: [0.62, 1.47, 0], R: 0.09 });
  for (const a of [-0.95, 0.95]) m.add({ mat: metal, bone: 'hand', col: brass }, ell([0.7415, 1.47 + Math.cos(a) * 0.0355, Math.sin(a) * 0.0435], [0.0042, 0.0042, 0.0042]));
  // over the back of the hand: a plate with a rib for each bone, a narrower one at the wrist, a strip on the knuckles with a point on each
  const arch = (h, p) => ({ ...p, f: (x, y, z) => p.f(x, y + z * z * h, z) }), over = (h) => (x, y) => h - y;
  m.add({ mat: metal, bone: 'hand', col: steel, k: 0.002 }, disp(cut(arch(3.2, box([0.7765, 1.478, -0.0005], [0.0305, 0.0168, 0.0475], 0.007)), over(1.4685)), 0.0016, (x, y, z) => smooth(0.0062, 0.0008, spoke(x, z)) * 1.5 - (Math.abs(x - 0.8015) < 0.0011 ? 1 : 0) - (Math.abs(x - 0.7525) < 0.0011 ? 1 : 0)), cut(arch(3.4, box([0.748, 1.4765, -0.0005], [0.0115, 0.0195, 0.0425], 0.008)), over(1.4685)));
  m.add({ mat: metal, bone: 'hand', col: steel, k: 0.0035 }, cut(arch(3.4, { ...cap([0.8095, 1.4775, -0.04], [0.8115, 1.4785, 0.0405], 0.0158, 0.0166) }), over(1.4665)), ...FINGERS.map((f) => cut(ell([f.p[0][0] + 0.002, f.p[0][1] + 0.0008, f.z], [0.0145, f.r[0] + 0.0066, 0.0118]), over(1.467))));
  m.add({ mat: metal, bone: 'hand', col: brass, k: 0.001 }, ...FINGERS.map((f) => cap([f.p[0][0] + 0.0045, f.p[0][1] + f.r[0] + 0.0045, f.z], [f.p[0][0] + 0.0062, f.p[0][1] + f.r[0] + 0.0098, f.z], 0.0042, 0.0012)));
  m.add({ mat: metal, col: (x, y, z) => steel(x, y, z).map((c) => c * 0.97) }, ...FINGERS.flatMap((f) => [lames(f, 0, 3), lames(f, 1, 2), lames(f, 2, 2, 0.0027), cop(f, 1), cop(f, 2, 0.004)]), lames(THUMB, 1, 3), lames(THUMB, 2, 2, 0.0027), cop(THUMB, 2), cop(THUMB, 1), lames(THUMB, 0, 2, 0.0024));
  return end(m);
}

export function berserkerArm() {
  const m = new Model(), hide = HIDE(1.15);
  // woad: a coil above the bracer, a chevron on the back of the hand, a band on two fingers
  const paint = (x, y, z) => { const c = SKIN(x, y, z), a = Math.atan2(z, y - 1.47), coil = x > 0.4 && x < 0.52 && Math.abs((((x * 24 + a / 6.283) % 1) + 1) % 1 - 0.5) < 0.13, ring = [FINGERS[2], FINGERS[0]].some((f) => { const d = unit(sub(f.p[1], f.p[0])), t = dot(sub([x, y, z], f.p[0]), d); return Math.abs(z - f.z) < 0.0115 && t > 0 && t < 0.044 && Math.abs(Math.abs(t - 0.022) - 0.0032) < 0.0014; });
    const knuckle = FINGERS.reduce((s, f) => s + Math.exp(-((Math.hypot(...sub([x, y, z], f.p[0])) / 0.013) ** 2)) + 0.7 * Math.exp(-((Math.hypot(...sub([x, y, z], f.p[1])) / 0.0105) ** 2)), 0), vein = Math.max(0, 1 - Math.abs(noise(x * 26, z * 30, 3)) * 9) * (y > 1.47 ? 0.12 : 0), n = 1 - 0.1 * knuckle - vein, s = [c[0] * n * (1 + knuckle * 0.06), c[1] * n * (1 - knuckle * 0.12), c[2] * n * (1 - knuckle * 0.1) + vein * 0.02]; return coil || ring ? s.map((q, i) => mix(q, [0.05, 0.085, 0.17][i], 0.7)) : s; };
  const cords = (x, y, z) => { let v = joints(x, y, z) * 0.75; if (y > 1.468 && x > 0.72 && x < 0.812) v += smooth(0.0042, 0.0002, spoke(x, z)) * 1.1 * smooth(0.735, 0.76, x); if (x < 0.72) { const a = Math.atan2(z, y - 1.47); v += 0.7 * Math.sin(a * 5 + x * 26) * smooth(0.56, 0.66, x) + 0.9 * Math.max(0, 1 - Math.abs(noise(x * 13, a * 2.2, 5)) * 8) * (y > 1.46 ? 1 : 0.3); } return v; };
  m.add({ mat: skin, k: 0.0085, col: paint, clean: true, ...along }, worn([...arm(0.004, 1.16).map(from(X0)), ...forearm(0.002, 1.14), ...flesh(0.0007)], 0.0011, cords));
  // nails
  m.add({ mat: skin, col: [0.56, 0.38, 0.29], rough: 0.32 }, ...[...FINGERS, THUMB].map((f) => { const a = f.p[2], b = f.p[3], N = outer(f, 2), c = a.map((q, k) => mix(q, b[k], 0.9) + N[k] * f.r[3] * 0.84), e = f.id === 't' ? [0.95, 0.1, -0.28] : [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], w = f.id === 't' ? 1.2 : 1; return { ...ell(c, [0.0072 * w, 0.0031, 0.0062 * w], e), bone: f.id + 2 }; }));
  // strips wound round palm and wrist
  const turn = (x, y, z) => (((x * 62 + (Math.atan2(z, y - 1.468) / 6.283) * (x > 0.745 ? 1.6 : 1)) % 1) + 1) % 1;
  m.add({ mat: cloth, k: 0.0085, col: (x, y, z) => { const v = turn(x, y, z), n = 0.86 + 0.24 * noise(x * 50, y * 50, z * 50) - (v < 0.14 ? 0.35 : 0), dirt = smooth(0.1, 0.7, noise(x * 22 + 7, y * 22, z * 22)) * 0.35; return [0.4 * n, 0.35 * n, 0.265 * n].map((q, i) => mix(q, [0.16, 0.11, 0.07][i], dirt)); }, skin: (x) => { const h = smooth(0.702, 0.766, x); return { lowerarmL: 1 - h, handL: h }; } }, worn(flesh(0.0036, true).map((p) => cut(p, (x) => Math.max(0.722 - x, x - 0.7965))), 0.0019, (x, y, z) => { const v = turn(x, y, z); return v < 0.1 ? -0.8 : v * 0.75 + crest(x * 40, y * 30, z * 30) * 0.3; }));
  // bracer: tooled hide, laced underneath, edged with cord and studs, fur at the elbow
  const R = (x) => mix(0.0565, 0.0395, (x - 0.55) / 0.165), knot = (x, y, z) => { const a = Math.atan2(z, y - 1.47), u = x * 84, v = a * 3.4; return Math.abs(a) < 1.15 && x > 0.585 && x < 0.69 ? -Math.max(0, 1 - Math.abs(Math.abs(Math.sin(u) * 0.8) - Math.abs(Math.sin(v))) * 5) : Math.abs(Math.abs(x - 0.6375) - 0.0565) < 0.0016 ? -1 : 0; };
  m.add({ mat: leather, bone: 'lowerarm', col: (x, y, z) => { const n = 1 + 0.25 * noise(x * 45, y * 45, z * 45), gap = y < 1.45 && Math.abs(z) < 0.0045, c = knot(x, y, z) < -0.35 ? 0.5 : 1; return (gap ? [0.05, 0.03, 0.02] : [0.2, 0.104, 0.05]).map((q) => q * n * c); } }, cut(disp(tube(0.55, 0.715, [0.0575, 0.0605], [0.037, 0.0415]), 0.0014, knot), (x, y, z) => (y < 1.45 ? 0.0042 - Math.abs(z) : -1)));
  m.add({ mat: leather, bone: 'lowerarm', col: [0.15, 0.078, 0.038], k: 0.002 }, disp(hoop(0.5575, 0.0585, 0.0615, 0.0042), 0.0012, (x, y, z) => Math.sin(Math.atan2(z, y - 1.47) * 26 + x * 700)), disp(hoop(0.711, 0.0385, 0.043, 0.0036), 0.0011, (x, y, z) => Math.sin(Math.atan2(z, y - 1.47) * 22 + x * 700)));
  m.add({ mat: leather, bone: 'lowerarm', col: [0.32, 0.24, 0.15], k: 0.001 }, ...Array.from({ length: 6 }, (_, i) => { const x = 0.574 + i * 0.0235, r = R(x) - 0.001; return [cap([x, 1.47 - r, -0.011], [x + 0.0235, 1.47 - r + 0.0015, 0.011], 0.0021), cap([x, 1.47 - r, 0.011], [x + 0.0235, 1.47 - r + 0.0015, -0.011], 0.0021)]; }).flat());
  m.add({ mat: metal, bone: 'lowerarm', col: [0.46, 0.36, 0.2] }, ...[0.571, 0.7].flatMap((x) => [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((a) => ell([x, 1.47 + Math.cos(a) * (R(x) + 0.0008), Math.sin(a) * (R(x) + 0.0042)], [0.0046, 0.0046, 0.0046]))));
  m.add({ mat: fur, bone: 'lowerarm', col: (x, y, z) => hide(x, y, z).map((c) => c * 1.35) }, furry(hoop(0.541, 0.056, 0.059, 0.0135), 0.011, 95));
  return end(m);
}

/** Cloth of the mage's sleeve and the glove under it. */
export function arcanistArm() {
  const m = new Model(), wool = (x, y, z) => { const n = 0.58 + 0.08 * noise(x * 24, y * 24, z * 24); return [n, n, n]; }, gold = [0.62, 0.45, 0.17], kid = [0.125, 0.082, 0.052];
  const folds = (x, y, z) => sleeve(x, y, z) + crest(x * 16 + 3, (y - 1.47) * 26, z * 26) * 0.8 * smooth(0.5, 0.66, x);
  m.add({ mat: cloth, tint: 1, k: 0.03, col: wool, ...along }, worn([...arm(0.013, 0.97).map(from(X0)), ...forearm(0.013, 0.98), tube(0.5, 0.69, [0.053, 0.055], [0.0535, 0.06])].map((p) => cut(p, (x) => x - 0.688)), 0.0062, folds));
  // turned-back cuff, embroidered: a row of flames between two cords, a button on the seam
  const sew = (x, y, z) => { const d = x - 0.642, s = Math.atan2(z, y - 1.47) * 0.062, v = Math.abs((((s * 72) % 1) + 1) % 1 - 0.5); return Math.abs(d - 0.0045) < 0.0011 || Math.abs(d - 0.0465) < 0.0011 || (d > 0.009 && d < 0.042 && (Math.abs(d - 0.012 - v * 0.052 * (1 - Math.abs(v - 0.25) * 0.6)) < 0.0014 || len2((v - 0.02) / 72, d - 0.0365) < 0.0022 || len2((v - 0.5) / 72, d - 0.0145) < 0.0018)); };
  m.add({ mat: leather, bone: 'lowerarm', col: (x, y, z) => { const n = 1 + 0.14 * noise(x * 40, y * 40, z * 40); return sew(x, y, z) ? gold : [0.19 * n, 0.15 * n, 0.112 * n]; } }, disp(tube(0.64, 0.692, [0.0585, 0.0645], [0.0605, 0.0675], 0.0026), 0.0013, (x, y, z) => (sew(x, y, z) ? 1 : 0) + 0.7 * crest(x * 20, Math.atan2(z, y - 1.47) * 3, 4)));
  m.add({ mat: cloth, bone: 'lowerarm', col: gold, k: 0.001 }, disp(hoop(0.6415, 0.0598, 0.0658, 0.0024), 0.0007, (x, y, z) => Math.sin(Math.atan2(z, y - 1.47) * 60 + x * 900)), disp(hoop(0.691, 0.0615, 0.0685, 0.0026), 0.0007, (x, y, z) => Math.sin(Math.atan2(z, y - 1.47) * 62 + x * 900)));
  m.add({ mat: metal, bone: 'lowerarm', col: gold }, ell([0.655, 1.4735, -0.0665], [0.0055, 0.0055, 0.003]), ell([0.676, 1.4735, -0.0685], [0.0055, 0.0055, 0.003]));
  // glove of kid, three points stitched on the back, seams along the fingers, a cord at the wrist
  const point = (x, y, z) => y > 1.468 && x > 0.752 && x < 0.801 && [-0.0215, -0.0002, 0.0225].some((s) => Math.abs(z - mix(s * 0.72, s, (x - 0.752) / 0.05)) < 0.0011), seam = (x, y, z) => x > 0.816 && FINGERS.some((f) => Math.abs(Math.abs(z - f.z) - f.r[1] * 0.96) < 0.0009);
  m.add({ mat: leather, k: 0.0085, col: (x, y, z) => { const n = 1 + 0.18 * noise(x * 60, y * 60, z * 60); return point(x, y, z) ? (thread(x) ? [0.36, 0.28, 0.18] : kid.map((c) => c * 0.6)) : seam(x, y, z) ? kid.map((c) => c * 0.55) : kid.map((c) => c * n); }, ...along }, worn(flesh(0.0012), 0.0013, (x, y, z) => joints(x, y, z) + (point(x, y, z) ? 1.3 : 0)));
  m.add({ mat: leather, bone: 'hand', col: [0.07, 0.045, 0.03], k: 0.002 }, hoop(0.7385, 0.0255, 0.0345, 0.0021), hoop(0.7435, 0.0252, 0.0338, 0.0017)); m.add({ mat: metal, bone: 'hand', col: gold }, ell([0.741, 1.4965, 0.0055], [0.0052, 0.0036, 0.0062]));
  // a ring over the glove, with a stone that is never quite dark
  const f = FINGERS[2], c = f.p[0].map((q, k) => mix(q, f.p[1][k], 0.55)), d = unit(sub(f.p[1], f.p[0])), N = outer(f, 0), on = (h) => c.map((q, k) => q + N[k] * h), r = f.r[0] + 0.0012;
  m.add({ mat: metal, bone: 'm0', col: gold, k: 0.0015 }, { f: (x, y, z) => { const q = sub([x, y, z], c), t = dot(q, d); return Math.hypot(Math.max(0, Math.abs(t) - 0.0018), Math.hypot(...q.map((v, k) => v - d[k] * t)) - r - 0.0008) - 0.0012; }, c, R: 0.018 }, ell(on(r + 0.0026), [0.0064, 0.0064, 0.0064])); m.add({ mat: glow, bone: 'm0', col: [0.16, 0.42, 0.7] }, ell(on(r + 0.0068), [0.0044, 0.0044, 0.0044]));
  return end(m);
}
