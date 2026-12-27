import * as T from 'three';
import { material } from './glsl.js';
import type { View } from './view.js';
import { len3 } from '../world/metric.js';

type RGB = [number, number, number];
const LINES = 160, MARKS = 64;
/** Looks of a line. */
export const L = { tracer: 0, beam: 1, rope: 2, laser: 3 } as const;
interface Tracer { a: RGB; b: RGB; w: number; c: RGB; t: number; m: number; k: number; run: number }

/** Tracers, beams, lightning, ropes and scorch marks: two draw calls however many there are. */
export class Bolts {
  private readonly g = new T.InstancedBufferGeometry(); private readonly at: T.InstancedBufferAttribute[]; private n = 0;
  private readonly mg = new T.InstancedBufferGeometry(); private readonly mt: T.InstancedBufferAttribute[]; private mi = 0; private mn = 0;
  private readonly live: Tracer[] = [];

  constructor(view: View) {
    const attr = (g: T.InstancedBufferGeometry, n: string, c: number, s: number) => { const a = new T.InstancedBufferAttribute(new Float32Array(c * s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    const pre = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
    const add = (g: T.BufferGeometry, m: T.Material, order: number) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.visible = false; g.userData.of = o; view.scene.add(o); };
    this.g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.instanceCount = 0;
    this.at = [attr(this.g, 'iA', LINES, 4), attr(this.g, 'iB', LINES, 4), attr(this.g, 'iC', LINES, 4)];
    add(this.g, material({ late: true, ...pre, vert: /* glsl */ `in vec4 iA,iB,iC;out vec2 vQ;out vec3 vP;flat out vec4 vC;flat out float vL,vK;
void main(){vec3 a=iA.xyz,b=iB.xyz,d=b-a;float l=max(length(d),.001);d/=l;vec3 p=mix(a,b,position.y),e=p-cameraPosition;float z=length(e);vec3 s=normalize(cross(d,e)+1e-5);
  float w=max(iA.w,z*(iB.w==2.?.0009:.0013));vQ=vec2(position.x,position.y);vL=l;vK=iB.w;vC=iC;vP=p+s*position.x*w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      frag: /* glsl */ `in vec2 vQ;in vec3 vP;flat in vec4 vC;flat in float vL,vK;void main(){float x=abs(vQ.x),y=vQ.y;
  if(vK==2.){float t=fract(y*vL*7.+vQ.x*.35);vec3 c=vC.rgb*(.55+.45*smoothstep(0.,.3,abs(t-.5)))*(uAmbient*1.2+uSunCol*.3)*(1.-x*.6);outColor=vec4(applyFog(c,vP),1.);return;}
  float core=pow(max(0.,1.-x*3.2),2.),halo=pow(max(0.,1.-x),2.6);
  if(vK==1.){float n=texture(uNoise,vec2(y*vL*.11-uTime*2.4,.37+uTime*.6)).r;core*=.6+n;halo*=.45+n*.9;}
  float a=vC.a;if(vK==0.)a*=smoothstep(0.,.85,y);if(vK==3.)a*=.55+.45*sin(uTime*38.);
  outColor=vec4((vC.rgb*halo*1.3+mix(vC.rgb,vec3(1.),.65)*core*3.4)*a,0.);}` }), 74);

    this.mg.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.mg.setIndex([0, 1, 2, 0, 2, 3]); this.mg.instanceCount = 0;
    this.mt = [attr(this.mg, 'iA', MARKS, 4), attr(this.mg, 'iB', MARKS, 4), attr(this.mg, 'iC', MARKS, 4)];
    add(this.mg, material({ late: true, ...pre, vert: /* glsl */ `in vec4 iA,iB,iC;out vec2 vQ;out vec3 vP;flat out vec4 vC;flat out float vT;
void main(){vec3 n=iB.xyz,u=normalize(abs(n.y)>.9?cross(n,vec3(1.,0.,0.)):cross(n,vec3(0.,1.,0.))),v=cross(n,u);vT=uTime-iB.w;vQ=position.xy;vC=iC;vP=iA.xyz+(u*position.x+v*position.y)*iA.w+n*.015;vec4 p=projectionMatrix*viewMatrix*vec4(vP,1.);p.z-=.0006*p.w;if(vT>16.)p=vec4(2.);gl_Position=p;}`,
      frag: /* glsl */ `in vec2 vQ;in vec3 vP;flat in vec4 vC;flat in float vT;void main(){float n=texture(uNoise,vQ*.21+vP.xz*.7).r,d=length(vQ)+(n-.5)*.7;if(d>1.)discard;float f=1.-smoothstep(11.,16.,vT),hot=exp(-vT*1.9);float hole=smoothstep(.95,.15,d);vec3 c=vC.rgb*hot*(smoothstep(.75,.1,d)*3.+smoothstep(.12,.0,abs(d-.5))*1.4);outColor=vec4(applyFog(vec3(.012),vP)*hole*.8*f+c,hole*.8*f);}` }), 14);
  }

  /** Drawn for one frame. */
  line(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, c: RGB, k: number, a = 1) {
    if (this.n >= LINES) return; const i = this.n++, [A, B, C] = this.at; A.setXYZW(i, ax, ay, az, w); B.setXYZW(i, bx, by, bz, k); C.setXYZW(i, c[0], c[1], c[2], a);
  }
  /** A streak that flies from a to b and dies. */
  tracer(a: RGB, b: RGB, c: RGB, w = 0.03, life = 0.12) { if (this.live.length > 70) this.live.shift(); this.live.push({ a, b, w, c, t: 0, m: life, k: L.tracer, run: 1 }); }
  /** A jagged arc, redrawn differently every frame while it lasts. */
  arc(a: RGB, b: RGB, c: RGB, w = 0.05, life = 0.12) { if (this.live.length > 70) this.live.shift(); this.live.push({ a, b, w, c, t: 0, m: life, k: L.beam, run: 0 }); }
  /** A bright line that stays put while it fades. */
  spark(a: RGB, b: RGB, c: RGB, w: number, life: number) { if (this.live.length > 70) this.live.shift(); this.live.push({ a, b, w, c, t: 0, m: life, k: L.beam, run: 2 }); }
  zigzag(a: RGB, b: RGB, c: RGB, w: number, al = 1) {
    const d = len3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.min(9, Math.round(d / 1.3))), j = Math.min(0.42, d * 0.05); let p = a;
    for (let i = 1; i <= n; i++) { const k = i / n, e = i === n ? 0 : j, q: RGB = [a[0] + (b[0] - a[0]) * k + (Math.random() - 0.5) * 2 * e, a[1] + (b[1] - a[1]) * k + (Math.random() - 0.5) * 2 * e, a[2] + (b[2] - a[2]) * k + (Math.random() - 0.5) * 2 * e]; this.line(...p, ...q, w, c, L.beam, al); p = q; }
  }
  /** Glowing hole left on a surface with normal n. */
  mark(x: number, y: number, z: number, nx: number, ny: number, nz: number, s: number, c: RGB, now: number) {
    const i = this.mi, [A, B, C] = this.mt; this.mi = (i + 1) % MARKS; this.mn = Math.max(this.mn, i + 1); A.setXYZW(i, x, y, z, s); B.setXYZW(i, nx, ny, nz, now); C.setXYZW(i, c[0], c[1], c[2], 1);
    this.mg.instanceCount = this.mn; (this.mg.userData.of as T.Mesh).visible = true; for (const a of this.mt) { a.addUpdateRange(i * 4, 4); a.needsUpdate = true; }
  }
  update(dt: number) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const t = this.live[i]; t.t += dt; const k = t.t / t.m; if (k >= 1) { this.live.splice(i, 1); continue; }
      if (t.run === 2) { this.line(...t.a, ...t.b, t.w, t.c, L.beam, (1 - k) * (0.55 + 0.45 * Math.sin(k * 26 + 1.6))); continue; }
      if (!t.run) { this.zigzag(t.a, t.b, t.c, t.w, 1 - k); continue; }
      // the head runs ahead, the tail catches up
      const h = Math.min(1, k * 2.2 + 0.25), s = Math.max(0, k * 1.5 - 0.35), P = (q: number, j: number) => t.a[j] + (t.b[j] - t.a[j]) * q; this.line(P(s, 0), P(s, 1), P(s, 2), P(h, 0), P(h, 1), P(h, 2), t.w, t.c, t.k, 1 - k * k);
    }
    this.g.instanceCount = this.n; (this.g.userData.of as T.Mesh).visible = this.n > 0; if (this.n) for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.n = 0;
  }
}
