import * as T from 'three';
import type { View } from './view.js';

/*
 * Whoever is some way off, and every shadow of a person, drawn in a handful of orders. All the garments, tools and heads of
 * one kind lie in a common mesh; a list sent once a frame says which stretch of it goes with whom. Asking for each garment
 * by itself cost the page and the driver more than drawing it.
 */

/** Points of the list, across and down. */ const WIDE = 64, TALL = 48;
/** The most garments of a kind in one order. */ const MOST = 160;
export type Kind = 'worn' | 'plain' | 'head';
type Form = [make: Uint8ArrayConstructor | Int8ArrayConstructor | Uint16ArrayConstructor | Int16ArrayConstructor | Float32ArrayConstructor, size: number, share: boolean];
const BONES: Record<string, Form> = { aB: [Uint8Array, 4, true], aW: [Uint8Array, 4, true] };
/** What the points of each kind carry. */
const FORMS: Record<Kind, Record<string, Form>> = {
  worn: { position: [Uint16Array, 4, true], aMat: [Uint8Array, 4, true], aQ: [Int8Array, 4, true], aUV: [Uint16Array, 2, true], ...BONES },
  plain: { position: [Float32Array, 3, false], aMat: [Uint8Array, 2, true], aN: [Uint16Array, 2, true], aCol: [Uint8Array, 4, true], ...BONES },
  head: { position: [Float32Array, 3, false], aMat: [Uint8Array, 4, true], aQ: [Int16Array, 4, true], aUV: [Uint16Array, 2, true], ...BONES }
};
const top = (a: ArrayLike<number>) => (a instanceof Uint8Array ? 255 : a instanceof Int8Array ? 127 : a instanceof Uint16Array ? 65535 : a instanceof Int16Array ? 32767 : 1);

/** A garment and the rows of those who wear it now. `told`: where it was measured from and how large, and the colours of a head. */
export interface Role { g: T.BufferGeometry; n: number; rows: { array: ArrayLike<number> }; told: Float32Array }
/** What goes in the shader of a troupe in place of what each mesh is told by itself. */
export const ROLL = /* glsl */ `uniform highp sampler2D uRoll;uniform int uFrom;vec4 roll(int i){return texelFetch(uRoll,ivec2(i&${WIDE - 1},i>>${Math.log2(WIDE)}),0);}
`;
export const ROLE = /* glsl */ `int q0=uFrom+gl_DrawID*3;vec4 aPart=roll(q0),lent=roll(q0+1);int who=int(lent.w)+gl_InstanceID;float aRow=roll(who>>2)[who&3];vec3 aHair=lent.xyz,aCloth=roll(q0+2).xyz;
`;

/** The garments of one kind that are drawn together, in the picture or in the shadows. */
class Order {
  readonly roles: Role[] = []; readonly many = new Int32Array(MOST); readonly at = new Int32Array(MOST); readonly times = new Int32Array(MOST); n = 0;
  constructor(readonly mesh: T.Mesh, readonly from: { value: number }, /** Finds a garment in the common mesh. */ readonly find: (g: T.BufferGeometry) => [at: number, many: number]) { }
}
/** The common mesh of a kind. It grows as somebody shows up in something new. */
export class Band {
  readonly geo = new T.BufferGeometry(); private points = 0; private corners = 0; private readonly pieces = new Map<T.BufferAttribute, [at: number, many: number]>(); readonly seen: Order; readonly shade: Order;
  constructor(private readonly kind: Kind, order: (g: T.BufferGeometry, shade: boolean, find: Order['find']) => Order) { this.room(12000, 48000); const find = (g: T.BufferGeometry) => this.piece(g); this.seen = order(this.geo, false, find); this.shade = order(this.geo, true, find); }
  private room(points: number, corners: number) {
    const G = this.geo, put = (name: string, a: T.TypedArray, size: number, share: boolean) => { const old = (name ? G.getAttribute(name) : G.index) as T.BufferAttribute | null; if (old) a.set(old.array as never); const b = new T.BufferAttribute(a, size, share); if (name) G.setAttribute(name, b); else G.setIndex(b); };
    if (G.index) G.dispose(); for (const [name, [Make, size, share]] of Object.entries(FORMS[this.kind])) put(name, new Make(points * size), size, share); put('', new Uint32Array(corners), 1, false);
  }
  /** Where a mesh lies in the common one; the first time, only the points it uses are brought over. */
  private piece(g: T.BufferGeometry): [number, number] {
    const ix = g.index!, was = this.pieces.get(ix); if (was) return was; const to = new Map<number, number>(), I = ix.array; for (let i = 0; i < I.length; i++) if (!to.has(I[i])) to.set(I[i], this.points + to.size);
    let P = this.geo.getAttribute('position').count, C = this.geo.index!.count; if (this.points + to.size > P || this.corners + I.length > C) { while (this.points + to.size > P) P *= 2; while (this.corners + I.length > C) C *= 2; this.room(P, C); }
    for (const name of Object.keys(FORMS[this.kind])) {
      const a = g.getAttribute(name) as T.BufferAttribute | undefined, b = this.geo.getAttribute(name) as T.BufferAttribute; if (!a) continue; const A = a.array, B = b.array as T.TypedArray, n = a.itemSize, m = b.itemSize, k = (b.normalized ? top(B) : 1) / (a.normalized ? top(A) : 1), whole = b.normalized && k !== 1;
      for (const [v, w] of to) for (let j = 0; j < Math.min(n, m); j++) { const x = A[v * n + j] * k; B[w * m + j] = whole ? Math.round(x) : x; } b.addUpdateRange(this.points * m, to.size * m); b.needsUpdate = true;
    }
    const J = this.geo.index!, K = J.array as Uint32Array; for (let i = 0; i < I.length; i++) K[this.corners + i] = to.get(I[i])!; J.addUpdateRange(this.corners, I.length); J.needsUpdate = true;
    const p: [number, number] = [this.corners * 4, I.length]; this.pieces.set(ix, p); this.points += to.size; this.corners += I.length; return p;
  }
}

/** What draws many lists of points in a single order. */
export interface Many { multiDrawElementsInstancedWEBGL(mode: number, many: Int32Array, i: number, type: number, at: Int32Array, j: number, times: Int32Array, k: number, n: number): void }
export const many = (gl: T.WebGLRenderer) => (gl.getContext() as WebGL2RenderingContext).getExtension('WEBGL_multi_draw') as Many | null;

export class Troupe {
  private readonly list = new Float32Array(WIDE * TALL * 4); private readonly tex = new T.DataTexture(this.list, WIDE, TALL, T.RGBAFormat, T.FloatType); private readonly bands: Partial<Record<Kind, Band>> = {}; private readonly orders: Order[] = [];
  private readonly all: Many;
  /** Whether this browser takes many orders in one. */
  static able(gl: T.WebGLRenderer) { return !!many(gl); }
  constructor(private readonly view: View, private readonly layer: number) { this.tex.minFilter = this.tex.magFilter = T.NearestFilter; this.tex.needsUpdate = true; this.all = many(view.gl)!; }
  /** The band of a kind, with what it is drawn with in the picture and in the shadows. */
  band(kind: Kind, seen: T.ShaderMaterial, shade: T.ShaderMaterial): Band { return (this.bands[kind] ??= new Band(kind, (g, dark, find) => this.order(g, dark ? shade : seen, dark, find))); }
  private order(g: T.BufferGeometry, m: T.ShaderMaterial, shade: boolean, find: Order['find']): Order {
    const mesh = new T.Mesh(g, m), from = { value: 0 }, o = new Order(mesh, from, find), G = this.view.gl.getContext() as WebGL2RenderingContext, info = this.view.gl.info.render; m.uniforms.uRoll = { value: this.tex }; m.uniforms.uFrom = from; m.extensions = { clipCullDistance: false, multiDraw: true };
    g.setDrawRange(0, 0); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.layers.set(shade ? 1 : this.layer); this.view.scene.add(mesh); this.orders.push(o);
    // by now everything is in place for a first order of nothing
    mesh.onAfterRender = () => { if (!o.n) return; this.all.multiDrawElementsInstancedWEBGL(G.TRIANGLES, o.many, 0, G.UNSIGNED_INT, o.at, 0, o.times, 0, o.n); info.calls++; for (let i = 0; i < o.n; i++) info.triangles += (o.many[i] / 3) * o.times[i]; };
    return o;
  }
  /** Sends the list of this frame, before anything is drawn with it. */
  send() {
    const D = this.list; let k = 0;
    for (const o of this.orders) {
      const R = o.roles; let n = 0; for (let i = 0, need = k + 1; i < R.length && n < MOST; i++) { need += 3 + R[i].n / 4; if (need > WIDE * TALL) break; n++; } o.n = n; o.mesh.visible = n > 0; if (!n) continue;
      let e = (k + n * 3) * 4; o.from.value = k; (o.mesh.material as T.ShaderMaterial).uniformsNeedUpdate = true;
      for (let i = 0; i < n; i++) { const r = R[i], h = (k + i * 3) * 4, a = r.rows.array, p = o.find(r.g); D.set(r.told, h); D[h + 7] = e; for (let j = 0; j < r.n; j++) D[e++] = a[j]; o.at[i] = p[0]; o.many[i] = p[1]; o.times[i] = r.n; }
      k = Math.ceil(e / 4); R.length = 0;
    }
    const { gl } = this.view, G = gl.getContext() as WebGL2RenderingContext, card = (gl.properties.get(this.tex) as { __webglTexture?: WebGLTexture }).__webglTexture, S = gl.state as T.WebGLState & { pixelStorei(what: number, how: number | boolean): void }; if (!card || !k) return;
    S.activeTexture(G.TEXTURE0); S.bindTexture(G.TEXTURE_2D, card); S.pixelStorei(G.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(G.UNPACK_ALIGNMENT, 4); G.texSubImage2D(G.TEXTURE_2D, 0, 0, 0, WIDE, Math.ceil(k / WIDE), G.RGBA, G.FLOAT, D);
  }
}
