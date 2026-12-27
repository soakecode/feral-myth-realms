import * as T from 'three';
import { U } from './glsl.js';

const LAYERS = 16;
export const QUAD = 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/** Pictures asked for before there is anywhere to put them, while the page and the processor are still idle. */
const early = new Map<string, Promise<T.Texture>>();
export const expect = (...urls: string[]) => { for (const u of urls) { const p = load(u); p.catch(() => undefined); early.set(u, p); } };
export const picture = (url: string) => { const p = early.get(url); early.delete(url); return p ?? load(url); };
async function load(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new T.Texture(bmp as unknown as HTMLImageElement);
  t.flipY = false;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Points of a picture that go up in one frame: some three milliseconds of a modest laptop. */
const BAND = 600_000;
/** The next frame, or the one after it if frames are coming late, or a moment later when nobody is watching. */
const beat = () => new Promise<void>((ok) => { if (document.hidden) { setTimeout(ok, 30); return; } const t = performance.now(); requestAnimationFrame(() => { if (performance.now() - t > 20) requestAnimationFrame(() => ok()); else ok(); }); });
/** As `picture`, sent to the card a band at a time: whole, each of these would hold up the game for two or three frames, and the ground's for a dozen. */
export async function trickle(r: T.WebGLRenderer, url: string): Promise<T.Texture> {
  const a = await fetch(url); if (!a.ok) throw new Error(`${url}: ${a.status}`); const img = await createImageBitmap(await a.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = r.getContext() as WebGL2RenderingContext, S = r.state as T.WebGLState & { pixelStorei(k: number, v: number | boolean): void }, w = img.width, h = img.height, n = Math.max(16, Math.floor(BAND / w)), raw = c.createTexture();
  S.bindTexture(c.TEXTURE_2D, raw); c.texStorage2D(c.TEXTURE_2D, 1, c.RGBA8, w, h); for (const [k, v] of [[c.TEXTURE_MIN_FILTER, c.LINEAR], [c.TEXTURE_MAG_FILTER, c.LINEAR], [c.TEXTURE_WRAP_S, c.CLAMP_TO_EDGE], [c.TEXTURE_WRAP_T, c.CLAMP_TO_EDGE]]) c.texParameteri(c.TEXTURE_2D, k, v);
  for (let y = 0; y < h; y += n) {
    if (y) await beat(); S.bindTexture(c.TEXTURE_2D, raw); S.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(c.UNPACK_COLORSPACE_CONVERSION_WEBGL, c.NONE); S.pixelStorei(c.UNPACK_ALIGNMENT, 4);
    S.pixelStorei(c.UNPACK_SKIP_ROWS, y); c.texSubImage2D(c.TEXTURE_2D, 0, 0, y, w, Math.min(n, h - y), c.RGBA, c.UNSIGNED_BYTE, img); S.pixelStorei(c.UNPACK_SKIP_ROWS, 0);
  }
  img.close(); const t = new T.ExternalTexture(raw); (t as T.Texture<unknown>).image = { width: w, height: h }; t.addEventListener('dispose', () => c.deleteTexture(raw)); return t;
}

/** The plants, colour multiplied by cover so that no edge brings in what lies hidden beside it. */
export async function leaves(size: number) {
  const r = await fetch('/realm/flora.webp'); if (!r.ok) throw new Error(`flora.webp: ${r.status}`);
  const t = new T.Texture((await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'premultiply', resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' })) as unknown as HTMLImageElement);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Blits one 4×4 atlas into two mip-mapped texture arrays: albedo+height and normal+roughness+cavity. */
export class SurfaceArrays {
  private readonly scene = new T.Scene();
  private readonly cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  constructor(private readonly gl: T.WebGLRenderer) {
    this.scene.add(this.quad);
  }

  async load(tag: 0 | 1) {
    const c = await (tag ? trickle(this.gl, '/realm/mat1.webp') : picture('/realm/mat0.webp')), h = await (tag ? trickle(this.gl, '/realm/hgt1.webp') : picture('/realm/hgt0.webp'));
    await this.build(c, h, (c.image as { width: number }).width / 4, !!tag);
  }

  static passes(uni: Record<string, T.IUniform>) {
    const head = 'precision highp float;uniform sampler2D uC,uH;uniform float uL,uPx;in vec2 vUv;out vec4 o;vec2 cell(vec2 u){return (vec2(mod(uL,4.),floor(uL/4.))+clamp(fract(u),uPx*.5,1.-uPx*.5))*.25;}float H(vec2 u){return texture(uH,cell(u)).r;}';
    const pass = (frag: string) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: QUAD, fragmentShader: head + frag, uniforms: uni, depthTest: false, depthWrite: false });
    const mc = pass('void main(){vec3 c=texture(uC,cell(vUv)).rgb;o=vec4(c,H(vUv));}');
    const mn = pass('void main(){float e=uPx;float k=uL==4.||uL==5.||uL==8.?5.:uL==7.?3.:3.6;k*=512.*uPx<1.5?1.:.4;vec2 g=vec2(H(vUv-vec2(e,0.))-H(vUv+vec2(e,0.)),H(vUv-vec2(0.,e))-H(vUv+vec2(0.,e)))*k;vec3 n=normalize(vec3(g,1.));float h=H(vUv);o=vec4(n.xy*.5+.5,clamp(.94-h*.28,0.,1.),smoothstep(0.,.42,h));}');
    return [mc, mn];
  }
  /** With `calm`, one drawing a frame: somebody is already looking at the island. */
  private async build(col: T.Texture, hgt: T.Texture, size: number, calm: boolean) {
    const make = () => {
      const t = new T.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: size > 128 ? 4 : 1 });
      return t;
    };
    const A = make(), N = make();
    this.gl.initRenderTarget(A);
    this.gl.initRenderTarget(N);
    const uni = { uC: { value: col }, uH: { value: hgt }, uL: { value: 0 }, uPx: { value: 1 / size } };
    const [mc, mn] = SurfaceArrays.passes(uni);
    for (let i = 0; i < LAYERS; i++) for (const [t, m] of [[A, mc], [N, mn]] as const) {
      if (calm) await beat(); const prev = this.gl.getRenderTarget(); uni.uL.value = i; t.texture.generateMipmaps = i === LAYERS - 1; // mip chains are only needed once, after the last layer lands
      this.quad.material = m; this.gl.setRenderTarget(t, i); this.gl.render(this.scene, this.cam); this.gl.setRenderTarget(prev);
    }
    const old = [U.uAlb.value, U.uNrm.value];
    U.uAlb.value = A.texture;
    U.uNrm.value = N.texture;
    old.forEach((t) => t?.dispose());
    col.dispose(); hgt.dispose(); mc.dispose(); mn.dispose();
  }
}

/** Close-up pictures of bodies, clothes and weapons, a layer per sheet: a blurred look to begin with, the rest as it arrives. */
export class Wardrobe {
  private readonly scene = new T.Scene(); private readonly cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly quad = new T.Mesh(new T.PlaneGeometry(2, 2)); private readonly C: T.WebGLArrayRenderTarget; private readonly N: T.WebGLArrayRenderTarget;
  /** Whose arms hang on the last sheet, and whether they are there yet. */ private worn = ''; armed = false;
  private readonly uni = { uS: { value: null as T.Texture | null }, uRow: { value: new T.Vector2(0, 1) } }; private readonly m: T.ShaderMaterial[];
  constructor(private readonly gl: T.WebGLRenderer, private readonly sheets: number, size: number) {
    const make = () => { const t = new T.WebGLArrayRenderTarget(size, size, sheets + 1, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4 }); gl.initRenderTarget(t); return t; }; this.C = make(); this.N = make(); U.uWearC.value = this.C.texture; U.uWearN.value = this.N.texture; this.due = Array.from({ length: sheets }, (_, i) => i);
    this.m = Wardrobe.passes(this.uni); this.scene.add(this.quad);
  }
  static passes(uni: Record<string, T.IUniform>) {
    const pass = (o: string) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: QUAD, fragmentShader: `precision highp float;uniform sampler2D uS;uniform vec2 uRow;in vec2 vUv;out vec4 o;vec3 q(float x,float y){return texture(uS,vec2((vUv.x+x)/3.,(uRow.x+(vUv.y+y)*.5)*uRow.y)).rgb;}void main(){o=${o};}`, uniforms: uni, depthTest: false, depthWrite: false });
    return [pass('vec4(q(0.,0.),q(2.,1.).g)'), pass('vec4(q(1.,0.).g,q(2.,0.).g,q(0.,1.).g,q(1.,1.).g)')];
  }
  private fill(sheet: number, row: number, rows: number, last: boolean) { this.uni.uRow.value.set(row, 1 / rows); const prev = this.gl.getRenderTarget(); [this.C, this.N].forEach((t, i) => { t.texture.generateMipmaps = last; this.quad.material = this.m[i]; this.gl.setRenderTarget(t, sheet); this.gl.render(this.scene, this.cam); }); this.gl.setRenderTarget(prev); }
  async first() { const t = await picture('/realm/skins.webp'); this.uni.uS.value = t; for (let i = 0; i < this.sheets; i++) this.fill(i, i, this.sheets, i === this.sheets - 1); t.dispose(); }
  /** The arms of whoever is played, as their owner sees them. */
  async arms(who: string) { if (this.worn === who) return; this.worn = who; this.armed = false; const t = await trickle(this.gl, `/realm/${who}Arm.webp`); if (this.worn === who) { this.uni.uS.value = t; this.fill(this.sheets, 0, 1, true); this.armed = true; } t.dispose(); }
  /** Sharp sheets still to come, and those of them that are wanted at once. */ private due: number[]; private readonly rush = new Set<number>();
  /** Whether every sharp sheet is up. */ get sharp() { return !this.due.length; }
  /** What the played hero wears and wields goes before everything else. */
  hurry(list: number[]) { this.rush.clear(); for (const k of list) if (this.due.includes(k)) this.rush.add(k); this.due = [...this.rush, ...this.due.filter((k) => !this.rush.has(k))]; }
  /** The sharp ones, one after another so that no frame waits. The small copies of all are made again when a wanted group is complete, and at the end. `wanted`: only those that are wanted at once. */
  async rest(wanted = false) { while (wanted ? this.rush.size : this.due.length) { const k = this.due[0], t = await trickle(this.gl, `/realm/skin${k}.webp`); this.due = this.due.filter((i) => i !== k); const hot = this.rush.delete(k); this.uni.uS.value = t; this.fill(k, 0, 1, !this.due.length || (hot && !this.rush.size)); t.dispose(); await beat(); } }
}

/** Uploads the micro-relief and noise tiles computed by the worker. */
export function uploadPatterns(detail: Uint8Array, noise: Uint8Array) {
  const d = new T.DataArrayTexture(detail as Uint8Array<ArrayBuffer>, 128, 128, 9), n = new T.DataTexture(noise as Uint8Array<ArrayBuffer>, 256, 256, T.RGBAFormat);
  for (const t of [d, n]) {
    t.format = T.RGBAFormat;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
  }
  d.anisotropy = 4;
  U.uDetail.value = d;
  U.uNoise.value = n;
}
