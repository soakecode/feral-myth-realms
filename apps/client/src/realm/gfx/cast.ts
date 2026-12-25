import * as T from 'three';
import { depthMaterial, material, U } from './glsl.js';
import { face, LOOKS, TAN, WAYS } from './faces.js';
import { antlers } from './deer.js';
import type { Kind, Rig } from './beast.js';
import { hair, UNDER, type Hair } from './coats.js';
import { MOVES, write, type Move } from './gait.js';
import { pack, type Pack } from './packs.js';
import { MOVING, type View } from './view.js';

interface MeshMeta { n: number; i: number; l: number; o: [number, number, number]; s: number; /** Triangles of the middle level, and the sheet with its pictures. */ d?: number; k?: number; /** An arm only its owner sees: there is another in the mirror. */ v?: number }
interface Meta {
  human: { bones: string[]; parent: number[]; rest: number[][]; offset: number[][]; animated: number };
  /** Joints of the animals at rest. */ rigs: Record<Kind, Rig>; hand: number[][][];
  clips: Array<{ name: string; dur: number; n: number; loop: number }>;
  frames: number;
  meshes: Record<string, MeshMeta>;
  sheets: number;
}
export interface Clip { name: string; dur: number; n: number; loop: boolean; start: number; /** Still to be written. */ raw?: Move }
interface Part { /** Only ever drawn against the eye. */ near?: boolean; full: T.InstancedBufferGeometry; mid?: T.InstancedBufferGeometry; low: T.InstancedBufferGeometry }

/** Everything decoded from cast.bin: geometry with two index levels, skeleton and packed clips. */
export class CastData {
  readonly parts: Record<string, Part> = {};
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
  /** Joints of the fingers of a sculpted hand at rest: little one first, thumb last, knuckle to tip. */ readonly hand: number[][][];

  static async load(url: string): Promise<CastData> {
    const r = await fetch(url);
    if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
    return new CastData(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  }

  constructor(raw: Uint8Array) {
    const hl = new DataView(raw.buffer).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))) as Meta;
    let at = 4 + hl;
    const get16 = (count: number, stride: number, out: Int16Array | Uint16Array, step = stride) => {
      const lo = raw.subarray(at, at + count * stride), hi = raw.subarray(at + count * stride, at + 2 * count * stride);
      at += 2 * count * stride;
      for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const z = lo[c * count + i] | (hi[c * count + i] << 8); p = (p + ((z >>> 1) ^ -(z & 1))) & 0xffff; out[i * step + c] = p; } }
    };
    const get8 = (count: number, stride: number) => {
      const o = new Uint8Array(count * stride), s = raw.subarray(at, at + count * stride);
      at += count * stride;
      for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) o[i * stride + c] = p = (p + s[c * count + i]) & 255; }
      return o;
    };
    const H = meta.human, NB = (this.NB = H.animated), w = 3 + NB * 3, fr = new Int16Array(meta.frames * w);
    this.bones = H.bones; this.rigs = meta.rigs; this.parent = H.parent; this.sheets = meta.sheets; this.hand = meta.hand;
    get16(meta.frames, w, fr);
    const all = meta.frames + MOVES.reduce((s, m) => s + m.n, 0); this.pos = new Float32Array(all * 3);
    this.quat = new Float32Array(all * NB * 4);
    for (let f = 0; f < meta.frames; f++) {
      for (let c = 0; c < 3; c++) this.pos[f * 3 + c] = fr[f * w + c] / 8192;
      for (let b = 0; b < NB; b++) { const o = f * w + 3 + b * 3, x = fr[o] / 32767, y = fr[o + 1] / 32767, z = fr[o + 2] / 32767; this.quat.set([x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))], (f * NB + b) * 4); }
    }
    let start = 0;
    for (const c of meta.clips) { this.clips[c.name] = { name: c.name, dur: c.dur, n: c.n, loop: !!c.loop, start }; start += c.n; }
    for (const m of MOVES) { this.clips[m.name] = { name: m.name, dur: m.dur, n: m.n, loop: m.loop, start, raw: m }; start += m.n; }
    // rest pose in model space
    const n = H.bones.length;
    this.offset = new Float32Array(H.offset.flat()); this.restQ = new Float32Array(n * 4); this.restP = new Float32Array(n * 3);
    const q = Array.from({ length: n }, () => new T.Quaternion()), p = Array.from({ length: n }, () => new T.Vector3());
    for (let i = 0; i < n; i++) {
      const l = new T.Quaternion().fromArray(H.rest[i]), o = new T.Vector3().fromArray(H.offset[i]), a = H.parent[i];
      if (a < 0) { q[i].copy(l); p[i].copy(o); } else { q[i].copy(q[a]).multiply(l); p[i].copy(o).applyQuaternion(q[a]).add(p[a]); }
      q[i].toArray(this.restQ, i * 4); p[i].toArray(this.restP, i * 3);
    }
    for (const [name, m] of Object.entries(meta.meshes)) {
      const pos = new Uint16Array(m.n * 4); get16(m.n, 3, pos, 4);
      if (m.k !== undefined) {
        this.sheet[name] = m.k;
        const quat = new Int8Array(get8(m.n, 4).buffer), uv = new Uint16Array(m.n * 2); get16(m.n, 2, uv); const kind = get8(m.n, 1), mat = new Uint8Array(m.n * 4), bi = get8(m.n, 4), bw = get8(m.n, 4), ix = [m.i, m.d!, m.l].map((c) => { const a = new Uint16Array(c); get16(c, 1, a); return a; }); for (let i = 0; i < m.n; i++) { mat[i * 4] = kind[i] & 15; mat[i * 4 + 1] = m.k; mat[i * 4 + 2] = kind[i] >> 4; }
        const A: Record<string, T.BufferAttribute> = { position: new T.BufferAttribute(pos, 4, true), aQ: new T.BufferAttribute(quat, 4, true), aUV: new T.BufferAttribute(uv, 2, true), aMat: new T.BufferAttribute(mat, 4, true), aB: new T.BufferAttribute(bi, 4, true), aW: new T.BufferAttribute(bw, 4, true) };
        const cut = (a: Uint16Array, from = A, o = m.o) => { const g = new T.InstancedBufferGeometry(); for (const k in from) g.setAttribute(k, from[k]); g.setIndex(new T.BufferAttribute(a, 1)); g.instanceCount = 0; g.userData = { o, s: m.s * 65535, worn: true }; return g; };
        if (m.v) {
          // the other arm is the same one in a mirror: places, slopes and the order of the corners turn over
          const p = pos.slice(), q = quat.slice(), k = mat.slice(), t = ix[0].slice(); for (let i = 0; i < m.n; i++) { const j = i * 4; p[j] = 65535 - p[j]; q[j] = quat[j + 2]; q[j + 1] = quat[j + 3]; q[j + 2] = quat[j]; q[j + 3] = quat[j + 1]; k[i * 4 + 1] += 100; } for (let i = 0; i < t.length; i += 3) { const a = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = a; }
          const near = cut(ix[0]), other = cut(t, { ...A, position: new T.BufferAttribute(p, 4, true), aQ: new T.BufferAttribute(q, 4, true), aMat: new T.BufferAttribute(k, 4, true) }, [-m.o[0] - m.s * 65535, m.o[1], m.o[2]]); this.parts[name] = { near: true, full: near, low: near }; this.parts[name + 'R'] = { near: true, full: other, low: other }; continue;
        }
        this.parts[name] = { full: cut(ix[0]), mid: cut(ix[1]), low: cut(ix[2]) }; continue;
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
  rehearse() { for (const k in this.clips) if (this.clips[k].raw) { this.clip(k); return true; } return false; }
}

const ROWS = 192, STRIDE = 24, WIDTH = STRIDE * 3 + 4;
/** Dyes for a second garment: walnut, madder, weld, woad, moss, charcoal, chestnut, sand, sloe, rust, bone, peat. */
const DYES = [[0.36, 0.215, 0.115], [0.46, 0.105, 0.065], [0.7, 0.45, 0.15], [0.135, 0.195, 0.33], [0.215, 0.245, 0.1], [0.135, 0.13, 0.135], [0.27, 0.135, 0.07], [0.74, 0.58, 0.38], [0.17, 0.125, 0.21], [0.52, 0.21, 0.085], [0.95, 0.86, 0.68], [0.17, 0.12, 0.085]];
const VERT = /* glsl */ `
in vec4 aMat;in vec4 aB;in vec4 aW;in float aRow;
#ifdef WORN
in vec4 aQ;in vec2 aUV;out vec3 vT;out vec3 vB;out vec4 vUV;flat out float vL;flat out vec3 vDye;flat out vec3 vSkin;
const vec3 DYES[${DYES.length}]=vec3[${DYES.length}](${DYES.map((c) => `vec3(${c.map((v) => v.toFixed(3))})`)});
#else
in vec2 aN;in vec4 aCol;out vec4 vCol;out float vAO;out vec3 vRN;out vec2 vSt;flat out float vWay;
#endif
uniform highp sampler2D uBones;uniform vec3 uO;uniform float uS;
#ifndef DEPTH
uniform highp sampler2D uWas;uniform mat4 uPastVP,uLens,uPastLens;uniform vec2 uJit;out vec3 vNow;out vec3 vThen;
#endif
out vec2 vHide;flat out vec2 vSeen;
out vec3 vP;out vec3 vN;flat out float vM;out vec3 vR;flat out vec4 vTint;flat out vec4 vFx;
void main(){
  vec4 mt=floor(aMat*255.+.5),bn=floor(aB*255.+.5);
  int r=int(aRow+.5);vec3 p=uO+position.xyz*uS;
  #ifdef WORN
  if(mt.x>3.5&&mt.x<4.5&&bn.x>2.5&&bn.x<3.5&&aW.x>.5)p.xz=vec2(p.x*.78,p.z*.78-.004); // the neck of the clothes stays inside them and inside that of the head
  vec4 g=normalize(aQ);vec3 rt=vec3(1.-2.*(g.y*g.y+g.z*g.z),2.*(g.x*g.y+g.z*g.w),2.*(g.x*g.z-g.y*g.w)),rb=vec3(2.*(g.x*g.y-g.z*g.w),1.-2.*(g.x*g.x+g.z*g.z),2.*(g.y*g.z+g.x*g.w)),n=cross(rt,rb)*(mt.y>99.?-1.:1.);
  #else
  vec2 e=aN*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);n=normalize(n);
  #endif
  vec4 a=vec4(0.),b=a,c=a;
  #ifndef DEPTH
  vec4 a0=a,b0=a,c0=a;
  #endif
  for(int i=0;i<3;i++){float w=aW[i];if(w<=0.)continue;int k=int(bn[i]+.5)*3;a+=w*texelFetch(uBones,ivec2(k,r),0);b+=w*texelFetch(uBones,ivec2(k+1,r),0);c+=w*texelFetch(uBones,ivec2(k+2,r),0);
    #ifndef DEPTH
    a0+=w*texelFetch(uWas,ivec2(k,r),0);b0+=w*texelFetch(uWas,ivec2(k+1,r),0);c0+=w*texelFetch(uWas,ivec2(k+2,r),0);
    #endif
  }
  if(bn.w>99.){vec4 f=texelFetch(uBones,ivec2(${STRIDE * 3 + 2},r),0);if(bn.w<100.5){p.y-=f.x*aW.w*.0105;p.z-=f.x*aW.w*.0035;}else{p.y-=f.y*pow(aW.w,1.35)*.0096;p.z+=f.y*aW.w*(1.-aW.w)*.0115;}}
  float ws=1./max(.001,aW.x+aW.y+aW.z);a*=ws;b*=ws;c*=ws;
  vec4 q=vec4(p,1.);vP=vec3(dot(a,q),dot(b,q),dot(c,q));vN=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
  vM=mt.x;vR=p;
  #ifdef WORN
  vT=vec3(dot(a.xyz,rt),dot(b.xyz,rt),dot(c.xyz,rt));vB=vec3(dot(a.xyz,rb),dot(b.xyz,rb),dot(c.xyz,rb));vUV=vec4(aUV,dot(p,rt),dot(p,rb));vL=mod(mt.y,100.);vec4 own=texelFetch(uBones,ivec2(${STRIDE * 3 + 3},r),0);vSkin=own.rgb;vDye=DYES[int(own.a+.5)];
  #else
  vCol=aCol;vAO=mt.y/255.;vRN=n;vM=mod(mt.x,16.);vWay=floor(mt.x/16.);vSt=vec2(bn.z/255.,bn.w/98.);
  #endif
  vTint=texelFetch(uBones,ivec2(${STRIDE * 3},r),0);vFx=texelFetch(uBones,ivec2(${STRIDE * 3 + 1},r),0);
  // looking out of this very head: what the eyes cannot see is left out of the picture, never out of the shadow
  vSeen=texelFetch(uBones,ivec2(${STRIDE * 3 + 2},r),0).zw;vHide=vec2(0.);
  #ifdef DEPTH
  if(vSeen.x>3.5){gl_Position=vec4(2.,2.,2.,1.);return;} // arms drawn against the eye: the body already casts their shadow
  #else
  if(vSeen.x>.5&&vSeen.x<3.5){float up=0.,tor=0.,all=0.;for(int i=0;i<3;i++){float w=aW[i]*ws;int k=int(bn[i]+.5);if(k==3||k>19)all+=w;else if(k==4||k==8)up+=w;else if(k<3)tor+=w;else if(k<12&&vSeen.x>1.5)all+=w;}
    if(vSeen.x>1.5)all+=up;vHide=vec2(vSeen.x>2.5?1.:all,tor*.17+up*.68);
    #ifndef WORN
    if(vWay>5.5)vHide.x=1.; // locks of a pelt on the wearer's own shoulders
    #endif
  }
  #endif
  #ifndef DEPTH
  vec3 was=vec3(dot(a0,q),dot(b0,q),dot(c0,q))*ws;
  if(vSeen.x>3.5){ // told from the eye and seen through a lens of their own, before anything else
    vec4 l=uLens*vec4(mat3(viewMatrix)*vP,1.);vNow=l.xyw;vThen=(uPastLens*vec4(was,1.)).xyw;l.z=-l.w+(l.z+l.w)*.04;l.xy+=uJit*l.w;gl_Position=l;vP+=cameraPosition;return;
  }
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
  #ifndef DEPTH
  #ifdef WORN
  if(mt.z>0.){vec4 l=viewMatrix*vec4(vP,1.);l.z-=mt.z*.0055;l=projectionMatrix*l;gl_Position.z=l.z/l.w*gl_Position.w;} // what lies under the clothes stays behind them, however they fold
  #endif
  vNow=vec3(gl_Position.xy-uJit*gl_Position.w,gl_Position.w);vThen=(uPastVP*vec4(was,1.)).xyw;
  #endif
}`;
const FRAG = /* glsl */ `
in vec3 vNow;in vec3 vThen;in vec2 vHide;flat in vec2 vSeen;in vec3 vP;in vec3 vN;flat in float vM;in vec3 vR;flat in vec4 vTint;flat in vec4 vFx;
#ifdef WORN
in vec3 vT;in vec3 vB;in vec4 vUV;flat in float vL;flat in vec3 vDye;flat in vec3 vSkin;uniform sampler2DArray uWearC,uWearN;
#else
in vec4 vCol;in float vAO;in vec3 vRN;in vec2 vSt;flat in float vWay;
// where strands run to: the whorl, the tie, the bun, the plait, the chin, the lip
const vec3 WAY[6]=vec3[6](${WAYS.map((w) => `vec3(${w.map((x) => x.toFixed(4)).join()})`).join()});
#endif
uniform sampler2DArray uDetail;
const vec4 K[14]=vec4[14](vec4(.92,0.,6.5,.55),vec4(.58,0.,5.5,.6),vec4(.36,.92,3.6,.5),vec4(.95,0.,5.,.9),vec4(.52,0.,7.,.4),vec4(.72,0.,4.,.6),vec4(.44,.85,7.5,.9),vec4(.86,0.,3.,.8),vec4(.4,0.,1.,0.),vec4(.6,0.,5.,.5),vec4(.56,0.,7.,.5),vec4(.1,0.,4.,.05),vec4(.55,0.,15.,.1),vec4(.5,0.,13.,.22));
void main(){
  int m=int(vM+.5);vec4 k=K[m];float ly=m<9?vM:m==12?3.:m==13?1.:vM-6.;
  // ends of hair: thin out strand by strand. Dropped at the very end, so the pixels beside them still have good slopes
  bool gone=vHide.x>.42||(vHide.y>0.&&distance(vP,cameraPosition)<vHide.y)||(vSeen.y>0.&&DITHER<vSeen.y);float far=smoothstep(26.,7.,distance(vP,cameraPosition));
  #ifdef WORN
  // sculpted relief, shade and colour come from the pictures; the weave, the grain and the rings repeat over them
  vec4 pc=texture(uWearC,vec3(vUV.xy,vL)),pn=texture(uWearN,vec3(vUV.xy,vL));vec3 d=texture(uDetail,vec3(vUV.zw*k.z,ly)).rgb;if(m==4)m=10;
  vec2 nt=pn.xy*2.-1.+(d.xy*2.-1.)*k.w*far*.75;vec3 n=normalize(normalize(vT)*nt.x+normalize(vB)*nt.y+normalize(vN)*sqrt(max(.03,1.-dot(nt,nt))));if(!gl_FrontFacing)n=-n;
  float dyed=sat((pc.a-.65)*2.857),other=sat(1.-abs(pc.a-.35)*3.333),bare=sat(1.-pc.a*2.857);vec3 c=pc.rgb*pc.rgb;c=mix(c,c*vTint.rgb*1.12,dyed);c=mix(c,c*vDye,other);if(m==10)c*=vSkin;
  c*=mix(1.,.66+.72*d.z,far*(m==8?0.:m==10?.3:m==12?.1:m==13?.35:.8));float metal=bare*.93,rough=clamp(pn.w+(d.z-.5)*-.26*far,.16,1.),ao=pn.z;c*=1.+.18*metal;
  #else
  vec3 run=vec3(0.),hn=vec3(.5);
  if(m==9){ // hair: how far round and how far along a strand this is, and which way it runs
    vec3 X=dFdx(vR),Y=dFdy(vR),px=dFdx(vP),py=dFdy(vP);vec2 h,own=vSt*vec2(vWay>8.5?.26:vWay>7.5?.72:vWay>6.5?.17:.036,vWay>8.5?.5:.3);
    {vec3 G=WAY[vWay>5.5?0:int(vWay+.5)],e=normalize((vR-vec3(0.,1.69,.014))*vec3(1.54,1.,1.2)),B=vec3(0.,G.z,-G.y);float q=dot(e,G);h=vec2(atan(e.x,dot(e,B))*.159155,acos(clamp(q,-1.,1.))*.3);
      vec3 f=G-e*q;float a=dot(X,X),b=dot(X,Y),d=dot(Y,Y),u=dot(f,X),v=dot(f,Y);run=px*(u*d-v*b)+py*(v*a-u*b);}
    vec2 hx=dFdx(h),hy=dFdy(h),ox=dFdx(own),oy=dFdy(own);hx.x-=round(hx.x);hy.x-=round(hy.x);
    if(vWay>5.5){vec3 N=normalize(vN),a=cross(py,N),b=cross(N,px);run=a*ox.y+b*oy.y;if(vWay>8.5){h=own;hx=ox;hy=oy;}}else{own=h;ox=hx;oy=hy;}
    run/=max(length(run),1e-9);
    const vec2 F0=vec2(30.,1.),F1=vec2(9.,1.7),F2=vec2(3.,2.6);
    hn=vec3(textureGrad(uNoise,own*F0,ox*F0,oy*F0).g,textureGrad(uNoise,h*F1+.31,hx*F1,hy*F1).g,textureGrad(uNoise,h*F2+.7,hx*F2,hy*F2).r);
    if(vCol.a<.97)gone=gone||vCol.a<.1+.82*sat((hn.x*.5+hn.y*.5-.5)*2.6+.5);
  }
  vec3 b=abs(vRN);vec2 u=b.x>max(b.y,b.z)?vR.zy:b.y>b.z?vR.xz:vR.xy;u*=k.z;
  vec3 d=texture(uDetail,vec3(u,ly)).rgb;
  vec3 n=normalize(vN),t,bt;if(!gl_FrontFacing)n=-n;
  tangents(n,vP,u,t,bt);t=normalize(t+1e-7);bt=normalize(bt+1e-7);
  vec2 dn=(d.xy*2.-1.)*k.w*far;float close=m==10?smoothstep(6.,1.4,distance(vP,cameraPosition)):0.;if(close>0.){vec3 e=texture(uDetail,vec3(u*4.7+.3,4.)).rgb;dn+=(e.xy*2.-1.)*.62*close;d.z=mix(d.z,d.z*.6+e.z*.4,close);}if(m!=9)n=normalize(n+t*dn.x+bt*dn.y);
  else{float hh=(hn.x*.0007+hn.y*.0021)*smoothstep(9.,2.,distance(vP,cameraPosition));vec3 sx=dFdx(vP),sy=dFdy(vP),a=cross(sy,n),b=cross(n,sx);float dt=dot(sx,a);n=normalize(abs(dt)*n-sign(dt)*(dFdx(hh)*a+dFdy(hh)*b));}
  vec3 c=vCol.rgb;c*=c;if(m<9)c=mix(c,c*vTint.rgb,vCol.a);
  c*=mix(1.,.62+.8*d.z,far*(m==8||m==11||m==9?0.:m==10?.32:.8));if(m==9){c*=(.3+1.4*hn.x)*(.45+1.1*hn.y)*(.7+.6*hn.z);if(vWay>9.5)c*=vTint.rgb;}
  float metal=k.y,rough=clamp(k.x+(d.z-.5)*-.28*far,.18,1.);if(m==10)rough+=.05-.27*vCol.a; // lips, brow and nose shine
  if(metal>.5){c*=1.18;}
  float ao=vAO*vAO*.35+vAO*.65;
  #endif
  // blood shows through the skin in patches, and is yellower where there is less of it
  if(m==10){float q=texture(uNoise,vR.xy*7.+vR.z*5.3).r*.62+texture(uNoise,vR.zy*23.+vR.x*17.).g*.38;c*=mix(vec3(1.),mix(vec3(1.05,1.035,.96),vec3(1.05,.83,.79),smoothstep(.41,.6,q)),.72*far);}
  // above one it is no longer water: rime that starts where the noise says and settles on what faces up
  float ice=max(vFx.z-1.,0.),wet=ice>0.?ice*.4:vFx.z;rough=mix(rough,.22,wet*.7);c*=1.-wet*.35;
  if(ice>0.){float q=texture(uNoise,vR.xy*2.3+vR.z*1.7).r*.7+texture(uNoise,vR.zy*11.).g*.3;ice*=smoothstep(.62,.3,q-n.y*.16-ice*.1);c=mix(c,vec3(.46,.64,.76),ice*.7);rough=mix(rough,.2,ice);metal*=1.-ice*.85;}
  // blood splashes gather with damage taken
  float bl=vFx.y>0.?smoothstep(1.-vFx.y*.55,1.05-vFx.y*.4,texture(uNoise,vR.xy*1.7+vR.z*1.3+vTint.a).r+.12):0.;c=mix(c,vec3(.13,.006,.004),bl*.88);rough=mix(rough,.25,bl*.6);
  vec3 V=normalize(cameraPosition-vP);float sh=shadowAt(vSeen.x>3.5?vP+uSunDir*.5:vP,n);roomAt(vP);
  vec3 o=light(c,n,vP,rough,metal,ao,(m==0||m==3||m==9?.35:m==12?.12:0.)*(1.-metal),sh);
  if(m==10){float nl=dot(n,uSunDir);o+=c*vec3(1.,.36,.2)*(uSunCol*sh*exp(-pow((nl-.04)/.28,2.))*.1+uAmbient*gRoom*(1.-ao)*.14);}
  #ifndef WORN
  if(m==9){ // two sheens along the strands: a pale one nearer the tip and one of their own colour
    vec3 N=normalize(vN),hv=normalize(uSunDir+V);float k=(hn.x-.5)*.55+(hn.y-.5)*.3,a=dot(normalize(run+N*(k-.1)),hv),b=dot(normalize(run+N*(k+.17)),hv);
    o+=uSunCol*sh*ao*sat(dot(N,uSunDir)*.8+.35)*(vec3(.04)*pow(max(0.,1.-a*a),60.)+c*1.25*pow(max(0.,1.-b*b),16.));
    float fl=length(gFlame);if(fl>.004){hv=normalize(gFlame/fl+V);a=dot(normalize(run+N*(k-.1)),hv);b=dot(normalize(run+N*(k+.17)),hv);o+=gBlaze*ao*sat(dot(N,gFlame/fl)*.8+.35)*(vec3(.035)*pow(max(0.,1.-a*a),60.)+c*.9*pow(max(0.,1.-b*b),16.));}
  }
  #endif
  if(m==11){vec3 kl=normalize(V+vec3(0.,.75,0.)+cross(V,vec3(0.,1.,0.))*.45);o+=vec3(1.1,1.12,1.18)*(length(uAmbient)*gRoom*.6+.35)*smoothstep(.965,.985,dot(n,kl));}
  float rim=pow(1.-sat(dot(n,V)),3.5);o+=c*(uAmbient*1.3*gRoom+uSunCol*.32*sh*sat(dot(-V,uSunDir)+.35))*rim*ao*(1.+ice*2.5);
  if(m==8)o=c*(3.4+vFx.w*7.+.7*sin(uTime*3.));
  o=mix(o,vec3(2.4,1.8,1.3),vFx.x*.26+vFx.x*rim*.8);
  if(vFx.w<0.){float q=texture(uNoise,vR.xy*1.1+vR.z).r+(1.-vR.y*.2)*.0,e=-vFx.w*.8+.12;if(q<e)discard;o=mix(vec3(5.,1.5,.3),o,smoothstep(e,e+.05,q));}
  if(gone)discard;o=o.x+o.y+o.z<1e4?min(o,vec3(30.)):c*uAmbient;
  outColor=vec4(applyFog(o,vP),moved((vThen.xy/vThen.z-vNow.xy/vNow.z)*.5));
}`;

export type Tint = [number, number, number];
interface Slot { mesh: T.Mesh; rows: T.InstancedBufferAttribute; n: number }
/** 0 up close, 1 across a yard, 2 far away. */ export type Level = 0 | 1 | 2;
export class CastRenderer {
  readonly bones = new Float32Array(ROWS * WIDTH * 4);
  private readonly tex: T.DataTexture;
  private readonly free: number[] = [];
  private readonly draw: Record<string, [Slot, Slot, Slot]> = {}; private readonly drawn: Slot[] = [];
  private used = 0; private readonly ub: { value: T.Texture };

  constructor(private readonly view: View, readonly data: CastData) {
    this.tex = new T.DataTexture(this.bones, WIDTH, ROWS, T.RGBAFormat, T.FloatType);
    this.tex.minFilter = this.tex.magFilter = T.NearestFilter;
    for (let i = ROWS - 1; i >= 0; i--) this.free.push(i);
    this.ub = { value: this.tex }; for (const [name, p] of Object.entries(data.parts)) this.add(name, p);
  }
  private add(name: string, p: Part) {
    const slots: Slot[] = []; for (const g of p.near ? [p.full] : p.mid ? [p.full, p.mid, p.low] : [p.full, p.low]) {
      const rows = new T.InstancedBufferAttribute(new Float32Array(96), 1);
      rows.setUsage(T.DynamicDrawUsage);
      g.setAttribute('aRow', rows);
      const uni = { uBones: this.ub, uWas: this.was, uO: { value: new T.Vector3().fromArray(g.userData.o) }, uS: { value: g.userData.s }, uDetail: U.uDetail }, defines: Record<string, number> = g.userData.worn ? { WORN: 1 } : {};
      const mesh = new T.Mesh(g, material({ vert: VERT, frag: FRAG, uniforms: uni, defines, side: T.FrontSide }));
      if (name === 'cape' || name === 'wizardHat') { const m = mesh.material; mesh.onBeforeRender = () => { m.side = T.DoubleSide; }; mesh.onAfterRender = () => { m.side = T.FrontSide; }; } // both faces drawn with the shader of one: the driver need not build it twice
      mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
      mesh.layers.set(MOVING); if (!p.near) this.view.cast(mesh, depthMaterial({ vert: VERT, uniforms: uni, defines })); this.view.scene.add(mesh);
      const s = { mesh, rows, n: 0 }; this.drawn.push(s); slots.push(s);
    }
    this.draw[name] = [slots[0], slots[1], slots[slots.length - 1]];
  }
  /** A lighter build cut from the same mesh, for people who do not fight: `soldier~`. */
  private lean(name: string) {
    const D = this.data, src = D.parts[name.slice(0, -1)], g0 = src.full, P = g0.getAttribute('position').array as Uint16Array, B = g0.getAttribute('aB').array as Uint8Array, W = g0.getAttribute('aW').array as Uint8Array, o = g0.userData.o as number[], s = (g0.userData.s as number) / 65535, R = D.restP, out = new Uint16Array(P.length);
    const girth: Array<[RegExp, number, number]> = [[/^hips/, 0.93, 0.92], [/^spine/, 0.88, 0.9], [/^chest/, 0.91, 0.9], [/^(upper|lower)arm/, 0.88, 0], [/^hand/, 0.93, 0], [/^(upper|lower)leg/, 0.92, 0]];
    const bones = D.bones.map((b, i) => { const g = girth.find((q) => q[0].test(b)), k = D.parent.indexOf(i), d = k < 0 ? [0, 1, 0] : [0, 1, 2].map((c) => R[k * 3 + c] - R[i * 3 + c]), l = Math.hypot(...d) || 1; return { x: g?.[1] ?? 1, z: g?.[2] ?? 1, d: d.map((v) => v / l) }; });
    for (let i = 0; i < P.length; i += 4) {
      const p = [0, 1, 2].map((c) => o[c] + P[i + c] * s), a = [0, 0, 0]; let sum = 0;
      for (let k = 0; k < 4; k++) {
        const w = W[i + k]; if (!w) continue; const b = B[i + k], q = bones[b]; sum += w; if (!q) { for (let c = 0; c < 3; c++) a[c] += w * p[c]; continue; }
        if (q.z) { a[0] += w * p[0] * q.x; a[1] += w * p[1]; a[2] += w * (R[b * 3 + 2] + (p[2] - R[b * 3 + 2]) * q.z); continue; }
        const r = [0, 1, 2].map((c) => p[c] - R[b * 3 + c]), t = r[0] * q.d[0] + r[1] * q.d[1] + r[2] * q.d[2]; for (let c = 0; c < 3; c++) a[c] += w * (R[b * 3 + c] + q.d[c] * t + (r[c] - q.d[c] * t) * q.x);
      }
      for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(65535, Math.round(((sum ? a[c] / sum : p[c]) - o[c]) / s)));
    }
    const pos = new T.BufferAttribute(out, 4, true), copy = (g1: T.InstancedBufferGeometry) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', pos); for (const n of ['aQ', 'aUV', 'aMat', 'aB', 'aW']) g.setAttribute(n, g1.getAttribute(n)); g.setIndex(g1.index); g.instanceCount = 0; g.userData = g1.userData; return g; };
    this.add(name, (D.parts[name] = { full: copy(src.full), mid: copy(src.mid!), low: copy(src.low) }));
  }
  /** What a person brings along: the tone of their skin, against that of the pictures, and the dye of a second garment. */
  own(row: number, parts: string[], tint: Tint) { const s = LOOKS[parts.find((p) => p[0] === '@')?.slice(1) ?? '']?.skin, l = (v: number, b: number) => (s ? Math.pow((v * TAN) / b, 2.2) : 1); this.set(row, 3, l(s?.[0] ?? 0, 194), l(s?.[1] ?? 0, 150), l(s?.[2] ?? 0, 128), Math.floor(Math.abs(Math.sin(tint[0] * 91.7 + tint[1] * 47.3 + tint[2] * 23.9)) * 997) % DYES.length); }
  /** Where the matrix of a bone starts. */
  place(row: number, bone: number) { return (row * WIDTH + bone * 3) * 4; }
  /** The pose just written is also the one of a frame ago: whoever has just appeared does not come from anywhere. */
  still(row: number) { const a = row * WIDTH * 4; this.past.set(this.bones.subarray(a, a + WIDTH * 4), a); }
  /** Skin, dyes and wounds of one row lent to another, which is seen from within. */
  dress(row: number, body: number) { const a = this.place(row, STRIDE), b = this.place(body, STRIDE); this.bones.copyWithin(a, b, b + 16); this.bones[a + 4] *= 0.25; this.bones[a + 5] *= 0.5; this.set(row, 2, 0, 0, 4, 0); }
  /** One row of the bone texture per living figure. */
  alloc() { const r = this.free.pop(); if (r === undefined) return -1; this.used = Math.max(this.used, r + 1); return r; }
  release(r: number) { if (r >= 0) this.free.push(r); }
  /** Heads are sculpted the first time someone wears them. */
  head(who: string) { const k = `@${who}`; if (this.draw[k]) return false; const p = (this.data.parts[k] = face(LOOKS[who])); this.add(k, p); return true; }
  /** One more head ready; false when there are none left. */
  idle() { if (Object.keys(LOOKS).some((k) => this.head(k))) return true; for (const k in UNDER) if (!this.draw['+' + k]) { this.add('+' + k, (this.data.parts['+' + k] = hair(k as Hair, this.data.parts[UNDER[k as Hair]].full))); return true; } return false; }
  begin() { for (let i = 0; i < this.drawn.length; i++) this.drawn[i].n = 0; this.past.set(this.bones); this.pastTex.needsUpdate = this.fresh = true; }
  /** Everyone's pose a frame ago, to know how each point of them has moved. */
  private readonly past = new Float32Array(ROWS * WIDTH * 4); private readonly pastTex = new T.DataTexture(this.past, WIDTH, ROWS, T.RGBAFormat, T.FloatType); private readonly was: { value: T.Texture } = { value: this.pastTex }; private fresh = false;
  /** Before each picture: with no new poses since the last one, nobody has moved. */
  settle() { this.was.value = this.fresh ? this.pastTex : this.tex; this.fresh = false; }
  push(part: string, row: number, level: Level) {
    if (part.startsWith('@')) this.head(part.slice(1)); else if (part.startsWith('+')) { if (!this.draw[part]) this.add(part, (this.data.parts[part] = part.slice(1) in UNDER ? hair(part.slice(1) as Hair, this.data.parts[UNDER[part.slice(1) as Hair]].full) : pack(part.slice(1) as Pack))); } else if (part === 'antlers') { if (!this.draw[part]) this.add(part, (this.data.parts[part] = antlers())); } else if (part.endsWith('~') && !this.draw[part]) this.lean(part); const d = this.draw[part][level];
    if (d.n < 96) d.rows.array[d.n++] = row;
  }
  set(row: number, slot: 0 | 1 | 2 | 3, x: number, y: number, z: number, w: number) {
    const o = (row * WIDTH + STRIDE * 3 + slot) * 4;
    this.bones[o] = x; this.bones[o + 1] = y; this.bones[o + 2] = z; this.bones[o + 3] = w;
  }
  end() {
    for (let i = 0; i < this.drawn.length; i++) {
      const d = this.drawn[i]; d.mesh.visible = d.n > 0;
      (d.mesh.geometry as T.InstancedBufferGeometry).instanceCount = d.n;
      if (d.n) d.rows.needsUpdate = true;
    }
    this.tex.needsUpdate = true;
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
