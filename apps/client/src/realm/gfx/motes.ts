import * as T from 'three';
import { material, U } from './glsl.js';
import type { Sky } from './sky.js';
import type { View } from './view.js';

const MOST = 760, HALF = 9;

/**
 * What floats in the air: pollen that lights up inside a sunbeam, fireflies over the grass at night and
 * embers in the Umbral. One draw call; every speck lives in a box that wraps around the camera, so none
 * is ever created, moved or uploaded from JavaScript.
 */
export class Motes {
  private readonly geo = new T.InstancedBufferGeometry();
  private readonly drift = { value: new T.Vector3() };
  /** Night 0–1, embers 0–1, size of a pixel one metre away, fade while the camera is far from the ground. */
  private readonly mood = { value: new T.Vector4(0, 0, 0.001, 1) };

  constructor(private readonly view: View) {
    const g = this.geo, r = new Float32Array(MOST * 4);
    let s = 20011;
    for (let i = 0; i < r.length; i++) r[i] = (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aR', new T.InstancedBufferAttribute(r, 4));
    const m = new T.Mesh(g, material({
      late: true,
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      uniforms: { uDrift: this.drift, uMood: this.mood },
      vert: /* glsl */ `
#define H ${HALF.toFixed(1)}
in vec4 aR;uniform vec3 uDrift;uniform vec4 uMood;out vec2 vQ;flat out vec3 vC,vG,vP;
void main(){
  vQ=position.xy;vC=vG=vP=vec3(0.);gl_Position=vec4(0.,0.,-2.,1.);
  float a=aR.w*61.,fire=step(fract(aR.w*13.7),uMood.x),ember=step(.5,uMood.y);
  vec3 w=vec3(sin(uTime*.31+a)+sin(uTime*.83+a*3.)*.4,sin(uTime*.23+a*2.)*.7,cos(uTime*.27+a*1.7)+cos(uTime*.71+a*5.)*.4)*mix(.22,.6,fire);
  vec3 p=mod(aR.xyz*H*2.+uDrift*mix(1.,.12,fire*(1.-ember))+w-cameraPosition+H,H*2.)-H+cameraPosition;
  float d=distance(p,cameraPosition),size,k=smoothstep(H,H*.55,d)*smoothstep(.35,1.1,d);vec3 c;
  if(ember>.5){size=.006+.016*aR.x*aR.x;c=vec3(3.8,1.05,.2)*(.35+.65*sin(uTime*(3.+aR.y*5.)+a));}
  else{
    float g=groundH(p.xz);
    if(g<.6)return;
    if(fire>.5){ // they hang low, over meadows and under the trees, and blink on their own time
      if(aR.x>.5)return;
      p.y=g+.35+aR.y*2.1+w.y*.3;d=distance(p,cameraPosition);k=smoothstep(H,H*.55,d)*smoothstep(1.,2.6,d);
      vec4 sp=textureLod(uSplat,worldUV(p.xz),0.);k*=1.-smoothstep(.2,.5,sp.r);
      size=.013;c=vec3(1.15,1.9,.35)*pow(max(0.,sin(uTime*(.7+aR.z*.6)+a)),4.)*3.4;vG.r=-1.;
    }else{
      if(p.y<g+.05)return;
      size=.0035+.0055*aR.x*aR.x;vec3 v=(p-cameraPosition)/d;float m=dot(v,uSunDir),q=1.49-1.4*m;
      vG=uSunCol*(.2/(q*sqrt(q))+.1)*.5*(.7+.3*sin(uTime*1.7+a));c=uAmbient*.12;k*=smoothstep(14.,5.,p.y-g);
    }
  }
  float least=d*uMood.z,z=max(size,least);k*=uMood.w*(size*size)/(z*z);if(k<.004)return;
  vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vC=c*k;vG*=k;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p+(r*position.x+u*position.y)*z*(1.+fire*1.6),1.);
}`,
      // the sunlit part is looked up here, once per speck in practice: each covers a handful of pixels
      frag: /* glsl */ `in vec2 vQ;flat in vec3 vC,vG,vP;
void main(){
  float d=dot(vQ,vQ);if(d>1.)discard;float a=1.-d;vec3 c=vC;if(vG.r<0.){float e=a*a*a;outColor=vec4(c*(e*e*e*1.3+.035*a*a),0.);return;}
  if(vG.r>0.){float s=farSun(vP)*cloudShade(vP.xz);if(uShadowOn>.5)s*=textureLod(uShadow0,(uShadowM0*vec4(vP,1.)).xyz,0.);c+=vG*s;}
  outColor=vec4(c*a*a,0.);
}`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 74;
    view.scene.add(m);
  }

  /** `under`: how much of a roof there is overhead. */
  update(dt: number, sky: Sky, under = 0) {
    const v = this.view, d = this.drift.value, m = this.mood.value, wind = U.uWind.value, up = v.beyond ? 0.75 : 0.02, C = v.camera;
    d.x += wind.x * dt * 0.22; d.z += wind.y * dt * 0.22; d.y += up * dt;
    for (const k of ['x', 'y', 'z'] as const) if (d[k] > 1800) d[k] -= 1800; // whole boxes, so nothing jumps
    m.set(sky.dark, v.beyond ? 1 : 0, (2 * Math.tan((C.fov * Math.PI) / 360) / v.internal[1]) * 0.62, (v.beyond ? 1 : 1 - Math.min(1, U.uAir.value.y * 2)) * (1 - under));
    this.geo.instanceCount = v.spec.motes;
  }
}
