import * as T from 'three';

type V3 = [number, number, number];
/** A ring of a limb: where, how wide and how deep, the joint that moves it and its colour. */
type Ring = [V3, [number, number], number, V3];
const FUR = 3, HORN = 5, EYE = 11, COAT: V3 = [116, 84, 58], DARK: V3 = [84, 56, 38], PALE: V3 = [196, 170, 132], WHITE: V3 = [226, 214, 192], BONE: V3 = [150, 128, 98], NOSE: V3 = [30, 24, 22];
const mirror = (r: Ring[], bones = 0): Ring[] => r.map(([p, w, b, c]) => [[-p[0], p[1], p[2]], w, b + bones, c]);

/** Tubes through rings, skinned to the joints of the animal rig. */
class Carver {
  /** Coat of the white one. */ pale = false;
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly mat: number[] = []; private readonly bon: number[] = []; private readonly wei: number[] = []; private readonly ix: number[] = [];
  constructor(private readonly fine: number) {}
  tube(rings: Ring[], m: number, sides: number, belly?: V3) {
    const N = Math.max(4, Math.round(sides * this.fine)), per = this.fine > 0.7 ? 3 : 1, curve = new T.CatmullRomCurve3(rings.map(([p]) => new T.Vector3(...p)), false, 'centripetal'), rows = (rings.length - 1) * per + 1, at = this.pos.length / 3, c = new T.Vector3(), t = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3(), X = new T.Vector3(1, 0, 0), up = new T.Vector3();
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1), f = u * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(f)), k = f - i, A = rings[i], B = rings[i + 1], s = k * k * (3 - 2 * k); curve.getPoint(u, c); curve.getTangent(u, t); b.copy(X).addScaledVector(t, -t.x).normalize(); n.crossVectors(t, b);
      const rx = A[1][0] + (B[1][0] - A[1][0]) * s, ry = A[1][1] + (B[1][1] - A[1][1]) * s;
      for (let q = 0; q < N; q++) {
        const a = (q / N) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); this.pos.push(c.x + b.x * x * rx + n.x * y * ry, c.y + b.y * x * rx + n.y * y * ry, c.z + b.z * x * rx + n.z * y * ry); up.set(b.x * x * ry + n.x * y * rx, b.y * x * ry + n.y * y * rx, b.z * x * ry + n.z * y * rx).normalize(); this.nor.push(up.x, up.y, up.z);
        const under = belly ? Math.max(0, Math.min(1, -up.y * 1.6 - 0.25)) : 0; for (let e = 0; e < 3; e++) { const v0 = A[3][e] + (B[3][e] - A[3][e]) * k, v = this.pale && A[3] !== NOSE && m === FUR ? 205 + v0 * 0.16 : v0; this.col.push(Math.round(v + ((belly?.[e] ?? v) - v) * under)); } this.col.push(0);
        this.mat.push(m, Math.round(255 * (0.72 + 0.28 * Math.max(0, up.y)))); this.bon.push(A[2], B[2], 0, 0); const w = A[2] === B[2] ? 0 : s; this.wei.push(Math.round(255 * (1 - w)), Math.round(255 * w), 0, 0);
      }
    }
    for (let j = 0; j + 1 < rows; j++) for (let q = 0; q < N; q++) { const a = at + j * N + q, d = at + j * N + ((q + 1) % N), e = a + N, f = d + N; this.ix.push(a, d, e, d, f, e); }
    for (const [row, turn] of [[0, 1], [rows - 1, 0]]) for (let q = 1; q + 1 < N; q++) { const o = at + row * N; if (turn) this.ix.push(o, o + q + 1, o + q); else this.ix.push(o, o + q, o + q + 1); }
  }
  build() {
    const n = this.pos.length / 3, oct = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { let x = this.nor[i * 3], y = this.nor[i * 3 + 1]; const z = this.nor[i * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } oct[i * 2] = Math.round((x * 0.5 + 0.5) * 65535); oct[i * 2 + 1] = Math.round((y * 0.5 + 0.5) * 65535); }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('aN', new T.BufferAttribute(oct, 2, true)); g.setAttribute('aCol', new T.BufferAttribute(new Uint8Array(this.col), 4, true)); g.setAttribute('aMat', new T.BufferAttribute(new Uint8Array(this.mat), 2)); g.setAttribute('aB', new T.BufferAttribute(new Uint8Array(this.bon), 4)); g.setAttribute('aW', new T.BufferAttribute(new Uint8Array(this.wei), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(this.ix), 1)); g.instanceCount = 0; g.userData = { o: [0, 0, 0], s: 1 }; return g;
  }
}
const both = (f: (c: Carver) => void, pale = false) => { const make = (k: number) => { const c = new Carver(k); c.pale = pale; f(c); return c.build(); }; return { full: make(1), low: make(0.5) }; };

/** Red deer, a metre at the withers. */
export const deer = (pale = false) => both((c) => {
  c.tube([[[0, 0.96, 0.47], [0.02, 0.03], 2, COAT], [[0, 0.92, 0.42], [0.09, 0.12], 2, COAT], [[0, 0.88, 0.3], [0.145, 0.2], 0, COAT], [[0, 0.86, 0.1], [0.158, 0.205], 0, COAT], [[0, 0.87, -0.12], [0.15, 0.185], 0, COAT], [[0, 0.9, -0.32], [0.142, 0.17], 1, COAT], [[0, 0.92, -0.47], [0.095, 0.125], 1, PALE], [[0, 0.95, -0.545], [0.03, 0.04], 1, WHITE]], FUR, 14, PALE);
  c.tube([[[0, 0.93, 0.3], [0.095, 0.13], 2, COAT], [[0, 1.06, 0.42], [0.078, 0.11], 2, COAT], [[0, 1.24, 0.53], [0.056, 0.077], 3, COAT], [[0, 1.4, 0.61], [0.05, 0.062], 3, COAT], [[0, 1.48, 0.65], [0.044, 0.05], 4, COAT]], FUR, 10, PALE);
  c.tube([[[0, 1.5, 0.585], [0.012, 0.014], 4, COAT], [[0, 1.505, 0.62], [0.047, 0.05], 4, COAT], [[0, 1.49, 0.69], [0.055, 0.058], 4, COAT], [[0, 1.45, 0.775], [0.038, 0.041], 4, DARK], [[0, 1.41, 0.855], [0.027, 0.029], 4, PALE], [[0, 1.392, 0.888], [0.018, 0.017], 4, NOSE]], FUR, 10, PALE);
  for (const s of [1, -1]) {
    c.tube([[[0.034 * s, 1.535, 0.625], [0.012, 0.01], 4, COAT], [[0.085 * s, 1.575, 0.6], [0.013, 0.032], 4, COAT], [[0.135 * s, 1.61, 0.585], [0.01, 0.024], 4, DARK], [[0.165 * s, 1.625, 0.58], [0.003, 0.005], 4, DARK]], FUR, 6);
    c.tube([[[0.04 * s, 1.503, 0.716], [0.002, 0.002], 4, NOSE], [[0.047 * s, 1.503, 0.716], [0.011, 0.011], 4, NOSE], [[0.056 * s, 1.503, 0.716], [0.003, 0.003], 4, NOSE]], EYE, 6);
  }
  const front: Ring[] = [[[0.07, 0.94, 0.3], [0.05, 0.09], 0, COAT], [[0.085, 0.8, 0.29], [0.047, 0.078], 7, COAT], [[0.09, 0.62, 0.28], [0.03, 0.042], 7, COAT], [[0.09, 0.5, 0.29], [0.022, 0.026], 8, DARK], [[0.089, 0.36, 0.292], [0.0145, 0.017], 8, DARK], [[0.088, 0.16, 0.3], [0.017, 0.02], 9, DARK], [[0.088, 0.07, 0.318], [0.016, 0.02], 9, DARK], [[0.088, 0.045, 0.325], [0.021, 0.027], 9, NOSE], [[0.088, 0.001, 0.342], [0.024, 0.034], 9, NOSE]];
  const back: Ring[] = [[[0.07, 0.98, -0.38], [0.05, 0.1], 1, COAT], [[0.092, 0.84, -0.39], [0.06, 0.115], 13, COAT], [[0.102, 0.68, -0.37], [0.045, 0.075], 13, COAT], [[0.103, 0.56, -0.375], [0.029, 0.042], 14, COAT], [[0.1, 0.44, -0.45], [0.017, 0.024], 14, DARK], [[0.1, 0.36, -0.5], [0.018, 0.026], 15, DARK], [[0.1, 0.24, -0.487], [0.014, 0.017], 15, DARK], [[0.1, 0.1, -0.46], [0.016, 0.02], 15, DARK], [[0.1, 0.045, -0.44], [0.021, 0.027], 15, NOSE], [[0.1, 0.001, -0.425], [0.024, 0.034], 15, NOSE]];
  // the joints of the other side come three places later; those of the trunk are shared
  const other = (r: Ring[]) => mirror(r).map(([p, w, b, k]) => [p, w, b > 6 ? b + 3 : b, k] as Ring);
  for (const r of [front, other(front), back, other(back)]) c.tube(r, FUR, 8);
  c.tube([[[0, 1.0, -0.5], [0.022, 0.02], 5, COAT], [[0, 0.96, -0.57], [0.028, 0.018], 5, WHITE], [[0, 0.88, -0.6], [0.02, 0.012], 6, WHITE], [[0, 0.84, -0.6], [0.004, 0.004], 6, WHITE]], FUR, 6);
}, pale);
/** Two beams and their points. */
export const antlers = () => both((c) => {
  for (const s of [1, -1]) {
    const v = (x: number, y: number, z: number, r: number): Ring => [[x * s, y, z], [r, r], 4, r < 0.006 ? WHITE : BONE];
    c.tube([v(0.026, 1.53, 0.645, 0.017), v(0.07, 1.64, 0.6, 0.015), v(0.16, 1.79, 0.55, 0.013), v(0.23, 1.96, 0.565, 0.011), v(0.22, 2.12, 0.63, 0.004)], HORN, 6);
    c.tube([v(0.045, 1.58, 0.63, 0.012), v(0.07, 1.62, 0.72, 0.01), v(0.085, 1.7, 0.79, 0.003)], HORN, 5); c.tube([v(0.12, 1.73, 0.57, 0.012), v(0.14, 1.79, 0.67, 0.009), v(0.145, 1.88, 0.71, 0.003)], HORN, 5);
    c.tube([v(0.215, 1.9, 0.555, 0.011), v(0.28, 1.99, 0.51, 0.008), v(0.31, 2.09, 0.5, 0.003)], HORN, 5); c.tube([v(0.23, 1.99, 0.575, 0.01), v(0.2, 2.06, 0.5, 0.007), v(0.19, 2.15, 0.48, 0.003)], HORN, 5);
  }
});
