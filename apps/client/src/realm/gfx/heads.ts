import * as T from 'three';
import type { Part } from './cast.js';
import { LOOKS, type RGB, type V3 } from './faces.js';
import { U } from './glsl.js';
import { Packed } from './packed.js';
import { QUAD, trickle } from './textures.js';

/** People's heads: one mesh for everybody, what each one adds to it, the shapes a face can take, hair and beards. Baked by `tools/bake-heads.mjs`. */
interface Cut { n: number; i: [number, number, number]; o: V3; layer: number; kind: number; /** Shapes of their own: brows and lashes. */ own?: number }
interface Who { pic: string; hair: string | null; brow: number; lash: number; beard: string | null; /** A cloth worn over the hair. */ over: string | null; stub: number; eyes: Array<[number, number, number, number]> }
interface Meta { n: number; i: [number, number, number]; o: V3; sheet: [number, number]; strand: number; shapes: number; who: Record<string, Who>; cuts: Record<string, Cut> }
interface Lock { cut: Cut; ix: Uint16Array[]; pos: Uint16Array; nor: Uint8Array; uv: Uint16Array; ref: Uint16Array; ao: Uint8Array; /** How far from where the hair begins. */ edge: Uint8Array | null; under: Uint8Array | null; at: number }
/** What a face can do, in the order of the file. */
export const SHAPE = { blink: 0, open: 1, wide: 2, round: 3, press: 4, bite: 5, smile: 6, sour: 7, up: 8, down: 9, squint: 10, grief: 11 } as const; export const SHAPES = 12;
/** Kinds of surface, as the shaders know them. */ const HAIR = 9, SKIN = 10, EYE = 11;
/** Points a row of the table of shapes holds. */ export const SPAN = 128;
/** Nobody moves them. */ const STIFF = 65535, FINE = 1 / 20000;
/** Locks that go down before the chest into a collar, and how low they are worth drawing. */ const TUCKED: Record<string, number> = { mage: 1.475 };
/** Heads that go under a brim, and how much of the skull has to give way to fit: whatever hair rises above it lies flat. */ const HATS: Record<string, number> = { mage: 0.05, bear: 0.1, guard1: 0.27, guard2: 0.27, guard3: 0.27, guard4: 0.27, guard5: 0.27 };

export class Heads {
  readonly who: Record<string, Who>; /** Pictures of skin, in the order of their layers. */ readonly pics: string[]; readonly strands: number; readonly sheet: [number, number]; readonly strand: number;
  private readonly n: number; private readonly ix: Uint16Array[]; private readonly pos: Float32Array; private readonly uv: Uint16Array; private readonly kind: Uint8Array; private readonly ao: Uint8Array; private readonly jaw: Uint8Array; private readonly bon: Uint8Array; private readonly wei: Uint8Array;
  private readonly d: Record<string, Int16Array> = {}; private readonly cuts: Record<string, Lock> = {}; /** The first of the points that stand on the same spot. */ private readonly weld: Uint16Array;
  /** Tables the shaders read: where each shape takes a point, and how it tips the surface there. */ readonly tables: [T.DataTexture, T.DataTexture];

  static async load(url: string) { return new Heads(await Packed.load<Meta>(url)); }
  constructor(P: Packed<Meta>) {
    const M = P.meta, n = (this.n = M.n); this.who = M.who; this.pics = [...new Set(Object.values(M.who).map((w) => w.pic))].sort(); this.sheet = M.sheet; this.strand = M.strand; this.strands = 2 + Math.max(...Object.values(M.cuts).map((c) => c.layer)); U.uFur.value = this.strands - 1;
    this.ix = M.i.map((c) => P.get16(c, 1, new Uint16Array(c))); const q = P.get16(n, 3, new Uint16Array(n * 3)); this.pos = Float32Array.from(q, (v, i) => M.o[i % 3] + v * FINE); this.uv = P.get16(n, 2, new Uint16Array(n * 2)); this.kind = P.get8(n, 1); this.ao = P.get8(n, 1); this.jaw = P.get8(n, 1); this.bon = P.get8(n, 3); this.wei = P.get8(n, 3);
    const shapes = Array.from({ length: M.shapes }, () => P.get16(n, 3, new Int16Array(n * 3))), own: Array<[number, Int16Array[]]> = []; for (const k in M.who) this.d[k] = P.get16(n, 3, new Int16Array(n * 3));
    let all = n; for (const [k, cut] of Object.entries(M.cuts)) {
      const small = /^(brow|lash)/.test(k), c = cut.n; this.cuts[k] = { cut, ix: cut.i.map((v) => P.get16(v, 1, new Uint16Array(v))), pos: P.get16(c, 3, new Uint16Array(c * 3)), nor: P.get8(c, 2), uv: P.get16(c, 2, new Uint16Array(c * 2)), ref: P.get16(c, 1, new Uint16Array(c)), ao: P.get8(c, 1), edge: small ? null : P.get8(c, 1), under: small ? null : P.get8(n, 1), at: cut.own ? all : -1 };
      if (cut.own) { own.push([all, Array.from({ length: M.shapes }, () => P.get16(c, 3, new Int16Array(c * 3)))]); all += c; }
    }
    this.weld = new Uint16Array(n); const seen = new Map<string, number>(); for (let i = 0; i < n; i++) { const k = `${q[i * 3]},${q[i * 3 + 1]},${q[i * 3 + 2]}`, w = seen.get(k) ?? i; seen.set(k, w); this.weld[i] = w; }
    // the tables: shapes one under another, points side by side
    const S = M.shapes, rows = Math.ceil(all / SPAN) * S, place = new Int16Array(SPAN * rows * 4), slope = new Int8Array(SPAN * rows * 4), N0 = this.slopes(this.pos), moved = new Float32Array(n * 3), N = new Float32Array(n * 3), spot = (i: number, s: number) => (((i >> 7) * S + s) * SPAN + (i & 127)) * 4;
    shapes.forEach((d, s) => { for (let i = 0; i < n * 3; i++) moved[i] = this.pos[i] + d[i] / 50000; this.slopes(moved, N); for (let i = 0; i < n; i++) { const o = spot(i, s); for (let c = 0; c < 3; c++) { place[o + c] = d[i * 3 + c]; slope[o + c] = Math.max(-127, Math.min(127, Math.round((N[i * 3 + c] - N0[i * 3 + c]) * 63.5))); } } });
    for (const [at, l] of own) l.forEach((d, s) => { for (let i = 0; i < d.length / 3; i++) { const o = spot(at + i, s); for (let c = 0; c < 3; c++) place[o + c] = d[i * 3 + c]; } });
    const table = (a: Int16Array | Int8Array, type: T.TextureDataType) => { const t = new T.DataTexture(a as Int16Array<ArrayBuffer>, SPAN, rows, T.RGBAIntegerFormat, type); t.minFilter = t.magFilter = T.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }; this.tables = [table(place, T.ShortType), table(slope, T.ByteType)]; U.uShapes.value = this.tables[0]; U.uSlopes.value = this.tables[1];
  }
  /** Which way the skin faces at every point. */
  private slopes(P: Float32Array, out = new Float32Array(this.n * 3)) {
    const ix = this.ix[0], W = this.weld; out.fill(0);
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const o = W[ix[t + k]] * 3; out[o] += x; out[o + 1] += y; out[o + 2] += z; }
    }
    for (let i = 0; i < this.n; i++) { const w = W[i] * 3, o = i * 3; if (w !== o) { out[o] = out[w]; out[o + 1] = out[w + 1]; out[o + 2] = out[w + 2]; continue; } const l = Math.hypot(out[o], out[o + 1], out[o + 2]) || 1; out[o] /= l; out[o + 1] /= l; out[o + 2] /= l; }
    return out;
  }
  /** Turns the way each point faces and the run of its picture into a frame, kept as a quaternion; says which of them are seen in a mirror. */
  private static frames(P: Float32Array, N: Float32Array, uv: Uint16Array, ix: Uint16Array, out: Int16Array, at: number, turned?: Uint8Array) {
    const n = N.length / 3, X = new Float32Array(n * 3), Y = turned ? new Float32Array(n * 3) : null;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2], A = (at + a) * 3, B = (at + b) * 3, C = (at + c) * 3, u1 = uv[(at + b) * 2] - uv[(at + a) * 2], v1 = uv[(at + b) * 2 + 1] - uv[(at + a) * 2 + 1], u2 = uv[(at + c) * 2] - uv[(at + a) * 2], v2 = uv[(at + c) * 2 + 1] - uv[(at + a) * 2 + 1], s = Math.sign(u1 * v2 - u2 * v1); if (!s) continue;
      for (let k = 0; k < 3; k++) { const e = P[B + k] - P[A + k], f = P[C + k] - P[A + k], x = (e * v2 - f * v1) * s, y = (f * u1 - e * u2) * s; for (const i of [a, b, c]) { X[i * 3 + k] += x; if (Y) Y[i * 3 + k] += y; } }
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3, nx = N[o], ny = N[o + 1], nz = N[o + 2]; let d = X[o] * nx + X[o + 1] * ny + X[o + 2] * nz, tx = X[o] - nx * d, ty = X[o + 1] - ny * d, tz = X[o + 2] - nz * d, l = Math.hypot(tx, ty, tz);
      if (l < 1e-12) { const k = Math.abs(ny) < 0.9 ? 1 : 0; tx = k ? nz : 0; ty = k ? 0 : nz; tz = k ? -nx : -ny; l = Math.hypot(tx, ty, tz) || 1; } tx /= l; ty /= l; tz /= l; const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
      if (Y && turned && Y[o] * bx + Y[o + 1] * by + Y[o + 2] * bz < 0) turned[i] = 1;
      // the frame as columns: across the picture, down the picture, out of the surface
      const tr = tx + by + nz; let x: number, y: number, z: number, w: number; if (tr > 0) { d = Math.sqrt(tr + 1) * 2; w = d / 4; x = (bz - ny) / d; y = (nx - tz) / d; z = (ty - bx) / d; } else if (tx > by && tx > nz) { d = Math.sqrt(1 + tx - by - nz) * 2; w = (bz - ny) / d; x = d / 4; y = (bx + ty) / d; z = (nx + tz) / d; } else if (by > nz) { d = Math.sqrt(1 + by - tx - nz) * 2; w = (nx - tz) / d; x = (bx + ty) / d; y = d / 4; z = (ny + bz) / d; } else { d = Math.sqrt(1 + nz - tx - by) * 2; w = (ty - bx) / d; x = (nx + tz) / d; y = (ny + bz) / d; z = d / 4; }
      const q = (at + i) * 4; out[q] = Math.round(x * 32767); out[q + 1] = Math.round(y * 32767); out[q + 2] = Math.round(z * 32767); out[q + 3] = Math.round(w * 32767);
    }
  }
  /** What somebody's head is painted with: layers of skin and of strands. */
  wants(name: string): { pic: number; strands: number[] } { const w = this.who[name]; return { pic: this.pics.indexOf(w.pic), strands: [0, w.hair ? this.cuts[w.hair].cut.layer : 0, w.beard ? 1 : 0, w.over ? this.cuts[w.over].cut.layer : 0] }; }
  /** Somebody's head, whole: skin, eyes, teeth, brows, lashes, hair and beard in a single mesh. */
  carve(name: string): Part {
    const w = this.who[name], L = LOOKS[name], n = this.n, d = this.d[name], hair = w.hair ? this.cuts[w.hair] : null, beard = w.beard ? this.cuts[`beard-${w.beard}`] : null, locks = [this.cuts[`brow${w.brow}`], this.cuts[`lash${w.lash}`], hair, beard, w.over ? this.cuts[w.over] : null].filter((l): l is Lock => !!l), all = locks.reduce((s, l) => s + l.cut.n, n);
    const pos = new Float32Array(all * 3), quat = new Int16Array(all * 4), uv = new Uint16Array(all * 2), mat = new Uint8Array(all * 4), bon = new Uint8Array(all * 4), wei = new Uint8Array(all * 4), ref = new Uint16Array(all).fill(STIFF), pic = this.pics.indexOf(w.pic);
    for (let i = 0; i < n * 3; i++) pos[i] = this.pos[i] + d[i] * FINE; uv.set(this.uv);
    // the skin at the foot of the neck slopes away under whatever is worn over the shoulders
    for (let i = 0; i < n; i++) { const x = Math.abs(pos[i * 3]), y = pos[i * 3 + 1]; if (y < 1.55 && x > 0.068) pos[i * 3 + 1] -= 0.04 * Math.min(1, (x - 0.068) / 0.045) * Math.min(1, (1.55 - y) / 0.02); }
    const brim = HATS[name]; if (brim) for (let i = 0; i < n; i++) { const k = 1 - brim * Math.min(1, Math.max(0, (pos[i * 3 + 1] - 1.738) / 0.018)); pos[i * 3] *= k; pos[i * 3 + 2] = 0.012 + (pos[i * 3 + 2] - 0.012) * k; }
    const N = this.slopes(pos); Heads.frames(pos, N, uv, this.ix[0], quat, 0);
    for (let i = 0; i < n; i++) {
      const k = this.kind[i], o = i * 4; if (k === EYE) quat.set([0, 0, 0, 32767], o); else ref[i] = i; for (let c = 0; c < 3; c++) { bon[o + c] = this.bon[i * 3 + c]; wei[o + c] = this.wei[i * 3 + c]; }
      mat[o] = k; mat[o + 1] = k === SKIN ? pic : 0; mat[o + 2] = k === SKIN ? Math.max(hair ? hair.under![i] * 0.95 : this.cuts.short.under![i] * 0.62, (beard?.under![i] ?? 0) * 0.75, this.jaw[i] * w.stub * 0.5) : 0; mat[o + 3] = this.ao[i];
    }
    const lists = this.ix.map((a, j) => { const r = new Uint16Array(locks.reduce((s, l) => s + l.ix[j].length, a.length)); r.set(a); return r; }), ends = this.ix.map((a) => a.length); let at = n;
    for (const l of locks) {
      const m = l.cut.n, o = l.cut.o, M = new Float32Array(m * 3), turned = new Uint8Array(m), hat = l === hair && name in HATS;
      for (let i = 0; i < m; i++) {
        const r = l.ref[i], a = at + i; let x = l.nor[i * 2] / 127.5 - 1, y = l.nor[i * 2 + 1] / 127.5 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const p = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), q = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = p; y = q; } const s = Math.hypot(x, y, z) || 1; M[i * 3] = x / s; M[i * 3 + 1] = y / s; M[i * 3 + 2] = z / s;
        for (let c = 0; c < 3; c++) pos[a * 3 + c] = o[c] + l.pos[i * 3 + c] * FINE + d[r * 3 + c] * FINE; if (hat) { const k = Math.min(1, Math.max(0, (pos[a * 3 + 1] - 1.705) / 0.03)); for (let c = 0; c < 3; c++) pos[a * 3 + c] += (pos[r * 3 + c] + N[r * 3 + c] * 0.003 - pos[a * 3 + c]) * k; }
        uv[a * 2] = l.uv[i * 2]; uv[a * 2 + 1] = l.uv[i * 2 + 1]; for (let c = 0; c < 3; c++) { bon[a * 4 + c] = this.bon[r * 3 + c]; wei[a * 4 + c] = this.wei[r * 3 + c]; } ref[a] = l.at >= 0 ? l.at + i : l === beard ? r : STIFF; mat[a * 4] = l.cut.kind; mat[a * 4 + 2] = l.edge ? l.edge[i] : 255; mat[a * 4 + 3] = l.ao[i];
      }
      Heads.frames(pos, M, uv, l.ix[0], quat, at, turned); for (let i = 0; i < m; i++) mat[(at + i) * 4 + 1] = l.cut.layer + (turned[i] ? 100 : 0); const hem = l === hair ? TUCKED[name] : 0, sunk = (i: number) => pos[(at + i) * 3 + 2] > 0 && pos[(at + i) * 3 + 1] < hem; l.ix.forEach((a, j) => { const to = lists[j]; let k = ends[j]; for (let i = 0; i < a.length; i += 3) { if (hem && sunk(a[i]) && sunk(a[i + 1]) && sunk(a[i + 2])) continue; to[k] = at + a[i]; to[k + 1] = at + a[i + 1]; to[k + 2] = at + a[i + 2]; k += 3; } ends[j] = k; }); at += m;
    }
    const A: Record<string, T.BufferAttribute> = { position: new T.BufferAttribute(pos, 3), aQ: new T.BufferAttribute(quat, 4, true), aUV: new T.BufferAttribute(uv, 2, true), aMat: new T.BufferAttribute(mat, 4, true), aB: new T.BufferAttribute(bon, 4, true), aW: new T.BufferAttribute(wei, 4, true), aRef: new T.BufferAttribute(ref, 1, true) };
    const lin = (c: RGB) => new T.Vector3(...c.map((v) => (v / 255) ** 2)), /** Hair is never as vivid as one remembers it. */ dull = (v: T.Vector3) => { const l = v.x * 0.3 + v.y * 0.59 + v.z * 0.11; return v.multiplyScalar(0.72).addScalar(l * 0.26); }, uni = { uHair: { value: dull(lin(L.hair)) }, uIris: { value: lin(L.eyes) }, uCloth: { value: lin(L.cloth ?? [150, 140, 122]) }, uMark: { value: new T.Vector4(L.ember ? 1 : 0, L.scar ? 1 : 0, (L.age ?? 0) > 0.95 ? 1 : 0, L.age ?? 0) } };
    const cut = (j: number) => { const g = new T.InstancedBufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new T.BufferAttribute(lists[j].slice(0, ends[j]), 1)); g.instanceCount = 0; g.userData = { o: [0, 0, 0], s: 1, head: uni }; return g; };
    return { full: cut(0), mid: cut(1), low: cut(2) };
  }
}

/** Pictures of skin and strands, a layer each: plain to begin with, the real ones as they arrive. */
export class Likeness {
  private readonly scene = new T.Scene(); private readonly cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly quad = new T.Mesh(new T.PlaneGeometry(2, 2)); private readonly C: T.WebGLArrayRenderTarget; private readonly N: T.WebGLArrayRenderTarget; private readonly H: T.WebGLArrayRenderTarget;
  private readonly uni = { uS: { value: null as T.Texture | null }, uPlain: { value: new T.Vector4() } }; private readonly m: T.ShaderMaterial[]; private due: Array<['face' | 'hair', number]>; private quota = 0; private run: Promise<void> | null = null;
  constructor(private readonly gl: T.WebGLRenderer, private readonly heads: Heads, half: boolean) {
    const s = half ? 0.5 : 1, make = (w: number, h: number, n: number) => { const t = new T.WebGLArrayRenderTarget(w * s, h * s, n, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4 }); gl.initRenderTarget(t); return t; }, [w, h] = heads.sheet;
    this.C = make(w, h, heads.pics.length); this.N = make(w, h, heads.pics.length); this.H = make(heads.strand, heads.strand, heads.strands); U.uFaceC.value = this.C.texture; U.uFaceN.value = this.N.texture; U.uStrand.value = this.H.texture;
    this.m = Likeness.passes(this.uni); this.scene.add(this.quad); this.due = [...Array.from({ length: heads.strands }, (_, i): ['hair', number] => ['hair', i]), ...heads.pics.map((_, i): ['face', number] => ['face', i])];
    const plain = this.uni.uPlain.value; for (let i = 0; i < heads.pics.length; i++) { plain.set(0.735, 0.552, 0.465, 0.6); this.fill(this.C, 0, i, i === heads.pics.length - 1); plain.set(0.5, 0.5, 0.9, 1); this.fill(this.N, 1, i, i === heads.pics.length - 1); } for (let i = 0; i < heads.strands; i++) { plain.set(0.46, i === U.uFur.value ? 0.001 : 1, 0.001, 0.5); this.fill(this.H, 2, i, i === heads.strands - 1); } plain.set(0, 0, 0, 0);
  }
  static passes(uni: Record<string, T.IUniform>) {
    const pass = (cols: number, o: string) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: QUAD, fragmentShader: `precision highp float;uniform sampler2D uS;uniform vec4 uPlain;in vec2 vUv;out vec4 o;vec3 q(float x,float y){return texture(uS,vec2((vUv.x+x)/${cols}.,(vUv.y+y)*.5)).rgb;}void main(){o=uPlain.a>0.?uPlain:${o};}`, uniforms: uni, depthTest: false, depthWrite: false });
    return [pass(3, 'vec4(q(0.,0.),q(1.,1.).g)'), pass(3, 'vec4(q(1.,0.).g,q(2.,0.).g,q(0.,1.).g,1.)'), pass(2, 'vec4(q(0.,0.).g,q(1.,0.).g,q(0.,1.).g,q(1.,1.).g)')];
  }
  private fill(t: T.WebGLArrayRenderTarget, m: number, layer: number, last: boolean) { const prev = this.gl.getRenderTarget(); t.texture.generateMipmaps = last; this.quad.material = this.m[m]; this.gl.setRenderTarget(t, layer); this.gl.render(this.scene, this.cam); this.gl.setRenderTarget(prev); }
  /** Whose pictures go before everybody else's. */
  want(names: string[]) { const first = (d: ['face' | 'hair', number]) => (d[0] === 'hair' && d[1] === U.uFur.value) || names.some((n) => { if (!this.heads.who[n]) return false; const w = this.heads.wants(n); return d[0] === 'face' ? w.pic === d[1] : w.strands.includes(d[1]); }), a = this.due.filter(first); this.due = [...a, ...this.due.filter((d) => !a.includes(d))]; return a.length; }
  /** The next `count` pictures, or all of them, one after another so that no frame waits. */
  rest(count = 1e3) { this.quota = Math.max(this.quota, count); return (this.run ??= this.hang().finally(() => { this.run = null; })); }
  private async hang() {
    while (this.due.length && this.quota-- > 0) { const [k, i] = this.due.shift()!, t = await trickle(this.gl, k === 'face' ? `/realm/face-${this.heads.pics[i]}.webp` : `/realm/hair${i}.webp`); this.uni.uS.value = t; if (k === 'face') { this.fill(this.C, 0, i, true); this.fill(this.N, 1, i, true); } else this.fill(this.H, 2, i, true); t.dispose(); await new Promise((r) => requestAnimationFrame(r)); }
  }
}
export { HAIR };
