import * as T from 'three';
import { AROUND, material, SUNLIGHT } from './glsl.js';
import { MEADOW } from './terrain.js';
import type { View } from './view.js';
import { len } from '../world/metric.js';

/** Pictures of `flora.webp`, four to a row. */
export const LEAF = { oak: 0, bough: 1, birch: 2, spruce: 3, sward: 4, seed: 5, daisy: 6, poppy: 7, fern: 8, bramble: 9, heather: 10, broom: 11, parsley: 12, nettle: 13, sapling: 14, reed: 15 };

/** What grows where: each species claims its share of a throw of dice, and the rest is left to those after it. */
const WILD = /* glsl */ `
#define SOWN(w,l,sx,sy) if(k<0.){float c=w;if(q<c){k=float(l);size=vec2(sx,sy);}else q-=c;}
float wild(vec2 p,vec4 sp,float bare,float h,inout float q,inout vec2 size){
  float k=-1.;vec4 a=textureLod(uNoise,p*.0052,0.),b=textureLod(uNoise,p*.0131+.37,0.);
  float wood=sp.g,rim=smoothstep(.06,.25,wood)*smoothstep(.72,.42,wood),open=1.-smoothstep(.1,.5,wood),moor=smoothstep(62.,118.,h),far=1.-smoothstep(.02,.3,sp.a),side=smoothstep(.015,.06,sp.r)*smoothstep(.3,.16,sp.r);
  if(bare>.08){q/=max(.02,smoothstep(.46,.1,bare));SOWN(.3*smoothstep(.55,.66,b.r),${LEAF.nettle},.8,.8)}
  SOWN(.85*smoothstep(.54,.64,a.g)*smoothstep(5.4,3.9,h),${LEAF.reed},1.1,1.75)
  SOWN(wood*(.1+.6*smoothstep(.36,.5,b.r)),${LEAF.fern},1.45,.86)
  SOWN((rim*.2+wood*.07)*smoothstep(.5,.62,b.g)*far,${LEAF.bramble},1.75,1.12)
  SOWN((rim*.07+wood*.05)*far,${LEAF.sapling},1.15,1.5)
  SOWN(open*.3*smoothstep(.57,.66,b.b)*(1.-moor*.7)*far,${LEAF.broom},1.55,1.35)
  SOWN((moor*(.05+.83*smoothstep(.45,.56,a.b+(b.g-.5)*.22))+.5*smoothstep(.6,.7,a.b)*smoothstep(52.,80.,h)*(1.-moor))*(1.-wood*.8)*far,${LEAF.heather},.92,.6)
  SOWN(side*.3+rim*.1,${LEAF.parsley},.8,1.02)
  SOWN(open*(1.-moor)*.5*smoothstep(.6,.72,b.r)*far,${LEAF.poppy},.85,.62)
  SOWN(open*(1.-moor)*.5*smoothstep(.56,.66,b.a),${LEAF.daisy},.8,.5)
  SOWN((.1+open*.5*smoothstep(.48,.62,a.a))*(.25+.75*far),${LEAF.seed},.85,.88)
  SOWN(.3,${LEAF.sward},.95,.6)
  return k;
}`;

/** Side of a plot in metres, how far plots are sown, plants in each and cards that make one up. */
interface Bed { side: number; reach: number; n: number; cards: number; order: number; wild?: boolean }
const BEDS: Bed[] = [
  { side: 4, reach: 34, n: 250, cards: 1, order: 10.4 }, // turf: closes the meadow between the blades
  { side: 16, reach: 78, n: 230, cards: 3, order: 11, wild: true },
];

/** Turf, flowers, ferns and bushes. Plots of cards sown by the vertex shader from the maps of the island; only the corners of those in sight are sent. */
export class Plants {
  private readonly beds: { spec: Bed; mesh: T.Mesh; at: T.InstancedBufferAttribute; geo: T.InstancedBufferGeometry; share: { value: number }; n: number }[] = [];
  private readonly box = new T.Box3(); private readonly frustum = new T.Frustum(); private readonly pm = new T.Matrix4();
  private readonly found = new Float32Array(1024 * 3);

  constructor(private readonly view: View, leaves: T.Texture, press: T.Vector3[]) {
    for (const spec of BEDS) {
      const pos: number[] = [], seed: number[] = [], idx: number[] = []; let s = 4177 + spec.n; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < spec.n; i++) { const r = [rnd(), rnd(), (i + 0.5) / spec.n, rnd()]; for (let k = 0; k < spec.cards; k++) { const o = pos.length / 3; for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { pos.push(x, y, k / spec.cards); seed.push(...r); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } }
      const geo = new T.InstancedBufferGeometry(), at = new T.InstancedBufferAttribute(new Float32Array(1024 * 2), 2), share = { value: 1 }; geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('aSeed', new T.Float32BufferAttribute(seed, 4)); geo.setIndex(idx); at.setUsage(T.DynamicDrawUsage); geo.setAttribute('iAt', at); geo.instanceCount = 0;
      const mesh = new T.Mesh(geo, material({ slow: 1.2, side: T.DoubleSide, uniforms: { uLeaf: { value: leaves }, uPress: { value: press }, uShare: share, uBed: { value: new T.Vector2(spec.side, spec.reach) } }, defines: spec.wild ? { WILDS: 1 } : {}, vert: SUNLIGHT + AROUND + VERT, frag: FRAGMENT }));
      mesh.frustumCulled = false; mesh.renderOrder = spec.order; view.scene.add(mesh); this.beds.push({ spec, mesh, at, geo, share, n: 0 });
    }
  }

  update(cam: T.PerspectiveCamera, y: (x: number, z: number) => number) {
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const { x, z } = cam.position, high = cam.position.y - y(x, z), F = this.found;
    for (const b of this.beds) {
      const { side, reach } = b.spec, R = Math.ceil(reach / side), cx = Math.floor(x / side), cz = Math.floor(z / side); let n = 0; b.share.value = this.view.spec.grass; b.geo.setDrawRange(0, Math.ceil(b.spec.n * Math.min(1, b.share.value)) * b.spec.cards * 6);
      if (high < reach) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const px = (cx + i) * side, pz = (cz + j) * side, mx = px + side / 2, mz = pz + side / 2, d = len(mx - x, mz - z); if (d > reach + side * 0.7 || n >= 1024) continue;
        const g = y(mx, mz); if (g < 1) continue; this.box.min.set(px - 0.8, g - side * 0.7, pz - 0.8); this.box.max.set(px + side + 0.8, g + side * 0.7 + 1.8, pz + side + 0.8); if (!this.frustum.intersectsBox(this.box)) continue;
        let k = n++; for (; k > 0 && F[k * 3 - 1] > d; k--) { F[k * 3] = F[k * 3 - 3]; F[k * 3 + 1] = F[k * 3 - 2]; F[k * 3 + 2] = F[k * 3 - 1]; } F[k * 3] = px; F[k * 3 + 1] = pz; F[k * 3 + 2] = d; // nearest first
      }
      const A = b.at.array as Float32Array; let same = n === b.n; for (let k = 0; k < n; k++) { if (A[k * 2] !== F[k * 3] || A[k * 2 + 1] !== F[k * 3 + 1]) { same = false; A[k * 2] = F[k * 3]; A[k * 2 + 1] = F[k * 3 + 1]; } }
      b.n = b.geo.instanceCount = n; b.mesh.visible = n > 0; if (same || !n) continue; b.at.clearUpdateRanges(); b.at.addUpdateRange(0, n * 2); b.at.needsUpdate = true;
    }
  }
}

const VERT = MEADOW + WILD + /* glsl */ `
in vec4 aSeed;in vec2 iAt;uniform vec2 uBed;uniform float uShare;uniform vec3 uPress[4];
out vec2 vUv;out vec3 vK;out vec3 vL;out vec3 vA;out vec4 vF;out vec4 vS;
/** How much of each picture is drawn on, from the foot up. */
const float TOP[16]=float[16](1.,1.,1.,1.,.75,.95,.83,.88,.68,.93,.91,.9,.9,.85,.92,.91);
void main(){
  vL=vA=vec3(0.);vF=vS=vec4(0.);vUv=vec2(0.);vK=vec3(0.);gl_Position=vec4(0.,0.,-2.,1.);
  float s=fract(sin(dot(floor(iAt/uBed.x+.5),vec2(12.9898,78.233)))*43758.5453);vec2 p=iAt+fract(aSeed.xy+vec2(s,fract(s*57.31)))*uBed.x; // no two plots alike
  float d=distance(p,cameraPosition.xz)/uBed.y,r=fract(aSeed.w+s*7.13);
  float bush=position.z>.5?smoothstep(.12,.06,d-uShare*.36):position.z>.2?smoothstep(.12,.06,d-uShare*.62):1.;if(d>1.||aSeed.z>uShare||bush<=0.)return; // of the cards of a plant, one is enough from afar
  vec4 sp=textureLod(uSplat,worldUV(p),0.),nt=textureLod(uNormalMap,worldUV(p),0.);vec3 gt=groundT(p);float h=gt.x,bare=1.-nt.a;
  if((sp.b>.86&&sp.r<.02)||h<2.2)return;
  vec3 gn;gn.xz=nt.rg*2.-1.;gn.y=sqrt(max(.01,1.-dot(gn.xz,gn.xz)));
  vec3 gd=groundAt(p,sp,bare,h,gn.y);
  #ifdef WILDS
  float q=fract(aSeed.z*7.919+s*3.3),room=(1.-smoothstep(.12,.32,sp.r))*(1.-smoothstep(.2,.6,gd.z))*(1.-smoothstep(212.,250.,h))*(1.-smoothstep(.1,.4,gd.y));vec2 size;
  if(room<fract(r*13.7)||bare>.52)return; // trodden earth stops at .5: beyond it there are cobbles or a floor
  float k=wild(p,sp,bare,h,q,size);if(k<0.)return;
  float sunk=k==${LEAF.fern}.?.2:0.,big=smoothstep(.55,1.05,size.y),fade=1.-smoothstep(mix(.5,.84,big),mix(.62,1.,big),d+r*.06);
  size*=(.72+.56*r)*fade*bush;
  vec3 tone=vec3(.78+.4*fract(r*31.));
  if(k>${LEAF.sward - 0.5}&&k<${LEAF.poppy + 0.5})tone*=k==${LEAF.sward}.?meadow(p,h)*vec3(13.6,9.2,35.):mix(vec3(1.),meadow(p,h)*vec3(9.,7.,24.),.55);
  if(k==${LEAF.seed}.)tone*=vec3(.74,.75,.68);else if(k==${LEAF.parsley}.)tone*=.74;
  else if(k==${LEAF.bramble}.||k==${LEAF.sapling}.)tone*=vec3(1.05,.86,.72);
  else if(k==${LEAF.fern}.)tone=mix(tone,tone*vec3(1.75,1.12,.5),step(.86,fract(r*17.)));
  #else
  float sunk=0.,mane=gd.x,keep=(1.-smoothstep(.1,.36,sp.r)*(1.-mane*.8))*smoothstep(.7,.94,nt.a)*smoothstep(2.4,4.2,h)*(1.-smoothstep(.08,.45,gd.z))*(1.-smoothstep(.12,.5,gd.y))*(1.-smoothstep(254.,288.,h))*mix(1.,.3,smoothstep(.2,.7,sp.g));
  float thin=mix(1.,.36,smoothstep(.16,.8,d));if(aSeed.z>keep*thin*uShare)return;
  float clump=textureLod(uNoise,p*.045,0.).r,k=fract(r*7.7)<.05?${LEAF.seed}.:${LEAF.sward}.;
  vec2 size=vec2(.5+.55*d,mix(.3,.58,smoothstep(.32,.68,clump)))*(.75+.5*r)*mix(.6,1.,keep)*(1.-.4*mane);size*=1.-smoothstep(.82,1.,d+r*.05);
  vec3 tone=meadow(p,h)*vec3(14.,9.4,36.)*(.82+.32*fract(r*31.));if(k==${LEAF.seed}.){size.y*=1.3;tone*=vec3(.42,.46,.5);}tone*=mix(vec3(1.),vec3(.62,.8,.7),sp.g);
  #endif
  if(size.y<.02)return;
  float a=r*43.+position.z*PI;vec2 dir=vec2(cos(a),sin(a)),out2=vec2(-dir.y,dir.x);
  vec3 o=vec3(p.x,h-.03,p.y),e=o+vec3(0.,size.y*.5,0.)-cameraPosition;float away=length(e);
  #ifdef WILDS
  float solo=position.z<.2?smoothstep(.06,.12,d-uShare*.62):0.;if(solo>0.){vec2 face=normalize(vec2(-e.z,e.x));dir=normalize(mix(dir,face*(dot(face,dir)<0.?-1.:1.),.8*solo));out2=vec2(-dir.y,dir.x);} // the one left turns to whoever looks
  size.y*=smoothstep(.1,.42,abs(dot(out2,e.xz))/max(length(e.xz),.01)); // a card seen on edge would hang there like a ribbon: the other two do its work
  #else
  vec2 face=normalize(vec2(-e.z,e.x));dir=normalize(mix(dir,face*(dot(face,dir)<0.?-1.:1.),.6));out2=vec2(-dir.y,dir.x); // half turned to whoever looks: no tuft is seen on edge
  #endif
  float shy=smoothstep(.25,.95,away/max(size.x,.5)); // nothing hangs in front of the lens, nor between it and whoever it follows
  if(uGaze.w>0.&&away<14.){vec3 b=uGaze.xyz-cameraPosition;shy=min(shy,smoothstep(.2,.8,distance(e,b*clamp(dot(e,b)/dot(b,b),0.,.94))/max(size.x*.6,.4)));}
  if(shy<fract(r*91.)*.6)return;size*=vec2(mix(.4,1.,shy),mix(.25,1.,shy)); // fewer and smaller, not a row of combs
  float gust=textureLod(uNoise,p*.012-uWind.xy*uTime*.055,0.).r;vec2 lean=uWind.xy*((gust-.36)*1.3*uWind.z+sin(uTime*2.6+a*3.+p.x)*.05)*size.y;
  for(int i=0;i<4;i++){vec2 b=p-uPress[i].xy;float l=length(b),f=smoothstep(uPress[i].z+size.x*.3,uPress[i].z*.3,l);lean+=b/max(l,.05)*f*size.y*1.1;size.y*=1.-.4*f;}
  float y=position.y*TOP[int(k)];vec2 f=dir*position.x*size.x+out2*(position.z-.33)*y*size.y*.5+lean*y*y;
  vec3 P=o+vec3(f.x,(y-sunk)*size.y+dot(gt.yz,f),f.y),n=normalize(gn*.8+vec3(dir.x,0.,dir.y)*position.x*1.1+vec3(out2.x,0.,out2.y)*.18*sign(dot(out2,-e.xz))),V=(cameraPosition-P)/max(away,.01);
  float side=r>.5?position.x+.5:.5-position.x;vUv=(vec2(mod(k,4.),floor(k*.25))+.012+vec2(side,1.-y)*.976)*.25;
  vK=vec3(k>3.5&&(k<7.5||k>14.5)?.6:.28,y,1./size.y); // from afar a blade is narrower than a pixel
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  // cards overlap many times over, so their corners bring the light and the haze ready. Only the shadow is left for later: Direct3D cannot compare depths in a vertex
  float sun=farSun(P)*cloudShade(P.xz),far=distance(o,uFocus),nl=dot(n,uSunDir);gSun=sun;
  if(uShadowOn>.5&&far<118.)vS=far<25.?vec4((uShadowM0*vec4(P+vec3(0.,uTexel.x*2.,0.),1.)).xyz,-1.):vec4((uShadowM1*vec4(P+vec3(0.,uTexel.y,0.),1.)).xyz,1.);
  vL=tone*uSunCol*sun*(sat((nl+.55)/1.55)*.82+vec3(1.1,1.15,.55)*(sat(.3-nl)*.34+pow(sat(dot(-V,uSunDir)),4.)*.55)+.03);
  vA=tone*(indirect(n)*.66+indirect(-n)*vec3(.4,.44,.24)+torches(P,n));
  vF.rgb=applyFog(vec3(0.),P);vF.w=applyFog(vec3(1.),P).g-vF.g;
}`;

const FRAGMENT = /* glsl */ `in vec2 vUv;in vec3 vK;in vec3 vL;in vec3 vA;in vec4 vF;in vec4 vS;uniform sampler2D uLeaf;
void main(){
  vec2 z=vUv*vec2(textureSize(uLeaf,0));float lod=clamp(.5*log2(max(dot(dFdx(z),dFdx(z)),dot(dFdy(z),dFdy(z))))+uKeen*.7,0.,4.5);
  float u=fract(vUv.x*4.)-.5;if(vK.y<(u*u*.5+.03*fract(sin(floor(u*29.)*91.7)*437.585))*vK.z)discard; // a tuft comes out of the ground in a round, each blade a little before or behind the next, not along a ruler
  vec4 t=textureLod(uLeaf,vUv,lod);float near=1./gl_FragCoord.w;if(t.a*(1.+lod*vK.x)<.42||(near<1.7&&DITHER>=smoothstep(.5,1.7,near)))discard; // a tall reed leans over the lens: what is that close thins out as a whole
  float lit=vS.w<-.5?textureLod(uShadow0,vS.xyz,0.):vS.w>.5?textureLod(uShadow1,vS.xyz,0.):1.,ao=mix(vK.x>.5?.5:.3,1.,smoothstep(0.,.62,vK.y));vec3 al=t.rgb/max(t.a,.25);
  outColor=vec4(al*al*(vL*mix(.07,1.,lit)*mix(1.,ao,.55)+vA*ao)*vF.w+vF.rgb,1.);
}`;
