import * as T from 'three';

/**
 * One lighting model for the whole island. Every material shares these uniform
 * objects, so the sun, sky, fog, shadows and torches are updated once per frame.
 */
export const MAX_LIGHTS = 6;
const v3 = (r = 0, g = 0, b = 0) => ({ value: new T.Vector3(r, g, b) });
export const U = {
  uTime: { value: 0 },
  /** x, z, radius, strength: trees shrink inside while commanding from above. */
  uClear: { value: new T.Vector4(0, 0, 1, 0) },
  uSunDir: v3(0.5, 0.5, 0.5),
  uSunCol: v3(4, 3.4, 2.6),
  uZenith: v3(0.2, 0.35, 0.65),
  uHorizon: v3(0.8, 0.75, 0.7),
  uGlow: v3(1, 0.6, 0.3),
  uAmbient: v3(0.4, 0.5, 0.65),
  uBounce: v3(0.2, 0.18, 0.12),
  /** density, height falloff, constant haze, ceiling */
  uFog: { value: new T.Vector4(0.0011, 0.016, 0.00012, 0.97) },
  uWind: { value: new T.Vector3(0.8, 0.6, 1) },
  uShadow0: { value: null as T.Texture | null },
  uShadow1: { value: null as T.Texture | null },
  uShadowM0: { value: new T.Matrix4() },
  uShadowM1: { value: new T.Matrix4() },
  uShadowOn: { value: 1 },
  uSunVis: { value: null as T.Texture | null },
  uHeight: { value: null as T.Texture | null },
  uNormalMap: { value: null as T.Texture | null },
  uSplat: { value: null as T.Texture | null },
  uAlb: { value: null as T.Texture | null },
  uNrm: { value: null as T.Texture | null },
  uDetail: { value: null as T.Texture | null },
  uNoise: { value: null as T.Texture | null },
  uLightN: { value: 0 },
  uLightP: { value: Array.from({ length: MAX_LIGHTS }, () => new T.Vector4()) },
  uLightC: { value: Array.from({ length: MAX_LIGHTS }, () => new T.Vector3()) },
  uFocus: v3(),
};

export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
#define SIZE 3072.0
#define RES 2048
#define PI 3.14159265
uniform float uTime;
uniform vec3 uSunDir,uSunCol,uZenith,uHorizon,uGlow,uAmbient,uBounce,uWind,uFocus;
uniform vec4 uFog,uClear;
uniform sampler2D uHeight,uNormalMap,uSplat,uNoise,uSunVis;
float sat(float x){return clamp(x,0.,1.);}
float treeK(vec2 p){return 1.-.9*uClear.w*(1.-smoothstep(.7,1.,distance(p,uClear.xy)/uClear.z));}
vec2 worldUV(vec2 p){return p/SIZE+.5+.5/float(RES);}
float hTexel(ivec2 c){return texelFetch(uHeight,clamp(c,ivec2(0),ivec2(RES-1)),0).r;}
float groundH(vec2 p){vec2 g=(p+SIZE*.5)/1.5;ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);
  return mix(mix(hTexel(i),hTexel(i+ivec2(1,0)),f.x),mix(hTexel(i+ivec2(0,1)),hTexel(i+ivec2(1,1)),f.x),f.y);}
vec3 groundN(vec2 p){vec2 n=textureLod(uNormalMap,worldUV(p),0.).rg*2.-1.;return vec3(n.x,sqrt(max(.01,1.-dot(n,n))),n.y);}
vec3 skyBase(vec3 d){
  float h=max(d.y,0.),t=1.-exp(-h*3.4);
  vec3 c=mix(uHorizon,uZenith,t);
  float s=max(dot(d,uSunDir),0.);
  return c+uGlow*(pow(s,5.)*.34*(1.-t*.65)+pow(s,42.)*.55);
}
`;

export const FRAG = /* glsl */ `
uniform sampler2DShadow uShadow0,uShadow1;
uniform mat4 uShadowM0,uShadowM1;
uniform float uShadowOn;
uniform int uLightN; uniform vec4 uLightP[${MAX_LIGHTS}]; uniform vec3 uLightC[${MAX_LIGHTS}];
float cloudShade(vec2 p){float n=texture(uNoise,p*.00042+uTime*vec2(.0011,.0006)).r;return mix(.52,1.,smoothstep(.42,.6,n));}
float farSun(vec3 wp){return texture(uSunVis,worldUV(wp.xz)).r;}
float shadowAt(vec3 wp,vec3 n){
  float far=farSun(wp)*cloudShade(wp.xz);
  if(uShadowOn<.5)return far;
  float d=distance(wp,uFocus);
  if(d>118.)return far;
  float s=1.;
  if(d<27.){
    vec3 q=(uShadowM0*vec4(wp+n*.045,1.)).xyz;
    s=(texture(uShadow0,q+vec3(.00055,.0002,0.))+texture(uShadow0,q+vec3(-.0002,.00055,0.))+texture(uShadow0,q+vec3(-.00055,-.0002,0.))+texture(uShadow0,q+vec3(.0002,-.00055,0.)))*.25;
    float k=smoothstep(22.,27.,d);
    if(k>0.){vec3 r=(uShadowM1*vec4(wp+n*.2,1.)).xyz;s=mix(s,texture(uShadow1,r),k);}
  }else{
    vec3 r=(uShadowM1*vec4(wp+n*.2,1.)).xyz;
    s=(texture(uShadow1,r+vec3(.0004,.0002,0.))+texture(uShadow1,r-vec3(.0004,.0002,0.)))*.5;
    s=mix(s,1.,smoothstep(95.,118.,d));
  }
  return min(s,1.)*far;
}
vec3 applyFog(vec3 c,vec3 wp){
  vec3 v=wp-cameraPosition;float d=length(v);vec3 dir=v/max(d,.001);
  float b=uFog.y,k=dir.y*b;
  float o=uFog.x*exp(-b*max(cameraPosition.y,0.))*(abs(k)>1e-5?(1.-exp(-k*d))/k:d)+uFog.z*d;
  float a=min(1.-exp(-o),uFog.w);
  return mix(c,skyBase(normalize(vec3(dir.x,max(dir.y,.015),dir.z)))*vec3(.96,.98,1.),a);
}
vec3 torches(vec3 wp,vec3 n){
  vec3 s=vec3(0.);
  for(int i=0;i<uLightN;i++){vec3 l=uLightP[i].xyz-wp;float d2=dot(l,l),r=uLightP[i].w;if(d2>r*r)continue;float f=sat(1.-d2/(r*r));s+=uLightC[i]*f*f*(.25+.75*sat(dot(n,l)/sqrt(d2)*.8+.2))/(1.+d2*.22);}
  return s;
}
/** Sun + sky + bounce + torches with a GGX lobe. */
vec3 light(vec3 alb,vec3 n,vec3 wp,float rough,float metal,float ao,float trans,float sh){
  vec3 V=normalize(cameraPosition-wp),H=normalize(V+uSunDir);
  float nl=dot(n,uSunDir),nv=max(mix(dot(n,V),abs(dot(n,V)),step(.01,trans)),.04),nh=max(dot(n,H),0.),vh=max(dot(V,H),0.);
  float dif=mix(max(nl,0.),sat((nl+.55)/1.55)*.85,trans);
  vec3 sun=uSunCol*sh;
  vec3 F0=mix(vec3(.04),alb,metal),kd=alb*(1.-metal);
  float a=rough*rough,a2=a*a,dn=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*dn*dn),k=(rough+1.);k=k*k*.125;
  float G=1./(4.*(max(nl,0.)*(1.-k)+k)*(nv*(1.-k)+k)+.001)*max(nl,0.);
  vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
  vec3 c=kd*sun*dif+min(D*G,14.)*F*sun*(1.-.7*trans);
  c+=kd*sun*trans*pow(sat(dot(-V,uSunDir)),4.)*.55;
  vec3 amb=mix(uBounce,uAmbient,sat(n.y*.55+.5));
  c+=kd*amb*ao;
  vec3 R=reflect(-V,n);float up=smoothstep(-.35*rough-.06,.35*rough+.12,R.y);
  vec3 env=mix(uBounce*.8,skyBase(normalize(vec3(R.x,max(R.y,.02)+rough*.25,R.z))),up);
  vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  c+=env*Fe*ao*mix(.45+.55*sh,1.,.35)*(1.-.9*trans);
  c+=(kd+F0*.6)*torches(wp,n)*(.4+.6*ao);
  return c;
}
/** Foliage covers the screen several times over: one shadow tap and wrapped diffuse are enough. */
vec3 leafLight(vec3 alb,vec3 n,vec3 wp,float ao,float d){
  float sh=farSun(wp)*cloudShade(wp.xz),s=1.;
  if(uShadowOn>.5){float f=distance(wp,uFocus);if(f<25.)s=texture(uShadow0,(uShadowM0*vec4(wp+n*.06,1.)).xyz);else if(f<118.)s=mix(texture(uShadow1,(uShadowM1*vec4(wp+n*.2,1.)).xyz),1.,smoothstep(95.,118.,f));}
  sh*=min(s,1.)*mix(1.,ao,.55);vec3 V=(cameraPosition-wp)/d;
  vec3 c=alb*(uSunCol*sh*(sat((dot(n,uSunDir)+.55)/1.55)*.85+pow(sat(dot(-V,uSunDir)),4.)*.55+.03)+mix(uBounce,uAmbient,sat(n.y*.55+.5))*ao);
  return d<60.?c+alb*torches(wp,n)*(.4+.6*ao):c;
}
`;

/** Build a GLSL3 material that sees the shared uniforms. */
export function material({ defines = {}, ...o }: { vert: string; frag: string; uniforms?: Record<string, T.IUniform>; defines?: Record<string, string | number> } & T.ShaderMaterialParameters): T.ShaderMaterial {
  const { vert, frag, uniforms, ...rest } = o;
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: COMMON + vert,
    fragmentShader: COMMON + FRAG + 'layout(location=0) out highp vec4 outColor;\n' + frag,
    uniforms: { ...U, ...uniforms },
    defines,
    ...rest,
  });
}
/** Depth-only companion used by the shadow passes. */
export function depthMaterial(o: { vert: string; frag?: string; uniforms?: Record<string, T.IUniform>; side?: T.Side; defines?: Record<string, string | number> }): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: COMMON + o.vert,
    fragmentShader: COMMON + (o.frag ?? 'void main(){}'),
    uniforms: { ...U, ...o.uniforms },
    side: o.side ?? T.DoubleSide,
    defines: { DEPTH: 1, ...o.defines },
  });
}
