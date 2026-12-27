import * as T from 'three';
import { material } from './glsl.js';
import type { View } from './view.js';

type V = [number, number, number];
/** A split in something solid with fire behind it: the line it follows, which way the surface looks and half its breadth. */
export interface Vein { p: readonly V[]; n: V; w: number }

const OVER = { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
/** A smooth way through four points, between the two in the middle. */
const bend = (a: V, b: V, c: V, d: V, t: number): V => [0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)) as V;
/** Half the band on which a split of half breadth \`w\` is painted: there is room for it to wander and for what it has burnt. */
const band = (w: number) => w * 3.4 + 0.17;

/** Splits in floors and walls, and the tear in the air that leads to the Umbral. */
export class Cracks {
  private readonly skin: T.ShaderMaterial; private readonly tear: T.Mesh; private readonly at = { value: new T.Vector3() }; private readonly gape = { value: 0 }; private kept = false; private seeds = 0;
  constructor(private readonly view: View) {
    this.skin = material({ late: true, ...OVER, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vert: 'in vec3 aK;out vec3 vP;out vec2 vQ;out vec3 vK;void main(){vP=position;vQ=uv;vK=aK;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', frag: /* glsl */ `in vec3 vP;in vec2 vQ;in vec3 vK;
void main(){
  float s=vK.z,x=vQ.x,r=vK.x*3.4+.17;
  float a=texture(uNoise,vec2(x*.21+s,s*3.1)).r-.5,b=texture(uNoise,vec2(x*.83+s*3.,.37+s)).g-.5,c=texture(uNoise,vec2(x*2.7,s*7.+vQ.y*2.1)).g-.5;
  float d=abs(vQ.y+a*.3+b*.2+c*.07),px=fwidth(vQ.y)*.75; // it wanders, and its lips are ragged
  float w=vK.x*vK.y*clamp(.25+2.2*(texture(uNoise,vec2(x*.37+.7,s*5.)).r-.22),.12,1.5),thin=min(1.,(w+.004)/max(px,1e-4));
  float core=smoothstep(w+px,w*.35-px*.35,d)*thin,burnt=smoothstep(w*2.6+.075,w*.8,d+c*.09)*(1.-smoothstep(r*.55,r,abs(vQ.y)));
  float beat=.74+.2*sin(uTime*1.3-x*1.9+s*40.)+.5*(texture(uNoise,vec2(x*.13-uTime*.045,s)).r-.4);
  vec3 hot=mix(vec3(1.7,.17,.02),vec3(4.2,1.75,.42),smoothstep(w*.75,0.,d)*beat);
  vec3 near=vec3(.62,.1,.016)*(exp(-d*d/(w*w*5.+.0022))*.5+exp(-d*d/(r*r*.16))*.09)*vK.y*(1.-smoothstep(r*.6,r,abs(vQ.y)));
  float air=(applyFog(vec3(1.),vP)-applyFog(vec3(0.),vP)).g,dark=burnt*.86*min(1.,thin*2.);
  outColor=vec4((hot*core+near)*beat*air+applyFog(vec3(.012,.009,.008),vP)*dark,max(dark,core));
}` });
    const hold = new T.Mesh(new T.BufferGeometry(), this.skin); hold.geometry.setAttribute('position', new T.Float32BufferAttribute([], 3)); hold.frustumCulled = false; hold.visible = false; view.scene.add(hold); // so that the shader is ready before anything splits
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.tear = new T.Mesh(g, material({ late: true, ...OVER, uniforms: { uAt: this.at, uGape: this.gape }, vert: 'uniform vec3 uAt;out vec3 vP;out vec2 vQ;void main(){vec2 e=normalize(cameraPosition.xz-uAt.xz+1e-4);vQ=position.xy;vP=uAt+vec3(e.y,0.,-e.x)*position.x*1.45+vec3(0.,position.y*3.7,0.);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}', frag: /* glsl */ `in vec3 vP;in vec2 vQ;uniform float uGape;
void main(){
  float y=vQ.y,t=uTime,n=texture(uNoise,vec2(y*.4-t*.035,.21)).r-.5,m=texture(uNoise,vec2(y*1.7+t*.08,.63)).g-.5,q=texture(uNoise,vec2(y*5.7-t*.22,vQ.x*.9+.1)).g-.5;
  float x=vQ.x*1.45-n*.42-m*.14,lens=pow(max(0.,sin(PI*sat(y*1.04))),.8),gape=.3*uGape*lens*(.8+1.1*m+.12*sin(t*1.9)),d=abs(x)-gape+q*.11*lens;
  // through it one sees the other side: smoke lit from below, further away than the hole
  vec3 v=normalize(vP-cameraPosition);vec2 u=vec2(atan(v.x,v.z)*1.7,v.y*2.1);float smoke=texture(uNoise,u*.7+vec2(t*.012,-t*.04)).r*.62+texture(uNoise,u*2.3-vec2(t*.03,t*.075)).g*.38;
  vec3 far=mix(vec3(.035,.008,.022),vec3(1.9,.5,.1),smoothstep(.4,.74,smoke))+vec3(.5,.13,.1)*(1.-y)*.35;
  float edge=smoothstep(1.,.62,abs(vQ.x))*smoothstep(1.,.86,y)*smoothstep(0.,.03,y),in_=smoothstep(.02,-.025,d)*edge,rim=exp(-abs(d)*24.)*edge*(.35+.65*lens),halo=exp(-max(d,0.)*4.2)*edge*lens;
  float air=(applyFog(vec3(1.),vP)-applyFog(vec3(0.),vP)).g;
  outColor=vec4((far*in_+vec3(5.2,1.9,.42)*rim*(.75+1.1*q)*uGape+vec3(.75,.17,.035)*halo*.42*uGape)*air,in_*.96);
}` })); this.tear.frustumCulled = false; this.tear.visible = false; this.tear.renderOrder = 75; view.scene.add(this.tear);
  }
  /** Splits that are there to stay: one drawing however many. */
  lay(list: readonly Vein[]): T.Mesh {
    const P: number[] = [], Q: number[] = [], K: number[] = [], I: number[] = []; for (const { p, n, w } of list) {
      if (p.length < 2) continue; const seed = (this.seeds = (this.seeds + 0.618034) % 1), shut = Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1], p[0][2] - p[p.length - 1][2]) < 1e-3, way: V[] = [], N = p.length - 1, r = band(w);
      for (let i = 0; i < N; i++) { const a = p[i ? i - 1 : shut ? N - 1 : 0], b = p[i], c = p[i + 1], d = p[i + 2 <= N ? i + 2 : shut ? 1 : N]; for (let k = 0; k < 3; k++) way.push(bend(a, b, c, d, k / 3)); } way.push(p[N]);
      const first = P.length / 3, len: number[] = [0]; for (let i = 1; i < way.length; i++) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1], way[i][2] - way[i - 1][2])); const L = len[len.length - 1];
      way.forEach((o, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], x = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]], l = Math.hypot(...x) || 1, k = shut ? 1 : Math.min(1, len[i] / 0.35, (L - len[i]) / 0.9); for (const e of [-1, 1]) { P.push(o[0] + n[0] * 0.012 + (x[0] / l) * r * e, o[1] + n[1] * 0.012 + (x[1] / l) * r * e, o[2] + n[2] * 0.012 + (x[2] / l) * r * e); Q.push(len[i], r * e); K.push(w, Math.max(0, k), seed); } if (i) { const q = first + i * 2; I.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } });
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); g.setAttribute('aK', new T.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new T.Mesh(g, this.skin); m.renderOrder = 12; this.view.scene.add(m); return m;
  }
  /** Keeps the tear open for this frame. */
  open(x: number, y: number, z: number, k = 1) { if (this.at.value.distanceToSquared(this.tear.position.set(x, y, z)) > 1) this.gape.value = 0; this.at.value.set(x, y, z); this.tear.position.set(0, 0, 0); this.gape.value += (k - this.gape.value) * 0.05; this.kept = true; }
  update() { this.tear.visible = this.kept; this.kept = false; }
}
