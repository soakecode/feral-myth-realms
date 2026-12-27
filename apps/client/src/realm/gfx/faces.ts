import * as T from 'three';

/** Whose skin, hair and eyes are of which colour, and the tools for sculpting small things out of numbers. */
export type V3 = [number, number, number]; export type RGB = [number, number, number];
export interface Look { skin: RGB; hair: RGB; eyes: RGB; /** Years, 0 to 1. */ age?: number; scar?: boolean; /** Eyes that burn. */ ember?: boolean; /** What is worn over the hair. */ cloth?: RGB }
const S1: RGB = [200, 153, 127], S2: RGB = [178, 130, 104], S3: RGB = [150, 104, 80], S4: RGB = [122, 82, 62];
export const LOOKS: Record<string, Look> = {
  maren: { skin: S2, hair: [62, 42, 32], eyes: [86, 122, 120] }, oria: { skin: S3, hair: [92, 70, 58], eyes: [104, 74, 44], age: 0.45 },
  tello: { skin: S1, hair: [112, 78, 48], eyes: [92, 110, 74] }, berta: { skin: [186, 145, 122], hair: [172, 167, 160], eyes: [196, 200, 200], age: 1 },
  ysolde: { skin: S1, hair: [106, 58, 40], eyes: [92, 108, 120], age: 0.3, scar: true }, corvo: { skin: S4, hair: [30, 25, 24], eyes: [120, 84, 40] },
  hroald: { skin: [190, 146, 124], hair: [138, 134, 130], eyes: [110, 132, 152], age: 0.7, scar: true }, aldric: { skin: [172, 146, 132], hair: [74, 68, 66], eyes: [122, 116, 108], age: 0.85 },
  ena: { skin: [226, 196, 178], hair: [204, 182, 146], eyes: [255, 150, 50], ember: true },
  folk1: { skin: S2, hair: [70, 48, 34], eyes: [90, 74, 52] }, folk2: { skin: S1, hair: [150, 108, 62], eyes: [88, 110, 126], cloth: [150, 92, 72] }, folk3: { skin: S3, hair: [44, 34, 30], eyes: [84, 60, 40], age: 0.2 }, folk4: { skin: [188, 142, 117], hair: [168, 160, 152], eyes: [104, 118, 126], age: 0.9 },
  folk5: { skin: S4, hair: [34, 27, 24], eyes: [70, 48, 32], age: 0.35 }, folk6: { skin: [212, 160, 132], hair: [126, 74, 46], eyes: [96, 126, 116], age: 0.05 },
  folk7: { skin: [210, 164, 138], hair: [166, 130, 82], eyes: [96, 128, 146] }, folk8: { skin: [186, 136, 108], hair: [92, 84, 80], eyes: [82, 88, 78], age: 0.6 },
  folk9: { skin: [190, 148, 125], hair: [206, 200, 192], eyes: [110, 122, 128], age: 1, cloth: [168, 160, 150] }, folk10: { skin: S4, hair: [26, 21, 20], eyes: [66, 44, 30], age: 0.15 },
  folk11: { skin: [208, 162, 136], hair: [104, 70, 42], eyes: [98, 88, 58] }, folk12: { skin: S2, hair: [54, 38, 30], eyes: [88, 66, 44] },
};
/** Men who fight in ranks, and the two heroes who show their face. */
const MEN: Array<Partial<Look>> = [{ eyes: [92, 112, 124] }, { skin: [212, 166, 140], hair: [140, 92, 50], eyes: [96, 120, 132] }, { skin: S3, hair: [34, 27, 24], eyes: [78, 56, 38], age: 0.3, scar: true }, { skin: S1, hair: [96, 62, 38], eyes: [88, 104, 84] }, { skin: [190, 142, 116], hair: [120, 114, 108], eyes: [104, 116, 122], age: 0.75 }];
MEN.forEach((m, i) => (LOOKS[`guard${i + 1}`] = { skin: S2, hair: [70, 48, 34], eyes: [90, 74, 52], ...m }));
Object.assign(LOOKS, { bear: { skin: [200, 154, 128], hair: [112, 64, 40], eyes: [92, 122, 128], age: 0.3, scar: true }, mage: { skin: [204, 158, 132], hair: [58, 46, 42], eyes: [84, 128, 150], age: 0.45 }, shade: { skin: [92, 86, 86], hair: [40, 36, 38], eyes: [150, 60, 255], age: 0.8, ember: true } } satisfies Record<string, Look>);
export const ss = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
/** Where the head sits on the neck, in the rest pose. */
export const CY = 1.69, CZ = 0.014, SIZE = 1.06; const HEAD = 3, CHEST = 2;

interface Point { p: V3; c: RGB; ao?: number; k?: number; w?: number; tint?: number; /** For locks: how far across and how far along. */ st?: [number, number] }
export class Sculpt {
  /** Overall size, and how much higher it sits for it. */ size = SIZE; lift = 0; /** The one bone everything hangs from, when it is not a head. */ bone = 0; /** Or two of them, by height: how much of the second. */ bind?: (y: number) => [number, number, number];
  pos: number[] = []; nor: number[] = []; col: number[] = []; mat: number[] = []; bon: number[] = []; wei: number[] = []; full: number[] = []; low: number[] = [];
  /** A sheet of `nu` by `nv` points; the first direction can close on itself. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => Point, o: { m: number; ring?: boolean; lu?: number; lv?: number; flip?: boolean; far?: boolean; fall?: boolean; /** For hair, which way it runs. */ way?: number }) {
    const at = this.pos.length / 3, P: V3[] = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = f(i / (o.ring ? nu : nu - 1), j / (nv - 1)); P.push(q.p); this.pos.push(q.p[0] * this.size, q.p[1] * this.size + CY + this.lift, q.p[2] * this.size + CZ); this.col.push(Math.min(255, q.c[0]), Math.min(255, q.c[1]), Math.min(255, q.c[2]), q.tint ?? 0); this.mat.push(o.m + 16 * (o.way ?? 0), Math.round(255 * Math.min(1, Math.max(0.15, q.ao ?? 1)))); const two = this.bind?.(this.pos[this.pos.length - 2]), drop = two ? two[2] : o.fall ? ss(-0.1, -0.2, q.p[1]) : 0; this.bon.push(two ? two[0] : this.bone || HEAD, two ? two[1] : CHEST, q.st ? Math.round(q.st[0] * 255) : 0, q.st ? Math.round(q.st[1] * 98) : 0); this.wei.push(Math.round(255 * (1 - drop)), Math.round(255 * drop), 0, Math.round(255 * Math.min(1, Math.max(0, q.w ?? 0)))); }
    const N = new Float32Array(P.length * 3), tri = (a: number, b: number, c: number) => { const A = P[a], B = P[b], C = P[c], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { N[k * 3] += x; N[k * 3 + 1] += y; N[k * 3 + 2] += z; } };
    const run = (su: number, sv: number, out: number[], mark: boolean) => { const us: number[] = [], vs: number[] = []; for (let i = 0; i < nu; i += su) us.push(i); if (o.ring) us.push(nu); else if (us[us.length - 1] !== nu - 1) us.push(nu - 1); for (let j = 0; j < nv; j += sv) vs.push(j); if (vs[vs.length - 1] !== nv - 1) vs.push(nv - 1); for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < us.length; i++) { const a = vs[j] * nu + (us[i] % nu), b = vs[j] * nu + (us[i + 1] % nu), c = vs[j + 1] * nu + (us[i] % nu), d = vs[j + 1] * nu + (us[i + 1] % nu), t = o.flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]; if (mark) { tri(t[0], t[1], t[2]); tri(t[3], t[4], t[5]); } for (const k of t) out.push(at + k); } };
    run(1, 1, this.full, true); if (!o.far) run(o.lu ?? 3, o.lv ?? 3, this.low, false); for (let i = 0; i < P.length; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; this.nor.push(N[i * 3] / l, N[i * 3 + 1] / l, N[i * 3 + 2] / l); }
  }
  /** A tapered tube through a few points. */
  lock(path: V3[], r: (t: number) => number, c: (t: number, a: number) => RGB, o: { m: number; flat?: number; sides?: number; rows?: number; far?: boolean; fall?: boolean }) {
    const curve = new T.CatmullRomCurve3(path.map((q) => new T.Vector3(...q))), rows = o.rows ?? 9, sides = o.sides ?? 6, up = new T.Vector3(), t = new T.Vector3(), n = new T.Vector3(), b = new T.Vector3(), at = new T.Vector3();
    this.sheet(sides, rows, (u, v) => { curve.getPoint(v, at); curve.getTangent(v, t); up.set(at.x, 0.0001, at.z).normalize(); b.crossVectors(t, up).normalize(); n.crossVectors(b, t); const a = u * Math.PI * 2, R = r(v), x = Math.cos(a) * R, y = Math.sin(a) * R * (o.flat ?? 0.6); return { p: [at.x + b.x * x + n.x * y, at.y + b.y * x + n.y * y, at.z + b.z * x + n.z * y], c: c(v, a), ao: 0.7 + 0.3 * Math.sin(a) }; }, { m: o.m, ring: true, lu: 2, lv: 3, far: o.far, fall: o.fall });
  }
  build() {
    const n = this.pos.length / 3, oct = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { let x = this.nor[i * 3], y = this.nor[i * 3 + 1]; const z = this.nor[i * 3 + 2], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } oct[i * 2] = Math.round((x * 0.5 + 0.5) * 65535); oct[i * 2 + 1] = Math.round((y * 0.5 + 0.5) * 65535); }
    const A = { p: new T.BufferAttribute(new Float32Array(this.pos), 3), n: new T.BufferAttribute(oct, 2, true), c: new T.BufferAttribute(new Uint8Array(this.col), 4, true), m: new T.BufferAttribute(new Uint8Array(this.mat), 2, true), b: new T.BufferAttribute(new Uint8Array(this.bon), 4, true), w: new T.BufferAttribute(new Uint8Array(this.wei), 4, true) };
    const make = (ix: number[]) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', A.p); g.setAttribute('aN', A.n); g.setAttribute('aCol', A.c); g.setAttribute('aMat', A.m); g.setAttribute('aB', A.b); g.setAttribute('aW', A.w); g.setIndex(new T.BufferAttribute(new Uint16Array(ix), 1)); g.instanceCount = 0; g.userData = { o: [0, 0, 0], s: 1 }; return g; }; return { full: make(this.full), low: make(this.low) };
  }
}

/** Sunlight on bare skin: paint a shade under what a mirror shows. */ export const TAN = 0.83;
export function unit(v: V3): V3 { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }
