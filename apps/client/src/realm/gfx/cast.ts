import * as T from 'three';
import { depthMaterial, material, U } from './glsl.js';
import { face, LOOKS } from './faces.js';
import { antlers, deer } from './deer.js';
import { pack, type Pack } from './packs.js';
import type { View } from './view.js';

interface MeshMeta { n: number; i: number; l: number; o: [number, number, number]; s: number }
interface Meta {
  human: { bones: string[]; parent: number[]; rest: number[][]; offset: number[][]; animated: number };
  beast: string[];
  clips: Array<{ name: string; dur: number; n: number; loop: number }>;
  frames: number;
  meshes: Record<string, MeshMeta>;
}
export interface Clip { name: string; dur: number; n: number; loop: boolean; start: number }
interface Part { full: T.InstancedBufferGeometry; low: T.InstancedBufferGeometry }

/** Everything decoded from cast.bin: geometry with two index levels, skeleton and packed clips. */
export class CastData {
  readonly parts: Record<string, Part> = {};
  readonly clips: Record<string, Clip> = {};
  readonly pos: Float32Array;
  readonly quat: Float32Array;
  readonly bones: string[];
  readonly beast: string[];
  readonly parent: number[];
  readonly restQ: Float32Array;
  readonly restP: Float32Array;
  readonly offset: Float32Array;
  readonly NB: number;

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
    this.bones = H.bones; this.beast = meta.beast; this.parent = H.parent;
    get16(meta.frames, w, fr);
    this.pos = new Float32Array(meta.frames * 3);
    this.quat = new Float32Array(meta.frames * NB * 4);
    for (let f = 0; f < meta.frames; f++) {
      for (let c = 0; c < 3; c++) this.pos[f * 3 + c] = fr[f * w + c] / 8192;
      for (let b = 0; b < NB; b++) { const o = f * w + 3 + b * 3, x = fr[o] / 32767, y = fr[o + 1] / 32767, z = fr[o + 2] / 32767; this.quat.set([x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))], (f * NB + b) * 4); }
    }
    let start = 0;
    for (const c of meta.clips) { this.clips[c.name] = { name: c.name, dur: c.dur, n: c.n, loop: !!c.loop, start }; start += c.n; }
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
      const nor = get8(m.n, 2), col = get8(m.n, 4), mat = get8(m.n, 2), bi = get8(m.n, 4), bw = get8(m.n, 4), idx = new Uint16Array(m.i), low = new Uint16Array(m.l);
      get16(m.i, 1, idx); get16(m.l, 1, low);
      const make = (ix: Uint16Array) => {
        const g = new T.InstancedBufferGeometry();
        g.setAttribute('position', A.p); g.setAttribute('aN', A.n); g.setAttribute('aCol', A.c); g.setAttribute('aMat', A.m); g.setAttribute('aB', A.b); g.setAttribute('aW', A.w);
        g.setIndex(new T.BufferAttribute(ix, 1)); g.instanceCount = 0; g.userData = { o: m.o, s: m.s * 65535 };
        return g;
      };
      const A = { p: new T.BufferAttribute(pos, 4, true), n: new T.BufferAttribute(nor, 2, true), c: new T.BufferAttribute(col, 4, true), m: new T.BufferAttribute(mat, 2), b: new T.BufferAttribute(bi, 4), w: new T.BufferAttribute(bw, 4, true) };
      this.parts[name] = { full: make(idx), low: make(low) };
    }
  }
}

const ROWS = 192, STRIDE = 24, WIDTH = STRIDE * 3 + 4;
const VERT = /* glsl */ `
in vec2 aN;in vec4 aCol;in vec2 aMat;in vec4 aB;in vec4 aW;in float aRow;
uniform highp sampler2D uBones;uniform vec3 uO;uniform float uS;
out vec3 vP;out vec3 vN;out vec4 vCol;flat out float vM;out float vAO;out vec3 vR;out vec3 vRN;flat out vec4 vTint;flat out vec4 vFx;
void main(){
  int r=int(aRow+.5);vec3 p=uO+position.xyz*uS;
  vec2 e=aN*2.-1.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);n=normalize(n);
  vec4 a=vec4(0.),b=vec4(0.),c=vec4(0.);
  for(int i=0;i<3;i++){float w=aW[i];if(w<=0.)continue;int k=int(aB[i]+.5)*3;a+=w*texelFetch(uBones,ivec2(k,r),0);b+=w*texelFetch(uBones,ivec2(k+1,r),0);c+=w*texelFetch(uBones,ivec2(k+2,r),0);}
  if(aB.w>99.){vec4 f=texelFetch(uBones,ivec2(${STRIDE * 3 + 2},r),0);if(aB.w<100.5){p.y-=f.x*aW.w*.0105;p.z-=f.x*aW.w*.0035;}else p.y-=f.y*aW.w*.0092;}
  float ws=1./max(.001,aW.x+aW.y+aW.z);a*=ws;b*=ws;c*=ws;
  vec4 q=vec4(p,1.);vP=vec3(dot(a,q),dot(b,q),dot(c,q));vN=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));
  vCol=aCol;vM=aMat.x;vAO=aMat.y/255.;vR=p;vRN=n;
  vTint=texelFetch(uBones,ivec2(${STRIDE * 3},r),0);vFx=texelFetch(uBones,ivec2(${STRIDE * 3 + 1},r),0);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`;
const FRAG = /* glsl */ `
in vec3 vP;in vec3 vN;in vec4 vCol;flat in float vM;in float vAO;in vec3 vR;in vec3 vRN;flat in vec4 vTint;flat in vec4 vFx;
uniform sampler2DArray uDetail;
const vec4 K[12]=vec4[12](vec4(.92,0.,6.5,.55),vec4(.58,0.,5.5,.6),vec4(.36,.92,3.6,.5),vec4(.95,0.,5.,.9),vec4(.52,0.,7.,.4),vec4(.72,0.,4.,.6),vec4(.44,.85,7.5,.9),vec4(.86,0.,3.,.8),vec4(.4,0.,1.,0.),vec4(.6,0.,5.,.5),vec4(.52,0.,7.,.55),vec4(.1,0.,4.,.05));
void main(){
  int m=int(vM+.5);vec4 k=K[m];float ly=m<9?vM:vM-6.;
  // ends of hair: thin out strand by strand. Dropped at the very end, so the pixels beside them still have good slopes
  bool gone=false;  vec2 hs=vec2(atan(vR.x,vR.z)*2.6+vR.x*3.,vR.y*1.7);if(m==9&&vCol.a<.97){float q=texture(uNoise,hs*vec2(3.1,.5),-1.5).r*.6+texture(uNoise,hs*vec2(9.,1.2),-1.5).g*.4;gone=vCol.a<.12+q*.8;}
  vec3 b=abs(vRN);vec2 u=b.x>max(b.y,b.z)?vR.zy:b.y>b.z?vR.xz:vR.xy;u*=k.z;
  vec3 d=texture(uDetail,vec3(u,ly)).rgb;
  vec3 n=normalize(vN),t,bt;if(!gl_FrontFacing)n=-n;
  tangents(n,vP,u,t,bt);t=normalize(t+1e-7);bt=normalize(bt+1e-7);
  float far=smoothstep(26.,7.,distance(vP,cameraPosition));
  vec2 dn=(d.xy*2.-1.)*k.w*far;float close=m==10?smoothstep(6.,1.4,distance(vP,cameraPosition)):0.;if(close>0.){vec3 e=texture(uDetail,vec3(u*4.7+.3,4.)).rgb;dn+=(e.xy*2.-1.)*.42*close;d.z=mix(d.z,d.z*.6+e.z*.4,close);}n=normalize(n+t*dn.x+bt*dn.y);
  vec3 c=vCol.rgb;c*=c;if(m<9)c=mix(c,c*vTint.rgb,vCol.a);
  c*=mix(1.,.62+.8*d.z,far*(m==8||m==11?0.:m==10?.32:.8));float st=0.;if(m==9){st=texture(uNoise,hs*vec2(17.,1.1)).r;c*=.55+.95*st;}
  float metal=k.y,rough=clamp(k.x+(d.z-.5)*-.28*far,.18,1.);
  if(metal>.5){c*=1.18;}
  float ao=vAO*vAO*.35+vAO*.65;
  float wet=vFx.z;rough=mix(rough,.22,wet*.7);c*=1.-wet*.35;
  // blood splashes gather with damage taken
  float bl=vFx.y>0.?smoothstep(1.-vFx.y*.55,1.05-vFx.y*.4,texture(uNoise,vR.xy*1.7+vR.z*1.3+vTint.a).r+.12):0.;c=mix(c,vec3(.13,.006,.004),bl*.88);rough=mix(rough,.25,bl*.6);
  vec3 V=normalize(cameraPosition-vP);float sh=shadowAt(vP,n);
  vec3 o=light(c,n,vP,rough,metal,ao,m==0||m==3||m==9?.35:0.,sh);
  if(m==10){float nl=dot(n,uSunDir);o+=c*vec3(1.,.3,.16)*(uSunCol*sh*exp(-pow((nl-.04)/.3,2.))*.2+uAmbient*(1.-ao)*.9);}
  if(m==9){vec3 tn=normalize(vec3(0.,-1.,0.)+n*(n.y+(st-.5)*.5)+1e-4),hv=normalize(uSunDir+V);float th=dot(tn,hv),s1=pow(max(0.,1.-th*th),40.);o+=(c*1.6+.035)*uSunCol*sh*s1*sat(dot(n,uSunDir)*.8+.35)*ao;}
  if(m==11){vec3 kl=normalize(V+vec3(0.,.75,0.)+cross(V,vec3(0.,1.,0.))*.45);o+=vec3(1.1,1.12,1.18)*(length(uAmbient)*.6+.35)*smoothstep(.965,.985,dot(n,kl));}
  float rim=pow(1.-sat(dot(n,V)),3.5);o+=c*(uAmbient*1.3+uSunCol*.32*sh*sat(dot(-V,uSunDir)+.35))*rim*ao;
  if(m==8)o=vCol.rgb*vCol.rgb*(3.4+vFx.w*7.+.7*sin(uTime*3.));
  o=mix(o,vec3(2.4,1.8,1.3),vFx.x*.26+vFx.x*rim*.8);
  if(vFx.w<0.){float q=texture(uNoise,vR.xy*1.1+vR.z).r+(1.-vR.y*.2)*.0,e=-vFx.w*.8+.12;if(q<e)discard;o=mix(vec3(5.,1.5,.3),o,smoothstep(e,e+.05,q));}
  if(gone)discard;o=o.x+o.y+o.z<1e4?min(o,vec3(30.)):c*uAmbient;
  outColor=vec4(applyFog(o,vP),1.);
}`;

export type Tint = [number, number, number];
export class CastRenderer {
  readonly bones = new Float32Array(ROWS * WIDTH * 4);
  private readonly tex: T.DataTexture;
  private readonly free: number[] = [];
  private readonly draw: Record<string, { mesh: T.Mesh; rows: T.InstancedBufferAttribute; n: number }> = {}; private readonly drawn: { mesh: T.Mesh; rows: T.InstancedBufferAttribute; n: number }[] = [];
  private used = 0; private readonly ub: { value: T.Texture };

  constructor(private readonly view: View, readonly data: CastData) {
    this.tex = new T.DataTexture(this.bones, WIDTH, ROWS, T.RGBAFormat, T.FloatType);
    this.tex.minFilter = this.tex.magFilter = T.NearestFilter;
    for (let i = ROWS - 1; i >= 0; i--) this.free.push(i);
    this.ub = { value: this.tex }; for (const [name, p] of Object.entries(data.parts)) this.add(name, p);
  }
  private add(name: string, p: Part) {
    for (const lod of ['full', 'low'] as const) {
      const g = p[lod], rows = new T.InstancedBufferAttribute(new Float32Array(96), 1);
      rows.setUsage(T.DynamicDrawUsage);
      g.setAttribute('aRow', rows);
      const uni = { uBones: this.ub, uO: { value: new T.Vector3().fromArray(g.userData.o) }, uS: { value: g.userData.s }, uDetail: U.uDetail };
      const mesh = new T.Mesh(g, material({ vert: VERT, frag: FRAG, uniforms: uni, side: name === 'cape' || name === 'wizardHat' ? T.DoubleSide : T.FrontSide }));
      mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
      this.view.both(() => { this.view.cast(mesh, depthMaterial({ vert: VERT, uniforms: uni })); this.view.scene.add(mesh); });
      this.drawn.push((this.draw[name + lod] = { mesh, rows, n: 0 }));
    }
  }
  /** A lighter build cut from the same mesh, for people who do not fight: `soldier~`. */
  private lean(name: string) {
    const D = this.data, src = D.parts[name.slice(0, -1)], g0 = src.full, P = g0.getAttribute('position').array as Uint16Array, B = g0.getAttribute('aB').array as Uint8Array, W = g0.getAttribute('aW').array as Uint8Array, o = g0.userData.o as number[], s = (g0.userData.s as number) / 65535, R = D.restP, out = new Uint16Array(P.length);
    const girth: Array<[RegExp, number, number]> = [[/^hips/, 0.88, 0.84], [/^spine/, 0.77, 0.8], [/^chest/, 0.84, 0.8], [/^(upper|lower)arm/, 0.74, 0], [/^hand/, 0.86, 0], [/^(upper|lower)leg/, 0.84, 0]];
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
    const pos = new T.BufferAttribute(out, 4, true), copy = (g1: T.InstancedBufferGeometry) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', pos); for (const n of ['aN', 'aCol', 'aMat', 'aB', 'aW']) g.setAttribute(n, g1.getAttribute(n)); g.setIndex(g1.index); g.instanceCount = 0; g.userData = g1.userData; return g; };
    this.add(name, (D.parts[name] = { full: copy(src.full), low: copy(src.low) }));
  }
  /** One row of the bone texture per living figure. */
  alloc() { const r = this.free.pop(); if (r === undefined) return -1; this.used = Math.max(this.used, r + 1); return r; }
  release(r: number) { if (r >= 0) this.free.push(r); }
  /** Heads are sculpted the first time someone wears them. */
  head(who: string) { const k = `@${who}`; if (this.draw[k + 'full']) return false; const p = (this.data.parts[k] = face(LOOKS[who])); this.add(k, p); return true; }
  /** One more head ready; false when there are none left. */
  idle() { return Object.keys(LOOKS).some((k) => this.head(k)); }
  begin() { for (let i = 0; i < this.drawn.length; i++) this.drawn[i].n = 0; }
  push(part: string, row: number, low: boolean) {
    if (part.startsWith('@')) this.head(part.slice(1)); else if (part.startsWith('+')) { if (!this.draw[part + 'full']) this.add(part, (this.data.parts[part] = pack(part.slice(1) as Pack))); } else if (part === 'deer' || part === 'deerW' || part === 'antlers') { if (!this.draw[part + 'full']) this.add(part, (this.data.parts[part] = part === 'antlers' ? antlers() : deer(part === 'deerW'))); } else if (part.endsWith('~') && !this.draw[part + 'full']) this.lean(part); const d = this.draw[part + (low ? 'low' : 'full')];
    if (d.n < 96) d.rows.array[d.n++] = row;
  }
  set(row: number, slot: 0 | 1 | 2, x: number, y: number, z: number, w: number) {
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
