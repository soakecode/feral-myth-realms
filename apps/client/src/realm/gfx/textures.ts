import * as T from 'three';
import { U } from './glsl.js';

const LAYERS = 16;
const QUAD = 'out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

async function picture(url: string) {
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
    const [c, h] = await Promise.all([picture(`/realm/mat${tag}.webp`), picture(`/realm/hgt${tag}.webp`)]);
    this.build(c, h, c.image.width / 4);
  }

  private passes(uni: Record<string, T.IUniform>) {
    const head = 'precision highp float;uniform sampler2D uC,uH;uniform float uL,uPx;in vec2 vUv;out vec4 o;vec2 cell(vec2 u){return (vec2(mod(uL,4.),floor(uL/4.))+clamp(fract(u),uPx*.5,1.-uPx*.5))*.25;}float H(vec2 u){return texture(uH,cell(u)).r;}';
    const pass = (frag: string) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: QUAD, fragmentShader: head + frag, uniforms: uni, depthTest: false, depthWrite: false });
    const mc = pass('void main(){vec3 c=texture(uC,cell(vUv)).rgb;o=vec4(c,H(vUv));}');
    const mn = pass('void main(){float e=uPx;float k=uL==4.||uL==5.||uL==8.?5.:uL==7.?3.:3.6;k*=512.*uPx<1.5?1.:.4;vec2 g=vec2(H(vUv-vec2(e,0.))-H(vUv+vec2(e,0.)),H(vUv-vec2(0.,e))-H(vUv+vec2(0.,e)))*k;vec3 n=normalize(vec3(g,1.));float h=H(vUv);o=vec4(n.xy*.5+.5,clamp(.94-h*.28,0.,1.),smoothstep(0.,.42,h));}');
    return [mc, mn];
  }
  /** Scene that only exists so the two blit shaders are compiled ahead of time. */
  prime(): [T.Scene, T.Camera] { const s = new T.Scene(); for (const m of this.passes({ uC: { value: null }, uH: { value: null }, uL: { value: 0 }, uPx: { value: 1 } })) s.add(new T.Mesh(this.quad.geometry, m)); return [s, this.cam]; }

  private build(col: T.Texture, hgt: T.Texture, size: number) {
    const make = () => {
      const t = new T.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: size > 128 ? 4 : 1 });
      return t;
    };
    const A = make(), N = make();
    this.gl.initRenderTarget(A);
    this.gl.initRenderTarget(N);
    const uni = { uC: { value: col }, uH: { value: hgt }, uL: { value: 0 }, uPx: { value: 1 / size } };
    const [mc, mn] = this.passes(uni);
    const prev = this.gl.getRenderTarget();
    for (let i = 0; i < LAYERS; i++) {
      uni.uL.value = i;
      // mip chains are only needed once, after the last layer lands
      A.texture.generateMipmaps = N.texture.generateMipmaps = i === LAYERS - 1;
      this.quad.material = mc;
      this.gl.setRenderTarget(A, i);
      this.gl.render(this.scene, this.cam);
      this.quad.material = mn;
      this.gl.setRenderTarget(N, i);
      this.gl.render(this.scene, this.cam);
    }
    this.gl.setRenderTarget(prev);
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
    const pass = (o: string) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: QUAD, fragmentShader: `precision highp float;uniform sampler2D uS;uniform vec2 uRow;in vec2 vUv;out vec4 o;vec3 q(float x,float y){return texture(uS,vec2((vUv.x+x)/3.,(uRow.x+(vUv.y+y)*.5)*uRow.y)).rgb;}void main(){o=${o};}`, uniforms: this.uni, depthTest: false, depthWrite: false });
    this.m = [pass('vec4(q(0.,0.),q(2.,1.).g)'), pass('vec4(q(1.,0.).g,q(2.,0.).g,q(0.,1.).g,q(1.,1.).g)')]; this.scene.add(this.quad);
  }
  /** Scene that only exists so the two passes are compiled ahead of time. */ prime(): [T.Scene, T.Camera] { const s = new T.Scene(); for (const m of this.m) s.add(new T.Mesh(this.quad.geometry, m)); return [s, this.cam]; }
  private fill(sheet: number, row: number, rows: number, last: boolean) { this.uni.uRow.value.set(row, 1 / rows); const prev = this.gl.getRenderTarget(); [this.C, this.N].forEach((t, i) => { t.texture.generateMipmaps = last; this.quad.material = this.m[i]; this.gl.setRenderTarget(t, sheet); this.gl.render(this.scene, this.cam); }); this.gl.setRenderTarget(prev); }
  async first() { const t = await picture('/realm/skins.webp'); this.uni.uS.value = t; for (let i = 0; i < this.sheets; i++) this.fill(i, i, this.sheets, i === this.sheets - 1); t.dispose(); }
  /** The arms of whoever is played, as their owner sees them. */
  async arms(who: string) { if (this.worn === who) return; this.worn = who; this.armed = false; const t = await picture(`/realm/${who}Arm.webp`); if (this.worn === who) { this.uni.uS.value = t; this.fill(this.sheets, 0, 1, true); this.armed = true; } t.dispose(); }
  /** Sharp sheets still to come, and those of them that are wanted at once. */ private due: number[]; private readonly rush = new Set<number>();
  /** Whether every sharp sheet is up. */ get sharp() { return !this.due.length; }
  /** What the played hero wears and wields goes before everything else. */
  hurry(list: number[]) { this.rush.clear(); for (const k of list) if (this.due.includes(k)) this.rush.add(k); this.due = [...this.rush, ...this.due.filter((k) => !this.rush.has(k))]; }
  /** The sharp ones, one after another so that no frame waits. The small copies of all are made again when a wanted group is complete, and at the end. */
  async rest() { while (this.due.length) { const k = this.due[0], t = await picture(`/realm/skin${k}.webp`); this.due = this.due.filter((i) => i !== k); const hot = this.rush.delete(k); this.uni.uS.value = t; this.fill(k, 0, 1, !this.due.length || (hot && !this.rush.size)); t.dispose(); await new Promise((r) => requestAnimationFrame(r)); } }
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
