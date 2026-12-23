import * as T from 'three';
import { depthMaterial, material } from './glsl.js';
import type { View } from './view.js';

export type GunId = 'colmillo' | 'enjambre' | 'trueno' | 'rugido' | 'ojo' | 'aliento';
type V = [number, number, number];
/** Surface: colour, roughness, metal, glow. */
interface Mat { c: V; r: number; m: number; e?: number }
const BONE: Mat = { c: [0.6, 0.52, 0.39], r: 0.52, m: 0 }, IRON: Mat = { c: [0.12, 0.125, 0.14], r: 0.38, m: 1 }, DARK: Mat = { c: [0.055, 0.055, 0.065], r: 0.5, m: 1 }, BRASS: Mat = { c: [0.62, 0.4, 0.15], r: 0.3, m: 1 }, HIDE: Mat = { c: [0.13, 0.065, 0.032], r: 0.78, m: 0 }, CLOTH: Mat = { c: [1, 1, 1], r: 0.9, m: 0 }, HORN: Mat = { c: [0.1, 0.068, 0.046], r: 0.46, m: 0 };
const glow = (e = 1): Mat => ({ c: [1, 1, 1], r: 1, m: 0, e });
/** Moving pieces, each with its own matrix: body, drum or bolt, magazine, slide, left hand, flash. */
export const PART = { body: 0, drum: 1, mag: 2, slide: 3, hand: 4, flash: 5, right: 6 } as const;
const PARTS = 7;

/** Small modelling kit: rounded lofts and rings, smoothed where the angle is soft. */
class Kit {
  private readonly tri: Array<{ p: [V, V, V]; m: Mat; k: number }> = []; private f = new T.Matrix4(); private k = 0;
  in(x: number, y: number, z: number, rx: number, ry: number, rz: number, fn: () => void, s = 1) { const o = this.f; this.f = o.clone().multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(s, s, s))); fn(); this.f = o; }
  part(k: number, fn: () => void) { const o = this.k; this.k = k; fn(); this.k = o; }
  private quad(a: V, b: V, c: V, d: V, m: Mat) { const [A, B, C, D] = [a, b, c, d].map((v) => { const w = new T.Vector3(...v).applyMatrix4(this.f); return [w.x, w.y, w.z] as V; }); for (const p of [[A, B, C], [A, C, D]] as Array<[V, V, V]>) if (p[0] !== p[1]) this.tri.push({ p, m, k: this.k }); }
  /** Rings along +Z: [z, half width, half height, roundness 0–1, offset x, offset y]. */
  loft(rings: Array<[number, number, number, number?, number?, number?]>, m: Mat, n = 16) {
    const at = (r: (typeof rings)[number], i: number): V => { const a = (i / n) * Math.PI * 2 + Math.PI / n, c = Math.cos(a), s = Math.sin(a), q = 1 - (r[3] ?? 1), e = 1 / Math.max(Math.abs(c), Math.abs(s)), k = 1 + (e - 1) * q; return [c * k * r[1] + (r[4] ?? 0), s * k * r[2] + (r[5] ?? 0), r[0]]; };
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) this.quad(at(rings[j], i), at(rings[j], i + 1), at(rings[j + 1], i + 1), at(rings[j + 1], i), m);
    for (const [r, flip] of [[rings[0], true], [rings[rings.length - 1], false]] as const) { if (r[1] < 1e-4) continue; const c: V = [r[4] ?? 0, r[5] ?? 0, r[0]]; for (let i = 0; i < n; i++) { const a = at(r, i), b = at(r, i + 1); if (flip) this.quad(c, b, a, c, m); else this.quad(c, a, b, c, m); } }
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, m: Mat, bevel = 0.18) { const b = Math.min(w, h, d) * bevel, W = w / 2, H = h / 2, D = d / 2; this.in(x, y, z, 0, 0, 0, () => this.loft([[-D, W - b, H - b, 0.12], [-D + b, W, H, 0.12], [D - b, W, H, 0.12], [D, W - b, H - b, 0.12]], m, 12)); }
  tube(r0: number, r1: number, z0: number, z1: number, m: Mat, n = 16) { this.loft([[z0, r0, r0], [z1, r1, r1]], m, n); }
  /** Hollow barrel mouth. */
  bore(r: number, t: number, z0: number, z1: number, m: Mat, inner: Mat = DARK, n = 16) { this.loft([[z1 - 0.03, r - t, r - t], [z1, r - t, r - t], [z1, r, r], [z0, r, r]], m, n); this.loft([[z1 - 0.032, r - t, r - t], [z1 - 0.03, r - t, r - t]], inner, n); }
  ring(R: number, r: number, m: Mat, o: { a0?: number; a1?: number; n?: number; s?: number; sy?: number } = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, n = o.n ?? 20, s = o.s ?? 8, sy = o.sy ?? 1, P = (i: number, j: number): V => { const a = a0 + ((a1 - a0) * i) / n, b = (j / s) * Math.PI * 2, q = R + Math.cos(b) * r; return [Math.cos(a) * q, Math.sin(a) * q * sy, Math.sin(b) * r]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) this.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), m);
  }
  /** Tapered tube through points: [x, y, z, radius]. */
  bend(pts: Array<[number, number, number, number]>, m: Mat, n = 10, flat = 1) {
    const v = pts.map((p) => new T.Vector3(p[0], p[1], p[2])), up = new T.Vector3(0, 1, 0), fr = v.map((_, i) => { const t = v[Math.min(v.length - 1, i + 1)].clone().sub(v[Math.max(0, i - 1)]).normalize(), x = new T.Vector3().crossVectors(Math.abs(t.y) > 0.95 ? new T.Vector3(1, 0, 0) : up, t).normalize(); return { x, y: new T.Vector3().crossVectors(t, x) }; });
    const P = (i: number, j: number): V => { const a = (j / n) * Math.PI * 2, r = pts[i][3], f = fr[i], c = Math.cos(a) * r, s = Math.sin(a) * r * flat; return [v[i].x + f.x.x * c + f.y.x * s, v[i].y + f.x.y * c + f.y.y * s, v[i].z + f.x.z * c + f.y.z * s]; };
    for (let i = 0; i < v.length - 1; i++) for (let j = 0; j < n; j++) this.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), m);
    for (const [i, f] of [[0, true], [v.length - 1, false]] as const) if (pts[i][3] > 1e-4) for (let j = 0; j < n; j++) { const c: V = [v[i].x, v[i].y, v[i].z]; if (f) this.quad(c, P(i, j + 1), P(i, j), c, m); else this.quad(c, P(i, j), P(i, j + 1), c, m); }
  }
  /** `split` returns two geometries over the same vertices: with and without the hands. */
  bake(): { full: T.BufferGeometry; bare: T.BufferGeometry } {
    const N = this.tri.map((t) => { const [a, b, c] = t.p.map((v) => new T.Vector3(...v)); return b.sub(a).cross(c.sub(a)); }), at = new Map<string, number[]>(), key = (v: V) => v.map((q) => Math.round(q * 20000)).join();
    this.tri.forEach((t, i) => t.p.forEach((v) => { const k = key(v) + '|' + t.k, l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }));
    const n = this.tri.length * 3, P = new Float32Array(n * 3), O = new Int8Array(n * 4), C = new Uint8Array(n * 4), S = new Uint8Array(n * 4), ix: number[] = [], bare: number[] = []; let o = 0;
    this.tri.forEach((t, i) => { const u = N[i].clone().normalize(), hand = t.k === PART.hand || t.k === PART.right; for (const v of t.p) {
      const s = new T.Vector3(); for (const j of at.get(key(v) + '|' + t.k)!) if (N[j].lengthSq() > 0 && N[j].clone().normalize().dot(u) > 0.7) s.add(N[j]); s.normalize();
      P.set(v, o * 3); O.set([s.x * 127, s.y * 127, s.z * 127, 0], o * 4); C.set([...t.m.c.map((q) => Math.min(255, Math.sqrt(q) * 255)), t.m.e ? Math.min(255, t.m.e * 60) : 0], o * 4); S.set([t.m.r * 255, t.m.m * 255, t.k, t.m === CLOTH ? 255 : t.m === BONE ? 128 : 0], o * 4); ix.push(o); if (!hand) bare.push(o); o++; } });
    const make = (l: number[]) => { const g = new T.BufferGeometry(); g.setAttribute('position', A.p); g.setAttribute('aN', A.n); g.setAttribute('aC', A.c); g.setAttribute('aS', A.s); g.setIndex(l); return g; }, A = { p: new T.BufferAttribute(P, 3), n: new T.BufferAttribute(O, 4, true), c: new T.BufferAttribute(C, 4, true), s: new T.BufferAttribute(S, 4) };
    return { full: make(ix), bare: make(bare) };
  }
}

// ---- hands ---------------------------------------------------------------------------------
/** Gloved right hand closed around a grip that runs down from the origin; the wrist leaves backwards. */
function fist(k: Kit, trigger: boolean) {
  k.loft([[-0.062, 0.03, 0.036, 0.6, 0, -0.03], [-0.045, 0.036, 0.043, 0.55, 0, -0.03], [-0.02, 0.037, 0.045, 0.5, 0, -0.03], [-0.006, 0.03, 0.04, 0.5, 0, -0.03]], HIDE, 14); // back of the hand
  for (let i = 0; i < 4; i++) { const y = 0.002 - i * 0.021, r = 0.0108 - i * 0.0006, idx = i === 0 && trigger; if (idx) k.bend([[0.031, y, -0.022, r], [0.034, y + 0.003, 0.014, r], [0.022, y + 0.004, 0.042, r * 0.96], [0.004, y + 0.003, 0.05, r * 0.86]], HIDE, 8); else k.bend([[0.03, y, -0.03, r], [0.036, y, 0.005, r], [0.027, y, 0.03, r], [0.001, y, 0.036, r * 0.97], [-0.022, y, 0.026, r * 0.9], [-0.026, y, 0.012, r * 0.8]], HIDE, 8); }
  k.bend([[-0.026, 0.004, -0.045, 0.014], [-0.034, 0.016, -0.015, 0.0125], [-0.026, 0.02, 0.018, 0.011], [-0.012, 0.018, 0.036, 0.0095]], HIDE, 8);
  for (let i = 0; i < 4; i++) k.in(0.036, 0.002 - i * 0.021, -0.012, 0, Math.PI / 2, 0, () => k.loft([[-0.004, 0.011, 0.0085, 0.5], [0.0045, 0.008, 0.006, 0.6]], DARK, 8)); // knuckle plates
}
/** Forearm from the wrist down and back. */
function forearm(k: Kit) {
  k.loft([[-0.42, 0.058, 0.06], [-0.22, 0.05, 0.052], [-0.085, 0.037, 0.039], [-0.05, 0.034, 0.036]], CLOTH, 14); k.loft([[-0.265, 0.054, 0.056], [-0.255, 0.058, 0.06], [-0.11, 0.046, 0.048], [-0.1, 0.041, 0.043]], DARK, 14);
  for (const z of [-0.24, -0.18, -0.125]) k.in(0, 0, z, 0, 0, 0, () => k.ring(0.052 + (-0.125 - z) * 0.075, 0.0045, BRASS, { n: 16, s: 6 })); k.in(0, 0.052, -0.18, Math.PI / 2, 0, 0, () => k.loft([[-0.004, 0.012, 0.034, 0.3], [0.006, 0.008, 0.028, 0.3]], glow(0.5), 8));
}
const hands = (k: Kit, left: V, pose: V, trigger = true) => { k.part(PART.right, () => k.in(0, -0.012, 0, 0.12, 0, 0, () => { fist(k, trigger); k.in(0, -0.03, -0.045, -0.42, 0.18, 0, () => forearm(k)); })); k.part(PART.hand, () => { k.in(...left, ...pose, () => fist(k, false)); const w = new T.Vector3(0, -0.03, -0.045).applyEuler(new T.Euler(pose[0], pose[1], pose[2], 'YXZ')); k.in(left[0] + w.x, left[1] + w.y, left[2] + w.z, -0.66, 0.62, 0.2, () => forearm(k)); }); };
const grip = (k: Kit) => k.in(0, 0.01, -0.012, 1.32, 0, 0, () => { k.loft([[-0.012, 0.016, 0.022, 0.5], [0.0, 0.0165, 0.024, 0.5], [0.05, 0.0155, 0.021, 0.5], [0.1, 0.018, 0.025, 0.5], [0.108, 0.014, 0.02, 0.5]], BONE, 12); for (const z of [0.018, 0.036, 0.054, 0.072]) k.loft([[z, 0.0175, 0.0245, 0.5], [z + 0.009, 0.0178, 0.0248, 0.5]], HIDE, 12); });
const guard = (k: Kit) => { k.in(0, 0.012, 0.04, 0, Math.PI / 2, 0, () => k.ring(0.027, 0.0036, IRON, { a0: Math.PI * 0.95, a1: Math.PI * 2.05, n: 12, s: 6 })); k.bend([[0, 0.03, 0.036, 0.004], [0, 0.012, 0.04, 0.0036], [0, 0.002, 0.034, 0.003]], BRASS, 6); };
/** Star that appears at the muzzle for an instant. */
const flash = (k: Kit, y: number, z: number, s: number) => k.part(PART.flash, () => k.in(0, y, z, 0, 0, 0, () => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, r = 1 + (i % 3) * 0.35; k.bend([[0, 0, 0, 0.016 * s], [Math.cos(a) * 0.03 * r * s, Math.sin(a) * 0.03 * r * s, 0.035 * s, 0.009 * s], [Math.cos(a) * 0.07 * r * s, Math.sin(a) * 0.07 * r * s, 0.06 * s, 0]], glow(4), 5); } k.bend([[0, 0, -0.005, 0.02 * s], [0, 0, 0.07 * s, 0.022 * s], [0, 0, 0.2 * s, 0]], glow(4), 7); }));
const rune = (k: Kit, x: number, y: number, z: number, s = 1) => { for (const [a, b, c, d] of [[0, -0.012, 0, 0.012], [0, 0, 0.0085, 0.01], [0, 0, -0.0085, 0.01]] as const) k.bend([[x, y + b * s, z + a * s, 0.0015 * s], [x, y + d * s, z + c * s, 0.0015 * s]], glow(1.6), 4); };

// ---- the six foci ----------------------------------------------------------------------------
export interface Shape { /** Muzzle, model space. */ tip: V; /** Sight line above the grip: height and distance of the eye when aiming. */ eye: V; /** Rest place in view space, metres right, up and forward. */ rest: V; /** Where the left hand holds it. */ fore: V; build: (k: Kit) => void }
export const SHAPES: Record<GunId, Shape> = {
  colmillo: { tip: [0, 0.071, 0.315], eye: [0, 0.112, -0.24], rest: [0.135, -0.165, 0.36], fore: [-0.012, -0.03, 0.012], build: (k) => {
    grip(k); guard(k); k.loft([[-0.035, 0.008, 0.012, 0.4, 0, 0.055], [-0.02, 0.014, 0.026, 0.4, 0, 0.054], [0.018, 0.015, 0.03, 0.4, 0, 0.056], [0.02, 0.011, 0.012, 0.4, 0, 0.034]], IRON, 12); k.loft([[0.02, 0.012, 0.009, 0.3, 0, 0.029], [0.1, 0.012, 0.009, 0.3, 0, 0.031]], IRON, 12); k.loft([[0.015, 0.011, 0.007, 0.3, 0, 0.101], [0.105, 0.011, 0.007, 0.3, 0, 0.101]], IRON, 12); k.loft([[0.092, 0.013, 0.036, 0.35, 0, 0.064], [0.118, 0.012, 0.034, 0.35, 0, 0.066]], IRON, 12);
    k.part(PART.drum, () => k.in(0, 0.064, 0, 0, 0, 0, () => { k.loft([[0.024, 0.026, 0.026], [0.028, 0.0295, 0.0295], [0.084, 0.0295, 0.0295], [0.089, 0.025, 0.025]], DARK, 18); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.in(Math.cos(a) * 0.0185, Math.sin(a) * 0.0185, 0, 0, 0, 0, () => k.tube(0.0068, 0.0068, 0.022, 0.0915, glow(1.5), 8)); k.in(Math.cos(a + 0.52) * 0.0305, Math.sin(a + 0.52) * 0.0305, 0, 0, 0, 0, () => k.loft([[0.034, 0.004, 0.004], [0.04, 0.0055, 0.0055], [0.078, 0.0055, 0.0055]], IRON, 7)); } }));
    k.in(0, 0.071, 0, 0, 0, 0, () => { k.loft([[0.115, 0.0165, 0.018, 0.5], [0.15, 0.0145, 0.0145, 0.7], [0.27, 0.0125, 0.0125, 0.8]], IRON, 16); k.bore(0.0165, 0.0075, 0.265, 0.312, BRASS); for (const z of [0.155, 0.2, 0.245]) k.in(0, 0, z, 0, 0, 0, () => k.ring(0.0148, 0.0026, BRASS, { n: 16, s: 6 })); });
    k.bend([[0, 0.028, 0.095, 0.011], [0, 0.034, 0.15, 0.0135], [0, 0.043, 0.21, 0.0115], [0, 0.051, 0.262, 0.0075], [0, 0.0535, 0.3, 0.001]], BONE, 10); // the fang under the barrel
    k.in(0, 0.088, -0.032, -0.3, 0, 0, () => k.loft([[-0.002, 0.004, 0.012, 0.3], [0.02, 0.0045, 0.008, 0.3], [0.026, 0.006, 0.005, 0.3]], BRASS, 8)); k.box(0, 0.0965, 0.295, 0.0035, 0.023, 0.012, BRASS); k.box(0, 0.11, 0.2915, 0.0034, 0.0038, 0.0055, glow(2.2)); for (const s of [-1, 1]) { k.box(s * 0.0076, 0.1075, 0.012, 0.0045, 0.012, 0.012, DARK); rune(k, s * 0.0162, 0.056, 0, 0.9); }
    flash(k, 0.071, 0.315, 1); hands(k, [-0.012, -0.03, 0.012], [0.25, 0.75, 0.15]); } },
  enjambre: { tip: [0, 0.078, 0.51], eye: [0, 0.128, -0.2], rest: [0.12, -0.185, 0.27], fore: [-0.004, 0.028, 0.3], build: (k) => {
    grip(k); guard(k); k.loft([[-0.12, 0.012, 0.022, 0.35, 0, 0.066], [-0.1, 0.019, 0.034, 0.3, 0, 0.066], [0.1, 0.021, 0.037, 0.3, 0, 0.068], [0.2, 0.02, 0.031, 0.3, 0, 0.074], [0.215, 0.015, 0.024, 0.4, 0, 0.076]], IRON, 14); k.loft([[-0.08, 0.0215, 0.012, 0.3, 0, 0.082], [0.17, 0.0225, 0.012, 0.3, 0, 0.085]], DARK, 12);
    k.in(0, 0.078, 0, 0, 0, 0, () => { k.tube(0.0105, 0.0105, 0.2, 0.47, DARK, 12); k.tube(0.0075, 0.0075, 0.21, 0.43, glow(1.3), 8); k.bore(0.0155, 0.007, 0.455, 0.508, BRASS); for (let i = 0; i < 6; i++) k.in(0, 0, 0.235 + i * 0.037, 0, 0, 0, () => { k.ring(0.0235 - i * 0.0011, 0.0042, BONE, { a0: -0.95, a1: Math.PI + 0.95, n: 12, s: 6, sy: 1.1 }); }); k.bend([[0, 0.027, 0.21, 0.006], [0, 0.0265, 0.32, 0.0062], [0, 0.021, 0.43, 0.005]], BONE, 8); k.loft([[0.215, 0.014, 0.007, 0.4, 0, -0.023], [0.41, 0.012, 0.006, 0.4, 0, -0.02]], HIDE, 10); }); // a rib cage around the barrel
    k.bend([[0, 0.07, -0.11, 0.015], [0, 0.066, -0.18, 0.0125], [0, 0.05, -0.26, 0.0135], [0, 0.036, -0.3, 0.018]], BONE, 10, 1.4); k.in(0, 0.032, -0.31, 0.15, 0, 0, () => k.loft([[-0.012, 0.016, 0.05, 0.4], [0.004, 0.019, 0.056, 0.4]], HIDE, 12));
    k.part(PART.mag, () => { k.in(0, 0.038, 0.115, 1.42, 0, 0, () => { k.loft([[0, 0.0145, 0.023, 0.25], [0.022, 0.0145, 0.023, 0.25], [0.03, 0.011, 0.018, 0.1], [0.115, 0.0125, 0.02, 0.1], [0.14, 0.004, 0.007, 0.1]], glow(1.1), 6); k.loft([[-0.004, 0.0165, 0.026, 0.3], [0.028, 0.0165, 0.026, 0.3]], IRON, 12); for (const s of [-1, 1]) k.bend([[s * 0.015, 0, 0.02, 0.0035], [s * 0.0165, 0, 0.08, 0.003], [s * 0.005, 0, 0.142, 0.002]], BRASS, 6); }); });
    k.part(PART.slide, () => k.box(0.0235, 0.088, 0.03, 0.013, 0.01, 0.026, BRASS)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rune(k, s * 0.0225, 0.062, -0.055 + i * 0.03, 0.8);
    k.box(0, 0.105, 0.15, 0.007, 0.022, 0.022, IRON); k.in(0, 0.128, 0.15, 0, 0, 0, () => k.ring(0.0145, 0.0022, BRASS, { n: 18, s: 6 })); k.in(0, 0.128, 0.15, 0, 0, 0, () => k.loft([[-0.0006, 0.0011, 0.0011], [0.0006, 0.0011, 0.0011]], glow(3), 6)); flash(k, 0.078, 0.51, 0.9); hands(k, [-0.004, 0.028, 0.3], [0.2, 0.42, 0.95]); } },
  trueno: { tip: [0, 0.074, 0.5], eye: [0, 0.114, -0.2], rest: [0.13, -0.18, 0.25], fore: [-0.002, 0.02, 0.235], build: (k) => {
    grip(k); guard(k); k.loft([[-0.1, 0.014, 0.022, 0.4, 0, 0.056], [-0.07, 0.025, 0.036, 0.35, 0, 0.06], [0.06, 0.031, 0.04, 0.35, 0, 0.066], [0.085, 0.029, 0.034, 0.4, 0, 0.07]], IRON, 14); k.bend([[0, 0.056, -0.09, 0.019], [0, 0.04, -0.17, 0.016], [0, 0.014, -0.27, 0.021]], BONE, 12, 1.35); k.in(0, 0.01, -0.282, 0.3, 0, 0, () => k.loft([[-0.01, 0.018, 0.045, 0.4], [0.004, 0.021, 0.05, 0.4]], BRASS, 12));
    for (const s of [-1, 1]) { k.in(s * 0.0168, 0.074, 0, 0, 0, 0, () => { k.loft([[0.07, 0.0165, 0.0165], [0.42, 0.0152, 0.0152], [0.46, 0.017, 0.017]], DARK, 14); k.bore(0.0215, 0.0065, 0.455, 0.5, BRASS); }); k.bend(Array.from({ length: 27 }, (_, i): [number, number, number, number] => { const t = i / 26, a = 1.2 + t * 7.2, R = 0.03 * (1 - t * 0.62); return [s * (0.03 + 0.017 * t), 0.06 + Math.sin(a) * R, 0.012 + Math.cos(a) * R, (0.0095 * (1 - t) + 0.0012) * (i % 2 ? 1.16 : 0.94)]; }), HORN, 9); rune(k, s * 0.0325, 0.058, 0.02, 1.1); } // ram horns curl at the breech
    for (const z of [0.12, 0.29, 0.415]) k.loft([[z, 0.0375, 0.0205, 0.75, 0, 0.074], [z + 0.014, 0.0375, 0.0205, 0.75, 0, 0.074]], BRASS, 16); k.loft([[0.075, 0.006, 0.004, 0.3, 0, 0.0945], [0.46, 0.005, 0.0035, 0.3, 0, 0.0935]], IRON, 8); k.box(0, 0.1, 0.478, 0.004, 0.014, 0.01, DARK); k.box(0, 0.1105, 0.478, 0.0052, 0.0062, 0.0062, glow(1.8)); k.box(0, 0.1, 0.02, 0.026, 0.008, 0.01, DARK); for (const s of [-1, 1]) k.box(s * 0.0096, 0.109, 0.02, 0.0068, 0.013, 0.009, DARK);
    k.part(PART.slide, () => { k.loft([[0.17, 0.026, 0.013, 0.5, 0, 0.044], [0.18, 0.031, 0.018, 0.5, 0, 0.044], [0.285, 0.029, 0.017, 0.5, 0, 0.045], [0.295, 0.024, 0.012, 0.5, 0, 0.045]], HIDE, 14); for (const z of [0.2, 0.225, 0.25]) k.loft([[z, 0.0325, 0.0195, 0.5, 0, 0.044], [z + 0.008, 0.0325, 0.0195, 0.5, 0, 0.044]], BONE, 14); }); k.part(PART.drum, () => k.in(0, 0.05, 0.02, 0, 0, 0, () => undefined)); flash(k, 0.074, 0.5, 1.7); hands(k, [-0.002, 0.02, 0.235], [0.2, 0.4, 1]); } },
  rugido: { tip: [0, 0.082, 0.46], eye: [0, 0.158, -0.2], rest: [0.145, -0.205, 0.24], fore: [-0.002, 0.01, 0.26], build: (k) => {
    grip(k); guard(k); k.loft([[-0.12, 0.018, 0.026, 0.45, 0, 0.07], [-0.09, 0.03, 0.04, 0.4, 0, 0.074], [0.0, 0.033, 0.044, 0.4, 0, 0.078], [0.03, 0.028, 0.036, 0.5, 0, 0.082]], IRON, 14); k.bend([[0, 0.07, -0.11, 0.02], [0, 0.052, -0.2, 0.017], [0, 0.026, -0.285, 0.024]], HORN, 12, 1.3);
    k.part(PART.drum, () => k.in(0, 0.082, 0, 0, 0, 0, () => { k.loft([[0.034, 0.042, 0.042], [0.042, 0.0515, 0.0515], [0.14, 0.0515, 0.0515], [0.148, 0.042, 0.042]], DARK, 20); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; k.in(Math.cos(a) * 0.034, Math.sin(a) * 0.034, 0, 0, 0, 0, () => k.loft([[0.03, 0.013, 0.013], [0.152, 0.013, 0.013]], glow(1.2), 10)); k.in(Math.cos(a + 0.63) * 0.0525, Math.sin(a + 0.63) * 0.0525, 0, 0, 0, 0, () => k.loft([[0.045, 0.006, 0.006], [0.137, 0.006, 0.006]], BRASS, 6)); } }));
    k.in(0, 0.082, 0, 0, 0, 0, () => { k.loft([[0.15, 0.036, 0.036], [0.17, 0.039, 0.039], [0.36, 0.036, 0.036], [0.4, 0.041, 0.041]], IRON, 18); k.bore(0.047, 0.012, 0.395, 0.455, DARK, glow(0.7), 18); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.PI / 2; k.bend([[Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.33, 0.009], [Math.cos(a) * 0.056, Math.sin(a) * 0.056, 0.39, 0.0095], [Math.cos(a) * 0.058, Math.sin(a) * 0.058, 0.45, 0.0065], [Math.cos(a) * 0.046, Math.sin(a) * 0.046, 0.497, 0.0005]], BONE, 8); } for (const z of [0.19, 0.31]) k.in(0, 0, z, 0, 0, 0, () => k.ring(0.0385, 0.0055, BRASS, { n: 20, s: 6 })); }); // bear claws close around the mouth
    k.loft([[0.19, 0.02, 0.016, 0.5, 0, 0.03], [0.33, 0.019, 0.015, 0.5, 0, 0.033]], HIDE, 12); k.box(0, 0.134, 0.0, 0.006, 0.034, 0.012, DARK); k.in(0, 0.158, 0, 0, 0, 0, () => k.ring(0.012, 0.0024, BRASS, { n: 14, s: 6 })); k.box(0, 0.145, 0.42, 0.004, 0.0255, 0.008, glow(1.8)); for (const s of [-1, 1]) rune(k, s * 0.0345, 0.072, -0.045, 1.2); flash(k, 0.082, 0.46, 1.9); hands(k, [-0.002, 0.01, 0.26], [0.2, 0.42, 0.9]); } },
  ojo: { tip: [0, 0.074, 0.93], eye: [0, 0.137, -0.13], rest: [0.12, -0.185, 0.2], fore: [-0.002, 0.024, 0.27], build: (k) => {
    grip(k); guard(k); k.loft([[-0.09, 0.014, 0.024, 0.4, 0, 0.062], [-0.06, 0.019, 0.03, 0.35, 0, 0.065], [0.17, 0.019, 0.029, 0.35, 0, 0.069], [0.19, 0.015, 0.021, 0.5, 0, 0.073]], IRON, 14); k.bend([[0, 0.06, -0.07, 0.017], [0, 0.048, -0.16, 0.0135], [0, 0.038, -0.24, 0.016], [0, 0.03, -0.32, 0.023]], HORN, 12, 1.55); k.loft([[-0.27, 0.011, 0.012, 0.5, 0, 0.082], [-0.15, 0.011, 0.012, 0.5, 0, 0.088]], HIDE, 10);
    k.in(0, 0.074, 0, 0, 0, 0, () => { k.loft([[0.185, 0.0125, 0.0125], [0.3, 0.0115, 0.0115], [0.82, 0.0085, 0.0085]], DARK, 12); k.loft([[0.81, 0.0125, 0.0125, 0.4], [0.825, 0.0155, 0.0155, 0.4], [0.9, 0.0135, 0.0135, 0.4]], BRASS, 10); k.bore(0.0125, 0.0055, 0.895, 0.93, BRASS); for (const z of [0.27, 0.4, 0.53, 0.66]) k.in(0, 0, z, 0, 0, 0, () => k.ring(0.0125, 0.003, BRASS, { n: 14, s: 6 })); });
    k.loft([[0.18, 0.017, 0.013, 0.5, 0, 0.049], [0.45, 0.012, 0.009, 0.5, 0, 0.057], [0.56, 0.004, 0.004, 0.5, 0, 0.063]], HORN, 12); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.in(s * 0.013, 0.055, 0.23 + i * 0.045, 0.25, s * 0.3, s * -0.5, () => k.loft([[0, 0.0015, 0.013, 0.8], [0.05, 0.0012, 0.0105, 0.8], [0.09, 0.0006, 0.001, 0.8]], DARK, 6)); // raven feathers along the stock
    k.in(0, 0.137, 0, 0, 0, 0, () => { k.loft([[-0.06, 0.017, 0.017], [-0.035, 0.0175, 0.0175], [-0.02, 0.0125, 0.0125], [0.1, 0.0125, 0.0125], [0.125, 0.0215, 0.0215], [0.17, 0.022, 0.022]], DARK, 16); k.in(0, 0, 0.1705, 0, 0, 0, () => { k.loft([[0, 0.0185, 0.0185], [0.0005, 0.018, 0.018]], glow(0.8), 16); k.ring(0.0205, 0.0028, BRASS, { n: 20, s: 6 }); }); k.in(0, 0, -0.061, 0, 0, 0, () => k.ring(0.0165, 0.0026, BRASS, { n: 18, s: 6 })); k.in(0, 0.0125, 0.04, -Math.PI / 2, 0, 0, () => k.tube(0.007, 0.006, 0, 0.013, BRASS, 8)); }); for (const z of [0.0, 0.085]) k.box(0, 0.113, z, 0.012, 0.028, 0.014, IRON);
    k.part(PART.slide, () => { k.in(0.02, 0.079, 0.0, 0, 0, 0, () => { k.in(0, 0, 0, 0, Math.PI / 2, 0, () => k.tube(0.0045, 0.004, 0, 0.034, IRON, 8)); k.loft([[-0.009, 0.004, 0.004, 1, 0.038], [0, 0.0085, 0.0085, 1, 0.038], [0.009, 0.004, 0.004, 1, 0.038]], BRASS, 10); }); }); k.part(PART.mag, () => k.box(0, 0.026, 0.115, 0.022, 0.04, 0.055, glow(0.9))); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) rune(k, s * 0.0198, 0.066, -0.03 + i * 0.07, 0.9); flash(k, 0.074, 0.93, 1.5); hands(k, [-0.002, 0.024, 0.27], [0.2, 0.42, 0.95]); } },
  aliento: { tip: [0, 0.082, 0.5], eye: [0, 0.1435, -0.2], rest: [0.14, -0.2, 0.26], fore: [-0.002, 0.03, 0.2], build: (k) => {
    grip(k); guard(k); k.loft([[-0.11, 0.014, 0.022, 0.6, 0, 0.066], [-0.07, 0.026, 0.034, 0.6, 0, 0.07], [0.09, 0.027, 0.034, 0.6, 0, 0.078], [0.2, 0.02, 0.024, 0.7, 0, 0.082], [0.225, 0.013, 0.015, 0.8, 0, 0.082]], BONE, 16); k.bend([[0, 0.066, -0.1, 0.017], [0, 0.05, -0.19, 0.0145], [0, 0.03, -0.28, 0.021]], BONE, 12, 1.4);
    for (const s of [-1, 1]) { k.bend([[s * 0.012, 0.09, 0.18, 0.0135], [s * 0.045, 0.108, 0.26, 0.012], [s * 0.062, 0.112, 0.35, 0.01], [s * 0.05, 0.1, 0.44, 0.0075], [s * 0.026, 0.09, 0.5, 0.001]], BONE, 10); k.bend([[s * 0.05, 0.11, 0.28, 0.0085], [s * 0.074, 0.14, 0.31, 0.0065], [s * 0.08, 0.168, 0.35, 0.0008]], BONE, 8); k.bend([[s * 0.061, 0.112, 0.36, 0.0075], [s * 0.084, 0.128, 0.4, 0.0055], [s * 0.086, 0.146, 0.44, 0.0008]], BONE, 8); k.bend([[s * 0.01, 0.072, 0.19, 0.01], [s * 0.034, 0.05, 0.27, 0.0085], [s * 0.034, 0.044, 0.35, 0.0065], [s * 0.018, 0.058, 0.43, 0.0008]], BONE, 8); rune(k, s * 0.0275, 0.074, 0.02, 1.3); } // antlers hold the spark
    k.part(PART.drum, () => k.in(0, 0.082, 0.33, 0, 0, 0, () => { k.loft([[-0.028, 0.001, 0.001], [-0.019, 0.019, 0.019], [0, 0.027, 0.027], [0.019, 0.019, 0.019], [0.028, 0.001, 0.001]], glow(2.4), 8); for (const a of [0, 1.05, 2.1]) k.in(0, 0, 0, a, a * 0.7, 0, () => k.ring(0.036, 0.0022, BRASS, { n: 22, s: 5 })); }));
    for (const z of [0.1, 0.135, 0.17]) k.in(0, 0.08, z, 0, 0, 0, () => k.ring(0.0285 - (z - 0.1) * 0.05, 0.0048, BRASS, { n: 18, s: 6, sy: 1.18 })); k.part(PART.mag, () => k.in(0, 0.04, 0.09, 1.57, 0, 0, () => { k.loft([[0, 0.013, 0.013], [0.012, 0.0185, 0.0185], [0.062, 0.0185, 0.0185], [0.074, 0.01, 0.01]], glow(1.2), 10); for (const z of [0.01, 0.064]) k.in(0, 0, z, 0, 0, 0, () => k.ring(0.019, 0.0035, IRON, { n: 14, s: 6 })); })); k.box(0, 0.128, 0.05, 0.004, 0.03, 0.01, BRASS); flash(k, 0.082, 0.47, 0.6); hands(k, [-0.002, 0.03, 0.2], [0.2, 0.42, 0.95]); } },
};

const VERT = /* glsl */ `in vec4 aN,aC,aS;uniform mat4 uPart[${PARTS}];out vec3 vP,vN,vO;out vec4 vC;flat out vec4 vS;
#ifdef VIEW
uniform mat4 uLens;
#endif
void main(){mat4 q=uPart[int(aS.z+.5)];vec4 w=modelMatrix*q*vec4(position,1.);vO=position;vN=mat3(modelMatrix)*mat3(q)*aN.xyz;vC=aC;vS=aS;vP=w.xyz;
#ifdef VIEW
vec4 p=uLens*viewMatrix*w;p.z=-p.w+(p.z+p.w)*.04;gl_Position=p;
#else
gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
const FRAG = /* glsl */ `in vec3 vP,vN,vO;in vec4 vC;flat in vec4 vS;uniform vec3 uTone,uSleeve;uniform vec2 uHot;
void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 c=vC.rgb*vC.rgb;
  if(vC.a>0.){float e=vC.a*4.25;float k=int(vS.z+.5)==5?1.6:(.55+.45*sin(uTime*2.3+vO.z*30.))*(.5+uHot.x)+uHot.y;outColor=vec4(applyFog(mix(uTone,vec3(1.),.22+.25*uHot.y)*e*k*1.5,vP),1.);return;}
  float g=texture(uNoise,vO.zy*2.3+vO.x*1.7).r,f=texture(uNoise,vec2(vO.z*1.3,(vO.x+vO.y)*11.)).g,rough=vS.x/255.,metal=vS.y/255.;
  if(vS.w>200.){float d=length(dFdx(vO))+length(dFdy(vO)),q=smoothstep(.004,.0008,d);c=uSleeve*(.5+.55*texture(uNoise,vO.xz*9.+vO.y*5.).r+.14*q*sin(vO.z*1500.)*sin((vO.x+vO.y)*1500.))*(1.-.35*smoothstep(-.12,-.09,vO.z));}
  else if(vS.w>100.){c*=mix(.52,1.12,smoothstep(.3,.62,g))*(.82+.34*f);c=mix(c,vec3(.16,.09,.045),smoothstep(.6,.76,f)*.5);} // yellowed, scratched bone
  else if(metal>.5){float w=smoothstep(.52,.7,g+.25*f);c=mix(c,c*1.9+.05,w*.55);rough=mix(rough,rough*.62,w);}
  else c*=.7+.6*g;
  float ao=.62+.38*sat(n.y*.5+.7);vec3 o=light(c,n,vP,clamp(rough+(f-.5)*.18,.16,1.),metal,ao,0.,shadowAt(vP,n));
  if(metal>.5){float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));o=mix(o,vec3(dot(o,vec3(.3,.55,.15)))*vec3(1.03,1.,.95),.78*(1.-smoothstep(.25,.6,(hi-lo)/max(hi,.001))));} // steel keeps little of the sky's blue
  float tip=smoothstep(-.02,.5,vO.z);o+=uTone*uHot.y*(c*1.1+.02)*tip*tip;outColor=vec4(applyFog(o,vP),1.);}`;

/** Built on demand, one mesh for the hand-held view and one for the world. */
export class Foci {
  readonly parts = Array.from({ length: PARTS }, () => new T.Matrix4()); readonly tone = new T.Vector3(1, 0.5, 0.15); readonly sleeve = new T.Vector3(0.2, 0.2, 0.3); readonly hot = new T.Vector2(); readonly lens = new T.PerspectiveCamera(54, 1.6, 0.012, 6);
  private readonly geo: Partial<Record<GunId, { full: T.BufferGeometry; bare: T.BufferGeometry }>> = {}; private readonly held: T.Mesh; private readonly world: T.Mesh;
  constructor(view: View) {
    const uni = { uPart: { value: this.parts }, uTone: { value: this.tone }, uSleeve: { value: this.sleeve }, uHot: { value: this.hot } }, g = this.shape('colmillo');
    this.held = new T.Mesh(g.full, material({ vert: VERT, frag: FRAG, defines: { VIEW: 1 }, uniforms: { ...uni, uLens: { value: this.lens.projectionMatrix } }, side: T.DoubleSide })); this.held.renderOrder = 1;
    this.world = new T.Mesh(g.bare, material({ vert: VERT, frag: FRAG, uniforms: uni, side: T.DoubleSide })); this.world.renderOrder = 2; view.cast(this.world, depthMaterial({ vert: VERT, uniforms: uni, side: T.DoubleSide }));
    for (const m of [this.held, this.world]) { m.frustumCulled = false; m.visible = false; m.matrixAutoUpdate = false; view.scene.add(m); }
  }
  private shape(id: GunId) { return (this.geo[id] ??= (() => { const k = new Kit(); SHAPES[id].build(k); return k.bake(); })()); }
  /** Builds the next missing shape; true while there is work left. */
  idle() { const id = (Object.keys(SHAPES) as GunId[]).find((k) => !this.geo[k]); if (!id) return false; this.shape(id); return true; }
  hide() { this.held.visible = this.world.visible = false; }
  /** `first` draws arms and focus fixed to the eye; otherwise the bare focus in the hero's hand. */
  show(id: GunId, first: boolean, m: T.Matrix4) { const g = this.shape(id), o = first ? this.held : this.world, x = first ? this.world : this.held; x.visible = false; o.visible = true; o.geometry = first ? g.full : g.bare; o.matrix.copy(m); o.matrixWorldNeedsUpdate = true; }
}
