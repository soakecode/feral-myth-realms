import * as T from 'three';
import { material, U } from './glsl.js';
import type { View } from './view.js';

const MOST = 6000, HALF = 11;

/**
 * Falling water: three of every four instances are streaks inside a box that wraps around the camera, the rest are
 * the rings they leave on the ground. One draw call, and nothing about a drop is ever worked out in JavaScript.
 */
export class Rain {
  private readonly geo = new T.InstancedBufferGeometry(); private readonly mesh: T.Mesh;
  /** Size of a pixel one metre away. */
  private readonly px = { value: 0.001 };
  constructor(private readonly view: View) {
    const g = this.geo, r = new Float32Array(MOST * 4); let s = 90001;
    for (let i = 0; i < r.length; i++) r[i] = (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aR', new T.InstancedBufferAttribute(r, 4)); g.instanceCount = 0;
    const m = (this.mesh = new T.Mesh(g, material({
      late: true,
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, uniforms: { uPx: this.px },
      vert: /* glsl */ `
#define H ${HALF.toFixed(1)}
in vec4 aR;uniform float uPx;out vec2 vQ;flat out float vK,vR;
/** Under a roof, however high the drop still is. */
bool dry(vec3 p){for(int i=0;i<uRoomN;i++){vec4 a=uRoomP[i],q=uRoomQ[i];vec2 d=p.xz-a.xz;d=vec2(d.x*q.x-d.y*q.y,d.x*q.y+d.y*q.x);if(p.y<a.w&&p.y>a.y-3.&&(q.w>0.?all(lessThan(abs(d),q.zw+.25)):length(d)<q.z+.25))return true;}return false;}
void main(){
  vQ=position.xy;vK=vR=0.;gl_Position=vec4(0.,0.,-2.,1.);
  if((gl_InstanceID&3)==0){
    float a=uTime*(2.6+aR.w)+aR.w*9.,n=floor(a),t=a-n;vec2 h=fract(vec2(aR.x,aR.z)+n*vec2(.754877,.569840));
    vec2 c=cameraPosition.xz,q=mod(h*14.-c+7.,14.)-7.+c;float y=max(groundH(q),0.)+.025,d=distance(vec3(q.x,y,q.y),cameraPosition);
    vK=(1.-t)*smoothstep(7.,3.,distance(q,c))*smoothstep(.4,1.,d)*.9;vR=t;if(vK<.01||dry(vec3(q.x,y,q.y)))return;
    gl_Position=projectionMatrix*viewMatrix*vec4(vec3(q.x,y,q.y)+vec3(position.x,0.,position.y)*(.018+.07*t),1.);return;
  }
  vec3 v=vec3(uWind.x*uWind.z*2.1,-15.-aR.w*4.,uWind.y*uWind.z*2.1),p=mod(aR.xyz*H*2.+v*uTime-cameraPosition+H,H*2.)-H+cameraPosition;
  if(p.y<max(groundH(p.xz),0.)||dry(p))return;
  vec3 e=p-cameraPosition;float d=length(e),w=max(.0026,d*uPx);vec3 u=v/length(v),s=normalize(cross(u,e));
  vK=smoothstep(1.1,3.4,d)*smoothstep(H,H*.6,d)*min(1.,.0062/w);vR=-1.;
  gl_Position=projectionMatrix*viewMatrix*vec4(p+u*position.y*(.3+.3*aR.w)+s*position.x*w,1.);
}`,
      frag: /* glsl */ `in vec2 vQ;flat in float vK,vR;
void main(){vec3 l=uAmbient*1.7+uHorizon*.75+uSunCol*.1;float a;
  if(vR<0.)a=(1.-abs(vQ.x))*(1.-vQ.y*vQ.y)*.85;else{float d=length(vQ);a=smoothstep(.19,0.,abs(d-.78))*.4+smoothstep(.35,0.,d)*step(vR,.3)*.8;}
  a=sat(a*vK);outColor=vec4(l*a,a*.8);}`,
    }))); m.frustumCulled = false; m.renderOrder = 76; m.visible = false; view.scene.add(m);
  }
  update() { const v = this.view, k = v.beyond ? 0 : U.uAir.value.y; this.mesh.visible = k > 0.02; if (k <= 0.02) return; this.geo.instanceCount = Math.min(MOST, Math.round(v.spec.motes * 20 * k)); this.px.value = (2 * Math.tan((v.camera.fov * Math.PI) / 360)) / v.internal[1] * 0.6; }
}
