import * as T from 'three';

type V3 = [number, number, number];
/** A ring of a limb: where, how wide and how deep, the joint that moves it and its colour. */
type Ring = [V3, [number, number], number, V3];
const HORN = 5, WHITE: V3 = [226, 214, 192], BONE: V3 = [150, 128, 98];

/** Tubes through rings, skinned to the joints of the animal rig. */
class Carver {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly col: number[] = []; private readonly mat: number[] = []; private readonly bon: number[] = []; private readonly wei: number[] = []; private readonly ix: number[] = [];
  constructor(private readonly fine: number) {}
  tube(rings: Ring[], m: number, sides: number) {
    const N = Math.max(4, Math.round(sides * this.fine)), per = this.fine > 0.7 ? 3 : 1, curve = new T.CatmullRomCurve3(rings.map(([p]) => new T.Vector3(...p)), false, 'centripetal'), rows = (rings.length - 1) * per + 1, at = this.pos.length / 3, c = new T.Vector3(), t = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3(), X = new T.Vector3(1, 0, 0), up = new T.Vector3();
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1), f = u * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(f)), k = f - i, A = rings[i], B = rings[i + 1], s = k * k * (3 - 2 * k); curve.getPoint(u, c); curve.getTangent(u, t); b.copy(X).addScaledVector(t, -t.x).normalize(); n.crossVectors(t, b);
      const rx = A[1][0] + (B[1][0] - A[1][0]) * s, ry = A[1][1] + (B[1][1] - A[1][1]) * s;
      for (let q = 0; q < N; q++) {
        const a = (q / N) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); this.pos.push(c.x + b.x * x * rx + n.x * y * ry, c.y + b.y * x * rx + n.y * y * ry, c.z + b.z * x * rx + n.z * y * ry); up.set(b.x * x * ry + n.x * y * rx, b.y * x * ry + n.y * y * rx, b.z * x * ry + n.z * y * rx).normalize(); this.nor.push(up.x, up.y, up.z);
        for (let e = 0; e < 3; e++) this.col.push(Math.round(A[3][e] + (B[3][e] - A[3][e]) * k)); this.col.push(0);
        this.mat.push(m, Math.round(255 * (0.72 + 0.28 * Math.max(0, up.y)))); this.bon.push(A[2], B[2], 0, 0); const w = A[2] === B[2] ? 0 : s; this.wei.push(Math.round(255 * (1 - w)), Math.round(255 * w), 0, 0);
      }
    }
    for (let j = 0; j + 1 < rows; j++) for (let q = 0; q < N; q++) { const a = at + j * N + q, d = at + j * N + ((q + 1) % N), e = a + N, f = d + N; this.ix.push(a, d, e, d, f, e); }
    for (const [row, turn] of [[0, 1], [rows - 1, 0]]) for (let q = 1; q + 1 < N; q++) { const o = at + row * N; if (turn) this.ix.push(o, o + q + 1, o + q); else this.ix.push(o, o + q, o + q + 1); }
  }
  build() {
    const n = this.pos.length / 3, oct = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { let x = this.nor[i * 3], y = this.nor[i * 3 + 1]; const z = this.nor[i * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } oct[i * 2] = Math.round((x * 0.5 + 0.5) * 65535); oct[i * 2 + 1] = Math.round((y * 0.5 + 0.5) * 65535); }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('aN', new T.BufferAttribute(oct, 2, true)); g.setAttribute('aCol', new T.BufferAttribute(new Uint8Array(this.col), 4, true)); g.setAttribute('aMat', new T.BufferAttribute(new Uint8Array(this.mat), 2, true)); g.setAttribute('aB', new T.BufferAttribute(new Uint8Array(this.bon), 4, true)); g.setAttribute('aW', new T.BufferAttribute(new Uint8Array(this.wei), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(this.ix), 1)); g.instanceCount = 0; g.userData = { o: [0, 0, 0], s: 1 }; return g;
  }
}
const both = (f: (c: Carver) => void) => { const make = (k: number) => { const c = new Carver(k); f(c); return c.build(); }; return { full: make(1), low: make(0.5) }; };

/** Two beams and their points. */
export const antlers = () => both((c) => {
  for (const s of [1, -1]) {
    const v = (x: number, y: number, z: number, r: number): Ring => [[x * s, y, z], [r, r], 4, r < 0.006 ? WHITE : BONE];
    c.tube([v(0.026, 1.53, 0.645, 0.017), v(0.07, 1.64, 0.6, 0.015), v(0.16, 1.79, 0.55, 0.013), v(0.23, 1.96, 0.565, 0.011), v(0.22, 2.12, 0.63, 0.004)], HORN, 6);
    c.tube([v(0.045, 1.58, 0.63, 0.012), v(0.07, 1.62, 0.72, 0.01), v(0.085, 1.7, 0.79, 0.003)], HORN, 5); c.tube([v(0.12, 1.73, 0.57, 0.012), v(0.14, 1.79, 0.67, 0.009), v(0.145, 1.88, 0.71, 0.003)], HORN, 5);
    c.tube([v(0.215, 1.9, 0.555, 0.011), v(0.28, 1.99, 0.51, 0.008), v(0.31, 2.09, 0.5, 0.003)], HORN, 5); c.tube([v(0.23, 1.99, 0.575, 0.01), v(0.2, 2.06, 0.5, 0.007), v(0.19, 2.15, 0.48, 0.003)], HORN, 5);
  }
});
