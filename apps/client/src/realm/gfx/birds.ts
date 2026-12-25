import * as T from 'three';
import { material } from './glsl.js';
import type { View } from './view.js';

export const MOST = 32;
/** One bird: a dozen triangles whose wings beat in the shader. */
export class Birds {
  private readonly g = new T.InstancedBufferGeometry(); private readonly a: T.InstancedBufferAttribute; private readonly b: T.InstancedBufferAttribute; private readonly c: T.InstancedBufferAttribute; private n = 0; private readonly mesh: T.Mesh;
  constructor(view: View) {
    // x across, y up, z ahead; `w` is how far along the wing a point sits
    const p: number[] = [], w: number[] = [], ix: number[] = [], v = (x: number, y: number, z: number, k = 0) => { p.push(x, y, z); w.push(k); return w.length - 1; };
    const nose = v(0, 0.01, 0.34), l = v(-0.07, 0, 0.1), r = v(0.07, 0, 0.1), top = v(0, 0.075, 0.1), low = v(0, -0.07, 0.08), end = v(0, 0.015, -0.24), tl = v(-0.09, 0.01, -0.42), tr = v(0.09, 0.01, -0.42);
    ix.push(nose, top, r, nose, l, top, nose, r, low, nose, low, l, end, r, top, end, top, l, end, low, r, end, l, low, end, tl, tr);
    for (const s of [1, -1]) { const a = v(0.05 * s, 0.03, 0.15, 0.05), b = v(0.05 * s, 0.03, -0.1, 0.05), c = v(0.42 * s, 0.03, 0.2, 0.5), d = v(0.42 * s, 0.03, -0.06, 0.5), e = v(0.88 * s, 0.03, 0.02, 1); ix.push(a, c, b, b, c, d, c, e, d); }
    const g = this.g; g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new T.Float32BufferAttribute(w, 1)); g.setIndex(ix); g.instanceCount = 0;
    const at = (n: string) => { const o = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); o.setUsage(T.DynamicDrawUsage); g.setAttribute(n, o); return o; }; this.a = at('iA'); this.b = at('iB'); this.c = at('iC');
    const m = (this.mesh = new T.Mesh(g, material({ late: true, side: T.DoubleSide, vert: /* glsl */ `in float aK;in vec4 iA,iB,iC;out vec3 vP,vC;
void main(){
  vec3 p=position;float s=sign(p.x),k=aK;
  if(k>0.){ // the hand of the wing follows the arm a little late; folded, it lies along the back
    float a=sin(iB.z)*iB.w,b=sin(iB.z-.9)*iB.w*1.25,x=abs(p.x),i=min(x,.42),o=max(x-.42,0.);
    vec3 q=vec3(i*cos(a)+o*cos(a+b),p.y+i*sin(a)+o*sin(a+b),p.z-o*.25);
    p=mix(q,vec3(.055+.02*k,.035-.02*k,p.z*.6-k*.3),iC.w);p.x*=s;
  }
  float cp=cos(iB.y),sp=sin(iB.y),cy=cos(iB.x),sy=sin(iB.x);p*=iA.w;p=vec3(p.x,p.y*cp+p.z*sp,p.z*cp-p.y*sp);p=vec3(p.x*cy+p.z*sy,p.y,p.z*cy-p.x*sy)+iA.xyz;
  vP=p;vC=mix(iC.rgb,k>.3?iC.rgb*mix(.75,.12,smoothstep(.45,1.,k)):iC.rgb,step(.2,iC.r));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      frag: 'in vec3 vP,vC;void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));float s=farSun(vP)*cloudShade(vP.xz);vec3 c=vC*(uSunCol*s*(.25+.55*abs(dot(n,uSunDir)))+indirect(n));outColor=vec4(applyFog(c,vP),1.);}' })));
    m.frustumCulled = false; m.renderOrder = 6; m.visible = false; view.scene.add(m);
  }
  /** `beat` is the phase of the wings and `amp` how far they swing; `fold` 1 on the ground. */
  put(x: number, y: number, z: number, size: number, yaw: number, pitch: number, beat: number, amp: number, fold: number, c: readonly [number, number, number]) { if (this.n >= MOST) return; const i = this.n++; this.a.setXYZW(i, x, y, z, size); this.b.setXYZW(i, yaw, pitch, beat, amp); this.c.setXYZW(i, c[0], c[1], c[2], fold); }
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const a of [this.a, this.b, this.c]) a.needsUpdate = true; this.n = 0; }
}
