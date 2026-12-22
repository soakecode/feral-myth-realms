// Every body, helmet, weapon and beast in the game, described as distance fields.
import { Model, cap, ell, box, band, drape, disp, furry, cut, shell, noise, fbm, smooth, clamp, mix } from './sdf.mjs';

export const MAT = { cloth: 0, leather: 1, metal: 2, fur: 3, skin: 4, wood: 5, mail: 6, stone: 7, glow: 8 };
const { cloth, leather, metal, fur, skin, wood, mail, stone, glow } = MAT;

const legs = (x, y) => {
  const l = smooth(-0.07, 0.07, x), down = smooth(1.0, 0.62, y) * 0.8, shin = smooth(0.52, 0.2, y) * 0.5;
  return { hips: 1 - down, upperlegL: down * l * (1 - shin), upperlegR: down * (1 - l) * (1 - shin), lowerlegL: down * l * shin, lowerlegR: down * (1 - l) * shin };
};
const M = { mirror: true };

// ---- shared anatomy ---------------------------------------------------------
const torso = (g = 0) => [
  { ...ell([0, 0.965, 0], [0.165 + g, 0.12, 0.118 + g]), bone: 'hips' },
  { ...ell([0, 1.11, 0.004], [0.143 + g, 0.15, 0.102 + g]), bone: 'spine' },
  { ...ell([0, 1.325, -0.004], [0.172 + g, 0.175, 0.118 + g]), bone: 'chest' },
  { ...ell([0.078, 1.365, 0.062], [0.085 + g, 0.066, 0.052 + g]), bone: 'chest', ...M },
  { ...cap([0.0, 1.505, -0.022], [0.165, 1.475, -0.02], 0.056 + g, 0.05 + g), bone: 'chest', ...M },
];
const neck = () => [{ ...cap([0, 1.47, -0.012], [0, 1.6, 0.008], 0.062, 0.055), bone: 'head' }];
const arm = (g = 0, m = 1) => [
  { ...ell([0.21, 1.468, -0.01], [0.082 * m + g, 0.074 * m + g, 0.078 * m + g]), bone: 'upperarm' },
  { ...cap([0.21, 1.47, -0.01], [0.46, 1.468, -0.01], 0.054 * m + g, 0.043 * m + g), bone: 'upperarm' },
  { ...ell([0.33, 1.482, 0.008], [0.09, 0.047 * m + g, 0.05 * m + g]), bone: 'upperarm' },
];
const forearm = (g = 0, m = 1) => [
  { ...cap([0.46, 1.468, -0.01], [0.72, 1.47, 0], 0.046 * m + g, 0.03 * m + g), bone: 'lowerarm' },
  { ...ell([0.545, 1.474, -0.004], [0.085, 0.047 * m + g, 0.045 * m + g]), bone: 'lowerarm' },
];
const fist = (g = 0) => {
  const p = [{ ...box([0.77, 1.474, 0], [0.042, 0.017 + g, 0.042], 0.014), bone: 'hand' }];
  for (let i = 0; i < 4; i++) {
    const z = -0.034 + i * 0.0225;
    p.push({ ...cap([0.8, 1.474, z], [0.843, 1.458, z], 0.0125 + g), bone: 'hand' }, { ...cap([0.843, 1.458, z], [0.835, 1.412, z], 0.0118 + g), bone: 'hand' }, { ...cap([0.835, 1.412, z], [0.802, 1.402, z], 0.0112 + g), bone: 'hand' });
  }
  p.push({ ...cap([0.75, 1.462, 0.03], [0.772, 1.42, 0.05], 0.0145 + g), bone: 'hand' }, { ...cap([0.772, 1.42, 0.05], [0.812, 1.404, 0.034], 0.0128 + g), bone: 'hand' });
  return p;
};
const leg = (g = 0) => [
  { ...cap([0.094, 0.93, 0], [0.1, 0.52, 0.012], 0.088 + g, 0.058 + g), bone: 'upperleg' },
  { ...ell([0.1, 0.5, 0.022], [0.056 + g, 0.062, 0.058 + g]), bone: 'lowerleg' },
  { ...cap([0.1, 0.5, 0.008], [0.1, 0.11, -0.02], 0.055 + g, 0.041 + g), bone: 'lowerleg' },
  { ...ell([0.102, 0.36, -0.03], [0.054 + g, 0.12, 0.053 + g]), bone: 'lowerleg' },
];
const boot = (g = 0) => [
  { ...cap([0.1, 0.26, -0.018], [0.1, 0.09, -0.02], 0.056 + g, 0.05 + g), bone: 'lowerleg' },
  { ...cut(ell([0.101, 0.05, -0.012], [0.05 + g, 0.062, 0.075 + g]), (x, y) => 0.004 - y), bone: 'foot' },
  { ...cut(ell([0.104, 0.038, 0.078], [0.052 + g, 0.048, 0.085 + g]), (x, y) => 0.004 - y), bone: 'foot' },
  { ...cut(ell([0.106, 0.032, 0.142], [0.047 + g, 0.036, 0.058 + g]), (x, y) => 0.004 - y), bone: 'toes' },
];
const sole = [{ ...cut(ell([0.103, 0.018, 0.055], [0.056, 0.022, 0.14]), (x, y) => 0.001 - y), bone: 'foot' }];

const SKIN = (x, y, z) => { const r = 0.5 + 0.5 * noise(x * 14, y * 14, z * 14); return [0.5 + r * 0.06, 0.29 + r * 0.02, 0.2 + r * 0.02]; };
function face(m, o = {}) {
  const hair = o.hair ?? [0.13, 0.075, 0.04];
  m.add({ mat: skin, bone: 'head', k: 0.022, col: (x, y, z) => {
    if (z > 0.07 && Math.abs(y - 1.703) < 0.013 && Math.abs(Math.abs(x) - 0.033) < 0.018) return [0.045, 0.03, 0.025];
    const c = SKIN(x, y, z); if (z > 0.08 && Math.abs(y - 1.632) < 0.007 && Math.abs(x) < 0.026) return [0.3, 0.12, 0.1]; return c;
  } },
    ell([0, 1.735, -0.008], [0.077, 0.098, 0.096]), ell([0, 1.665, 0.022], [0.062, 0.075, 0.072]), ell([0, 1.612, 0.054], [0.034, 0.024, 0.034]),
    cap([0, 1.715, 0.094], [0, 1.672, 0.114], 0.0095, 0.0145), { ...ell([0.012, 1.665, 0.1], [0.011, 0.009, 0.013]), ...M },
    { ...cap([0.016, 1.722, 0.092], [0.052, 1.724, 0.074], 0.0125), ...M }, { ...ell([0.045, 1.678, 0.068], [0.026, 0.02, 0.022]), ...M },
    { ...ell([0.078, 1.692, -0.006], [0.009, 0.028, 0.017], [0, 0.3, 0]), ...M }, { ...ell([0, 1.634, 0.09], [0.026, 0.011, 0.012]) });
  m.add({ mat: skin, bone: 'head', col: [0.16, 0.19, 0.2] }, { ...ell([0.033, 1.702, 0.077], [0.0125, 0.0085, 0.01]), ...M });
  m.add({ mat: fur, bone: 'head', col: hair }, { ...furry(cap([0.014, 1.731, 0.1], [0.054, 1.735, 0.08], 0.0065, 0.004), 0.003, 150), ...M });
  if (o.beard) m.add({ mat: fur, bone: 'head', k: 0.025, col: (x, y, z) => { const n = 0.75 + 0.5 * noise(x * 90, y * 12, z * 90); return hair.map((c) => c * n); } },
    furry(cut(ell([0, 1.6, 0.052], [0.062, o.beard, 0.056]), (x, y, z) => Math.max(y - 1.657 + Math.abs(x) * -0.45, 0.02 - z)), 0.012, 85),
    { ...furry(cap([0.008, 1.65, 0.11], [0.04, 1.626, 0.095], 0.011, 0.007), 0.004, 120), ...M });
}
const buckle = (y, z, r) => [disp(ell([0, y, z], [r, r, 0.016]), 0.004, (x, yy) => Math.sin(Math.hypot(x, yy - y) * 330))];
const strap = (a, b, r = 0.012) => cap(a, b, r);

// ---- guardian: wolf-crested plate --------------------------------------------
export function guardian() {
  const m = new Model(), steel = [0.42, 0.43, 0.45], dark = [0.09, 0.075, 0.06], brass = [0.5, 0.35, 0.16];
  m.add({ mat: mail, k: 0.045, col: [0.23, 0.23, 0.24] }, torso(0.004), neck());
  m.add({ mat: mail, k: 0.035, mirror: true, col: [0.23, 0.23, 0.24] }, arm(0.004));
  m.add({ mat: leather, k: 0.03, mirror: true, col: [0.12, 0.085, 0.055] }, forearm(0.004), leg(0.004));
  m.add({ mat: leather, k: 0.012, mirror: true, col: dark }, fist(0.003));
  m.add({ mat: leather, k: 0.03, mirror: true, col: [0.1, 0.07, 0.045] }, boot(0.004)); m.add({ mat: leather, mirror: true, col: [0.04, 0.032, 0.026] }, sole);
  // cuirass with a keeled front
  m.add({ mat: metal, k: 0.02, bone: 'chest', col: steel },
    cut(disp(ell([0, 1.325, 0.0], [0.196, 0.205, 0.152]), 0.012, (x, y, z) => (z > 0 ? Math.max(0, 1 - Math.abs(x) * 14) : 0)), (x, y, z) => Math.max(1.155 - y + Math.abs(x) * 0.25, y - 1.49 + Math.abs(x) * 0.1 - 0.02)));
  m.add({ mat: metal, bone: 'chest', col: brass }, band([0, 1.162, 0.002], 0.172, 0.13, 0.009, 0.006), { ...cap([0.02, 1.46, 0.128], [0.13, 1.475, 0.09], 0.006), ...M });
  for (let i = 0; i < 3; i++) m.add({ mat: metal, bone: 'spine', col: steel.map((c) => c * (0.94 - i * 0.05)) }, band([0, 1.13 - i * 0.036, 0], 0.168 + i * 0.004, 0.13 + i * 0.004, 0.02, 0.005, [i * 0.03, 0, 0]));
  m.add({ mat: leather, bone: 'hips', col: [0.14, 0.075, 0.035] }, band([0, 1.012, 0], 0.18, 0.14, 0.024, 0.007));
  m.add({ mat: metal, bone: 'hips', col: brass }, buckle(1.012, 0.146, 0.03));
  // surcoat and hanging tassets
  m.add({ mat: cloth, tint: 1, col: (x, y) => { const e = smooth(0.62, 0.52, y); return [0.62 - e * 0.25, 0.6 - e * 0.26, 0.56 - e * 0.26]; }, skin: legs }, drape(0.52, 1.0, [0.215, 0.185], [0.168, 0.13], 0.006, { fold: 0.02, n: 8, rag: 0.022, slit: (x, y, z, th) => 0.045 * smooth(0.95, 0.55, y) + 0.004 - Math.min(Math.abs(Math.abs(x) - 0.0) + (z < 0 ? 0 : 0), 9) }));
  for (let i = 0; i < 3; i++) m.add({ mat: metal, col: steel.map((c) => c * (1 - i * 0.05)), mirror: true, skin: (x, y) => { const k = smooth(0.98, 0.78, y) * 0.75, L = x > 0; return { hips: 1 - k, [L ? 'upperlegL' : 'upperlegR']: k }; } },
    box([0.135 + i * 0.006, 0.955 - i * 0.052, 0.076 + i * 0.006], [0.062, 0.034, 0.007], 0.006, [-0.14, 0.62, 0]));
  // layered pauldrons
  for (let i = 0; i < 4; i++) m.add({ mat: metal, bone: 'upperarm', mirror: true, col: i === 3 ? brass : steel.map((c) => c * (1 - i * 0.05)) },
    cut(shell(ell([0.205 + i * 0.026, 1.482 - i * 0.004, -0.01], [0.098 - i * 0.006, 0.098 - i * 0.008, 0.108 - i * 0.007], [0, 0, -0.18]), 0.0045), (x, y, z) => Math.max(1.468 - y - i * 0.004 + (x - 0.2) * 0.12, 0.17 + i * 0.026 - x, x - 0.262 - i * 0.026)));
  // vambraces, elbow cops, greaves, knees
  m.add({ mat: metal, bone: 'lowerarm', mirror: true, col: steel }, cut(cap([0.52, 1.47, -0.006], [0.72, 1.47, 0], 0.056, 0.042), (x) => Math.max(0.53 - x, x - 0.715)));
  m.add({ mat: metal, bone: 'lowerarm', mirror: true, col: brass }, cut(cap([0.5, 1.47, 0], [0.75, 1.47, 0], 0.061, 0.045), (x) => Math.min(Math.abs(x - 0.538) - 0.008, Math.abs(x - 0.708) - 0.007)));
  m.add({ mat: metal, bone: 'lowerarm', mirror: true, k: 0.01, col: steel }, ell([0.465, 1.472, -0.012], [0.05, 0.057, 0.06]), ell([0.465, 1.47, -0.075], [0.03, 0.036, 0.022]));
  m.add({ mat: metal, bone: 'lowerleg', mirror: true, k: 0.012, col: steel }, cut(cap([0.101, 0.46, 0.006], [0.1, 0.13, -0.012], 0.068, 0.054), (x, y) => Math.max(0.13 - y, y - 0.455)));
  m.add({ mat: metal, bone: 'lowerleg', mirror: true, k: 0.012, col: steel.map((c) => c * 1.05) }, ell([0.1, 0.505, 0.032], [0.063, 0.06, 0.056]), ell([0.152, 0.505, 0.012], [0.018, 0.04, 0.036]));
  m.add({ mat: metal, bone: 'foot', mirror: true, col: steel }, cut(ell([0.104, 0.042, 0.075], [0.06, 0.058, 0.098]), (x, y) => 0.024 - y));
  m.add({ mat: fur, bone: 'chest', k: 0.03, col: (x, y, z) => { const n = 0.8 + 0.5 * noise(x * 70, y * 25, z * 70); return [0.17 * n, 0.16 * n, 0.155 * n]; } },
    furry({ ...cap([0.02, 1.535, -0.075], [0.17, 1.51, -0.045], 0.05, 0.043), ...M }, 0.016, 60), furry({ ...cap([0.17, 1.51, -0.045], [0.14, 1.475, 0.075], 0.04, 0.026), ...M }, 0.014, 60));
  return m;
}
export function wolfHelm() {
  const m = new Model(), steel = [0.4, 0.41, 0.43], brass = [0.5, 0.35, 0.16];
  m.add({ mat: leather, bone: 'head', col: [0.012, 0.012, 0.014] }, ell([0, 1.705, 0.004], [0.079, 0.105, 0.095]));
  const slit = (x, y, z) => { // eye slot and breaths
    const eye = Math.max(Math.abs(y - 1.704 - Math.abs(x) * 0.16) - 0.0085, Math.abs(x) - 0.066, 0.02 - z), br = Math.max(Math.abs(((y * 62) % 1) - 0.5) / 62 - 0.0035, Math.abs(Math.abs(x) - 0.034) - 0.013, Math.abs(y - 1.64) - 0.03, 0.03 - z);
    return -Math.min(eye, br);
  };
  m.add({ mat: metal, bone: 'head', k: 0.018, col: steel }, cut(ell([0, 1.728, -0.004], [0.099, 0.123, 0.119]), (x, y, z) => Math.max(slit(x, y, z), 1.62 - y)), cut(cap([0, 1.7, 0.05], [0, 1.635, 0.105], 0.072, 0.036), (x, y, z) => Math.max(slit(x, y, z), 1.592 - y)));
  m.add({ mat: metal, bone: 'head', col: brass }, cap([0, 1.735, 0.121], [0, 1.835, 0.052], 0.008, 0.012), cap([0, 1.835, 0.052], [0, 1.845, -0.06], 0.012, 0.012), { ...cap([0.012, 1.727, 0.119], [0.09, 1.742, 0.045], 0.0065), ...M });
  m.add({ mat: metal, bone: 'head', k: 0.006, col: steel }, { ...cut(ell([0.06, 1.846, -0.01], [0.022, 0.062, 0.034], [-0.25, 0, -0.32]), (x, y, z) => -(Math.hypot((x - 0.066) / 1, (y - 1.848) / 2.2, (z - 0.022) / 1.2) - 0.016)), ...M });
  m.add({ mat: mail, bone: 'head', col: [0.2, 0.2, 0.21], skin: (x, y) => { const k = smooth(1.6, 1.5, y) * 0.8; return { head: 1 - k, chest: k }; } }, cut(shell(ell([0, 1.62, -0.012], [0.106, 0.135, 0.112]), 0.006), (x, y, z) => Math.max(y - 1.64, 1.5 - y)));
  return m;
}

// ---- berserker: bear hood, bare arms -----------------------------------------
export function berserker() {
  const m = new Model(), hide = (x, y, z) => { const n = 0.72 + 0.6 * noise(x * 80, y * 22, z * 80) + 0.25 * noise(x * 9, y * 9, z * 9); return [0.15 * n, 0.105 * n, 0.072 * n]; };
  const tunic = (x, y, z) => { const n = 0.9 + 0.2 * noise(x * 30, y * 30, z * 30); return [0.115 * n, 0.12 * n, 0.105 * n]; };
  m.add({ mat: cloth, tint: 1, k: 0.05, col: tunic }, torso(0.014));
  m.add({ mat: skin, k: 0.04, col: SKIN }, neck()); m.add({ mat: skin, k: 0.03, mirror: true, col: SKIN }, arm(0.006, 1.2), forearm(0.003, 1.16)); m.add({ mat: skin, k: 0.01, mirror: true, col: SKIN }, fist(0.002));
  m.add({ mat: cloth, k: 0.03, mirror: true, col: [0.085, 0.075, 0.062] }, leg(0.018));
  m.add({ mat: leather, k: 0.03, mirror: true, col: [0.11, 0.07, 0.042] }, boot(0.007)); m.add({ mat: leather, mirror: true, col: [0.04, 0.032, 0.026] }, sole);
  for (let i = 0; i < 5; i++) m.add({ mat: leather, bone: 'lowerleg', mirror: true, col: [0.16 - (i % 2) * 0.04, 0.1 - (i % 2) * 0.025, 0.06] }, band([0.1, 0.17 + i * 0.046, -0.017 + i * 0.002], 0.063 + i * 0.0035, 0.063 + i * 0.0035, 0.017, 0.006, [0.12 * (i % 2 ? 1 : -1), 0, 0.18 * (i % 2 ? 1 : -1)]));
  const trim = (p, a = 0.014) => furry(p, a, 75);
  m.add({ mat: fur, bone: 'lowerleg', mirror: true, col: (x, y, z) => hide(x, y, z).map((c) => c * 1.8) }, trim(band([0.1, 0.425, -0.006], 0.071, 0.073, 0.026, 0.012)));
  m.add({ mat: fur, bone: 'foot', mirror: true, col: (x, y, z) => hide(x, y, z).map((c) => c * 1.7) }, trim(band([0.1, 0.115, -0.02], 0.06, 0.063, 0.018, 0.01)));
  // skirt, fur-edged belt and round buckle
  m.add({ mat: cloth, tint: 1, col: tunic, skin: legs }, drape(0.56, 1.02, [0.25, 0.215], [0.175, 0.135], 0.008, { fold: 0.026, n: 7, rag: 0.05 }));
  m.add({ mat: cloth, col: [0.14, 0.09, 0.062], skin: legs }, drape(0.62, 1.0, [0.262, 0.23], [0.182, 0.142], 0.006, { fold: 0.02, n: 7, rag: 0.05, slit: (x, y, z) => 0.1 - Math.abs(x) + smooth(0.6, 1, y) * -0.03 }));
  m.add({ mat: fur, bone: 'spine', col: (x, y, z) => hide(x, y, z).map((c) => c * 1.7), skin: () => ({ hips: 0.6, spine: 0.4 }) }, trim(band([0, 1.09, 0], 0.17, 0.133, 0.016, 0.013)), trim(band([0, 0.968, 0], 0.192, 0.15, 0.022, 0.014)));
  m.add({ mat: leather, col: [0.2, 0.095, 0.045], skin: () => ({ hips: 0.7, spine: 0.3 }) }, disp(band([0, 1.03, 0], 0.184, 0.143, 0.05, 0.009), 0.003, (x, y) => (Math.abs(Math.abs(y - 1.03) - 0.036) < 0.004 ? 1 : 0)));
  m.add({ mat: metal, bone: 'hips', col: [0.36, 0.34, 0.31] }, buckle(1.03, 0.153, 0.044));
  for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) { const a = i * 0.24; m.add({ mat: metal, bone: 'hips', col: [0.4, 0.35, 0.27] }, ell([Math.sin(a) * 0.194, 1.03, Math.cos(a) * 0.152], [0.008, 0.008, 0.008])); }
  m.add({ mat: leather, col: [0.17, 0.085, 0.042], k: 0.004 }, { ...strap([0.13, 1.5, 0.075], [-0.06, 1.28, 0.137]), bone: 'chest' }, { ...strap([-0.06, 1.28, 0.137], [-0.15, 1.1, 0.075]), bone: 'spine' });
  m.add({ mat: metal, bone: 'chest', col: [0.36, 0.34, 0.31] }, box([0.036, 1.392, 0.13], [0.022, 0.026, 0.007], 0.006, [-0.2, 0, 0.75]));
  // bracers
  m.add({ mat: leather, bone: 'lowerarm', mirror: true, col: [0.19, 0.09, 0.045] }, cut(cap([0.52, 1.47, -0.006], [0.72, 1.47, 0], 0.062, 0.045), (x) => Math.max(0.535 - x, x - 0.7)));
  for (let i = 0; i < 6; i++) m.add({ mat: metal, bone: 'lowerarm', mirror: true, col: [0.42, 0.36, 0.28] }, ell([0.565 + (i % 3) * 0.05, 1.47 + 0.054 - (i % 3) * 0.004, i < 3 ? -0.022 : 0.02], [0.006, 0.006, 0.006]));
  m.add({ mat: fur, bone: 'lowerarm', mirror: true, col: (x, y, z) => hide(x, y, z).map((c) => c * 1.8) }, trim(band([0.528, 1.47, -0.008], 0.062, 0.062, 0.017, 0.012, [0, 0, Math.PI / 2])), trim(band([0.703, 1.47, 0], 0.045, 0.045, 0.013, 0.011, [0, 0, Math.PI / 2])));
  // fur mantle
  m.add({ mat: fur, k: 0.05, col: hide },
    { ...furry(ell([0.165, 1.515, -0.02], [0.13, 0.075, 0.125], [0, 0, -0.25]), 0.034, 42), bone: 'chest', ...M },
    { ...furry(ell([0.245, 1.475, -0.015], [0.09, 0.075, 0.11], [0, 0, -0.5]), 0.034, 42), bone: 'upperarm', ...M },
    { ...furry(ell([0, 1.46, -0.105], [0.18, 0.13, 0.06]), 0.034, 42), bone: 'chest' }, { ...furry(ell([0, 1.33, -0.125], [0.125, 0.12, 0.04]), 0.034, 42), bone: 'chest' },
    { ...furry(cap([0.115, 1.49, 0.075], [0.088, 1.37, 0.128], 0.05, 0.03), 0.028, 42), bone: 'chest', ...M });
  return m;
}
export function bearHood() {
  const m = new Model(); face(m, { beard: 0.095, hair: [0.15, 0.085, 0.045] });
  const c = (x, y, z) => { const n = 0.72 + 0.55 * noise(x * 90, y * 40, z * 90) + 0.25 * noise(x * 14, y * 14, z * 14); return [0.2 * n, 0.125 * n, 0.072 * n]; };
  const open = (x, y, z) => -(Math.hypot(x / 0.068, (y - 1.665) / 0.1, (z - 0.13) / 0.13) - 1) * 0.06;
  m.add({ mat: fur, bone: 'head', k: 0.035, col: c, skin: (x, y) => { const k = smooth(1.62, 1.5, y) * 0.7; return { head: 1 - k, chest: k }; } },
    furry(cut(ell([0, 1.735, -0.022], [0.121, 0.142, 0.132]), open), 0.018, 60), furry(cut(cap([0, 1.65, -0.035], [0, 1.53, -0.055], 0.118, 0.12), open), 0.02, 55),
    furry(ell([0, 1.862, 0.04], [0.092, 0.066, 0.1]), 0.013, 70), { ...furry(ell([0.055, 1.852, 0.075], [0.045, 0.036, 0.05]), 0.012, 70), ...M });
  m.add({ mat: fur, bone: 'head', k: 0.02, col: (x, y, z) => c(x, y, z).map((q) => q * 1.25) }, furry(cap([0, 1.855, 0.115], [0, 1.832, 0.19], 0.048, 0.034), 0.007, 90));
  m.add({ mat: leather, bone: 'head', k: 0.006, col: [0.012, 0.01, 0.01] }, ell([0, 1.853, 0.222], [0.021, 0.015, 0.013]), { ...ell([0.043, 1.889, 0.122], [0.0095, 0.0095, 0.0085]), ...M });
  m.add({ mat: fur, bone: 'head', k: 0.01, col: c }, { ...furry(cut(ell([0.083, 1.925, 0.0], [0.034, 0.036, 0.018], [0, 0.35, -0.35]), (x, y, z) => -(Math.hypot((x - 0.086) / 1, (y - 1.928) / 1, (z - 0.02) / 0.9) - 0.018)), 0.008, 90), ...M });
  m.add({ mat: stone, bone: 'head', col: [0.55, 0.49, 0.36] }, { ...cap([0.027, 1.822, 0.186], [0.028, 1.79, 0.19], 0.0065, 0.002), ...M }, { ...cap([0.042, 1.822, 0.15], [0.044, 1.8, 0.152], 0.005, 0.002), ...M });
  return m;
}

// ---- arcanist: long coat, capelet, brimmed hat --------------------------------
export function arcanist() {
  const m = new Model(), navy = (x, y, z) => { const n = 0.88 + 0.22 * noise(x * 22, y * 22, z * 22); return [0.052 * n, 0.068 * n, 0.12 * n]; }, taupe = [0.125, 0.11, 0.092];
  m.add({ mat: cloth, tint: 1, k: 0.05, col: navy }, torso(0.013)); m.add({ mat: skin, col: SKIN }, neck());
  m.add({ mat: cloth, tint: 1, k: 0.03, mirror: true, col: navy }, arm(0.012, 0.98).map((p) => disp(p, 0.006, (x, y, z) => Math.sin(x * 95 + noise(x * 20, y * 20, z * 20) * 3))), forearm(0.016, 0.98).map((p) => disp(p, 0.006, (x, y, z) => Math.sin(x * 85 + noise(x * 20, y * 20, z * 20) * 3))));
  m.add({ mat: leather, bone: 'lowerarm', mirror: true, col: taupe }, cut(cap([0.6, 1.47, 0], [0.73, 1.47, 0], 0.058, 0.061), (x) => Math.max(0.645 - x, x - 0.732)));
  m.add({ mat: leather, k: 0.01, mirror: true, col: [0.075, 0.055, 0.04] }, fist(0.002));
  m.add({ mat: cloth, k: 0.03, mirror: true, col: [0.07, 0.06, 0.05] }, leg(0.012));
  m.add({ mat: leather, k: 0.03, mirror: true, col: [0.11, 0.075, 0.048] }, boot(0.008), { ...cap([0.1, 0.42, -0.004], [0.1, 0.24, -0.018], 0.068, 0.062), bone: 'lowerleg' }); m.add({ mat: leather, mirror: true, col: [0.04, 0.032, 0.026] }, sole);
  m.add({ mat: leather, bone: 'lowerleg', mirror: true, col: [0.15, 0.1, 0.06] }, band([0.1, 0.42, -0.003], 0.07, 0.072, 0.02, 0.008));
  // open coat with taupe facings
  m.add({ mat: cloth, tint: 1, skin: legs, col: (x, y, z) => (z > 0 && Math.abs(x) < 0.03 + smooth(1, 0.5, y) * 0.13 ? taupe : navy(x, y, z).map((c) => c * (y < 0.56 ? 0.75 : 1))) },
    drape(0.45, 1.04, [0.285, 0.265], [0.172, 0.134], 0.008, { fold: 0.02, n: 8, rag: 0.012, slit: (x, y, z) => (z > 0 ? 0.012 + smooth(0.98, 0.45, y) * 0.075 - Math.abs(x) : -1) }));
  m.add({ mat: leather, bone: 'chest', col: taupe, skin: (x, y) => { const k = smooth(1.1, 1.25, y); return { chest: k, spine: 1 - k }; } }, cut(shell(ell([0, 1.27, 0.004], [0.178, 0.26, 0.139]), 0.006), (x, y, z) => Math.max(Math.abs(x) - 0.058, 0.02 - z, 1.05 - y, y - 1.47)));
  for (let i = 0; i < 4; i++) m.add({ mat: metal, bone: i > 1 ? 'spine' : 'chest', col: [0.46, 0.4, 0.3] }, ell([0, 1.42 - i * 0.085, 0.137 + (i < 3 ? 0.009 : 0.002)], [0.016, 0.012, 0.008]), box([0, 1.42 - i * 0.085, 0.136 + (i < 3 ? 0.007 : 0.001)], [0.046, 0.005, 0.005], 0.004));
  // belt, pouch
  m.add({ mat: leather, bone: 'hips', col: [0.21, 0.09, 0.04] }, band([0, 1.035, 0], 0.186, 0.148, 0.026, 0.007)); m.add({ mat: metal, bone: 'hips', col: [0.48, 0.38, 0.2] }, cut(box([0, 1.035, 0.155], [0.036, 0.033, 0.007], 0.006), (x, y) => 0.02 - Math.max(Math.abs(x), Math.abs(y - 1.035))));
  m.add({ mat: leather, bone: 'hips', k: 0.008, col: [0.19, 0.085, 0.042] }, box([-0.155, 0.95, 0.115], [0.055, 0.06, 0.03], 0.018, [0, -0.7, 0]), box([-0.162, 0.975, 0.124], [0.058, 0.035, 0.032], 0.014, [0, -0.7, 0]));
  // capelet with stitched hem and raised collar
  const cx = (x, y) => { const s = smooth(0.16, 0.3, Math.abs(x)), L = x > 0; return { chest: 1 - s * 0.75, [L ? 'upperarmL' : 'upperarmR']: s * 0.75 }; };
  m.add({ mat: cloth, tint: 1, skin: cx, k: 0.03, col: (x, y, z) => { const d = 1.535 - y + Math.abs(x) * 0.36; return d > 0.205 ? taupe : navy(x, y, z).map((c) => c * 1.12); } },
    cut(shell(disp(ell([0, 1.43, -0.004], [0.265, 0.155, 0.176]), 0.007, (x, y, z) => Math.sin(Math.atan2(x, z) * 11) * smooth(1.52, 1.36, y)), 0.008), (x, y, z) => Math.max(1.36 - y - Math.abs(x) * 0.3 + (z < 0 ? 0 : -0.0), z > 0 ? 0.012 - Math.abs(x) + (y - 1.5) * 0.1 : -1)));
  m.add({ mat: cloth, tint: 1, col: navy, skin: (x, y) => ({ chest: 0.75, head: 0.25 }) }, cut(shell(cap([0, 1.5, -0.018], [0, 1.66, -0.045], 0.083, 0.115), 0.007), (x, y, z) => Math.max(1.515 - y, y - 1.605 + z * 0.75, z > 0.02 ? 0.03 + (y - 1.5) * 0.35 - Math.abs(x) : -1)));
  m.add({ mat: metal, bone: 'chest', col: [0.5, 0.42, 0.28] }, box([0, 1.485, 0.152], [0.022, 0.016, 0.007], 0.006), { ...cap([0.02, 1.485, 0.152], [0.06, 1.492, 0.141], 0.004), ...M });
  return m;
}
export function wizardHat() {
  const m = new Model(); face(m, { hair: [0.035, 0.028, 0.024] });
  m.add({ mat: fur, bone: 'head', k: 0.02, col: [0.04, 0.032, 0.027] }, furry(cut(ell([0, 1.735, -0.024], [0.084, 0.1, 0.1]), (x, y, z) => Math.max(z - 0.03 - (y - 1.7) * 0.3, 1.635 - y)), 0.006, 90));
  const felt = (x, y, z) => { const n = 0.85 + 0.3 * noise(x * 30, y * 30, z * 30); return [0.062 * n, 0.068 * n, 0.125 * n]; };
  const dy = (x, z) => 1.775 + 0.03 * Math.sin(Math.atan2(z, x) * 2 + 0.7) + 0.35 * Math.pow(Math.hypot(x, z), 2);
  m.add({ mat: cloth, tint: 1, bone: 'head', k: 0.03, col: felt }, { f: (x, y, z) => { const r = Math.hypot(x, z * 0.96); return Math.max(Math.abs(y - dy(x, z) + (r > 0.09 ? (r - 0.09) * 0.16 : 0)) - 0.007, r - 0.215 - 0.008 * noise(x * 9, 0, z * 9)) * 0.85; }, c: [0, 1.79, 0], R: 0.27 },
    cap([0, 1.78, -0.012], [0, 1.9, -0.03], 0.099, 0.074), cap([0, 1.9, -0.03], [0.012, 2.02, -0.062], 0.07, 0.043), cap([0.012, 2.02, -0.062], [0.035, 2.075, -0.12], 0.04, 0.02), cap([0.035, 2.075, -0.12], [0.045, 2.07, -0.165], 0.019, 0.008));
  m.add({ mat: leather, bone: 'head', col: [0.23, 0.095, 0.04] }, band([0, 1.826, -0.018], 0.1, 0.1, 0.017, 0.006, [-0.13, 0, 0])); m.add({ mat: metal, bone: 'head', col: [0.5, 0.4, 0.22] }, cut(box([0, 1.836, 0.086], [0.026, 0.024, 0.006], 0.005), (x, y) => 0.013 - Math.max(Math.abs(x), Math.abs(y - 1.836))));
  return m;
}

// ---- line infantry: gambeson, mail, tabard (allies and raiders share it) -------
export function soldier() {
  const m = new Model(), quilt = (x, y, z) => 0.55 * Math.pow(Math.abs(Math.sin(Math.atan2(x, z) * 9)), 0.4) - 0.3;
  m.add({ mat: mail, k: 0.045, col: [0.2, 0.2, 0.215] }, torso(0.009).map((p) => disp(p, 0.003, quilt)), neck());
  m.add({ mat: mail, k: 0.03, mirror: true, col: [0.2, 0.2, 0.215] }, arm(0.006).map((p) => disp(p, 0.0035, (x, y, z) => noise(x * 26, y * 22, z * 22))), forearm(0.004).map((p) => disp(p, 0.003, (x, y, z) => noise(x * 26, y * 22, z * 22))));
  m.add({ mat: leather, k: 0.01, mirror: true, col: [0.1, 0.07, 0.045] }, fist(0.003)); m.add({ mat: cloth, k: 0.03, mirror: true, col: [0.1, 0.085, 0.066] }, leg(0.01));
  m.add({ mat: leather, k: 0.03, mirror: true, col: [0.095, 0.065, 0.04] }, boot(0.006)); m.add({ mat: leather, mirror: true, col: [0.04, 0.032, 0.026] }, sole);
  m.add({ mat: leather, bone: 'lowerarm', mirror: true, col: [0.13, 0.08, 0.045] }, cut(cap([0.52, 1.47, -0.006], [0.72, 1.47, 0], 0.062, 0.047), (x) => Math.max(0.55 - x, x - 0.7)));
  m.add({ mat: metal, bone: 'lowerleg', mirror: true, col: [0.3, 0.3, 0.31] }, cut(cap([0.101, 0.47, 0.01], [0.1, 0.16, -0.006], 0.068, 0.054), (x, y, z) => Math.max(0.16 - y, y - 0.54, -0.012 - z)));
  m.add({ mat: mail, k: 0.03, col: [0.25, 0.25, 0.26], skin: (x, y) => { const s = smooth(0.17, 0.27, Math.abs(x)); return { chest: 1 - s, [x > 0 ? 'upperarmL' : 'upperarmR']: s }; } }, cut(ell([0, 1.44, -0.004], [0.262, 0.125, 0.162]), (x, y) => 1.4 - y - Math.abs(x) * 0.32));
  m.add({ mat: cloth, tint: 1, skin: (x, y, z) => (y > 1.0 ? { chest: smooth(1.12, 1.26, y), spine: 1 - smooth(1.12, 1.26, y) } : legs(x, y)), col: (x, y, z) => { const e = 0.62 + 0.1 * noise(x * 20, y * 20, z * 20); const cross = z > 0 && y > 1.2 && y < 1.44 && (Math.abs(x) < 0.014 || Math.abs(y - 1.35) < 0.014) && Math.abs(x) < 0.07; return cross ? [0.95, 0.9, 0.75] : [e, e, e]; } },
    cut(shell(ell([0, 1.26, 0.002], [0.192, 0.33, 0.156]), 0.006), (x, y, z) => Math.max(1.04 - y, y - 1.46, Math.abs(x) - 0.125)), drape(0.56, 1.05, [0.225, 0.2], [0.182, 0.146], 0.006, { fold: 0.02, n: 7, rag: 0.03, slit: (x, y, z) => Math.abs(x) - 0.13 }));
  m.add({ mat: leather, bone: 'hips', col: [0.14, 0.075, 0.035] }, band([0, 1.03, 0], 0.193, 0.156, 0.02, 0.007)); m.add({ mat: metal, bone: 'hips', col: [0.4, 0.36, 0.28] }, box([0, 1.03, 0.163], [0.024, 0.024, 0.006], 0.005));
  return m;
}
export function kettleHat() {
  const m = new Model(); face(m, { hair: [0.09, 0.06, 0.035] });
  m.add({ mat: mail, bone: 'head', col: [0.22, 0.22, 0.23], skin: (x, y) => { const k = smooth(1.62, 1.5, y) * 0.85; return { head: 1 - k, chest: k }; } }, cut(shell(cap([0, 1.72, -0.016], [0, 1.5, -0.016], 0.104, 0.128), 0.007), (x, y, z) => Math.max(y - 1.78, 1.475 - y, -(Math.hypot(x / 0.06, (y - 1.69) / 0.072, (z - 0.1) / 0.08) - 1) * 0.05)));
  m.add({ mat: metal, bone: 'head', k: 0.015, col: [0.34, 0.345, 0.36] }, cut(ell([0, 1.752, -0.006], [0.112, 0.118, 0.124]), (x, y) => 1.752 - y), { f: (x, y, z) => { const r = Math.hypot(x, z + 0.006); return Math.max(Math.abs(y - 1.757 + (r - 0.1) * 0.42) - 0.005, r - 0.182, 0.09 - r) * 0.85; }, c: [0, 1.74, 0], R: 0.21 });
  m.add({ mat: metal, bone: 'head', col: [0.4, 0.4, 0.42] }, cap([0, 1.77, 0.12], [0, 1.872, 0], 0.008), cap([0, 1.872, 0], [0, 1.77, -0.13], 0.008));
  return m;
}
export function skullMask() {
  const m = new Model(), bone = [0.5, 0.45, 0.34];
  m.add({ mat: cloth, bone: 'head', col: [0.03, 0.026, 0.024] }, ell([0, 1.7, -0.01], [0.082, 0.115, 0.095]));
  const holes = (x, y, z) => -Math.min(Math.hypot((Math.abs(x) - 0.034) / 1.15, y - 1.703 + Math.abs(x) * 0.12) - 0.0185, Math.max(Math.hypot(x * 1.6, (y - 1.66) * 0.75) - 0.012, 0.05 - z), Math.max(Math.abs(y - 1.608) - 0.004, Math.abs(x) - 0.035));
  m.add({ mat: stone, bone: 'head', k: 0.018, col: (x, y, z) => { const n = 0.75 + 0.35 * fbm(x * 25, y * 25, z * 25); return bone.map((c) => c * n); } }, cut(ell([0, 1.735, 0.012], [0.086, 0.086, 0.106]), (x, y, z) => Math.max(holes(x, y, z), 0.012 - z)), cut(ell([0, 1.645, 0.045], [0.055, 0.058, 0.066]), (x, y, z) => Math.max(holes(x, y, z), 0.03 - z)), { ...cut(ell([0.052, 1.673, 0.062], [0.027, 0.019, 0.03]), holes), ...M });
  for (let i = -3; i <= 3; i++) m.add({ mat: stone, bone: 'head', col: [0.55, 0.49, 0.37] }, box([i * 0.0105, 1.612, 0.105 - Math.abs(i) * 0.0036], [0.0042, 0.0125, 0.005], 0.003));
  m.add({ mat: cloth, tint: 1, bone: 'head', k: 0.03, col: (x, y, z) => { const n = 0.8 + 0.35 * noise(x * 25, y * 25, z * 25); return [0.35 * n, 0.32 * n, 0.3 * n]; }, skin: (x, y) => { const k = smooth(1.62, 1.5, y) * 0.8; return { head: 1 - k, chest: k }; } },
    cut(disp(ell([0, 1.728, -0.03], [0.125, 0.152, 0.14], [0.12, 0, 0]), 0.006, (x, y, z) => Math.sin(y * 60 + z * 40)), (x, y, z) => -(Math.hypot(x / 0.092, (y - 1.69) / 0.118, (z - 0.12) / 0.15) - 1) * 0.08), cut(cap([0, 1.6, -0.03], [0, 1.5, -0.025], 0.125, 0.165), (x, y, z) => Math.max(1.46 - y, -(Math.hypot(x / 0.075, (y - 1.64) / 0.09, (z - 0.13) / 0.12) - 1) * 0.06)));
  m.add({ mat: stone, bone: 'head', col: (x, y, z) => { const n = 0.6 + 0.5 * smooth(1.8, 2.0, y); return [0.36 * n, 0.3 * n, 0.22 * n]; }, k: 0.01 }, { ...cap([0.068, 1.82, 0.03], [0.135, 1.9, 0.025], 0.02, 0.015), ...M }, { ...cap([0.135, 1.9, 0.025], [0.15, 2.0, 0.055], 0.015, 0.004), ...M });
  return m;
}
export function ironCrown() {
  const m = new Model(), iron = [0.13, 0.125, 0.13], gold = [0.52, 0.34, 0.12];
  m.add({ mat: leather, bone: 'head', col: [0.008, 0.008, 0.01] }, ell([0, 1.705, 0.002], [0.08, 0.108, 0.096]));
  m.add({ mat: glow, bone: 'head', col: [1, 0.28, 0.05] }, { ...ell([0.034, 1.705, 0.09], [0.016, 0.0055, 0.008], [0, 0, 0.3]), ...M });
  const v = (x, y, z) => -Math.min(Math.max(Math.abs(y - 1.704 - Math.abs(x) * 0.28) - 0.0115, Math.abs(x) - 0.066, 0.03 - z), Math.max(Math.abs(x) - 0.005, Math.abs(y - 1.64) - 0.052, 0.04 - z));
  m.add({ mat: metal, bone: 'head', k: 0.02, col: iron }, cut(ell([0, 1.725, -0.004], [0.103, 0.128, 0.122]), (x, y, z) => Math.max(v(x, y, z), 1.6 - y)), cut(cap([0, 1.68, 0.045], [0, 1.6, 0.085], 0.073, 0.045), v));
  m.add({ mat: metal, bone: 'head', col: gold }, band([0, 1.775, -0.004], 0.105, 0.122, 0.012, 0.006));
  for (let i = 0; i < 9; i++) { const a = ((i - 4) / 9) * Math.PI * 2, h = 0.085 + 0.055 * Math.cos(a / 2) * (i % 2 ? 0.6 : 1); m.add({ mat: metal, bone: 'head', col: (x, y) => iron.map((c, k) => mix(gold[k], c, smooth(1.8, 1.86, y))) }, cap([Math.sin(a) * 0.106, 1.78, Math.cos(a) * 0.123], [Math.sin(a) * 0.135, 1.78 + h, Math.cos(a) * 0.152], 0.0115, 0.0025)); }
  m.add({ mat: mail, bone: 'head', col: [0.1, 0.1, 0.105], skin: (x, y) => { const k = smooth(1.6, 1.5, y) * 0.8; return { head: 1 - k, chest: k }; } }, cut(shell(ell([0, 1.61, -0.012], [0.11, 0.14, 0.116]), 0.006), (x, y) => Math.max(y - 1.64, 1.49 - y)));
  return m;
}

// ---- stone colossus -------------------------------------------------------------
export function colossus() {
  const m = new Model();
  const rock = (x, y, z) => { const n = 0.7 + 0.4 * fbm(x * 7, y * 7, z * 7), g = smooth(0.1, 0.5, noise(x * 5, y * 5 + 9, z * 5)); return [mix(0.23, 0.1, g) * n, mix(0.22, 0.13, g) * n, mix(0.2, 0.055, g) * n]; };
  const r = (c, h, e, b, mr = true) => ({ ...disp(box(c, h, Math.min(...h) * 0.4, e), 0.022, (x, y, z) => fbm(x * 11, y * 11, z * 11) + 0.5 * Math.abs(noise(x * 24, y * 24, z * 24))), bone: b, mirror: mr });
  m.add({ mat: stone, k: 0.02, col: rock },
    r([0, 0.97, 0], [0.17, 0.09, 0.13], [0, 0.2, 0], 'hips', false), r([0, 1.12, 0.01], [0.15, 0.09, 0.12], [0.1, -0.3, 0.1], 'spine', false), r([0.02, 1.33, 0], [0.22, 0.14, 0.165], [0.05, 0.12, 0.08], 'chest', false), r([0.13, 1.4, 0.07], [0.12, 0.1, 0.1], [0.2, 0.4, 0.2], 'chest'), r([0, 1.47, -0.09], [0.2, 0.1, 0.1], [0.4, 0.1, 0], 'chest', false),
    r([0.25, 1.5, -0.01], [0.13, 0.11, 0.13], [0.2, 0.3, -0.3], 'upperarm'), r([0.37, 1.47, 0], [0.09, 0.075, 0.08], [0.6, 0, 0.1], 'upperarm'), r([0.55, 1.47, 0], [0.11, 0.095, 0.1], [0.3, 0.1, 0], 'lowerarm'), r([0.66, 1.47, 0], [0.09, 0.105, 0.11], [0.9, 0, 0.1], 'lowerarm'), r([0.8, 1.45, 0], [0.09, 0.08, 0.1], [0.2, 0.3, 0.2], 'hand'),
    r([0.115, 0.78, 0], [0.1, 0.15, 0.105], [0, 0.3, 0.05], 'upperleg'), r([0.11, 0.6, 0.01], [0.085, 0.1, 0.09], [0.2, 0.7, 0], 'upperleg'), r([0.11, 0.4, 0], [0.095, 0.14, 0.1], [0, 0.4, 0], 'lowerleg'), r([0.11, 0.19, 0], [0.115, 0.1, 0.115], [0, 0.1, 0], 'lowerleg'), r([0.115, 0.05, 0.06], [0.1, 0.05, 0.14], [0, 0.1, 0], 'foot'),
    r([0, 1.66, 0.03], [0.095, 0.105, 0.1], [0.1, 0.1, 0], 'head', false), r([0, 1.735, 0.075], [0.1, 0.028, 0.06], [0.1, 0, 0], 'head', false), r([0, 1.6, 0.08], [0.07, 0.035, 0.06], [0, 0, 0], 'head', false));
  m.add({ mat: glow, col: [0.25, 0.95, 0.75], bone: 'head' }, { ...ell([0.04, 1.692, 0.125], [0.02, 0.011, 0.02]), ...M });
  m.add({ mat: glow, col: [0.2, 0.9, 0.7], bone: 'chest' }, ell([0, 1.36, 0.15], [0.03, 0.045, 0.045]), { ...cap([0.03, 1.39, 0.178], [0.15, 1.46, 0.165], 0.007), ...M }, cap([0, 1.32, 0.17], [0, 1.2, 0.16], 0.007));
  m.add({ mat: fur, col: [0.07, 0.11, 0.035], bone: 'chest', k: 0.03 }, furry(ell([0.06, 1.575, -0.07], [0.19, 0.03, 0.13]), 0.02, 50), { ...furry(ell([0.27, 1.6, -0.01], [0.1, 0.022, 0.1]), 0.018, 50), bone: 'upperarm', ...M });
  return m;
}

// ---- weapons: grip at the slot origin, blade along +Z in the T-pose --------------
const HOLD = [0.8, 1.434, 0];
function weapon(side, build) {
  const m = new Model(), b = side > 0 ? 'slotL' : 'slotR', X = HOLD[0] * side;
  // local (u across, v along the blade, w up through the fist) -> world
  const L = (p) => ({ ...p, bone: b, c: [X - side * p.c[0], HOLD[1] + p.c[2], p.c[1]], f: (x, y, z) => p.f((X - x) * side, z, y - HOLD[1]) });
  build({ add: (o, ...ps) => m.add({ ...o, bone: b }, ...ps.flat().map(L)) });
  return m;
}
const STEEL = [0.5, 0.51, 0.53], GRIP = [0.085, 0.05, 0.03], BRASS = [0.5, 0.35, 0.15];
const grip = (m, a, b, r = 0.014) => m.add({ mat: leather, col: GRIP }, disp(cap([0, a, 0], [0, b, 0], r), 0.002, (x, y, z) => Math.sin(y * 330 + Math.atan2(x, z))));
const shaft = (m, a, b, r = 0.0155) => m.add({ mat: wood, col: (x, y, z) => { const n = 0.8 + 0.4 * noise(x * 60, y * 60, z * 9); return [0.2 * n, 0.125 * n, 0.07 * n]; } }, cap([0, a, 0], [0, b, 0], r, r * 0.92));
export const sword = () => weapon(-1, (m) => {
  grip(m, -0.075, 0.085); m.add({ mat: metal, col: BRASS, k: 0.01 }, ell([0, -0.1, 0], [0.024, 0.022, 0.016]), cap([0, 0.1, 0], [0.088, 0.112, 0], 0.012, 0.009), cap([0, 0.1, 0], [-0.088, 0.112, 0], 0.012, 0.009));
  m.add({ mat: metal, col: (x, y, z) => STEEL }, { f: (x, y, z) => { const w = 0.027 * (1 - smooth(0.1, 0.95, y) * 0.35) * clamp((0.965 - y) / 0.1, 0, 1); const ax = Math.abs(x); return Math.max((ax * 0.18 + Math.abs(z)) - w * 0.18 - 0.0008 + (ax < 0.007 && y < 0.7 ? 0.0016 : 0), 0.1 - y, y - 0.965, ax - w) * 0.9; }, c: [0, 0.53, 0], R: 0.46 });
});
const axeHead = (m, y, s) => m.add({ mat: metal, k: 0.008, col: (x, yy, z) => STEEL.map((c) => c * 0.8) }, { f: (x, yy, z) => {
  const u = x / s, v = (yy - y) / s, edge = Math.hypot(u - 0.02, v) - 0.158, top = v - 0.035 - Math.max(0, u - 0.02) * 0.6, bot = -v - 0.035 - Math.max(0, u - 0.02) * 0.95 + (u > 0.05 ? 0 : 0);
  return Math.max(edge, top, bot, -u - 0.045, Math.abs(z) / s - mix(0.02, 0.0012, smooth(0.0, 0.155, u))) * s * 0.85; }, c: [0.05 * s, y, 0], R: 0.2 * s });
export const axe = (side = -1) => weapon(side, (m) => { shaft(m, -0.17, 0.55); axeHead(m, 0.47, 1); grip(m, -0.13, 0.05, 0.0175); m.add({ mat: leather, col: [0.16, 0.09, 0.05] }, cap([0, 0.405, 0], [0, 0.425, 0], 0.021), cap([0, 0.52, 0], [0, 0.535, 0], 0.02)); });
export const maul = () => weapon(-1, (m) => {
  shaft(m, -0.45, 0.98, 0.021); grip(m, -0.12, 0.12, 0.024); m.add({ mat: metal, k: 0.02, col: [0.2, 0.195, 0.19] }, box([0, 0.96, 0], [0.155, 0.085, 0.082], 0.02), box([0, 0.96, 0], [0.12, 0.1, 0.095], 0.02));
  for (const s of [-1, 1]) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) m.add({ mat: metal, col: [0.27, 0.26, 0.25] }, cap([s * 0.15, 0.96 + a * 0.045, b * 0.042], [s * 0.195, 0.96 + a * 0.045, b * 0.042], 0.017, 0.003));
});
export const spear = () => weapon(-1, (m) => { shaft(m, -0.8, 1.15, 0.0145); m.add({ mat: metal, col: STEEL.map((c) => c * 0.85) }, { f: (x, y, z) => { const w = 0.033 * Math.min(smooth(1.13, 1.2, y) * 1, clamp((1.42 - y) / 0.2, 0, 1)); return Math.max(Math.abs(x) * 0.3 + Math.abs(z) - w * 0.3 - 0.001, 1.13 - y, y - 1.42) * 0.85; }, c: [0, 1.27, 0], R: 0.17 }, cap([0, 1.08, 0], [0, 1.17, 0], 0.02, 0.012)); m.add({ mat: cloth, tint: 1, col: [0.6, 0.56, 0.5] }, disp(cap([0, 1.03, 0], [0, 1.07, 0], 0.024), 0.004, (x, y, z) => Math.sin(y * 300))); });
export const staff = () => weapon(-1, (m) => {
  m.add({ mat: wood, k: 0.012, col: (x, y, z) => { const n = 0.75 + 0.5 * noise(x * 60, y * 18, z * 60); return [0.17 * n, 0.105 * n, 0.06 * n]; } }, ...[...Array(9)].map((_, i) => { const a = -0.85 + i * 0.185, b = a + 0.185, w = (t) => [Math.sin(t * 9) * 0.008, t, Math.cos(t * 7) * 0.008]; return cap(w(a), w(b), 0.0155 + 0.003 * Math.sin(i * 2), 0.0165); }),
    ...[0, 1, 2].flatMap((k) => { const a = (k / 3) * Math.PI * 2, d = (r, y) => [Math.sin(a + y) * r, y, Math.cos(a + y) * r]; return [cap(d(0.01, 0.8), d(0.055, 0.88), 0.014, 0.011), cap(d(0.055, 0.88), d(0.06, 0.97), 0.011, 0.008), cap(d(0.06, 0.97), d(0.02, 1.05), 0.008, 0.004)]; }));
  m.add({ mat: glow, col: [0.35, 0.65, 1] }, disp(ell([0, 0.93, 0], [0.032, 0.05, 0.032]), 0.004, (x, y, z) => Math.sin(Math.atan2(x, z) * 5))); m.add({ mat: metal, col: BRASS }, band([0, 0.8, 0], 0.02, 0.02, 0.014, 0.004), band([0, -0.8, 0], 0.018, 0.018, 0.02, 0.004)); grip(m, -0.1, 0.1, 0.019);
});
export const bow = () => weapon(1, (m) => {
  const w = (t) => [-0.17 * t * t * 1.0 + 0.17 * 0 + (Math.abs(t) > 0.85 ? (Math.abs(t) - 0.85) * 0.5 : 0), t * 0.74, 0]; const ps = [];
  for (let i = -8; i < 8; i++) ps.push(cap(w(i / 8), w((i + 1) / 8), 0.0155 - Math.abs(i / 8) * 0.0085, 0.0155 - Math.abs((i + 1) / 8) * 0.0085));
  m.add({ mat: wood, k: 0.006, col: [0.17, 0.095, 0.05] }, ...ps); grip(m, -0.06, 0.06, 0.019); m.add({ mat: cloth, col: [0.5, 0.46, 0.38] }, cap([w(1)[0], 0.74, 0], [w(1)[0], -0.74, 0], 0.0028));
});
export const shield = () => { // strapped to the left forearm, facing outward
  const m = new Model(), c = [0.66, 1.47, 0], R = 0.41;
  const face = (x, y, z, t) => { const r = Math.hypot(x - c[0], z - 0.02); return Math.max(Math.abs(y - 1.565 + r * r * 0.32) - t, r - R) * 0.9; };
  m.add({ mat: wood, bone: 'lowerarm', side: 1, tint: 1, col: (x, y, z) => { const q = Math.floor((x + 2) / 0.095), n = 0.75 + 0.2 * noise(q * 3.3, 1, 2) + 0.2 * noise(x * 60, 2, z * 7), edge = Math.abs(((x + 2) / 0.095) % 1 - 0.5) > 0.46 ? 0.45 : 1; return [0.6 * n * edge, 0.55 * n * edge, 0.5 * n * edge]; } }, { f: (x, y, z) => face(x, y, z, 0.009), c: [c[0], 1.54, 0.02], R: 0.45 });
  m.add({ mat: metal, bone: 'lowerarm', col: [0.36, 0.35, 0.34] }, { f: (x, y, z) => { const r = Math.hypot(x - c[0], z - 0.02); return Math.max(face(x, y, z, 0.0155), 0.368 - r); }, c: [c[0], 1.54, 0.02], R: 0.46 }, ell([c[0], 1.567, 0.02], [0.085, 0.052, 0.085]), { f: (x, y, z) => Math.max(face(x, y, z, 0.0135), Math.min(Math.abs(x - c[0]), Math.abs(z - 0.02)) - 0.017), c: [c[0], 1.54, 0.02], R: 0.45 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.add({ mat: metal, bone: 'lowerarm', col: [0.48, 0.44, 0.36] }, ell([c[0] + Math.sin(a) * 0.389, 1.565 - 0.389 * 0.389 * 0.32 + 0.014, 0.02 + Math.cos(a) * 0.389], [0.011, 0.009, 0.011])); }
  for (const g of m.groups) for (const p of g.parts) p.side = 1;
  return m;
};

// ---- beasts --------------------------------------------------------------------
// Quadruped rest pose stands on all fours, facing +Z.
const q = (b) => ({ bone: b });
export function horse() {
  const m = new Model(), coat = (x, y, z) => { const n = 0.88 + 0.2 * fbm(x * 5, y * 5, z * 5), low = smooth(0.75, 0.35, y); return [mix(0.115, 0.022, low) * n, mix(0.062, 0.017, low) * n, mix(0.034, 0.013, low) * n]; };
  m.add({ mat: skin, k: 0.1, col: coat },
    { ...ell([0, 1.22, -0.05], [0.29, 0.33, 0.56]), ...q('body') }, { ...ell([0, 1.27, 0.42], [0.25, 0.32, 0.3]), ...q('body') }, { ...ell([0, 1.3, -0.55], [0.28, 0.31, 0.33]), ...q('rump') },
    { ...cap([0, 1.42, 0.55], [0, 1.78, 0.88], 0.2, 0.135), ...q('neck1') }, { ...cap([0, 1.78, 0.88], [0, 2.0, 1.02], 0.135, 0.11), ...q('neck2') },
    { ...ell([0, 2.0, 1.1], [0.088, 0.115, 0.14]), ...q('headQ') }, { ...cap([0, 1.96, 1.14], [0, 1.72, 1.42], 0.092, 0.058), ...q('headQ') }, { ...ell([0, 1.71, 1.43], [0.056, 0.058, 0.068]), ...q('headQ') });
  m.add({ mat: skin, k: 0.045, mirror: true, col: coat },
    { ...cap([0.15, 1.18, 0.42], [0.155, 0.78, 0.4], 0.13, 0.066), ...q('upperlegF') }, { ...cap([0.155, 0.78, 0.4], [0.155, 0.4, 0.41], 0.06, 0.038), ...q('lowerlegF') }, { ...ell([0.155, 0.6, 0.41], [0.052, 0.06, 0.055]), ...q('lowerlegF') }, { ...cap([0.155, 0.4, 0.41], [0.155, 0.13, 0.44], 0.036, 0.04), ...q('footF') },
    { ...cap([0.15, 1.22, -0.6], [0.165, 0.82, -0.56], 0.175, 0.09), ...q('upperlegB') }, { ...cap([0.165, 0.82, -0.56], [0.16, 0.54, -0.74], 0.078, 0.048), ...q('lowerlegB') }, { ...cap([0.16, 0.54, -0.74], [0.16, 0.13, -0.68], 0.042, 0.04), ...q('footB') });
  m.add({ mat: stone, mirror: true, col: [0.05, 0.042, 0.036] }, { ...cut(cap([0.155, 0.1, 0.445], [0.155, 0.03, 0.47], 0.05, 0.068), (x, y) => 0.004 - y), ...q('footF') }, { ...cut(cap([0.16, 0.1, -0.675], [0.16, 0.03, -0.65], 0.05, 0.068), (x, y) => 0.004 - y), ...q('footB') });
  m.add({ mat: skin, k: 0.01, bone: 'headQ', col: coat }, { ...ell([0.06, 2.13, 1.05], [0.022, 0.07, 0.03], [0.15, 0.4, -0.2]), ...M });
  m.add({ mat: leather, bone: 'headQ', col: [0.008, 0.006, 0.005] }, { ...ell([0.083, 1.99, 1.17], [0.014, 0.019, 0.022]), ...M }, { ...ell([0.04, 1.725, 1.475], [0.014, 0.016, 0.013]), ...M });
  const mane = (x, y, z) => { const n = 0.6 + 0.8 * noise(x * 60, y * 10, z * 60); return [0.022 * n, 0.017 * n, 0.014 * n]; };
  m.add({ mat: fur, k: 0.05, col: mane }, { ...furry(cap([0.02, 1.62, 0.55], [0.03, 1.92, 0.82], 0.09, 0.065), 0.05, 28), ...q('neck1') }, { ...furry(cap([0.03, 1.92, 0.82], [0.01, 2.12, 1.02], 0.065, 0.05), 0.045, 28), ...q('neck2') }, { ...furry(cap([0, 2.13, 1.08], [0, 2.02, 1.2], 0.035, 0.02), 0.025, 40), ...q('headQ') }, { ...furry(cap([0.06, 1.6, 0.6], [0.11, 1.42, 0.62], 0.07, 0.02), 0.045, 30), ...q('neck1') });
  m.add({ mat: fur, k: 0.05, col: mane }, { ...furry(cap([0, 1.42, -0.85], [0, 1.15, -1.0], 0.055, 0.08), 0.045, 26), ...q('tail1') }, { ...furry(cap([0, 1.15, -1.0], [0, 0.6, -1.02], 0.08, 0.03), 0.06, 26), ...q('tail2') });
  // tack
  m.add({ mat: cloth, tint: 1, bone: 'body', col: (x, y, z) => (Math.abs(Math.abs(z + 0.08) - 0.29) < 0.022 || y < 1.03 ? [0.75, 0.65, 0.42] : [0.6, 0.58, 0.55]) }, cut(shell(ell([0, 1.23, -0.06], [0.315, 0.355, 0.62]), 0.009), (x, y, z) => Math.max(0.99 - y, Math.abs(z + 0.08) - 0.33)));
  m.add({ mat: leather, bone: 'body', k: 0.03, col: [0.13, 0.062, 0.03] }, ell([0, 1.585, -0.08], [0.17, 0.045, 0.24]), ell([0, 1.64, 0.13], [0.075, 0.06, 0.035]), ell([0, 1.64, -0.31], [0.15, 0.065, 0.035]), { ...box([0.275, 1.4, -0.04], [0.014, 0.17, 0.13], 0.012, [0, 0, 0.32]), ...M });
  m.add({ mat: leather, col: [0.1, 0.05, 0.025] }, { ...band([0, 1.22, 0.05], 0.305, 0.35, 0.016, 0.006, [Math.PI / 2, 0, 0]), bone: 'body' }, { ...band([0, 1.83, 1.29], 0.082, 0.082, 0.01, 0.005, [-0.86, 0, 0]), bone: 'headQ' }, { ...cap([0.082, 1.83, 1.3], [0.088, 2.05, 1.04], 0.007), bone: 'headQ', ...M }, { ...cap([0.085, 1.79, 1.32], [0.12, 1.66, 0.6], 0.007), bone: 'neck1', ...M });
  m.add({ mat: metal, bone: 'body', mirror: true, col: [0.35, 0.33, 0.3] }, cut(band([0.36, 1.02, 0.02], 0.06, 0.07, 0.016, 0.006, [Math.PI / 2, Math.PI / 2, 0]), (x, y) => 0.95 - y), cap([0.33, 1.25, 0], [0.36, 1.09, 0.02], 0.007));
  return m;
}
export function wolf() {
  const m = new Model(), coat = (x, y, z) => { const n = 0.75 + 0.5 * noise(x * 70, y * 25, z * 70), top = smooth(0.5, 0.78, y); return [mix(0.32, 0.11, top) * n, mix(0.29, 0.1, top) * n, mix(0.25, 0.095, top) * n]; };
  m.add({ mat: fur, k: 0.06, col: coat },
    { ...furry(ell([0, 0.62, 0.2], [0.15, 0.195, 0.25]), 0.013, 80), ...q('body') }, { ...furry(ell([0, 0.62, -0.1], [0.13, 0.155, 0.28]), 0.012, 80), ...q('body') }, { ...furry(ell([0, 0.63, -0.36], [0.128, 0.155, 0.17]), 0.012, 80), ...q('rump') },
    { ...furry(cap([0, 0.7, 0.32], [0, 0.82, 0.5], 0.165, 0.13), 0.016, 75), ...q('neck1') }, { ...furry(cap([0, 0.82, 0.5], [0, 0.86, 0.56], 0.13, 0.1), 0.015, 75), ...q('neck2') },
    { ...furry(ell([0, 0.865, 0.62], [0.082, 0.077, 0.095]), 0.008, 60), ...q('headQ') }, { ...cap([0, 0.845, 0.68], [0, 0.82, 0.81], 0.043, 0.026), ...q('headQ') });
  m.add({ mat: fur, k: 0.03, mirror: true, col: (x, y, z) => coat(x, 0.45 + y * 0.3, z) },
    { ...furry(cap([0.085, 0.58, 0.24], [0.09, 0.36, 0.22], 0.066, 0.04), 0.012, 60), ...q('upperlegF') }, { ...cap([0.09, 0.36, 0.22], [0.09, 0.14, 0.25], 0.033, 0.025), ...q('lowerlegF') }, { ...cap([0.09, 0.14, 0.25], [0.09, 0.035, 0.28], 0.025, 0.034), ...q('footF') },
    { ...furry(cap([0.085, 0.6, -0.38], [0.095, 0.4, -0.33], 0.088, 0.05), 0.012, 60), ...q('upperlegB') }, { ...cap([0.095, 0.4, -0.33], [0.092, 0.22, -0.45], 0.04, 0.026), ...q('lowerlegB') }, { ...cap([0.092, 0.22, -0.45], [0.092, 0.035, -0.4], 0.024, 0.034), ...q('footB') });
  m.add({ mat: fur, k: 0.01, bone: 'headQ', col: (x, y, z) => coat(x, 0.75, z) }, { ...ell([0.05, 0.955, 0.585], [0.024, 0.05, 0.014], [-0.1, 0.2, -0.2]), ...M });
  m.add({ mat: leather, bone: 'headQ', col: [0.01, 0.009, 0.009] }, ell([0, 0.83, 0.838], [0.016, 0.012, 0.01])); m.add({ mat: glow, bone: 'headQ', col: [0.9, 0.55, 0.1] }, { ...ell([0.036, 0.885, 0.695], [0.009, 0.0065, 0.007]), ...M });
  m.add({ mat: stone, bone: 'headQ', col: [0.6, 0.55, 0.42] }, { ...cap([0.019, 0.815, 0.79], [0.019, 0.79, 0.795], 0.005, 0.0015), ...M });
  m.add({ mat: fur, k: 0.03, col: coat }, { ...furry(cap([0, 0.66, -0.48], [0, 0.55, -0.66], 0.05, 0.075), 0.014, 80), ...q('tail1') }, { ...furry(cap([0, 0.55, -0.66], [0, 0.38, -0.78], 0.075, 0.025), 0.014, 80), ...q('tail2') });
  return m;
}
export function arrow() { const m = new Model(); m.add({ mat: wood, bone: 'root', col: [0.3, 0.2, 0.11] }, cap([0, 0, -0.38], [0, 0, 0.34], 0.0045)); m.add({ mat: metal, bone: 'root', col: [0.4, 0.4, 0.42] }, cap([0, 0, 0.34], [0, 0, 0.42], 0.011, 0.001)); m.add({ mat: cloth, bone: 'root', col: [0.5, 0.46, 0.4] }, box([0, 0, -0.32], [0.026, 0.0016, 0.055], 0.001), box([0, 0, -0.32], [0.0016, 0.026, 0.055], 0.001)); return m; }
