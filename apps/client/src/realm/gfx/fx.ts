import * as T from 'three';
import type { Fire } from './build.js';
import { material, MAX_LIGHTS, U } from './glsl.js';
import type { View } from './view.js';
import { len } from '../world/metric.js';

const CAP = 900, FL = 132, RINGS = 40, TR = 10, BARS = 96;
/** Moments kept of the path of a blade, how many steps are drawn from one to the next, floats in each and seconds that they last in the air. */
const SEG = 16, SUB = 4, MOMENT = 7, LINGER = 0.17, ROW = (SEG - 1) * SUB + 1;
/** Particle looks. */
export const P = { smoke: 0, spark: 1, glow: 2, blood: 3, leaf: 4, star: 5, drop: 6 } as const;
type RGB = [number, number, number];
/** One particle, field by field, inside the shared pool. */
const VX = 3, S_ = 6, GS = 7, LIFE = 8, MAX = 9, GRAV = 10, DRAG = 11, RGBA = 12, KIND = 16, FLOOR = 17, STRIDE = 18, NONE: RGB = [0, 0, 0], WHITE: RGB = [1, 1, 1];
export interface Ring { x: number; z: number; r: number; k: number; fill: number; c: RGB; a: number; y?: number; yaw?: number }
export interface Lamp { x: number; y: number; z: number; r: number; c: RGB }
interface Trail { pts: Float32Array; n: number; c: RGB; owner: unknown; live: boolean }

/** Sparks, flames, blood, light shafts, ground markers, blade trails and world-space health bars. */
/** Torches in the open, a hearth on the walls of a room, a candle. */
const FLARE: RGB = [5.2, 2.1, 0.55]; export const HEARTH: RGB = [4.4, 2.45, 1.12], WICK: RGB = [3, 1.95, 1.05];
export class Fx {
  private readonly pool = new Float32Array(CAP * STRIDE); private live = 0; private turn = 0;
  private readonly pa: T.InstancedBufferAttribute; private readonly pb: T.InstancedBufferAttribute; private readonly pc: T.InstancedBufferAttribute; private readonly pg: T.InstancedBufferGeometry;
  private readonly fa: T.InstancedBufferAttribute; private readonly fb: T.InstancedBufferAttribute; private readonly fg: T.InstancedBufferGeometry;
  private readonly ra: T.InstancedBufferAttribute; private readonly rb: T.InstancedBufferAttribute; private readonly rc: T.InstancedBufferAttribute; private readonly rg: T.InstancedBufferGeometry;
  private readonly ba: T.InstancedBufferAttribute; private readonly bb: T.InstancedBufferAttribute; private readonly bg: T.InstancedBufferGeometry;
  private readonly trails: Trail[] = []; private readonly tg: T.BufferGeometry; private readonly tp: T.BufferAttribute; private readonly tc: T.BufferAttribute;
  /** Fixed flames of the world. */
  fires: Fire[] = [];
  /** Per-frame lists, cleared after drawing. */
  readonly rings: Ring[] = []; readonly beams: Array<{ x: number; y: number; z: number; h: number; w: number; c: RGB; a: number }> = []; readonly lamps: Lamp[] = []; readonly bars: Array<{ x: number; y: number; z: number; w: number; v: number; g: number; c: RGB; a: number }> = [];
  /** Flames that give light, and how much of it so far. */ private readonly lit = new Map<Fire, number>(); private readonly want = new Set<Fire>(); private lamped = false; private near: Fire[] = []; private hearths: Fire[] = []; private under = false; private scan = 0;
  /** Flames of the rooms in sight, nearest first, and whether the lens is in one of them. */
  indoor(list: Fire[], under: boolean) { this.hearths = list; this.under = under; } private readonly bursts: Array<Lamp & { t: number; m: number }> = [];

  constructor(private readonly view: View, private readonly floor: (x: number, z: number) => number) {
    const quad = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
    const attr = (g: T.InstancedBufferGeometry, n: string, c: number, s: number) => { const a = new T.InstancedBufferAttribute(new Float32Array(c * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    const add = (g: T.BufferGeometry, m: T.Material, order: number) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; g.userData.of = o; view.scene.add(o); return o; };
    const pre = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };

    this.pg = quad(); this.pa = attr(this.pg, 'iA', CAP, 4); this.pb = attr(this.pg, 'iB', CAP, 4); this.pc = attr(this.pg, 'iC', CAP, 4);
    add(this.pg, material({ ...pre, vert: /* glsl */ `in vec4 iA,iB,iC;out vec2 vQ;out vec4 vK;flat out float vT;out vec3 vP;flat out float vS;
void main(){vQ=position.xy;vK=iB;vT=iC.w;vS=iA.x*3.1+iA.z;vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);vec3 p=iA.xyz;
  if(iC.w==1.||iC.w==6.){vec3 v=iC.xyz,f=normalize(p-cameraPosition);float l=length(v);vec3 d=v/max(l,.01),s=normalize(cross(d,f));p+=d*position.y*iA.w*(1.+l*(iC.w==1.?1.1:.5))+s*position.x*iA.w*.5;}
  else{float a=vS+iC.x*.4;float c=cos(a),s=sin(a);vec2 q=vec2(c*position.x-s*position.y,s*position.x+c*position.y);p+=(r*q.x+u*q.y)*iA.w;}
  vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      frag: /* glsl */ `in vec2 vQ;in vec4 vK;flat in float vT;in vec3 vP;flat in float vS;void main(){float d=length(vQ);if(d>1.)discard;vec3 c=vK.rgb;float a=vK.a;if(vT!=1.)a*=smoothstep(.5,3.4,distance(vP,cameraPosition));if(vT==0.||vT==2.)a*=airGap(vP,vT==0.?.45:.2);
  if(vT==0.){float n=texture(uNoise,vQ*.13+vS*.17).r;float e=smoothstep(1.,.15,d+(n-.5)*1.1);a*=e*.62;roomAt(vP);vec3 l=c*(uAmbient*1.2*gRoom+uSunCol*.42*shadowAt(vP,vec3(0.,1.,0.))+torches(vP,vec3(0.,1.,0.))*1.2);outColor=vec4(applyFog(l,vP)*a,a);return;}
  if(vT==1.){a*=(1.-abs(vQ.x))*(1.-vQ.y*vQ.y);outColor=vec4(c*a*3.,0.);return;}
  if(vT==6.){a*=sat((1.-d)*2.6);vec3 l=c*(uAmbient*1.35+uSunCol*.42);outColor=vec4(applyFog(l,vP)*a,a*.75);return;}
  if(vT==2.){a*=pow(1.-d,2.2);outColor=vec4(c*a*2.4,0.);return;}
  if(vT==3.){float n=texture(uNoise,vQ*.2+vS).r;if(d+n*.7>1.)discard;vec3 l=c*(uAmbient+uSunCol*.35);outColor=vec4(applyFog(l,vP)*a,a);return;}
  if(vT==4.){if(abs(vQ.x)*1.9+vQ.y*vQ.y>1.)discard;vec3 l=c*(uAmbient+uSunCol*.6);outColor=vec4(applyFog(l,vP)*a,a);return;}
  float s=pow(max(0.,1.-abs(vQ.x)*6.),2.)*(1.-abs(vQ.y))+pow(max(0.,1.-abs(vQ.y)*6.),2.)*(1.-abs(vQ.x))+pow(1.-d,4.)*1.5;outColor=vec4(c*a*s*2.2,0.);}` }), 72);

    this.fg = quad(); this.fa = attr(this.fg, 'iA', FL, 4); this.fb = attr(this.fg, 'iB', FL, 4);
    add(this.fg, material({ ...pre, vert: /* glsl */ `in vec4 iA,iB;out vec2 vQ;out vec3 vP;flat out vec4 vB;flat out float vS;void main(){vQ=position.xy;vB=iB;vS=iA.x*.77+iA.z*1.3;vec3 p=iA.xyz,f=normalize(vec3(cameraPosition.x-p.x,0.,cameraPosition.z-p.z)),r=vec3(f.z,0.,-f.x);
  if(iB.w<0.)p+=r*position.x*iA.w*1.7+vec3(0.,(position.y*1.4+.6)*iA.w,0.)+f*.004;else if(iB.w>0.)p+=r*position.x*iB.w+vec3(0.,(position.y*.5+.5)*iA.w,0.);else{p+=r*position.x*iA.w*mix(.62,1.05,iB.x)+vec3(uWind.x,0.,uWind.y)*(position.y+1.)*(position.y+1.)*iA.w*.05+vec3(0.,(position.y*.5+.42)*iA.w*mix(2.1,1.95,iB.x),0.)+f*.06;}vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      frag: /* glsl */ `in vec2 vQ;in vec3 vP;flat in vec4 vB;flat in float vS;void main(){float y=vQ.y*.5+.5;
  if(vB.w<0.){ // a candle: a drop of light, blue at the wick, and the air round it
    float Y=vQ.y*1.4+.6,t=uTime*1.3+vS*3.,g=clamp(Y,0.,1.),X=vQ.x*1.7+(sin(t*4.1)*.05+sin(t*9.7)*.025)*g*g;float w=.235*sqrt(g)*pow(1.-g,.62)*(1.+.08*sin(t*7.))+.001,e=smoothstep(w,w*.35,abs(X))*step(0.,Y)*step(Y,1.);
    vec3 c=mix(vec3(1.1,.75,.9),vec3(6.5,4.1,1.35),smoothstep(.04,.3,g));c=mix(c,vec3(5.,2.1,.4),smoothstep(.55,1.,g));c=mix(c,vec3(7.5,5.6,2.9),smoothstep(w*.75,0.,abs(X))*smoothstep(.12,.3,g)*(1.-g));
    float h=exp(-dot(vec2(X,Y-.42),vec2(X,Y-.42))*2.6)*(1.-dot(vQ,vQ)*.98);outColor=vec4(c*e+vec3(1.,.5,.16)*max(h,0.)*.42,e*.8);return;}
  if(vB.w>0.){float x=abs(vQ.x),n=texture(uNoise,vec2(vQ.x*.12+vS,y*.7-uTime*.12)).r;float a=pow(sat(1.-x),2.)*.35+pow(max(0.,1.-x*4.5),2.)*.9;a*=pow(sat(1.-y),1.35)*(.6+.8*n)*smoothstep(0.,.02,y);outColor=vec4(vB.rgb*a*2.,0.);return;}
  float t=uTime*1.05+vS,big=vB.x,f=0.,m=0.;vec2 u=vec2(vQ.x*mix(.16,.3,big)+vS,y*.24-t*.42);float n=texture(uNoise,u).r*.6+texture(uNoise,u*2.3-vec2(0.,t*.35)).g*.4,fine=texture(uNoise,u*vec2(5.,2.6)-vec2(0.,t*.9)).b-.5;
  for(int k=0;k<5;k++){ // each tongue has its own place, height and beat; without a bed they all stand on the same spot
    float q=float(k)-2.,a=q*.33*big,beat=.5+.5*sin(t*(2.3+.41*q)+q*2.6+vS*3.),H=mix(1.,mix(.4,1.,beat)*(1.-.17*abs(q)),big),Y=y/H;if(Y>=1.02||(big<.05&&k>0))continue;
    float x=vQ.x-a*(1.-.5*y)+(n-.5)*mix(1.5,1.05,big)*y+fine*.16*y+sin(t*3.+Y*5.+q*1.9)*.07*y,w=mix(.62,.33,big)*mix(1.,.06,pow(sat(Y),.8)),g=smoothstep(w,w*.12,abs(x))*smoothstep(1.02,.45,Y+(n-.42)*.95);f=max(f,g);m+=g;
  }
  f*=smoothstep(0.,.08,y);if(f<.01)discard;m=sat(f*.72+(m-f)*.3*big);
  vec3 c=mix(vec3(1.7,.2,.015),vec3(3.2,1.35,.2),smoothstep(.15,.65,m));c=mix(c,vec3(4.,2.9,1.3),smoothstep(.6,1.,m)*(1.-y));c*=.86+.5*fine+.14*big;outColor=vec4(applyFog(c*f*1.5,vP)*min(1.,f*2.),f*.35);}` }), 71);

    this.rg = new T.InstancedBufferGeometry(); { const p: number[] = [], ix: number[] = [], A = 44, R = 9; for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) p.push(Math.cos((i / A) * Math.PI * 2) * (j / R), 0, Math.sin((i / A) * Math.PI * 2) * (j / R)); for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; ix.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); } this.rg.setAttribute('position', new T.Float32BufferAttribute(p, 3)); this.rg.setIndex(ix); this.rg.instanceCount = 0; }
    this.ra = attr(this.rg, 'iA', RINGS, 4); this.rb = attr(this.rg, 'iB', RINGS, 4); this.rc = attr(this.rg, 'iC', RINGS, 4);
    add(this.rg, material({ late: true, ...pre, vert: /* glsl */ `in vec4 iA,iB,iC;out vec2 vQ;flat out vec4 vB,vC;out vec3 vP;void main(){float c=cos(iC.y),s=sin(iC.y);vQ=position.xz;vB=iB;vC=iC;vec2 q=mat2(c,-s,s,c)*position.xz;vec2 w=iA.xy+q*iA.z;float y=iC.z>-900.?iC.z:groundH(w);vP=vec3(w.x,y+.07,w.y);vec4 p=projectionMatrix*viewMatrix*vec4(vP,1.);p.z-=.0012*p.w;gl_Position=p;}`,
      // kinds: 0 thin ring · 1 danger disc filling up · 2 shockwave · 3 danger cone · 4 aim circle · 5 soft shadow
      frag: /* glsl */ `in vec2 vQ;flat in vec4 vB,vC;in vec3 vP;void main(){float d=length(vQ),k=vC.x,a=0.;float w=max(fwidth(d)*1.6,.03);
  if(vC.w==0.)a=smoothstep(w,0.,abs(d-.93))*1.2+smoothstep(.55,1.,d)*.12;
  else if(vC.w==1.){a=smoothstep(w,0.,abs(d-.97))*1.3+.14+step(d,k)*.3+smoothstep(w*2.,0.,abs(d-k))*.7;}
  else if(vC.w==2.){float e=abs(d-k);a=smoothstep(.22,0.,e)*(1.-k)*1.4*step(d,1.);}
  else if(vC.w==3.){float g=abs(atan(vQ.x,vQ.y));if(g>.62)discard;a=smoothstep(w,0.,abs(d-.97))*1.2+smoothstep(.05,0.,abs(g-.6))*.8+.13+step(d,k)*.32;}
  else if(vC.w==4.){float g=atan(vQ.x,vQ.y)+uTime*.8;a=smoothstep(w,0.,abs(d-.94))*step(.3,fract(g*8./6.2832))*1.4+smoothstep(w,0.,abs(d-.6))*.5+.07;}
  else{a=(1.-smoothstep(.0,1.,d))*vB.a;outColor=vec4(0.,0.,0.,a);return;}
  a*=vB.a*step(d,1.);outColor=vec4(vB.rgb*a*1.7,a*.25);}` }), 66);

    this.bg = quad(); this.ba = attr(this.bg, 'iA', BARS, 4); this.bb = attr(this.bg, 'iB', BARS, 4); { const c = attr(this.bg, 'iC', BARS, 2); c.array.fill(1); }
    add(this.bg, material({ late: true, ...pre, depthTest: false, vert: /* glsl */ `in vec4 iA,iB;in vec2 iC;out vec2 vQ;flat out vec4 vB;flat out vec2 vC;void main(){vQ=position.xy*.5+.5;vB=iB;vC=iC;vec4 p=projectionMatrix*viewMatrix*vec4(iA.xyz,1.);float k=clamp(9./p.w,.35,1.5);p.xy+=position.xy*vec2(iA.w*.05*projectionMatrix[0][0]/projectionMatrix[1][1],.0062)*k*p.w;gl_Position=p;}`,
      frag: /* glsl */ `in vec2 vQ;flat in vec4 vB;flat in vec2 vC;void main(){float e=step(.018,vQ.x)*step(vQ.x,.982)*step(.16,vQ.y)*step(vQ.y,.84);float x=(vQ.x-.018)/.964;vec3 c=vec3(.012);if(e>.5){c=x<vB.w?vB.rgb*(.75+.5*vQ.y):x<vC.x?vec3(.7,.62,.45):vec3(.03,.028,.03);}float a=vC.y;outColor=vec4(c*a*1.4,a*.9);}` }), 90);

    this.tg = new T.BufferGeometry(); this.tp = new T.BufferAttribute(new Float32Array(TR * ROW * 2 * 3), 3); this.tc = new T.BufferAttribute(new Float32Array(TR * ROW * 2 * 4), 4); this.tp.setUsage(T.DynamicDrawUsage); this.tc.setUsage(T.DynamicDrawUsage); this.tg.setAttribute('position', this.tp); this.tg.setAttribute('aK', this.tc);
    { const ix: number[] = []; for (let t = 0; t < TR; t++) for (let i = 0; i < ROW - 1; i++) { const a = (t * ROW + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.tg.setIndex(ix); }
    add(this.tg, material({ late: true, ...pre, vert: 'in vec4 aK;out vec4 vK;out float vV;void main(){vK=aK;vV=float(gl_VertexID&1);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      // air drawn into threads along the path of the edge, brightest where it goes fastest
      frag: 'in vec4 vK;in float vV;void main(){float t=texture(uNoise,vec2(vV*.83+.13,vK.a*.05)).g,a=vK.a*vK.a*(smoothstep(.05,.9,vV)*smoothstep(1.,.96,vV)*mix(.12,.75,smoothstep(.45,.62,t))+vK.a*smoothstep(.05,0.,abs(vV-.95))*.55);outColor=vec4(vK.rgb*a*.75,a*.05);}' }), 73);
  }

  // ---- particles ---------------------------------------------------------------------------
  private readonly swell = U.uRip.value.map(() => ({ x: 0, z: 0, t: 99, k: 0 })); private swellAt = 0;
  /** A ring that opens on the water, `late` seconds from now. */
  ripple(x: number, z: number, k: number, late = 0) { const q = this.swell[(this.swellAt = (this.swellAt + 1) % this.swell.length)]; q.x = x; q.z = z; q.k = k; q.t = -late; }
  /** Something goes into the water at `v` metres per second. */
  splash(x: number, z: number, v: number) {
    const k = Math.min(1.5, 0.2 + v / 7); this.emit(P.drop, x, 0.06, z, { n: Math.round(20 + 60 * k), v: 0.9 + 1.7 * k, up: 1.3 + 2.9 * k, s: 0.0085 + 0.0035 * k, life: 0.6 + 0.35 * k, g: 9.8, drag: 0.8, c: [0.8, 0.88, 0.93], a: 0.85, r: 0.3 });
    this.emit(P.smoke, x, 0.12, z, { n: Math.round(3 * k), v: 0.5 + 0.5 * k, up: 0.4, s: 0.12, gs: 0.5, life: 0.45, c: [0.62, 0.7, 0.74], a: 0.28, r: 0.25 }); for (let i = 0; i < 3; i++) this.ripple(x, z, k * (1 - i * 0.24), i * 0.17);
  }
  emit(k: number, x: number, y: number, z: number, o: { n?: number; v?: number; up?: number; s?: number; gs?: number; life?: number; g?: number; drag?: number; c?: RGB; a?: number; dir?: RGB; spread?: number; r?: number }) {
    const n = o.n ?? 1, v = o.v ?? 1, sp = o.spread ?? 1, d = o.dir ?? NONE, c = o.c ?? WHITE, R = o.r ?? 0.05, P_ = this.pool, floor = k === P.drop ? Math.max(0, this.floor(x, z)) : k === P.blood || k === P.spark ? this.floor(x, z) + 0.03 : -999;
    for (let i = 0; i < n; i++) {
      const at = (this.live < CAP ? this.live++ : (this.turn = (this.turn + 1) % CAP)) * STRIDE, m = (o.life ?? 0.6) * (0.65 + Math.random() * 0.7), a = Math.random() * 6.283, e = Math.random() * 2 - 1, q = Math.sqrt(1 - e * e), w = v * (0.35 + Math.random() * 0.9);
      P_[at] = x + (Math.random() - 0.5) * 2 * R; P_[at + 1] = y + (Math.random() - 0.5) * 2 * R; P_[at + 2] = z + (Math.random() - 0.5) * 2 * R;
      P_[at + VX] = (Math.cos(a) * q * sp + d[0]) * w; P_[at + VX + 1] = (e * sp + d[1]) * w + (o.up ?? 0) * (0.6 + Math.random() * 0.6); P_[at + VX + 2] = (Math.sin(a) * q * sp + d[2]) * w;
      P_[at + S_] = (o.s ?? 0.1) * (0.7 + Math.random() * 0.6); P_[at + GS] = o.gs ?? 0; P_[at + LIFE] = P_[at + MAX] = m; P_[at + GRAV] = o.g ?? 0; P_[at + DRAG] = o.drag ?? 0.5;
      P_[at + RGBA] = c[0]; P_[at + RGBA + 1] = c[1]; P_[at + RGBA + 2] = c[2]; P_[at + RGBA + 3] = o.a ?? 1; P_[at + KIND] = k; P_[at + FLOOR] = floor;
    }
  }
  hit(x: number, y: number, z: number, dir: RGB, kind: 'flesh' | 'metal' | 'stone' | 'bone' | 'wood', power = 1) {
    if (kind === 'flesh') { this.emit(P.blood, x, y, z, { n: 9 * power, v: 3.6, up: 1, s: 0.035, life: 0.7, g: 9.8, c: [0.16, 0.006, 0.004], dir, spread: 0.6 }); this.emit(P.smoke, x, y, z, { n: 2, v: 0.8, s: 0.14, gs: 0.6, life: 0.3, c: [0.3, 0.012, 0.01], a: 0.7, dir }); }
    else if (kind === 'wood') this.emit(P.leaf, x, y, z, { n: 7, v: 3, up: 1, s: 0.045, life: 0.7, g: 9, c: [0.22, 0.13, 0.06], dir }); else { this.emit(P.spark, x, y, z, { n: 12 * power, v: 7, s: 0.02, life: 0.3, g: 9, c: [1, 0.62, 0.25], dir, spread: 0.8 }); if (kind !== 'metal') this.emit(P.smoke, x, y, z, { n: 3, v: 1, s: 0.18, gs: 0.7, life: 0.5, c: kind === 'bone' ? [0.5, 0.47, 0.4] : [0.34, 0.32, 0.29], a: 0.6 }); }
    this.emit(P.glow, x, y, z, { n: 1, v: 0, s: 0.42 * power, gs: 1, life: 0.09, c: kind === 'flesh' ? [1, 0.55, 0.35] : [1, 0.85, 0.6] });
  }
  /** Streaks along the way an edge has come. */
  slash(at: readonly number[], c: { vx: number; vy: number; vz: number }, power = 1) {
    const v = Math.hypot(c.vx, c.vy, c.vz) || 1, d: RGB = [c.vx / v, c.vy / v, c.vz / v]; this.emit(P.spark, at[0], at[1], at[2], { n: 5 * power, v: 11, s: 0.03 * power, life: 0.13, drag: 5, c: [1, 0.86, 0.66], dir: d, spread: 0.22, r: 0.03 });
  }
  dust(x: number, y: number, z: number, n = 3, s = 0.25) { this.emit(P.smoke, x, y + 0.08, z, { n, v: 0.9, up: 0.35, s, gs: 0.75, life: 0.8, c: [0.34, 0.28, 0.2], a: 0.42, r: 0.15 }); }
  flashLight(x: number, y: number, z: number, r: number, c: RGB, t = 0.25) { this.bursts.push({ x, y, z, r, c, t, m: t }); }
  boom(x: number, y: number, z: number, r: number, c: RGB) { this.emit(P.glow, x, y + 0.5, z, { n: 3, v: 1, s: r * 0.5, gs: r * 1.6, life: 0.22, c }); this.emit(P.spark, x, y + 0.4, z, { n: 26, v: r * 3.4, up: 2, s: 0.035, life: 0.55, g: 8, c }); this.emit(P.smoke, x, y + 0.3, z, { n: 9, v: r * 0.8, up: 0.8, s: r * 0.22, gs: r * 0.3, life: 1.1, c: [0.24, 0.21, 0.18], a: 0.55, r: r * 0.3 }); this.flashLight(x, y + 1, z, r * 4, c.map((v) => v * 6) as RGB, 0.35); }

  // ---- blade trails ----------------------------------------------------------------------------
  trail(owner: unknown, ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: RGB) {
    let t: Trail | undefined; for (const q of this.trails) if (q.live && q.owner === owner) { t = q; break; } if (!t) { if (this.trails.length >= TR) return; t = { pts: new Float32Array(SEG * MOMENT), n: 0, c, owner, live: true }; this.trails.push(t); }
    const p = t.pts, now = U.uTime.value; t.c = c; if (t.n < 2 || now - p[(t.n - 2) * MOMENT + 6] > 0.011) { if (t.n === SEG) p.copyWithin(0, MOMENT); else t.n++; } const i = (t.n - 1) * MOMENT; p[i] = ax; p[i + 1] = ay; p[i + 2] = az; p[i + 3] = bx; p[i + 4] = by; p[i + 5] = bz; p[i + 6] = now;
  }
  endTrail(owner: unknown) { for (const t of this.trails) if (t.owner === owner) t.live = false; }

  private readonly sight = new T.Frustum(); private readonly pm = new T.Matrix4(); private readonly ball = new T.Sphere();
  update(dt: number, cam: T.Vector3) {
    { let n = 0; for (const q of this.swell) { if (q.t > 4.2) continue; q.t += dt; if (q.t > 0 && q.t < 4.2) U.uRip.value[n++].set(q.x, q.z, q.t, q.k); } U.uRipN.value = n; }
    const p = this.pool, A = this.pa.array, B = this.pb.array, C = this.pc.array;
    for (let i = 0; i < this.live;) {
      const o = i * STRIDE; if ((p[o + LIFE] -= dt) <= 0) { const l = --this.live * STRIDE; if (l !== o) p.copyWithin(o, l, l + STRIDE); continue; } // the last one takes its place
      const k = p[o + KIND], d = Math.exp(-p[o + DRAG] * dt * (k === P.smoke ? 2.4 : 1)); p[o + VX] *= d; p[o + VX + 2] *= d; p[o + VX + 1] = p[o + VX + 1] * d - p[o + GRAV] * dt;
      p[o] += p[o + VX] * dt; p[o + 1] += p[o + VX + 1] * dt; p[o + 2] += p[o + VX + 2] * dt; p[o + S_] += p[o + GS] * dt;
      if (p[o + 1] < p[o + FLOOR]) { p[o + 1] = p[o + FLOOR]; p[o + VX] *= 0.4; p[o + VX + 2] *= 0.4; p[o + VX + 1] = k === P.spark ? -p[o + VX + 1] * 0.35 : 0; if (k === P.drop) p[o + LIFE] = Math.min(p[o + LIFE], 0.03); }
      const t = p[o + LIFE] / p[o + MAX], f = k === P.smoke ? Math.min(1, (1 - t) * 6) * t : Math.min(1, t * 2.4), j = i++ * 4;
      A[j] = p[o]; A[j + 1] = p[o + 1]; A[j + 2] = p[o + 2]; A[j + 3] = p[o + S_]; B[j] = p[o + RGBA]; B[j + 1] = p[o + RGBA + 1]; B[j + 2] = p[o + RGBA + 2]; B[j + 3] = p[o + RGBA + 3] * f;
      C[j] = k === P.spark || k === P.drop ? p[o + VX] * 0.12 : p[o + LIFE]; C[j + 1] = p[o + VX + 1] * 0.12; C[j + 2] = p[o + VX + 2] * 0.12; C[j + 3] = k;
    }
    this.flush(this.pg, this.live, this.pa, this.pb, this.pc);

    if ((this.scan -= dt) <= 0) { this.scan = 0.35; this.near = this.fires.filter((f) => Math.abs(f.x - cam.x) < 230 && Math.abs(f.z - cam.z) < 230).sort((a, b) => len(a.x - cam.x, a.z - cam.z) - len(b.x - cam.x, b.z - cam.z)).slice(0, FL - 72); }
    const wide = (f: Fire) => Math.min(1, Math.max(0, (f.s - 0.45) / 0.35)); let n = 0; for (const f of this.near) { this.fa.setXYZW(n, f.x, f.y, f.z, 0.62 * f.s + 0.12); this.fb.setXYZW(n++, wide(f), 0, 0, 0); if (Math.random() < dt * 1.6 * f.s && len(f.x - cam.x, f.z - cam.z) < 30) this.emit(P.glow, f.x, f.y + f.s * 0.6, f.z, { v: 0.25, up: 1.1, s: 0.018, life: 1.3, drag: 0.2, c: [1, 0.4, 0.08], r: 0.15 * f.s }); }
    for (const f of this.hearths) { if (f.wick && n < FL) { this.fa.setXYZW(n, f.x, f.y, f.z, f.wick); this.fb.setXYZW(n++, 0, 0, 0, -1); } if (f.low) continue; if (n >= FL) break; this.fa.setXYZW(n, f.x, f.y, f.z, 0.62 * f.s + 0.12); this.fb.setXYZW(n++, wide(f), 0, 0, 0); if (Math.random() < dt * 2 * f.s) this.emit(P.glow, f.x, f.y + f.s * 0.4, f.z, { v: 0.2, up: 0.9, s: 0.012, life: 0.9, drag: 0.2, c: [1, 0.4, 0.08], r: 0.15 * f.s }); }
    for (const b of this.beams) { if (n >= FL) break; this.fa.setXYZW(n, b.x, b.y, b.z, b.h); this.fb.setXYZW(n++, b.c[0] * b.a, b.c[1] * b.a, b.c[2] * b.a, b.w); } this.beams.length = 0; this.flush(this.fg, n, this.fa, this.fb);

    n = 0; for (const r of this.rings) { if (n >= RINGS) break; this.ra.setXYZW(n, r.x, r.z, r.r, 0); this.rb.setXYZW(n, r.c[0], r.c[1], r.c[2], r.a); this.rc.setXYZW(n++, r.fill, r.yaw ?? 0, r.y ?? -999, r.k); } this.rings.length = 0; this.flush(this.rg, n, this.ra, this.rb, this.rc);
    n = 0; const bc = this.bg.attributes.iC as T.InstancedBufferAttribute; for (const b of this.bars) { if (n >= BARS) break; this.ba.setXYZW(n, b.x, b.y, b.z, b.w); this.bb.setXYZW(n, b.c[0], b.c[1], b.c[2], b.v); bc.setXY(n++, b.g, b.a); } this.bars.length = 0; this.flush(this.bg, n, this.ba, this.bb, bc);

    // lamps: spells and blasts first, then the nearest flames
    const C3 = this.view.camera; this.sight.setFromProjectionMatrix(this.pm.multiplyMatrices(C3.projectionMatrix, C3.matrixWorldInverse)); // a lamp whose light falls wholly out of the picture costs nothing
    let l = 0; const put = (x: number, y: number, z: number, r: number, c: RGB, k: number) => { this.ball.center.set(x, y, z); this.ball.radius = (r < -50 ? -50 - r : Math.abs(r)) + 1.5; if (l >= MAX_LIGHTS || !this.sight.intersectsSphere(this.ball)) return; U.uLightP.value[l].set(x, y, z, r); U.uLightC.value[l++].set(c[0] * k, c[1] * k, c[2] * k); };
    for (let k = this.bursts.length - 1; k >= 0; k--) { const b = this.bursts[k]; if ((b.t -= dt) <= 0) this.bursts.splice(k, 1); else put(b.x, b.y, b.z, b.r, b.c, b.t / b.m); } for (const b of this.lamps) put(b.x, b.y, b.z, b.r, b.c, 1); this.lamps.length = 0;
    const t = U.uTime.value, lick = (f: Fire) => 0.85 + 0.15 * Math.sin(t * 9 + f.x) * Math.sin(t * 13.7 + f.z);
    const e = this.view.camera.matrixWorld.elements, lx = cam.x - e[8] * 5.5, ly = cam.y - e[9] * 1.5, lz = cam.z - e[10] * 5.5, key = (f: Fire) => len(f.x - lx, f.z - lz) + Math.abs(f.y - ly) * 0.7 - (this.lit.has(f) ? 0.7 : 0) - (f.tall ? 2.5 : 0), pick = (L: readonly Fire[], max: number) => { const out: Fire[] = []; for (const f of L) { if (f.mute) continue; const k = key(f); let i = out.length; while (i > 0 && key(out[i - 1]) > k) i--; if (i < max) { out.splice(i, 0, f); if (out.length > max) out.pop(); } } return out; };
    const day = U.uPlain.value > 0.5 && !this.under && !this.view.beyond && U.uSunDir.value.y > 0.16, room = Math.min(day ? 3 : MAX_LIGHTS, MAX_LIGHTS - l), want = this.want; // under the sun only the nearest flames show
    want.clear(); if (this.under) { for (const f of pick(this.hearths, room - 1)) want.add(f); for (const f of pick(this.near, room - want.size)) want.add(f); } else { for (const f of pick(this.hearths, 2)) want.add(f); for (const f of pick(this.near, room - want.size)) want.add(f); }
    for (const [f, k] of this.lit) { const q = k + (want.has(f) ? dt * 5 : -dt * 6); if (q <= 0 || f.s <= 0) this.lit.delete(f); else this.lit.set(f, Math.min(1, q)); } for (const f of want) if (!this.lit.has(f) && this.lit.size < room) this.lit.set(f, this.lamped ? 0.02 : 1); this.lamped = this.lit.size > 0;
    for (const [f, k] of this.lit) if (f.in?.open) put(f.x, f.y + (f.low ? 0.06 : 0.5 * f.s), f.z, f.low ? 3.4 + 7 * f.s : 4.5 + 6 * f.s, f.low ? WICK : HEARTH, (f.low ? 0.5 + f.s * 0.8 : 0.5 + 0.6 * f.s) * lick(f) * k); /* cloth hides no light */ else if (f.in) put(f.x, f.y + (f.low ? 0.06 : 0.5 * f.s), f.z, -(f.low ? 3.4 + 7 * f.s : 4.5 + 6 * f.s) - (f.tall ? 50 : 0), f.low ? WICK : HEARTH, (f.low ? 0.5 + f.s * 0.8 : 0.5 + 0.6 * f.s) * lick(f) * k); else put(f.x, f.y + 0.4 * f.s, f.z, 6 + 9 * f.s, FLARE, lick(f) * (0.4 + 0.6 * f.s) * k); U.uLightN.value = l;

    for (let k = this.trails.length - 1; k >= 0; k--) { const q = this.trails[k]; if (t - q.pts[(q.n - 1) * MOMENT + 6] > LINGER) this.trails.splice(k, 1); }
    const at = this.tp.array, tint = this.tc.array; for (let k = 0; k < this.trails.length; k++) {
      const q = this.trails[k], p = q.pts, last = (q.n - 1) * SUB;
      for (let s = 0; s < ROW; s++) {
        // a smooth curve through what was seen of it, whatever the frames it had
        const j = Math.min(s, last), i = Math.min(q.n - 2, Math.floor(j / SUB)), u = q.n > 1 ? j / SUB - i : 0, b = Math.max(0, i) * MOMENT, c = Math.min(q.n - 1, i + 1) * MOMENT, a = Math.max(0, b - MOMENT), d = Math.min((q.n - 1) * MOMENT, c + MOMENT), u2 = u * u, u3 = u2 * u, o = (k * ROW + s) * 2;
        const wa = (-u3 + 2 * u2 - u) / 2, wb = (3 * u3 - 5 * u2 + 2) / 2, wc = (-3 * u3 + 4 * u2 + u) / 2, wd = (u3 - u2) / 2, left = s > last ? 0 : Math.max(0, 1 - (t - (p[b + 6] + (p[c + 6] - p[b + 6]) * u)) / LINGER);
        for (let e = 0; e < 6; e++) at[o * 3 + e] = p[a + e] * wa + p[b + e] * wb + p[c + e] * wc + p[d + e] * wd; for (let e = 0; e < 8; e += 4) { tint[o * 4 + e] = q.c[0]; tint[o * 4 + e + 1] = q.c[1]; tint[o * 4 + e + 2] = q.c[2]; tint[o * 4 + e + 3] = left; }
      }
    }
    this.tg.setDrawRange(0, this.trails.length * (ROW - 1) * 6); (this.tg.userData.of as T.Mesh).visible = this.trails.length > 0; this.tp.needsUpdate = this.tc.needsUpdate = true;
  }
  private flush(g: T.InstancedBufferGeometry, n: number, ...a: T.InstancedBufferAttribute[]) { g.instanceCount = n; (g.userData.of as T.Mesh).visible = n > 0; for (const q of a) { q.clearUpdateRanges(); if (n) { q.addUpdateRange(0, n * q.itemSize); q.needsUpdate = true; } } }
}
