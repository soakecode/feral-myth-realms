import * as T from 'three';
import { depthMaterial, material } from './glsl.js';
import type { View } from './view.js';

export const FLOCK = 16;
const VERT = /* glsl */ `in vec3 aK;in vec2 aC;in vec4 iA,iB,iC;out vec3 vP,vN,vC,vQ;
void turn(inout vec2 p,float a){float c=cos(a),s=sin(a);p=vec2(p.x*c+p.y*s,p.y*c-p.x*s);}
void main(){
  vec3 p=position,n=normal;vQ=p;
  if(aK.z!=0.){float a=-iB.w*(.55+.6*sin(iB.z*2.6))*aK.z;p.xy-=vec2(.062*aK.z,.285);turn(p.xy,a);turn(n.xy,a);p.xy+=vec2(.062*aK.z,.285);}
  if(aK.y!=0.){float f=iB.z+(aK.y>0.?0.:3.1416),k=smoothstep(.17,.0,p.y);p.z+=sin(f)*iC.w*.085*k;p.y+=max(cos(f),0.)*iC.w*.045*k;}
  else{
    float k=aK.x,b=iB.y;p.z+=k*.03*sin(iB.z*2.)*iC.w;p.zy-=vec2(.095,.25);turn(p.zy,b*1.5*k);turn(n.zy,b*1.5*k);p.zy+=vec2(.095,.25);
    p.zy-=vec2(0.,.16);turn(p.zy,b*.5);turn(n.zy,b*.5);p.zy+=vec2(0.,.16);p.y+=abs(sin(iB.z))*iC.w*.012;
  }
  float cy=cos(iB.x),sy=sin(iB.x);p*=iA.w;p=vec3(p.x*cy+p.z*sy,p.y,p.z*cy-p.x*sy)+iA.xyz;vN=vec3(n.x*cy+n.z*sy,n.y,n.z*cy-n.x*sy);vP=p;
  float q=aC.x;vC=q<.5?iC.rgb*aC.y:q<1.5?vec3(.52,.035,.025):q<2.5?vec3(.5,.3,.08):q<3.5?vec3(.01):mix(iC.rgb*.25,vec3(.012,.03,.026),.7)*aC.y;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
/** A hen: some two hundred triangles that peck, step and beat their wings in the shader. */
export class Hens {
  private readonly g = new T.InstancedBufferGeometry(); private readonly at: T.InstancedBufferAttribute[]; private n = 0; private readonly mesh: T.Mesh;
  constructor(view: View) {
    // x across, y up, z ahead. `aK`: how much of the neck, which leg, which wing. `aC`: what it is made of and its shade
    const P: number[] = [], K: number[] = [], C: number[] = [], ix: number[] = [], v = (x: number, y: number, z: number, k = 0, leg = 0, wing = 0, m = 0, t = 1) => { P.push(x, y, z); K.push(k, leg, wing); C.push(m, t); return P.length / 3 - 1; };
    const S = 11, tube = (rows: number[][], put: (x: number, y: number, z: number, r: number[]) => number) => { const o: number[][] = rows.map((r) => Array.from({ length: S }, (_, i) => { const a = (i / S) * 6.2832; return put(Math.sin(a) * r[2], r[1] + Math.cos(a) * r[3], r[0] - Math.cos(a) * r[3] * (r[6] ?? 0), r); })); for (let j = 0; j + 1 < o.length; j++) for (let i = 0; i < S; i++) { const a = o[j][i], b = o[j][(i + 1) % S], c = o[j + 1][i], d = o[j + 1][(i + 1) % S]; ix.push(a, b, c, b, d, c); } };
    tube([[-0.2, 0.315, 0.004, 0.012, 0, 0.8], [-0.165, 0.29, 0.036, 0.05, 0, 0.8], [-0.11, 0.25, 0.071, 0.082, 0, 0.9], [-0.04, 0.215, 0.095, 0.1, 0, 0.95], [0.035, 0.208, 0.098, 0.104, 0, 1], [0.095, 0.225, 0.08, 0.092, 0.05, 1.08, 0.2], [0.128, 0.268, 0.053, 0.058, 0.35, 1.15, 0.6], [0.142, 0.318, 0.036, 0.034, 0.75, 1.2, 0.9], [0.15, 0.358, 0.029, 0.027, 1, 1.15, 0.8], [0.163, 0.388, 0.031, 0.03, 1, 1.05, 0.3], [0.185, 0.392, 0.024, 0.024, 1, 1], [0.198, 0.388, 0.013, 0.014, 1, 1]], (x, y, z, r) => v(x, y, z, r[4], 0, 0, 0, r[5]));
    tube([[0.194, 0.388, 0.012, 0.012, 0], [0.214, 0.385, 0.007, 0.008, 0], [0.232, 0.376, 0.001, 0.002, 0]], (x, y, z) => v(x, y, z, 1, 0, 0, 2));
    const leaf = (a: number[], b: number[], c: number[], put: (q: number[]) => number) => { ix.push(put(a), put(b), put(c)); ix.push(put(a), put(c), put(b)); };
    for (const [z, h] of [[0.152, 0.022], [0.168, 0.034], [0.185, 0.024]]) leaf([0, 0.41, z - 0.014], [0, 0.412 + h, z - 0.006], [0, 0.408, z + 0.013], (q) => v(q[0], q[1], q[2], 1, 0, 0, 1)); for (const s of [-1, 1]) { leaf([0.006 * s, 0.378, 0.19], [0.016 * s, 0.345, 0.184], [0.01 * s, 0.372, 0.2], (q) => v(q[0], q[1], q[2], 1, 0, 0, 1)); const e = [[0, 0.007], [-0.006, -0.004], [0.006, -0.004]].map(([a, b]) => v(0.0285 * s, 0.396 + b, 0.179 + a, 1, 0, 0, 3)); ix.push(e[0], s > 0 ? e[1] : e[2], s > 0 ? e[2] : e[1], e[0], s > 0 ? e[2] : e[1], s > 0 ? e[1] : e[2]); }
    for (let k = -2; k < 3; k++) leaf([k * 0.008, 0.27, -0.13], [k * 0.021 + 0.014, 0.415 - Math.abs(k) * 0.022, -0.225 - (2 - Math.abs(k)) * 0.016], [k * 0.021 - 0.018, 0.4 - Math.abs(k) * 0.026, -0.245 - (2 - Math.abs(k)) * 0.012], (q) => v(q[0], q[1], q[2], 0, 0, 0, 4, 1 - Math.abs(k) * 0.12));
    for (const s of [-1, 1]) {
      const w = [[0.075, 0.285, 0.055], [0.1, 0.235, 0.075], [0.106, 0.18, 0.03], [0.09, 0.2, -0.09], [0.05, 0.265, -0.165], [0.066, 0.293, -0.05]].map((q, i) => v(q[0] * s, q[1], q[2], 0, 0, s, 0, i < 3 ? 0.86 : 0.62)), m = v(0.112 * s, 0.237, -0.02, 0, 0, s, 0, 0.8); for (let i = 0; i < 6; i++) { const a = w[i], b = w[(i + 1) % 6]; if (s > 0) ix.push(m, a, b); else ix.push(m, b, a); }
      const x = 0.043 * s, rod = (a: number[], b: number[], r: number) => { const o = [a, b].map((q) => [0, 1, 2].map((i) => v(q[0] + Math.sin(i * 2.094) * r, q[1], q[2] + Math.cos(i * 2.094) * r, 0, s, 0, 2, 0.9))); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; ix.push(o[1][i], o[0][i], o[1][j], o[1][j], o[0][i], o[0][j]); } }; rod([x * 0.9, 0.15, -0.012], [x, 0.012, 0.004], 0.0065);
      for (const [a, l] of [[0, 0.055], [0.62, 0.046], [-0.62, 0.046], [3.14, 0.026]]) leaf([x - Math.cos(a) * 0.006, 0.009, 0.004 + Math.sin(a) * 0.006], [x + Math.sin(a) * l, 0.003, 0.004 + Math.cos(a) * l], [x + Math.cos(a) * 0.006, 0.009, 0.004 - Math.sin(a) * 0.006], (q) => v(q[0], q[1], q[2], 0, s, 0, 2, 0.8));
    }
    const g = this.g; g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(K, 3)); g.setAttribute('aC', new T.Float32BufferAttribute(C, 2)); g.setIndex(ix); g.computeVertexNormals(); g.instanceCount = 0;
    this.at = ['iA', 'iB', 'iC'].map((n) => { const o = new T.InstancedBufferAttribute(new Float32Array(FLOCK * 4), 4); o.setUsage(T.DynamicDrawUsage); g.setAttribute(n, o); return o; });
    const m = (this.mesh = new T.Mesh(g, material({ late: true, vert: VERT, side: T.DoubleSide, frag: /* glsl */ `in vec3 vP,vN,vC,vQ;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec4 q=texture(uNoise,vec2(vQ.z*1.9+vQ.x*.7,vQ.y*2.6));
  // rows of feathers, each with a darker rim, finer up the neck
  vec2 f=vec2(vQ.z*.8+vQ.y*.3,vQ.y-vQ.z*.42)*vec2(26.,31.)+(q.br-.5)*vec2(.9,1.5);float row=floor(f.y),x=fract(f.x+row*.5)-.5,y=fract(f.y)-x*x*2.6,rim=y>0.?smoothstep(0.,.42,y):.86,k=(1.-smoothstep(.35,.9,max(fwidth(f.x),fwidth(f.y))))*smoothstep(.36,.26,vQ.y);
  vec3 c=vC*(.55+.85*q.g)*mix(1.,mix(.7,1.08,rim)*(.84+.32*fract(sin(row*7.+floor(f.x+row*.5)*3.)*43.7)),k);n=normalize(n+(q.rgb-.5)*.55);outColor=vec4(applyFog(light(c,n,vP,.78,0.,mix(.55,1.,smoothstep(.0,.3,vQ.y)),.12,shadowAt(vP,n)),vP),1.);}` })));
    m.frustumCulled = false; m.renderOrder = 6; m.visible = false; view.scene.add(m); view.cast(m, depthMaterial({ vert: VERT })); m.userData.told = true; view.movers.push((mark) => { if (m.visible) for (let i = 0; i < g.instanceCount; i++) { const A = this.at[0].array; mark(A[i * 4], A[i * 4 + 1] + 0.3, A[i * 4 + 2], 0.7); } });
  }
  /** `peck` 1 with the beak on the ground, `step` the phase of the legs, `amp` how fast it goes and `flap` how far the wings open. */
  put(x: number, y: number, z: number, size: number, yaw: number, peck: number, step: number, amp: number, flap: number, c: readonly number[]) { if (this.n >= FLOCK) return; const i = this.n++; this.at[0].setXYZW(i, x, y, z, size); this.at[1].setXYZW(i, yaw, peck, step, flap); this.at[2].setXYZW(i, c[0], c[1], c[2], amp); }
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const a of this.at) a.needsUpdate = true; this.n = 0; }
}
