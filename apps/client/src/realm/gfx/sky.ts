import * as T from 'three';
import { material, U } from './glsl.js';
import type { View } from './view.js';

type Key = { s: number; zen: number[]; hor: number[]; glow: number[]; sun: number[]; amb: number[]; bounce: number[]; exp: number; fog: number };
const KEYS: Key[] = [
  { s: -0.28, zen: [0.008, 0.014, 0.038], hor: [0.024, 0.038, 0.072], glow: [0.03, 0.045, 0.075], sun: [0.3, 0.42, 0.66], amb: [0.05, 0.072, 0.125], bounce: [0.018, 0.021, 0.028], exp: 1.75, fog: 0.0013 },
  { s: -0.07, zen: [0.045, 0.07, 0.17], hor: [0.3, 0.2, 0.2], glow: [0.62, 0.24, 0.1], sun: [0.3, 0.3, 0.42], amb: [0.11, 0.12, 0.2], bounce: [0.05, 0.04, 0.04], exp: 1.5, fog: 0.0014 },
  { s: 0.05, zen: [0.1, 0.17, 0.37], hor: [0.72, 0.43, 0.29], glow: [1.45, 0.56, 0.18], sun: [3.9, 1.85, 0.72], amb: [0.23, 0.25, 0.36], bounce: [0.19, 0.14, 0.1], exp: 1.18, fog: 0.0013 },
  { s: 0.28, zen: [0.13, 0.28, 0.6], hor: [0.8, 0.7, 0.57], glow: [1.05, 0.62, 0.28], sun: [6.2, 4.3, 2.45], amb: [0.3, 0.39, 0.55], bounce: [0.25, 0.205, 0.135], exp: 1.0, fog: 0.00095 },
  { s: 0.85, zen: [0.09, 0.24, 0.6], hor: [0.56, 0.7, 0.86], glow: [0.55, 0.46, 0.33], sun: [6.4, 5.7, 4.6], amb: [0.35, 0.46, 0.65], bounce: [0.29, 0.25, 0.165], exp: 0.95, fog: 0.0007 },
];

export class Sky {
  /** Hours, 0–24. */
  hour = 7.6;
  readonly mesh: T.Mesh;
  /** What the weather does to the light: clouds, fog, rain, soaked ground, a bolt's flash and the strength of the wind. */
  readonly air = { cover: 0, haze: 0, rain: 0, wet: 0, flash: 0, wind: 1 };
  private readonly night = { value: 0 };
  private readonly trueSun = { value: new T.Vector3() };
  constructor(private readonly view: View) {
    const mat = material({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { uNight: this.night, uTrueSun: this.trueSun },
      vert: 'out vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      frag: /* glsl */ `
in vec3 vD;uniform float uNight;uniform vec3 uTrueSun;
float dens(vec2 p){return texture(uNoise,p).r*.62+texture(uNoise,p*2.7+.31).g*.27+texture(uNoise,p*7.3+uTime*.0004).g*.13;}
void main(){
  vec3 d=normalize(vD);vec3 c=skyBase(d);
  float s=dot(d,uTrueSun);
  c+=uSunCol*(1.-uNight)*(smoothstep(.99985,.99994,s)*22.+pow(max(s,0.),900.)*1.4);
  if(uNight>.01&&d.y>0.){
    vec3 m=normalize(uSunDir);float k=dot(d,m);
    c+=vec3(.75,.85,1.)*uNight*(smoothstep(.99965,.99975,k)*(1.5+1.3*texture(uNoise,d.xz*9.).r)+pow(max(k,0.),260.)*.12);
    vec2 q=d.xz/(d.y+.55)*90.;vec2 g=floor(q);float h=fract(sin(dot(g,vec2(41.3,289.1)))*43758.5);
    vec2 o=fract(q)-.5-(vec2(fract(h*91.),fract(h*57.))-.5)*.7;
    c+=vec3(.8,.9,1.)*uNight*step(.87,h)*exp(-dot(o,o)*140.)*(.5+.5*sin(uTime*2.+h*400.))*smoothstep(0.,.25,d.y)*1.2;
  }
  if(d.y>.012){
    vec2 w=uTime*vec2(.0011,.0006);
    vec2 p=(cameraPosition.xz+d.xz/(d.y+.045)*900.)*.00042;
    float n=dens(p+w),cv=smoothstep(.485-.5*uAir.x,.73-.46*uAir.x,n);
    if(cv>.001){
      vec2 l=uSunDir.xz*.02/(uSunDir.y+.35);
      float t=dens(p+w+l),shade=exp(-max(0.,(t-.44))*5.2),edge=pow(max(dot(d,uSunDir),0.),7.);
      vec3 lit=uSunCol*(.17+.6*edge*(1.-cv))*shade+uAmbient*1.05+uGlow*edge*.4;
      vec3 dark=uAmbient*.62+uHorizon*.16;
      vec3 cl=mix(dark,lit,.3+.7*shade);
      cl*=mix(1.,.42+1.05*n,uAir.x)*mix(1.,.34+1.5*smoothstep(.3,.72,n)*(.5+.5*shade),uAir.y*.8);cl+=vec3(.75,.85,1.15)*uAir.w*(.25+1.6*max(0.,n-.35));
      c=mix(c,mix(cl,skyBase(d),exp(-d.y*9.)*.85),cv*smoothstep(.012,.15,d.y)*.94);
    }
    float ci=(1.-uAir.x)*texture(uNoise,p*vec2(.33,1.1)*.8+w*2.).g;
    c+=uSunCol*.035*smoothstep(.5,.85,ci)*smoothstep(.06,.4,d.y);
  }
  outColor=vec4(c,0.);
}`,
    });
    this.mesh = new T.Mesh(new T.SphereGeometry(1, 24, 16), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;
    view.scene.add(this.mesh);
    this.update(0);
  }
  /** No sun, no moon, no stars: only the light set from outside. */
  umbral() { this.night.value = 0; this.trueSun.value.set(0, -1, 0); U.uAir.value.set(0, 0, 0, 0); U.uWind.value.z = 1; U.uFog.value.z = 0.00012; }
  get isNight() { return this.night.value > 0.5; }
  /** 0 by day, 1 in full night. */
  get dark() { return this.night.value; }

  update(hours: number) {
    this.hour = (this.hour + hours) % 24;
    const a = ((this.hour - 6) / 12) * Math.PI, s = Math.sin(a) * 0.8, c = Math.cos(a);
    const dir = this.trueSun.value.set(c * 0.9, s, 0.55 - 0.2 * c).normalize();
    let i = 0;
    while (i < KEYS.length - 2 && dir.y > KEYS[i + 1].s) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = T.MathUtils.clamp((dir.y - A.s) / (B.s - A.s), 0, 1);
    const mix = (u: { value: T.Vector3 }, k: 'zen' | 'hor' | 'glow' | 'sun' | 'amb' | 'bounce') => u.value.set(A[k][0] + (B[k][0] - A[k][0]) * t, A[k][1] + (B[k][1] - A[k][1]) * t, A[k][2] + (B[k][2] - A[k][2]) * t);
    mix(U.uZenith, 'zen'); mix(U.uHorizon, 'hor'); mix(U.uGlow, 'glow'); mix(U.uSunCol, 'sun'); mix(U.uAmbient, 'amb'); mix(U.uBounce, 'bounce');
    this.night.value = T.MathUtils.smoothstep(-dir.y, 0.02, 0.16);
    if (dir.y > -0.05) {
      U.uSunDir.value.copy(dir);
      U.uSunDir.value.y = Math.max(0.075, U.uSunDir.value.y);
    } else U.uSunDir.value.set(-dir.x * 0.8, Math.max(0.32, -dir.y), 0.45);
    U.uSunDir.value.normalize();
    // the hand-over between sun and moon happens in near darkness
    U.uSunCol.value.multiplyScalar(T.MathUtils.clamp(Math.abs(dir.y + 0.05) * 26, 0.04, 1));
    U.uFog.value.x = A.fog + (B.fog - A.fog) * t;
    this.view.grade.exposure = A.exp + (B.exp - A.exp) * t;
    this.overcast();
  }
  /** Clouds take the sun away and hand its light to the whole dome; fog and rain fill the air between things. */
  private overcast() {
    const a = this.air, c = a.cover, Z = U.uZenith.value, H = U.uHorizon.value, M = U.uAmbient.value, f = a.flash, dim = 1 - 0.3 * a.rain;
    U.uAir.value.set(c, a.rain, a.wet, f); U.uWind.value.z = a.wind; U.uFog.value.x = U.uFog.value.x * (1 + 0.8 * c + 2.6 * a.rain) + a.haze * 0.0105; U.uFog.value.z = 0.00012 + a.haze * 0.0011 + a.rain * 0.0004;
    this.view.grade.exposure *= 1 - 0.34 * a.rain * (1 - this.dark * 0.7); if (c < 0.001 && f < 0.001) return;
    const l = (Z.x + H.x) * 0.18 + (Z.y + H.y) * 0.24 + (Z.z + H.z) * 0.08, k = c * 0.88, grey = (v: T.Vector3, g: number) => v.set(v.x + (l * g * 0.93 - v.x) * k, v.y + (l * g * 0.98 - v.y) * k, v.z + (l * g * 1.08 - v.z) * k).multiplyScalar(dim), m = (M.x + M.y + M.z) / 3;
    grey(Z, 0.72); grey(H, 1.02); M.set(M.x + (m * 0.97 - M.x) * k * 0.7, M.y + (m - M.y) * k * 0.7, M.z + (m * 1.06 - M.z) * k * 0.7).multiplyScalar(1 + 0.22 * c - 0.2 * a.rain); U.uGlow.value.multiplyScalar(1 - 0.93 * c); U.uSunCol.value.multiplyScalar(1 - 0.9 * c); U.uBounce.value.multiplyScalar(1 - 0.3 * c);
    if (f > 0) { M.x += f * 0.55; M.y += f * 0.68; M.z += f * 0.95; H.x += f * 0.2; H.y += f * 0.25; H.z += f * 0.36; }
  }
}
