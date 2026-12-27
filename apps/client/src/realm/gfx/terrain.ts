import * as T from 'three';
import { RES, SIZE, type WorldData } from '../world/layout.js';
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
// dry and brown up where the wind never rests
vec3 meadow(vec2 p,float h){return mix(meadow(p),vec3(.118,.1,.042)*(.72+.6*textureLod(uNoise,p*.021,0.).b),smoothstep(138.,246.,h)*.62);}
// the ragged grass left standing between two ruts, the snow, and the rock too steep to hold any soil
vec3 groundAt(vec2 p,vec4 sp,float worn,float h,float up){
  float nf=textureLod(uNoise,p*.07,0.).r;vec2 nz=textureLod(uNoise,p*.0105,0.).rg;float rag=(nf-.5)*.6+(nz.y-.5)*.5,lat=(sp.b*255.-128.)*.05;
  return vec3((1.-smoothstep(.1,.5,abs(lat)+rag*.55))*smoothstep(.34,.52,nz.x)*smoothstep(.2,.62,sp.r+rag*.45)*(1.-smoothstep(.06,.24,worn+rag*.2)),
    smoothstep(212.,262.,h+(nz.x-.5)*70.)*smoothstep(.62,.8,up+(nf-.5)*.15),smoothstep(.85,.73,up+(nz.x-.5)*.16+(nf-.5)*.1));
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

type Sent = { __version?: number; __webglTexture?: WebGLTexture };
/** Columns and rows of a map `n` points wide that fall within `r` metres of a place. */
const patch = (n: number, x: number, z: number, r: number) => { const c = SIZE / n, i = Math.round((x + SIZE / 2) / c), j = Math.round((z + SIZE / 2) / c), k = Math.ceil(r / c); return [Math.max(0, i - k), Math.min(n - 1, i + k), Math.max(0, j - k), Math.min(n - 1, j + k)]; };
/** Sends a patch of the maps of wear and of growth again, once they have been sent whole. */
export function retouch(gl: T.WebGLRenderer, x: number, z: number, r: number) {
  for (const [t, n] of [[U.uNormalMap.value, RES], [U.uSplat.value, RES / 2]] as Array<[T.DataTexture | null, number]>) {
    if (!t || ((gl.properties.get(t) as Sent).__version !== t.version && !t.updateRanges.length)) continue;
    const [a, b, c, d] = patch(n, x, z, r + 2); for (let k = c; k <= d; k++) t.addUpdateRange((k * n + a) * 4, (b - a + 1) * 4); t.needsUpdate = true;
  }
}
/** Sends a patch of the heights again: the whole map would hold up the game for several frames. */
export function reshape(gl: T.WebGLRenderer, x: number, z: number, r: number) {
  const t = U.uHeight.value as T.DataTexture | null, on = t && (gl.properties.get(t) as Sent); if (!on || on.__version !== t.version) return;
  const c = gl.getContext() as WebGL2RenderingContext, S = gl.state as T.WebGLState & { pixelStorei(k: number, v: number | boolean): void }, [a, b, j, k] = patch(RES, x, z, r), from = (row: number, skip: number, down: number) => { S.pixelStorei(c.UNPACK_ROW_LENGTH, row); S.pixelStorei(c.UNPACK_SKIP_PIXELS, skip); S.pixelStorei(c.UNPACK_SKIP_ROWS, down); };
  S.bindTexture(c.TEXTURE_2D, on.__webglTexture!); S.pixelStorei(c.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(c.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(c.UNPACK_ALIGNMENT, 4);
  from(RES, a, j); c.texSubImage2D(c.TEXTURE_2D, 0, a, j, b - a + 1, k - j + 1, c.RED, c.FLOAT, t.image.data as unknown as Float32Array); from(0, 0, 0);
}

export class Terrain {
  private readonly parts: T.Mesh[] = [];
  /**
   * The same ground twice. Told the number of covers from outside, the compiler cannot write each of them out: it is built in half the time, and
   * that is the one the game starts with. Written out it is drawn sooner, so it takes over as soon as the driver has it.
   */
  private readonly make: (lays: string) => T.ShaderMaterial;
  async refine(view: View) { const old = this.parts[0].material as T.ShaderMaterial, fine = this.make('8'); await view.build(fine, this.parts[0]); for (const m of this.parts) m.material = fine; old.dispose(); }
  constructor(view: View) {
    this.make = (lays) => material({ slow: 4, side: T.DoubleSide, defines: { LAYS: lays },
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
// which tile each cover is and how often it repeats, from the one at the bottom up
uniform int uLays;const vec2 LAY[8]=vec2[8](vec2(0.,.38),vec2(15.,.55),vec2(13.,.46),vec2(3.,.4),vec2(14.,.37),vec2(5.,.36),vec2(14.,.42),vec2(11.,.19));
/** Slope left on a puddle by the drops that have just fallen in it. */
vec2 drops(vec2 p){
  vec2 s=vec2(0.);
  for(int k=0;k<LAYS/4;k++){vec2 q=p*(2.3+float(k)*1.1)+float(k)*7.3,c=floor(q),f=fract(q)-.5;float h=fract(sin(dot(c,vec2(41.3,289.1)))*43758.5),t=fract(uTime*(1.1+h*.5)+h*13.);
    vec2 o=f-(vec2(fract(h*91.),fract(h*57.))-.5)*.5;float d=length(o),w=d-t*.45;s+=o/max(d,.01)*sin(w*42.)*exp(-w*w*260.)*(1.-t);}
  return s;
}
// A tile is laid with one offset here and another there, as a slow noise says, so that no pebble turns up twice in a row.
vec4 gO;float gF,gL;
void tile(float l,float s,out vec4 a,out vec4 m){
  vec2 uv=vP.xz*s;float q=gL+log2(s);a=m=vec4(0.);
  if(gF<.999){a=textureLod(uAlb,vec3(uv+gO.xy,l),q);m=textureLod(uNrm,vec3(uv+gO.xy,l),q);}
  if(gF>.001){vec4 b=textureLod(uAlb,vec3(uv+gO.zw,l),q),n=textureLod(uNrm,vec3(uv+gO.zw,l),q);float k=gF>.999?1.:smoothstep(.2,.8,gF+(b.a-a.a)*.6);a=mix(a,b,k);m=mix(m,n,k);}
}
/** Rock laid from the side its face looks to: colour and height, shade and gloss, and slope. */
vec4 rC;vec2 rR;vec3 rB;
void stone(vec3 b,float s){
  vec3 q=vP*s+s*37.;float l=gL+log2(s);b=max(b-.12,0.);b/=b.x+b.y+b.z;rC=vec4(0.);rR=vec2(0.);rB=vec3(0.);
  for(int i=0;i<3;i++){float k=i==0?b.x:i==1?b.y:b.z;if(k<=0.)continue;vec2 u=i==0?q.zy:i==1?q.xz:q.xy;vec4 t=textureLod(uAlb,vec3(u,2.),l),m=textureLod(uNrm,vec3(u,2.),l);rC+=vec4(t.rgb*t.rgb,t.a)*k;rR+=m.zw*k;m.xy=(m.xy*2.-1.)*k;rB+=i==0?vec3(0.,m.y,m.x):i==1?vec3(m.x,0.,m.y):vec3(m.xy,0.);}
}
void main(){
  vec4 nt=texture(uNormalMap,worldUV(vP.xz)),sp=texture(uSplat,worldUV(vP.xz));
  vec3 n;n.xz=nt.rg*2.-1.;n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));
  vec4 nz=texture(uNoise,vP.xz*.0105);float nf=texture(uNoise,vP.xz*.07).r;
  float h=vP.y,rock=smoothstep(.85,.73,n.y+(nz.r-.5)*.16+(nf-.5)*.1),sand=smoothstep(3.6,1.5,h+(nz.r-.5)*3.),snow=smoothstep(212.,262.,h+(nz.r-.5)*70.)*smoothstep(.62,.8,n.y+(nf-.5)*.15);
  // detail between the short side of a pixel lying on the ground and its long one: the frames put together make up for the rest
  vec3 px=dFdx(vP),py=dFdy(vP);float long2=max(dot(px,px),dot(py,py));gL=log2(float(textureSize(uAlb,0).x))+.5*log2(long2)-min(1.3,.42*log2(long2/max(length(cross(px,py)),1e-9)))+uKeen;
  {float v=nz.b*9.+nf*.35,i=floor(v);gF=smoothstep(.36,.64,v-i);gO=fract(sin(vec4(i,i,i+1.,i+1.)*vec4(12.9,78.2,12.9,78.2))*43758.5);}
  vec3 md=meadow(vP.xz,h);
  // what feet, wheels and masons have done: bare earth, two ruts with grass left between them, cobbles, sown land
  float worn=1.-texture(uNormalMap,worldUV(vP.xz+(texture(uNoise,vP.xz*.061).gb-.5)*3.2)).a,rag=(nf-.5)*.6+(nz.g-.5)*.5,lat=(sp.b*255.-128.)*.05,crop=smoothstep(.76,.9,sp.b)*step(sp.r,.02);
  float track=smoothstep(.2,.62,sp.r+rag*.45),wheel=1.-smoothstep(.12,.46,abs(abs(lat)-.84+rag*.12)),mane=(1.-smoothstep(.1,.5,abs(lat)+rag*.55))*smoothstep(.34,.52,nz.r)*track*(1.-smoothstep(.06,.24,worn+rag*.2)); // no strip of grass where a yard is trodden all over
  float soil=max(track*(1.-.9*mane),smoothstep(.16,.4,worn+rag*.3)),pave=smoothstep(.62,.8,worn+rag*.14),wood=sp.g*(1.-soil)*(1.-sand);
  float lush=smoothstep(.5,.66,nz.a*.7+nf*.3),W[8];vec3 H[8]; // how much of each cover there is here, and its colour
  W[0]=wood<.97&&soil<.97?1.:0.;H[0]=vec3(1.);
  W[1]=vD<140.?max((1.-soil)*lush*.62,wood*lush*.9):0.;H[1]=vec3(.92,.95,.8);
  W[2]=wood*(1.-.72*lush);H[2]=vec3(1.28,1.2,1.1)*(.75+.5*nz.r);
  W[3]=soil;H[3]=mix(vec3(.98,1.06,1.1),vec3(.82,.87,.9),wheel*track);
  W[4]=max(soil*(1.-pave)*max(track*(.35+.4*wheel),smoothstep(.52,.66,nz.r)*.72),smoothstep(150.,215.,h)*smoothstep(.5,.62,nf*.55+nz.b*.45)*.8);H[4]=vec3(1.12,1.08,1.);
  W[5]=pave;H[5]=vec3(1.12,1.06,.98);
  W[6]=smoothstep(1.1,2.2,h+rag)*smoothstep(4.2,2.8,h+rag*2.)*.8;H[6]=vec3(.98,.96,.95);
  W[7]=sand;H[7]=mix(vec3(1.),vec3(.45,.42,.4),smoothstep(1.1,.2,h));
  A=vec4(md,.4);M=vec4(0.,0.,.9,.9);
  for(int i=0;i<LAYS;i++){
    float w=W[i];if(w<.02)continue;vec4 a,m;tile(LAY[i].x,LAY[i].y,a,m);m.xy=m.xy*2.-1.;
    if(i==0){float gl=dot(a.rgb,vec3(.4,.5,.1))*2.9;A=vec4(md*gl*gl*mix(.85,1.35,smoothstep(14.,40.,vD)),a.a);M=m;}
    else{ // it settles first where the one below is lowest; from afar the relief of a tile would show as a grid
      float k=smoothstep(0.,1.,sat(w*2.2-1.+a.a*1.2-A.a*.55));k=max(mix(k,smoothstep(.08,.92,w),smoothstep(26.,72.,vD)),smoothstep(.8,1.,w));
      a.rgb*=a.rgb*H[i];A=mix(A,a,k);M=mix(M,m,k);
    }
  }
  if(vD>40.)A.rgb=mix(A.rgb,vec3(.052,.078,.022),wood*.62*smoothstep(40.,82.,vD)); // beyond the last fern, the colour of all of them
  if(crop>.01){float r=sin(dot(vP.xz,vec2(.955,-.295))*7.)*.5+.5;A.rgb=mix(A.rgb,mix(vec3(.13,.082,.038),vec3(.34,.235,.075),smoothstep(8.,30.,vD)*(.6+.4*r)+.12*r)*(.55+.9*A.a),crop);}
  vec3 p=n;p.xz+=M.xy*(vD<160.?.85:.4);float mot=nz.r,afar=smoothstep(12.,50.,vD)*(1.-rock)*(1.-soil)*(1.-sand)*(1.-wood)*(1.-crop);
  if(afar>.02){ // past the last blades the turf still stands in clumps
    vec2 e=vP.xz*.19;float t0=texture(uNoise,e).r,tall=texture(uNoise,vP.xz*.045).r;p.xz-=(vec2(texture(uNoise,e+vec2(.011,0.)).r,texture(uNoise,e+vec2(0.,.011)).r)-t0)*2.6*afar;A.rgb*=mix(1.,(.62+.76*t0)*mix(1.14,.84,smoothstep(.3,.7,tall)),afar);}
  if(rock>.02){
    vec3 b=pow(abs(n),vec3(5.));b/=b.x+b.y+b.z;
    // the same stone in three sizes, each four times the last, so that a crag across the valley has as much to it as the one at hand
    float far=clamp(log2(max(vD,1.)/14.)*.5,0.,2.),i0=min(floor(far),1.),f0=smoothstep(.35,1.,far-i0),hh=0.;vec3 c=vec3(0.),bump=vec3(0.);vec2 r=vec2(0.);
    for(int i=0;i<3;i++){
      float w=i==0?1.-f0:i==1?f0:smoothstep(17.,5.,vD);if(w<.01)continue;stone(b,i==2?.83:(i==0?.17:.0425)*exp2(-2.*i0));
      if(i<2){c+=rC.rgb*w;bump+=rB*w;r+=rR*w;hh+=rC.a*w;}
      else{float mean=dot(pow(textureLod(uAlb,vec3(.5,.5,2.),12.).rgb,vec3(2.)),vec3(.3,.5,.2));c*=mix(1.,clamp(dot(rC.rgb,vec3(.3,.5,.2))/max(mean,.01),.5,1.8),w*.75);bump+=rB*.75*w;hh=mix(hh,rC.a,w*.35);} // its grain, for whoever stands before it
    }
    float strata=.8+.36*texture(uNoise,vec2(vP.x*.002+vP.z*.002,vP.y*.034)).r;
    c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,.6)*strata*mix(vec3(.74,.71,.66),vec3(.56,.6,.66),smoothstep(30.,190.,h))*(.62+.7*texture(uNoise,vP.xz*.0031).g);
    c=mix(c,md*.8,smoothstep(.62,.8,n.y)*smoothstep(170.,60.,h)*.55*nz.g*1.6);
    float k=smoothstep(.2,.8,rock+(hh-.5)*.5+(texture(uNoise,vP.xz*.31).r-.5)*.5*(1.-rock));
    A.rgb=mix(A.rgb,c,k);M.zw=mix(M.zw,r,k);p=mix(p,n+bump*1.25,k);mot=mix(mot,texture(uNoise,vec2((vP.x+vP.z)*.0074,vP.y*.0105)).r,k);
  }
  if(snow>.01){ // it lies first where the ground is hollow, and the wind combs it
    vec2 w=vec2(vP.x*.94+vP.z*.34,vP.z*.94-vP.x*.34),q=vec2(w.x*.11,w.y*.42);float f=texture(uNoise,vP.xz*.31).r,fade=smoothstep(130.,30.,vD),r0=texture(uNoise,q).g,k=smoothstep(.4,mix(.75,.56,fade),snow+(nf-.5)*.42+(f-.5)*.3*fade-(A.a-.5)*.34*fade);
    vec2 g=(vec2(texture(uNoise,q+vec2(.02,0.)).g,texture(uNoise,q+vec2(0.,.02)).g)-r0)*fade;vec3 s=vec3(.33,.378,.45)*(.78+.42*mix(.5,f,fade))*(.88+.24*r0);
    A.rgb=mix(A.rgb,s,k);p=mix(p,normalize(n-vec3(g.x*.94-g.y*.34,0.,g.x*.34+g.y*.94)*1.9),k*.92);M.z=mix(M.z,.6,k);M.w=mix(M.w,1.,k*.8);}
  p=normalize(p);
  A.rgb*=.86+.34*mot;
  float cav=nt.b*2.;float ao=mix(M.w,1.,.35)*clamp(cav,.45,1.15)*(1.-.22*wheel*track);
  A.rgb*=mix(1.,clamp(cav,.7,1.2),.6);
  float wet=smoothstep(1.,.05,h)*step(-.5,h);
  float pud=0.;if(uAir.z>.25&&vD<120.){ // water gathers where the ground is level
    float low=texture(uNoise,vP.xz*.034).g*.66+texture(uNoise,vP.xz*.123).g*.34+(1.-sat(soil*1.6))*.13-wheel*track*.07+(M.w-.7)*-.12,k=smoothstep(.25,.95,uAir.z)*smoothstep(.982,.997,n.y)*(1.-sand)*(1.-snow)*smoothstep(120.,70.,vD);
    A.rgb*=1.-.34*k*smoothstep(.53,.45,low);k*=smoothstep(.462,.418,low); // round each of them the earth is dark with damp
    if(k>.01){vec2 r=uAir.y>.05&&vD<16.?drops(vP.xz)*uAir.y*smoothstep(16.,5.,vD)*.5:vec2(0.);p=normalize(mix(p,normalize(vec3(r.x,1.,r.y)),k));A.rgb*=1.-.4*k;pud=k;M.z=mix(M.z,.05,k);ao=mix(ao,1.,k);wet=max(wet,k);}
  }
  float sh=shadowAt(vP,n);
  float canopy=1.-sp.g*.62*smoothstep(60.,150.,vD),roof=wood*smoothstep(110.,50.,vD);
  A.rgb*=mix(vec3(1.),vec3(1.08,1.02,.7),roof*(1.-.8*sh));ao*=1.-roof*(uMirror<1?.44:uPlain>.5?.26:.12); // under the trees there is less sky, and what is left of it comes through leaves
  vec3 c=light(A.rgb*mix(1.,.55,wet),p,vP,mix(M.z,min(M.z,.28),wet*.8),0.,ao*mix(canopy,1.,.3),.75*(1.-soil)*(1.-sand)*(1.-rock)*(1.-snow)*(1.-max(crop,wet)),sh*canopy); // grass takes the light as leaves do, without a sheen
  if(pud>0.){vec3 v=normalize(vP-cameraPosition),r=reflect(v,p);r.y=abs(r.y)+.01;float woods=.07+.24*texture(uNoise,normalize(r.xz+1e-5)*.31+vP.xz*.0011).r; // low down they mirror whatever stands beyond, not the sky
    c+=mix(uAmbient*vec3(.2,.23,.17)+uBounce*.12,skyBase(normalize(r)),smoothstep(woods-.025,woods+.05,r.y))*pud*(.06+.8*pow(1.-sat(-v.y),4.));}
  outColor=vec4(applyFog(c,vP),1.);
}`,
      uniforms: { uAlb: U.uAlb, uNrm: U.uNrm, uLays: { value: 8 } },
    });
    const mat = this.make('uLays');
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
    this.mesh = new T.Mesh(g, material({ slow: 1,
      transparent: true, depthWrite: false, side: T.DoubleSide,
      vert: /* glsl */ `out vec3 vP;void main(){vec3 p=position;p.xz+=cameraPosition.xz;float d=length(position.xz);
        float a=smoothstep(260.,20.,d);p.y=a*uWind.z*(.13*sin(p.x*.21+uTime*1.1)+.1*sin(p.z*.27-p.x*.09+uTime*1.35));vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      frag: /* glsl */ `in vec3 vP;uniform sampler2D uPast;uniform vec4 uRip[8];uniform int uRipN;
/** What the camera saw last frame along a reflected ray; alpha says how much of it can be believed. */
vec4 mirror(vec3 p,vec3 r,float d){
  if(uPastOn<.5)return vec4(0.);
  float g=pow(110./(.3+d*.01),1./float(uMirror)),b=0.,t=(.3+d*.01)*(.9+.2*DITHER);
  for(int i=0;i<uMirror;i++){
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
void main(){
  vec3 v=vP-cameraPosition;float d=length(v);vec3 V=-v/d;
  float gh=groundH(vP.xz),dep=max(0.,vP.y-gh);
  float open=smoothstep(4.,16.,dep);
  vec2 a=(texture(uNoise,vP.xz*.021+uTime*vec2(.012,.007)).ba-.5)+(texture(uNoise,vP.xz*.0067-uTime*vec2(.004,.006)).ba-.5)*1.4+(texture(uNoise,vP.zx*.083+uTime*vec2(-.02,.024)).ba-.5)*.6*smoothstep(90.,10.,d);
  if(uAir.y>.01&&d<60.)a+=(texture(uNoise,vP.xz*1.1+uTime*vec2(.55,-.4)).ba-.5)*uAir.y*smoothstep(60.,6.,d)*1.5;
  float stir=0.;vec2 push=vec2(0.);if(d<80.)for(int i=0;i<uRipN;i++){ // whoever wades or swims leaves rings, and white water where it was
    vec4 q=uRip[i];vec2 e=vP.xz-q.xy;float l=length(e),w=l-q.z*1.3-.12,b=.15+q.z*.13,k=q.w*exp(-w*w/(b*b))*exp(-q.z*1.05)*sat(q.z*7.);
    push+=e/max(l,.05)*cos(w*(12.-q.z*1.8))*k;stir+=k*.35+q.w*exp(-l*l/(.16+q.z*.9))*exp(-q.z*1.5);}
  float amp=mix(.2,.52,open)*(.75+.25*uWind.z)*mix(1.,.35,smoothstep(150.,2200.,d));
  vec3 n=normalize(vec3(a.x*amp+push.x*.55,1.,a.y*amp+push.y*.55));
  float sh=farSun(vP)*cloudShade(vP.xz);
  float fr=.02+.98*pow(1.-sat(dot(n,V)),5.);fr=mix(fr,fr*.7,smoothstep(300.,3000.,d));
  vec3 R=reflect(-V,n);R.y=abs(R.y)+.01;R=normalize(R);
  vec3 ref=skyBase(R);float occ=0.,lh=0.;vec3 Q=reflect(-V,normalize(vec3(a.x*amp*.16,1.,a.y*amp*.16)));Q.y=abs(Q.y)+.004;
  float t=6.;for(int i=0;i<11;i++){vec3 q=vP+Q*t;float g=groundH(q.xz)+6.*smoothstep(3.,14.,groundH(q.xz)),k=smoothstep(0.,.05,(g-q.y)/t);if(k>occ){occ=k;lh=g;}t*=1.62;}
  if(occ>0.){vec3 land=mix(vec3(.022,.034,.014),vec3(.1,.095,.085),smoothstep(50.,150.,lh))*(uAmbient+uSunCol*.24*sh);ref=mix(ref,mix(land,uHorizon,sat(d/2600.)),occ*.82);}
  if(uMirror>0&&d<160.){vec4 seen=mirror(vP,normalize(Q+vec3(a.x*amp*.1+push.x*.12,0.,a.y*amp*.1+push.y*.12)),d);ref=mix(ref,seen.rgb,seen.a*smoothstep(160.,110.,d));}
  vec3 deep=vec3(.006,.045,.058),shal=vec3(.045,.17,.15);
  vec3 body=mix(shal,deep,1.-exp(-dep*.32))*(uAmbient*.95+uSunCol*(.09+.13*sh));
  vec3 H=normalize(V+uSunDir),gl=n;if(d<90.){vec2 f=(texture(uNoise,vP.xz*.83+uTime*vec2(.05,.03)).ba-.5)*.62+(texture(uNoise,vP.zx*2.9-uTime*vec2(.05,.07)).ba-.5)*.5;gl=normalize(n+vec3(f.x,0.,f.y)*smoothstep(90.,12.,d)*.55);} // up close the sun breaks up in small ripples
  float sp=pow(max(dot(gl,H),0.),mix(420.,130.,smoothstep(100.,1500.,d)));
  vec3 c=mix(body,ref,fr)+uSunCol*sp*sh*1.9*step(.0,uSunDir.y);
  float fn=texture(uNoise,vP.xz*.11+uTime*.012).r,wave=sin(dep*3.4+uTime*.9+fn*5.)*.5+.5;
  float foam=smoothstep(.95,.0,dep)*smoothstep(.42,.72,fn*.75+wave*.34)+smoothstep(.16,.0,dep)*.55;
  if(stir>.05){stir/=1.+stir*.62;float f1=texture(uNoise,vP.xz*.9+push*.06).r*.5+texture(uNoise,vP.zx*3.1-uTime*.03).g*.3+texture(uNoise,vP.xz*8.3).b*.2;foam+=smoothstep(.0,.36,stir*1.02-.18-f1*1.05)*.72;}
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
