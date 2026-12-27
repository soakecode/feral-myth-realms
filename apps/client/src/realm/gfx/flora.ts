import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, SIZE } from '../world/layout.js';
import type { Ground } from '../world/ground.js';
import { rng } from '../world/gen.js';
import { COMMON, depthMaterial, EACH, material, U } from './glsl.js';
import type { View } from './view.js';
import { len, len3 } from '../world/metric.js';
import { LEAF } from './plants.js';

const GROWN = new Map<string, T.BufferGeometry>();

interface Buf { p: number[]; n: number[]; u: number[]; c: number[]; v: number[]; i: number[] }
const buf = (): Buf => ({ p: [], n: [], u: [], c: [], v: [], i: [] });
/** Species: 0 oak, 1 spruce, 2 birch. */
interface Spec { trunk: number; rad: number; tiles: number[] }
const SPECS: Spec[] = [{ trunk: 0.52, rad: 0.031, tiles: [LEAF.oak, LEAF.bough] }, { trunk: 0.97, rad: 0.0165, tiles: [LEAF.spruce] }, { trunk: 0.86, rad: 0.0125, tiles: [LEAF.birch] }];

/** Radius of a trunk at chest height, in metres: what bodies, arrows and the lens meet. */
export const trunkOf = (kind: number, height: number) => SPECS[kind].rad * height * 1.03 + 0.02;

/** `swell` widens it here and there: buttress roots and knots. */
function tube(b: Buf, pts: T.Vector3[], rad: number[], sides: number, mat: number, swell?: (p: T.Vector3, a: number) => number) {
  const o = b.p.length / 3, t = new T.Vector3(), n = new T.Vector3(1, 0, 0.01), bn = new T.Vector3();
  let v = 0;
  pts.forEach((p, i) => {
    t.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    n.addScaledVector(t, -n.dot(t)).normalize();
    bn.crossVectors(t, n);
    if (i) v += p.distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, x = n.x * Math.cos(a) + bn.x * Math.sin(a), y = n.y * Math.cos(a) + bn.y * Math.sin(a), z = n.z * Math.cos(a) + bn.z * Math.sin(a);
      const k = rad[i] * (swell ? swell(p, a) : 1); let nx = x, ny = y, nz = z;
      if (swell) { // the slope of the swelling, across and along
        const e = 0.12, da = (swell(p, a + e) - swell(p, a - e)) / (2 * e), q = p.y; p.y = q + 0.003; const up = swell(p, a); p.y = q; const dy = ((up - swell(p, a)) * rad[i]) / 0.003, sx = -n.x * Math.sin(a) + bn.x * Math.cos(a), sy = -n.y * Math.sin(a) + bn.y * Math.cos(a), sz = -n.z * Math.sin(a) + bn.z * Math.cos(a), g = da / swell(p, a);
        nx -= sx * g + t.x * dy; ny -= sy * g + t.y * dy; nz -= sz * g + t.z * dy; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      }
      b.p.push(p.x + x * k, p.y + y * k, p.z + z * k); b.n.push(nx, ny, nz); b.u.push(j / sides, v); b.c.push(swell ? 0.42 + 0.58 * Math.min(1, p.y / 0.05 + 0.1) : 0.8, mat + (swell ? 0 : 0.5)); b.v.push(p.x, p.y, p.z);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const a = o + i * (sides + 1) + j, c = a + sides + 1; b.i.push(a, a + 1, c, a + 1, c + 1, c); }
}

/** One tree in unit height. `lod` 0 is the full plant, 1 keeps the silhouette with a tenth of the cards. */
function grow(kind: number, seed: number, lod: number): T.BufferGeometry {
  const r = rng(seed * 101 + kind * 7), s = SPECS[kind], b = buf(), centre = new T.Vector3(0, kind === 1 ? 0.35 : 0.68, 0);
  const uv = (cx: number, cy: number, tile: number): [number, number] => [((tile % 4) + 0.01 + cx * 0.98) * 0.25, (Math.floor(tile / 4) + 0.01 + cy * 0.98) * 0.25];
  const card = (at: T.Vector3, q: T.Quaternion, w: number, h: number, pivot: number) => {
    const o = b.p.length / 3, dice = 10 + r(), tile = s.tiles[o % 8 ? 0 : s.tiles.length - 1], inner = at.clone().sub(centre), rel = inner.length(), nv = inner.clone(); nv.y = nv.y * 0.8 + (kind === 1 ? 0.45 : 0.12); nv.normalize();
    for (const [cx, cy] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
      const v = new T.Vector3((cx - 0.5) * w, (1 - cy - pivot) * h, 0).applyQuaternion(q).add(at), m = v.clone().sub(centre).normalize().lerp(nv, kind === 1 ? 0.8 : 0.55).normalize();
      b.p.push(v.x, v.y, v.z); b.n.push(m.x, m.y, m.z); b.u.push(...uv(cx, cy, tile)); b.v.push(at.x, at.y, at.z);
      b.c.push(kind === 1 ? 0.42 + 0.58 * Math.min(1, len(v.x, v.z) / (0.02 + (1 - v.y) * 0.2)) : 0.34 + 0.66 * T.MathUtils.smoothstep(rel, 0.06, 0.3) * (0.75 + 0.25 * nv.y), dice);
    }
    b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), e = new T.Euler();
  // trunk: plumb as high as a rider reaches, then it wanders after the light; buttress roots hold the foot
  const ring = lod ? [-0.015, 0.03, 0.2, 0.55, 1] : [-0.02, 0.002, 0.012, 0.026, 0.048, 0.085, 0.14, 0.22, 0.32, 0.44, 0.58, 0.72, 0.86, 1], n = ring.length - 1, tp: T.Vector3[] = [], tr: number[] = [], roots = kind === 0 ? 6 : 5, ph = Array.from({ length: roots }, (_, i) => ((i + (r() - 0.5) * 0.5) / roots) * Math.PI * 2), big = ph.map(() => 0.35 + r() * 0.65);
  const drift = (y: number, a: number, f: number) => T.MathUtils.smoothstep(y, 0.16, 0.5) * (kind === 1 ? 0.012 : 0.05) * Math.sin(y * f + a), da = r() * 6.28, dc = r() * 6.28;
  ring.forEach((t) => { const y = t <= 0.03 ? t : t * s.trunk; tp.push(new T.Vector3(drift(y, da, 7) - drift(0, da, 7), y, drift(y, dc, 9) - drift(0, dc, 9))); tr.push(s.rad * (1 - Math.max(0, t) * (kind === 0 ? 0.55 : 0.88))); });
  const flare = kind === 0 ? 1.15 : 0.8;
  tube(b, tp, tr, lod ? 6 : 14, kind, (p, a) => { const y = Math.max(0, p.y); let k = 0; if (!lod || y < 0.01) for (let i = 0; i < roots; i++) { const d = Math.abs(T.MathUtils.euclideanModulo(a - ph[i] + Math.PI, Math.PI * 2) - Math.PI); k += big[i] * Math.exp(-(d * d) / 0.09); } return 1 + 0.18 * Math.exp(-y / 0.03) + flare * k * Math.exp(-y / 0.0135) + (lod ? 0 : 0.035 * Math.sin(a * 3 + y * 41 + da) + 0.03 * Math.sin(a * 5 - y * 67 + dc)); });
  const on = (t: number) => { const y = t * s.trunk; let i = 0; while (i < n - 1 && tp[i + 1].y < y) i++; return tp[i].clone().lerp(tp[i + 1], T.MathUtils.clamp((y - tp[i].y) / (tp[i + 1].y - tp[i].y), 0, 1)); };
  if (kind === 1) {
    const boughs = lod ? 74 : 190, X = new T.Vector3(1, 0, 0), qa = new T.Quaternion();
    for (let i = 0; i < boughs; i++) {
      const t = (i + r() * 0.9) / boughs, y = 0.15 + t * 0.82, L = (0.19 * Math.pow(1 - t, 0.78) + 0.018) * (0.72 + r() * 0.5), a = i * 2.39996 + r() * 0.7, at = on(Math.min(0.99, y / s.trunk)); at.y = y;
      // boughs leave the trunk almost level, sag, and carry a curtain of needles
      const sag = 0.5 - t * 0.95 + (r() - 0.5) * 0.35;
      q.setFromAxisAngle(up, a).multiply(qa.setFromAxisAngle(X, Math.PI / 2 + sag * 0.75));
      const w = L * (lod ? 1.05 : 0.88); card(at, q, w, L * 1.12, 0);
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
    const cards = kind === 0 ? (lod ? 58 : 150) : lod ? 40 : 112, size = kind === 0 ? (lod ? 0.225 : 0.15) : lod ? 0.158 : 0.106;
    for (let i = 0; i < cards; i++) {
      const at = tips[i % tips.length].clone(), k = kind === 0 ? 0.115 : 0.062; at.x += (r() + r() - 1) * k; at.y += (r() + r() - 1) * k * 0.85; at.z += (r() + r() - 1) * k;
      q.setFromEuler(e.set((r() - 0.5) * 2.2 + (kind === 2 ? 2.6 : 0), r() * 6.283, (r() - 0.5) * 2.2, 'YXZ'));
      const z = size * (0.78 + r() * 0.5); card(at, q, z, z, 0.5);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('aC', new T.Float32BufferAttribute(b.c, 2)); g.setAttribute('aPiv', new T.Float32BufferAttribute(b.v, 3)); g.setIndex(b.i);
  return g;
}

const TREE_VERT = /* glsl */ `
in vec2 aC;in vec3 aPiv;in vec4 iPos;in vec2 iRot;
invariant gl_Position;out vec3 vP;out vec3 vN;out vec2 vUv;out vec2 vC;out float vTint;out vec3 vL;
uniform vec4 uBand;uniform float uKind;
void main(){
  float c=cos(iRot.x),s=sin(iRot.x);mat2 R=mat2(c,s,-s,c);
  vec3 p=position*iPos.w*treeK(iPos.xz);p.xz=R*p.xz;vec3 n=normal;n.xz=R*n.xz;
  float h=position.y,leaf=step(9.,aC.y);vUv=uv;
  if(leaf>.5&&uKind!=1.){ // sprays turn to whoever looks, each a little askew: none is seen on edge
    vec3 o=aPiv*iPos.w*treeK(iPos.xz);o.xz=R*o.xz;vec3 z=normalize(normalize(cameraPosition-iPos.xyz-o)+(fract(aC.y*vec3(17.3,53.1,29.7))-.5)*1.3),x=normalize(vec3(z.z,0.,-z.x)+vec3(1e-4,0.,0.)),y=cross(z,x);
    vec2 k=fract(uv*4.)-.5;float a=fract(aC.y*91.7)*6.283,q=distance(p,o)*1.443;k=mat2(cos(a),sin(a),-sin(a),cos(a))*k;p=o+(x*k.x+y*k.y)*q;
  }
  // bark at its true size: a whole number of tiles around the trunk, one around a branch
  if(leaf<.5)vUv=vec2(uv.x*(fract(aC.y)>.25?1.:max(1.,floor(iPos.w*(uKind<.5?.031:uKind<1.5?.0165:.0125)*6.6+.5)))+iRot.y*3.7,uv.y*iPos.w*.85+iRot.y*9.3);
  #ifdef THIN
  if(leaf>.5&&fract(aC.y*7.31)>.72){gl_Position=vec4(2.,2.,2.,1.);vC=aC;return;} // light gets through some of the leaves
  p.xz+=uWind.xy*uWind.z*(h*h)*iPos.w*.011; // the lean of the wind without its gusts: this shadow is kept from frame to frame
  #else
  float ph=iPos.x*.07+iPos.z*.09,g=textureLod(uNoise,iPos.xz*.004-uWind.xy*uTime*.03,0.).r;
  float sw=(g-.3)*uWind.z*(h*h)*iPos.w*.055+sin(uTime*1.3+ph)*h*h*iPos.w*.006;
  p.xz+=uWind.xy*sw;
  p+=leaf*n*sin(uTime*(2.4+g*2.)+ph+position.x*31.+position.z*27.)*iPos.w*.0022*uWind.z;
  if(leaf>.5){ // a spray draws back from the lens, and from whoever the lens is following
    vec3 o=aPiv*iPos.w*treeK(iPos.xz);o.xz=R*o.xz+uWind.xy*sw;vec3 e=cameraPosition-iPos.xyz;float q=distance(o,e),l=distance(p,o)*1.05;
    if(q<16.){if(uGaze.w>0.){vec3 b=uGaze.xyz-cameraPosition;q=min(q,distance(o,e+b*clamp(dot(o-e,b)/dot(b,b),0.,1.))-.1);}p=mix(o,p,clamp((q-.35)/l,0.,1.));}
  }
  #endif
  vP=iPos.xyz+p;vN=n;vC=aC;vTint=iRot.y;vL=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;

const LEAF_TINT = /* glsl */ `vec3 leafTint(float kind,float t){vec3 a=kind<.5?vec3(.86,.84,.66):kind<1.5?vec3(1.42,1.3,1.05):vec3(.98,.92,.62);return a*mix(vec3(.62,.72,.66),vec3(1.2,1.02,.74),t);}`;

/** Steps the distance is sorted into, and trees of a kind that shade the surroundings of the hero. */
const BANDS = 96, SHADE = 120;
/** Trees of one shape drawn in one go. */
interface Lot { mesh: T.Mesh; pos: T.InstancedBufferAttribute; rot: T.InstancedBufferAttribute; n: number }
/** Where a list of trees goes: place and height, turn and tint. */
const spots = (n: number, to: T.InstancedBufferGeometry) => { const pos = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), rot = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2); pos.setUsage(T.DynamicDrawUsage); rot.setUsage(T.DynamicDrawUsage); to.setAttribute('iPos', pos); to.setAttribute('iRot', rot); to.instanceCount = 0; return { pos, rot, n: 0 }; };
export class Forest {
  private readonly trees: Float32Array;
  private readonly grid = new Map<number, number[]>();
  /** The ones the lens sees, and all those around, which are the ones to cast a shadow far from the hero. */
  private readonly lods: Lot[] = []; private readonly ring: Lot[] = [];
  private readonly frustum = new T.Frustum(); private readonly pm = new T.Matrix4(); private readonly look = new T.Vector4();
  /** Those whose shadow falls near the hero. */
  private readonly shade: Lot[] = [];
  private readonly band: { value: T.Vector4 };
  private last = new T.Vector3(1e9, 0, 0); private readonly lit = new T.Vector3();
  private readonly CAP = [150, 820];
  /** 1 when felled by the player or a siege; indexes the source list. */
  readonly gone: Uint8Array;
  /** The trunks already given away by `trunks`. */ private readonly told: Uint8Array;

  constructor(private readonly view: View, ground: Ground, leaves: T.Texture) {
    const src = ground.data.trees, n = src.length / 4;
    this.trees = new Float32Array(n * 5); this.gone = new Uint8Array(n); this.told = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = src[i * 4], z = src[i * 4 + 1], k = src[i * 4 + 3];
      const o = i * 5, t = this.trees; t[o] = x; t[o + 1] = ground.y(x, z) - 0.05; t[o + 2] = z; t[o + 3] = src[i * 4 + 2]; t[o + 4] = k;
      const c = this.cell(x, z); let a = this.grid.get(c); if (!a) this.grid.set(c, (a = [])); a.push(i);
    }
    this.band = { value: new T.Vector4(view.spec.treeNear, view.spec.treeMid, 14, 0) };
    const atlas = { value: leaves };
    const frag = LEAF_TINT + /* glsl */ `
in vec3 vP;in vec3 vN;in vec2 vUv;in vec2 vC;in float vTint;in vec3 vL;uniform sampler2D uLeaf;uniform sampler2DArray uAlb,uNrm;uniform vec4 uBand;uniform float uKind;
void main(){
  float d=distance(vP,cameraPosition);
  float a=1.;
  #if defined(PRE)||defined(ONE)
  // depth only, so that the pass below shades each pixel once
  float dz=DITHER;
  if(d>uBand.y-uBand.z&&dz<(d-uBand.y+uBand.z)/uBand.z)discard;
  if(vC.y>9.){
    a=texture(uLeaf,vUv).a*(1.+textureQueryLodX*.32);if(uKind>.5&&uKind<1.5&&d<40.)a*=smoothstep(.02,.24,abs(dot(normalize(cross(dFdx(vP),dFdy(vP))),(vP-cameraPosition)/d))); // a bough of a fir seen edge on is no more than its needles
    if(a<.42)discard;a=1.;
  }
  #ifdef PRE
  outColor=vec4(0.,0.,0.,a);return;
  #endif
  #endif
  vec3 n=normalize(vN),c;
  if(vC.y>9.){
    vec4 t=texture(uLeaf,vUv);
    vec3 al=t.rgb/max(t.a,.25);al*=al*leafTint(uKind,vTint);
    float v=fract(vC.y*7.);al*=.82+.36*v;
    c=leafLight(al,n,vP,vC.x,d);
  }else{
    vec2 u=vUv;vec4 t=texture(uAlb,vec3(u,6.),uKeen),m=texture(uNrm,vec3(u,6.),uKeen);
    // no two stretches of a trunk alike, and none of the burnt patches of the picture
    float o=0.;vec2 du=dFdx(u),dv=dFdy(u);if(uKind<1.5&&d<26.){o=smoothstep(.36,.6,textureLod(uNoise,vec2(vUv.x*.21,vUv.y*.33),1.).r)*smoothstep(26.,18.,d);if(o>.01){vec2 w=vec2(u.x+.43,u.y*.71+.29),e=vec2(1.,.71);t=mix(t,textureGrad(uAlb,vec3(w,6.),du*e,dv*e),o);m=mix(m,textureGrad(uNrm,vec3(w,6.),du*e,dv*e),o);}}
    vec3 al=t.rgb*t.rgb;if(uKind<1.5)al=mix(al,max(al,vec3(.092,.067,.047)*(.8+.4*o)),.88);
    if(uKind>1.5){float b=texture(uNoise,vec2(vUv.x*.8,vUv.y*1.9)).g,l=texture(uNoise,vec2(vUv.x*.7,vUv.y*13.)).r;b=max(smoothstep(.64,.7,b)*.95,smoothstep(.56,.66,l)*.62);al=mix(vec3(.52,.5,.45),vec3(.06,.052,.045),b)*(.62+.55*t.a);}
    else if(uKind>.5)al*=vec3(1.05,.86,.74);
    al=mix(al,vec3(.05,.075,.02),max(smoothstep(.1,.0,vL.y)*.6,smoothstep(.45,.75,o*.6+.5*sat(-n.z))*.42*smoothstep(.42,.05,vL.y)*step(uKind,1.5))*t.a);
    vec3 gu,gv;tangents(n,vP,u,gu,gv);m.xy=m.xy*2.-1.;
    vec3 p=normalize(n+(normalize(gu+1e-7)*m.x+normalize(gv+1e-7)*m.y)*1.1);
    c=light(al,p,vP,.85,0.,vC.x*mix(m.w,1.,.3),0.,shadowAt(vP,n));
  }
  outColor=vec4(applyFog(c,vP),a);
}`.replace('textureQueryLodX', 'max(0.,log2(max(length(dFdx(vUv)),length(dFdy(vUv)))*float(textureSize(uLeaf,0).x)))');
    for (let kind = 0; kind < 3; kind++) {
      const uni = { uLeaf: atlas, uAlb: U.uAlb, uNrm: U.uNrm, uBand: this.band, uKind: { value: kind } };
      const mat = material({ slow: 1.5, side: T.DoubleSide, vert: TREE_VERT, frag, uniforms: uni, depthFunc: T.EqualDepth, depthWrite: false });
      const pre = material({ side: T.DoubleSide, vert: TREE_VERT, frag, uniforms: uni, defines: { PRE: 1 }, colorWrite: false });
      const dep = depthMaterial({ vert: TREE_VERT, uniforms: uni, defines: { THIN: 1 }, frag: 'in vec2 vUv;in vec2 vC;uniform sampler2D uLeaf;void main(){if(vC.y>9.&&textureLod(uLeaf,vUv,1.5).a<.4)discard;}' });
      for (let v = 0; v < 2; v++) for (let lod = 0; lod < 2; lod++) {
        const id = `${kind}${v}${lod}`, g0 = GROWN.get(id) ?? grow(kind, 3 + v * 5, lod), g = new T.InstancedBufferGeometry(); g.index = g0.index; Object.assign(g.attributes, g0.attributes); GROWN.set(id, g0);
        const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 15;
        const first = new T.Mesh(g, pre); first.frustumCulled = false; first.renderOrder = lod ? 14 : 12; mesh.add(first); // hidden along with its parent
        view.scene.add(mesh);
        this.lods[(kind * 2 + v) * 2 + lod] = { mesh, ...spots(this.CAP[lod], g) };
        if (lod) { // every shadow is that of the light tree
          for (const k of [0, 1]) { const far = new T.InstancedBufferGeometry(), m = new T.Mesh(far, dep); far.index = g0.index; Object.assign(far.attributes, g0.attributes); this.ring[(kind * 2 + v) * 2 + k] = { mesh: m, ...spots(this.CAP[k], far) }; view.root(m, true); }
          const sg = new T.InstancedBufferGeometry(), sm = new T.Mesh(sg, dep); sg.index = g0.index; Object.assign(sg.attributes, g0.attributes); view.root(sm, false); this.shade[kind * 2 + v] = { mesh: sm, ...spots(SHADE, sg) };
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
    const mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, uniforms: { ...EACH, uLeaf: atlas, uKind: { value: 0 } },
      vertexShader: COMMON + `in vec2 aC;in vec3 aPiv;out vec2 vUv;out vec2 vC;out vec3 vL;uniform float uKind;void main(){vUv=uv;vC=aC;vL=position;vec3 p=(modelViewMatrix*vec4(position,1.)).xyz;
        if(aC.y>9.&&uKind!=1.){vec3 z=normalize(vec3(0.,0.,1.)+(fract(aC.y*vec3(17.3,53.1,29.7))-.5)*1.3),x=normalize(vec3(z.z,0.,-z.x)),y=cross(z,x);vec2 k=fract(uv*4.)-.5;float a=fract(aC.y*91.7)*6.283;k=mat2(cos(a),sin(a),-sin(a),cos(a))*k;p=(modelViewMatrix*vec4(aPiv,1.)).xyz+(x*k.x+y*k.y)*distance(position,aPiv)*1.443;}
        gl_Position=projectionMatrix*vec4(p,1.);}`,
      fragmentShader: COMMON + LEAF_TINT + 'in vec2 vUv;in vec2 vC;in vec3 vL;uniform sampler2D uLeaf;uniform float uKind;out vec4 o;void main(){vec3 c;if(vC.y>9.){vec4 t=texture(uLeaf,vUv);if(t.a<.4)discard;c=t.rgb/max(t.a,.25);c*=c*leafTint(uKind,.5);}else c=uKind>1.5?vec3(.4,.38,.34):vec3(.09,.07,.05);o=vec4(sqrt(c*(.3+.7*vC.x)),1.);}' });
    if (!this.trees.length) { const m = new T.Mesh(this.bare(this.lods[0].mesh.geometry), mat); sc.add(m); this.view.early.push([sc, cam]); } else {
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

    const mt = material({ side: T.DoubleSide, uniforms: { uImp: { value: rt.texture }, uBand: this.band },
      vert: /* glsl */ `in vec4 iPos;in vec2 iRot;uniform vec4 uBand;out vec3 vP;out vec2 vUv;out vec3 vR;out vec3 vF;out float vTint;out float vH;
void main(){
  vec2 c=vec2((gl_VertexID+1)&2,gl_VertexID&2)*.5-vec2(.5,0.);vec3 to=cameraPosition-iPos.xyz;float d=length(to);
  if(d<uBand.y-uBand.z-14.){gl_Position=vec4(0.,0.,-2.,1.);return;}
  vec3 f=normalize(vec3(to.x,0.,to.z)),r=vec3(f.z,0.,-f.x);
  float a=atan(f.x,f.z)+iRot.x;float s=mod(floor(a/(PI*2.)*8.+.5),8.);
  float k=floor(iRot.y);vTint=fract(iRot.y);
  vUv=vec2((s+c.x+.5)/8.,(k+(c.y+.012)/1.032)/6.);
  float tilt=clamp(to.y/d,0.,.8);vec3 up=normalize(vec3(0.,1.,0.)-f*tilt*.55);
  vP=iPos.xyz+(r*c.x*.75+up*c.y)*iPos.w*treeK(iPos.xz);vR=r;vF=f;vH=c.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`,
      frag: /* glsl */ `in vec3 vP;in vec2 vUv;in vec3 vR;in vec3 vF;in float vTint;in float vH;uniform sampler2D uImp;uniform vec4 uBand;
void main(){
  float d=distance(vP,cameraPosition);
  float dz=DITHER;
  if(dz>(d-uBand.y+uBand.z)/uBand.z)discard;
  vec4 t=texture(uImp,vUv);float lod=max(0.,log2(length(dFdx(vUv))*1024.));if(t.a*(1.+lod*.42)<.42)discard;
  vec3 al=t.rgb/max(t.a,.2);al*=al*mix(vec3(.8,.87,.85),vec3(1.2,1.1,.85),vTint);
  float x=fract(vUv.x*8.)*2.-1.;
  vec3 n=normalize(vR*x*1.1+vec3(0.,vH*1.3-.35,0.)+vF*.62);
  float sh=farSun(vP)*cloudShade(vP.xz)*mix(.4,1.,smoothstep(.1,.75,vH));
  float nl=sat((dot(n,uSunDir)+.42)/1.42);vec3 V=normalize(cameraPosition-vP);
  vec3 c=al*(uSunCol*sh*(nl+pow(sat(dot(-V,uSunDir)),4.)*.5)+mix(uBounce,uAmbient,n.y*.5+.5)*mix(.5,1.,vH));
  outColor=vec4(applyFog(c,vP),1.);
}` });
    // one mesh with the four corners of every tree, a stretch of it for each square of the island: a single order draws those in sight
    const per = 224, cells = Math.ceil(SIZE / per), lists: number[][] = Array.from({ length: cells * cells }, () => []), t = this.trees, n = t.length / 5; if (!n) return;
    for (let i = 0; i < n; i++) lists[Math.floor((t[i * 5 + 2] + HALF) / per) * cells + Math.floor((t[i * 5] + HALF) / per)].push(i);
    const at = new Float32Array(n * 16), turn = new Float32Array(n * 8), list = new Uint32Array(n * 6), full = lists.filter((l) => l.length), ball = new Float32Array(full.length * 4), from = new Uint32Array(full.length + 1), box = new T.Box3(), v = new T.Vector3(), s = new T.Sphere(); let q = 0;
    full.forEach((l, c) => {
      box.makeEmpty(); for (const i of l) { const o = i * 5, w = (t[o + 4] % 1) * 6.283, e = Math.floor(t[o + 4]) * 2 + (i & 1) + ((i * 0.618) % 1) * 0.98, u = q * 4, d = q * 6; for (let k = u; k < u + 4; k++) { const a = k * 4; at[a] = t[o]; at[a + 1] = t[o + 1]; at[a + 2] = t[o + 2]; at[a + 3] = t[o + 3]; turn[k * 2] = w; turn[k * 2 + 1] = e; } list[d] = list[d + 3] = u; list[d + 1] = u + 1; list[d + 2] = list[d + 4] = u + 2; list[d + 5] = u + 3; q++; box.expandByPoint(v.set(t[o], t[o + 1], t[o + 2])).expandByPoint(v.set(t[o], t[o + 1] + t[o + 3], t[o + 2])); }
      box.getBoundingSphere(s); ball.set([s.center.x, s.center.y, s.center.z, s.radius + 10], c * 4); from[c + 1] = q * 6;
    });
    const g = new T.BufferGeometry(); g.setAttribute('iPos', new T.BufferAttribute(at, 4)); g.setAttribute('iRot', new T.BufferAttribute(turn, 2)); g.setIndex(new T.BufferAttribute(list, 1)); const m = new T.Mesh(g, mt); m.renderOrder = 24; this.view.scene.add(m); this.view.raise(m, ball, from);
  }
  private bare(g: T.BufferGeometry) { const b = new T.BufferGeometry(); b.index = g.index; for (const k of ['position', 'normal', 'uv', 'aC', 'aPiv']) b.setAttribute(k, g.attributes[k]); return b; }

  /** Trees in range, sorted by distance into bands. */ private readonly found = new Int32Array(4096); private readonly bin = new Uint8Array(4096); private readonly order = new Int32Array(4096); private readonly count = new Int32Array(BANDS + 1);
  /** The trunks of a square of 32 m, and those beyond its edges near enough to reach into it, each told only once: foot, height and radius. */
  trunks(a: number, b: number, f: (x: number, y: number, z: number, h: number, r: number) => void) {
    const t = this.trees, x0 = a * 32 - HALF - 2, z0 = b * 32 - HALF - 2; for (let i = Math.max(0, a - 1); i <= a + 1; i++) for (let j = Math.max(0, b - 1); j <= b + 1; j++) for (const k of this.grid.get((i << 8) | j) ?? []) {
      const o = k * 5, x = t[o], z = t[o + 2]; if (this.told[k] || x < x0 || x > x0 + 36 || z < z0 || z > z0 + 36) continue; this.told[k] = 1; f(x, t[o + 1], z, t[o + 3], trunkOf(Math.floor(t[o + 4]), t[o + 3]));
    }
  }
  /** Trunks near a point. */
  near(x: number, z: number, r: number, f: (tx: number, tz: number, rad: number, i: number) => void) {
    const a = Math.floor((x - r + HALF) / 32), b = Math.floor((x + r + HALF) / 32), c = Math.floor((z - r + HALF) / 32), d = Math.floor((z + r + HALF) / 32);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const k of this.grid.get((i << 8) | j) ?? []) {
      if (this.gone[k]) continue;
      const o = k * 5, dx = this.trees[o] - x, dz = this.trees[o + 2] - z;
      if (dx * dx + dz * dz < r * r) f(this.trees[o], this.trees[o + 2], trunkOf(Math.floor(this.trees[o + 4]), this.trees[o + 3]), k);
    }
  }

  update(cam: T.PerspectiveCamera) {
    const s = this.view.spec, other = this.band.value.x !== s.treeNear; this.band.value.set(s.treeNear, s.treeMid, s.treeMid * 0.13, 0);
    const moved = other || cam.position.distanceTo(this.last) >= 2.2 || this.lit.distanceToSquared(U.uSunDir.value) >= 4e-4, e = cam.matrixWorld.elements, L = this.look, wide = cam.projectionMatrix.elements[0]; if (moved) this.gather(cam);
    if (moved || e[8] * L.x + e[9] * L.y + e[10] * L.z < 0.9962 || Math.abs(wide / L.w - 1) > 0.03) { L.set(e[8], e[9], e[10], wide); this.thin(cam); }
  }
  /** Leaves out the trees behind the lens, with some to spare: it may turn a few degrees and take a couple of steps before the list has to be made again. */
  private thin(cam: T.PerspectiveCamera) {
    const P = this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).planes, { x, z } = cam.position;
    for (let j = 0; j < this.lods.length; j++) {
      const l = this.lods[j], R = this.ring[j], A = R.pos.array, Q = R.rot.array; l.n = 0;
      for (let k = 0; k < R.n; k++) {
        const o = k * 4, h = A[o + 3], X = A[o], Y = A[o + 1] + h * 0.5, Z = A[o + 2], r = h * 0.65 + 3 + 0.12 * (Math.abs(X - x) + Math.abs(Z - z)); let i = 0; while (i < 4 && P[i].normal.x * X + P[i].normal.y * Y + P[i].normal.z * Z + P[i].constant > -r) i++; if (i < 4) continue;
        l.pos.setXYZW(l.n, X, A[o + 1], Z, h); l.rot.setXY(l.n++, Q[k * 2], Q[k * 2 + 1]);
      }
      this.upload(l);
    }
  }
  private gather(cam: T.PerspectiveCamera) {
    const s = this.view.spec; this.last.copy(cam.position); this.lit.copy(U.uSunDir.value);
    for (const l of this.ring) l.n = 0;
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
      const k = O[i], o = k * 5, q = len3(t[o] - x, t[o + 1] - y, t[o + 2] - z), kind = Math.floor(t[o + 4]); let lod = q < s.treeNear ? 0 : 1, l = this.ring[(kind * 2 + (k & 1)) * 2 + lod];
      if (l.n >= this.CAP[lod]) { lod = 1; l = this.ring[(kind * 2 + (k & 1)) * 2 + 1]; if (l.n >= this.CAP[1]) continue; }
      l.pos.setXYZW(l.n, t[o], t[o + 1], t[o + 2], t[o + 3]); l.rot.setXY(l.n++, (t[o + 4] % 1) * 6.283, (k * 0.618) % 1);
      // seen from the sun: beside the hero, and near enough for the crown to reach
      const w = t[o + 3], vx = t[o] - f.x, vy = t[o + 1] + w * 0.5 - f.y, vz = t[o + 2] - f.z, up = vx * sun.x + vy * sun.y + vz * sun.z, g = this.shade[kind * 2 + (k & 1)];
      if (up < -40 || g.n >= SHADE || (vx * sun.x + vz * sun.z) / flat - 42 > w * lie || len3(vx - sun.x * up, vy - sun.y * up, vz - sun.z * up) > 40 + w * 0.22) continue;
      g.pos.setXYZW(g.n, t[o], t[o + 1], t[o + 2], w); g.rot.setXY(g.n++, (t[o + 4] % 1) * 6.283, (k * 0.618) % 1);
    }
    for (const l of this.shade) this.upload(l);
    for (const l of this.ring) this.upload(l);
  }
  private upload(l: Lot) {
    (l.mesh.geometry as T.InstancedBufferGeometry).instanceCount = l.n; l.mesh.visible = l.n > 0;
    if (l.n) { l.pos.clearUpdateRanges(); l.pos.addUpdateRange(0, l.n * 4); l.pos.needsUpdate = true; l.rot.clearUpdateRanges(); l.rot.addUpdateRange(0, l.n * 2); l.rot.needsUpdate = true; }
  }
}

/** Boulders gathered around the viewer. */
export class Scatter {
  private readonly rock: { geo: T.InstancedBufferGeometry; pos: T.InstancedBufferAttribute; mesh: T.Mesh }[] = [];
  private last = new T.Vector3(1e9, 0, 0);
  readonly rocks: Float32Array;
  constructor(view: View, ground: Ground) {
    const src = ground.data.rocks, n = src.length / 4; this.rocks = new Float32Array(n * 5);
    for (let i = 0; i < n; i++) { const x = src[i * 4], z = src[i * 4 + 1], r = src[i * 4 + 2]; this.rocks.set([x, ground.y(x, z) - r * 0.18, z, r, src[i * 4 + 3]], i * 5); }
    const vert = /* glsl */ `in vec4 iPos;in float iRot;out vec3 vP;out vec3 vN;out vec3 vQ;out float vS;flat out float vG;void main(){vG=iPos.w<.62?0.:iRot>5.2?2.:1.;float c=cos(iRot),s=sin(iRot);mat2 R=mat2(c,s,-s,c);vec3 p=position;vQ=p*iPos.w+iPos.xyz*.37;p.xz=R*p.xz;vec3 n=normal;n.xz=R*n.xz;vN=n;vS=iPos.w;vP=iPos.xyz+p*iPos.w*vec3(1.,.72,1.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
    const mat = material({ slow: 1, vert, uniforms: { uAlb: U.uAlb, uNrm: U.uNrm }, frag: /* glsl */ `in vec3 vP;in vec3 vN;in vec3 vQ;in float vS;flat in float vG;uniform sampler2DArray uAlb,uNrm;void main(){
      vec3 n=normalize(vN),b=pow(abs(n),vec3(4.));b/=b.x+b.y+b.z;vec3 q=vQ*.42;vec2 u=b.x>max(b.y,b.z)?q.zy:b.y>b.z?q.xz:q.xy;
      vec4 t=texture(uAlb,vec3(u,2.),uKeen),m=texture(uNrm,vec3(u,2.),uKeen);m.xy=m.xy*2.-1.;vec3 p=normalize(n+(b.x>max(b.y,b.z)?vec3(0.,m.y,m.x):b.y>b.z?vec3(m.x,0.,m.y):vec3(m.xy,0.))*1.2);
      vec3 c=t.rgb*t.rgb*vec3(.82,.8,.76);float moss=smoothstep(.45,.85,p.y+(texture(uNoise,vP.xz*.21).r-.5)*.9)*smoothstep(180.,90.,vP.y)*smoothstep(1.5,5.,vP.y);c=mix(c,vec3(.06,.085,.022)*(.5+t.a),moss*.85);
      // big stones carry ore: rust seams in most, gold in the rest
      float metal=0.,rough=m.z;if(vG>.5){vec3 h=vQ*.31;float a=texture(uNoise,h.xy+h.z*.7).r,e=texture(uNoise,h.zy*2.3+h.x).g,v=smoothstep(vG>1.5?.055:.04,.0,abs(a-.5))*smoothstep(.3,.55,e);if(vG>1.5){c=mix(c,vec3(1.,.56,.1),v*.95);metal=v;rough=mix(rough,.3,v);}else c=mix(c,vec3(.24,.075,.025),v*.75);}
      float g=smoothstep(-.02,.45*vS+.1,vP.y-groundH(vP.xz));outColor=vec4(applyFog(light(c,p,vP,rough,metal,m.w*mix(.4,1.,g),0.,shadowAt(vP,n)),vP),1.);}` });
    const dep = depthMaterial({ vert });
    for (const det of [9, 3, 1]) {
      const ico = new T.IcosahedronGeometry(1, det); ico.deleteAttribute('uv'); ico.deleteAttribute('normal'); const g0 = mergeVertices(ico, 1e-4), p = g0.attributes.position as T.BufferAttribute, r = rng(8), k = Array.from({ length: 9 }, () => [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1, 0.62 + r() * 0.3]);
      for (let i = 0; i < p.count; i++) { // chiselled facets
        const v = new T.Vector3().fromBufferAttribute(p, i); let d = 1; for (const [a, b, c, w] of k) { const l = len3(a, b, c), q = (v.x * a + v.y * b + v.z * c) / l; if (q > w) d = Math.min(d, w / q); }
        d *= 1 + 0.07 * Math.sin(v.x * 7 + 1) * Math.sin(v.y * 6) * Math.sin(v.z * 8 + 2) + 0.03 * Math.sin(v.x * 17 + v.y * 13) * Math.sin(v.z * 19); p.setXYZ(i, v.x * d * 1.15, v.y * d, v.z * d * 0.95);
      }
      g0.computeVertexNormals();
      const geo = new T.InstancedBufferGeometry(); geo.setAttribute('position', p); geo.setAttribute('normal', g0.attributes.normal); geo.setIndex(g0.index);
      const pos = new T.InstancedBufferAttribute(new Float32Array(500 * 4), 4), rot = new T.InstancedBufferAttribute(new Float32Array(500), 1); geo.setAttribute('iPos', pos); geo.setAttribute('iRot', rot); geo.instanceCount = 0;
      const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 13; m.visible = false; view.scene.add(m); const t = new T.Mesh(geo, dep); view.root(t, true); if (det > 3) view.root(t, false); this.rock.push({ geo, pos, mesh: m });
    }
  }
  update(cam: T.PerspectiveCamera) {
    if (cam.position.distanceTo(this.last) < 4) return;
    this.last.copy(cam.position);
    const n = [0, 0, 0], r = this.rocks, { x, y, z } = cam.position;
    for (let i = 0; i < r.length; i += 5) {
      const d = len3(r[i] - x, r[i + 1] - y, r[i + 2] - z) / Math.max(0.7, r[i + 3]); if (d > 340) continue;
      const l = d < 38 ? 0 : d < 120 ? 1 : 2; if (n[l] >= 500) continue;
      this.rock[l].pos.setXYZW(n[l], r[i], r[i + 1], r[i + 2], r[i + 3]); (this.rock[l].geo.attributes.iRot as T.InstancedBufferAttribute).setX(n[l]++, r[i + 4]);
    }
    this.rock.forEach((q, l) => { q.geo.instanceCount = n[l]; q.mesh.visible = n[l] > 0; q.pos.needsUpdate = true; q.geo.attributes.iRot.needsUpdate = true; });
  }
}
