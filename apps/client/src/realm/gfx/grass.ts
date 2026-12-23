import * as T from 'three';
import { material } from './glsl.js';
import { MEADOW } from './terrain.js';
import type { View } from './view.js';
import { len } from '../world/metric.js';

const TILE = 7;
/** Real blades, 25–60 cm tall, placed on the GPU around the viewer. Nothing is stored or uploaded per frame. */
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
      for (let i = 0; i < count; i++) r.set([rnd(), rnd(), rnd(), rnd()], i * 4);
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
  float clump=textureLod(uNoise,p*.045,0.).r,h0=groundH(p);vec3 gn=groundN(p);
  float keep=(1.-smoothstep(.12,.4,max(sp.r,sp.a*.9)))*smoothstep(2.4,4.2,h0)*smoothstep(.77,.86,gn.y)*(1.-smoothstep(190.,225.,h0))*mix(1.,.42,sp.g);
  keep*=smoothstep(uReach,uReach*.72,d+aRand.z*3.);
  if(aRand.w>keep*1.02||keep<.001)return; // no blade grows here
  float ht=mix(.17,.52,smoothstep(.3,.7,clump))*(.6+.8*aRand.z)*mix(1.,.7,sp.g)*sqrt(keep);
  float fl=step(.976,fract(aRand.w*57.3))*step(.5,clump)*(1.-sp.g);ht*=1.+fl*.25;
  float t=position.y,a=aRand.z*43.;
  vec2 dir=vec2(cos(a),sin(a));
  vec2 w=uWind.xy;float gust=textureLod(uNoise,p*.012-w*uTime*.055,0.).r;
  float sway=(gust-.36)*1.9*uWind.z+sin(uTime*3.1+a*9.+p.x)*.07;
  vec2 lean=dir*(.22+.3*aRand.x)+w*sway;
  for(int i=0;i<4;i++){vec2 q=p-uPress[i].xy;float r=length(q),k=smoothstep(uPress[i].z,uPress[i].z*.25,r);lean+=q/max(r,.05)*k*2.2;ht*=1.-k*.45;}
  float wd=uWide*(1.-t*.82)*(fl>.5&&t>.95?0.:1.);if(fl>.5)wd*=.7+smoothstep(.55,.8,t)*3.4;
  vec3 view3=normalize(cameraPosition-vec3(p.x,h0,p.y));vec2 side=normalize(mix(vec2(-dir.y,dir.x),vec2(-view3.z,view3.x),.55));
  vec3 q=vec3(p.x,h0-.02,p.y);
  q.xz+=side*position.x*wd+lean*t*t*ht;
  q.y+=ht*t*(1.-.22*dot(lean,lean)*t);
  vP=q;vT=t;
  vN=normalize(mix(gn,vec3(lean.x*-.4,1.,lean.y*-.4)+vec3(side.x,0.,side.y)*position.x*.55,.6));
  vec3 m=meadow(p);vC=mix(m*.42,m*1.75+vec3(.03,.028,.0),t)*(.78+.44*aRand.x);
  vC=mix(vC,vec3(.34,.29,.12),smoothstep(.68,.95,aRand.y*.6+clump*.5)*t*.8);
  if(fl>.5&&t>.5){float k=fract(aRand.w*911.);vC=k<.4?vec3(.8,.78,.7):k<.7?vec3(.75,.5,.06):vec3(.36,.2,.62);}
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
    const gn = blade(3, 5040), gf = blade(2, 1800), mn = mat(0.0075), mf = mat(0.0165);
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
  update(cam: T.PerspectiveCamera, y: (x: number, z: number) => number) {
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
      const close = d < TILE * 1.45 && a < this.near.length, m = close ? this.near[a++] : this.far[b++];
      if (!m) break;
      m.position.set(x, 0, z);
      m.visible = true;
    }
    for (; a < this.near.length; a++) this.near[a].visible = false;
    for (; b < this.far.length; b++) this.far[b].visible = false;
  }
}
