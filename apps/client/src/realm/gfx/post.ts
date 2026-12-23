import * as T from 'three';
import { COMMON, MAX_LIGHTS, SUNLIGHT, U } from './glsl.js';

/**
 * Screen-space passes. Everything here reads two things only: the lit HDR image
 * and its depth. Costly work runs at half or quarter size and is brought back
 * with depth-aware filters, so edges stay as sharp as the geometry.
 */
const FSQ = 'precision highp float;out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const HEAD = 'precision highp float;precision highp sampler2D;in vec2 vUv;layout(location=0) out vec4 o;\n';
export const pass = (frag: string, uniforms: Record<string, T.IUniform>, extra: T.ShaderMaterialParameters = {}) =>
  new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: FSQ, fragmentShader: HEAD + frag, uniforms, depthTest: false, depthWrite: false, ...extra });
const tex = () => ({ value: null as T.Texture | null });
const v2 = (x = 0, y = 0) => ({ value: new T.Vector2(x, y) });

/** Depth of the focus held in first person: drawn through its own lens, right against the eye. */
const HELD = '.21';

// ---- depth ----------------------------------------------------------------------------------
/** Metres along the view axis, half size. Kept for the next frame: reflections and soft smoke read it. */
export const linearDepth = () => pass(/* glsl */ `uniform sampler2D uZ;uniform vec2 uNF;
void main(){float d=texelFetch(uZ,min(ivec2(gl_FragCoord.xy)*2,textureSize(uZ,0)-1),0).r;o=vec4(uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)));}`,
{ uZ: tex(), uNF: v2(0.2, 5200) });

// ---- ambient occlusion ------------------------------------------------------------------------
/**
 * Ground-truth ambient occlusion: for each slice through the eye, the two horizons
 * are found by marching depth and the visible arc is integrated in closed form.
 * A 4 × 4 pattern of directions is averaged back by `occlusionBlur`.
 */
export const occlusion = () => pass(/* glsl */ `uniform sampler2D uL;uniform vec2 uRay,uRes;uniform float uPx;uniform vec4 uUp;uniform ivec2 uN;
const float R=1.5;
vec3 P(vec2 u){float z=textureLod(uL,u,0.).r;return vec3((u*2.-1.)*uRay*z,-z);}
void main(){
  vec3 p=P(vUv);float z=-p.z;
  if(z>120.||z<${HELD}||uUp.w+dot(uUp.xyz,p)<.02){o=vec4(1.,z,0.,1.);return;}
  vec2 e=1./uRes;
  vec3 r=P(vUv+vec2(e.x,0.))-p,l=p-P(vUv-vec2(e.x,0.)),t=P(vUv+vec2(0.,e.y))-p,b=p-P(vUv-vec2(0.,e.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b)),V=normalize(-p);
  float px=min(R*uPx/z,uRes.y*.16);if(px<1.3){o=vec4(1.,z,0.,1.);return;}
  ivec2 c=ivec2(gl_FragCoord.xy);
  float n0=float((((c.x+c.y)&3)<<2)+(c.x&3))/16.,n1=float((c.y-c.x)&3)*.25,sum=0.;
  for(int s=0;s<uN.x;s++){
    float f=3.14159265*(float(s)+n0)/float(uN.x);vec2 d=vec2(cos(f),sin(f));
    vec3 S=normalize(cross(vec3(d,0.),V)),T0=cross(V,S),m=n-S*dot(n,S);float ml=length(m)+1e-5;
    float g=sign(dot(m,T0))*acos(clamp(dot(m,V)/ml,-1.,1.));vec2 h=vec2(-1.);
    for(int i=0;i<uN.y;i++){
      float k=(float(i)+n1+.25)/float(uN.y);vec2 q=d*(k*k*px+1.)*e;
      vec3 a=P(vUv+q)-p,w=P(vUv-q)-p;vec2 dd=vec2(dot(a,a),dot(w,w)),il=inversesqrt(dd+1e-6);
      vec2 cs=vec2(dot(a,V),dot(w,V))*il-.05,fall=clamp(1.-dd/(R*R),0.,1.);
      h=max(h,mix(vec2(-1.),cs,fall));
    }
    float h0=-acos(clamp(h.y,-1.,1.)),h1=acos(clamp(h.x,-1.,1.));
    h0=g+max(h0-g,-1.5707963);h1=g+min(h1-g,1.5707963);
    float cg=cos(g),sg=sin(g);
    sum+=ml*.25*((-cos(2.*h0-g)+cg+2.*h0*sg)+(-cos(2.*h1-g)+cg+2.*h1*sg));
  }
  float ao=clamp(sum/float(uN.x),0.,1.);
  ao=mix(ao,1.,smoothstep(50.,110.,z));o=vec4(mix(1.,ao,smoothstep(.012,.06,dot(n,V))),z,0.,1.);
}`, { uL: tex(), uRay: v2(), uRes: v2(), uPx: { value: 1 }, uUp: { value: new T.Vector4() }, uN: { value: new T.Vector2(1, 4) } });

/** One axis of the 4-wide box that undoes the pattern, without crossing silhouettes. */
export const occlusionBlur = () => pass(/* glsl */ `uniform sampler2D uT;uniform vec2 uD;
void main(){vec2 c=texture(uT,vUv).rg,s=vec2(c.r,1.),a=texture(uT,vUv-uD).rg,b=texture(uT,vUv+uD).rg,f=texture(uT,vUv-uD*2.).rg;
  float l=c.g-a.g,r=b.g-c.g,k=abs(l)<abs(r)?l:r,e=c.g*.02+.03; // follow the slope: ground seen edge-on is still one surface
  vec3 w=max(vec3(0.),1.-abs(vec3(a.g-c.g+k,b.g-c.g-k,f.g-c.g+2.*k))/e);s+=vec2(a.r,1.)*w.x+vec2(b.r,1.)*w.y+vec2(f.r,1.)*w.z;o=vec4(s.x/s.y,c.g,0.,1.);}`,
{ uT: tex(), uD: v2() });

// ---- light in the air -------------------------------------------------------------------------
/** Sun shafts marched through the shadow cascades, plus the closed-form halo of every lamp. */
export const airlight = () => {
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3, depthTest: false, depthWrite: false, vertexShader: FSQ,
    uniforms: { ...U, uL: tex(), uRay: v2(), uCam: { value: new T.Matrix4() }, uN: { value: 12 }, uHaze: { value: 1 } },
    fragmentShader: COMMON + SUNLIGHT + /* glsl */ `in vec2 vUv;layout(location=0) out vec4 o;uniform sampler2D uL;uniform vec2 uRay;uniform mat4 uCam;uniform int uN;uniform float uHaze;
uniform int uLightN;uniform vec4 uLightP[${MAX_LIGHTS}];uniform vec3 uLightC[${MAX_LIGHTS}];
float sunAt(vec3 q){
  float d=distance(q,uFocus),s=1.;
  if(d<27.)s=textureLod(uShadow0,(uShadowM0*vec4(q,1.)).xyz,0.);
  else if(d<118.)s=mix(textureLod(uShadow1,(uShadowM1*vec4(q,1.)).xyz,0.),1.,smoothstep(95.,118.,d));
  return s*textureLod(uSunVis,worldUV(q.xz),0.).r;
}
void main(){
  float z=textureLod(uL,vUv,0.).r;vec3 v=vec3((vUv*2.-1.)*uRay,-1.),C=uCam[3].xyz;float len=length(v);vec3 d=mat3(uCam)*(v/len);
  float far=min(z*len,115.),j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),st=1./float(uN);
  float sig=uFog.x*5.2*uHaze,acc=0.,T0=1.;
  for(int i=0;i<uN;i++){
    float a=(float(i)+j)*st,t=a*a*far,w=2.*a*st*far;vec3 q=C+d*t; // samples gather near the eye
    float n=textureLod(uNoise,q.xz*.011+q.y*.017+uTime*vec2(.006,.004),0.).r,den=exp(-max(q.y-uFocus.y,0.)*.05)*(.35+1.3*smoothstep(.3,.7,n));
    acc+=sunAt(q)*den*T0*w;T0*=exp(-den*sig*w);
  }
  float m=dot(d,uSunDir),k=1.36-1.2*m,ph=.0509/(k*sqrt(k))+.012;
  vec3 c=uSunCol*(acc*sig*ph*smoothstep(-.02,.1,uSunDir.y)*cloudShade(C.xz));
  for(int i=0;i<uLightN;i++){
    vec3 l=uLightP[i].xyz-C;float r=uLightP[i].w,b=dot(l,d),h=dot(l,l)-b*b;if(h>r*r)continue;
    float e=sqrt(max(h,0.)+.05),f=1.-h/(r*r);
    c+=uLightC[i]*(f*f*.0042*(1.+uHaze*.6)*max(0.,atan((min(z*len,b+r)-b)/e)+atan(b/e))/e);
  }
  o=vec4(min(c,vec3(8.)),z);
}` });
  return m;
};
export const airBlur = () => pass(/* glsl */ `uniform sampler2D uT;uniform vec2 uP;
void main(){vec4 c=texture(uT,vUv);vec4 s=vec4(c.rgb,1.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){if(i==0&&j==0)continue;vec4 q=texture(uT,vUv+vec2(i,j)*uP);float w=max(0.,1.-abs(q.a-c.a)/(c.a*.2+.15));s+=vec4(q.rgb,1.)*w;}o=vec4(s.rgb/s.w,c.a);}`,
{ uT: tex(), uP: v2() });

// ---- lens ----------------------------------------------------------------------------------------
/** Focus distance, blur before it and blur behind it. */
const COC = /* glsl */ `uniform vec3 uLens;float coc(float z){if(z<${HELD})return 0.;float c=(z-uLens.x)/max(z,.05);return c>0.?min(c*uLens.z,1.):max(c*uLens.y,-1.);}`;
export const lensPrepare = () => pass(`uniform sampler2D uT,uL;${COC}
void main(){o=vec4(min(texture(uT,vUv).rgb,vec3(14.)),coc(textureLod(uL,vUv,0.).r));}`, { uT: tex(), uL: tex(), uLens: { value: new T.Vector3() } });
/** Disc gather on a golden spiral: a sample only spreads as far as its own blur reaches. */
export const lensGather = () => pass(/* glsl */ `uniform sampler2D uT;uniform vec2 uP;uniform float uMax;
void main(){vec4 c=texture(uT,vUv);float cs=abs(c.a)*uMax,near=max(0.,-c.a),tot=1.,ang=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),r=.9;vec3 s=c.rgb;
  for(int i=0;i<44;i++){if(r>uMax)break;vec4 q=textureLod(uT,vUv+vec2(cos(ang),sin(ang))*uP*r,0.);float qs=abs(q.a)*uMax;if(q.a>c.a)qs=min(qs,cs*2.);
    float m=smoothstep(r-.6,r+.6,qs);s+=mix(s/tot,q.rgb,m);near=max(near,m*max(0.,-q.a));tot+=1.;ang+=2.39996323;r+=.95/r*1.25;}
  o=vec4(s/tot,max(near,max(0.,c.a)));}`, { uT: tex(), uP: v2(), uMax: { value: 9 } });

// ---- glow ------------------------------------------------------------------------------------------
export const glowDown = () => pass(`uniform sampler2D uT;uniform vec2 uP;uniform float uFirst;
vec3 g(vec2 d){vec3 c=min(texture(uT,vUv+d*uP).rgb,vec3(24.));if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);c/=1.+l*.06;}return c;}
void main(){o=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.);}`, { uT: tex(), uP: v2(), uFirst: { value: 0 } });
export const glowUp = () => pass(`uniform sampler2D uT;uniform vec2 uP;uniform float uK;
void main(){vec3 c=texture(uT,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 d=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.);c+=texture(uT,vUv+d*uP).rgb*2.+texture(uT,vUv+vec2(d.x,0.)*uP*1.4).rgb*.5+texture(uT,vUv+vec2(0.,d.y)*uP*1.4).rgb*.5;}o=vec4(c/16.*uK,1.);}`,
{ uT: tex(), uP: v2(), uK: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true });
export const copy = () => pass('uniform sampler2D uT;void main(){o=vec4(min(texture(uT,vUv).rgb,vec3(20.)),1.);}', { uT: tex() });

// ---- print -----------------------------------------------------------------------------------------------
/** Everything meets here, once, at screen size: occlusion, air, lens, glow, ACES film curve and grade. */
export const finish = () => pass(/* glsl */ `uniform sampler2D uT,uB,uZ,uA,uV,uD;uniform vec2 uP,uNF,uAs,uVs;uniform vec4 uOn;uniform float uExp,uHurt,uFade,uTime,uSat,uSharp,uFocusK,uFringe,uGlowK;
${COC}
vec3 aces(vec3 c){ // RRT + ODT fit by Stephen Hill
  c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
}
// four neighbours of a smaller buffer, weighed by how close their depth is to this pixel's
vec4 lift(sampler2D t,vec2 size,float z,bool alpha){
  vec2 g=vUv*size-.5,f=fract(g);ivec2 i=ivec2(floor(g)),m=ivec2(size)-1;vec4 s=vec4(0.);float W=0.;
  for(int k=0;k<4;k++){ivec2 d=ivec2(k&1,k>>1);vec4 q=texelFetch(t,clamp(i+d,ivec2(0),m),0);float qz=alpha?q.a:q.g;
    float w=(d.x==1?f.x:1.-f.x)*(d.y==1?f.y:1.-f.y)+.002;w*=1./(.02+abs(qz-z)/(z*.05+.02));s+=q*w;W+=w;}
  return s/W;
}
void main(){
  vec2 q=vUv-.5;float v=dot(q,q),z=1e4;
  if(uOn.x+uOn.y+uOn.z>0.){float d=textureLod(uZ,vUv,0.).r;z=uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}
  vec3 c=texture(uT,vUv).rgb,c0=c;float soft=0.;vec4 lens=vec4(0.);
  if(uOn.z>0.){lens=texture(uD,vUv);soft=smoothstep(.06,.5,max(lens.a,max(0.,coc(z))));}
  if(soft<1.){
    vec3 n=texture(uT,vUv+vec2(0.,uP.y)).rgb,s=texture(uT,vUv-vec2(0.,uP.y)).rgb,e=texture(uT,vUv+vec2(uP.x,0.)).rgb,w=texture(uT,vUv-vec2(uP.x,0.)).rgb;
    c=clamp(c+(c*4.-n-s-e-w)*uSharp,min(c,min(min(n,s),min(e,w))),max(c,max(max(n,s),max(e,w))));
    if(uFringe>0.){vec2 k=q*v*uFringe;c.r+=texture(uT,vUv-k).r-c0.r;c.b+=texture(uT,vUv+k).b-c0.b;}
  }
  c=mix(max(c,0.),lens.rgb,soft);
  if(uOn.x>0.){ // light bounces inside a corner too: darkness keeps some of the surface colour
    float a=lift(uA,uAs,z,false).r,l=max(c.r,max(c.g,c.b));vec3 h=clamp(c/max(l,.001),0.,1.)*.45;
    vec3 m=max(vec3(a),((a*(2.04*h-.332)-(4.795*h-.642))*a+(2.755*h+.69))*a);
    c*=mix(vec3(1.),m,uOn.x*(1.-smoothstep(1.4,5.,l)));
  }
  if(uOn.y>0.)c+=lift(uV,uVs,z,true).rgb*uOn.y;
  c+=texture(uB,vUv).rgb*uGlowK;
  if(uFocusK>0.){float g=dot(c,vec3(.3,.6,.1));c=mix(c,vec3(g)*vec3(.72,.86,1.1),uFocusK*smoothstep(.02,.3,v));}
  c=aces(c*uExp*1.3*(1.-v*.95));
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(.41666))-.055,step(vec3(.0031308),c));
  float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,uSat);
  c=mix(c*vec3(.955,.99,1.05),c*vec3(1.035,1.005,.955),smoothstep(.12,.7,l));
  c=mix(c,vec3(.32,.012,.0)*(.35+l),uHurt*smoothstep(.06,.42,v));
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
  o=vec4(c*(1.-uFade),1.);
}`, {
  uT: tex(), uB: tex(), uZ: tex(), uA: tex(), uV: tex(), uD: tex(), uP: v2(), uNF: v2(0.2, 5200), uAs: v2(1, 1), uVs: v2(1, 1), uOn: { value: new T.Vector4() }, uLens: { value: new T.Vector3() },
  uExp: { value: 1 }, uHurt: { value: 0 }, uFade: { value: 0 }, uTime: U.uTime, uSat: { value: 1 }, uSharp: { value: 0.12 }, uFocusK: { value: 0 }, uFringe: { value: 0 }, uGlowK: { value: 0.085 },
});

/** How far the sun reaches at each point of the island, marched over the height field. */
export const sunReach = () => pass(`uniform sampler2D uHeight;uniform vec3 uSunDir;
float H(vec2 u){return texelFetch(uHeight,clamp(ivec2(u*2048.),ivec2(0),ivec2(2047)),0).r;}
void main(){float h=max(H(vUv),0.)+2.5,r=1.;vec2 d=normalize(uSunDir.xz+1e-5);float g=uSunDir.y/max(length(uSunDir.xz),.05),s=9.;
  for(int i=0;i<42;i++){float y=h+g*s;if(y>420.)break;float k=(y-H(vUv+d*s/3072.))/(s*.045+1.);r=min(r,k*.5+.5);if(r<=0.)break;s*=1.115;s+=5.;}
  o=vec4(clamp(r,0.,1.));}`, { uHeight: U.uHeight, uSunDir: U.uSunDir });
