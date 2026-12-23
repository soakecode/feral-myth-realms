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
  /** Lift against self-shadowing in each cascade, in metres. */
  uTexel: { value: new T.Vector2(0.06, 0.25) },
  uAmbient: v3(0.4, 0.5, 0.65),
  uBounce: v3(0.2, 0.18, 0.12),
  /** density, height falloff, constant haze, ceiling */
  uFog: { value: new T.Vector4(0.0011, 0.016, 0.00012, 0.97) },
  uWind: { value: new T.Vector3(0.8, 0.6, 1) },
  /** Clouds over the whole sky, rain, soaked ground and the flash of a bolt, 0–1 each. */
  uAir: { value: new T.Vector4(0, 0, 0, 0) },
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
  /** Last frame as seen by the camera: colour, depth in metres and the matrix that took it. */
  uPast: { value: null as T.Texture | null },
  uPastZ: { value: null as T.Texture | null },
  uPastVP: { value: new T.Matrix4() },
  /** 1 while `uPastZ` can be trusted. */
  uPastOn: { value: 0 },
};

export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
#define SIZE 3072.0
#define RES 2048
#define PI 3.14159265
uniform float uTime;
uniform vec3 uSunDir,uSunCol,uZenith,uHorizon,uGlow,uAmbient,uBounce,uWind,uFocus;uniform vec2 uTexel;
uniform vec4 uFog,uClear,uAir;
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

/** What reaches a point from the sun, shared by surfaces and by the air between them. */
export const SUNLIGHT = /* glsl */ `
uniform sampler2DShadow uShadow0,uShadow1;
uniform mat4 uShadowM0,uShadowM1;
uniform float uShadowOn;
float cloudShade(vec2 p){float n=texture(uNoise,p*.00042+uTime*vec2(.0011,.0006)).r;return mix(mix(.52,1.,smoothstep(.42,.6,n)),1.,uAir.x);}
float farSun(vec3 wp){return texture(uSunVis,worldUV(wp.xz)).r;}
`;

export const FRAG = SUNLIGHT + /* glsl */ `
uniform sampler2D uPastZ;uniform mat4 uPastVP;uniform float uPastOn;
/** Sunlight falling on the country around this point: feeds what bounces back up. */
float gSun=1.;
uniform int uLightN; uniform vec4 uLightP[${MAX_LIGHTS}]; uniform vec3 uLightC[${MAX_LIGHTS}];
#if TAPS>4
const vec2 DISC[12]=vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
/** Percentage-closer filter on a disc turned per pixel: soft edges without a visible pattern. */
float soft(sampler2DShadow s,vec3 q,float r){
  float a=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 c=vec2(cos(a),sin(a))*r;mat2 m=mat2(c.x,c.y,-c.y,c.x);float v=0.;
  for(int i=0;i<TAPS;i++)v+=textureLod(s,vec3(q.xy+m*DISC[i],q.z),0.);
  return v/float(TAPS);
}
#endif
float shadowAt(vec3 wp,vec3 n){
  float far=farSun(wp)*cloudShade(wp.xz);gSun=far;
  if(uShadowOn<.5)return far;
  float d=distance(wp,uFocus);
  if(d>118.)return far;
  float s=1.;
  if(d<27.){
    vec3 q=(uShadowM0*vec4(wp+n*uTexel.x,1.)).xyz;
    #if TAPS>4
    s=soft(uShadow0,q,.0011);
    #else
    s=(texture(uShadow0,q+vec3(.00055,.0002,0.))+texture(uShadow0,q+vec3(-.0002,.00055,0.))+texture(uShadow0,q+vec3(-.00055,-.0002,0.))+texture(uShadow0,q+vec3(.0002,-.00055,0.)))*.25;
    #endif
    float k=smoothstep(22.,27.,d);
    if(k>0.){vec3 r=(uShadowM1*vec4(wp+n*uTexel.y,1.)).xyz;s=mix(s,texture(uShadow1,r),k);}
  }else{
    vec3 r=(uShadowM1*vec4(wp+n*uTexel.y,1.)).xyz;
    #if TAPS>4
    s=soft(uShadow1,r,.0009);
    #else
    s=(texture(uShadow1,r+vec3(.0004,.0002,0.))+texture(uShadow1,r-vec3(.0004,.0002,0.)))*.5;
    #endif
    s=mix(s,1.,smoothstep(95.,118.,d));
  }
  return min(s,1.)*far;
}
/** Which way, and how fast per metre, a pair of coordinates grows across the surface. */
void tangents(vec3 n,vec3 wp,vec2 u,out vec3 gu,out vec3 gv){
  vec3 dx=dFdx(wp),dy=dFdy(wp),a=cross(dy,n),b=cross(n,dx);vec2 ux=dFdx(u),uy=dFdy(u);float d=dot(dx,a);d=1./(abs(d)<1e-14?1e-14:d);
  gu=(a*ux.x+b*uy.x)*d;gv=(a*ux.y+b*uy.y)*d;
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
/** Indirect light without probes: sky dome, brighter toward the sun, and the ground giving back what it receives. */
vec3 indirect(vec3 n){
  float up=n.y*.5+.5,s=dot(n,uSunDir)*.5+.5;
  return mix(uBounce*(.6+.8*gSun),uAmbient*1.15,sat(up*1.1))+uGlow*(s*s*.085*(.3+.7*up));
}
/** 0 where something solid stands just behind this fragment, 1 with room metres of air. */
float airGap(vec3 wp,float room){
  if(uPastOn<.5)return 1.;vec4 q=uPastVP*vec4(wp,1.);vec2 u=q.xy/q.w*.5+.5;
  if(q.w<.3||u!=clamp(u,0.,1.))return 1.;return smoothstep(0.,room,textureLod(uPastZ,u,0.).r-q.w);
}
/** Sun + sky + bounce + torches with a GGX lobe. */
vec3 light(vec3 alb,vec3 n,vec3 wp,float rough,float metal,float ao,float trans,float sh){
  float soak=uAir.z*sat(n.y*.9+.3)*(1.-metal*.6)*(1.-trans*.8);alb*=1.-.36*soak;rough=mix(rough,max(.2,rough*.5),soak);
  vec3 nx=dFdx(n),ny=dFdy(n);rough=sqrt(min(1.,rough*rough+min(.16,(dot(nx,nx)+dot(ny,ny))*.35))); // detail finer than a pixel widens the highlight instead of sparkling
  vec3 V=normalize(cameraPosition-wp),H=normalize(V+uSunDir);
  float nl=dot(n,uSunDir),nv=max(mix(dot(n,V),abs(dot(n,V)),step(.01,trans)),.04),nh=max(dot(n,H),0.),vh=max(dot(V,H),0.);
  float dif=mix(max(nl,0.),sat((nl+.55)/1.55)*.85,trans);
  sh*=mix(1.,sat(abs(nl)+2.*ao*ao-.6),.55*(1.-trans)); // pores and gaps shade themselves under a low sun
  vec3 sun=uSunCol*sh;
  vec3 F0=mix(vec3(.04),alb,metal),kd=alb*(1.-metal);
  float a=rough*rough,a2=a*a,dn=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*dn*dn),k=(rough+1.);k=k*k*.125;
  float G=1./(4.*(max(nl,0.)*(1.-k)+k)*(nv*(1.-k)+k)+.001)*max(nl,0.);
  vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
  vec3 c=kd*sun*dif+min(D*G,14.)*F*sun*(1.-.7*trans);
  c+=kd*sun*trans*pow(sat(dot(-V,uSunDir)),4.)*.55;
  c+=kd*indirect(n)*ao;
  vec3 R=reflect(-V,n);float up=smoothstep(-.35*rough-.06,.35*rough+.12,R.y);
  vec3 env=mix(uBounce*.8,skyBase(normalize(vec3(R.x,max(R.y,.02)+rough*.25,R.z))),up);
  vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  c+=env*Fe*sat(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao)*mix(.45+.55*sh,1.,.35)*(1.-.9*trans);
  c+=(kd+F0*.6)*torches(wp,n)*(.4+.6*ao);
  return c;
}
/** Foliage covers the screen several times over: one shadow tap and wrapped diffuse are enough. */
vec3 leafLight(vec3 alb,vec3 n,vec3 wp,float ao,float d){
  float sh=farSun(wp)*cloudShade(wp.xz),s=1.;gSun=sh;
  if(uShadowOn>.5){float f=distance(wp,uFocus);if(f<25.)s=texture(uShadow0,(uShadowM0*vec4(wp+n*uTexel.x,1.)).xyz);else if(f<118.)s=mix(texture(uShadow1,(uShadowM1*vec4(wp+n*uTexel.y,1.)).xyz),1.,smoothstep(95.,118.,f));}
  sh*=mix(.26,1.,min(s,1.))*mix(1.,ao,.55);vec3 V=(cameraPosition-wp)/d; // a leaf in the shade of another still glows
  vec3 c=alb*(uSunCol*sh*(sat((dot(n,uSunDir)+.55)/1.55)*.85+pow(sat(dot(-V,uSunDir)),4.)*.55+.03)+indirect(n)*ao);
  return d<60.?c+alb*torches(wp,n)*(.4+.6*ao):c;
}
`;

/**
 * Quality compiled into the shaders: shadow taps, steps of a ray reflected on water and steps into
 * the relief of masonry. As uniforms they would cost on every tier, since both paths stay alive.
 */
const TUNE = { TAPS: 4, MIRROR: 0, RELIEF: 0 };
let coverage = false;
const lit = new Set<T.ShaderMaterial>();
/** Changes the compiled quality; only the shaders that read a changed value are built again. */
export function tune(to: typeof TUNE, cover: boolean) {
  const moved = (Object.keys(to) as Array<keyof typeof TUNE>).filter((k) => TUNE[k] !== to[k]), swap = cover !== coverage;
  Object.assign(TUNE, to); coverage = cover;
  for (const m of lit) {
    for (const k of moved) if (m.fragmentShader.includes(k)) { m.defines[k] = to[k]; m.needsUpdate = true; }
    if (swap && m.userData.cover) { m.alphaToCoverage = cover; if (cover) m.defines.A2C = 1; else delete m.defines.A2C; m.needsUpdate = true; }
  }
}

/** Build a GLSL3 material that sees the shared uniforms. `cover` turns alpha into sample coverage where there are samples. */
export function material({ defines = {}, cover = false, ...o }: { vert: string; frag: string; cover?: boolean; uniforms?: Record<string, T.IUniform>; defines?: Record<string, string | number> } & T.ShaderMaterialParameters): T.ShaderMaterial {
  const { vert, frag, uniforms, ...rest } = o, a2c = cover && coverage;
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: COMMON + vert,
    fragmentShader: COMMON + FRAG + 'layout(location=0) out highp vec4 outColor;\n' + frag,
    uniforms: { ...U, ...uniforms },
    defines: { ...TUNE, ...(a2c ? { A2C: 1 } : {}), ...defines },
    alphaToCoverage: a2c,
    ...rest,
  });
  m.userData.cover = cover;
  lit.add(m);
  m.addEventListener('dispose', () => lit.delete(m));
  return m;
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
    // the target has a colour plane nobody reads; without this the browser refuses to draw a shader that leaves it unwritten
    colorWrite: false,
  });
}
