import * as T from 'three';
import { material } from './glsl.js';
import { MEADOW } from './terrain.js';
import type { View } from './view.js';
import { len } from '../world/metric.js';

const TILE = 7;
/** Real blades, 25–60 cm tall, placed on the GPU around the viewer; farther off only the crops, since turf covers the rest. Nothing is stored or uploaded per frame. */
export class Grass {
  private readonly near: T.Mesh[] = [];
  private readonly far: T.Mesh[] = [];
  private readonly box = new T.Box3();
  private readonly frustum = new T.Frustum();
  private readonly pm = new T.Matrix4();
  /** Actors pressing the grass down: xz + radius. */
  readonly press = Array.from({ length: 4 }, () => new T.Vector3());
  private readonly R = 6;
  /** Blade sets and how thick they are sown right now. */
  private readonly beds: T.InstancedBufferGeometry[] = [];
  private sown = 0;

  constructor(private readonly view: View) {
    const blade = (seg: number, count: number) => {
      const pos: number[] = [], idx: number[] = [];
      for (let i = 0; i < seg; i++) pos.push(-1, i / seg, 0, 1, i / seg, 0);
      pos.push(0, 1, 0);
      for (let i = 0; i < seg; i++) { const a = i * 2; if (i < seg - 1) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else idx.push(a, a + 1, a + 2); }
      const g = new T.InstancedBufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const r = new Float32Array(count * 4);
      let s = 99 + seg;
      const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      // blades come in tufts: a handful share a spot, lean away from its middle and live or die together
      let x = 0, z = 0, w = 0, left = 0;
      for (let i = 0; i < count; i++) {
        if (left-- <= 0) { x = rnd(); z = rnd(); w = rnd(); left = 4 + Math.floor(rnd() * 9); }
        const a = rnd() * Math.PI * 2, d = (0.015 + 0.075 * rnd()) / TILE * (seg > 2 ? 1 : 1.5); r.set([(x + Math.cos(a) * d + 1) % 1, (z + Math.sin(a) * d + 1) % 1, (a + Math.PI * 2 * Math.floor(rnd() * 6)) / 43, Math.min(0.999, w * 0.93 + rnd() * 0.07)], i * 4);
      }
      g.setAttribute('aRand', new T.InstancedBufferAttribute(r, 4));
      g.instanceCount = count;
      this.beds.push(g);
      return g;
    };
    const mat = (wide: number) => material({
      side: T.DoubleSide,
      uniforms: { uWide: { value: wide }, uPress: { value: this.press }, uReach: { value: TILE * (this.R - 0.4) } },
      vert: MEADOW + /* glsl */ `
in vec4 aRand;uniform float uWide,uReach;uniform vec3 uPress[4];
out vec3 vP;out vec3 vN;out vec3 vC;out float vT;
void main(){
  vec2 p=modelMatrix[3].xz+aRand.xy*${TILE.toFixed(1)};
  float d=distance(p,cameraPosition.xz);
  vP=vN=vC=vec3(0.);vT=0.;gl_Position=vec4(0.,0.,-2.,1.);
  if(d+aRand.z*3.>uReach)return;
  vec4 sp=textureLod(uSplat,worldUV(p),0.);
  vec4 nt=textureLod(uNormalMap,worldUV(p),0.);float crop=step(.86,sp.b)*step(sp.r,.02);
  if(crop>.5){vec2 k=vec2(.955,-.295);float r=dot(p,k)*1.114;p-=k*(r-floor(r)-.5)*.6;} // sown in rows
  float clump=textureLod(uNoise,p*.045,0.).r,h0=groundH(p);vec3 gn;gn.xz=nt.rg*2.-1.;gn.y=sqrt(max(.01,1.-dot(gn.xz,gn.xz)));
  float mane=smoothstep(.46,.2,abs((sp.b*255.-128.)*.05))*step(.35,sp.r); // what grows between the ruts
  float keep=(1.-smoothstep(.12,.4,sp.r)*(1.-mane*.72))*smoothstep(.66,.92,nt.a)*smoothstep(2.4,4.2,h0)*smoothstep(.77,.86,gn.y)*(1.-smoothstep(190.,225.,h0))*mix(1.,.42,sp.g);
  keep*=smoothstep(uReach,uReach*.72,d+aRand.z*3.);
  if(aRand.w>keep*1.02||keep<.001)return; // no blade grows here
  float ht=mix(.17,.52,smoothstep(.3,.7,clump))*(.6+.8*aRand.z)*mix(1.,.7,sp.g)*sqrt(keep)*(1.-.5*mane);if(crop>.5)ht=.74+.3*aRand.z*(.6+.8*clump);
  ht*=smoothstep(.3,1.15,distance(vec3(p.x,h0+ht*.6,p.y),cameraPosition));if(ht<.02)return; // no blade hangs in front of the lens
  
  float t=position.y,a=aRand.z*43.;
  vec2 dir=vec2(cos(a),sin(a));
  vec2 w=uWind.xy;float gust=textureLod(uNoise,p*.012-w*uTime*.055,0.).r;
  float sway=(gust-.36)*1.9*uWind.z+sin(uTime*3.1+a*9.+p.x)*.07;
  vec2 lean=dir*(.22+.3*aRand.x)*(1.-.62*crop)+w*sway*(1.-.35*crop);
  for(int i=0;i<4;i++){vec2 q=p-uPress[i].xy;float r=length(q),k=smoothstep(uPress[i].z,uPress[i].z*.25,r);lean+=q/max(r,.05)*k*2.2;ht*=1.-k*.45;}
  float wd=uWide*(1.-t*.82);if(crop>.5)wd=uWide*(t>.6?1.5:.62);
  vec3 view3=normalize(cameraPosition-vec3(p.x,h0,p.y));vec2 side=normalize(mix(vec2(-dir.y,dir.x),vec2(-view3.z,view3.x),.55));
  vec3 q=vec3(p.x,h0-.02,p.y);
  q.xz+=side*position.x*wd+lean*t*t*ht;
  q.y+=ht*t*(1.-.22*dot(lean,lean)*t);
  vP=q;vT=t;
  vN=normalize(mix(gn,vec3(lean.x*-.4,1.,lean.y*-.4)+vec3(side.x,0.,side.y)*position.x*.55,.6));
  vec3 m=meadow(p);vC=mix(m*.5,m*2.1+vec3(.018,.024,.0),t)*(.78+.44*aRand.x);
  vC=mix(vC,vec3(.34,.29,.12),smoothstep(.68,.95,aRand.y*.6+clump*.5)*t*.8);if(crop>.5)vC=mix(vec3(.11,.085,.03),vec3(.5,.35,.11),smoothstep(.1,.8,t))*(.72+.5*aRand.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
}`,
      frag: /* glsl */ `in vec3 vP;in vec3 vN;in vec3 vC;in float vT;
void main(){
  float sh=shadowAt(vP,vec3(0.,1.,0.));vec3 V=normalize(cameraPosition-vP),n=normalize(vN);
  float nl=sat((dot(n,uSunDir)+.35)/1.35),back=pow(sat(dot(-V,uSunDir)),3.)*vT;
  vec3 c=vC*(uSunCol*sh*(nl*.92+back*1.15*vec3(1.05,1.1,.5))+mix(uBounce,uAmbient,.5+.5*vT)*mix(.42,1.05,vT));
  c+=uSunCol*sh*pow(max(dot(n,normalize(V+uSunDir)),0.),26.)*.05*vT;
  c+=vC*torches(vP,n);
  outColor=vec4(applyFog(c,vP),1.);
}`,
    });
    const gn = blade(3, 5040), gf = blade(2, 1800), mn = mat(0.0125), mf = mat(0.023);
    for (let i = 0; i < 9; i++) this.near.push(this.mesh(gn, mn));
    for (let i = 0; i < 110; i++) this.far.push(this.mesh(gf, mf));
  }
  private mesh(g: T.BufferGeometry, m: T.ShaderMaterial) {
    const o = new T.Mesh(g, m);
    o.frustumCulled = false;
    o.renderOrder = 10;
    o.visible = false;
    this.view.scene.add(o);
    return o;
  }
  /** `sown` tells how much a spot has been worked for crops. */
  update(cam: T.PerspectiveCamera, y: (x: number, z: number) => number, sown: (x: number, z: number) => number) {
    if (this.sown !== this.view.spec.grass) { this.sown = this.view.spec.grass; this.beds.forEach((g, i) => (g.instanceCount = Math.round((i ? 1500 : 4200) * this.sown))); }
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const cx = Math.floor(cam.position.x / TILE), cz = Math.floor(cam.position.z / TILE), low = cam.position.y - y(cam.position.x, cam.position.z) < 45;
    let a = 0, b = 0;
    if (low) for (let j = -this.R; j <= this.R; j++) for (let i = -this.R; i <= this.R; i++) {
      const x = (cx + i) * TILE, z = (cz + j) * TILE, dx = x + TILE / 2 - cam.position.x, dz = z + TILE / 2 - cam.position.z, d = len(dx, dz);
      if (d > TILE * (this.R + 0.4)) continue;
      const g = y(x + TILE / 2, z + TILE / 2);
      if (g < 1) continue;
      this.box.min.set(x, g - 3, z); this.box.max.set(x + TILE, g + 4, z + TILE);
      if (!this.frustum.intersectsBox(this.box)) continue;
      const close = d < TILE * 1.45 && a < this.near.length; if (!close && Math.max(sown(x, z), sown(x + TILE, z), sown(x, z + TILE), sown(x + TILE, z + TILE)) < 0.84) continue;
      const m = close ? this.near[a++] : this.far[b++];
      if (!m) break;
      m.position.set(x, 0, z);
      m.visible = true;
    }
    for (; a < this.near.length; a++) this.near[a].visible = false;
    for (; b < this.far.length; b++) this.far[b].visible = false;
  }
}
