import * as T from 'three';
import { RES, type WorldData } from '../world/layout.js';
import { material, U } from './glsl.js';
import type { View } from './view.js';

const N = 96, LEVELS = 6;

/** Ground palette shared by terrain and grass blades. */
export const MEADOW = /* glsl */ `
vec3 meadow(vec2 p){
  float a=textureLod(uNoise,p*.0021,0.).r,b=textureLod(uNoise,p*.013,0.).g;
  vec3 c=mix(vec3(.066,.102,.025),vec3(.128,.126,.045),smoothstep(.36,.66,a));
  c=mix(c,vec3(.042,.078,.022),smoothstep(.55,.32,b)*.65);
  return c;
}
`;

export function uploadWorld(w: WorldData) {
  const h = new T.DataTexture(w.height as Float32Array<ArrayBuffer>, RES, RES, T.RedFormat, T.FloatType);
  h.minFilter = h.magFilter = T.NearestFilter;
  const n = new T.DataTexture(w.normal as Uint8Array<ArrayBuffer>, RES, RES, T.RGBAFormat), s = new T.DataTexture(w.splat as Uint8Array<ArrayBuffer>, RES / 2, RES / 2, T.RGBAFormat);
  for (const t of [n, s]) { t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; }
  n.anisotropy = 4;
  for (const t of [h, n, s]) t.needsUpdate = true;
  for (const u of [U.uHeight, U.uNormalMap, U.uSplat]) (u.value as T.Texture | null)?.dispose();
  U.uHeight.value = h; U.uNormalMap.value = n; U.uSplat.value = s;
}

export class Terrain {
  private readonly parts: T.Mesh[] = [];
  constructor(view: View) {
    const mat = material({
      vert: /* glsl */ `
in vec3 aGrid;out vec3 vP;out float vD;
void main(){
  float k=exp2(aGrid.z),s=1.5*k;
  vec2 o=floor(cameraPosition.xz/(2.*s))*2.*s,p=o+aGrid.xy*s;
  ivec2 g=ivec2(round((p+SIZE*.5)/1.5));
  float h=hTexel(g);
  float e=max(abs(aGrid.x),abs(aGrid.y))/${(N / 2).toFixed(1)};
  float m=smoothstep(.62,.94,max(abs(p.x-cameraPosition.x),abs(p.y-cameraPosition.z))/(s*${(N / 2).toFixed(1)}));
  m=max(m,step(.999,e));
  ivec2 q=ivec2(round(abs(aGrid.xy)))&1;
  if(m>0.&&(q.x|q.y)==1){ivec2 d=q*int(k);h=mix(h,(hTexel(g-d)+hTexel(g+d))*.5,m);}
  if(aGrid.z>.5){ // tuck this ring under the finer one it overlaps
    float f=s*.5;vec2 r=abs(p-floor(cameraPosition.xz/(2.*f))*2.*f);
    if(max(r.x,r.y)<${(N / 2).toFixed(1)}*f-.01)h-=2.5*s;
  }
  vP=vec3(p.x,h,p.y);vD=distance(vP,cameraPosition);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`,
      frag: MEADOW + /* glsl */ `
in vec3 vP;in float vD;uniform sampler2DArray uAlb,uNrm;
vec4 A;vec4 M;
/** Slope left on a puddle by the drops that have just fallen in it. */
vec2 drops(vec2 p){
  vec2 s=vec2(0.);
  for(int k=0;k<2;k++){vec2 q=p*(2.3+float(k)*1.1)+float(k)*7.3,c=floor(q),f=fract(q)-.5;float h=fract(sin(dot(c,vec2(41.3,289.1)))*43758.5),t=fract(uTime*(1.1+h*.5)+h*13.);
    vec2 o=f-(vec2(fract(h*91.),fract(h*57.))-.5)*.5;float d=length(o),w=d-t*.45;s+=o/max(d,.01)*sin(w*42.)*exp(-w*w*260.)*(1.-t);}
  return s;
}
void lay(float l,vec2 uv,vec2 dx,vec2 dy,float w,vec3 tint,float ov,mat2 r){
  vec4 a=textureGrad(uAlb,vec3(uv,l),dx,dy),m=textureGrad(uNrm,vec3(uv,l),dx,dy);
  float k=ov>=1.?1.:smoothstep(0.,1.,sat(w*2.2-1.+a.a*1.2-A.a*.55)*1.0);
  k=ov>=1.?1.:max(mix(k,smoothstep(.08,.92,w),smoothstep(26.,72.,vD)),smoothstep(.8,1.,w)); // from afar the relief of a tile would show as a grid
  a.rgb*=a.rgb*tint;m.xy=(m.xy*2.-1.)*r;
  A=mix(A,a,k);M=mix(M,m,k);
}
void main(){
  vec4 nt=texture(uNormalMap,worldUV(vP.xz)),sp=texture(uSplat,worldUV(vP.xz));
  vec3 n;n.xz=nt.rg*2.-1.;n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));
  vec4 nz=texture(uNoise,vP.xz*.0105);float nf=texture(uNoise,vP.xz*.07).r;
  float h=vP.y,ny=n.y+(nz.r-.5)*.16;
  float rock=smoothstep(.845,.72,ny),sand=smoothstep(3.6,1.5,h+(nz.r-.5)*3.),snow=smoothstep(212.,262.,h+(nz.r-.5)*70.)*smoothstep(.62,.8,n.y+(nf-.5)*.15);
  float dirt=max(sp.r,sp.a*smoothstep(.25,.6,nf*.55+nz.g*.5));
  vec2 uv=vP.xz*.38,dx=dFdx(uv),dy=dFdy(uv);
  vec3 md=meadow(vP.xz);
  const mat2 I=mat2(1.);
  vec4 g=textureGrad(uAlb,vec3(uv,0.),dx,dy);M=textureGrad(uNrm,vec3(uv,0.),dx,dy);M.xy=M.xy*2.-1.;
  float gl=dot(g.rgb,vec3(.4,.5,.1))*2.9;A=vec4(md*gl*gl*1.35,g.a);
  if(sp.g>.03)lay(1.,uv*1.2+.3,dx*1.2,dy*1.2,sp.g*.9,vec3(.62,.74,.6),0.,I);
  if(dirt>.03){lay(3.,uv*1.15,dx*1.15,dy*1.15,dirt,vec3(1.),0.,I);float dl=dot(A.rgb,vec3(.3,.5,.2));A.rgb=mix(A.rgb,mix(vec3(dl),A.rgb,.38)*vec3(1.12,.98,.8)+vec3(.016,.012,.007),sat(dirt*1.4));}
  if(sand>.02)lay(11.,uv*.5,dx*.5,dy*.5,sand,mix(vec3(1.),vec3(.45,.42,.4),smoothstep(1.1,.2,h)),0.,I);
  vec3 p=n;p.xz+=M.xy*(vD<160.?.85:.4);
  if(rock>.02){
    vec4 A0=A,M0=M;vec3 b=pow(abs(n),vec3(5.));b/=b.x+b.y+b.z;
    vec3 q=vP*.17;vec3 c=vec3(0.);vec2 r=vec2(0.);vec3 bump=vec3(0.);float hh=0.;
    if(b.x>.12){vec2 u=q.zy;vec2 a=dFdx(u),d=dFdy(u);vec4 t=textureGrad(uAlb,vec3(u,2.),a,d),m=textureGrad(uNrm,vec3(u,2.),a,d);c+=t.rgb*t.rgb*b.x;r+=m.zw*b.x;hh+=t.a*b.x;m.xy=m.xy*2.-1.;bump+=vec3(0.,m.y,m.x)*b.x;}
    if(b.y>.12){vec2 u=q.xz;vec2 a=dFdx(u),d=dFdy(u);vec4 t=textureGrad(uAlb,vec3(u,2.),a,d),m=textureGrad(uNrm,vec3(u,2.),a,d);c+=t.rgb*t.rgb*b.y;r+=m.zw*b.y;hh+=t.a*b.y;m.xy=m.xy*2.-1.;bump+=vec3(m.x,0.,m.y)*b.y;}
    if(b.z>.12){vec2 u=q.xy;vec2 a=dFdx(u),d=dFdy(u);vec4 t=textureGrad(uAlb,vec3(u,2.),a,d),m=textureGrad(uNrm,vec3(u,2.),a,d);c+=t.rgb*t.rgb*b.z;r+=m.zw*b.z;hh+=t.a*b.z;m.xy=m.xy*2.-1.;bump+=vec3(m.x,m.y,0.)*b.z;}
    float strata=.8+.36*texture(uNoise,vec2(vP.x*.002+vP.z*.002,vP.y*.034)).r;
    c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,.6)*strata*mix(vec3(.74,.71,.66),vec3(.56,.6,.66),smoothstep(30.,190.,h))*(.62+.7*texture(uNoise,vP.xz*.0031).g);
    c=mix(c,md*.8,smoothstep(.62,.8,n.y)*smoothstep(170.,60.,h)*.55*nz.g*1.6);
    float k=smoothstep(.2,.8,rock+(hh-.5)*.5);
    A.rgb=mix(A.rgb,c,k);M.zw=mix(M.zw,r,k);p=mix(p,n+bump*1.25,k);
  }
  if(snow>.01){float k=smoothstep(.25,.75,snow+(nf-.5)*.4);A.rgb=mix(A.rgb,vec3(.74,.79,.87),k);p=mix(p,n+vec3(M.x,0.,M.y)*.15,k*.85);M.z=mix(M.z,.55,k);}
  p=normalize(p);
  A.rgb*=.86+.34*nz.r;
  float cav=nt.b*2.;float ao=mix(M.w,1.,.35)*clamp(cav,.45,1.15);
  A.rgb*=mix(1.,clamp(cav,.7,1.2),.6);
  float wet=smoothstep(1.,.05,h)*step(-.5,h);
  float pud=0.;if(uAir.z>.25&&vD<120.){ // water gathers where the ground is level
    float k=smoothstep(.25,.95,uAir.z)*smoothstep(.982,.997,n.y)*smoothstep(.475,.415,texture(uNoise,vP.xz*.034).g+(1.-sat(dirt*1.6))*.1+(M.w-.7)*-.12)*(1.-sand)*(1.-snow)*smoothstep(120.,70.,vD);
    if(k>.01){vec2 r=uAir.y>.05&&vD<16.?drops(vP.xz)*uAir.y*smoothstep(16.,5.,vD)*.5:vec2(0.);p=normalize(mix(p,normalize(vec3(r.x,1.,r.y)),k));A.rgb*=1.-.4*k;pud=k;M.z=mix(M.z,.05,k);ao=mix(ao,1.,k);wet=max(wet,k);}
  }
  float sh=shadowAt(vP,n);
  float canopy=1.-sp.g*.62*smoothstep(60.,150.,vD);
  vec3 c=light(A.rgb*mix(1.,.55,wet),p,vP,mix(M.z,min(M.z,.28),wet*.8),0.,ao*mix(canopy,1.,.3),0.,sh*canopy);
  if(pud>0.){vec3 v=normalize(vP-cameraPosition),r=reflect(v,p);c+=skyBase(normalize(vec3(r.x,abs(r.y)+.02,r.z)))*pud*(.1+.5*pow(1.-sat(-v.y),4.));}
  outColor=vec4(applyFog(c,vP),1.);
}`,
      uniforms: { uAlb: U.uAlb, uNrm: U.uNrm },
    });
    mat.side = T.DoubleSide;
    // a complete patch underfoot, then four quadrants of rings that can be culled
    for (const quad of [-1, 0, 1, 2, 3]) {
      const pos: number[] = [], idx: number[] = [], H = N / 2, hole = H / 2 - 2;
      for (const [sx, sz] of quad < 0 ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[quad & 1 ? 1 : -1, quad & 2 ? 1 : -1]]) for (let l = quad < 0 ? 0 : 1; l < (quad < 0 ? 1 : LEVELS); l++) {
        const o = pos.length / 3;
        for (let j = 0; j <= H; j++) for (let i = 0; i <= H; i++) pos.push(i * sx, j * sz, l);
        for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) {
          if (l && i < hole && j < hole) continue;
          const a = o + j * (H + 1) + i, b = a + 1, c = a + H + 1, d = c + 1;
          // the shared diagonal always runs along +x+z in world space so rings stitch
          if (sx * sz > 0) idx.push(a, c, d, a, d, b); else idx.push(b, a, c, b, c, d);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(pos.length), 3));
      g.setAttribute('aGrid', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      const m = new T.Mesh(g, mat);
      m.frustumCulled = false;
      m.renderOrder = 20;
      m.userData.quad = quad < 0 ? null : [quad & 1 ? 1 : -1, quad & 2 ? 1 : -1];
      this.parts.push(m);
      view.scene.add(m);
    }
  }
  private readonly f = new T.Vector3();
  update(cam: T.PerspectiveCamera) {
    cam.getWorldDirection(this.f);
    const flat = Math.hypot(this.f.x, this.f.z), tv = Math.tan((cam.fov * Math.PI) / 360), dip = Math.max(0.05, flat - Math.max(0, -this.f.y) * tv), half = Math.atan2(tv * cam.aspect, dip) + 0.24, yaw = Math.atan2(this.f.z, this.f.x);
    for (const m of this.parts) {
      if (!m.userData.quad) continue;
      const [sx, sz] = m.userData.quad as [number, number], mid = Math.atan2(sz, sx), d = Math.abs(Math.atan2(Math.sin(yaw - mid), Math.cos(yaw - mid)));
      m.visible = flat < 0.55 || d < half + Math.PI / 4;
    }
  }
}

/** Sea, river and lake share one surface at y = 0. */
export class Water {
  readonly mesh: T.Mesh;
  constructor(view: View) {
    const g = new T.RingGeometry(0.5, 1, 96, 40), p = g.attributes.position as T.BufferAttribute;
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
    for (let i = 0; i < p.count; i++) { // exponential rings: dense near, reaching the horizon
      const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), k = (r - 0.5) * 2, R = 0.02 + Math.pow(Math.max(0, k), 3.2) * 4900;
      p.setXYZ(i, (x / r) * R, 0, (y / r) * R);
    }
    this.mesh = new T.Mesh(g, material({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      vert: /* glsl */ `out vec3 vP;void main(){vec3 p=position;p.xz+=cameraPosition.xz;float d=length(position.xz);
        float a=smoothstep(260.,20.,d);p.y=a*uWind.z*(.13*sin(p.x*.21+uTime*1.1)+.1*sin(p.z*.27-p.x*.09+uTime*1.35));vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      frag: /* glsl */ `in vec3 vP;uniform sampler2D uPast;
#if MIRROR>0
/** What the camera saw last frame along a reflected ray; alpha says how much of it can be believed. */
vec4 mirror(vec3 p,vec3 r,float d){
  if(uPastOn<.5)return vec4(0.);
  float g=pow(110./(.3+d*.01),1./float(MIRROR)),b=0.,t=(.3+d*.01)*(.9+.2*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))));
  for(int i=0;i<MIRROR;i++){
    vec4 c=uPastVP*vec4(p+r*t,1.);vec2 u=c.xy/c.w*.5+.5;if(c.w<.2||u.x!=clamp(u.x,0.,1.)||u.y!=clamp(u.y,0.,1.))break;
    float z=textureLod(uPastZ,u,0.).r,k=c.w-z;
    if(k>0.&&k<(t-b)*1.5+.3&&z>.3){
      for(int j=0;j<5;j++){float m=(b+t)*.5;vec4 e=uPastVP*vec4(p+r*m,1.);if(e.w>textureLod(uPastZ,e.xy/e.w*.5+.5,0.).r)t=m;else b=m;}
      c=uPastVP*vec4(p+r*t,1.);u=c.xy/c.w*.5+.5;
      if(abs(c.w-textureLod(uPastZ,u,0.).r)>.35+t*.06)return vec4(0.);
      vec2 e=smoothstep(vec2(0.),vec2(.1,.14),u)*smoothstep(vec2(0.),vec2(.1,.14),1.-u);return vec4(textureLod(uPast,u,0.).rgb,e.x*e.y);
    }
    b=t;t*=g;
  }
  return vec4(0.);
}
#endif
void main(){
  vec3 v=vP-cameraPosition;float d=length(v);vec3 V=-v/d;
  float gh=groundH(vP.xz),dep=max(0.,vP.y-gh);
  float open=smoothstep(4.,16.,dep);
  vec2 a=(texture(uNoise,vP.xz*.021+uTime*vec2(.012,.007)).ba-.5)+(texture(uNoise,vP.xz*.0067-uTime*vec2(.004,.006)).ba-.5)*1.4+(texture(uNoise,vP.zx*.083+uTime*vec2(-.02,.024)).ba-.5)*.6*smoothstep(90.,10.,d);
  if(uAir.y>.01&&d<60.)a+=(texture(uNoise,vP.xz*1.1+uTime*vec2(.55,-.4)).ba-.5)*uAir.y*smoothstep(60.,6.,d)*1.5;
  float amp=mix(.2,.52,open)*(.75+.25*uWind.z)*mix(1.,.35,smoothstep(150.,2200.,d));
  vec3 n=normalize(vec3(a.x*amp,1.,a.y*amp));
  float sh=farSun(vP)*cloudShade(vP.xz);
  float fr=.02+.98*pow(1.-sat(dot(n,V)),5.);fr=mix(fr,fr*.7,smoothstep(300.,3000.,d));
  vec3 R=reflect(-V,n);R.y=abs(R.y)+.01;R=normalize(R);
  vec3 ref=skyBase(R);float occ=0.,lh=0.;vec3 Q=reflect(-V,normalize(vec3(a.x*amp*.16,1.,a.y*amp*.16)));Q.y=abs(Q.y)+.004;
  float t=6.;for(int i=0;i<11;i++){vec3 q=vP+Q*t;float g=groundH(q.xz)+6.*smoothstep(3.,14.,groundH(q.xz)),k=smoothstep(0.,.05,(g-q.y)/t);if(k>occ){occ=k;lh=g;}t*=1.62;}
  if(occ>0.){vec3 land=mix(vec3(.022,.034,.014),vec3(.1,.095,.085),smoothstep(50.,150.,lh))*(uAmbient+uSunCol*.24*sh);ref=mix(ref,mix(land,uHorizon,sat(d/2600.)),occ*.82);}
  #if MIRROR>0
  if(d<160.){vec4 seen=mirror(vP,normalize(Q+vec3(a.x,0.,a.y)*amp*.1),d);ref=mix(ref,seen.rgb,seen.a*smoothstep(160.,110.,d));}
  #endif
  vec3 deep=vec3(.006,.045,.058),shal=vec3(.045,.17,.15);
  vec3 body=mix(shal,deep,1.-exp(-dep*.32))*(uAmbient*.95+uSunCol*(.09+.13*sh));
  vec3 H=normalize(V+uSunDir);float sp=pow(max(dot(n,H),0.),mix(420.,130.,smoothstep(100.,1500.,d)));
  vec3 c=mix(body,ref,fr)+uSunCol*sp*sh*1.9*step(.0,uSunDir.y);
  float fn=texture(uNoise,vP.xz*.11+uTime*.012).r,wave=sin(dep*3.4+uTime*.9+fn*5.)*.5+.5;
  float foam=smoothstep(.95,.0,dep)*smoothstep(.42,.72,fn*.75+wave*.34)+smoothstep(.16,.0,dep)*.55;
  c=mix(c,(uAmbient+uSunCol*.3*sh)*.8,sat(foam)*.85);
  float al=max(1.-exp(-dep*1.35),fr*.8);al=max(al,sat(foam)*.75)*smoothstep(0.,.07,dep);
  outColor=vec4(applyFog(c,vP),al);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
    view.scene.add(this.mesh);
  }
}
