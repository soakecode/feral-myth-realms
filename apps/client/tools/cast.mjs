// Helmets, weapons and whatever is no person, described as distance fields. The people who wear them come from people/people.py.
import { Model, cap, ell, box, band, disp, worn, furry, cut, shell, noise, fbm, smooth, clamp, mix } from './sdf.mjs';

export const MAT = { cloth: 0, leather: 1, metal: 2, fur: 3, skin: 4, wood: 5, mail: 6, stone: 7, glow: 8 };
const { cloth, leather, metal, fur, skin, wood, mail, stone, glow } = MAT;

const M = { mirror: true };

// ---- what goes on a head ------------------------------------------------------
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
  // a rolled rim with its rivets, and the comb carried down to the nape
  m.add({ mat: metal, bone: 'head', k: 0.004, col: brass }, cap([0, 1.845, -0.06], [0, 1.775, -0.112], 0.0115, 0.0105), cap([0, 1.775, -0.112], [0, 1.655, -0.121], 0.0105, 0.009)); m.add({ mat: metal, bone: 'head', k: 0.003, col: steel.map((c) => c * 0.8) }, cut(ell([0, 1.728, -0.004], [0.1035, 0.1275, 0.1235]), (x, y, z) => Math.max(Math.abs(y - 1.645 - Math.max(0, z) * 0.12) - 0.0095, z - 0.062)));
  m.add({ mat: metal, bone: 'head', col: brass }, [0.95, 1.35, 1.75, 2.15, 2.55, 2.95].map((a) => { const q = Math.sqrt(1 - ((1.645 - 1.728) / 0.1275) ** 2); return { ...ell([Math.sin(a) * 0.1045 * q, 1.645, -0.004 + Math.cos(a) * 0.1245 * q], [0.0056, 0.0056, 0.0056]), ...M }; }));
  m.add({ mat: mail, bone: 'head', col: [0.2, 0.2, 0.21], skin: (x, y) => { const k = smooth(1.6, 1.5, y) * 0.8; return { head: 1 - k, chest: k }; } }, cut(shell(ell([0, 1.62, -0.012], [0.106, 0.135, 0.112]), 0.006), (x, y, z) => Math.max(y - 1.64, 1.5 - y)));
  return m;
}

export function bearHood() {
  const m = new Model();
  const c = (x, y, z) => { const n = 0.72 + 0.55 * noise(x * 90, y * 40, z * 90) + 0.25 * noise(x * 14, y * 14, z * 14); return [0.2 * n, 0.125 * n, 0.072 * n]; };
  const open = (x, y, z) => -(Math.hypot(x / 0.082, (y - 1.655) / 0.118, (z - 0.13) / 0.15) - 1) * 0.06;
  m.add({ mat: fur, bone: 'head', k: 0.035, col: c, skin: (x, y) => { const k = smooth(1.62, 1.5, y) * 0.7; return { head: 1 - k, chest: k }; } },
    furry(cut(shell(ell([0, 1.735, -0.014], [0.118, 0.142, 0.13]), 0.009), open), 0.0055, 60), furry(cut(shell(cap([0, 1.65, -0.028], [0, 1.53, -0.05], 0.115, 0.12), 0.009), (x, y, z) => Math.max(open(x, y, z), y - 1.7)), 0.0055, 55),
    furry(ell([0, 1.862, 0.04], [0.092, 0.066, 0.1]), 0.013, 70), { ...furry(ell([0.055, 1.852, 0.075], [0.045, 0.036, 0.05]), 0.012, 70), ...M });
  m.add({ mat: fur, bone: 'head', k: 0.02, col: (x, y, z) => c(x, y, z).map((q) => q * 1.25) }, furry(cap([0, 1.855, 0.115], [0, 1.832, 0.19], 0.048, 0.034), 0.007, 90));
  m.add({ mat: leather, bone: 'head', k: 0.006, col: [0.012, 0.01, 0.01] }, ell([0, 1.853, 0.222], [0.021, 0.015, 0.013]), { ...ell([0.043, 1.889, 0.122], [0.0095, 0.0095, 0.0085]), ...M });
  m.add({ mat: fur, bone: 'head', k: 0.01, col: c }, { ...furry(cut(ell([0.083, 1.925, 0.0], [0.034, 0.036, 0.018], [0, 0.35, -0.35]), (x, y, z) => -(Math.hypot((x - 0.086) / 1, (y - 1.928) / 1, (z - 0.02) / 0.9) - 0.018)), 0.008, 90), ...M });
  m.add({ mat: stone, bone: 'head', col: [0.55, 0.49, 0.36] }, { ...cap([0.027, 1.822, 0.186], [0.028, 1.79, 0.19], 0.0065, 0.002), ...M }, { ...cap([0.042, 1.822, 0.15], [0.044, 1.8, 0.152], 0.005, 0.002), ...M });
  return m;
}

export function wizardHat() {
  const m = new Model();
  const felt = (x, y, z) => { const n = 0.85 + 0.3 * noise(x * 30, y * 30, z * 30); return [0.062 * n, 0.068 * n, 0.125 * n]; };
  const dy = (x, z) => 1.775 + 0.03 * Math.sin(Math.atan2(z, x) * 2 + 0.7) + 0.35 * Math.pow(Math.hypot(x, z), 2);
  m.add({ mat: cloth, tint: 1, bone: 'head', k: 0.03, col: felt }, { f: (x, y, z) => { const r = Math.hypot(x, z * 0.96); return Math.max(Math.abs(y - dy(x, z) + (r > 0.09 ? (r - 0.09) * 0.16 : 0)) - 0.007, r - 0.215 - 0.008 * noise(x * 9, 0, z * 9)) * 0.85; }, c: [0, 1.79, 0], R: 0.27 },
    cut(cap([0, 1.79, 0.002], [0, 1.9, -0.024], 0.111, 0.077), (x, y) => 1.775 - y), cap([0, 1.9, -0.028], [0.012, 2.02, -0.062], 0.07, 0.043), cap([0.012, 2.02, -0.062], [0.035, 2.075, -0.12], 0.04, 0.02), cap([0.035, 2.075, -0.12], [0.045, 2.07, -0.165], 0.019, 0.008));
  m.add({ mat: leather, bone: 'head', col: [0.23, 0.095, 0.04] }, band([0, 1.83, -0.007], 0.104, 0.106, 0.017, 0.006, [-0.13, 0, 0])); m.add({ mat: metal, bone: 'head', col: [0.5, 0.4, 0.22] }, cut(box([0, 1.84, 0.103], [0.026, 0.024, 0.006], 0.005), (x, y) => 0.013 - Math.max(Math.abs(x), Math.abs(y - 1.84))));
  return m;
}

/** Height of the shoulders under whatever lies on them. */
const LIE = (x, z) => 1.556 + 0.004 * smooth(0.11, 0.17, Math.abs(x)) - (z > 0 ? 3.1 * z ** 1.6 : 3.8 * z * z);
/** What hangs from a helmet: close round the throat, it spreads over the shoulders in soft pleats and ends there. `ride` in the bake makes it go with the clothes under it. */
const mantle = (throat, wide, deep, t, fold, up, torn = 0) => ({ f: (x, y, z) => {
  const w = z + 0.01, r = Math.hypot(x, w), a = Math.atan2(x, w), slope = z > 0 ? 4.96 * z ** 0.6 : -7.6 * z, pleat = fold * Math.sin(a * 8 + 0.9 * Math.sin(a * 3 + 1) + 0.5) * smooth(throat * 1.02, throat * 1.5, r), slack = 0.4 * fold * Math.sin(y * 74 + Math.sin(a * 2) * 2.4) * smooth(1.67, 1.61, y);
  const neck = r - throat * (1 + 0.05 * Math.cos(2 * a)) - 0.02 * smooth(1.7, 1.56, y) - slack, lie = (y - LIE(x, z) - 0.01 - pleat) / Math.sqrt(1 + slope * slope), k = 0.07, h = Math.max(0, k - Math.abs(neck - lie)) / k, d = Math.min(neck, lie) - (h * h * k) / 4;
  return Math.max(Math.abs(d) - t, (Math.hypot(x / wide, w / (z > 0 ? deep : deep * 1.08)) - 1 - torn * Math.sin(a * 13)) * 0.14, y - up) * 0.8;
}, c: [0, 1.6, 0], R: 0.3 });

export function kettleHat() {
  const m = new Model();
  m.add({ mat: mail, bone: 'head', col: [0.22, 0.22, 0.23] }, cut(mantle(0.104, 0.185, 0.142, 0.0042, 0.0055, 1.765), (x, y, z) => -(Math.hypot(x / 0.064, (y - 1.685) / 0.083, (z - 0.1) / 0.09) - 1) * 0.05));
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
  m.add({ mat: cloth, tint: 1, bone: 'head', k: 0.03, col: (x, y, z) => { const n = 0.8 + 0.35 * noise(x * 25, y * 25, z * 25); return [0.35 * n, 0.32 * n, 0.3 * n]; } },
    cut(disp(ell([0, 1.728, -0.03], [0.125, 0.152, 0.14], [0.12, 0, 0]), 0.006, (x, y, z) => Math.sin(y * 60 + z * 40)), (x, y, z) => -(Math.hypot(x / 0.092, (y - 1.69) / 0.118, (z - 0.12) / 0.15) - 1) * 0.08), cut(mantle(0.112, 0.195, 0.15, 0.0062, 0.0085, 1.72, 0.02), (x, y, z) => -(Math.hypot(x / 0.078, (y - 1.665) / 0.088, (z - 0.13) / 0.12) - 1) * 0.06));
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
function weapon(side, build, fine) {
  const m = new Model(), b = side > 0 ? 'slotL' : 'slotR', X = HOLD[0] * side; if (fine) m.fine = fine;
  // local (u across, v along the blade, w up through the fist) -> world
  const L = (p) => ({ ...p, bone: b, c: [X - side * p.c[0], HOLD[1] + p.c[2], p.c[1]], f: (x, y, z) => p.f((X - x) * side, z, y - HOLD[1]) });
  // colours are asked for in the same frame as shapes
  build({ add: (o, ...ps) => m.add({ ...o, bone: b, ...(typeof o.col === 'function' && fine ? { col: (x, y, z) => o.col((X - x) * side, z, y - HOLD[1]) } : {}) }, ...ps.flat().map(L)) });
  return m;
}
const STEEL = [0.5, 0.51, 0.53], GRIP = [0.085, 0.05, 0.03], BRASS = [0.5, 0.35, 0.15];
const grip = (m, a, b, r = 0.014) => m.add({ mat: leather, col: GRIP }, disp(cap([0, a, 0], [0, b, 0], r), 0.002, (x, y, z) => Math.sin(y * 330 + Math.atan2(x, z))));
const shaft = (m, a, b, r = 0.0155) => m.add({ mat: wood, col: (x, y, z) => { const n = 0.8 + 0.4 * noise(x * 60, y * 60, z * 9); return [0.2 * n, 0.125 * n, 0.07 * n]; } }, cap([0, a, 0], [0, b, 0], r, r * 0.92));
/** Cord wound tight round a handle, oval under the fingers, and the ring that ends it on each side. */
const wound = (m, a, b, r, flat = 0.86, col = GRIP) => { const c = (a + b) / 2; m.add({ mat: leather, col: (u, v, w) => { const t = (((v * 172 + Math.atan2(u, w) / 6.283) % 1) + 1) % 1, n = 1 + 0.25 * noise(u * 60, v * 60, w * 60); return col.map((q) => q * n * (t < 0.2 ? 0.45 : 1)); } }, { f: (u, v, w) => { const k = 1 + 0.07 * Math.cos(((v - c) / (b - a)) * 6.283), t = (((v * 172 + Math.atan2(u, w) / 6.283) % 1) + 1) % 1; return Math.max((Math.hypot(u, w / flat) - r * k) * flat - 0.0011 * Math.sin(t * Math.PI), a - v, v - b) * 0.85; }, c: [0, c, 0], R: Math.hypot((b - a) / 2, r * 1.15) }); };
const ring2 = (v, r, t, h) => ({ f: (u, y, w) => Math.hypot(Math.max(0, Math.abs(y - v) - h), Math.hypot(u, w) - r) - t, c: [0, v, 0], R: r + t + h });
export const sword = () => weapon(-1, (m) => {
  // handle: cord over leather, a ring in the middle, a wheel at the end with a stud in it
  wound(m, -0.088, -0.004, 0.0152); wound(m, 0.006, 0.092, 0.0156); m.add({ mat: metal, col: BRASS, k: 0.002 }, ring2(0.001, 0.0138, 0.0026, 0.0016), ring2(-0.0885, 0.0125, 0.0026, 0.001), ring2(0.0925, 0.014, 0.0024, 0.001));
  const wheel = [0, -0.116, 0]; m.add({ mat: metal, col: STEEL.map((c) => c * 0.86), k: 0.004 }, { f: (u, v, w) => { const r = Math.hypot(u, v - wheel[1]); return Math.hypot(Math.max(0, r - 0.0225), Math.max(0, Math.abs(w) - 0.0072 - 0.0035 * smooth(0.0205, 0.0165, r))) - 0.0032; }, c: wheel, R: 0.034 }, cap([0, -0.092, 0], [0, -0.104, 0], 0.0115, 0.0125)); m.add({ mat: metal, col: BRASS }, ...[-1, 1].map((s) => ({ f: (u, v, w) => { const r = Math.hypot(u, v - wheel[1]), a = Math.atan2(u, v - wheel[1]); return Math.max(Math.abs(w - s * 0.0135) - 0.0017 - 0.0009 * Math.cos(a * 6) * smooth(0.004, 0.009, r), r - 0.0125) * 0.8; }, c: [0, wheel[1], s * 0.0135], R: 0.014 })), cap([0, -0.139, 0], [0, -0.1465, 0], 0.0062, 0.0042));
  // guard: a block, two arms that lean to the blade and open at the ends
  m.add({ mat: metal, col: (u) => (Math.abs(Math.abs(u) - 0.0215) < 0.0012 ? BRASS.map((c) => c * 0.5) : BRASS), k: 0.0055 }, box([0, 0.1045, 0], [0.019, 0.0105, 0.0125], 0.005), ...[-1, 1].flatMap((s) => [cap([s * 0.014, 0.104, 0], [s * 0.074, 0.112, 0], 0.0092, 0.0066), cap([s * 0.074, 0.112, 0], [s * 0.093, 0.1215, 0], 0.0068, 0.0092), ell([s * 0.0965, 0.1235, 0], [0.0098, 0.0112, 0.0118])]), ...[-1, 1].map((s) => box([0, 0.121, s * 0.0062], [0.0085, 0.013, 0.0024], 0.002)));
  // blade: hollow down the middle, edges ground in two bevels, letters cut near the guard
  const wide = (v) => 0.0268 * (1 - 0.27 * smooth(0.1, 0.9, v)) * Math.sqrt(clamp((0.972 - v) / 0.13, 0, 1)), run = (v) => smooth(0.655, 0.6, v), mark = (u, v) => { const t = (v - 0.165) / 0.0145, i = Math.floor(t); if (i < 0 || i > 12 || i === 4 || i === 9) return 0; const a = t - i - 0.5, b = u / 0.0145, k = (i * 7) % 5; return Math.abs(b) < 0.3 && (Math.abs(a + 0.22) < 0.07 || (k % 2 ? Math.abs(a - b * 0.9) < 0.075 : Math.abs(Math.abs(b) - 0.2 - a * 0.3) < 0.06) || (k > 2 && Math.abs(a - 0.2) < 0.06)) ? 1 : 0; };
  m.add({ mat: metal, col: (u, v) => { const e = Math.abs(u) / Math.max(0.004, wide(v)), n = 1 + 0.05 * noise(u * 30, v * 14, 3), ground = e > 0.74 ? 1.18 : 1; return (mark(u, v) ? [0.13, 0.1, 0.075] : STEEL.map((c) => c * n * ground)); } }, { f: (u, v, w) => { const W = wide(v), a = Math.abs(u), e = a / Math.max(0.003, W), body = 0.0046 * (1 - 0.2 * smooth(0.1, 0.9, v)), h = e < 0.74 ? mix(body, body * 0.66, e / 0.74) : mix(body * 0.66, 0.0004, (e - 0.74) / 0.26), groove = 0.0021 * run(v) * smooth(0.0074, 0.0058, a) + (mark(u, v) ? 0.0006 : 0); return Math.max((Math.abs(w) - h + groove) * 0.92, a - W, 0.098 - v, v - 0.972) * 0.85; }, c: [0, 0.535, 0], R: 0.45 });
}, 1.7);
/** A bearded axe: eye, cheeks, a bevel to the edge, a line cut along it. The edge looks where the knuckles do. */
const axeHead = (m, y) => {
  const iron = STEEL.map((c) => c * 0.62), low = (u) => 0.036 + 0.07 * smooth(0.04, 0.112, u), high = (u) => 0.036 + 0.022 * smooth(0.03, 0.14, u) ** 1.5, edge = (u, v) => Math.hypot(u + 0.005, v + 0.024) - 0.158, flat = (u, v) => Math.max(edge(u, v), v - high(u), -v - low(u), -u - 0.03), line = (u, v) => { const d = flat(u, v); return u > 0.03 && (Math.abs(d + 0.0275) < 0.0011 || Math.abs(d + 0.0312) < 0.0008) ? 1 : 0; }, tie = (u, v) => { const a = (u - 0.06) / 0.022, b = (v + 0.004) / 0.022, r = Math.hypot(a, b), t = Math.atan2(b, a); return r < 1.05 && (Math.abs(r - 0.95) < 0.07 || Math.abs(r - 0.5 - 0.34 * Math.cos(t * 3)) < 0.085) ? 1 : 0; };
  m.add({ mat: metal, k: 0.004, col: (q, v, w) => { const u = -q, V = v - y, d = edge(u, V), n = 1 + 0.16 * fbm(u * 26, v * 26, w * 26); return line(u, V) || tie(u, V) ? [0.1, 0.08, 0.06] : d > -0.02 ? STEEL.map((c) => c * 1.05) : iron.map((c) => c * n); } }, { f: (q, v, w) => { const u = -q, V = v - y, d = edge(u, V), t = u < 0.03 ? 0.0225 : mix(0.0225, 0.0068, smooth(0.028, 0.075, u)), h = d > -0.021 ? mix(0.0066, 0.0005, clamp((d + 0.021) / 0.021, 0, 1)) : t, cutIn = line(u, V) || tie(u, V) ? 0.0009 : 0; return Math.max(flat(u, V), Math.abs(w) - Math.min(h, t) + cutIn) * 0.72; }, c: [-0.06, y - 0.02, 0], R: 0.145 }, box([0.036, y, 0], [0.012, 0.022, 0.0165], 0.005));
};
export const axe = (side = -1) => weapon(side, (m) => {
  const ash = (u, v, w) => { const n = 0.78 + 0.32 * noise(u * 95, v * 7, w * 95) + 0.16 * noise(u * 30, v * 30, w * 30); return [0.23 * n, 0.142 * n, 0.078 * n]; };
  m.add({ mat: wood, col: ash, k: 0.01 }, { f: (u, v, w) => { const b = 0.004 * Math.sin((v - 0.05) * 6), r = 0.0158 + 0.0014 * Math.cos(v * 9) + 0.004 * smooth(-0.12, -0.18, v); return Math.max((Math.hypot(u - b, (w) / 0.84) - r) * 0.84, -0.19 - v, v - 0.515) * 0.95; }, c: [0, 0.16, 0], R: 0.36 }); axeHead(m, 0.455);
  wound(m, -0.125, 0.085, 0.0182, 0.86, [0.105, 0.06, 0.034]); m.add({ mat: metal, col: STEEL.map((c) => c * 0.55), k: 0.003 }, ring2(-0.184, 0.0165, 0.0035, 0.007), ell([0, -0.194, 0], [0.0165, 0.006, 0.0145]), ...[-1, 1].map((s) => box([0.001, 0.372, s * 0.0148], [0.0085, 0.052, 0.0021], 0.002)), box([0.002, 0.5, 0], [0.0045, 0.018, 0.012], 0.002)); m.add({ mat: metal, col: BRASS }, ...[-1, 1].flatMap((s) => [0.336, 0.366, 0.396].map((v) => ell([0.001, v, s * 0.0172], [0.0042, 0.0042, 0.0026]))));
  // thongs that hold the head, and a loop for the wrist
  m.add({ mat: leather, col: [0.17, 0.1, 0.055], k: 0.0015 }, ...[0.408, 0.4145, 0.421].map((v) => ring2(v, 0.0162, 0.0032, 0.001)), cap([0, -0.168, 0.012], [0.02, -0.205, 0.016], 0.0028), cap([0.02, -0.205, 0.016], [0.034, -0.262, 0.004], 0.0028), cap([0.034, -0.262, 0.004], [0.016, -0.282, -0.008], 0.0028), cap([0.016, -0.282, -0.008], [0.004, -0.23, -0.014], 0.0028), cap([0.004, -0.23, -0.014], [0, -0.17, -0.012], 0.0028));
}, 1.7);
export const maul = () => weapon(-1, (m) => {
  const iron = (x, y, z) => { const n = 0.8 + 0.3 * fbm(x * 22, y * 22, z * 22); return [0.205 * n, 0.2 * n, 0.196 * n]; }, worked = [0.33, 0.32, 0.31];
  shaft(m, -0.45, 1.03, 0.0195); grip(m, -0.14, 0.14, 0.023); m.add({ mat: leather, col: GRIP }, disp(cap([0, 0.34, 0], [0, 0.46, 0], 0.0215), 0.002, (x, y) => Math.sin(y * 300))); m.add({ mat: metal, col: worked, k: 0.004 }, band([0, -0.45, 0], 0.0205, 0.0205, 0.016, 0.004), ell([0, -0.472, 0], [0.021, 0.014, 0.021]));
  // forged head: a waist round the shaft, two faces, each with its collar and its bevel
  m.add({ mat: metal, k: 0.014, col: iron }, box([0, 0.955, 0], [0.12, 0.046, 0.044], 0.012), ...[-1, 1].map((s) => box([s * 0.098, 0.955, 0], [0.036, 0.066, 0.062], 0.016)));
  m.add({ mat: metal, col: worked, k: 0.004 }, ...[-1, 1].flatMap((s) => [box([s * 0.064, 0.955, 0], [0.006, 0.0665, 0.0625], 0.012), box([s * 0.136, 0.955, 0], [0.007, 0.055, 0.051], 0.012)]));
  // straps down the shaft, their rivets, and a point on top
  m.add({ mat: metal, col: worked, k: 0.003 }, ...[-1, 1].map((s) => box([0, 0.83, s * 0.02], [0.0125, 0.115, 0.0035], 0.003)), ...[-1, 1].flatMap((s) => [0.75, 0.81, 0.87].map((y) => ell([0, y, s * 0.0245], [0.0055, 0.0055, 0.004]))), cap([0, 1.0, 0], [0, 1.03, 0], 0.028, 0.02), cap([0, 1.03, 0], [0, 1.1, 0], 0.017, 0.002));
});
/** A sack stuffed with straw, a face drawn on it: what the recruits hit. */
export function sack() {
  const m = new Model(), jute = (x, y, z) => { const e = 0.86 + 0.16 * noise(x * 26, y * 26, z * 26) + 0.05 * Math.sin(x * 900) * Math.sin(y * 900), X = Math.abs(x), eye = z > 0.03 && Math.min(Math.abs(X - 0.034 - (y - 1.715)), Math.abs(X - 0.034 + (y - 1.715))) < 0.0035 && Math.hypot(X - 0.034, y - 1.715) < 0.017, mouth = z > 0.03 && X < 0.045 && (Math.abs(y - 1.642 - X * 0.12) < 0.003 || (Math.abs(((x * 90 + 50) % 1) - 0.5) < 0.14 && Math.abs(y - 1.642 - X * 0.12) < 0.0095)); return eye || mouth ? [0.05, 0.035, 0.025] : [0.47 * e, 0.36 * e, 0.21 * e]; };
  m.add({ mat: cloth, bone: 'head', k: 0.04, col: jute }, worn([ell([0, 1.7, 0.004], [0.098, 0.125, 0.104]), ell([0, 1.6, 0], [0.06, 0.05, 0.06]), ell([0, 1.545, 0], [0.088, 0.035, 0.084])], 0.008, (x, y, z) => crease(Math.atan2(x, z) * 3.2, y * 9 + 2, 1) + 0.8 * crease(Math.atan2(x, z) * 6, y * 3, 5) * smooth(1.68, 1.58, y)));
  m.add({ mat: cloth, bone: 'head', col: [0.42, 0.31, 0.17] }, disp(band([0, 1.586, 0], 0.062, 0.062, 0.005, 0.0075, [0.06, 0, 0]), 0.002, (x, y, z) => Math.sin(Math.atan2(x, z) * 30 + y * 500)), ...Array.from({ length: 14 }, (_, i) => { const a = i * 0.449, r = 0.062, h = noise(i * 3.1, 1, 2) * 0.02; return cap([Math.sin(a) * r, 1.545, Math.cos(a) * r], [Math.sin(a + 0.2) * (r + 0.055), 1.515 + h, Math.cos(a + 0.2) * (r + 0.055)], 0.0035, 0.0018); }));
  return m;
}
const crease = (x, y, z) => { const v = noise(x, y, z), n = 1 - Math.sqrt(v * v + 0.014); return n * n * n - 0.3; };
export const spear = () => weapon(-1, (m) => { shaft(m, -0.8, 1.15, 0.0145); m.add({ mat: metal, col: STEEL.map((c) => c * 0.85) }, { f: (x, y, z) => { const w = 0.033 * Math.min(smooth(1.13, 1.2, y) * 1, clamp((1.42 - y) / 0.2, 0, 1)); return Math.max(Math.abs(x) * 0.3 + Math.abs(z) - w * 0.3 - 0.001, 1.13 - y, y - 1.42) * 0.85; }, c: [0, 1.27, 0], R: 0.17 }, cap([0, 1.08, 0], [0, 1.17, 0], 0.02, 0.012)); m.add({ mat: cloth, tint: 1, col: [0.6, 0.56, 0.5] }, disp(cap([0, 1.03, 0], [0, 1.07, 0], 0.024), 0.004, (x, y, z) => Math.sin(y * 300))); });
export const staff = () => weapon(-1, (m) => {
  // it runs straight, and thinner, where it is wound for the hands and where rings hold it: whatever swells there would come out through them
  const bend = (t) => 0.008 * smooth(0.2, 0.34, Math.abs(t)) * smooth(0.79, 0.7, Math.abs(t)), root = (t) => [Math.sin(t * 9) * bend(t), t, Math.cos(t * 7) * bend(t)], girth = (t) => mix(0.0135, 0.0162 + 0.0022 * Math.sin(((t + 0.85) / 0.0928) * 1.1), smooth(0.19, 0.29, Math.abs(t))), rune = (u, v, w) => { const t = (v - 0.36) / 0.03, i = Math.floor(t), a = t - i - 0.5, s = Math.atan2(u, w) * 0.0165, b = s / 0.03; if (i < 0 || i > 9 || Math.abs(b) > 0.34) return 0; const k = (i * 5) % 7; return Math.abs(b + 0.2) < 0.055 && Math.abs(a) < 0.36 ? 1 : Math.abs(a - (k % 3) * 0.16 + 0.12 - b * (k % 2 ? 0.8 : -0.8)) < 0.055 || (k > 3 && Math.abs(a + 0.22 - b * 0.7) < 0.055) ? 1 : 0; };
  // a root that grew in a spiral, burned with signs, open like a hand at the top
  const bark = (u, v, w) => { const c = root(v), a = Math.atan2(u - c[0], w - c[2]); return 0.55 * Math.sin(a * 3 + v * 26) + 0.45 * noise(u * 70, v * 9, w * 70) - (rune(u, v, w) ? 1.1 : 0); };
  m.add({ mat: wood, k: 0.012, col: (u, v, w) => { const n = 0.72 + 0.42 * noise(u * 90, v * 10, w * 90) + 0.16 * bark(u, v, w); return rune(u, v, w) ? [0.03, 0.022, 0.018] : [0.19 * n, 0.115 * n, 0.064 * n]; } }, ...[...Array(18)].map((_, i) => { const a = -0.85 + i * 0.0928, b = a + 0.0928; return disp(cap(root(a), root(b), girth(a), girth(b)), 0.0017, bark); }),
    ...[0, 1, 2].flatMap((k) => { const a = (k / 3) * Math.PI * 2, d = (r, y) => [Math.sin(a + y * 2.2) * r, y, Math.cos(a + y * 2.2) * r]; return [cap(d(0.008, 0.79), d(0.04, 0.845), 0.0145, 0.0115), cap(d(0.04, 0.845), d(0.058, 0.905), 0.0115, 0.0092), cap(d(0.058, 0.905), d(0.054, 0.965), 0.0092, 0.0068), cap(d(0.054, 0.965), d(0.031, 1.012), 0.0068, 0.0042), cap(d(0.031, 1.012), d(0.02, 1.034), 0.0042, 0.0018)]; }));
  // the stone: six long faces and two points
  m.add({ mat: glow, col: (u, v) => { const n = 0.75 + 0.5 * noise(u * 60, v * 30, 5); return [0.32 * n, 0.62 * n, 1 * n]; } }, { f: (u, v, w) => { let d = 0; for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + 0.3; d = Math.max(d, u * Math.sin(a) + w * Math.cos(a)); } const V = Math.abs(v - 0.918); return Math.max(d - 0.0265, d * 0.72 + V * 0.69 - 0.0415) * 0.95; }, c: [0, 0.918, 0], R: 0.066 });
  m.add({ mat: metal, col: (u, v, w) => (Math.abs(Math.sin(Math.atan2(u, w) * 6 + v * 260)) < 0.3 ? BRASS.map((c) => c * 0.5) : BRASS), k: 0.002 }, ring2(0.795, 0.0185, 0.0036, 0.012), ring2(0.2, 0.0185, 0.0024, 0.005), ring2(-0.2, 0.0185, 0.0024, 0.005), ring2(-0.815, 0.0165, 0.0036, 0.022), cap([0, -0.84, 0], [0, -0.866, 0], 0.012, 0.006));
  wound(m, -0.185, 0.185, 0.0198, 0.98, [0.1, 0.058, 0.034]);
}, 1.5);
export const bow = () => weapon(1, (m) => {
  // strung: the tips come back towards whoever holds it, and give when the string is drawn (it hangs from bone `cape0`, see packs.ts)
  const w = (t) => [0.165 * t * t - Math.max(0, Math.abs(t) - 0.88) * 0.18, t * 0.74, 0], ps = [], skin = (x, y, z) => { const k = 0.3 * Math.min(1, (z / 0.74) ** 2); return { slotL: 1 - k, cape0: k }; };
  for (let i = -8; i < 8; i++) ps.push(cap(w(i / 8), w((i + 1) / 8), 0.0155 - Math.abs(i / 8) * 0.0085, 0.0155 - Math.abs((i + 1) / 8) * 0.0085));
  m.add({ mat: wood, k: 0.006, col: [0.17, 0.095, 0.05], skin }, ...ps); grip(m, -0.06, 0.06, 0.019);
});
export const shield = () => { // strapped to the left forearm, facing outward
  const m = new Model(), C = [0.66, 0.02], R = 0.41, O = [C[0], 1.54, C[1]]; m.fine = 1.3;
  const rad = (x, z) => Math.hypot(x - C[0], z - C[1]), top = (r) => 1.565 - r * r * 0.32, face = (x, y, z, t) => { const r = rad(x, z); return Math.max(Math.abs(y - top(r)) - t, r - R) * 0.92; }, P = 0.0815, plank = (x) => { const q = (x + 2.012) / P, i = Math.floor(q); return [i, (q - i - 0.5) * P]; };
  const gap = (x) => smooth(P / 2 - 0.0028, P / 2 - 0.0006, Math.abs(plank(x)[1])), grain = (x, z) => { const [i] = plank(x); return noise(x * 120 + i * 7, i * 3.1, z * 6) * 0.6 + noise(x * 300, i * 5.7, z * 14) * 0.4; }, front = (x, y, z) => y > top(rad(x, z));
  // six arms that turn round the boss between two rings, bone white on the dye; the paint has gone where it gets knocked
  const chip = (x, y, z) => { const r = rad(x, z), [i, u] = plank(x), n = fbm(x * 15 + i, z * 15, 3) + 0.45 * noise(x * 70, z * 34, 9); return n + 0.55 * smooth(0.3, 0.38, r) + 0.42 * smooth(P * 0.34, P * 0.5, Math.abs(u)) + 0.3 * smooth(0.12, 0.09, r) > 0.62; }, white = (x, z) => { const r = rad(x, z), a = Math.atan2(x - C[0], z - C[1]), w = Math.sin(a * 6 + r * 13); return (r > 0.128 && r < 0.327 && w > 0.18 + 1.1 * smooth(0.27, 0.33, r)) || Math.abs(r - 0.117) < 0.0055 || Math.abs(r - 0.342) < 0.0065; };
  const oak = (x, y, z, k) => { const n = (0.84 + 0.36 * grain(x, z) + 0.16 * noise(plank(x)[0] * 3.3, 1, 2)) * k * (1 - 0.62 * gap(x)); return [0.33 * n, 0.215 * n, 0.12 * n]; };
  m.add({ mat: wood, bone: 'lowerarm', tint: (x, y, z) => (front(x, y, z) && !chip(x, y, z) && !white(x, z) ? 1 : 0), col: (x, y, z) => { if (!front(x, y, z) || chip(x, y, z)) return oak(x, y, z, front(x, y, z) ? 0.95 : 0.8); const n = 0.92 + 0.12 * grain(x, z) - 0.45 * gap(x) + 0.08 * noise(x * 22, z * 22, 4); return white(x, z) ? [0.6 * n, 0.55 * n, 0.44 * n] : [0.6 * n, 0.59 * n, 0.57 * n]; } }, { f: (x, y, z) => face(x, y, z, 0.0085 - 0.0024 * gap(x) - 0.0005 * grain(x, z) + (front(x, y, z) && !chip(x, y, z) ? 0.0005 : 0)), c: O, R: 0.44 });
  const iron = (x, y, z) => { const n = 0.86 + 0.24 * fbm(x * 24, y * 24, z * 24); return [0.33 * n, 0.325 * n, 0.32 * n]; }, brass = [0.5, 0.36, 0.17];
  // rim in six lengths, each with its rivets; boss on a flange; a back with two battens
  const joint = (x, z) => { const a = ((Math.atan2(x - C[0], z - C[1]) / 6.283) * 6 + 6.25) % 1; return Math.abs(a - 0.5) * R * 1.047; };
  m.add({ mat: metal, bone: 'lowerarm', col: iron, k: 0.0015 }, { f: (x, y, z) => { const r = rad(x, z); return Math.max(Math.abs(y - top(r)) - 0.0125 - 0.0014 * smooth(0.013, 0.011, joint(x, z)), r - R - 0.0035, R - 0.0265 - 0.004 * smooth(0.02, 0.014, joint(x, z)) - r) * 0.92; }, c: O, R: 0.45 });
  m.add({ mat: metal, bone: 'lowerarm', col: iron, k: 0.006 }, cut(ell([C[0], 1.562, C[1]], [0.078, 0.058, 0.078]), (x, y) => 1.57 - y), { f: (x, y, z) => { const r = rad(x, z); return Math.max(Math.abs(y - top(r) - 0.009) - 0.0036, r - 0.101 - 0.0022 * Math.cos(Math.atan2(x - C[0], z - C[1]) * 8)) * 0.9; }, c: O, R: 0.13 }); m.add({ mat: metal, bone: 'lowerarm', col: brass }, ell([C[0], 1.6195, C[1]], [0.0105, 0.0085, 0.0105]), { f: (x, y, z) => { const r = rad(x, z); return Math.hypot(r - 0.066, y - 1.594) - 0.0024; }, c: O, R: 0.1 });
  const stud = (r, a, h, s = 1) => { const x = C[0] + Math.sin(a) * r, z = C[1] + Math.cos(a) * r; return ell([x, top(r) + h, z], [0.0082 * s, 0.0062 * s, 0.0082 * s]); };
  m.add({ mat: metal, bone: 'lowerarm', col: brass }, ...Array.from({ length: 18 }, (_, i) => stud(R - 0.0115, (i / 18) * 6.283 + 0.1745, 0.0125)), ...Array.from({ length: 8 }, (_, i) => stud(0.0905, (i / 8) * 6.283, 0.0125, 0.72)), ...Array.from({ length: 18 }, (_, i) => stud(R - 0.0115, (i / 18) * 6.283 + 0.1745, -0.0125, 0.7)));
  for (const z of [-0.215, 0.255]) m.add({ mat: wood, bone: 'lowerarm', col: (x, y, q) => { const n = 0.72 + 0.4 * noise(x * 7, q * 110, 3); return [0.24 * n, 0.15 * n, 0.082 * n]; } }, { f: (x, y, q) => Math.max(Math.abs(q - z) - 0.021, Math.abs(y - top(rad(x, q)) + 0.0145) - 0.0068, rad(x, q) - 0.368) * 0.9, c: [C[0], 1.52, z], R: 0.36 }); m.add({ mat: metal, bone: 'lowerarm', col: iron }, ...[-0.215, 0.255].flatMap((z) => [-0.24, -0.08, 0.08, 0.24].map((x) => ell([C[0] + x, top(rad(C[0] + x, z)) - 0.0215, z], [0.0072, 0.004, 0.0072]))));
  // a quilted pad behind the arm, two straps round it and a grip for the hand
  m.add({ mat: leather, bone: 'lowerarm', col: (x, y, z) => { const s = Math.min(Math.abs(((((x + z) * 26) % 1) + 1) % 1 - 0.5), Math.abs(((((x - z) * 26) % 1) + 1) % 1 - 0.5)); return s < 0.05 ? [0.075, 0.045, 0.028] : [0.17, 0.1, 0.058]; } }, disp(box([0.625, 1.545, 0.0], [0.1, 0.0125, 0.074], 0.008), 0.0035, (x, y, z) => Math.min(1, 4 * Math.min(Math.abs(((((x + z) * 26) % 1) + 1) % 1 - 0.5), Math.abs(((((x - z) * 26) % 1) + 1) % 1 - 0.5)))));
  const strap = (x, w, y0, ry, rz, col) => m.add({ mat: leather, bone: 'lowerarm', col: (px) => (Math.abs(Math.abs(px - x) - w + 0.0035) < 0.001 ? col.map((c) => c * 2.1) : col) }, { f: (px, y, z) => { const h = y > y0 ? Math.abs(Math.abs(z) - rz) : Math.abs((Math.hypot((y - y0) / ry, z / rz) - 1) * Math.min(ry, rz)); return Math.max(h - 0.0044, Math.abs(px - x) - w, y - 1.55) * 0.9; }, c: [x, 1.48, 0], R: 0.13 });
  strap(0.575, 0.0165, 1.47, 0.0672, 0.0702, [0.13, 0.072, 0.038]); m.add({ mat: metal, bone: 'lowerarm', col: brass }, cut(box([0.575, 1.5, 0.0715], [0.021, 0.015, 0.0028], 0.002), (x, y) => 0.0105 - Math.max(Math.abs(x - 0.575) * 0.72, Math.abs(y - 1.5))));
  m.add({ mat: leather, bone: 'lowerarm', col: [0.11, 0.062, 0.034], k: 0.006 }, disp(cap([0.8, 1.434, -0.05], [0.8, 1.434, 0.05], 0.0142), 0.0011, (x, y, z) => Math.sin(z * 900)), ...[-1, 1].flatMap((s) => [cap([0.8, 1.434, s * 0.05], [0.798, 1.46, s * 0.0665], 0.0125, 0.0095), cap([0.798, 1.46, s * 0.0665], [0.794, 1.548, s * 0.071], 0.0095)])); m.add({ mat: metal, bone: 'lowerarm', col: iron }, ...[-1, 1].map((s) => box([0.794, 1.5435, s * 0.071], [0.019, 0.0045, 0.014], 0.003)));
  for (const g of m.groups) for (const p of g.parts) p.side = 1;
  return m;
};

export function arrow() { const m = new Model(); m.add({ mat: wood, bone: 'root', col: [0.3, 0.2, 0.11] }, cap([0, 0, -0.38], [0, 0, 0.34], 0.0045)); m.add({ mat: metal, bone: 'root', col: [0.4, 0.4, 0.42] }, cap([0, 0, 0.34], [0, 0, 0.42], 0.011, 0.001)); m.add({ mat: cloth, bone: 'root', col: [0.5, 0.46, 0.4] }, box([0, 0, -0.32], [0.026, 0.0016, 0.055], 0.001), box([0, 0, -0.32], [0.0016, 0.026, 0.055], 0.001)); return m; }
