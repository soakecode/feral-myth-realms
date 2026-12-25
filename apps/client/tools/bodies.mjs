// The bodies people wear: anatomy first, then clothes cut over it, with their folds, seams and buckles.
// Everything is a distance field. The mesh keeps the big shapes; `atlas.mjs` bakes the rest into textures.
import { Model, cap, ell, box, band, drape, disp, worn, furry, cut, shell, noise, fbm, smooth, clamp, mix } from './sdf.mjs';

const cloth = 0, leather = 1, metal = 2, fur = 3, skin = 4, wood = 5, mail = 6, stone = 7, glow = 8;
const M = { mirror: true };
/** Cloth takes the colour of its wearer; a second garment, a natural dye of its own. */
const DYE = 1, SECOND = 0.5;

// ---- weights ------------------------------------------------------------------------------------
const legs = (x, y, _z, part = 0.07) => { const l = smooth(-part, part, x), down = smooth(1.0, 0.62, y) * 0.8, shin = smooth(0.52, 0.2, y) * 0.5, w = smooth(1.06, 0.95, y); return { hips: (1 - down) * w, spine: (1 - down) * (1 - w), upperlegL: down * l * (1 - shin), upperlegR: down * (1 - l) * (1 - shin), lowerlegL: down * l * shin, lowerlegR: down * (1 - l) * shin }; };
/** Cloth that is open in the middle: each half goes with its own leg. */
const cleft = (x, y) => legs(x, y, 0, 0.008);
/** A long skirt: heavier, so it follows the knees less and the feet a little. */
const gown = (x, y) => { const l = smooth(-0.16, 0.16, x), down = smooth(0.98, 0.5, y) * 0.72, shin = smooth(0.55, 0.12, y) * 0.62, w = smooth(1.06, 0.95, y); return { hips: (1 - down) * w, spine: (1 - down) * (1 - w), upperlegL: down * l * (1 - shin), upperlegR: down * (1 - l) * (1 - shin), lowerlegL: down * l * shin, lowerlegR: down * (1 - l) * shin }; };
/**
 * Legs move with the cloth that covers them, or a long stride would drive the thigh through it: the height of each
 * hem, the law its cloth obeys and its width at the hem and at the belt: the foot of the trunk is in there too.
 * Below the hem the leg is its own again. What hangs from the belt lies on the cloth.
 */
export const HEMS = { soldier: [0.5, legs, [0.222, 0.188], [0.176, 0.138]], guardian: [0.5, cleft, [0.256, 0.23], [0.186, 0.149]], berserker: [0.5, legs, [0.246, 0.232], [0.189, 0.157]], arcanist: [0.44, (x, y, z) => (z > 0 ? cleft : legs)(x, y)], tunic: [0.63, legs, [0.246, 0.208], [0.172, 0.136]], coat: [0.4, legs, [0.288, 0.262], [0.18, 0.145]], dress: [0.07, gown], robe: [0.075, gown], smith: [0.74, legs, [0.204, 0.17], [0.168, 0.132]] };
/** An apron over the front of a skirt reaches lower than the skirt does. */
const APRON = { smith: [0.46, legs, [0.246, 0.232], [0.189, 0.157]] }, fore = (x, z) => Math.abs(Math.atan2(x, z)), hung = (name, x, z) => (APRON[name] && fore(x, z) < 1.3 ? APRON[name] : HEMS[name]);
/** What is worn over the rest: it moves by the law of the cloth, or hangs outside it. */
const over = (name, o, bones) => Uint8Array.from({ length: o.n }, (_, i) => {
  const x = o.pos[i * 3], y = o.pos[i * 3 + 1], z = o.pos[i * 3 + 2], [hem, law, , high] = hung(name, x, z); if (y < hem - 0.05 || y > 1.09 || Math.abs(x) > 0.32) return 0; if (high && y > 0.86 && Math.hypot(x / high[0], z / high[1]) > 1.1) return 1;
  const L = law(x, y, z), W = {}; for (let c = 0; c < 4; c++) if (o.bw[i * 4 + c]) W[bones[o.bi[i * 4 + c]]] = o.bw[i * 4 + c] / 255; return Object.keys({ ...W, ...L }).every((b) => Math.abs((W[b] ?? 0) - (L[b] ?? 0)) < 0.05) ? 1 : 0;
});
export function tuck(name, o, bones) {
  if (!HEMS[name]) return 0; let done = 0; o.over = over(name, o, bones);
  for (let i = 0; i < o.n; i++) {
    const x = o.pos[i * 3], y = o.pos[i * 3 + 1], [hem, law] = hung(name, x, o.pos[i * 3 + 2]), side = APRON[name] ? smooth(1.3, 0.8, fore(x, o.pos[i * 3 + 2])) : 1, back = HEMS[name][0], k = Math.max(smooth(hem + 0.03, hem + 0.15, y) * side, smooth(back + 0.03, back + 0.15, y)); if (k <= 0 || y > 1.02 || Math.abs(x) > 0.3) continue;
    const z = o.pos[i * 3 + 2], [foot, , low, high] = y > back ? HEMS[name] : hung(name, x, z), u = clamp((1 - y) / (1 - foot), 0, 1), rho = low ? Math.hypot(x / mix(high[0], low[0], u), z / mix(high[1], low[1], u)) : 0;
    const W = {}; for (let c = 0; c < 4; c++) if (o.bw[i * 4 + c]) W[bones[o.bi[i * 4 + c]]] = o.bw[i * 4 + c] / 255; let L = law(x, y, z); const leg = Object.entries(W).reduce((s, [b, v]) => s + (/^(upper|lower)leg/.test(b) ? v : 0), 0);
    if (!low) { if (leg < 0.3 || (W.hips ?? 0) + (W.spine ?? 0) > (L.hips + L.spine) * 0.6) continue; } // what already hangs from the hips is cloth
    else if (Object.keys({ ...W, ...L }).every((b) => Math.abs((W[b] ?? 0) - (L[b] ?? 0)) < 0.025)) continue; // this is the cloth itself
    else if (rho > 0.98 && leg < 0.3) { if (y > 0.982) continue; L = law(x, y - 0.03, z); }
    for (const b of new Set([...Object.keys(W), ...Object.keys(L)])) W[b] = mix(W[b] ?? 0, L[b] ?? 0, k); const top = Object.entries(W).filter((q) => q[1] > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, q) => s + q[1], 0); let left = 255;
    for (let c = 0; c < 4; c++) { const q = top[c], v = !q ? 0 : c === top.length - 1 ? left : Math.round((q[1] / sum) * 255); left -= v; o.bi[i * 4 + c] = q ? bones.indexOf(q[0]) : 0; o.bw[i * 4 + c] = v; } done++;
  }
  return done;
}
/** Where a belt goes round, for the bodies whose shirt is cut narrower than their belt. */
const WAIST = { soldier: [0.197, 0.16], arcanist: [0.186, 0.149], tunic: [0.18, 0.145], coat: [0.195, 0.161], robe: [0.195, 0.161], smith: [0.192, 0.158, 1, 0.88] };
/** Belt and shirt meet half way: one drawn tighter, the other filled out down to it. */
export function gird(name, o) {
  const e = WAIST[name]; if (!e) return;
  for (let i = 0; i < o.n; i++) {
    const x = o.pos[i * 3], y = o.pos[i * 3 + 1], z = o.pos[i * 3 + 2]; if (y < 0.78 || y > 1.22 || Math.abs(x) > 0.3) continue;
    const r = Math.max(0.01, Math.hypot(x / e[0], z / e[1])), [, , fill = 1.1, a = 0.8] = e, to = r < a ? r * fill : r < 0.96 ? mix(a * fill, 0.8928, (r - a) / (0.96 - a)) : r * 0.93, s = mix(1, to / r, smooth(0.78, 1, y) * smooth(1.2, 1.07, y)); o.pos[i * 3] *= s; o.pos[i * 3 + 2] *= s;
  }
}
/**
 * How far under the clothes each corner lies, from 0 to 15, in the high half of its material: the picture draws it that
 * much deeper, so a layer never shows through the one over it, however the cloth folds.
 */
export function veil(name, o) {
  if (!HEMS[name]) return 0; const BINS = 96, bins = Array.from({ length: BINS }, () => []), P = o.pos; let done = 0;
  const angle = (i) => Math.atan2(P[i * 3], P[i * 3 + 2]);
  for (let t = 0; t < o.idx.length; t += 3) {
    const v = [o.idx[t], o.idx[t + 1], o.idx[t + 2]]; if (!v.every((i) => o.over[i])) continue; const a = v.map(angle), lo = Math.min(...a), hi = Math.max(...a), wrap = hi - lo > Math.PI, from = wrap ? Math.min(...a.filter((q) => q > 0)) : lo, to = wrap ? Math.max(...a.filter((q) => q <= 0)) + 6.2832 : hi;
    for (let k = Math.floor(((from + Math.PI) / 6.2832) * BINS); k <= Math.floor(((to + Math.PI) / 6.2832) * BINS); k++) bins[((k % BINS) + BINS) % BINS].push(v);
  }
  for (let i = 0; i < o.n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], r = Math.hypot(x, z), hem = hung(name, x, z)[0]; if (y < hem - 0.14 || y > 1.08 || Math.abs(x) > 0.3 || r < 0.004) continue; const h = Math.max(y, Math.min(hem + 0.03, 0.9)), dx = x / r, dz = z / r; let far = 0;
    for (const [a, b, c] of bins[Math.min(BINS - 1, Math.floor(((Math.atan2(x, z) + Math.PI) / 6.2832) * BINS))]) {
      if (a === i || b === i || c === i || Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > h || Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < h) continue;
      const e1 = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), e2 = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]), q = [-dz * e2[1], dz * e2[0] - dx * e2[2], dx * e2[1]], det = e1[0] * q[0] + e1[1] * q[1] + e1[2] * q[2]; if (Math.abs(det) < 1e-12) continue;
      const s = [x - P[a * 3], h - P[a * 3 + 1], z - P[a * 3 + 2]], u = (s[0] * q[0] + s[1] * q[1] + s[2] * q[2]) / det; if (u < -0.001 || u > 1.001) continue; const w = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (dx * w[0] + dz * w[2]) / det; if (v < -0.001 || u + v > 1.001) continue;
      const t = (e2[0] * w[0] + e2[1] * w[1] + e2[2] * w[2]) / det; if (t > 0.002 && t < 0.3) far = Math.max(far, t);
    }
    const deep = Math.round(Math.min(15, far * 750) * smooth(hem - 0.14, hem, y)); // a knee just under the hem is still pushing at it
    if (deep) { o.mat[i] |= deep << 4; done++; }
  }
  return done;
}
const trunk = (x, y) => { const c = smooth(1.1, 1.26, y), h = smooth(1.06, 0.95, y); return { chest: c, spine: (1 - c) * (1 - h), hips: (1 - c) * h }; };
/** Anything with sleeves: the cloth leaves the chest at the shoulder and bends at the elbow; the armpit stays put. */
const above = (x, y) => { const X = Math.abs(x), S = x > 0 ? 'L' : 'R', s = smooth(0.12, 0.262, X) * smooth(1.33, 1.43, y), e = smooth(0.42, 0.51, X), h = smooth(0.7, 0.765, X), c = smooth(1.1, 1.26, y), w = smooth(1.06, 0.95, y); return { chest: (1 - s) * c, spine: (1 - s) * (1 - c) * (1 - w), hips: (1 - s) * (1 - c) * w, ['upperarm' + S]: s * (1 - e), ['lowerarm' + S]: s * e * (1 - h), ['hand' + S]: s * e * h }; };

// ---- how things crease ----------------------------------------------------------------------------
const crest = (x, y, z) => { const v = noise(x, y, z), n = 1 - Math.sqrt(v * v + 0.014); return n * n * n - 0.3; };
const at = (c, w, v) => Math.exp(-(((v - c) / w) ** 2));
/** Sleeve: rings that break up at the elbow and the wrist, long drags from the shoulder. */
const sleeve = (x, y, z) => { const X = Math.abs(x), u = (y - 1.47) * 17, v = z * 17, e = at(0.465, 0.075, X), w = at(0.68, 0.055, X), s = at(0.2, 0.09, X); return crest(X * 30 + 2, u * 0.55 + X * 6, v * 0.55) * (0.3 + 1.05 * e + 0.85 * w) + crest(X * 7 + 9, u * 1.2 + X * 9, v * 1.2) * (0.45 + 0.5 * s); };
/** Trousers: bunched over the boot and behind the knee, pulled from the crotch. */
const trouser = (x, y, z) => { const u = (Math.abs(x) - 0.1) * 15, v = z * 15, k = at(0.52, 0.09, y), b = at(0.3, 0.08, y), t = at(0.86, 0.1, y); return crest(y * 25, u * 0.6 + 4, v * 0.6 + y * 5) * (0.25 + 0.9 * k * (z < 0.02 ? 1.2 : 0.5) + 1.15 * b) + crest(u * 0.9 + y * 7, y * 6, v * 0.9) * (0.4 + 0.6 * t); };
/** A shirt or a tunic on the trunk: drawn in at the belt, slack over it. */
const shirt = (x, y, z) => { const a = Math.atan2(x, z), w = at(1.09, 0.06, y), s = at(1.42, 0.09, y); return crest(a * 3.2, y * 6 + Math.abs(x) * 7, 2) * (0.45 + 0.8 * w) + crest(a * 1.6 + 5, y * 21, 7) * (0.15 + 0.75 * w) + crest(x * 13, (y + Math.abs(x) * 0.8) * 13, 11) * 0.6 * s; };

const both = (list) => list.map((p) => ({ ...p, ...M }));
/** Trunk and sleeves as one garment. */
const sewn = (x, y, z) => { const t = smooth(0.15, 0.25, Math.abs(x)); return t <= 0 ? shirt(x, y, z) : t >= 1 ? sleeve(x, y, z) : mix(shirt(x, y, z), sleeve(x, y, z), t); };
/** The seam where a sleeve is set in. */
const armhole = (x, y, z) => Math.abs(Math.abs(x) - 0.168 + (z < 0 ? 0.01 : 0) - 0.05 * Math.max(0, 1.47 - y)) < 0.0019 && y > 1.36;

// ---- anatomy ----------------------------------------------------------------------------------------
const torso = (g = 0, o = {}) => { const f = o.fem ? 1 : 0; g -= 0.004; return [
  { ...ell([0, 0.955, -0.004], [0.162 + g + f * 0.012, 0.112, 0.112 + g]), bone: 'hips' },
  { ...ell([0.066, 0.93, -0.055], [0.078 + g, 0.09, 0.066 + g]), bone: 'hips', ...M },
  { ...ell([0, 1.1, 0.004], [0.136 + g - f * 0.02, 0.14, 0.1 + g - f * 0.008]), bone: 'spine' },
  { ...ell([0, 1.3, -0.006], [0.158 + g - f * 0.018, 0.182, 0.112 + g - f * 0.006]), bone: 'chest' },
  { ...ell(f ? [0.062, 1.338, 0.058] : [0.074, 1.372, 0.058], f ? [0.07 + g, 0.078 + g * 0.5, 0.05 + g] : [0.086 + g, 0.092, 0.03 + g]), bone: 'chest', ...M },
  { ...ell([0.106, 1.3, -0.042], [0.05 + g - f * 0.012, 0.13, 0.052 + g]), bone: 'chest', ...M },
  { ...cap([0.0, 1.472, -0.02], [0.163 - f * 0.012, 1.466, -0.014], 0.057 + g - f * 0.006, 0.053 + g - f * 0.006), bone: 'chest', ...M },
  { ...cap([0.03, 1.54, -0.03], [0.125, 1.492, -0.026], 0.032 + g * 0.6, 0.03 + g * 0.6), bone: 'chest', ...M },
]; };
/** What hangs from the chest instead of hugging it. */
const loose = (g = 0) => [...torso(g).filter((_, i) => i !== 4), { ...ell([0, 1.25, 0.004], [0.147 + g, 0.25, 0.108 + g]), bone: 'chest' }, { ...ell([0, 1.375, 0.026], [0.134 + g, 0.1, 0.068 + g]), bone: 'chest' }];
/** How far forward some clothes reach at a point: where to sew a button. */
const front = (parts, x, y) => { let z = 0.34; for (let i = 0; i < 160; i++) { const d = Math.min(...parts.map((p) => p.f(x, y, z))); if (d < 0.0006 || z < 0) break; z -= d * 0.7; } return z; };
/** One hand only: the left as it is, the right mirrored. */
const only = (side, parts) => parts.map((p) => ({ ...p, bone: p.bone + (side > 0 ? 'L' : 'R'), ...(side > 0 ? {} : { c: [-p.c[0], p.c[1], p.c[2]], f: (x, y, z) => p.f(-x, y, z) }) }));
/** A strip of plate bent round the body, from one angle to another on both sides, wider at the bottom. */
const lame = (y, rx, rz, h, a0, a1, t = 0.0045, lean = 0.35) => ({ f: (x, yy, z) => { const g = 1 + ((y - yy) * lean) / rz, r = Math.hypot(x / (rx * g), z / (rz * g)), a = Math.atan2(Math.abs(x), z); return Math.max(Math.abs((r - 1) * rz * g) - t, Math.abs(yy - y) - h, (a0 - a) * rz, (a - a1) * rz) * 0.85; }, c: [0, y, 0], R: Math.max(rx, rz) * 1.15 + h });
const neck = (r = 0) => [{ ...cap([0, 1.47, -0.012], [0, 1.6, 0.002], 0.063 + r, 0.055 + r), bone: 'head' }];
const arm = (g = 0, m = 1) => [
  { ...ell([0.205, 1.472, -0.01], [0.074 * m + g * 0.7, 0.062 * m + g * 0.8, 0.066 * m + g * 0.8]), bone: 'upperarm' },
  { ...cap([0.2, 1.468, -0.01], [0.455, 1.468, -0.01], 0.049 * m + g, 0.041 * m + g), bone: 'upperarm' },
  { ...ell([0.335, 1.479, 0.012], [0.088, 0.04 * m + g, 0.043 * m + g]), bone: 'upperarm' },
  { ...ell([0.32, 1.462, -0.034], [0.1, 0.037 * m + g, 0.036 * m + g]), bone: 'upperarm' },
];
const forearm = (g = 0, m = 1) => [
  { ...ell([0.465, 1.467, -0.026], [0.034, 0.033 * m + g, 0.028 * m + g]), bone: 'lowerarm' },
  { ...cap([0.46, 1.468, -0.01], [0.715, 1.47, 0], 0.041 * m + g, 0.028 * m + g), bone: 'lowerarm' },
  { ...ell([0.54, 1.484, -0.006], [0.088, 0.034 * m + g, 0.041 * m + g]), bone: 'lowerarm' },
  { ...ell([0.535, 1.455, 0.004], [0.08, 0.034 * m + g, 0.038 * m + g]), bone: 'lowerarm' },
];
const thigh = (g = 0) => [
  { ...cap([0.092, 0.93, 0.0], [0.1, 0.53, 0.012], 0.085 + g, 0.056 + g), bone: 'upperleg' },
  { ...ell([0.1, 0.73, 0.032], [0.067 + g, 0.18, 0.054 + g]), bone: 'upperleg' },
  { ...ell([0.096, 0.74, -0.036], [0.063 + g, 0.17, 0.05 + g]), bone: 'upperleg' },
];
const shin = (g = 0) => [
  { ...ell([0.1, 0.507, 0.028], [0.045 + g, 0.05, 0.038 + g]), bone: 'lowerleg' },
  { ...cap([0.1, 0.5, 0.008], [0.1, 0.1, -0.016], 0.05 + g, 0.035 + g), bone: 'lowerleg' },
  { ...ell([0.085, 0.365, -0.036], [0.039 + g, 0.105, 0.042 + g]), bone: 'lowerleg' }, { ...ell([0.117, 0.375, -0.034], [0.037 + g, 0.105, 0.04 + g]), bone: 'lowerleg' },
];
const leg = (g = 0) => [...thigh(g), ...shin(g)];

/** A closed hand, round whatever it holds. */
const fist = (g = 0) => {
  const p = [{ ...box([0.772, 1.473, -0.001], [0.043, 0.0165 + g, 0.04], 0.015), bone: 'hand' }, { ...ell([0.752, 1.462, 0.022], [0.03, 0.018 + g, 0.022]), bone: 'hand' }];
  [[-0.034, 0.9], [-0.0115, 1], [0.011, 1.02], [0.0325, 0.96]].forEach(([z, s]) => { const a = [0.809, 1.477, z], b = [0.809 + 0.043 * s, 1.463, z * 1.04], c = [0.809 + 0.04 * s, 1.463 - 0.04 * s, z], d = [0.821, 1.405, z * 0.96]; p.push({ ...cap(a, b, 0.0118 + g, 0.0112 + g), bone: 'hand' }, { ...cap(b, c, 0.0112 + g, 0.0105 + g), bone: 'hand' }, { ...cap(c, d, 0.0105 + g, 0.0095 + g), bone: 'hand' }, { ...ell(a, [0.0125 + g, 0.0135 + g, 0.0118 + g]), bone: 'hand' }); });
  p.push({ ...cap([0.748, 1.46, 0.032], [0.78, 1.427, 0.051], 0.0145 + g, 0.0128 + g), bone: 'hand' }, { ...cap([0.78, 1.427, 0.051], [0.82, 1.409, 0.04], 0.0128 + g, 0.0105 + g), bone: 'hand' });
  return p;
};
/** A hand at rest: fingers half bent, each its own length. */
const palm = (g = 0) => {
  const p = [{ ...box([0.77, 1.472, -0.001], [0.044, 0.0145 + g, 0.038], 0.014), bone: 'hand' }, { ...ell([0.754, 1.462, 0.024], [0.034, 0.017 + g, 0.02]), bone: 'hand' }];
  [[-0.0325, 0.8, 0.12], [-0.0112, 0.96, 0.03], [0.0105, 1.03, 0], [0.031, 0.95, -0.05]].forEach(([z, s, more], i) => { let q = [0.812, 1.475, z]; const seg = [[0.043 * s, -0.42 - more, 0.0098], [0.028 * s, -0.95 - more, 0.0091], [0.022 * s, -1.38 - more, 0.0083]]; p.push({ ...ell(q, [0.0118 + g, 0.0122 + g, 0.0112 + g]), bone: 'hand' }); for (const [L, a, r] of seg) { const e = [q[0] + Math.cos(a) * L, q[1] + Math.sin(a) * L, q[2] + (i - 1.5) * -0.0012]; p.push({ ...cap(q, e, r + g, r * 0.95 + g), bone: 'hand' }); q = e; } });
  p.push({ ...cap([0.75, 1.461, 0.03], [0.783, 1.439, 0.049], 0.0132 + g, 0.0112 + g), bone: 'hand' }, { ...cap([0.783, 1.439, 0.049], [0.816, 1.424, 0.052], 0.0112 + g, 0.0092 + g), bone: 'hand' });
  return p;
};
const wrist = (g = 0) => ({ ...cap([0.69, 1.47, -0.001], [0.765, 1.472, 0], 0.0285 + g, 0.026 + g), bone: 'hand' });

/** Leather that has walked: heel, instep, ball and toes over a sole with an edge. */
const upper = (g = 0) => [
  { ...ell([0.1, 0.052, -0.04], [0.036 + g, 0.046, 0.04 + g]), bone: 'foot' }, { ...cap([0.1, 0.115, -0.016], [0.103, 0.06, 0.07], 0.041 + g, 0.034 + g), bone: 'foot' },
  { ...ell([0.107, 0.04, 0.098], [0.046 + g, 0.034, 0.056 + g]), bone: 'foot' }, { ...ell([0.106, 0.034, 0.152], [0.038 + g, 0.026, 0.042 + g]), bone: 'toes' },
].map((p) => cut(p, (x, y) => 0.012 - y));
const shaft = (top, g = 0, wide = 0) => ({ ...cap([0.1, top, -0.012], [0.1, 0.1, -0.018], 0.055 + g + wide, 0.043 + g), bone: 'lowerleg' });
const sole = (m, col = [0.055, 0.042, 0.032]) => m.add({ mat: leather, mirror: true, bone: 'foot', col, rough: 0.85 }, { ...cut(ell([0.103, 0.012, 0.052], [0.051, 0.05, 0.146]), (x, y) => Math.max(0.002 - y, y - 0.017)), bone: 'foot' }, box([0.1, 0.012, -0.046], [0.033, 0.013, 0.034], 0.004));
/** Creases across the ankle and the toes. */
const slouch = (x, y, z) => crest(y * 34 + z * 5, (Math.abs(x) - 0.1) * 9, z * 9) * at(0.17, 0.09, y) * 1.3 + crest(z * 40, x * 14, y * 14) * at(0.1, 0.035, z) * 0.6;
/** Trousers end inside whatever covers the shin. */
const pants = (m, top, g, amp, col) => m.add({ mat: cloth, k: 0.028, mirror: true, tint: SECOND, col: (x, y, z) => { const n = 0.9 + 0.16 * noise(x * 26, y * 26, z * 26), s = Math.abs(z + 0.004) < 0.0018 && Math.abs(x) > 0.1 ? 0.6 : 1; return col.map((q) => q * n * s); } }, worn(leg(g).map((p) => cut(p, (x, y) => top - 0.03 - y)), amp, trouser));
function boots(m, o = {}) {
  const top = o.top ?? 0.27, col = o.col ?? [0.13, 0.085, 0.05], g = o.g ?? 0.004, w = o.wide ?? 0, calf = top > 0.3 ? shin(0.011 + g + w).slice(1) : [];
  m.add({ mat: leather, k: 0.028, mirror: true, col: (x, y, z) => (y > 0.1 && Math.abs(z + 0.012) < 0.0018 && Math.abs(x) > 0.1 ? col.map((c) => c * 0.5) : col) }, worn([...upper(g), ...[shaft(top + 0.05, g, w), ...calf].map((p) => cut(p, (x, y) => y - top))], 0.0042, slouch));
  sole(m); if (o.cuff !== false) m.add({ mat: leather, k: 0.02, mirror: true, bone: 'lowerleg', col: col.map((c) => c * 1.35) }, worn([shaft(top + 0.04, g + 0.0085, w + 0.004), ...calf].map((p, i) => { const d = i ? 0.0085 : 0; return { ...p, f: (x, y, z) => Math.max(Math.abs(p.f(x, y, z) - d) - 0.0042, y - top - 0.004, top - 0.05 - y + 0.006 * Math.sin(Math.atan2(x - 0.1, z) * 2)) }; }), 0.003, (x, y, z) => crest(Math.atan2(x - 0.1, z) * 3, y * 9, 3)));
  for (const y of o.straps ?? [0.125]) { const r = 0.05 + g + (y - 0.1) * 0.06; m.add({ mat: leather, mirror: true, bone: 'lowerleg', col: col.map((c) => c * 0.6) }, band([0.1, y, -0.013], r, r + 0.003, 0.008, 0.004, [y < 0.15 ? 0.3 : 0, 0, 0])); m.add({ mat: metal, mirror: true, bone: 'lowerleg', col: [0.42, 0.36, 0.26] }, cut(box([0.1 + r + 0.001, y, -0.006], [0.005, 0.0125, 0.0125], 0.003), (x, yy, z) => 0.0065 - Math.max(Math.abs(yy - y), Math.abs(z + 0.006)))); }
}
/** Strips of wool wound from the ankle to the knee. */
const winding = (m, y0, y1, col) => m.add({ mat: cloth, k: 0.02, mirror: true, col: (x, y, z) => { const v = (y * 21 + Math.atan2(Math.abs(x) - 0.1, z) / 6.283 + 40) % 1; return col.map((c) => c * (0.72 + 0.36 * v)); } }, shin(0.013).slice(1).map((p) => disp(cut(p, (x, y) => Math.max(y0 - y, y - y1)), 0.0058, (x, y, z) => (y * 21 + Math.atan2(Math.abs(x) - 0.1, z) / 6.283 + 40) % 1)));
const SKIN = (x, y, z) => { const r = 0.5 + 0.5 * noise(x * 14, y * 14, z * 14), vein = crest(x * 9, y * 26, z * 26) > 0.5 ? 0.93 : 1; return [(0.51 + r * 0.05) * vein, (0.29 + r * 0.03) * vein, (0.2 + r * 0.025) * vein]; };
const bare = (m, parts, o = {}) => m.add({ mat: skin, k: 0.02, mirror: true, col: SKIN, ...o }, parts);

// ---- what hangs from a belt --------------------------------------------------------------------------
function belt(m, y, rx, rz, h, col, o = {}) {
  const s = o.skin ?? { skin: trunk }, dark = col.map((c) => c * 0.55);
  m.add({ mat: leather, ...s, col: (x, yy) => (Math.abs(Math.abs(yy - y) - h * 0.72) < 0.0016 ? dark : col) }, band([0, y, 0], rx, rz, h, 0.0065));
  const q = o.buckle ?? 0.026, z = rz + 0.009; m.add({ mat: metal, ...s, col: o.brass ?? [0.48, 0.36, 0.18] }, cut(box([0, y, z], [q, q * 0.95, 0.0055], 0.005), (x, yy) => q * 0.62 - Math.max(Math.abs(x), Math.abs(yy - y))), cap([-q * 0.8, y, z + 0.004], [q * 0.9, y, z + 0.003], 0.0036));
  if (o.tail !== false) m.add({ mat: leather, ...s, col, k: 0.006 }, box([0.052, y - 0.0, z - 0.002], [0.03, h * 0.7, 0.004], 0.003, [0, 0.28, 0]), box([0.074, y - 0.062, rz * 0.96 + 0.006], [h * 0.62, 0.062, 0.004], 0.003, [0.06, 0.4, 0.06]));
}
const pouch = (m, x, y, z, yaw, s = 1, col = [0.17, 0.1, 0.055]) => { const e = [0, yaw, 0]; m.add({ mat: leather, bone: 'hips', k: 0.01, col }, box([x, y, z], [0.043 * s, 0.045 * s, 0.024 * s], 0.017 * s, e)); m.add({ mat: leather, bone: 'hips', k: 0.004, col: col.map((c) => c * 1.25) }, box([x + Math.sin(yaw) * 0.006, y + 0.018 * s, z + Math.cos(yaw) * 0.006], [0.046 * s, 0.03 * s, 0.026 * s], 0.014 * s, e)); m.add({ mat: metal, bone: 'hips', col: [0.46, 0.36, 0.2] }, ell([x + Math.sin(yaw) * 0.034 * s, y - 0.004, z + Math.cos(yaw) * 0.034 * s], [0.007, 0.007, 0.007])); };
const knife = (m, x, y, z, e, L = 0.2) => { const c = [x, y, z]; m.add({ mat: leather, bone: 'hips', col: [0.1, 0.06, 0.035], k: 0.004 }, box([c[0], c[1] - L * 0.5, c[2]], [0.017, L * 0.5, 0.009], 0.007, e)); m.add({ mat: wood, bone: 'hips', col: [0.2, 0.12, 0.06] }, box([c[0], c[1] + 0.045, c[2]], [0.0125, 0.045, 0.0105], 0.009, e)); m.add({ mat: metal, bone: 'hips', col: [0.42, 0.4, 0.36] }, box([c[0], c[1] + 0.001, c[2]], [0.026, 0.006, 0.0115], 0.004, e), box([c[0], c[1] + 0.092, c[2]], [0.0145, 0.007, 0.0125], 0.005, e)); };
const rivets = (m, bone, list, r = 0.0062, col = [0.5, 0.38, 0.2]) => m.add({ mat: metal, bone, mirror: true, col }, list.map((c) => ell(c, [r, r, r])));
/** Two sides of cloth drawn together by a cord. */
const lacing = (m, x0, y0, y1, zAt, n, col, o = {}) => { const p = []; for (let i = 0; i < n; i++) { const a = mix(y1, y0, i / n), b = mix(y1, y0, (i + 1) / n), w = x0; p.push(cap([-w, a, zAt(a) + 0.004], [w, b, zAt(b) + 0.005], 0.0028), cap([w, a, zAt(a) + 0.003], [-w, b, zAt(b) + 0.004], 0.0028)); } m.add({ mat: cloth, bone: 'chest', col, k: 0.002, ...o }, p); };
const glove = (m, col, o = {}) => { m.add({ mat: leather, k: 0.011, mirror: true, col }, fist(0.0025), wrist(0.004)); m.add({ mat: leather, bone: 'lowerarm', mirror: true, col: col.map((c) => c * 1.2) }, disp(shell(cut({ f: (x, y, z) => { const t = clamp((0.725 - x) / 0.115, 0, 1.2); return (Math.hypot(y - 1.47, z) - mix(0.034, o.flare ?? 0.058, t * t * 0.5 + t * 0.5)) * 0.9; }, c: [0.665, 1.47, 0], R: 0.1 }, (x) => Math.max(0.612 - x, x - 0.728)), 0.0032), 0.0016, (x, y, z) => (Math.abs(x - 0.622) < 0.004 ? 1 : 0))); };

const HIDE = (k = 1) => (x, y, z) => { const n = 0.72 + 0.6 * noise(x * 80, y * 22, z * 80) + 0.25 * noise(x * 9, y * 9, z * 9); return [0.16 * n * k, 0.112 * n * k, 0.076 * n * k]; };
const WOOL = (c, s = 26) => (x, y, z) => { const n = 0.9 + 0.16 * noise(x * s, y * s, z * s); return c.map((q) => q * n); };
const segs = (list, r) => (x, y) => { let d = 9; for (const [ax, ay, bx, by] of list) { const X = Math.abs(x), px = X - ax, py = y - ay, vx = bx - ax, vy = by - ay, t = clamp((px * vx + py * vy) / (vx * vx + vy * vy || 1), 0, 1); d = Math.min(d, Math.hypot(px - vx * t, py - vy * t)); } return d < r; };

// ---- line infantry: gambeson, mail, tabard (allies and the Crown share the cut, not the colour) -------------
export function soldier() {
  const m = new Model(), linen = [0.33, 0.29, 0.21], hide = [0.14, 0.088, 0.05], ring = [0.2, 0.2, 0.215];
  // quilted coat: rolls along the arms and down the skirt
  const roll = (x, y, z) => 0.9 * Math.pow(Math.abs(Math.cos(Math.atan2(z + 0.004, y - 1.47) * 5)), 0.45) - 0.4;
  m.add({ mat: cloth, k: 0.026, mirror: true, col: WOOL(linen) }, worn([...arm(0.012), ...forearm(0.011)].map((p) => cut(p, (x) => x - 0.69)), 0.0052, (x, y, z) => roll(x, y, z) + 0.5 * sleeve(x, y, z)));
  // the shirt shows at the sides only: under the tabard it would just push at it
  m.add({ mat: cloth, col: WOOL(linen), skin: legs }, drape(0.6, 1.0, [0.222, 0.188], [0.176, 0.138], 0.009, { fold: 0.006, n: 21, rag: 0.008, slit: (x, y) => 0.09 + (1.06 - y) * 0.05 - Math.abs(x) }));
  pants(m, 0.41, 0.011, 0.0065, [0.46, 0.44, 0.4]); winding(m, 0.15, 0.42, [0.24, 0.2, 0.14]);
  boots(m, { top: 0.2, straps: [0.118, 0.168], col: [0.12, 0.075, 0.042], cuff: false }); glove(m, [0.12, 0.075, 0.043]);
  // hauberk to the elbow and the thigh, its hem cut in points
  const dag = (v) => 0.02 * Math.abs(((v * 9 + 50) % 1) * 2 - 1);
  m.add({ mat: mail, k: 0.036, col: ring, skin: above, clean: true }, worn([...loose(0.017), ...both(arm(0.02).map((p) => cut(p, (x, y, z) => x - 0.372 - dag(Math.atan2(z, y - 1.47) * 0.55))))], 0.0038, sewn));
  m.add({ mat: mail, col: ring, skin: legs, clean: true }, drape(0.7, 1.0, [0.206, 0.172], [0.174, 0.136], 0.0072, { fold: 0.006, n: 9, slit: (x, y, z) => { const a = Math.atan2(x, z); return Math.max(0.705 + dag(a * 0.62) - y, 0.1 + (1.06 - y) * 0.05 - Math.abs(x)); } }));
  m.add({ mat: mail, k: 0.045, col: ring.map((c) => c * 1.18), skin: above, clean: true }, worn([...loose(0.031).slice(3), ...both(arm(0.031).slice(0, 2)), cap([0, 1.5, -0.012], [0, 1.6, 0], 0.092, 0.07)].map((p) => cut(p, (x, y, z) => Math.max(1.372 - y + Math.max(0, Math.abs(x) - 0.13) * 0.55 + dag(Math.atan2(x, z) * 0.7) * 0.9, Math.abs(x) - 0.262, y - 1.575))), 0.004, sewn));
  // tabard: a deer's antlers on the breast, a border sewn on
  const horns = segs([[0, 1.155, 0, 1.21], [0, 1.21, 0.036, 1.25], [0.036, 1.25, 0.06, 1.318], [0.043, 1.268, 0.082, 1.277], [0.024, 1.237, 0.022, 1.295], [0, 1.155, 0.024, 1.122], [0.024, 1.122, 0.05, 1.128]], 0.0072), arms = (x, y, z) => { const e = 0.66 + 0.08 * noise(x * 24, y * 24, z * 24), rim = Math.abs(x) > 0.108 || y < 0.54; return z > 0 && horns(x, y) ? [0.95, 0.88, 0.68] : rim ? [e * 0.52, e * 0.5, e * 0.46] : [e, e, e]; };
  m.add({ mat: cloth, tint: DYE, skin: trunk, col: arms, k: 0.03 }, worn(loose(0.0255).map((p) => cut(p, (x, y) => Math.max(1.03 - y, y - 1.44, Math.abs(x) - 0.132))), 0.0045, shirt));
  m.add({ mat: cloth, tint: DYE, skin: legs, col: arms }, drape(0.5, 1.045, [0.26, 0.234], [0.186, 0.15], 0.006, { fold: 0.012, n: 8, rag: 0.014, slit: (x, y) => Math.abs(x) - 0.134 - (1.06 - y) * 0.05 }));
  belt(m, 1.035, 0.197, 0.16, 0.021, hide, { buckle: 0.027 }); pouch(m, -0.17, 0.965, 0.1, -0.95); knife(m, 0.205, 1.0, 0.02, [0.12, 0, 0.1]);
  m.add({ mat: leather, col: hide, k: 0.004, skin: above }, cap([-0.125, 1.54, 0.02], [-0.085, 1.45, 0.138], 0.0115), cap([-0.085, 1.45, 0.138], [-0.005, 1.31, 0.166], 0.0115), cap([-0.005, 1.31, 0.166], [0.135, 1.09, 0.128], 0.0115), cap([-0.125, 1.54, 0.02], [-0.1, 1.48, -0.115], 0.0115), cap([-0.1, 1.48, -0.115], [0.135, 1.09, -0.12], 0.0115)); rivets(m, 'hips', [[0.1, 1.035, 0.147], [0.145, 1.035, 0.117]]);
  return m;
}

/** Distance to the outline of a flat shape. */
const outline = (P) => (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = x - P[i][0], wy = y - P[i][1], t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t)); const a = y >= P[i][1], b = y < P[j][1], c = ex * wy > ey * wx; if (a === b && b === c) s = -s; } return s * d; };
/** A wolf's head seen from the front, the half of it with x over zero: the whole, an ear from inside and an eye. */
const HEAD = outline([[-0.02, -0.062], [0, -0.062], [0.014, -0.044], [0.0215, -0.05], [0.026, -0.03], [0.041, -0.031], [0.039, -0.013], [0.0535, -0.007], [0.0415, 0.017], [0.0375, 0.059], [0.0145, 0.026], [0, 0.0225], [-0.02, 0.0225]]), EAR = outline([[0.034, 0.047], [0.0345, 0.022], [0.0205, 0.0275]]), LOOK = outline([[0.0095, 0.0035], [0.0275, 0.0145], [0.0245, 0.0025], [0.0165, -0.0005]]);

// ---- guardian: wolf-crested plate ------------------------------------------------------------------------------
export function guardian() {
  const m = new Model(), steel = [0.44, 0.45, 0.47], brass = [0.52, 0.37, 0.17], ring = [0.21, 0.21, 0.225], hide = [0.12, 0.078, 0.046], dim = (k) => steel.map((c) => c * k), dome = (i) => ell([0.2 + i * 0.024, 1.482 - i * 0.004, -0.01], [0.104 - i * 0.004, 0.105 - i * 0.007, 0.115 - i * 0.007], [0, 0, -0.2]), under = (i) => (x, y) => 1.452 - y - i * 0.002 + (x - 0.2) * 0.12;
  m.add({ mat: mail, k: 0.045, col: ring, clean: true }, torso(0.008), neck(0.004)); m.add({ mat: mail, k: 0.035, mirror: true, col: ring, clean: true }, worn(arm(0.007), 0.003, sleeve));
  m.add({ mat: leather, k: 0.03, mirror: true, col: hide }, worn([...forearm(0.006), ...leg(0.008)], 0.004, (x, y, z) => (y > 1.2 ? sleeve : trouser)(x, y, z)));
  // cuirass: fluted, keeled, narrow in the waist and rolled at the edges
  const crested = (x, y) => Math.abs(x) < 0.07 && Math.abs(y - 1.35) < 0.08; m.focus = (x, y, z) => z > 0.1 && Math.abs(x) < 0.064 && Math.abs(y - 1.349) < 0.072;
  const wolf = (x, y) => {
    const X = Math.abs(x), Y = y - 1.35, d = HEAD(X, Y); if (d > 0) return -0.3 * smooth(0.0065, 0.0005, d); const lit = (v, r) => smooth(r, 0, v), t = Math.min(1, Math.max(0, (X - 0.005) / 0.03));
    return 0.75 * smooth(0, 0.0042, -d) + 0.85 * lit(Math.hypot(X * 1.15, Math.max(0, Math.abs(Y + 0.021) - 0.022)), 0.0125) + 0.45 * lit(Math.abs(Y - 0.0125 - t * 0.0115), 0.006) * smooth(0.043, 0.03, X) + 0.4 * lit(Math.hypot((X - 0.029) / 1.5, Y + 0.0125), 0.01) - 0.85 * smooth(0.0012, -0.0012, LOOK(X, Y)) - 0.6 * smooth(0.001, -0.003, EAR(X, Y)) + 0.35 * lit(Math.hypot(X / 1.4, Y + 0.0425), 0.006);
  };
  const flute = (x, y, z) => { if (z < 0.02) return 0; const u = x / (0.55 + (y - 1.1) * 1.3), c = Math.cos(u * 62), plain = 1 - smooth(0.085, 0.06, Math.hypot(x, y - 1.35)); return (crested(x, y) ? wolf(x, y) : 0) + plain * (Math.max(0, 1 - Math.abs(x) * 22) * 1.1 + (y < 1.36 && Math.abs(x) < 0.125 ? Math.max(0, c) ** 6 * 0.5 * smooth(1.37, 1.3, y) : 0)) + (1 - plain) * 0.35; };
  const gilt = (x, y, z) => { if (z < 0.1 || !crested(x, y)) return steel; const X = Math.abs(x), Y = y - 1.35, d = HEAD(X, Y); if (d > 0) return dim(1 - 0.72 * smooth(0.004, 0.001, d)); return LOOK(X, Y) < 0.0004 || Math.hypot(X / 1.35, Y + 0.0425) < 0.0052 ? [0.03, 0.021, 0.012] : EAR(X, Y) < 0 ? [0.17, 0.11, 0.045] : brass.map((c) => c * (1.12 - 0.3 * smooth(0.02, 0.05, X))); };
  m.add({ mat: metal, k: 0.03, bone: 'chest', col: gilt }, cut(disp(ell([0, 1.33, 0.0], [0.195, 0.2, 0.15]), 0.0085, flute), (x, y) => Math.max(1.15 - y + Math.abs(x) * 0.25, y - 1.488 + Math.abs(x) * 0.12 - 0.02)), cut(ell([0, 1.3, -0.013], [0.191, 0.19, 0.146]), (x, y, z) => Math.max(1.15 - y + Math.abs(x) * 0.25, y - 1.488 + Math.abs(x) * 0.12 - 0.02, z)), cut(ell([0, 1.16, 0.002], [0.17, 0.09, 0.133]), (x, y) => Math.max(1.12 - y, y - 1.21)));
  m.add({ mat: metal, k: 0.004, bone: 'chest', col: brass }, band([0, 1.158, 0.002], 0.174, 0.136, 0.0075, 0.0055), { ...cap([0.0, 1.461, 0.1265], [0.042, 1.466, 0.108], 0.0088), ...M }, { ...cap([0.042, 1.466, 0.108], [0.078, 1.4725, 0.0895], 0.0088), ...M }, { ...cap([0.078, 1.4725, 0.0895], [0.118, 1.479, 0.054], 0.0088), ...M });
  rivets(m, 'chest', [[0.05, 1.445, 0.14], [0.1, 1.44, 0.122], [0.15, 1.2, 0.082], [0.163, 1.26, 0.075]]);
  for (let i = 0; i < 4; i++) m.add({ mat: metal, bone: i > 1 ? 'hips' : 'spine', col: dim(0.96 - i * 0.04), k: 0.003 }, band([0, 1.128 - i * 0.031, 0], 0.169 + i * 0.0045, 0.132 + i * 0.0045, 0.0175, 0.0042, [0.02 + i * 0.012, 0, 0]), band([0, 1.112 - i * 0.031, 0], 0.172 + i * 0.0045, 0.135 + i * 0.0045, 0.0018, 0.0055, [0.02 + i * 0.012, 0, 0]));
  belt(m, 1.006, 0.193, 0.156, 0.02, [0.17, 0.095, 0.045], { buckle: 0.031, brass, tail: false }); pouch(m, -0.186, 0.93, 0.055, -1.25, 0.9);
  // surcoat below, with a sewn hem, and plates over the thighs
  const coat = (x, y, z) => { const e = 0.64 + 0.08 * noise(x * 24, y * 24, z * 24); return y < 0.545 ? [e * 1.35, e * 1.2, e * 0.8] : [e, e, e]; };
  m.add({ mat: cloth, tint: DYE, col: coat, skin: cleft }, drape(0.5, 1.0, [0.256, 0.23], [0.186, 0.149], 0.0065, { fold: 0.0145, n: 8, rag: 0.012, slit: (x, y) => 0.05 * smooth(0.92, 0.5, y) + 0.004 - Math.abs(x) }));
  const tasset = cleft, fold = (y) => { const k = (0.982 - y) / 0.0435; return k - Math.floor(k); };
  m.add({ mat: metal, col: (x, y) => dim((fold(y) < 0.1 ? 0.34 : 1) * (1 - 0.22 * (0.98 - y))), k: 0.003, skin: tasset }, disp(lame(0.894, 0.2215, 0.1865, 0.088, 0.29, 1.16, 0.0075, 0.26), 0.0052, (x, y) => fold(y) + (fold(y) > 0.8 ? 0.45 : 0) - 0.4));
  m.add({ mat: metal, col: brass, skin: tasset }, [0, 1, 2, 3].flatMap((i) => [0.37, 1.07].map((a) => { const y = 0.956 - i * 0.0435, g = (0.894 - y) * 0.26; return { ...ell([Math.sin(a) * (0.2285 + g * 1.19), y, Math.cos(a) * (0.1935 + g)], [0.0058, 0.0058, 0.0058]), ...M }; })));
  // shoulders: five lames, each with its rolled lip and its rivet
  for (let i = 0; i < 5; i++) m.add({ mat: metal, bone: 'upperarm', mirror: true, k: 0.003, col: dim(1.02 - i * 0.035) }, cut(dome(i), (x, y) => Math.max(under(i)(x, y), 0.15 + i * 0.026 - x, x - 0.238 - i * 0.026)), cut({ ...dome(i), f: (x, y, z) => dome(i).f(x, y, z) - 0.0028 }, (x, y) => Math.max(under(i)(x, y), Math.abs(x - 0.235 - i * 0.026) - 0.0036)));
  rivets(m, 'upperarm', [0, 1, 2, 3, 4].flatMap((i) => [[0.222 + i * 0.0245, 1.52 - i * 0.004, 0.083 - i * 0.005]]), 0.0055, brass);
  // arms: vambrace with a ridge and hinges, elbow with a wing
  m.add({ mat: metal, bone: 'lowerarm', mirror: true, k: 0.004, col: steel }, cut(disp(cap([0.52, 1.4665, -0.005], [0.72, 1.47, 0], 0.0585, 0.0415), 0.005, (x, y, z) => Math.max(0, 1 - Math.abs(z) * 40) * (y > 1.47 ? 1 : 0)), (x) => Math.max(0.53 - x, x - 0.708)), cut(cap([0.5, 1.4665, -0.004], [0.75, 1.47, 0], 0.0645, 0.0445), (x) => Math.min(Math.abs(x - 0.537) - 0.0045, Math.abs(x - 0.7) - 0.004)));
  m.add({ mat: metal, bone: 'lowerarm', mirror: true, col: brass }, box([0.57, 1.47, 0.0545], [0.012, 0.007, 0.004], 0.002), box([0.66, 1.47, 0.0475], [0.012, 0.007, 0.004], 0.002)); m.add({ mat: metal, bone: 'lowerarm', mirror: true, k: 0.012, col: steel }, ell([0.465, 1.472, -0.012], [0.049, 0.055, 0.058]), ell([0.462, 1.47, -0.074], [0.028, 0.036, 0.018]), ell([0.468, 1.474, 0.05], [0.036, 0.04, 0.011]));
  m.add({ mat: leather, k: 0.011, mirror: true, col: [0.09, 0.062, 0.04] }, fist(0.0025), wrist(0.004)); m.add({ mat: metal, bone: 'hand', mirror: true, k: 0.003, col: steel }, disp(cut(shell(box([0.772, 1.474, 0], [0.05, 0.023, 0.047], 0.02), 0.003), (x, y) => 1.473 - y), 0.0018, (x) => Math.cos((x - 0.77) * 260)));
  for (const z of [-0.034, -0.0115, 0.011, 0.0325]) m.add({ mat: metal, bone: 'hand', mirror: true, col: dim(0.95) }, cut(ell([0.832, 1.475, z], [0.019, 0.013, 0.0102]), (x, y) => 1.473 - y), cut(ell([0.857, 1.447, z], [0.0105, 0.018, 0.0098]), (x) => 0.854 - x));
  // legs: cuisse, knee with its fan, greave with a shin ridge, shoe of lames
  m.add({ mat: metal, bone: 'upperleg', mirror: true, col: dim(0.96) }, cut(shell(cap([0.098, 0.8, 0.012], [0.101, 0.545, 0.02], 0.09, 0.069), 0.0042), (x, y, z) => Math.max(y - 0.78, 0.548 - y, 0.012 - z)));
  m.add({ mat: metal, bone: 'lowerleg', mirror: true, k: 0.004, col: steel }, cut(disp(cap([0.101, 0.46, 0.006], [0.1, 0.12, -0.012], 0.067, 0.05), 0.006, (x, y, z) => (z > 0 ? Math.max(0, 1 - Math.abs(x - 0.1) * 48) : 0)), (x, y) => Math.max(0.118 - y, y - 0.455)), cut(cap([0.101, 0.46, 0.006], [0.1, 0.12, -0.012], 0.07, 0.054), (x, y) => Math.min(Math.abs(y - 0.45) - 0.004, Math.abs(y - 0.123) - 0.004)));
  m.add({ mat: metal, bone: 'lowerleg', mirror: true, k: 0.01, col: dim(1.05) }, ell([0.1, 0.505, 0.034], [0.061, 0.06, 0.054]), disp(ell([0.156, 0.505, 0.012], [0.012, 0.043, 0.04]), 0.003, (x, y, z) => Math.cos(Math.atan2(y - 0.505, z) * 9)), box([0.1, 0.505, 0.088], [0.004, 0.036, 0.005], 0.003));
  m.add({ mat: leather, mirror: true, bone: 'lowerleg', col: [0.075, 0.05, 0.032] }, band([0.1, 0.4, -0.002], 0.068, 0.07, 0.007, 0.004), band([0.1, 0.2, -0.008], 0.0585, 0.06, 0.007, 0.004));
  m.add({ mat: leather, k: 0.02, mirror: true, col: hide }, upper(0.002)); sole(m); const lap = (z) => { const k = (z - 0.004) / 0.0265; return k - Math.floor(k); }; m.add({ mat: metal, mirror: true, k: 0.022, col: (x, y, z) => dim(lap(z) > 0.9 ? 0.34 : 1.02 - z * 0.6) }, ...[upper(0.0068)].map((l) => l.slice(1).map((p) => disp(cut(p, (x, y, z) => Math.max(0.021 - y, 0.012 - z)), 0.0034, (x, y, z) => 1 - lap(z)))));
  // wolf pelt over the shoulders
  const pelt = (x, y, z) => { const n = 0.75 + 0.55 * noise(x * 70, y * 25, z * 70) + 0.25 * noise(x * 12, y * 12, z * 12); return [0.062 * n, 0.057 * n, 0.053 * n]; };
  m.add({ mat: fur, bone: 'chest', k: 0.03, col: pelt }, furry({ ...cap([0.0, 1.535, -0.082], [0.16, 1.515, -0.058], 0.05, 0.044), ...M }, 0.007, 58), furry({ ...cap([0.16, 1.515, -0.058], [0.135, 1.482, 0.072], 0.041, 0.027), ...M }, 0.007, 58), furry(ell([0, 1.42, -0.135], [0.13, 0.1, 0.035]), 0.008, 50));
  m.add({ mat: metal, bone: 'chest', k: 0.004, col: brass }, { ...ell([0.112, 1.462, 0.108], [0.0235, 0.0235, 0.0125], [-0.2, 0.55, 0]), ...M });
  m.add({ mat: metal, bone: 'chest', k: 0.004, col: (x, y) => brass.map((c) => c * (Math.abs(((Math.abs(x) * 95) % 1) - 0.5) < 0.17 ? 0.4 : 1.05)) }, { ...cap([0, 1.4365, 0.1375], [0.036, 1.4385, 0.1275], 0.0066), ...M }, { ...cap([0.036, 1.4385, 0.1275], [0.074, 1.4465, 0.1125], 0.0066), ...M }, { ...cap([0.074, 1.4465, 0.1125], [0.108, 1.46, 0.104], 0.0066), ...M });
  return m;
}

// ---- berserker: bare arms, hides and iron ---------------------------------------------------------------------------
export function berserker() {
  const m = new Model(), hide = HIDE(), jerkin = (x, y, z) => { const n = 0.86 + 0.26 * noise(x * 30, y * 30, z * 30); return [0.155 * n, 0.098 * n, 0.058 * n]; };
  // woad on the arms: bands and a coil
  const paintd = (x, y, z) => { const c = SKIN(x, y, z), X = Math.abs(x), a = Math.atan2(z, y - 1.47), on = (Math.abs(X - 0.335 - 0.012 * Math.sin(a * 6)) < 0.0062 || Math.abs(X - 0.358 - 0.012 * Math.sin(a * 6)) < 0.0042 || (X > 0.225 && X < 0.32 && Math.abs((((X * 24 + a / 6.283) % 1) + 1) % 1 - 0.5) < 0.13)) && x > 0; return on ? c.map((q, i) => mix(q, [0.06, 0.1, 0.19][i], 0.72)) : c; };
  m.add({ mat: skin, k: 0.02, mirror: true, col: paintd, clean: true }, arm(0.005, 1.2), forearm(0.003, 1.16)); bare(m, fist(0.0015), { k: 0.009 }); bare(m, [wrist(0.004)]); m.add({ mat: skin, k: 0.04, col: SKIN }, neck(0.004)); m.add({ mat: skin, k: 0.03, col: SKIN }, torso(0.004));
  // leather jerkin laced over the chest, open at the neck
  const vee = (x, y, z) => (z > 0.02 ? 0.055 - Math.abs(x) * 1.6 - (1.47 - y) * 0.42 : -1);
  m.add({ mat: leather, k: 0.045, col: (x, y, z) => (Math.abs(Math.abs(x) - 0.105 - (y - 1.3) * 0.1) < 0.0022 ? [0.05, 0.03, 0.02] : jerkin(x, y, z)), skin: trunk }, worn(torso(0.019).map((p) => cut(p, (x, y, z) => Math.max(y - 1.487, Math.abs(x) - 0.182, vee(x, y, z)))), 0.0055, shirt)); lacing(m, 0.021, 1.27, 1.4, (y) => 0.139 - (y - 1.3) * 0.12, 4, [0.4, 0.33, 0.22]);
  pants(m, 0.42, 0.015, 0.0075, [0.36, 0.33, 0.29]);
  // boots of hide tied with straps
  boots(m, { top: 0.42, g: 0.006, straps: [], cuff: false, col: [0.14, 0.088, 0.05] });
  m.add({ mat: fur, bone: 'lowerleg', mirror: true, col: HIDE(1.7) }, furry(band([0.1, 0.42, -0.008], 0.069, 0.075, 0.022, 0.012), 0.015, 72)); m.add({ mat: fur, bone: 'foot', mirror: true, col: HIDE(1.6) }, furry(band([0.1, 0.122, -0.018], 0.06, 0.063, 0.016, 0.009), 0.013, 72));
  for (let i = 0; i < 6; i++) m.add({ mat: leather, bone: 'lowerleg', mirror: true, col: [0.2 - (i % 2) * 0.05, 0.125 - (i % 2) * 0.03, 0.07] }, band([0.1, 0.165 + i * 0.041, -0.015 + i * 0.0015], 0.0625 + i * 0.0025, 0.0635 + i * 0.0025, 0.0075, 0.0045, [0.26 * (i % 2 ? 1 : -1), 0, 0.3 * (i % 2 ? 1 : -1)]));
  // kilt of cloth under strips of hide
  m.add({ mat: cloth, tint: DYE, col: (x, y, z) => { const e = 0.62 + 0.08 * noise(x * 26, y * 26, z * 26); return y < 0.585 ? [e * 0.5, e * 0.48, e * 0.44] : [e, e, e]; }, skin: legs }, drape(0.55, 1.02, [0.252, 0.216], [0.178, 0.138], 0.007, { fold: 0.028, n: 8, rag: 0.03 }));
  // tongues of leather, cut to follow every fold of the cloth
  const off = (x, z) => { const a = (Math.atan2(x, z) / 6.2832) * 11 + 40.5; return 0.5 - Math.abs((a % 1) - 0.5); }, half = (y) => 0.2 + 0.05 * smooth(0.7, 0.96, y), tongue = drape(0.55, 1.02, [0.2645, 0.2285], [0.1905, 0.1505], 0.0056, { fold: 0.028, n: 8, slit: (x, y, z) => { const d = off(x, z), w = half(y); return Math.max((d - w) * 0.13, 0.642 + (d / w) ** 2 * 0.034 + 0.007 * noise(x * 60, y * 60, z * 60) - y, y - 0.985); } });
  m.add({ mat: leather, col: (x, y, z) => { const d = off(x, z) / half(y), n = 0.86 + 0.28 * noise(x * 34, y * 34, z * 34), line = Math.abs(d - 0.74) < 0.055 || (d < 0.74 && Math.abs(y - 0.905) < 0.0025); return line ? [0.045, 0.028, 0.018] : [0.185 * n, 0.112 * n, 0.063 * n]; }, skin: legs }, tongue);
  m.add({ mat: metal, skin: legs, col: [0.42, 0.36, 0.27] }, [0.692, 0.925].flatMap((y) => Array.from({ length: 11 }, (_, i) => { const a = ((i + 0.5) / 11) * 6.2832, s = Math.sin(a), c = Math.cos(a); let r = 0.36; for (let k = 0; k < 80; k++) { const d = tongue.f(s * r, y, c * r); if (d < 0.0006) break; r -= d * 0.8; } return ell([s * r, y, c * r], [0.0078, 0.0078, 0.0078]); })));
  m.add({ mat: fur, skin: trunk, col: HIDE(1.6) }, furry(band([0, 1.088, 0], 0.176, 0.139, 0.014, 0.013), 0.015, 72), furry(band([0, 0.966, 0], 0.196, 0.156, 0.02, 0.013), 0.015, 72));
  m.add({ mat: leather, skin: trunk, col: (x, y, z) => (Math.abs(Math.abs(y - 1.03) - 0.037) < 0.0022 || Math.abs(((Math.atan2(x, z) * 9 + 60) % 1) - 0.5) * 0.02 + Math.abs(y - 1.03) * 0.3 < 0.0012 ? [0.08, 0.04, 0.02] : [0.24, 0.12, 0.058]) }, disp(band([0, 1.03, 0], 0.189, 0.149, 0.048, 0.0085), 0.0028, (x, y) => (Math.abs(Math.abs(y - 1.03) - 0.043) < 0.004 ? 1 : 0)));
  m.add({ mat: metal, skin: trunk, col: [0.4, 0.37, 0.33] }, disp(ell([0, 1.03, 0.158], [0.046, 0.046, 0.014]), 0.0035, (x, y) => { const r = Math.hypot(x, y - 1.03), a = Math.atan2(x, y - 1.03); return Math.cos(r * 300) * 0.6 + (r < 0.034 && r > 0.012 ? Math.cos(a * 4 + r * 160) : 0); }));
  m.add({ mat: metal, skin: trunk, mirror: true, col: [0.42, 0.36, 0.27] }, [2, 3, 4, 5].map((i) => { const a = i * 0.27; return ell([Math.sin(a) * 0.199, 1.03, Math.cos(a) * 0.158], [0.0095, 0.0095, 0.0095]); }));
  // harness, a string of teeth, bracers
  m.add({ mat: leather, col: [0.2, 0.105, 0.052], k: 0.004, skin: trunk }, cap([0.13, 1.5, 0.085], [-0.06, 1.28, 0.146], 0.0135), cap([-0.06, 1.28, 0.146], [-0.158, 1.1, 0.082], 0.0135), cap([0.13, 1.5, -0.085], [-0.15, 1.1, -0.095], 0.0135)); m.add({ mat: metal, bone: 'chest', col: [0.4, 0.37, 0.33] }, cut(box([0.036, 1.394, 0.134], [0.021, 0.024, 0.006], 0.006, [-0.2, 0, 0.75]), (x, y) => 0.0115 - Math.max(Math.abs(x - 0.036), Math.abs(y - 1.394))));
  m.add({ mat: stone, bone: 'chest', col: [0.62, 0.56, 0.42] }, [-3, -2, -1, 0, 1, 2, 3].map((i) => cap([i * 0.02, 1.415 + Math.abs(i) * 0.011, 0.128 - Math.abs(i) * 0.005], [i * 0.022, 1.386 + Math.abs(i) * 0.011, 0.133 - Math.abs(i) * 0.005], 0.0052, 0.0016)));
  m.add({ mat: leather, bone: 'lowerarm', mirror: true, k: 0.003, col: (x, y, z) => (Math.abs(z) < 0.004 && y < 1.47 ? [0.06, 0.035, 0.02] : [0.22, 0.115, 0.056]) }, cut(cap([0.52, 1.47, -0.006], [0.72, 1.47, 0], 0.06, 0.0425), (x) => Math.max(0.538 - x, x - 0.7)), cut(cap([0.52, 1.47, -0.006], [0.72, 1.47, 0], 0.0632, 0.0457), (x) => Math.min(Math.abs(x - 0.56) - 0.007, Math.abs(x - 0.62) - 0.007, Math.abs(x - 0.68) - 0.006)));
  m.add({ mat: metal, bone: 'lowerarm', mirror: true, col: [0.44, 0.38, 0.29] }, [0.59, 0.65].flatMap((x) => [[-0.024], [0.0], [0.024]].map(([z]) => ell([x, 1.47 + 0.0515 - (x - 0.59) * 0.08 - Math.abs(z) * 0.24, z], [0.0065, 0.0065, 0.0065])))); m.add({ mat: fur, bone: 'lowerarm', mirror: true, col: HIDE(1.7) }, furry(band([0.53, 1.47, -0.008], 0.062, 0.062, 0.015, 0.011, [0, 0, Math.PI / 2]), 0.013, 75));
  // what is seen between the locks, which are made on the device
  m.add({ mat: fur, k: 0.05, col: HIDE(0.42) }, { ...furry(ell([0.15, 1.52, -0.02], [0.112, 0.068, 0.112], [0, 0, -0.25]), 0.008, 40), bone: 'chest', ...M }, { ...furry(ell([0, 1.46, -0.105], [0.18, 0.13, 0.06]), 0.01, 40), bone: 'chest' }, { ...furry(ell([0, 1.31, -0.125], [0.12, 0.145, 0.038]), 0.01, 40), bone: 'chest' }, { ...furry(cap([0.115, 1.49, 0.075], [0.096, 1.39, 0.122], 0.042, 0.024), 0.01, 42), bone: 'chest', ...M });
  return m;
}

// ---- arcanist: long coat, capelet, brimmed hat ------------------------------------------------------------------------
export function arcanist() {
  const pin = front(loose(0.032), 0, 1.452) + 0.004, m = new Model(), wool = (x, y, z) => { const n = 0.58 + 0.08 * noise(x * 24, y * 24, z * 24); return armhole(x, y, z) ? [n * 0.6, n * 0.6, n * 0.6] : [n, n, n]; }, taupe = [0.2, 0.165, 0.125], gold = [0.62, 0.45, 0.17];
  /** A border embroidered along a hem: waves and points of gold thread. */
  const hem = (d, s) => { if (d < 0 || d > 0.05) return 0; const v = Math.abs(((s * 16 + 40) % 1) - 0.5); return Math.abs(d - 0.006) < 0.0026 || Math.abs(d - 0.044) < 0.0026 || Math.abs(d - 0.014 - v * 0.044) < 0.0028 || Math.hypot((v - 0.02) / 16, d - 0.034) < 0.0036 ? 1 : 0; };
  m.add({ mat: cloth, tint: DYE, k: 0.038, col: wool, skin: above }, worn([...loose(0.016), ...both([...arm(0.013, 0.97), ...forearm(0.015, 0.98)].map((p) => cut(p, (x) => x - 0.7)))], 0.0066, sewn)); m.add({ mat: skin, col: SKIN }, neck());
  m.add({ mat: cloth, col: [0.44, 0.4, 0.33], skin: () => ({ chest: 0.8, head: 0.2 }) }, disp(cut(shell(cap([0, 1.47, -0.01], [0, 1.58, 0], 0.074, 0.067), 0.005), (x, y) => Math.max(1.478 - y, y - 1.552 - 0.012 * Math.cos(Math.atan2(x, 1)))), 0.003, (x, y, z) => crest(Math.atan2(x, z) * 4, y * 30, 2)));
  m.add({ mat: leather, bone: 'lowerarm', mirror: true, k: 0.004, col: (x, y, z) => (hem(Math.abs(x) - 0.642, Math.atan2(z, y - 1.47) * 0.26) ? gold : taupe) }, cut(cap([0.6, 1.47, 0], [0.73, 1.47, 0], 0.058, 0.063), (x) => Math.max(0.636 - x, x - 0.726)), cut(cap([0.6, 1.47, 0], [0.73, 1.47, 0], 0.061, 0.0665), (x) => Math.min(Math.abs(x - 0.64) - 0.004, Math.abs(x - 0.722) - 0.004))); m.add({ mat: leather, k: 0.01, col: [0.1, 0.07, 0.048] }, only(-1, [...fist(0.0018), wrist(0.002)]), only(1, [...palm(0.0018), wrist(0.002)]));
  pants(m, 0.42, 0.01, 0.0055, [0.38, 0.36, 0.33]); boots(m, { top: 0.42, g: 0.006, straps: [0.13, 0.34], col: [0.15, 0.098, 0.058], wide: 0.003 });
  // long coat, open in front, lined and embroidered
  const open = (x, y, z) => (z > 0 ? 0.012 + smooth(0.98, 0.45, y) * 0.075 - Math.abs(x) : -1);
  m.add({ mat: cloth, tint: DYE, skin: legs, col: (x, y, z) => { const side = z > 0 ? -open(x, y, z) : 1, a = Math.atan2(x, z); return hem(y - 0.462 + (z > 0 && side < 0.06 ? 9 : 0), a * 0.27) || (z > 0 && hem(side - 0.004, y)) ? gold.map((q) => q * 1.6) : wool(x, y, z); } }, drape(0.44, 1.04, [0.292, 0.268], [0.176, 0.138], 0.0075, { fold: 0.022, n: 9, rag: 0.006, slit: open }));
  m.add({ mat: leather, skin: trunk, col: (x, y) => (hem(Math.abs(x) > 0.05 ? -1 : 0.058 - Math.abs(x), y) ? gold : taupe) }, loose(0.0265).map((p) => cut(p, (x, y, z) => Math.max(Math.abs(x) - 0.058, 0.02 - z, 1.05 - y, y - 1.49))));
  for (let i = 0; i < 5; i++) { const y = 1.365 - i * 0.07, z = front(loose(0.0265), 0.03, y) + 0.003; m.add({ mat: metal, skin: trunk, col: gold, k: 0.003 }, ell([0.03, y, z - 0.001], [0.0085, 0.0085, 0.005]), ell([-0.03, y, z - 0.001], [0.0085, 0.0085, 0.005]), cap([-0.03, y, z], [0.03, y, z], 0.0028)); }
  // belts, a book on a chain, two vials and a roll of parchment
  belt(m, 1.035, 0.186, 0.149, 0.021, [0.2, 0.1, 0.048], { buckle: 0.028, brass: gold }); m.add({ mat: leather, bone: 'hips', col: [0.17, 0.088, 0.045] }, band([0, 0.998, 0], 0.198, 0.16, 0.011, 0.005, [0, 0, 0.12])); pouch(m, -0.165, 0.95, 0.118, -0.75, 1.05);
  m.add({ mat: leather, bone: 'hips', col: [0.24, 0.07, 0.045], k: 0.002 }, cut(box([0.212, 0.91, 0.03], [0.024, 0.066, 0.05], 0.006, [0.1, 0, 0.05]), (x, y, z) => -box([0.216, 0.91, 0.035], [0.017, 0.06, 0.05], 0.002, [0.1, 0, 0.05]).f(x, y, z))); m.add({ mat: cloth, bone: 'hips', col: [0.62, 0.55, 0.4] }, box([0.213, 0.91, 0.032], [0.0165, 0.06, 0.047], 0.002, [0.1, 0, 0.05])); m.add({ mat: metal, bone: 'hips', col: gold }, box([0.239, 0.91, 0.03], [0.002, 0.012, 0.012], 0.002, [0.1, 0, 0.05]), cap([0.205, 1.03, 0.045], [0.21, 0.975, 0.035], 0.0036));
  for (const [x, z, c] of [[0.115, 0.15, [0.1, 0.42, 0.5]], [0.145, 0.133, [0.5, 0.16, 0.1]]]) { m.add({ mat: glow, bone: 'hips', col: c }, cap([x, 0.985, z], [x, 0.957, z], 0.0105, 0.0125)); m.add({ mat: wood, bone: 'hips', col: [0.3, 0.2, 0.1] }, cap([x, 1.0, z], [x, 1.012, z], 0.0065)); }
  m.add({ mat: cloth, bone: 'hips', col: [0.58, 0.5, 0.35] }, cap([-0.08, 1.0, -0.17], [0.09, 1.012, -0.172], 0.02)); m.add({ mat: leather, bone: 'hips', col: [0.2, 0.1, 0.05] }, band([-0.04, 1.003, -0.171], 0.0225, 0.0225, 0.006, 0.003, [0, 0, 1.5]), band([0.05, 1.009, -0.172], 0.0225, 0.0225, 0.006, 0.003, [0, 0, 1.5]));
  mantle(m, 0.032, { hem: 1.225, tint: DYE, amp: 0.0085, open: 0.012, col: (x, y, z) => { const d = y - 1.225 - Math.max(0, Math.abs(x) - 0.11) * 0.62, a = Math.atan2(x, z); return hem(d, a * 0.24) ? gold.map((q) => q * 1.6) : wool(x, y, z).map((c) => c * 1.06); } });
  m.add({ mat: cloth, tint: DYE, col: wool, skin: () => ({ chest: 0.75, head: 0.25 }) }, cut(shell(cap([0, 1.5, -0.018], [0, 1.66, -0.045], 0.086, 0.112), 0.0065), (x, y, z) => Math.max(1.515 - y, y - 1.6 + z * 0.75, z > 0.02 ? 0.03 + (y - 1.5) * 0.35 - Math.abs(x) : -1)));
  m.add({ mat: metal, bone: 'chest', col: gold, k: 0.004 }, disp(ell([0, 1.452, pin], [0.021, 0.021, 0.0095], [-0.3, 0, 0]), 0.002, (x, y) => Math.cos(Math.hypot(x, y - 1.452) * 500)), { ...cap([0.018, 1.453, pin - 0.001], [0.062, 1.462, front(loose(0.032), 0.062, 1.462) + 0.003], 0.0038), ...M }); m.add({ mat: glow, bone: 'chest', col: [0.12, 0.4, 0.62] }, ell([0, 1.453, pin + 0.008], [0.0085, 0.0085, 0.005]));
  return m;
}
/** A short cape that lies on the shoulders: the body itself, one finger further out. */
function mantle(m, g, o) {
  const fall = (x, y, z) => { const a = Math.atan2(x, z), d = smooth(1.5, 1.26, y); return (Math.sin(a * 9 + noise(x * 5, y * 4, z * 5) * 2.2) * 0.75 + 0.35 * crest(a * 3, y * 7, 2)) * d; };
  m.add({ mat: cloth, tint: o.tint ?? 0, k: 0.06, col: o.col, skin: above }, worn([...loose(g).slice(3).map((p) => ({ ...p, R: p.R + 0.03, f: (x, y, z) => p.f(x, y, z) - smooth(1.47, 1.2, y) * 0.026 })), ...both(arm(g + 0.004).slice(0, 2)), cap([0, 1.5, -0.012], [0, 1.56, -0.004], 0.1, 0.08)].map((p) => cut(p, (x, y, z) => Math.max(o.hem - y + Math.max(0, Math.abs(x) - 0.11) * 0.62, Math.abs(x) - 0.345, y - 1.555, o.open && z > 0 ? o.open + (1.5 - y) * 0.12 - Math.abs(x) : -1))), o.amp ?? 0.007, fall));
}

// ---- people who do not fight ---------------------------------------------------------------------------------------------
const LINEN = [0.52, 0.47, 0.37];
/** The end of a shirt sleeve, gathered in a band. */
const gather = (m, x, r) => m.add({ mat: cloth, bone: 'lowerarm', mirror: true, col: WOOL(LINEN) }, disp(band([x, 1.47, 0], r, r, 0.012, 0.0045, [0, 0, Math.PI / 2]), 0.0022, (X, y, z) => crest(Math.atan2(z, y - 1.47) * 4, X * 30, 1)));
/** Shirt, wool tunic, belt, trousers and wound legs. */
export function tunic() {
  const m = new Model(), wool = (x, y, z) => { const e = 0.6 + 0.09 * noise(x * 30, y * 30, z * 30), X = Math.abs(x), rim = y < 0.665 || (X > 0.375 && X < 0.402) || (z > 0 && y > 1.3 && X < 0.03 + (y - 1.36) * 0.09); return rim ? [e * 1.4, e * 1.28, e] : armhole(x, y, z) ? [e * 0.6, e * 0.6, e * 0.6] : [e, e, e]; };
  bare(m, palm(), { k: 0.008 }); bare(m, [wrist(0.001)]); m.add({ mat: skin, col: SKIN }, neck());
  m.add({ mat: cloth, k: 0.028, mirror: true, col: WOOL(LINEN) }, worn([...arm(0.004).slice(1), ...forearm(0.01)].map((p) => cut(p, (x) => x - 0.705)), 0.0068, sleeve)); gather(m, 0.7, 0.034);
  m.add({ mat: cloth, col: WOOL(LINEN), bone: 'chest' }, disp(cut(shell(cap([0, 1.46, -0.012], [0, 1.55, -0.004], 0.076, 0.069), 0.0045), (x, y, z) => Math.max(y - 1.52 + z * 0.12, 1.46 - y)), 0.0022, (x, y, z) => crest(Math.atan2(x, z) * 4, y * 26, 5)));
  const neckline = (x, y, z) => (z > 0.02 && y > 1.36 ? 0.01 + (y - 1.36) * 0.05 - Math.abs(x) : -1);
  m.add({ mat: cloth, tint: DYE, k: 0.036, col: wool, skin: above }, worn([...loose(0.016).map((p) => cut(p, (x, y, z) => Math.max(y - 1.515 + Math.abs(x) * 0.08, neckline(x, y, z)))), ...both(arm(0.016).map((p) => cut(p, (x) => x - 0.405)))], 0.0066, sewn));
  m.add({ mat: cloth, tint: DYE, col: wool, skin: legs }, drape(0.63, 1.03, [0.246, 0.208], [0.172, 0.136], 0.0068, { fold: 0.022, n: 9, rag: 0.008 })); lacing(m, 0.014, 1.375, 1.455, (y) => front(loose(0.016), 0.014, y) + 0.004, 3, [0.3, 0.22, 0.13]);
  belt(m, 1.035, 0.18, 0.145, 0.015, [0.19, 0.115, 0.062], { buckle: 0.021 }); pouch(m, 0.152, 0.968, 0.11, 0.9, 0.95); knife(m, -0.196, 1.01, 0.01, [0.1, 0, -0.12], 0.15);
  pants(m, 0.4, 0.011, 0.007, [0.5, 0.47, 0.42]); winding(m, 0.14, 0.4, [0.36, 0.31, 0.22]); boots(m, { top: 0.165, straps: [], col: [0.17, 0.105, 0.06], g: 0.003, cuff: false });
  return m;
}
/** Kirtle laced at the front, apron, shift sleeves. */
export function dress() {
  const m = new Model(), F = { fem: 1 }, wool = (x, y, z) => { const e = 0.6 + 0.09 * noise(x * 28, y * 28, z * 28); return y < 0.135 && y > 0.1 ? [e * 1.4, e * 1.3, e * 1.1] : [e, e, e]; };
  bare(m, palm(-0.0008), { k: 0.008 }); bare(m, [wrist(-0.002)]); m.add({ mat: skin, col: SKIN }, neck(-0.004));
  // shift: high neck gathered on a cord, full sleeves
  const throat = (x, y, z) => y - 1.488 + Math.max(0, z) * 0.1;
  m.add({ mat: cloth, k: 0.036, col: WOOL(LINEN), skin: above }, worn([...torso(0.007, F).slice(3).map((p) => cut(p, throat)), ...both([...arm(0.01, 0.86), ...forearm(0.014, 0.9)].map((p) => cut(p, (x) => x - 0.69)))], 0.0072, sewn)); gather(m, 0.688, 0.032);
  m.add({ mat: cloth, col: WOOL(LINEN), bone: 'chest' }, disp(band([0, 1.487, -0.002], 0.082, 0.078, 0.0045, 0.0045, [0.08, 0, 0]), 0.003, (x, y, z) => Math.cos(Math.atan2(x, z) * 40)));
  // bodice: squared at the top, straps over the shoulders
  const bodice = (x, y, z) => { const X = Math.abs(x); return Math.max(y - 1.51, X - 0.162, Math.min(0.062 - X + 2, X < 0.085 ? y - (z > 0 ? 1.408 : 1.43) : -1)); }, gap = (x, y, z) => (z > 0 && y > 1.13 ? 0.01 + (y - 1.13) * 0.06 - Math.abs(x) : -1);
  m.add({ mat: cloth, tint: DYE, k: 0.05, col: (x, y, z) => { const e = wool(x, y, z), X = Math.abs(x); return Math.abs(X - 0.082 - (y - 1.2) * 0.1) < 0.0019 || (z > 0 && y > 1.392 && X < 0.09) ? e.map((q) => q * 0.62) : e; }, skin: above }, worn(torso(0.0165, F).map((p) => cut(p, (x, y, z) => Math.max(bodice(x, y, z), gap(x, y, z)))), 0.003, shirt)); lacing(m, 0.018, 1.14, 1.385, (y) => 0.112 + 0.022 * at(1.34, 0.09, y), 6, [0.24, 0.16, 0.09], { skin: trunk });
  // skirt to the ankle, deep folds; apron tied behind
  m.add({ mat: cloth, tint: DYE, col: wool, skin: gown }, drape(0.07, 1.06, [0.31, 0.285], [0.146, 0.12], 0.0072, { fold: 0.027, n: 11, pow: 0.84, rag: 0.004 }));
  m.add({ mat: cloth, tint: SECOND, col: (x, y, z) => { const e = 0.78 + 0.08 * noise(x * 26, y * 26, z * 26); return y < 0.315 && y > 0.3 ? [e * 0.6, e * 0.58, e * 0.54] : [e, e * 0.98, e * 0.93]; }, skin: gown }, drape(0.27, 1.06, [0.295, 0.272], [0.155, 0.129], 0.006, { fold: 0.021, n: 11, pow: 0.84, slit: (x, y, z, th) => (Math.abs(th) - 0.82) * 0.25 }));
  m.add({ mat: cloth, tint: SECOND, col: [0.72, 0.7, 0.66], skin: trunk }, disp(band([0, 1.06, 0], 0.154, 0.128, 0.015, 0.0055), 0.0022, (x, y, z) => crest(Math.atan2(x, z) * 5, y * 40, 3))); m.add({ mat: cloth, tint: SECOND, col: [0.72, 0.7, 0.66], bone: 'hips', k: 0.01 }, { ...ell([0.032, 1.062, -0.14], [0.034, 0.021, 0.011], [0, 0, 0.35]), ...M }, { ...box([0.03, 0.96, -0.158], [0.013, 0.085, 0.004], 0.004, [0.16, 0, 0.13]), ...M }); pouch(m, 0.145, 0.97, 0.115, 0.85, 0.85, [0.2, 0.12, 0.068]);
  m.add({ mat: leather, k: 0.02, mirror: true, col: [0.15, 0.09, 0.052] }, upper(0)); sole(m); m.add({ mat: skin, k: 0.02, mirror: true, col: SKIN, bone: 'lowerleg' }, cap([0.1, 0.3, -0.01], [0.1, 0.1, -0.016], 0.044, 0.034));
  return m;
}
/** Rolled sleeves, leather apron with a full pocket, heavy boots. */
export function smith() {
  const m = new Model(), burnt = (x, y, z) => { const n = 0.86 + 0.2 * fbm(x * 12, y * 12, z * 12), k = 1 - 0.55 * smooth(0.42, 0.72, fbm(x * 15 + 4, y * 15, z * 8)); return [0.25 * n * k, 0.145 * n * k, 0.075 * n * k]; }, grey = (x, y, z) => { const e = 0.6 + 0.08 * noise(x * 28, y * 28, z * 28); return armhole(x, y, z) ? [e * 0.6, e * 0.6, e * 0.6] : [e, e, e]; };
  m.add({ mat: skin, k: 0.022, mirror: true, col: (x, y, z) => { const c = SKIN(x, y, z), s = smooth(0.25, 0.7, fbm(x * 16, y * 16, z * 16)) * 0.4; return c.map((q) => q * (1 - s)); }, clean: true }, forearm(0, 1.08), arm(-0.004, 1.02).slice(1)); bare(m, palm(0.0008), { k: 0.008 }); bare(m, [wrist(0.002)]); m.add({ mat: skin, col: SKIN }, neck());
  m.add({ mat: cloth, tint: DYE, k: 0.036, col: grey, skin: above }, worn([...torso(0.015).map((p) => cut(p, (x, y, z) => Math.max(y - 1.51, z > 0 ? 0.03 - (1.47 - y) * 0.35 - Math.abs(x) : -1))), ...both(arm(0.0155).map((p) => cut(p, (x) => x - 0.43)))], 0.0072, sewn));
  for (const [x, r] of [[0.414, 0.054], [0.43, 0.057], [0.446, 0.054]]) m.add({ mat: cloth, tint: DYE, bone: 'upperarm', mirror: true, col: [0.68, 0.68, 0.68] }, disp(band([x, 1.468, -0.01], r, r, 0.005, 0.006, [0, 0, Math.PI / 2]), 0.003, (X, y, z) => crest(Math.atan2(z, y - 1.47) * 3, X * 50, 6)));
  m.add({ mat: cloth, tint: DYE, col: grey, skin: legs }, drape(0.74, 1.03, [0.204, 0.17], [0.168, 0.132], 0.0065, { fold: 0.012, n: 9, rag: 0.008 }));
  // the apron: bib, skirt, straps over the back
  const edge = (x, y) => (Math.abs(Math.abs(x) - (y > 1.06 ? 0.098 : 9)) < 0.0022 || Math.abs(y - 1.392) < 0.0022 ? [0.09, 0.05, 0.028] : null);
  m.add({ mat: leather, skin: trunk, col: (x, y, z) => edge(x, y) ?? burnt(x, y, z) }, disp(cut(shell(ell([0, 1.24, 0.006], [0.186, 0.36, 0.148]), 0.0065), (x, y, z) => Math.max(0.02 - z, 1.02 - y, y - 1.405, Math.abs(x) - 0.108 - smooth(1.2, 1.04, y) * 0.07)), 0.0035, shirt)); m.add({ mat: leather, skin: legs, col: burnt }, drape(0.46, 1.05, [0.246, 0.232], [0.189, 0.157], 0.0065, { fold: 0.009, n: 6, rag: 0.008, slit: (x, y, z, th) => (Math.abs(th) - 1.02) * 0.2 }));
  m.add({ mat: leather, skin: legs, col: burnt, k: 0.003 }, cut(box([0.052, 0.868, 0.186], [0.062, 0.052, 0.013], 0.008, [-0.06, 0.24, 0]), (x, y, z) => -box([0.053, 0.9, 0.187], [0.052, 0.05, 0.0065], 0.002, [-0.06, 0.24, 0]).f(x, y, z))); m.add({ mat: wood, skin: legs, col: [0.3, 0.19, 0.1] }, cap([0.03, 0.87, 0.187], [0.024, 0.965, 0.194], 0.0085)); m.add({ mat: metal, skin: legs, col: [0.3, 0.3, 0.31] }, box([0.022, 0.972, 0.195], [0.026, 0.0125, 0.0125], 0.004, [0, 0, 0.06]), cap([0.072, 0.87, 0.184], [0.078, 0.945, 0.187], 0.005), cap([0.086, 0.87, 0.182], [0.08, 0.948, 0.185], 0.005));
  m.add({ mat: leather, skin: above, k: 0.004, col: [0.15, 0.085, 0.046] }, { ...cap([0.09, 1.4, 0.125], [0.11, 1.52, 0.035], 0.0085), ...M }, { ...cap([0.11, 1.52, 0.035], [0.09, 1.49, -0.09], 0.0085), ...M }, cap([0.09, 1.49, -0.09], [-0.14, 1.08, -0.1], 0.0085), cap([-0.09, 1.49, -0.09], [0.14, 1.08, -0.1], 0.0085)); belt(m, 1.035, 0.192, 0.158, 0.017, [0.14, 0.08, 0.044], { buckle: 0.022, tail: false });
  pants(m, 0.3, 0.012, 0.007, [0.44, 0.42, 0.38]); boots(m, { top: 0.3, straps: [0.12, 0.2], col: [0.11, 0.07, 0.042], g: 0.008, wide: 0.004 });
  return m;
}
/** Long coat with turned cuffs over a waistcoat, sash and high boots. */
export function coat() {
  const m = new Model(), wool = (x, y, z) => { const e = 0.6 + 0.07 * noise(x * 24, y * 24, z * 24); return armhole(x, y, z) || (z < 0 && Math.abs(x) < 0.0018) ? [e * 0.6, e * 0.6, e * 0.6] : [e, e, e]; }, brass = [0.56, 0.41, 0.18];
  bare(m, palm(), { k: 0.008 }); bare(m, [wrist(0.001)]); m.add({ mat: skin, col: SKIN }, neck());
  m.add({ mat: cloth, tint: SECOND, k: 0.036, col: (x, y, z) => { const e = 0.6 + 0.08 * noise(x * 26, y * 26, z * 26), s = Math.abs(((x * 46 + 20) % 1) - 0.5) < 0.1 ? 0.72 : 1; return [e * s, e * s, e * s]; }, skin: trunk }, worn(loose(0.009).map((p) => cut(p, (x, y, z) => Math.max(y - 1.5, z > 0 ? 0.026 - (1.47 - y) * 0.36 - Math.abs(x) : -1))), 0.0035, shirt));
  m.add({ mat: cloth, col: WOOL([0.66, 0.62, 0.52]), bone: 'chest', k: 0.012 }, worn([ell([0, 1.505, 0.036], [0.066, 0.036, 0.056]), ell([0.012, 1.458, 0.096], [0.024, 0.036, 0.02]), ell([-0.008, 1.418, 0.114], [0.019, 0.034, 0.014])], 0.006, (x, y, z) => crest(x * 28, y * 28, z * 28)));
  for (let i = 0; i < 5; i++) m.add({ mat: metal, skin: trunk, col: brass }, ell([0, 1.375 - i * 0.058, front(loose(0.009), 0, 1.375 - i * 0.058) + 0.005], [0.0078, 0.0078, 0.005]));
  // the coat itself, its lapels turned back
  const edge = (y) => (y > 1.03 ? 0.05 + smooth(1.05, 1.45, y) * 0.028 : 0.05 + smooth(1.03, 0.42, y) * 0.07), open = (x, y, z) => (z > 0 ? edge(y) - Math.abs(x) : -1);
  m.add({ mat: cloth, tint: DYE, k: 0.036, col: wool, skin: above }, worn([...loose(0.0235).map((p) => cut(p, (x, y, z) => Math.max(y - 1.52 + Math.abs(x) * 0.08, open(x, y, z)))), ...both([...arm(0.0185), ...forearm(0.0185)].map((p) => cut(p, (x) => x - 0.66)))], 0.0062, sewn));
  const lapel = (x, y, z) => { const X = Math.abs(x) - edge(y), w = y < 1.42 ? 0.062 * smooth(1.2, 1.42, y) : 0.05; return Math.max(0.03 - z, 1.21 - y, y - 1.49, -X - 0.002, X - w + (Math.abs(y - 1.425) < 0.007 ? 0.028 : 0)); };
  m.add({ mat: cloth, tint: DYE, k: 0.036, skin: above, col: (x, y, z) => { const e = 0.46 + 0.05 * noise(x * 24, y * 24, z * 24); return [e, e, e]; } }, loose(0.0305).map((p) => cut(p, lapel)));
  m.add({ mat: cloth, tint: DYE, skin: legs, col: (x, y, z) => (Math.abs(y - 0.43) < 0.0024 ? [0.3, 0.3, 0.3] : wool(x, y, z)) }, drape(0.4, 1.06, [0.288, 0.262], [0.18, 0.145], 0.0085, { fold: 0.021, n: 8, rag: 0.004, slit: (x, y, z) => Math.max(open(x, y, z), z < 0 ? 0.01 + smooth(0.8, 0.4, y) * 0.03 - Math.abs(x) : -1) }));
  m.add({ mat: cloth, tint: DYE, bone: 'lowerarm', mirror: true, k: 0.004, col: [0.46, 0.46, 0.46] }, cut(shell(cap([0.58, 1.47, 0], [0.7, 1.47, 0], 0.062, 0.055), 0.0055), (x) => Math.max(0.598 - x, x - 0.682))); for (const z of [-0.022, 0.0, 0.022]) m.add({ mat: metal, bone: 'lowerarm', mirror: true, col: brass }, ell([0.625, 1.531 - Math.abs(z) * 0.2, z], [0.0065, 0.005, 0.0065]));
  m.add({ mat: cloth, col: WOOL([0.66, 0.62, 0.52]), bone: 'lowerarm', mirror: true }, disp(band([0.693, 1.47, 0], 0.038, 0.038, 0.013, 0.0045, [0, 0, Math.PI / 2]), 0.004, (x, y, z) => crest(Math.atan2(z, y - 1.47) * 5, x * 20, 1)));
  // collar, buttons, sash
  m.add({ mat: cloth, tint: DYE, col: wool, skin: () => ({ chest: 0.85, head: 0.15 }) }, disp(cut(shell(cap([0, 1.49, -0.018], [0, 1.6, -0.03], 0.088, 0.096), 0.0085), (x, y, z) => Math.max(1.49 - y, y - 1.568 + Math.max(0, z) * 0.7, z > 0.03 ? 0.05 - Math.abs(x) : -1)), 0.0025, (x, y, z) => crest(Math.atan2(x, z) * 3, y * 20, 8)));
  for (let i = 0; i < 3; i++) rivets(m, 'chest', [[0.092 - i * 0.003, 1.24 - i * 0.055, front(loose(0.0235), 0.092 - i * 0.003, 1.24 - i * 0.055) + 0.005]], 0.0095, brass);
  m.add({ mat: cloth, tint: SECOND, skin: trunk, col: WOOL([0.7, 0.68, 0.64]) }, disp(band([0, 1.04, 0], 0.184, 0.15, 0.032, 0.007), 0.0045, (x, y, z) => crest(Math.atan2(x, z) * 1.6, (y + x * 0.12) * 46, 3))); m.add({ mat: cloth, tint: SECOND, skin: legs, k: 0.012, col: WOOL([0.66, 0.64, 0.6]) }, worn([box([0.16, 0.9, 0.153], [0.02, 0.125, 0.006], 0.006, [-0.05, 0.6, 0.06]), box([0.187, 0.93, 0.127], [0.018, 0.1, 0.006], 0.006, [-0.05, 0.7, 0.14]), ell([0.151, 1.03, 0.129], [0.024, 0.022, 0.018])], 0.004, (x, y, z) => crest(x * 60, y * 8, z * 30)));
  belt(m, 1.03, 0.195, 0.161, 0.016, [0.13, 0.075, 0.042], { buckle: 0.029, brass, tail: false }); pants(m, 0.44, 0.01, 0.0055, [0.42, 0.4, 0.37]); boots(m, { top: 0.44, g: 0.007, wide: 0.004, straps: [0.13], col: [0.12, 0.074, 0.044] });
  return m;
}
/** Hooded robe, rope belt, wide sleeves. */
export function robe() {
  const m = new Model(), wool = (x, y, z) => { const e = 0.6 + 0.1 * noise(x * 30, y * 30, z * 30); return armhole(x, y, z) ? [e * 0.62, e * 0.62, e * 0.62] : [e, e, e]; };
  bare(m, palm(-0.0005), { k: 0.008 }); bare(m, [wrist(-0.001), ...forearm(0, 0.92)]); m.add({ mat: skin, col: SKIN }, neck(-0.002));
  m.add({ mat: cloth, tint: DYE, k: 0.04, col: wool, skin: above }, worn([...loose(0.021).map((p) => cut(p, (x, y) => y - 1.53)), ...both(arm(0.02))], 0.0076, sewn));
  // the sleeve opens towards the wrist and hangs
  m.add({ mat: cloth, tint: DYE, mirror: true, bone: 'lowerarm', col: (x, y, z) => (Math.abs(x) > 0.655 ? wool(x, y, z).map((c) => c * 1.25) : wool(x, y, z)) }, disp(shell({ f: (x, y, z) => { const t = clamp((x - 0.4) / 0.28, 0, 1), r = mix(0.06, 0.088, t); return Math.max((Math.hypot((y - 1.47 + 0.03 * t * t) / (1 + 0.32 * t), z + 0.004) - r) * 0.85, x - 0.674, 0.42 - x); }, c: [0.55, 1.45, 0], R: 0.21 }, 0.0058), 0.0068, sleeve)); m.add({ mat: cloth, mirror: true, bone: 'lowerarm', col: WOOL(LINEN) }, worn(forearm(0.007, 0.95).map((p) => cut(p, (x) => x - 0.692)), 0.0045, sleeve));
  m.add({ mat: cloth, tint: DYE, col: wool, skin: gown }, drape(0.075, 1.06, [0.282, 0.256], [0.18, 0.146], 0.0082, { fold: 0.026, n: 9, rag: 0.01, pow: 0.9 }));
  // hood thrown back
  m.add({ mat: cloth, tint: DYE, k: 0.04, col: wool, skin: () => ({ chest: 0.9, head: 0.1 }) }, worn([{ ...cap([0.0, 1.512, 0.078], [0.09, 1.532, 0.02], 0.026, 0.034), ...M }, { ...cap([0.09, 1.532, 0.02], [0.07, 1.545, -0.075], 0.034, 0.048), ...M }, ell([0, 1.49, -0.125], [0.115, 0.075, 0.06]), ell([0, 1.42, -0.148], [0.07, 0.085, 0.043])], 0.01, (x, y, z) => crest(x * 14, y * 14 + Math.abs(x) * 6, z * 14)));
  // rope with knots, a string of beads
  const twist = (x, y, z) => Math.sin(Math.atan2(x, z) * 26 + y * 420); m.add({ mat: cloth, col: [0.48, 0.38, 0.22], skin: trunk }, disp(band([0, 1.045, 0], 0.186, 0.152, 0.004, 0.0085), 0.0022, twist), disp(band([0, 1.027, 0], 0.188, 0.154, 0.004, 0.0085), 0.0022, twist)); m.add({ mat: cloth, col: [0.48, 0.38, 0.22], skin: gown, k: 0.004 }, cap([0.05, 1.03, 0.162], [0.062, 0.72, 0.212], 0.0085), ell([0.062, 0.71, 0.214], [0.0145, 0.018, 0.0145]), cap([0.062, 0.71, 0.214], [0.064, 0.672, 0.219], 0.009, 0.014), cap([0.034, 1.03, 0.164], [0.03, 0.83, 0.194], 0.0085), ell([0.03, 0.82, 0.196], [0.0145, 0.018, 0.0145]), ell([0.044, 1.036, 0.164], [0.02, 0.018, 0.0145]));
  m.add({ mat: wood, bone: 'chest', col: [0.26, 0.14, 0.07] }, Array.from({ length: 35 }, (_, i) => { const a = (i / 34) * Math.PI, x = Math.cos(a) * 0.09, y = 1.5 - Math.sin(a) * 0.17; return ell([x, y, 0.106 + 0.031 * Math.sin(a) - Math.abs(x) * 0.2], [0.0066, 0.0066, 0.0066]); })); m.add({ mat: wood, bone: 'chest', col: [0.44, 0.33, 0.2], k: 0.003 }, segsolid([[0, 1.32, 0, 1.275], [0, 1.298, 0.014, 1.318], [0.014, 1.318, 0.018, 1.338]], 0.143, 0.0042)); pouch(m, -0.165, 0.965, 0.118, -0.85, 0.85, [0.2, 0.125, 0.07]);
  m.add({ mat: leather, k: 0.02, mirror: true, col: [0.15, 0.092, 0.055] }, upper(0.001)); sole(m); m.add({ mat: cloth, k: 0.03, mirror: true, col: WOOL([0.3, 0.27, 0.22]) }, shin(0.008).slice(1)); return m;
}
const segsolid = (l, z, r) => l.flatMap(([a, b, c, d]) => [cap([a, b, z], [c, d, z], r), cap([-a, b, z], [-c, d, z], r)]);

export { arm, forearm, sleeve, crest, SKIN, HIDE };
