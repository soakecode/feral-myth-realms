import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, SIZE } from '../world/layout.js';
import type { Ground } from '../world/ground.js';
import { rng } from '../world/gen.js';
import { COMMON, depthMaterial, material, U } from './glsl.js';
import type { View } from './view.js';
import { len, len3 } from '../world/metric.js';

// ---- leaf atlas: 2×2 tiles of real twigs, leaves drawn at their true size --------
let ATLAS: T.CanvasTexture | null = null; const GROWN = new Map<string, T.BufferGeometry>();
function leafAtlas(): T.CanvasTexture {
  const S = 1024, H = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = rng(5);
  const leaf = (x: number, y: number, len: number, wid: number, ang: number, hue: number, sat: number, lum: number) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    const fold = r() < 0.5 ? 1 : -1;
    for (const s of [-1, 1]) {
      g.fillStyle = `hsl(${hue + r() * 10 - 5},${sat}%,${lum * (s === fold ? 1.12 : 0.84)}%)`;
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * wid, -len * 0.2, s * wid * 0.9, -len * 0.72, 0, -len); g.closePath(); g.fill();
    }
    g.restore();
  };
  /** A rounded spray of leaves: twigs radiate from the middle, light collects on top. */
  const cluster = (ox: number, oy: number, n: number, len: number, wid: number, hue: number, sat: number) => {
    g.save(); g.beginPath(); g.rect(ox + 2, oy + 2, H - 4, H - 4); g.clip();
    const cx = ox + H / 2, cy = oy + H / 2, tips: Array<[number, number, number]> = [];
    g.strokeStyle = 'hsl(28,22%,15%)';
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2 + r() * 0.4, L = 120 + r() * 100; let x = cx, y = cy, d = a;
      for (let k = 0; k < 7; k++) { g.lineWidth = 4 - k * 0.5; const nx = x + Math.cos(d) * L / 7, ny = y + Math.sin(d) * L / 7; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; d += (r() - 0.5) * 0.6; tips.push([x, y, d]); }
    }
    for (let i = 0; i < n; i++) {
      const [x, y, a] = tips[Math.floor(Math.pow(r(), 0.75) * tips.length)], k = i / n, px = x + (r() + r() - 1) * 42, py = y + (r() + r() - 1) * 42, up = 1 - (py - oy) / H;
      if (Math.hypot(px - cx, py - cy) > 236) continue;
      leaf(px, py, len * (0.65 + r() * 0.7), wid * (0.7 + r() * 0.6), a + Math.PI / 2 + (r() - 0.5) * 2.4, hue, sat, 9 + k * 11 + up * 7 + r() * 6);
    }
    g.restore();
  };
  cluster(0, 0, 1250, 27, 8.5, 88, 34);
  cluster(H, 0, 1100, 21, 8, 76, 36);
  { // spruce bough, seen from above
    const ox = 0, oy = H;
    for (let i = 0; i < 17; i++) {
      const t = i / 17, y = oy + H - 14 - t * (H - 50);
      for (const s of i ? [-1, 1] : [0]) {
        const L = i ? (1 - t) * 215 + 34 : H - 60, a = i ? s * (0.95 - t * 0.35) : 0, x0 = ox + H / 2;
        const ex = x0 + Math.sin(a) * L, ey = y - Math.cos(a) * L;
        g.strokeStyle = 'hsl(26,28%,19%)'; g.lineWidth = i ? 3 : 7; g.beginPath(); g.moveTo(x0, y); g.lineTo(ex, ey); g.stroke();
        const n = Math.floor(L / 2.6);
        for (let k = 0; k < n; k++) { const u = k / n, px = x0 + (ex - x0) * u, py = y + (ey - y) * u; for (const q of [-1, 1]) { const b = a + q * (0.75 + r() * 0.35), l = 15 + r() * 11; g.strokeStyle = `hsl(${98 + r() * 30},${18 + r() * 14}%,${8 + r() * 14 + t * 4}%)`; g.lineWidth = 2; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * l, py - Math.cos(b) * l); g.stroke(); } }
      }
    }
  }
  { // fern
    const ox = H, oy = H;
    for (let f = 0; f < 7; f++) {
      const a = (f - 3) * 0.36 + (r() - 0.5) * 0.1, L = 380 + r() * 80;
      for (let k = 0; k < 46; k++) {
        const t = k / 46, bend = a * (1 + t * 0.7), x = ox + H / 2 + Math.sin(bend) * L * t, y = oy + H - 6 - Math.cos(bend) * L * t * (1 - 0.18 * t), l = Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12)) * 50;
        for (const s of [-1, 1]) leaf(x, y, l + 4, 6.5, bend + s * 1.25, 92, 34, 13 + t * 12 + r() * 6);
      }
    }
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.NoColorSpace; t.flipY = false; t.anisotropy = 4;
  return t;
}

interface Buf { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }
const buf = (): Buf => ({ p: [], n: [], u: [], c: [], i: [] });
/** Species: 0 oak, 1 spruce, 2 birch. */
interface Spec { trunk: number; rad: number; tile: number }
const SPECS: Spec[] = [{ trunk: 0.52, rad: 0.031, tile: 0 }, { trunk: 0.97, rad: 0.0165, tile: 2 }, { trunk: 0.86, rad: 0.0125, tile: 1 }];

function tube(b: Buf, pts: T.Vector3[], rad: number[], sides: number, mat: number) {
  const o = b.p.length / 3, t = new T.Vector3(), n = new T.Vector3(1, 0, 0.01), bn = new T.Vector3();
  let v = 0;
  pts.forEach((p, i) => {
    t.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    n.addScaledVector(t, -n.dot(t)).normalize();
    bn.crossVectors(t, n);
    if (i) v += p.distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, x = n.x * Math.cos(a) + bn.x * Math.sin(a), y = n.y * Math.cos(a) + bn.y * Math.sin(a), z = n.z * Math.cos(a) + bn.z * Math.sin(a);
      b.p.push(p.x + x * rad[i], p.y + y * rad[i], p.z + z * rad[i]); b.n.push(x, y, z); b.u.push(j / sides, v * 4); b.c.push(0.55 + 0.45 * Math.min(1, i / 2 + (1 - p.y)), mat);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const a = o + i * (sides + 1) + j, c = a + sides + 1; b.i.push(a, a + 1, c, a + 1, c + 1, c); }
}

/** One tree in unit height. `lod` 0 is the full plant, 1 keeps the silhouette with a tenth of the cards. */
function grow(kind: number, seed: number, lod: number): T.BufferGeometry {
  const r = rng(seed * 101 + kind * 7), s = SPECS[kind], b = buf(), centre = new T.Vector3(0, kind === 1 ? 0.35 : 0.68, 0);
  const uv = (cx: number, cy: number, tile: number): [number, number] => [((tile % 2) + 0.01 + cx * 0.98) * 0.5, (Math.floor(tile / 2) + 0.01 + cy * 0.98) * 0.5];
  const card = (at: T.Vector3, q: T.Quaternion, w: number, h: number, pivot: number) => {
    const o = b.p.length / 3, inner = at.clone().sub(centre), rel = inner.length(), nv = inner.clone(); nv.y = nv.y * 0.8 + 0.12; nv.normalize();
    for (const [cx, cy] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
      const v = new T.Vector3((cx - 0.5) * w, (1 - cy - pivot) * h, 0).applyQuaternion(q).add(at), m = v.clone().sub(centre).normalize().lerp(nv, 0.55).normalize();
      b.p.push(v.x, v.y, v.z); b.n.push(m.x, m.y, m.z); b.u.push(...uv(cx, cy, s.tile));
      b.c.push(kind === 1 ? 0.42 + 0.58 * Math.min(1, len(v.x, v.z) / (0.02 + (1 - v.y) * 0.2)) : 0.34 + 0.66 * T.MathUtils.smoothstep(rel, 0.06, 0.3) * (0.75 + 0.25 * nv.y), 10 + r());
    }
    b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), e = new T.Euler();
  // trunk
  const n = lod ? 4 : 9, tp: T.Vector3[] = [], tr: number[] = [];
  let lx = 0, lz = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n; if (i) { lx += (r() - 0.5) * (kind === 1 ? 0.006 : 0.03) * (9 / n); lz += (r() - 0.5) * (kind === 1 ? 0.006 : 0.03) * (9 / n); }
    tp.push(new T.Vector3(lx, t * s.trunk - 0.015, lz)); tr.push(s.rad * (1 - t * (kind === 0 ? 0.55 : 0.88)) * (i === 0 ? 1.55 : i === 1 && !lod ? 1.08 : 1));
  }
  tube(b, tp, tr, lod ? 5 : 9, kind);
  const on = (t: number) => { const f = Math.min(n - 0.001, t * n), i = Math.floor(f); return tp[i].clone().lerp(tp[i + 1], f - i); };
  if (kind === 1) {
    const boughs = lod ? 46 : 168, X = new T.Vector3(1, 0, 0), qa = new T.Quaternion();
    for (let i = 0; i < boughs; i++) {
      const t = (i + r() * 0.9) / boughs, y = 0.1 + t * 0.87, L = (0.19 * Math.pow(1 - t, 0.78) + 0.018) * (0.72 + r() * 0.5), a = i * 2.39996 + r() * 0.7, at = on(Math.min(0.99, y / s.trunk)); at.y = y;
      // boughs leave the trunk almost level, sag, and carry a curtain of needles
      const sag = 0.5 - t * 0.95 + (r() - 0.5) * 0.35;
      q.setFromAxisAngle(up, a).multiply(qa.setFromAxisAngle(X, Math.PI / 2 + sag * 0.75));
      const w = L * (lod ? 1.25 : 0.95); card(at, q, w, L * 1.12, 0);
      const roll = q.clone().multiply(qa.setFromAxisAngle(up, 1.25 + r() * 0.5)); card(at, roll, w * 0.72, L * 1.05, 0);
    }
    q.identity(); for (let k = 0; k < 2; k++) card(new T.Vector3(tp[n].x, 0.93, tp[n].z), q.setFromAxisAngle(up, k * 1.57), 0.05, 0.085, 0);
  } else {
    const B = kind === 0 ? (lod ? 7 : 9) : lod ? 8 : 13, tips: T.Vector3[] = [];
    for (let i = 0; i < B; i++) {
      const t = kind === 0 ? 0.55 + 0.45 * (i / (B - 1)) : 0.34 + 0.62 * (i / (B - 1)), a = i * 2.4 + r() * 0.5, at = on(t), len = kind === 0 ? 0.3 * (0.8 + r() * 0.4) : 0.2 * (1.12 - t * 0.75) * (0.8 + r() * 0.4), rise = kind === 0 ? 0.35 + 0.95 * (i / B) : 0.75 + r() * 0.4;
      const d = new T.Vector3(Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise)), pts = [at.clone()], rad = [s.rad * (kind === 0 ? 0.5 : 0.34) * (1.15 - t * 0.6)], seg = lod ? 2 : 4;
      for (let k = 1; k <= seg; k++) { d.x += (r() - 0.5) * 0.4; d.z += (r() - 0.5) * 0.4; d.y += (r() - 0.35) * 0.25; d.normalize(); pts.push(pts[k - 1].clone().addScaledVector(d, len / seg)); rad.push(rad[0] * (1 - (k / seg) * 0.8)); }
      if (!lod || i % 2 === 0) tube(b, pts, rad, lod ? 3 : 5, kind);
      tips.push(pts[seg]); if (!lod) tips.push(pts[2], pts[3]);
      if (kind === 0 && !lod) for (let k = 0; k < 3; k++) { const f = pts[1 + k], g = d.clone().add(new T.Vector3(r() - 0.5, (r() - 0.4) * 0.8, r() - 0.5).multiplyScalar(1.9)).normalize(), z = f.clone().addScaledVector(g, 0.12 + r() * 0.06); tube(b, [f, z], [rad[1] * 0.45, 0.0015], 3, kind); tips.push(z); }
    }
    const cards = kind === 0 ? (lod ? 46 : 210) : lod ? 34 : 150, size = kind === 0 ? (lod ? 0.29 : 0.158) : lod ? 0.2 : 0.112;
    for (let i = 0; i < cards; i++) {
      const at = tips[i % tips.length].clone(), k = kind === 0 ? 0.115 : 0.062; at.x += (r() + r() - 1) * k; at.y += (r() + r() - 1) * k * 0.85; at.z += (r() + r() - 1) * k;
      q.setFromEuler(e.set((r() - 0.5) * 2.2 + (kind === 2 ? 2.6 : 0), r() * 6.283, (r() - 0.5) * 2.2, 'YXZ'));
      const z = size * (0.78 + r() * 0.5); card(at, q, z, z, 0.5);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('aC', new T.Float32BufferAttribute(b.c, 2)); g.setIndex(b.i);
  return g;
}

const TREE_VERT = /* glsl */ `
in vec2 aC;in vec4 iPos;in vec2 iRot;
invariant gl_Position;out vec3 vP;out vec3 vN;out vec2 vUv;out vec2 vC;out float vTint;out vec3 vL;
uniform vec4 uBand;
void main(){
  float c=cos(iRot.x),s=sin(iRot.x);mat2 R=mat2(c,s,-s,c);
  vec3 p=position*iPos.w*treeK(iPos.xz);p.xz=R*p.xz;vec3 n=normal;n.xz=R*n.xz;
  float h=position.y,leaf=step(9.,aC.y);
  #ifdef THIN
  if(leaf>.5&&fract(aC.y*7.31)>.72){gl_Position=vec4(2.,2.,2.,1.);vUv=uv;vC=aC;return;} // light gets through some of the leaves
  p.xz+=uWind.xy*uWind.z*(h*h)*iPos.w*.011; // the lean of the wind without its gusts: this shadow is kept from frame to frame
  #else
  float ph=iPos.x*.07+iPos.z*.09,g=textureLod(uNoise,iPos.xz*.004-uWind.xy*uTime*.03,0.).r;
  float sw=(g-.3)*uWind.z*(h*h)*iPos.w*.055+sin(uTime*1.3+ph)*h*h*iPos.w*.006;
  p.xz+=uWind.xy*sw;
  p+=leaf*n*sin(uTime*(2.4+g*2.)+ph+position.x*31.+position.z*27.)*iPos.w*.0022*uWind.z;
  #endif
  vP=iPos.xyz+p;vN=n;vUv=uv;vC=aC;vTint=iRot.y;vL=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;

const LEAF_TINT = /* glsl */ `vec3 leafTint(float kind,float t){vec3 a=kind<.5?vec3(.86,.84,.66):kind<1.5?vec3(.86,.88,.8):vec3(1.02,.94,.56);return a*mix(vec3(.62,.72,.66),vec3(1.2,1.02,.74),t);}`;

/** Steps the distance is sorted into, and trees of a kind that shade the surroundings of the hero. */
const BANDS = 96, SHADE = 120;
/** Trees of one shape drawn in one go; `far` casts the shadow they throw away from the hero. */
interface Lot { mesh: T.Mesh; far?: T.Mesh; pos: T.InstancedBufferAttribute; rot: T.InstancedBufferAttribute; n: number }
export class Forest {
  private readonly trees: Float32Array;
  private readonly grid = new Map<number, number[]>();
  private readonly lods: Lot[] = [];
  /** Those whose shadow falls near the hero. */
  private readonly shade: Lot[] = [];
  private readonly chunks: T.Mesh[] = [];
  private readonly band: { value: T.Vector4 };
  private last = new T.Vector3(1e9, 0, 0); private readonly lit = new T.Vector3();
  private readonly CAP = [150, 820];
  /** 1 when felled by the player or a siege; indexes the source list. */
  readonly gone: Uint8Array;

  constructor(private readonly view: View, ground: Ground) {
    const src = ground.data.trees, n = src.length / 4;
    this.trees = new Float32Array(n * 5); this.gone = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = src[i * 4], z = src[i * 4 + 1], k = src[i * 4 + 3];
      this.trees.set([x, ground.y(x, z) - 0.05, z, src[i * 4 + 2], k], i * 5);
      const c = this.cell(x, z); let a = this.grid.get(c); if (!a) this.grid.set(c, (a = [])); a.push(i);
    }
    this.band = { value: new T.Vector4(view.spec.treeNear, view.spec.treeMid, 14, 0) };
    const atlas = { value: (ATLAS ??= leafAtlas()) as T.Texture };
    Scatter.leaf = atlas.value;
    const frag = LEAF_TINT + /* glsl */ `
in vec3 vP;in vec3 vN;in vec2 vUv;in vec2 vC;in float vTint;in vec3 vL;uniform sampler2D uLeaf;uniform sampler2DArray uAlb,uNrm;uniform vec4 uBand;uniform float uKind;
void main(){
  float d=distance(vP,cameraPosition);
  float a=1.;
  #if defined(PRE)||defined(ONE)
  // depth only: settles coverage so the pass below shades each pixel once
  float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(d>uBand.y-uBand.z&&dz<(d-uBand.y+uBand.z)/uBand.z)discard;
  if(vC.y>9.){
    if(d<5.&&dz>=smoothstep(1.6,5.,d))discard; // boughs brushing the lens thin out
    a=texture(uLeaf,vUv).a*(1.+textureQueryLodX*.32);
    #ifdef A2C
    a=clamp((a-.42)/max(fwidth(a),.0001)+.5,0.,1.);if(a<.03)discard;
    #else
    if(a<.42)discard;a=1.;
    #endif
  }
  #ifdef PRE
  outColor=vec4(0.,0.,0.,a);return;
  #endif
  #endif
  vec3 n=normalize(vN),c;
  if(vC.y>9.){
    vec4 t=texture(uLeaf,vUv);
    vec3 al=t.rgb/max(t.a,.25);al*=al*leafTint(uKind,vTint)*1.35;
    float v=fract(vC.y*7.);al*=.82+.36*v;
    c=leafLight(al,n,vP,vC.x,d);
  }else{
    vec2 u=vec2(vUv.x*2.,vUv.y*1.6);vec4 t=texture(uAlb,vec3(u,6.)),m=texture(uNrm,vec3(u,6.));
    vec3 al=t.rgb*t.rgb;
    if(uKind>1.5){float b=texture(uNoise,vec2(vUv.x*.35,vUv.y*2.2)).g;al=mix(vec3(.5,.48,.43),vec3(.05,.045,.04),smoothstep(.56,.66,b))*(.6+.6*t.a);}
    else if(uKind>.5)al*=vec3(1.05,.86,.74);
    al=mix(al,vec3(.05,.075,.02),smoothstep(.1,.0,vL.y)*.6*t.a);
    vec3 gu,gv;tangents(n,vP,u,gu,gv);m.xy=m.xy*2.-1.;
    vec3 p=normalize(n+(normalize(gu+1e-7)*m.x+normalize(gv+1e-7)*m.y)*1.1);
    c=light(al,p,vP,.85,0.,vC.x*m.w,0.,shadowAt(vP,n));
  }
  outColor=vec4(applyFog(c,vP),a);
}`.replace('textureQueryLodX', 'max(0.,log2(max(length(dFdx(vUv)),length(dFdy(vUv)))*1024.))');
    for (let kind = 0; kind < 3; kind++) {
      const uni = { uLeaf: atlas, uAlb: U.uAlb, uNrm: U.uNrm, uBand: this.band, uKind: { value: kind } };
      const mat = material({ side: T.DoubleSide, vert: TREE_VERT, frag, uniforms: uni, depthFunc: T.EqualDepth, depthWrite: false });
      const pre = material({ side: T.DoubleSide, vert: TREE_VERT, frag, uniforms: uni, defines: { PRE: 1 }, cover: true, colorWrite: false });
      const dep = depthMaterial({ vert: TREE_VERT, uniforms: uni, defines: { THIN: 1 }, frag: 'in vec2 vUv;in vec2 vC;uniform sampler2D uLeaf;void main(){if(vC.y>9.&&textureLod(uLeaf,vUv,1.5).a<.4)discard;}' });
      for (let v = 0; v < 2; v++) for (let lod = 0; lod < 2; lod++) {
        const id = `${kind}${v}${lod}`, g0 = GROWN.get(id) ?? grow(kind, 3 + v * 5, lod), g = new T.InstancedBufferGeometry(); g.index = g0.index; Object.assign(g.attributes, g0.attributes); GROWN.set(id, g0);
        const pos = new T.InstancedBufferAttribute(new Float32Array(this.CAP[lod] * 4), 4), rot = new T.InstancedBufferAttribute(new Float32Array(this.CAP[lod] * 2), 2);
        pos.setUsage(T.DynamicDrawUsage); rot.setUsage(T.DynamicDrawUsage); g.setAttribute('iPos', pos); g.setAttribute('iRot', rot); g.instanceCount = 0;
        const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 15;
        const first = new T.Mesh(g, pre); first.frustumCulled = false; first.renderOrder = lod ? 14 : 12; mesh.add(first); // hidden along with its parent
        view.scene.add(mesh);
        this.lods[(kind * 2 + v) * 2 + lod] = { mesh, pos, rot, n: 0 };
        if (lod) { // every shadow is that of the light tree
          for (const k of [0, 1]) { const l = this.lods[(kind * 2 + v) * 2 + k], far = new T.InstancedBufferGeometry(); far.instanceCount = 0; far.index = g0.index; Object.assign(far.attributes, g0.attributes); far.setAttribute('iPos', l.pos); far.setAttribute('iRot', l.rot); l.far = new T.Mesh(far, dep); view.root(l.far, true); }
          const sg = new T.InstancedBufferGeometry(), sp = new T.InstancedBufferAttribute(new Float32Array(SHADE * 4), 4), sr = new T.InstancedBufferAttribute(new Float32Array(SHADE * 2), 2); sg.index = g0.index; Object.assign(sg.attributes, g0.attributes); sp.setUsage(T.DynamicDrawUsage); sr.setUsage(T.DynamicDrawUsage); sg.setAttribute('iPos', sp); sg.setAttribute('iRot', sr); sg.instanceCount = 0;
          const sm = new T.Mesh(sg, dep); view.root(sm, false); this.shade[kind * 2 + v] = { mesh: sm, pos: sp, rot: sr, n: 0 };
        }
      }
    }
    this.impostors(atlas);
  }
  private cell(x: number, z: number) { return (Math.floor((x + HALF) / 32) << 8) | Math.floor((z + HALF) / 32); }

  /** Far trees: eight baked views per variant, lit live with rounded normals. */
  private impostors(atlas: T.IUniform) {
    const W = 128, H = 176, rt = new T.WebGLRenderTarget(W * 8, H * 6, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, type: T.UnsignedByteType });
    const sc = new T.Scene(), cam = new T.OrthographicCamera(-0.375, 0.375, 1.02, -0.012, -3, 3), gl = this.view.gl;
    const mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...U, uLeaf: atlas, uKind: { value: 0 } },
      vertexShader: COMMON + 'in vec2 aC;out vec2 vUv;out vec2 vC;out vec3 vL;void main(){vUv=uv;vC=aC;vL=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: COMMON + LEAF_TINT + 'in vec2 vUv;in vec2 vC;in vec3 vL;uniform sampler2D uLeaf;uniform float uKind;out vec4 o;void main(){vec3 c;if(vC.y>9.){vec4 t=texture(uLeaf,vUv);if(t.a<.4)discard;c=t.rgb/max(t.a,.25);c*=c*leafTint(uKind,.5)*1.35;}else c=uKind>1.5?vec3(.4,.38,.34):vec3(.09,.07,.05);o=vec4(sqrt(c*(.3+.7*vC.x)),1.);}' });
    if (!this.trees.length) { const m = new T.Mesh(this.bare(this.lods[0].mesh.geometry), mat); sc.add(m); this.view.later.push([sc, cam]); } else {
    gl.setRenderTarget(rt); gl.setClearColor(0x1c2410, 0); gl.clear(true, true, false); rt.scissorTest = true;
    for (let k = 0; k < 6; k++) {
      const m = new T.Mesh(this.bare(this.lods[k * 2].mesh.geometry), mat); m.frustumCulled = false; sc.add(m); mat.uniforms.uKind.value = k >> 1; mat.uniformsNeedUpdate = true;
      for (let a = 0; a < 8; a++) {
        rt.viewport.set(a * W, k * H, W, H); rt.scissor.copy(rt.viewport); rt.texture.generateMipmaps = k === 5 && a === 7;
        const t = (a / 8) * Math.PI * 2; cam.position.set(Math.sin(t), 0, Math.cos(t)); cam.lookAt(0, 0, 0); gl.setRenderTarget(rt); gl.render(sc, cam);
      }
      sc.remove(m);
    }
    gl.setRenderTarget(null); }

    const mt = material({ side: T.DoubleSide, uniforms: { uImp: { value: rt.texture }, uBand: this.band }, cover: true,
      vert: /* glsl */ `in vec4 iPos;in vec2 iRot;uniform vec4 uBand;out vec3 vP;out vec2 vUv;out vec3 vR;out vec3 vF;out float vTint;out float vH;
void main(){
  vec3 to=cameraPosition-iPos.xyz;float d=length(to);
  if(d<uBand.y-uBand.z-14.){gl_Position=vec4(0.,0.,-2.,1.);return;}
  vec3 f=normalize(vec3(to.x,0.,to.z)),r=vec3(f.z,0.,-f.x);
  float a=atan(f.x,f.z)+iRot.x;float s=mod(floor(a/(PI*2.)*8.+.5),8.);
  float k=floor(iRot.y);vTint=fract(iRot.y);
  vUv=vec2((s+position.x+.5)/8.,(k+(position.y+.012)/1.032)/6.);
  float tilt=clamp(to.y/d,0.,.8);vec3 up=normalize(vec3(0.,1.,0.)-f*tilt*.55);
  vP=iPos.xyz+(r*position.x*.75+up*position.y)*iPos.w*treeK(iPos.xz);vR=r;vF=f;vH=position.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`,
      frag: /* glsl */ `in vec3 vP;in vec2 vUv;in vec3 vR;in vec3 vF;in float vTint;in float vH;uniform sampler2D uImp;uniform vec4 uBand;
void main(){
  float d=distance(vP,cameraPosition);
  float dz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(dz>(d-uBand.y+uBand.z)/uBand.z)discard;
  vec4 t=texture(uImp,vUv);float lod=max(0.,log2(length(dFdx(vUv))*1024.));float a=t.a*(1.+lod*.42);
  #ifdef A2C
  a=clamp((a-.4)/max(fwidth(a),.0001)+.5,0.,1.);if(a<.04)discard;
  #else
  if(a<.42)discard;a=1.;
  #endif
  vec3 al=t.rgb/max(t.a,.2);al*=al*mix(vec3(.8,.87,.85),vec3(1.2,1.1,.85),vTint);
  float x=fract(vUv.x*8.)*2.-1.;
  vec3 n=normalize(vR*x*1.1+vec3(0.,vH*1.3-.35,0.)+vF*.62);
  float sh=farSun(vP)*cloudShade(vP.xz)*mix(.4,1.,smoothstep(.1,.75,vH));
  float nl=sat((dot(n,uSunDir)+.42)/1.42);vec3 V=normalize(cameraPosition-vP);
  vec3 c=al*(uSunCol*sh*(nl+pow(sat(dot(-V,uSunDir)),4.)*.5)+mix(uBounce,uAmbient,n.y*.5+.5)*mix(.5,1.,vH));
  outColor=vec4(applyFog(c,vP),a);
}` });
    const per = 224, cells = Math.ceil(SIZE / per), lists: number[][] = Array.from({ length: cells * cells }, () => []);
    for (let i = 0; i < this.trees.length / 5; i++) lists[Math.floor((this.trees[i * 5 + 2] + HALF) / per) * cells + Math.floor((this.trees[i * 5] + HALF) / per)].push(i);
    const quad = new T.PlaneGeometry(1, 1); quad.translate(0, 0.5, 0);
    for (const l of lists) {
      if (!l.length) continue;
      const g = new T.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
      const p = new Float32Array(l.length * 4), r = new Float32Array(l.length * 2), box = new T.Box3();
      l.forEach((i, j) => { const o = i * 5, t = this.trees, kind = Math.floor(t[o + 4]), rot = (t[o + 4] % 1) * 6.283; p.set([t[o], t[o + 1], t[o + 2], t[o + 3]], j * 4); r.set([rot, kind * 2 + (i & 1) + ((i * 0.618) % 1) * 0.98], j * 2); box.expandByPoint(new T.Vector3(t[o], t[o + 1], t[o + 2])); box.expandByPoint(new T.Vector3(t[o], t[o + 1] + t[o + 3], t[o + 2])); });
      g.setAttribute('iPos', new T.InstancedBufferAttribute(p, 4)); g.setAttribute('iRot', new T.InstancedBufferAttribute(r, 2)); g.instanceCount = l.length;
      g.boundingSphere = box.getBoundingSphere(new T.Sphere()); g.boundingSphere.radius += 10;
      const m = new T.Mesh(g, mt); m.renderOrder = 24; this.chunks.push(m); this.view.scene.add(m);
    }
  }
  private bare(g: T.BufferGeometry) { const b = new T.BufferGeometry(); b.index = g.index; for (const k of ['position', 'normal', 'uv', 'aC']) b.setAttribute(k, g.attributes[k]); return b; }

  /** Trees in range, sorted by distance into bands. */ private readonly found = new Int32Array(4096); private readonly bin = new Uint8Array(4096); private readonly order = new Int32Array(4096); private readonly count = new Int32Array(BANDS + 1);
  /** Trunks near a point, for collisions. */
  near(x: number, z: number, r: number, f: (tx: number, tz: number, rad: number, i: number) => void) {
    const a = Math.floor((x - r + HALF) / 32), b = Math.floor((x + r + HALF) / 32), c = Math.floor((z - r + HALF) / 32), d = Math.floor((z + r + HALF) / 32);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const k of this.grid.get((i << 8) | j) ?? []) {
      if (this.gone[k]) continue;
      const o = k * 5, dx = this.trees[o] - x, dz = this.trees[o + 2] - z;
      if (dx * dx + dz * dz < r * r) f(this.trees[o], this.trees[o + 2], this.trees[o + 3] * (this.trees[o + 4] < 1 ? 0.034 : 0.021) + 0.06, k);
    }
  }

  update(cam: T.PerspectiveCamera) {
    const s = this.view.spec; this.band.value.set(s.treeNear, s.treeMid, s.treeMid * 0.13, 0);
    if (cam.position.distanceTo(this.last) < 2.2 && this.lit.distanceToSquared(U.uSunDir.value) < 4e-4) return;
    this.last.copy(cam.position); this.lit.copy(U.uSunDir.value);
    for (const l of this.lods) l.n = 0;
    for (const l of this.shade) l.n = 0;
    const sun = U.uSunDir.value, f = U.uFocus.value, flat = Math.max(1e-3, len(sun.x, sun.z)), lie = flat / Math.max(0.08, sun.y);
    const R = s.treeMid + 4, x = cam.position.x, z = cam.position.z, y = cam.position.y, a = Math.floor((x - R + HALF) / 32), b = Math.floor((x + R + HALF) / 32), c = Math.floor((z - R + HALF) / 32), d = Math.floor((z + R + HALF) / 32), t = this.trees, C = this.count.fill(0), I = this.found, B = this.bin; let n = 0;
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) {
      const cell = this.grid.get((i << 8) | j); if (cell) for (let e = 0; e < cell.length && n < I.length; e++) {
      const k = cell[e]; if (this.gone[k]) continue;
      const o = k * 5, q = len3(t[o] - x, t[o + 1] - y, t[o + 2] - z);
      if (q <= R) { const c = Math.min(BANDS - 1, Math.floor((q / R) * BANDS)); I[n] = k; B[n++] = c; C[c + 1]++; }
    } }
    // front to back, so hidden leaves are rejected before they are shaded
    for (let i = 0; i < BANDS; i++) C[i + 1] += C[i]; const O = this.order; for (let i = 0; i < n; i++) O[C[B[i]]++] = I[i];
    for (let i = 0; i < n; i++) {
      const k = O[i], o = k * 5, q = len3(t[o] - x, t[o + 1] - y, t[o + 2] - z), kind = Math.floor(t[o + 4]); let lod = q < s.treeNear ? 0 : 1, l = this.lods[(kind * 2 + (k & 1)) * 2 + lod];
      if (l.n >= this.CAP[lod]) { lod = 1; l = this.lods[(kind * 2 + (k & 1)) * 2 + 1]; if (l.n >= this.CAP[1]) continue; }
      l.pos.setXYZW(l.n, t[o], t[o + 1], t[o + 2], t[o + 3]); l.rot.setXY(l.n++, (t[o + 4] % 1) * 6.283, (k * 0.618) % 1);
      // seen from the sun: beside the hero, and near enough for the crown to reach
      const w = t[o + 3], vx = t[o] - f.x, vy = t[o + 1] + w * 0.5 - f.y, vz = t[o + 2] - f.z, up = vx * sun.x + vy * sun.y + vz * sun.z, g = this.shade[kind * 2 + (k & 1)];
      if (up < -40 || g.n >= SHADE || (vx * sun.x + vz * sun.z) / flat - 42 > w * lie || len3(vx - sun.x * up, vy - sun.y * up, vz - sun.z * up) > 40 + w * 0.22) continue;
      g.pos.setXYZW(g.n, t[o], t[o + 1], t[o + 2], w); g.rot.setXY(g.n++, (t[o + 4] % 1) * 6.283, (k * 0.618) % 1);
    }
    for (const l of this.shade) this.upload(l);
    for (const l of this.lods) this.upload(l);
  }
  private upload(l: Lot) {
    (l.mesh.geometry as T.InstancedBufferGeometry).instanceCount = l.n; l.mesh.visible = l.n > 0;
    if (l.far) { (l.far.geometry as T.InstancedBufferGeometry).instanceCount = l.n; l.far.visible = l.n > 0; }
    l.pos.clearUpdateRanges(); l.pos.addUpdateRange(0, l.n * 4); l.pos.needsUpdate = true; l.rot.clearUpdateRanges(); l.rot.addUpdateRange(0, l.n * 2); l.rot.needsUpdate = true;
  }
}

/** Boulders and ferns: static scatter gathered around the viewer. */
export class Scatter {
  private readonly rock: { geo: T.InstancedBufferGeometry; pos: T.InstancedBufferAttribute }[] = [];
  private readonly fern: { geo: T.InstancedBufferGeometry; pos: T.InstancedBufferAttribute };
  private last = new T.Vector3(1e9, 0, 0);
  readonly rocks: Float32Array;
  constructor(view: View, private readonly ground: Ground) {
    const src = ground.data.rocks, n = src.length / 4; this.rocks = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) { const x = src[i * 4], z = src[i * 4 + 1], r = src[i * 4 + 2]; this.rocks.set([x, ground.y(x, z) - r * 0.18, z, r, src[i * 4 + 3]], i * 5); }
    const vert = /* glsl */ `in vec4 iPos;in float iRot;out vec3 vP;out vec3 vN;out vec3 vQ;out float vS;flat out float vG;void main(){vG=iPos.w<.62?0.:iRot>5.2?2.:1.;float c=cos(iRot),s=sin(iRot);mat2 R=mat2(c,s,-s,c);vec3 p=position;vQ=p*iPos.w+iPos.xyz*.37;p.xz=R*p.xz;vec3 n=normal;n.xz=R*n.xz;vN=n;vS=iPos.w;vP=iPos.xyz+p*iPos.w*vec3(1.,.72,1.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const mat = material({ vert, uniforms: { uAlb: U.uAlb, uNrm: U.uNrm }, frag: /* glsl */ `in vec3 vP;in vec3 vN;in vec3 vQ;in float vS;flat in float vG;uniform sampler2DArray uAlb,uNrm;void main(){
      vec3 n=normalize(vN),b=pow(abs(n),vec3(4.));b/=b.x+b.y+b.z;vec3 q=vQ*.42;vec2 u=b.x>max(b.y,b.z)?q.zy:b.y>b.z?q.xz:q.xy;
      vec4 t=texture(uAlb,vec3(u,2.)),m=texture(uNrm,vec3(u,2.));m.xy=m.xy*2.-1.;vec3 p=normalize(n+(b.x>max(b.y,b.z)?vec3(0.,m.y,m.x):b.y>b.z?vec3(m.x,0.,m.y):vec3(m.xy,0.))*1.2);
      vec3 c=t.rgb*t.rgb*vec3(.82,.8,.76);float moss=smoothstep(.45,.85,p.y+(texture(uNoise,vP.xz*.21).r-.5)*.9)*smoothstep(180.,90.,vP.y)*smoothstep(1.5,5.,vP.y);c=mix(c,vec3(.06,.085,.022)*(.5+t.a),moss*.85);
      // big stones carry ore: rust seams in most, gold in the rest
      float metal=0.,rough=m.z;if(vG>.5){vec3 h=vQ*.31;float a=texture(uNoise,h.xy+h.z*.7).r,e=texture(uNoise,h.zy*2.3+h.x).g,v=smoothstep(vG>1.5?.055:.04,.0,abs(a-.5))*smoothstep(.3,.55,e);if(vG>1.5){c=mix(c,vec3(1.,.56,.1),v*.95);metal=v;rough=mix(rough,.3,v);}else c=mix(c,vec3(.24,.075,.025),v*.75);}
      float g=smoothstep(-.02,.45*vS+.1,vP.y-groundH(vP.xz));outColor=vec4(applyFog(light(c,p,vP,rough,metal,m.w*mix(.4,1.,g),0.,shadowAt(vP,n)),vP),1.);}` });
    const dep = depthMaterial({ vert });
    for (const det of [9, 3]) {
      const ico = new T.IcosahedronGeometry(1, det); ico.deleteAttribute('uv'); ico.deleteAttribute('normal'); const g0 = mergeVertices(ico, 1e-4), p = g0.attributes.position as T.BufferAttribute, r = rng(8), k = Array.from({ length: 9 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, 0.62 + r() * 0.3]);
      for (let i = 0; i < p.count; i++) { // chiselled facets
        const v = new T.Vector3().fromBufferAttribute(p, i); let d = 1; for (const [a, b, c, w] of k) { const l = len3(a, b, c), q = (v.x * a + v.y * b + v.z * c) / l; if (q > w) d = Math.min(d, w / q); }
        d *= 1 + 0.07 * Math.sin(v.x * 7 + 1) * Math.sin(v.y * 6) * Math.sin(v.z * 8 + 2) + 0.03 * Math.sin(v.x * 17 + v.y * 13) * Math.sin(v.z * 19); p.setXYZ(i, v.x * d * 1.15, v.y * d, v.z * d * 0.95);
      }
      g0.computeVertexNormals();
      const geo = new T.InstancedBufferGeometry(); geo.setAttribute('position', p); geo.setAttribute('normal', g0.attributes.normal); geo.setIndex(g0.index);
      const pos = new T.InstancedBufferAttribute(new Float32Array(500 * 4), 4), rot = new T.InstancedBufferAttribute(new Float32Array(500), 1); geo.setAttribute('iPos', pos); geo.setAttribute('iRot', rot); geo.instanceCount = 0;
      const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 13; view.cast(m, dep, det === 3); view.scene.add(m); this.rock.push({ geo, pos });
    }
    // ferns and bushes: three crossed cards each
    const p: number[] = [], u: number[] = [], ix: number[] = [];
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2, o = p.length / 3, c = Math.cos(a), s = Math.sin(a); for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { p.push(c * x + s * y * 0.55, y * 0.72 - y * y * 0.1, -s * x + c * y * 0.55); u.push(0.505 + (x + 0.5) * 0.49, 0.995 - y * 0.49); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const geo = new T.InstancedBufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); geo.setIndex(ix);
    const pos = new T.InstancedBufferAttribute(new Float32Array(420 * 4), 4), rot = new T.InstancedBufferAttribute(new Float32Array(420), 1); geo.setAttribute('iPos', pos); geo.setAttribute('iRot', rot); geo.instanceCount = 0;
    const fm = new T.Mesh(geo, material({ side: T.DoubleSide, cover: true, uniforms: { uLeaf: { value: Scatter.leaf } }, vert: /* glsl */ `in vec4 iPos;in float iRot;out vec3 vP;out vec2 vUv;out float vH;void main(){float c=cos(iRot),s=sin(iRot);vec3 p=position;p.xz=mat2(c,s,-s,c)*p.xz;float d=distance(iPos.xyz,cameraPosition);p*=iPos.w*smoothstep(46.,36.,d);p.xz+=uWind.xy*sin(uTime*2.+iPos.x+p.x*2.)*.05*position.y;vP=iPos.xyz+p;vUv=uv;vH=position.y;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`, frag: /* glsl */ `in vec3 vP;in vec2 vUv;in float vH;uniform sampler2D uLeaf;void main(){vec4 t=texture(uLeaf,vUv);float a=t.a;
      #ifdef A2C
      a=clamp((a-.4)/max(fwidth(a),.0001)+.5,0.,1.);if(a<.04)discard;
      #else
      if(a<.4)discard;a=1.;
      #endif
      vec3 c=t.rgb/max(t.a,.25);c*=c*1.25;outColor=vec4(applyFog(light(c,normalize(vec3(0.,1.,0.)+vec3(vUv.x-.75,0.,0.)),vP,.7,0.,.35+.65*vH,1.,shadowAt(vP,vec3(0.,1.,0.))),vP),a);}` }));
    fm.frustumCulled = false; fm.renderOrder = 11; view.scene.add(fm); this.fern = { geo, pos };
  }
  static leaf: T.Texture | null = null;
  update(cam: T.PerspectiveCamera) {
    if (cam.position.distanceTo(this.last) < 4) return;
    this.last.copy(cam.position);
    const n = [0, 0], r = this.rocks, { x, y, z } = cam.position;
    for (let i = 0; i < r.length; i += 5) {
      const d = len3(r[i] - x, r[i + 1] - y, r[i + 2] - z) / Math.max(0.7, r[i + 3]); if (d > 340) continue;
      const l = d < 38 ? 0 : 1; if (n[l] >= 500) continue;
      this.rock[l].pos.setXYZW(n[l], r[i], r[i + 1], r[i + 2], r[i + 3]); (this.rock[l].geo.attributes.iRot as T.InstancedBufferAttribute).setX(n[l]++, r[i + 4]);
    }
    this.rock.forEach((q, l) => { q.geo.instanceCount = n[l]; q.pos.needsUpdate = true; q.geo.attributes.iRot.needsUpdate = true; });
    let k = 0; const C = 2.6, R = 17, cx = Math.floor(x / C), cz = Math.floor(z / C);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const a = cx + i, b = cz + j; let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0;
      const u = (h & 1023) / 1023, v = ((h >>> 10) & 1023) / 1023, w = ((h >>> 20) & 1023) / 1023, px = (a + u) * C, pz = (b + v) * C, f = this.ground.forest(px, pz);
      if (w > f * 0.42 + 0.004 || k >= 420) continue; const gy = this.ground.y(px, pz); if (gy < 3.5 || this.ground.road(px, pz) > 0.1 || this.ground.yard(px, pz) > 0.2) continue;
      this.fern.pos.setXYZW(k, px, gy - 0.03, pz, 0.5 + u * 0.75); (this.fern.geo.attributes.iRot as T.InstancedBufferAttribute).setX(k++, v * 6.28);
    }
    this.fern.geo.instanceCount = k; this.fern.pos.needsUpdate = true; this.fern.geo.attributes.iRot.needsUpdate = true;
  }
}
