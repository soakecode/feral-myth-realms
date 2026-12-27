import * as T from 'three';
import { AROUND, depthMaterial, material, SUNLIGHT, U } from './glsl.js';
import { afar } from './afar.js';
import { LOOKS, TAN } from './faces.js';
import { antlers } from './deer.js';
import type { Kind, Rig } from './beast.js';
import { hair, UNDER, type Hair } from './coats.js';
import { MOVES, write, type Move } from './gait.js';
import { SHAPES, SPAN, type Heads } from './heads.js';
import { raise, type Raw } from './kept.js';
import { Packed } from './packed.js';
import type { Cloth } from './round.js';
import { pack, type Pack } from './packs.js';
import { ROLE, ROLL, Troupe, type Band, type Role } from './troupe.js';
import { MOVING, type View } from './view.js';

interface MeshMeta { n: number; i: number; l: number; o: [number, number, number]; s: number; /** Triangles of the middle level, and the sheet with its pictures. */ d?: number; k?: number; /** An arm only its owner sees: there is another in the mirror. */ v?: number; /** Somebody dressed. How far a hand goes to close, and the other bodies the same clothes are cut for. */ p?: number; f?: number; a?: Array<[string, [number, number, number], number]> }
interface Meta {
  human: { bones: string[]; parent: number[]; rest: number[][]; offset: number[][]; animated: number };
  /** Joints of the animals at rest. */ rigs: Record<Kind, Rig>; hand: Record<string, number[][][]>;
  clips: Array<{ name: string; dur: number; n: number; loop: number }>;
  frames: number;
  meshes: Record<string, MeshMeta>;
  sheets: number;
}
export interface Clip { name: string; dur: number; n: number; loop: boolean; start: number; /** Still to be written. */ raw?: Move }
export interface Part { /** Only ever drawn against the eye. */ near?: boolean; full: T.InstancedBufferGeometry; mid?: T.InstancedBufferGeometry; low: T.InstancedBufferGeometry }

/** Everything decoded from cast.bin: geometry with two index levels, skeleton and packed clips. */
export class CastData {
  readonly parts: Record<string, Part> = {}; /** What other visits sculpted. */ kept: Record<string, Raw> = {};
  readonly clips: Record<string, Clip> = {};
  readonly pos: Float32Array;
  readonly quat: Float32Array;
  readonly bones: string[];
  readonly rigs: Record<Kind, Rig>;
  readonly parent: number[];
  readonly restQ: Float32Array;
  readonly restP: Float32Array;
  readonly offset: Float32Array;
  readonly NB: number;
  /** How many sheets of pictures go with it, and which of them each piece uses. */ readonly sheets: number; readonly sheet: Record<string, number> = {};
  /** Joints of the fingers of each hero at rest: little one first, thumb last, knuckle to tip. */ readonly hand: Record<string, number[][][]>;

  static async load(url: string, heads: Promise<Heads>): Promise<CastData> { const [p, h] = await Promise.all([Packed.load<Meta>(url), heads]); return new CastData(p, h); }

  constructor(P: Packed<Meta>, readonly heads: Heads) {
    const meta = P.meta, get16 = P.get16.bind(P) as Packed<Meta>['get16'], get8 = P.get8.bind(P);
    const H = meta.human, NB = (this.NB = H.animated), w = 3 + NB * 3, fr = new Int16Array(meta.frames * w);
    this.bones = H.bones; this.rigs = meta.rigs; this.parent = H.parent; this.sheets = meta.sheets; this.hand = meta.hand;
    get16(meta.frames, w, fr);
    const filmed = new Set(meta.clips.map((c) => c.name)), written = MOVES.filter((m) => !filmed.has(m.name)), all = meta.frames + written.reduce((s, m) => s + m.n, 0); this.pos = new Float32Array(all * 3);
    this.quat = new Float32Array(all * NB * 4);
    for (let f = 0; f < meta.frames; f++) {
      for (let c = 0; c < 3; c++) this.pos[f * 3 + c] = fr[f * w + c] / 8192;
      for (let b = 0; b < NB; b++) { const o = f * w + 3 + b * 3, x = fr[o] / 32767, y = fr[o + 1] / 32767, z = fr[o + 2] / 32767; this.quat.set([x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))], (f * NB + b) * 4); }
    }
    let start = 0;
    for (const c of meta.clips) { this.clips[c.name] = { name: c.name, dur: c.dur, n: c.n, loop: !!c.loop, start }; start += c.n; }
    for (const m of written) { this.clips[m.name] = { name: m.name, dur: m.dur, n: m.n, loop: m.loop, start, raw: m }; start += m.n; }
    // rest pose in model space
    const n = H.bones.length;
    this.offset = new Float32Array(H.offset.flat()); this.restQ = new Float32Array(n * 4); this.restP = new Float32Array(n * 3);
    const q = Array.from({ length: n }, () => new T.Quaternion()), p = Array.from({ length: n }, () => new T.Vector3());
    for (let i = 0; i < n; i++) {
      const l = new T.Quaternion().fromArray(H.rest[i]), o = new T.Vector3().fromArray(H.offset[i]), a = H.parent[i];
      if (a < 0) { q[i].copy(l); p[i].copy(o); } else { q[i].copy(q[a]).multiply(l); p[i].copy(o).applyQuaternion(q[a]).add(p[a]); }
      q[i].toArray(this.restQ, i * 4); p[i].toArray(this.restP, i * 3);
    }
    // a haft runs through the closed fingers: see `GRIP` in tools/people/outfit.py
    for (const b of [7, 11]) { const v = new T.Vector3(b === 7 ? 0.04 : -0.04, -0.0065, 0).applyQuaternion(q[H.parent[b]].clone().invert()); this.offset[b * 3] += v.x; this.offset[b * 3 + 1] += v.y; this.offset[b * 3 + 2] += v.z; }
    for (const [name, m] of Object.entries(meta.meshes)) {
      const pos = new Uint16Array(m.n * 4); get16(m.n, 3, pos, 4);
      if (m.k !== undefined) {
        this.sheet[name] = m.k;
        const quat = new Int8Array(get8(m.n, 4).buffer), uv = new Uint16Array(m.n * 2); get16(m.n, 2, uv); const kind = get8(m.n, 1), mat = new Uint8Array(m.n * 4), bi = get8(m.n, 4), bw = get8(m.n, 4), ix = [m.i, m.d!, m.l].map((c) => { const a = new Uint16Array(c); get16(c, 1, a); return a; }); for (let i = 0; i < m.n; i++) { mat[i * 4] = kind[i] & 15; mat[i * 4 + 1] = m.k; mat[i * 4 + 2] = kind[i] >> 4; }
        const fine = m.p ? get8(m.n, 1) : null, fist = m.f ? new Int8Array(m.n * 4) : null, shut = m.f ? (() => { const f = new Int8Array(get8(m.n, 3).buffer); for (let i = 0; i < m.n; i++) for (let c = 0; c < 3; c++) fist![i * 4 + c] = f[i * 3 + c]; return new Int8Array(get8(m.n, 4).buffer); })() : null; if (fine) for (let i = 0; i < m.n; i++) mat[i * 4 + 3] = fine[i];
        const A: Record<string, T.BufferAttribute> = { position: new T.BufferAttribute(pos, 4, true), aQ: new T.BufferAttribute(quat, 4, true), aUV: new T.BufferAttribute(uv, 2, true), aMat: new T.BufferAttribute(mat, 4, true), aB: new T.BufferAttribute(bi, 4, true), aW: new T.BufferAttribute(bw, 4, true) }; if (fist) { A.aFist = new T.BufferAttribute(fist, 4, true); A.aQF = new T.BufferAttribute(shut!, 4, true); }
        const cut = (a: Uint16Array, from = A, o = m.o, s = m.s) => { const g = new T.InstancedBufferGeometry(); for (const k in from) g.setAttribute(k, from[k]); g.setIndex(new T.BufferAttribute(a, 1)); g.instanceCount = 0; g.userData = { o, s: s * 65535, worn: true, fist: m.f }; return g; };
        if (m.v) {
          // the other arm is the same one in a mirror: places, slopes and the order of the corners turn over
          const p = pos.slice(), q = quat.slice(), k = mat.slice(), t = ix[0].slice(); for (let i = 0; i < m.n; i++) { const j = i * 4; p[j] = 65535 - p[j]; q[j] = quat[j + 2]; q[j + 1] = quat[j + 3]; q[j + 2] = quat[j]; q[j + 3] = quat[j + 1]; k[i * 4 + 1] += 100; } for (let i = 0; i < t.length; i += 3) { const a = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = a; }
          const near = cut(ix[0]), other = cut(t, { ...A, position: new T.BufferAttribute(p, 4, true), aQ: new T.BufferAttribute(q, 4, true), aMat: new T.BufferAttribute(k, 4, true) }, [-m.o[0] - m.s * 65535, m.o[1], m.o[2]]); this.parts[name] = { near: true, full: near, low: near }; this.parts[name + 'R'] = { near: true, full: other, low: other }; continue;
        }
        this.parts[name] = { full: cut(ix[0]), mid: cut(ix[1]), low: cut(ix[2]) };
        for (const [k, o, s] of m.a ?? []) { const p = new Uint16Array(m.n * 4); get16(m.n, 3, p, 4); const B = { ...A, position: new T.BufferAttribute(p, 4, true), aQ: new T.BufferAttribute(new Int8Array(get8(m.n, 4).buffer), 4, true) }; this.parts[name + k] = { full: cut(ix[0], B, o, s), mid: cut(ix[1], B, o, s), low: cut(ix[2], B, o, s) }; }
        continue;
      }
      const nor = get8(m.n, 2), col = get8(m.n, 4), mat = get8(m.n, 2), bi = get8(m.n, 4), bw = get8(m.n, 4), idx = new Uint16Array(m.i), low = new Uint16Array(m.l);
      get16(m.i, 1, idx); get16(m.l, 1, low);
      const make = (ix: Uint16Array) => {
        const g = new T.InstancedBufferGeometry();
        g.setAttribute('position', A.p); g.setAttribute('aN', A.n); g.setAttribute('aCol', A.c); g.setAttribute('aMat', A.m); g.setAttribute('aB', A.b); g.setAttribute('aW', A.w);
        g.setIndex(new T.BufferAttribute(ix, 1)); g.instanceCount = 0; g.userData = { o: m.o, s: m.s * 65535 };
        return g;
      };
      const A = { p: new T.BufferAttribute(pos, 4, true), n: new T.BufferAttribute(nor, 2, true), c: new T.BufferAttribute(col, 4, true), m: new T.BufferAttribute(mat, 2, true), b: new T.BufferAttribute(bi, 4, true), w: new T.BufferAttribute(bw, 4, true) };
      this.parts[name] = { full: make(idx), low: make(low) };
    }
  }
  /** A movement by its name. Those written by hand are worked out the first time someone makes them. */
  clip(name: string): Clip { const c = this.clips[name]; if (!c) throw new Error('clip ' + name); if (c.raw) { write(c.raw, this.restQ, this.pos, this.quat, c.start); c.raw = undefined; } return c; }
  /** One more movement ready; false when none is left. */
  /** What is modelled here instead of read from the file: heads, pelts, manes and what people carry. */
  carve(k: string): Part { const n = k.slice(1); return (this.parts[k] ??= this.kept[k] ? raise(this.kept[k]) : k[0] === '@' ? this.heads.carve(n) : k === 'antlers' ? antlers() : n in UNDER ? hair(n as Hair, this.parts[UNDER[n as Hair]].full) : pack(n as Pack)); }
  rehearse() { for (const k in this.clips) if (this.clips[k].raw) { this.clip(k); return true; } return false; }
}

const ROWS = 192, STRIDE = 24, WIDTH = STRIDE * 3 + 8;
/** Dyes for a second garment: walnut, madder, weld, woad, moss, charcoal, chestnut, sand, sloe, rust, bone, peat. */
const DYES = [[0.36, 0.215, 0.115], [0.34, 0.1, 0.065], [0.46, 0.33, 0.16], [0.12, 0.165, 0.26], [0.2, 0.22, 0.105], [0.135, 0.13, 0.135], [0.27, 0.135, 0.07], [0.52, 0.42, 0.29], [0.16, 0.125, 0.19], [0.38, 0.19, 0.09], [0.62, 0.54, 0.42], [0.17, 0.12, 0.085]];
const VERT = /* glsl */ `
in vec4 aMat;in vec4 aB;in vec4 aW;
#ifdef TROUPE
${ROLL}#else
in float aRow;in vec4 aPart;
#endif
// aPart is the same for all of a mesh: where it was measured from and how large, below zero if it is not to be pulled along by both legs
#ifdef AFAR
#define SENT
#ifdef HEAD
#ifndef TROUPE
in vec3 aHair;in vec3 aCloth;
#endif
flat out vec3 vHair;flat out vec3 vCloth;
#endif
out vec3 vSun;out vec3 vAmb;out vec3 vEnv;out vec3 vToSun;out vec3 vHalf;out float vFace;out vec4 vAir;out vec4 vS;
#else
#define SENT out
#endif
#if defined(HEAD)
in vec4 aQ;in vec2 aUV;in float aRef;uniform highp isampler2D uShapes,uSlopes;SENT vec3 vT;SENT vec3 vB;out vec4 vUV;flat out float vL;flat out vec3 vSkin;flat out vec4 vLook;
#elif defined(WORN)
in vec4 aQ;in vec2 aUV;in vec4 aFist;in vec4 aQF;uniform float uFist; // only the arms seen from within close their hands this way
SENT vec3 vT;SENT vec3 vB;out vec4 vUV;flat out float vL;flat out vec3 vDye;flat out vec3 vSkin;
const vec3 DYES[${DYES.length}]=vec3[${DYES.length}](${DYES.map((c) => `vec3(${c.map((v) => v.toFixed(3))})`)});
#else
in vec2 aN;in vec4 aCol;out vec4 vCol;out float vAO;SENT vec3 vRN;out vec2 vSt;flat out float vWay;
#endif
#ifdef WORN
#define HOLD 4
#else
#define HOLD 3
#endif
uniform highp sampler2D uBones;
#ifndef DEPTH
uniform highp sampler2D uWas;out vec3 vNow;out vec3 vThen;
#endif
out vec2 vHide;flat out vec2 vSeen;
SENT vec3 vP;SENT vec3 vN;flat out float vM;out vec3 vR;flat out vec4 vTint;flat out vec4 vFx;
void main(){
  #ifdef TROUPE
  ${ROLE}  #endif
  vec4 mt=floor(aMat*255.+.5),bn=floor(aB*255.+.5);
  int r=int(aRow+.5);vec3 p=aPart.xyz+position.xyz*abs(aPart.w);
  #if defined(HEAD)
  // what the face is doing: every shape moves this point a little, and tips the skin there
  if(mt.x>13.5&&mt.x<15.5)p.z-=.005*(1.-smoothstep(0.,.12,texelFetch(uBones,ivec2(${STRIDE * 3 + 5},r),0).y)); // teeth and tongue keep back while the mouth is shut
  vec3 tip=vec3(0.);
  #if !defined(AFAR)&&!defined(TROUPE)
  float ref=floor(aRef*65535.+.5);if(ref<65534.){vec4 s0=texelFetch(uBones,ivec2(${STRIDE * 3 + 5},r),0),s1=texelFetch(uBones,ivec2(${STRIDE * 3 + 6},r),0),s2=texelFetch(uBones,ivec2(${STRIDE * 3 + 7},r),0);int id=int(ref);ivec2 at=ivec2(id%${SPAN},id/${SPAN}*${SHAPES});for(int i=0;i<${SHAPES};i++){float w=i<4?s0[i]:i<8?s1[i-4]:s2[i-8];if(abs(w)<.003)continue;p+=w*vec3(texelFetch(uShapes,at+ivec2(0,i),0).xyz)*2e-5;tip+=w*vec3(texelFetch(uSlopes,at+ivec2(0,i),0).xyz)*.015748;}}
  #endif
  vec4 g=normalize(aQ);vec3 rt=vec3(1.-2.*(g.y*g.y+g.z*g.z),2.*(g.x*g.y+g.z*g.w),2.*(g.x*g.z-g.y*g.w)),rb=vec3(2.*(g.x*g.y-g.z*g.w),1.-2.*(g.x*g.x+g.z*g.z),2.*(g.y*g.z+g.x*g.w)),n=normalize(cross(rt,rb)+tip);if(mt.y>99.)rb=-rb;
  #elif defined(WORN)
  if(mt.x>3.5&&mt.x<4.5&&bn.x>2.5&&bn.x<3.5&&aW.x>.5)p.xz=vec2(p.x*.78,p.z*.78-.004); // the neck of the clothes stays inside them and inside that of the head
  vec4 g=normalize(aQ);
  float shut=uFist>0.?dot(abs(aFist.xyz),vec3(1.)):0.;if(shut>.004){vec4 f=texelFetch(uBones,ivec2(${STRIDE * 3 + 4},r),0);shut=p.x>0.?f.x:f.y;p+=aFist.xyz*uFist*shut;vec4 h=normalize(aQF);g=normalize(mix(g,dot(g,h)<0.?-h:h,shut));}
  vec3 rt=vec3(1.-2.*(g.y*g.y+g.z*g.z),2.*(g.x*g.y+g.z*g.w),2.*(g.x*g.z-g.y*g.w)),rb=vec3(2.*(g.x*g.y-g.z*g.w),1.-2.*(g.x*g.x+g.z*g.z),2.*(g.y*g.z+g.x*g.w)),n=cross(rt,rb)*(mt.y>99.?-1.:1.);
  #else
  vec2 e=aN*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);n=normalize(n);
  #endif
  vec4 a=vec4(0.),b=a,c=a;
  #ifndef DEPTH
  vec4 a0=a,b0=a,c0=a;
  #endif
  #ifndef HEAD
  vec3 onL=vec3(0.),onR=onL;
  #endif
  for(int i=0;i<HOLD;i++){float w=aW[i];if(w<=0.)continue;int k=int(bn[i]+.5)*3;vec4 A=texelFetch(uBones,ivec2(k,r),0),C=texelFetch(uBones,ivec2(k+2,r),0);a+=w*A;b+=w*texelFetch(uBones,ivec2(k+1,r),0);c+=w*C;
    #ifndef HEAD
    if(aPart.w>0.&&(k==36||k==39||k==48||k==51)){if(k<40)onL+=w*vec3(dot(A,vec4(.1,p.y,0.,1.)),dot(C,vec4(.1,p.y,0.,1.)),1.);else onR+=w*vec3(dot(A,vec4(-.1,p.y,0.,1.)),dot(C,vec4(-.1,p.y,0.,1.)),1.);} // where both legs are at this height
    #endif
    #ifndef DEPTH
    a0+=w*texelFetch(uWas,ivec2(k,r),0);b0+=w*texelFetch(uWas,ivec2(k+1,r),0);c0+=w*texelFetch(uWas,ivec2(k+2,r),0);
    #endif
  }
  float ws=aW.x+aW.y+aW.z;
  #ifdef WORN
  ws+=aW.w;
  #endif
  ws=1./max(.001,ws);a*=ws;b*=ws;c*=ws;
  vec4 q=vec4(p,1.);vP=vec3(dot(a,q),dot(b,q),dot(c,q));vN=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
  vM=mt.x;vR=p;
  #if defined(HEAD)
  vT=vec3(dot(a.xyz,rt),dot(b.xyz,rt),dot(c.xyz,rt));vB=vec3(dot(a.xyz,rb),dot(b.xyz,rb),dot(c.xyz,rb));vUV=vec4(aUV,mt.z/255.,mt.w/255.);vL=mod(mt.y,100.);vSkin=texelFetch(uBones,ivec2(${STRIDE * 3 + 3},r),0).rgb;vec4 look=texelFetch(uBones,ivec2(${STRIDE * 3 + 4},r),0);vLook=vec4(look.zw,sign(p.x),texelFetch(uBones,ivec2(${STRIDE * 3 + 5},r),0).y);
  #elif defined(WORN)
  vT=vec3(dot(a.xyz,rt),dot(b.xyz,rt),dot(c.xyz,rt));vB=vec3(dot(a.xyz,rb),dot(b.xyz,rb),dot(c.xyz,rb));
  #endif
  #ifndef HEAD
  // the cloth between the legs turns with the line that joins them: before and behind it never cross, however long the stride
  vec2 veer=vec2(0.);float both=4.*onL.z*onR.z*ws*ws;
  if(both>.01&&p.y<1.02){vec2 s=onL.xy/onL.z-onR.xy/onR.z,f=vec2(a.z,c.z);float up=length(f),size=length(vec3(a.x,b.x,c.x));vec2 h=f/max(up,1e-4),t=vec2(-s.y,s.x)/max(length(s),1e-4);both*=smoothstep(.03,.1,dot(s,vec2(a.x,c.x)))*smoothstep(.35,.7,up/size);veer=(t*size-f)*(p.z+.005)*both;vP.xz+=veer;
    float cs=dot(h,t),sn=h.x*t.y-h.y*t.x;mat2 q2=mat2(cs,sn,-sn,cs);vN.xz=mix(vN.xz,q2*vN.xz,both);
    #ifdef WORN
    vT.xz=mix(vT.xz,q2*vT.xz,both);vB.xz=mix(vB.xz,q2*vB.xz,both);
    #endif
  }
  #endif
  #if defined(HEAD)
  #elif defined(WORN)
  vUV=vec4(aUV,mt.w>0.?aUV*mt.w*.03125:vec2(dot(p,rt),dot(p,rb)));vL=mod(mt.y,100.)+(mt.w>0.?0.:.25);/* a quarter more: in its picture lies the whole slope of the thing and not just its folds */vec4 own=texelFetch(uBones,ivec2(${STRIDE * 3 + 3},r),0);vSkin=own.rgb;vDye=DYES[int(own.a+.5)];
  #else
  vCol=aCol;vAO=mt.y/255.;vRN=n;vM=mod(mt.x,16.);vWay=floor(mt.x/16.);vSt=vec2(bn.z/255.,bn.w/98.);
  #endif
  vTint=texelFetch(uBones,ivec2(${STRIDE * 3},r),0);vFx=texelFetch(uBones,ivec2(${STRIDE * 3 + 1},r),0);
  // looking out of this very head: what the eyes cannot see is left out of the picture, never out of the shadow
  vSeen=texelFetch(uBones,ivec2(${STRIDE * 3 + 2},r),0).zw;vHide=vec2(0.);
  #ifdef DEPTH
  if(vSeen.x>3.5){gl_Position=vec4(2.,2.,2.,1.);return;} // arms drawn against the eye: the body already casts their shadow
  #else
  if(vSeen.x>.5&&vSeen.x<3.5){float up=0.,tor=0.,all=0.;for(int i=0;i<HOLD;i++){float w=aW[i]*ws;int k=int(bn[i]+.5);if(k==3||k>19)all+=w;else if(k==4||k==8)up+=w;else if(k<3)tor+=w;else if(k<12&&vSeen.x>1.5)all+=w;}
    if(vSeen.x>1.5)all+=up;vHide=vec2(vSeen.x>2.5?1.:all,tor*.17+up*.68);
    #if !defined(WORN)&&!defined(HEAD)
    if(vWay>5.5)vHide.x=1.; // locks of a pelt on the wearer's own shoulders
    #endif
  }
  #endif
  #ifndef DEPTH
  vec3 was=vec3(dot(a0,q),dot(b0,q),dot(c0,q))*ws;
  #ifndef HEAD
  was.xz+=veer;
  #endif
  if(vSeen.x>3.5){ // told from the eye and seen through a lens of their own, before anything else
    vec4 l=uLens*vec4(mat3(viewMatrix)*vP,1.);vNow=l.xyw;vThen=(uPastLens*vec4(was,1.)).xyw;l.z=-l.w+(l.z+l.w)*.04;l.xy+=uJit*l.w;gl_Position=l;vP+=cameraPosition;return;
  }
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
  #ifndef DEPTH
  #ifdef WORN
  if(mt.z>0.){vec4 l=viewMatrix*vec4(vP,1.);l.z-=mt.z*.0055;l=projectionMatrix*l;gl_Position.z=l.z/l.w*gl_Position.w;} // what lies under the clothes stays behind them, however they fold
  #elif defined(HEAD)
  float low=mt.x>9.5&&mt.x<10.5?smoothstep(1.578,1.53,p.y)*.014+smoothstep(1.55,1.48,p.y)*.05:mt.x>8.5&&mt.x<9.5?-.012*smoothstep(1.57,1.51,p.y):0.;if(low!=0.){vec4 l=viewMatrix*vec4(vP,1.);l.z-=low;l=projectionMatrix*l;gl_Position.z=l.z/l.w*gl_Position.w;} // nor does a neck come out through its collar when the head turns, and long hair lies over the clothes
  #endif
  vNow=vec3(gl_Position.xy-uJit*gl_Position.w,gl_Position.w);vThen=(uPastVP*vec4(was,1.)).xyw;
  #endif
  #ifdef AFAR
  vec3 N=normalize(vN),V=cameraPosition-vP;V/=length(V);vec3 L=uSunDir,H=normalize(V+L),R=reflect(-V,N);roomAt(vP);float sun=farSun(vP)*cloudShade(vP.xz),off=distance(vP,uFocus);gSun=sun;vSun=uSunCol*sun;
  #ifdef WORN
  vec3 X=normalize(vT),Y=normalize(vB);vToSun=vec3(dot(X,L),dot(Y,L),dot(N,L));vHalf=vec3(dot(X,H),dot(Y,H),dot(N,H));vec3 clear=vP;
  #elif defined(HEAD)
  vHair=aHair;vCloth=aCloth;vToSun=vec3(0.,0.,dot(N,L));vHalf=vec3(0.,0.,dot(N,H));vec3 clear=vP+L*mix(.03,.13,smoothstep(1.57,1.63,p.y));
  #else
  vToSun=vec3(0.,0.,dot(N,L));vHalf=vec3(0.,0.,dot(N,H));vec3 clear=vP;
  #endif
  vFace=dot(N,V);vAmb=indirect(N)+torches(vP,N);vEnv=mix(uBounce*.8,skyBase(normalize(vec3(R.x,max(R.y,.02)+.1,R.z))),smoothstep(-.2,.28,R.y));
  if(gIn>0.)vEnv=mix(vEnv,(uAmbient*vec3(1.2,1.06,.86)+uBounce*.6)*.8*gRoom+uFill.rgb*1.1,gIn);
  vS=uShadowOn>.5&&off<118.?off<25.?vec4((uShadowM0*vec4(clear+N*uTexel.x,1.)).xyz,-1.):vec4((uShadowM1*vec4(clear+N*uTexel.y,1.)).xyz,1.-smoothstep(95.,118.,off)):vec4(0.);
  vAir.rgb=applyFog(vec3(0.),vP);vAir.w=applyFog(vec3(1.),vP).g-vAir.g;
  #endif
}`;
/** Somebody across a yard or farther: every corner brings its light, its haze and its glint along, and a point only adds the picture of the cloth and the shadow. Their triangles are so small that the whole of the light would be worked out several times for each point. */
const AFAR = /* glsl */ `
in vec3 vNow;in vec3 vThen;in vec2 vHide;flat in vec2 vSeen;flat in float vM;in vec3 vR;flat in vec4 vTint;flat in vec4 vFx;
in vec3 vSun;in vec3 vAmb;in vec3 vEnv;in vec3 vToSun;in vec3 vHalf;in float vFace;in vec4 vAir;in vec4 vS;
#if defined(HEAD)
in vec4 vUV;flat in float vL;flat in vec3 vSkin;flat in vec3 vHair;flat in vec3 vCloth;uniform sampler2DArray uFaceC,uStrand;
#elif defined(WORN)
in vec4 vUV;flat in float vL;flat in vec3 vDye;flat in vec3 vSkin;uniform sampler2DArray uWearC,uWearN;
#else
in vec4 vCol;in float vAO;in vec2 vSt;flat in float vWay;uniform sampler2DArray uStrand;uniform float uFur;
#endif
uniform vec4 uKind[16];
void main(){
  int m=int(vM+.5);bool gone=vSeen.y>0.&&DITHER<vSeen.y;vec3 c,n=vec3(0.,0.,1.);float ao,rough=.6,metal=0.;
  #if defined(HEAD)
  ao=vUV.w;float pale=sat(dot(vHair,vec3(.6))*1.4-.2);
  if(m==10){vec4 q=texture(uFaceC,vec3(vUV.xy,vL));float scalp=smoothstep(1.64,1.67,vR.y),fuzz=mix(sat(vUV.z*1.375),smoothstep(-.2,.2,vUV.z*1.3-.5),scalp);c=q.rgb*q.rgb*vSkin;c=mix(c,vHair*mix(.4,.8,pale)*mix(1.,.9,scalp)+c*.07,fuzz*.92);rough=mix(q.a+.02,.97,fuzz*.85);}
  else if(m==9){vec4 h=texture(uStrand,vec3(vUV.xy,vL),-.6);gone=gone||h.g*1.12<DITHER+.02||vUV.z<(.76-.65*h.r)*.8+(DITHER-.5)*.16;c=vHair*mix(min(1.55,.12+1.1*h.r*h.r+4.4*h.r*h.r*h.r),.5+.8*h.r,sat(dot(vHair,vec3(.6))-.12)*.8);if(vL<.5)c*=.75;rough=.72;ao=max(mix(ao,1.,pale*.6),.32);}
  else if(m==11){c=vec3(.2,.19,.18);rough=.2;}else if(m==14)c=vec3(.42,.36,.28);else if(m==15)c=vec3(.2,.05,.04);
  else{c=vCloth*(.5+.95*texture(uStrand,vec3(vUV.xy,vL)).r)*.95;rough=.92;}
  #elif defined(WORN)
  vec4 q=texture(uWearC,vec3(vUV.xy,vL)),r=texture(uWearN,vec3(vUV.xy,vL));if(m==4)m=10;n.xy=r.xy*2.-1.;if(m<2&&fract(vL)<.1)n.xy/=sqrt(1.+1.3*dot(n.xy,n.xy));n.z=sqrt(max(.03,1.-dot(n.xy,n.xy)));
  float dyed=smoothstep(.65,.83,q.a),other=sat(1.-abs(q.a-.35)*3.333);c=q.rgb*q.rgb;c=mix(c,c*vTint.rgb*1.12,dyed);c=mix(c,c*vDye,other);if(m==10)c*=vSkin;metal=sat(1.-q.a*2.857)*.93;rough=clamp(r.w,.16,1.);ao=r.z;
  if(m<2||m==3){ao=max(pow(ao,.7),.28);ao/=1.-min(.55,dot(c,vec3(.9)))*(1.-ao);}c*=1.+.18*metal;if(!gl_FrontFacing){gone=gone||(m!=0&&m!=3);ao=max(ao*.7,.42);c*=.9;n=-n;}if(m==6){rough=mix(rough,.8,.8);c*=.82;}
  #else
  c=vCol.rgb*vCol.rgb;if(m<9)c=mix(c,c*vTint.rgb,vCol.a);metal=uKind[m].y;rough=uKind[m].x;ao=vAO*vAO*.35+vAO*.65;if(metal>.5)c*=1.18;
  if(m==9){vec4 h=texture(uStrand,vec3(vSt,uFur),-.6);gone=gone||h.g*1.12*smoothstep(-.03,.05,vSt.y-.1)<DITHER+.02;c*=vWay>9.5?(.5+h.r)*vTint.rgb:vec3(.2+1.55*h.r);}
  #endif
  if(gone)discard;
  float ice=max(vFx.z-1.,0.),wet=ice>0.?ice*.4:vFx.z;rough=mix(rough,.22,wet*.7);c*=1.-wet*.35;if(ice>0.){c=mix(c,vec3(.46,.64,.76),ice*.5);rough=mix(rough,.2,ice);metal*=1.-ice*.85;}
  if(vFx.y>0.){float b=smoothstep(1.-vFx.y*.55,1.05-vFx.y*.4,texture(uNoise,vR.xy*1.7+vR.z*1.3+vTint.a).r+.12);c=mix(c,vec3(.13,.006,.004),b*.88);rough=mix(rough,.25,b*.6);}
  float sh=1.;if(vS.w<0.)sh=textureLod(uShadow0,vS.xyz,0.);else if(vS.w>0.)sh=mix(1.,textureLod(uShadow1,vS.xyz,0.),vS.w);
  float nl=dot(n,vToSun),nh=sat(dot(n,vHalf)),f=1.-sat(vFace),trans=(m==0||m==3||m==9?.35:m==12?.12:0.)*(1.-metal),k=1.-rough,e=nh*nh;if(!gl_FrontFacing)f=1.-sat(abs(vFace));
  sh*=mix(1.,sat(abs(nl)+2.*ao*ao-.6),.55*(1.-trans));vec3 sun=vSun*sh;e*=e;e*=e;e=mix(e,e*e*e,k);float f2=f*f;
  vec3 o=c*(1.-metal)*(sun*mix(max(nl,0.),sat((nl+.55)/1.55)*.85,trans)+vAmb*ao)+sun*(e*max(nl,0.)*k*k*.25*(1.-.7*trans))+vAmb*(ao*(.04+f2*f2*k*.7)*(1.-.9*trans));
  if(metal>.05){float a=rough*rough;a*=a;float d=nh*nh*(a-1.)+1.;o+=metal*c*(vEnv*ao*(.6+.4*sh)+sun*min(a/(PI*d*d)*.3,6.)*max(nl,0.));}
  float rim=f2*f*sqrt(f);if(m==10)rim*=.35;o+=c*vAmb*(1.15*rim*ao*(1.+ice*2.5));
  if(m==8)o=c*(3.4+vFx.w*7.+.7*sin(uTime*3.));
  o+=(o*.45+vec3(1.5,1.02,.66)*rim*.6)*vFx.x;
  if(vFx.w<0.){float q=texture(uNoise,vR.xy*1.1+vR.z).r,e=-vFx.w*.8+.12;if(q<e)discard;o=mix(vec3(5.,1.5,.3),o,smoothstep(e,e+.05,q));}
  outColor=vec4(min(o,vec3(30.))*vAir.w+vAir.rgb,moved((vThen.xy/vThen.z-vNow.xy/vNow.z)*.5));
}`;
/**
 * How each kind of stuff takes the light: how rough it is, how much of a metal, how often its grain repeats and how deep that grain is.
 * It reaches the program from outside: a table written inside is copied again at every point of the screen, and people cost six times as much.
 */
const KINDS = { value: new Float32Array([
  [0.92, 0, 6.5, 0.55], [0.58, 0, 5.5, 0.6], [0.36, 0.92, 3.6, 0.5], [0.95, 0, 5, 0.9],
  [0.52, 0, 7, 0.4], [0.72, 0, 4, 0.6], [0.44, 0.85, 7.5, 0.9], [0.86, 0, 3, 0.8],
  [0.4, 0, 1, 0], [0.6, 0, 5, 0.5], [0.56, 0, 7, 0.5], [0.1, 0, 4, 0.05],
  [0.55, 0, 15, 0.1], [0.5, 0, 13, 0.22], [0.3, 0, 4, 0], [0.35, 0, 4, 0]
].flat()) };
const FRAG = /* glsl */ `
in vec3 vNow;in vec3 vThen;in vec2 vHide;flat in vec2 vSeen;in vec3 vP;in vec3 vN;flat in float vM;in vec3 vR;flat in vec4 vTint;flat in vec4 vFx;
#if defined(HEAD)
in vec3 vT;in vec3 vB;in vec4 vUV;flat in float vL;flat in vec3 vSkin;flat in vec4 vLook;uniform sampler2DArray uFaceC,uFaceN,uStrand;uniform vec3 uHair,uIris,uCloth;uniform vec4 uMark;
#elif defined(WORN)
in vec3 vT;in vec3 vB;in vec4 vUV;flat in float vL;flat in vec3 vDye;flat in vec3 vSkin;uniform sampler2DArray uWearC,uWearN;
#else
in vec4 vCol;in float vAO;in vec3 vRN;in vec2 vSt;flat in float vWay;uniform sampler2DArray uStrand;uniform float uFur;
#endif
uniform sampler2DArray uDetail;
uniform vec4 uKind[16];
void main(){
  int m=int(vM+.5);vec4 k=uKind[m];float ly=m<9?vM:m==12?3.:m==13?1.:vM-6.;
  // ends of hair: thin out strand by strand. Dropped at the very end, so the pixels beside them still have good slopes
  bool gone=vHide.x>.42||(vHide.y>0.&&distance(vP,cameraPosition)<vHide.y)||(vSeen.y>0.&&DITHER<vSeen.y)||(vSeen.x<.5&&DITHER>=smoothstep(.14,.46,distance(vP,cameraPosition))*1.02);float far=smoothstep(26.,7.,distance(vP,cameraPosition));
  #if defined(HEAD)
  float metal=0.,rough=.6,ao=vUV.w,near=smoothstep(7.,1.2,distance(vP,cameraPosition));float pale=sat(dot(uHair,vec3(.6))*1.4-.2);vec3 c=vec3(.5),run=vec3(0.),hn=vec3(.5),glare=vec3(0.),N=normalize(vN),X=normalize(vT),Y=normalize(vB),n=N;if(m==9||m==0){if(!gl_FrontFacing)n=-n;}
  float ph=atan(vR.x,vR.y-1.66),ray=texture(uNoise,vec2(ph*6.,vR.z*7.)).g*.6+texture(uNoise,vec2(ph*14.,vR.z*11.+.3)).g*.4; // strands lying on the scalp, all of them running from the brow backwards
  if(m==10){ // skin: the picture of it, pores that only show up close, and the shadow of the hair that grows there
    vec4 pc=texture(uFaceC,vec3(vUV.xy,vL)),pn=texture(uFaceN,vec3(vUV.xy,vL));vec3 d=texture(uDetail,vec3(vUV.xy*vec2(34.,45.),4.)).rgb;vec2 nt=(pn.xy*2.-1.)*1.1+(d.xy*2.-1.)*.3*near;float bed=vUV.z,grit=texture(uNoise,vUV.xy*vec2(27.,36.)).g,scalp=smoothstep(1.64,1.67,vR.y),fuzz=mix(sat(bed*(.55+1.1*grit)*1.25),smoothstep(-.2,.2,bed*1.3-ray),scalp);
    n=normalize(X*nt.x+Y*nt.y+N*sqrt(max(.05,1.-dot(nt,nt))));c=pc.rgb*pc.rgb*vSkin*mix(1.,.82+.36*d.z,near);c=mix(c,uHair*mix(.4,.8,pale)*mix(1.,.4+smoothstep(.28,.72,ray),scalp)+c*.07,fuzz*.92);rough=mix(pc.a+.02,.97,fuzz*.85);ao=pn.z*(1.-mix(.45,.55,scalp)*fuzz*(1.-pale));
    if(uMark.y>0.){float s=(vR.x-.041-(vR.y-1.69)*.22-.0016*sin(vR.y*210.))/.0021,k=smoothstep(.052,.035,abs(vR.y-1.683))*step(.05,vR.z);k*=exp(-s*s);c=mix(c,c*vec3(1.18,.86,.8)+.02,k*.75);n=normalize(n-X*s*k*.35);rough=mix(rough,.42,k);}
  }else if(m==11){ // an eye: the iris sunk behind its clear dome, turned to where the look goes; the white, with its veins
    vec3 e=vec3(vUV.xy*2.-1.,0.);e.z=sqrt(max(1e-4,1.-dot(e.xy,e.xy)));float gx=vLook.x-vLook.z*.03,gy=vLook.y;vec3 g=vec3(sin(gx)*cos(gy),sin(gy),cos(gx)*cos(gy)),P=normalize(vec3(g.z,0.,-g.x)),Q=cross(g,P),V=cameraPosition-vP,v=normalize(vec3(dot(V,X),dot(V,Y),dot(V,N)));
    float eg=dot(e,g);vec2 s=vec2(dot(e,P),dot(e,Q))*2.2,q=s-vec2(dot(v,P),dot(v,Q))/max(.4,dot(v,g))*.3*sat(1.-dot(s,s));float r0=eg<0.?9.:length(s),r=length(q),th=atan(q.y,q.x)*.1591549,lod=clamp(log2(max(1e-5,fwidth(r0))*90.),0.,6.);
    float f1=textureLod(uNoise,vec2(th*7.,r*.09+.2),lod).g,f2=textureLod(uNoise,vec2(th*3.+.31,r*.3),lod).r,w=smoothstep(.93,1.08,r0),pu=mix(.34,.2,uMark.x);
    vec3 ir=uIris*(.3+2.*f1*f1+.7*f2);ir=mix(ir,ir*vec3(1.55,1.25,.8)+.02,smoothstep(.72,.4,r)*.55);ir*=1.-.82*smoothstep(.72,1.02,r);ir=mix(ir,vec3(.34,.37,.38)*(.7+.5*f2),uMark.z*.75);ir=mix(ir,vec3(.0025),smoothstep(pu+.05,pu-.04,r)*(1.-uMark.z*.6));
    float ve=texture(uNoise,e.xy*1.9+vLook.z*.21).g;vec3 wh=mix(vec3(.62,.585,.55),vec3(.5,.27,.23),smoothstep(.45,.95,abs(e.x))*.5+smoothstep(-.1,-.6,e.y)*.2);wh=mix(wh,vec3(.46,.1,.08),pow(1.-abs(ve*2.-1.),14.)*smoothstep(.4,.85,length(e.xy))*.35);
    c=mix(ir,wh,w);glare=uIris*uMark.x*(1.-w)*smoothstep(pu-.02,pu+.12,r)*(1.4+f1*3.);vec3 o=normalize(e+(e-g*eg)*.8*(1.-w));n=normalize(X*o.x+Y*o.y+N*o.z);rough=.09;ao*=mix(.5,1.,smoothstep(.62,.12,e.y));
  }else if(m==9){ // hair: how light each strand is, how solid, and which way it runs
    vec4 h=texture(uStrand,vec3(vUV.xy,vL),-.6);vec2 o=h.ba*2.-1.;float th=.5*atan(o.y,o.x+1e-4);run=normalize(X*cos(th)+Y*sin(th));gone=gone||h.g*1.12<DITHER+.02||vUV.z<(.45-.65*h.r+.62*ray)*.8+(DITHER-.5)*.16;/* no two strands begin at the same place */hn=vec3(h.r,texture(uNoise,vUV.xy*vec2(5.,2.)).g,.5);
    if(vL<.5&&vUV.y>.75)c=vec3(.018,.012,.009);else{c=uHair*mix(min(1.55,.12+1.1*h.r*h.r+4.4*h.r*h.r*h.r),.5+.8*h.r,sat(dot(uHair,vec3(.6))-.12)*.8)*(.7+.6*hn.y);if(vL<.5)c*=.75;}rough=.72;ao=max(mix(ao,1.,pale*.6),.32);
  }else if(m==14){ // teeth: how far round the arch and how far from the edge that bites come in the coordinates, the lower row in the lower half
    float up=step(.5,vUV.y),s=(vUV.x-.5)*.16,h=(vUV.y-.5*up)*.024,wd=mix(.0058,.0076,up),g=abs(fract(s/wd+.5)-.5)*wd;c=mix(vec3(.5,.43,.325)*mix(1.,.55,smoothstep(.0009+.0012*smoothstep(.0022,0.,h),.0001,g)*near),vec3(.3,.085,.07),smoothstep(.008,.0092,h));
    rough=.28;ao*=mix(1.,.62,sat(vLook.w*1.6))*mix(.16,1.,smoothstep(.032,.008,abs(s)))*mix(1.,.45,smoothstep(.001,.009,h));}
  else if(m==15){c=vec3(.24,.062,.052);rough=.36;ao=mix(ao,.32,sat(vLook.w*1.6));}
  else{vec4 h=texture(uStrand,vec3(vUV.xy,vL));vec3 d=texture(uDetail,vec3(vUV.xy*42.,0.)).rgb;c=uCloth*(.5+.95*h.r)*mix(1.,.62+.8*d.z,near);n=normalize(n+X*(d.x*2.-1.)*.4*near+Y*(d.y*2.-1.)*.4*near);rough=.92;}
  #elif defined(WORN)
  // sculpted relief, shade and colour come from the pictures; the weave, the grain and the rings repeat over them
  vec4 pc=texture(uWearC,vec3(vUV.xy,vL)),pn=texture(uWearN,vec3(vUV.xy,vL));vec2 st=vUV.zw*(m==0?14.:m==1?15.:k.z);vec3 d=texture(uDetail,vec3(st,ly)).rgb;if(m==1)k.w=.36;if(m==4)m=10;
  vec2 nt=pn.xy*2.-1.;if(m<2&&fract(vL)<.1)nt/=sqrt(1.+1.3*dot(nt,nt));/* cloth never folds as sharply as a crease in a picture */nt+=(d.xy*2.-1.)*k.w*far*.75;vec3 n=normalize(normalize(vT)*nt.x+normalize(vB)*nt.y+normalize(vN)*sqrt(max(.03,1.-dot(nt,nt))));if(!gl_FrontFacing)n=-n;
  float dyed=smoothstep(.65,.83,pc.a),other=sat(1.-abs(pc.a-.35)*3.333),bare=sat(1.-pc.a*2.857);vec3 c=pc.rgb*pc.rgb;c=mix(c,c*vTint.rgb*1.12,dyed);c=mix(c,c*vDye,other);if(m==10)c*=vSkin;
  c*=mix(1.,.66+.72*d.z,far*(m==8?0.:m==10?.3:m==12?.1:m==13?.35:.8));float metal=bare*.93,rough=clamp(pn.w+(d.z-.5)*-.26*far,.16,1.),ao=pn.z;if(m<2||m==3){ao=max(pow(ao,.7),.28);ao/=1.-min(.55,dot(c,vec3(.9)))*(1.-ao);}/* light bounces about inside a fold */c*=1.+.18*metal;if(!gl_FrontFacing){gone=gone||(m!=0&&m!=3);ao=max(ao*.7,.42);c*=.9;} // the inside of a skirt, where the light comes only from below; boots and belts have none
  if(m==6){float b=max(1.-far,sat(log2(max(1e-3,length(fwidth(st))*110.))*.34));rough=mix(rough,.8,b);c*=1.-.22*b;} // rings too small to be told apart scatter the light all the same
  #else
  vec3 run=vec3(0.),hn=vec3(.5);
  if(m==9){ // fur: a picture of tufts on every card, of which it tells how light each hair is, how solid, and which way it runs
    vec3 px=dFdx(vP),py=dFdy(vP),N=normalize(vN),a=cross(py,N),b=cross(N,px);vec2 ox=dFdx(vSt),oy=dFdy(vSt);vec4 h=texture(uStrand,vec3(vSt,uFur),-.6);vec2 o=h.ba*2.-1.;float th=.5*atan(o.y,o.x+1e-4);
    run=normalize(a*ox.x+b*oy.x+1e-9)*cos(th)+normalize(a*ox.y+b*oy.y+1e-9)*sin(th);run/=max(length(run),1e-9);gone=gone||h.g*1.12*smoothstep(-.03,.05,vSt.y-.2*texture(uNoise,vec2(vSt.x*6.,.37)).g)<DITHER+.02;hn=vec3(h.r,texture(uNoise,vSt*vec2(5.,1.4)+vR.xy*3.).g,.5);
  }
  vec3 b=abs(vRN);vec2 u=b.x>max(b.y,b.z)?vR.zy:b.y>b.z?vR.xz:vR.xy;u*=k.z;
  vec3 d=texture(uDetail,vec3(u,ly)).rgb;
  vec3 n=normalize(vN),t,bt;if(!gl_FrontFacing)n=-n;
  tangents(n,vP,u,t,bt);t=normalize(t+1e-7);bt=normalize(bt+1e-7);
  vec2 dn=(d.xy*2.-1.)*k.w*far;float close=m==10?smoothstep(6.,1.4,distance(vP,cameraPosition)):0.;if(close>0.){vec3 e=texture(uDetail,vec3(u*4.7+.3,4.)).rgb;dn+=(e.xy*2.-1.)*.62*close;d.z=mix(d.z,d.z*.6+e.z*.4,close);}if(m!=9)n=normalize(n+t*dn.x+bt*dn.y);
  else{float hh=(hn.x*.0007+hn.y*.0021)*smoothstep(9.,2.,distance(vP,cameraPosition));vec3 sx=dFdx(vP),sy=dFdy(vP),a=cross(sy,n),b=cross(n,sx);float dt=dot(sx,a);n=normalize(abs(dt)*n-sign(dt)*(dFdx(hh)*a+dFdy(hh)*b));}
  vec3 c=vCol.rgb;c*=c;if(m<9)c=mix(c,c*vTint.rgb,vCol.a);
  c*=mix(1.,.62+.8*d.z,far*(m==8||m==11||m==9?0.:m==10?.32:.8));if(m==9)c*=vWay>9.5?(.5+hn.x)*(.68+.64*hn.y)*vTint.rgb:vec3((.2+1.55*hn.x)*(.58+.84*hn.y));
  float metal=k.y,rough=clamp(k.x+(d.z-.5)*-.28*far,.18,1.);if(m==10)rough+=.05-.27*vCol.a; // lips, brow and nose shine
  if(metal>.5){c*=1.18;}
  float ao=vAO*vAO*.35+vAO*.65;
  #endif
  // blood shows through the skin in patches, and is yellower where there is less of it
  if(m==10){float q=texture(uNoise,vR.xy*7.+vR.z*5.3).r*.62+texture(uNoise,vR.zy*23.+vR.x*17.).g*.38;c*=mix(vec3(1.),mix(vec3(1.03,1.02,.97),vec3(1.035,.915,.885),smoothstep(.36,.64,q)),.75*far);}
  // above one it is no longer water: rime that starts where the noise says and settles on what faces up
  float ice=max(vFx.z-1.,0.),wet=ice>0.?ice*.4:vFx.z;rough=mix(rough,.22,wet*.7);c*=1.-wet*.35;
  if(ice>0.){float q=texture(uNoise,vR.xy*2.3+vR.z*1.7).r*.7+texture(uNoise,vR.zy*11.).g*.3;ice*=smoothstep(.62,.3,q-n.y*.16-ice*.1);c=mix(c,vec3(.46,.64,.76),ice*.7);rough=mix(rough,.2,ice);metal*=1.-ice*.85;}
  // blood splashes gather with damage taken
  float bl=vFx.y>0.?smoothstep(1.-vFx.y*.55,1.05-vFx.y*.4,texture(uNoise,vR.xy*1.7+vR.z*1.3+vTint.a).r+.12):0.;c=mix(c,vec3(.13,.006,.004),bl*.88);rough=mix(rough,.25,bl*.6);
  vec3 V=normalize(cameraPosition-vP);float clear=vSeen.x>3.5?.5:0.;if(m==10){float e=1.-sat(dot(n,V));rough=mix(rough,.95,e*e*e);} // seen edge on, the down on the skin scatters the light: it draws no bright line along a jaw
  #if defined(HEAD)
  if(clear<.4)clear=mix(.03,.13,smoothstep(1.57,1.63,vR.y)); // a brow or a nose is smaller than a dot of the shadow map, which would draw it as a patch: a face shades itself, and takes from the map only what stands clear of it
  #endif
  float sh=shadowAt(vP+uSunDir*clear,n);roomAt(vP);
  #if defined(HEAD)
  if(m==14||m==15)sh*=.32; // the lips keep the sun out of the mouth
  #endif
  vec3 o=light(c,n,vP,rough,metal,ao,(m==0||m==3||m==9?.35:m==12?.12:0.)*(1.-metal),sh);
  #if defined(WORN)
  float inner=gl_FrontFacing?(m==0?smoothstep(.05,-.75,n.y)*(.45+.55*ao):0.):1.;if(inner>0.)o+=c*(uSunCol*gSun*(1.-gIn)*.09+uAmbient*gRoom*.3)*inner; // what the cloth lets through, and what the neck and the shirt give back to a lining or to a fold that looks down on them
  #endif
  if(m==10){float nl=dot(n,uSunDir);o+=c*vec3(1.,.42,.26)*(uSunCol*sh*exp(-pow((nl-.04)/.28,2.))*.085+uAmbient*gRoom*(1.-ao)*.09);}
  #ifndef WORN
  if(m==9){ // two sheens along the strands: a pale one nearer the tip and one of their own colour
    vec3 N=normalize(vN),hv=normalize(uSunDir+V);float k=(hn.x-.5)*.55+(hn.y-.5)*.3,a=dot(normalize(run+N*(k-.1)),hv),b=dot(normalize(run+N*(k+.17)),hv);
    o+=uSunCol*sh*ao*sat(dot(N,uSunDir)*.8+.35)*(vec3(.024)*pow(max(0.,1.-a*a),60.)+c*.5*pow(max(0.,1.-b*b),12.));
    float fl=length(gFlame);if(fl>.004){hv=normalize(gFlame/fl+V);a=dot(normalize(run+N*(k-.1)),hv);b=dot(normalize(run+N*(k+.17)),hv);o+=gBlaze*ao*sat(dot(N,gFlame/fl)*.8+.35)*(vec3(.024)*pow(max(0.,1.-a*a),60.)+c*.5*pow(max(0.,1.-b*b),12.));}
  }
  #endif
  #if defined(HEAD)
  o+=glare;
  #endif
  if(m==11){vec3 kl=normalize(V+vec3(0.,.75,0.)+cross(V,vec3(0.,1.,0.))*.45);o+=vec3(1.1,1.12,1.18)*(length(uAmbient)*gRoom*.6+.35)*smoothstep(.965,.985,dot(n,kl));}
  float rim=pow(1.-sat(dot(n,V)),3.5);if(m==10)rim*=.35;o+=c*(uAmbient*1.3*gRoom+uSunCol*.32*sh*sat(dot(-V,uSunDir)+.35))*rim*ao*(1.+ice*2.5);
  if(m==8)o=c*(3.4+vFx.w*7.+.7*sin(uTime*3.));
  o+=(o*.45+vec3(1.5,1.02,.66)*rim*.6)*vFx.x;
  if(vFx.w<0.){float q=texture(uNoise,vR.xy*1.1+vR.z).r+(1.-vR.y*.2)*.0,e=-vFx.w*.8+.12;if(q<e)discard;o=mix(vec3(5.,1.5,.3),o,smoothstep(e,e+.05,q));}
  if(gone)discard;o=o.x+o.y+o.z<1e4?min(o,vec3(30.)):c*uAmbient;
  outColor=vec4(applyFog(o,vP),moved((vThen.xy/vThen.z-vNow.xy/vNow.z)*.5));
}`;

/** What a mesh is told about whoever wears it and about itself: nothing of this belongs to its points. */ const LENT = new Set(['aRow', 'aPart', 'aHair', 'aCloth']);
/** A garment laid out as plain numbers, and put together again after the pattern of another. */
export function spread(g: T.InstancedBufferGeometry): Cloth { const points: Cloth['points'] = {}; for (const k in g.attributes) if (!LENT.has(k)) { const a = g.attributes[k] as T.BufferAttribute; points[k] = { a: a.array as Uint16Array, s: a.itemSize }; } return { size: g.userData.s / 65535, index: g.index!.array as Uint16Array, points }; }
export function sewn(c: Cloth, like: T.InstancedBufferGeometry) { const g = new T.InstancedBufferGeometry(); for (const k in c.points) g.setAttribute(k, new T.BufferAttribute(c.points[k].a, c.points[k].s, true)); g.setIndex(new T.BufferAttribute(c.index, 1)); g.instanceCount = 0; g.userData = { ...like.userData }; return g; }

/** The same mesh for another list of rows. */
const twin = (g: T.InstancedBufferGeometry) => { const o = new T.InstancedBufferGeometry(); for (const k in g.attributes) if (!LENT.has(k)) o.setAttribute(k, g.attributes[k]); o.setIndex(g.index); o.instanceCount = 0; o.userData = g.userData; return o; };
/** One more row for a mesh. */
const enlist = (s: Slot, row: number) => { if (s.n > 95) return; const a = s.rows.array; if (a[s.n] !== row) { a[s.n] = row; s.fresh = true; } s.n++; };

export type Tint = [number, number, number];
/** A mesh and the rows it is drawn for; `fresh` when these are not the ones the card has. */
interface Slot { /** None if it is drawn along with others. */ mesh: T.Mesh | null; order: Role[] | null; told: Float32Array; g: T.InstancedBufferGeometry; rows: T.InstancedBufferAttribute; n: number; fresh: boolean }
/** What all the meshes of a part are drawn with, in the picture and in the shadows. */
interface Dyed { seen: T.ShaderMaterial; /** The same from across a yard. */ off: T.ShaderMaterial | null; shade: T.ShaderMaterial | null; band: Band | null }
/** 0 up close, 1 across a yard, 2 down the street, 3 a few points tall. */ export type Level = 0 | 1 | 2 | 3;
/** Which level suits a body, and its face, when a metre of it takes up `l` lines of the picture. */
export const level = (l: number): Level => (l < 20 ? 3 : l < 42 ? 2 : l < 110 ? 1 : 0), features = (l: number): Level => (l < 26 ? 3 : l < 75 ? 2 : l < 380 ? 1 : 0), /** Near enough to tell the facets of a sleeve. */ rounded = (l: number) => l > 260;
export class CastRenderer {
  readonly bones = new Float32Array(ROWS * WIDTH * 4);
  /** The poses of this frame and those of the one before, to know how each point has moved: two textures that take turns, of which only the rows in use are sent. */
  private tex: T.DataTexture; private past: T.DataTexture; private readonly ub: { value: T.Texture }; private readonly was: { value: T.Texture }; private fresh = false; private readonly stilled: number[] = [];
  private readonly free: number[] = []; private used = 0; /** Rows with a shadow this frame. */ private readonly there = new Uint8Array(ROWS);
  private readonly draw: Record<string, Slot[]> = {}; private readonly shade: Record<string, [near: Slot, plain: Slot]> = {}; private readonly drawn: Slot[] = []; private readonly dyed: Record<string, Dyed> = {};
  /** Far levels, made one at a time when somebody first shows up that far away. */ private readonly far: Record<string, Slot> = {}; private readonly wish = new Set<string>();

  constructor(private readonly view: View, readonly data: CastData) {
    const make = () => { const t = new T.DataTexture(this.bones, WIDTH, ROWS, T.RGBAFormat, T.FloatType); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; };
    this.tex = make(); this.past = make(); this.ub = { value: this.tex }; this.was = { value: this.past };
    for (let i = ROWS - 1; i >= 0; i--) this.free.push(i);
    for (const [name, p] of Object.entries(data.parts)) this.add(name, p); this.foresee();
    view.movers.push((mark) => { const B = this.bones; for (let r = 0; r < this.used; r++) if (this.there[r]) { const o = r * WIDTH * 4; mark(B[o + 1] + B[o + 3], B[o + 5] + B[o + 7], B[o + 9] + B[o + 11], 2.4 * Math.hypot(B[o + 1], B[o + 5], B[o + 9])); } });
  }
  private add(name: string, p: Part) {
    const dye = this.dye(name, p.full, !p.near), full = this.slot(name, p.full, dye.seen); if (p.near) { this.draw[name] = [full, full, full, full]; return; }
    const off = this.slot(name, twin(p.low), dye.off!), shade = this.slot(name, twin(p.low), dye.shade!, true); this.draw[name] = [full, this.slot(name, p.mid ?? p.low, dye.seen), off, off]; this.shade[name] = [shade, shade];
  }
  /** Those some way off and all the shadows go together, if the browser can. */ private troupe: Troupe | null = null;
  /** Materials by what they are for. */ private readonly stuff: Record<string, T.ShaderMaterial> = {};
  /** The shaders of a part, the same for all its levels, so that going from one to another asks nothing of the driver, and for all the parts that can share them: what tells one part from another goes along with its mesh, so a crowd is drawn without telling the card everything again at each garment. */
  private dye(name: string, g: T.InstancedBufferGeometry, shades: boolean): Dyed {
    const D = g.userData, kind = D.head ? 'head' : D.worn ? 'worn' : 'plain', alone = D.head || D.fist ? name : '', side = D.head ? T.DoubleSide : T.FrontSide, defines: Record<string, number> = { ...(D.worn ? { WORN: 1 } : {}), ...(D.head ? { HEAD: 1 } : {}) };
    const uni = { uFist: { value: (D.fist as number | undefined) ?? 0 }, uKind: KINDS, uBones: this.ub, uWas: this.was, uDetail: U.uDetail }, get = (k: string, make: () => T.ShaderMaterial) => (this.stuff[k] ??= make());
    const troupe = shades ? (this.troupe ??= Troupe.able(this.view.gl) ? new Troupe(this.view, MOVING) : null) : null, whole: Record<string, number> = troupe ? { ...defines, TROUPE: 1 } : defines, d: Dyed = (this.dyed[name] = {
      seen: get(kind + alone, () => material({ slow: D.head ? 3 : 2, vert: VERT, frag: FRAG, uniforms: { ...uni, ...(D.head as Record<string, T.IUniform> | undefined) }, defines, side })),
      off: shades ? get(kind + ' off', () => material({ slow: 1, vert: SUNLIGHT + AROUND + VERT, frag: AFAR, uniforms: uni, defines: { ...whole, AFAR: 1 }, side: troupe && D.worn ? T.DoubleSide : side })) : null,
      shade: shades ? get(kind + ' shade', () => depthMaterial({ vert: VERT, uniforms: uni, defines: whole })) : null, band: null
    });
    if (troupe) d.band = troupe.band(kind, d.off!, d.shade!); return d;
  }
  private slot(name: string, g: T.InstancedBufferGeometry, m: T.ShaderMaterial, shade = false): Slot {
    const D = g.userData, told = new Float32Array(12), rows = new T.InstancedBufferAttribute(new Float32Array(96), 1), { band, off } = this.dyed[name], s: Slot = { mesh: null, order: null, told, g, rows, n: 0, fresh: false };
    /* cloth goes with the legs, and so does the fur along its edges; a skirt as wide as a dress has room for the stride */ told.set([...(D.o as number[]), (D.s as number) * ((D.worn ? !name.startsWith('dress') : name.startsWith('+trim')) ? 1 : -1)]);
    if (D.head) { const h = D.head as Record<string, { value: T.Vector3 }>; told.set(h.uHair.value.toArray(), 4); told.set(h.uCloth.value.toArray(), 8); }
    this.drawn.push(s); if (band && (shade || m === off)) { s.order = shade ? band.shade.roles : band.seen.roles; return s; }
    rows.setUsage(T.DynamicDrawUsage); g.setAttribute('aRow', rows); const mesh = (s.mesh = new T.Mesh(g, m)), all = (k: string, v: number[]) => g.setAttribute(k, new T.InstancedBufferAttribute(new Float32Array(v), v.length, false, 4096));
    all('aPart', [...told.subarray(0, 4)]); if (D.head) { all('aHair', [...told.subarray(4, 7)]); all('aCloth', [...told.subarray(8, 11)]); }
    if (!shade && (name === 'cape' || name === 'wizardHat' || /^(dress|coat)/.test(name))) { mesh.onBeforeRender = () => { m.side = T.DoubleSide; }; mesh.onAfterRender = () => { m.side = T.FrontSide; }; } // both faces drawn with the shader of one: the driver need not build it twice
    mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.layers.set(shade ? 1 : MOVING); this.view.scene.add(mesh); return s;
  }
  /** The shader of the faces, before there is a face to put it on: the driver can start with it. */
  private foresee() { const g = new T.InstancedBufferGeometry(), v = () => ({ value: new T.Vector3() }); g.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3)); g.instanceCount = 0; g.userData = { o: [0, 0, 0], s: 1, head: { uHair: v(), uIris: v(), uCloth: v(), uMark: { value: new T.Vector4() } } }; const d = this.dye('@', g, true); this.slot('@', g, d.seen); this.slot('@', twin(g), d.off!); this.slot('@', twin(g), d.shade!, true); }
  /** Clothes with their facets rounded off, for whoever is within reach: worked out aside the first time somebody comes that close in them. */
  private readonly near: Record<string, Slot | null> = {}; private file: Worker | null = null;
  private round(name: string) {
    const g = this.data.parts[name]?.full; this.near[name] = null; if (!g?.userData.worn || !this.data.parts[name].mid || typeof Worker === 'undefined') return; (this.file ??= this.open()).postMessage({ name, cloth: spread(g) });
  }
  private open() {
    const w = new Worker(new URL('./round.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ name: string; cloth: Cloth }>) => { const { name, cloth } = e.data; this.near[name] = this.slot(name, sewn(cloth, this.data.parts[name].full), this.dyed[name].seen); }; return w;
  }
  /** Somebody a few points tall: a mesh of a few hundred triangles, that also does for shadows as coarse as theirs. */
  private shrink(name: string) {
    const p = this.data.parts[name], g = afar(p.low, name[0] === '@' ? 0.05 : name === 'horse' ? 0.1 : 0.072); if (g === p.low) { this.far[name] = this.draw[name][2]; return; }
    this.far[name] = this.draw[name][3] = this.slot(name, g, this.dyed[name].off!); this.shade[name][1] = this.slot(name, twin(g), this.dyed[name].shade!, true);
  }
  /** What a person brings along: the tone of their skin, against that of the pictures, and the dye of a second garment. */
  own(row: number, parts: string[], tint: Tint) { const s = LOOKS[parts.find((p) => p[0] === '@')?.slice(1) ?? '']?.skin, l = (v: number, b: number) => (s ? Math.pow((v * TAN) / b, 2.2) : 1); this.set(row, 3, l(s?.[0] ?? 0, 194), l(s?.[1] ?? 0, 150), l(s?.[2] ?? 0, 128), Math.floor(Math.abs(Math.sin(tint[0] * 91.7 + tint[1] * 47.3 + tint[2] * 23.9)) * 997) % DYES.length); }
  /** Where the matrix of a bone starts. */
  place(row: number, bone: number) { return (row * WIDTH + bone * 3) * 4; }
  /** The pose just written is also the one of a frame ago: whoever has just appeared does not come from anywhere. */
  still(row: number) { this.stilled.push(row); }
  /** Skin, dyes and wounds of one row lent to another, which is seen from within. */
  dress(row: number, body: number) { const a = this.place(row, STRIDE), b = this.place(body, STRIDE); this.bones.copyWithin(a, b, b + 16); this.bones[a + 4] *= 0.25; this.bones[a + 5] *= 0.5; this.set(row, 2, 0, 0, 4, 0); }
  /** One row of the bone texture per living figure. */
  alloc() { const r = this.free.pop(); if (r === undefined) return -1; this.used = Math.max(this.used, r + 1); return r; }
  release(r: number) { if (r >= 0) this.free.push(r); }
  /** Heads are put together the first time someone wears them. */
  head(who: string) { const k = `@${who}`; if (this.draw[k]) return false; this.add(k, this.data.carve(k)); return true; }
  /** One more head ready; false when there are none left. */
  idle() { if (Object.keys(LOOKS).some((k) => this.head(k))) return true; for (const k in UNDER) if (!this.draw['+' + k]) { this.add('+' + k, this.data.carve('+' + k)); return true; } return false; }
  begin() {
    this.there.fill(0);
    for (let i = 0; i < this.drawn.length; i++) { const d = this.drawn[i]; d.n = 0; d.fresh = false; } const t = this.tex; this.ub.value = this.tex = this.past; this.past = t; this.fresh = true;
    for (const k of this.wish) { this.wish.delete(k); this.shrink(k); break; }
  }
  /** Before each picture: with no new poses since the last one, nobody has moved. */
  settle() { this.was.value = this.fresh ? this.past : this.tex; this.fresh = false; }
  /** Somebody wears or carries this. `near`: from so close that the facets of cloth would show. */
  push(part: string, row: number, level: Level, near = false) {
    if (part.startsWith('@')) this.head(part.slice(1)); else if (part.startsWith('+') || part === 'antlers') { if (!this.draw[part]) this.add(part, this.data.carve(part)); } const d = this.draw[part], shade = this.shade[part];
    if (shade) { this.there[row] = 1; const plain = this.view.coarse; if ((plain || level > 2) && !this.far[part]) this.wish.add(part); enlist(shade[plain || level > 2 ? 1 : 0], row); }
    if (near) { const f = this.near[part]; if (f === undefined) this.round(part); else if (f) { enlist(f, row); return; } }
    enlist(d[level], row);
  }
  set(row: number, slot: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, x: number, y: number, z: number, w: number) {
    const o = (row * WIDTH + STRIDE * 3 + slot) * 4;
    this.bones[o] = x; this.bones[o + 1] = y; this.bones[o + 2] = z; this.bones[o + 3] = w;
  }
  end() {
    for (let i = 0; i < this.drawn.length; i++) { const d = this.drawn[i], m = d.mesh; if (!m) { if (d.n) d.order!.push(d); } else if ((m.visible = d.n > 0)) { d.g.instanceCount = d.n; if (d.fresh) d.rows.needsUpdate = true; } } this.troupe?.send();
    this.send(this.tex, 0, this.used); for (const r of this.stilled) this.send(this.past, r, 1); this.stilled.length = 0;
  }
  /** Sends some rows of the poses to one of the two textures. */
  private send(t: T.DataTexture, row: number, rows: number) {
    const { gl } = this.view, G = gl.getContext() as WebGL2RenderingContext, card = (gl.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture, S = gl.state as T.WebGLState & { pixelStorei(what: number, how: number | boolean): void }; if (!card || !rows) return;
    S.activeTexture(G.TEXTURE0); S.bindTexture(G.TEXTURE_2D, card); S.pixelStorei(G.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(G.UNPACK_ALIGNMENT, 4); G.texSubImage2D(G.TEXTURE_2D, 0, 0, row, WIDTH, rows, G.RGBA, G.FLOAT, this.bones, row * WIDTH * 4);
  }
  /** Skin matrices of `count` bones from `first` on: world rotations and places against the rest pose. */
  skin(row: number, first: number, count: number, q: Float32Array, p: Float32Array, rq: ArrayLike<number>, rp: ArrayLike<number>, s: number) { for (let b = first; b < first + count; b++) this.write(row, b, q, b * 4, p, b * 3, rq, rp, s); }
  /** Skin matrix from a world rotation and place, and the inverse rest pose. */
  write(row: number, bone: number, q: Float32Array, qo: number, p: Float32Array, po: number, rq: ArrayLike<number>, rp: ArrayLike<number>, s: number) {
    // qs = q * conj(rest)
    const ax = q[qo], ay = q[qo + 1], az = q[qo + 2], aw = q[qo + 3], bx = -rq[bone * 4], by = -rq[bone * 4 + 1], bz = -rq[bone * 4 + 2], bw = rq[bone * 4 + 3];
    const x = ax * bw + aw * bx + ay * bz - az * by, y = ay * bw + aw * by + az * bx - ax * bz, z = az * bw + aw * bz + ax * by - ay * bx, w = aw * bw - ax * bx - ay * by - az * bz;
    const m0 = (1 - 2 * (y * y + z * z)) * s, m1 = 2 * (x * y - w * z) * s, m2 = 2 * (x * z + w * y) * s, m3 = 2 * (x * y + w * z) * s, m4 = (1 - 2 * (x * x + z * z)) * s, m5 = 2 * (y * z - w * x) * s, m6 = 2 * (x * z - w * y) * s, m7 = 2 * (y * z + w * x) * s, m8 = (1 - 2 * (x * x + y * y)) * s;
    const rx = rp[bone * 3], ry = rp[bone * 3 + 1], rz = rp[bone * 3 + 2], o = (row * WIDTH + bone * 3) * 4, B = this.bones;
    B[o] = m0; B[o + 1] = m1; B[o + 2] = m2; B[o + 3] = p[po] - (m0 * rx + m1 * ry + m2 * rz);
    B[o + 4] = m3; B[o + 5] = m4; B[o + 6] = m5; B[o + 7] = p[po + 1] - (m3 * rx + m4 * ry + m5 * rz);
    B[o + 8] = m6; B[o + 9] = m7; B[o + 10] = m8; B[o + 11] = p[po + 2] - (m6 * rx + m7 * ry + m8 * rz);
  }
}
