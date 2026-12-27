import * as T from 'three';

/**
 * One lighting model for the whole island. Every material shares these uniform
 * objects, so the sun, sky, fog, shadows and torches are updated once per frame.
 */
export const MAX_LIGHTS = 6, ROOMS = 3;
const v3 = (r = 0, g = 0, b = 0) => ({ value: new T.Vector3(r, g, b) });
export const U = {
  uTime: { value: 0 },
  /** Turns screen patterns from frame to frame, and the same step of the picture for what is drawn through a lens of its own. */
  uTick: { value: 0 }, uJit: { value: new T.Vector2() },
  /** Pictures are read this much sharper, since several frames make one. */
  uKeen: { value: 0 },
  /** x, z, radius, strength: trees shrink inside while commanding from above. */
  uClear: { value: new T.Vector4(0, 0, 1, 0) },
  /** What the lens must always see, and 1 while there is something: leaves in between draw back. */
  uGaze: { value: new T.Vector4() },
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
  /** Rings spreading over the water: where they began, seconds since then and how strong. */
  uRip: { value: Array.from({ length: 8 }, () => new T.Vector4()) },
  uRipN: { value: 0 },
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
  /** Close-up pictures of bodies, clothes and weapons. */ uWearC: { value: null as T.Texture | null }, uWearN: { value: null as T.Texture | null },
  /** Faces and hair, and the tables of the shapes a face can take. */ uFaceC: { value: null as T.Texture | null }, uFaceN: { value: null as T.Texture | null }, uStrand: { value: null as T.Texture | null }, /** Which of the pictures of strands is that of furs. */ uFur: { value: 0 }, uShapes: { value: null as T.Texture | null }, uSlopes: { value: null as T.Texture | null },
  /** What the chosen quality asks of every shader: looks at the shadow map, steps into masonry and along a reflection, and whether rough things make do with a simpler light. */
  uTaps: { value: 4 }, uRelief: { value: 0 }, uMirror: { value: 0 }, uPlain: { value: 1 },
  uDisc: { value: [[-0.326, -0.406], [-0.84, -0.074], [-0.696, 0.457], [-0.203, 0.621], [0.962, -0.195], [0.473, -0.48], [0.519, 0.767], [0.185, -0.893], [0.507, 0.064], [0.896, 0.412], [-0.322, -0.933], [-0.792, -0.598]].map(([x, y]) => new T.Vector4(x, y)) },
  /** How thick the haze is at the height of the eye. */ uMist: { value: 0 },
  uLightN: { value: 0 },
  uLightP: { value: Array.from({ length: MAX_LIGHTS }, () => new T.Vector4()) },
  uLightC: { value: Array.from({ length: MAX_LIGHTS }, () => new T.Vector3()) },
  /** The rooms at hand, as boxes turned with their walls (or drums, with no depth): middle and floor, ceiling; then cosine, sine and half sides. */
  uRoomN: { value: 0 },
  uRoomP: { value: Array.from({ length: ROOMS }, () => new T.Vector4()) },
  uRoomQ: { value: Array.from({ length: ROOMS }, () => new T.Vector4()) },
  /** Sunlight that the floor gives back, and how much of the sky a body standing inside gets. */
  uFill: { value: new T.Vector4(0, 0, 0, 0.2) },
  uFocus: v3(),
  /** Last frame as seen by the camera: colour, depth in metres and the matrix that took it. */
  uPast: { value: null as T.Texture | null },
  uPastZ: { value: null as T.Texture | null },
  uPastVP: { value: new T.Matrix4() },
  /** The narrower lens for what is held against the eye, and the one of a frame ago with the way it looked. */
  uLens: { value: new T.Matrix4() }, uPastLens: { value: new T.Matrix4() },
  /** 1 while `uPastZ` can be trusted. */
  uPastOn: { value: 0 },
};

type Kind = 'float' | 'int' | 'vec2' | 'vec3' | 'vec4' | 'mat4';
/**
 * What all the shaders are told, and changes at most once or twice in a picture: it goes to the card in one piece, instead of a number at a time to each of them.
 * The third number says how many there are of a thing.
 */
const SHARED: Array<[name: keyof typeof U, kind: Kind, many?: number]> = [
  ['uTime', 'float'], ['uTick', 'float'], ['uKeen', 'float'], ['uShadowOn', 'float'], ['uSunDir', 'vec3'], ['uPastOn', 'float'], ['uSunCol', 'vec3'], ['uLightN', 'int'], ['uZenith', 'vec3'], ['uRoomN', 'int'], ['uHorizon', 'vec3'], ['uGlow', 'vec3'], ['uAmbient', 'vec3'], ['uBounce', 'vec3'], ['uWind', 'vec3'], ['uFocus', 'vec3'],
  ['uTexel', 'vec2'], ['uJit', 'vec2'], ['uTaps', 'int'], ['uRelief', 'int'], ['uMirror', 'int'], ['uPlain', 'float'], ['uMist', 'float'], ['uFog', 'vec4'], ['uClear', 'vec4'], ['uAir', 'vec4'], ['uGaze', 'vec4'], ['uFill', 'vec4'], ['uShadowM0', 'mat4'], ['uShadowM1', 'mat4'], ['uPastVP', 'mat4'], ['uLens', 'mat4'], ['uPastLens', 'mat4'],
  ['uLightP', 'vec4', MAX_LIGHTS], ['uLightC', 'vec3', MAX_LIGHTS], ['uRoomP', 'vec4', ROOMS], ['uRoomQ', 'vec4', ROOMS], ['uDisc', 'vec4', 12],
];
/** The rest of `U`, which each shader gets by itself. */
export const EACH = Object.fromEntries(Object.entries(U).filter(([k]) => !SHARED.some((s) => s[0] === k))) as Omit<typeof U, never>;
const WORDS: Record<Kind, number> = { float: 1, int: 1, vec2: 2, vec3: 3, vec4: 4, mat4: 16 }; let room = 0;
/** Where each of them begins, four bytes at a time, as `std140` lays them out. */
const spots = SHARED.map(([name, kind, many = 0]) => { const w = WORDS[kind], step = many || w > 2 ? 4 : w, at = Math.ceil(room / step) * step; room = at + (many ? many * 4 : w); return { name, kind, many, at }; });
const block = new ArrayBuffer(Math.ceil(room / 4) * 16), nums = new Float32Array(block), ints = new Int32Array(block), cards = new WeakMap<WebGL2RenderingContext, WebGLBuffer>();
/** Sends it. Whoever draws calls this once everything is in place, and again if something has changed since. */
export function share(G: WebGL2RenderingContext) {
  for (const { name, kind, many, at } of spots) { const v = U[name].value as unknown; if (many) for (let i = 0; i < many; i++) (v as T.Vector4[])[i].toArray(nums, at + i * 4); else if (kind === 'float') nums[at] = v as number; else if (kind === 'int') ints[at] = v as number; else (v as T.Vector4).toArray(nums, at); }
  let b = cards.get(G); if (b) { G.bindBuffer(G.UNIFORM_BUFFER, b); G.bufferSubData(G.UNIFORM_BUFFER, 0, nums); return; } cards.set(G, (b = G.createBuffer()!)); G.bindBufferBase(G.UNIFORM_BUFFER, 0, b); G.bufferData(G.UNIFORM_BUFFER, nums, G.DYNAMIC_DRAW);
}

export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
layout(std140) uniform Shared{${SHARED.map(([name, kind, many]) => `${kind} ${name}${many ? `[${many}]` : ''};`).join('')}};
#define SIZE 3072.0
#define RES 2048
#define PI 3.14159265
uniform sampler2D uHeight,uNormalMap,uSplat,uNoise,uSunVis;
float sat(float x){return clamp(x,0.,1.);}
#define DITHER fract(52.9829189*fract(dot(gl_FragCoord.xy+uTick,vec2(.06711056,.00583715))))
float treeK(vec2 p){return 1.-.9*uClear.w*(1.-smoothstep(.7,1.,distance(p,uClear.xy)/uClear.z));}
vec2 worldUV(vec2 p){return p/SIZE+.5+.5/float(RES);}
float hTexel(ivec2 c){return texelFetch(uHeight,clamp(c,ivec2(0),ivec2(RES-1)),0).r;}
/** The ground as it is drawn, two flat triangles to a square: its height, and how much it climbs towards +x and +z. */
vec3 groundT(vec2 p){vec2 g=(p+SIZE*.5)/1.5;ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);bool e=f.x>f.y;float a=hTexel(i),b=hTexel(i+(e?ivec2(1,0):ivec2(0,1))),d=hTexel(i+1);
  vec2 s=e?vec2(b-a,d-b):vec2(d-b,b-a);return vec3(a+dot(s,f),s/1.5);}
float groundH(vec2 p){return groundT(p).x;}
vec3 groundN(vec2 p){vec2 n=textureLod(uNormalMap,worldUV(p),0.).rg*2.-1.;return vec3(n.x,sqrt(max(.01,1.-dot(n,n))),n.y);}
vec3 skyBase(vec3 d){
  float h=max(d.y,0.),t=1.-exp(-h*3.4);
  vec3 c=mix(uHorizon,uZenith,t);
  float s=max(dot(d,uSunDir),0.),a=s*s;a*=a*s;s=a*a;s*=s;s*=s; // to the fifth and to the fortieth
  return c+uGlow*(a*.34*(1.-t*.65)+s*.55);
}
`;

/** What reaches a point from the sun, shared by surfaces and by the air between them. */
export const SUNLIGHT = /* glsl */ `
uniform sampler2DShadow uShadow0,uShadow1;
float cloudShade(vec2 p){float n=texture(uNoise,p*.00042+uTime*vec2(.0011,.0006)).r;return mix(mix(.52,1.,smoothstep(.42,.6,n)),1.,uAir.x);}
float farSun(vec3 wp){return texture(uSunVis,worldUV(wp.xz)).r;}
`;

/** What stands round a point: roofs, torches, sky, lit ground and haze. No slopes of the screen are needed, so vertices can ask as well. */
export const AROUND = /* glsl */ `
/** Sunlight falling on the country around this point: feeds what bounces back up. */
float gSun=1.;
/** Share of the sky that reaches this point, and whether it lies under a roof. */
float gRoom=1.,gIn=0.;
void roomAt(vec3 p){for(int i=0;i<uRoomN;i++){vec4 a=uRoomP[i],q=uRoomQ[i];if(p.y<a.y||p.y>a.w)continue;vec2 d=p.xz-a.xz;d=vec2(d.x*q.x-d.y*q.y,d.x*q.y+d.y*q.x);float e=q.w>0.?min(q.z-abs(d.x),q.w-abs(d.y)):q.z-length(d);if(e>0.){gIn=smoothstep(0.,.4,e);gRoom=mix(1.,uFill.w,gIn);return;}}}
vec3 applyFog(vec3 c,vec3 wp){
  vec3 v=wp-cameraPosition;float d=length(v);vec3 dir=v/max(d,.001);
  float b=uFog.y,k=dir.y*b;
  float o=uMist*(abs(k)>1e-5?(1.-exp(-k*d))/k:d)+uFog.z*d;
  float a=min(1.-exp(-o),uFog.w);
  return mix(c,skyBase(normalize(vec3(dir.x,max(dir.y,.015),dir.z)))*vec3(.96,.98,1.),a);
}
/** Which way the lamps that reach a point lie, taken together, and what they send there. */
vec3 gFlame=vec3(0.),gBlaze=vec3(0.);
vec3 torches(vec3 wp,vec3 n){
  vec3 s=vec3(0.);gFlame=gBlaze=vec3(0.);
  for(int i=0;i<uLightN;i++){vec3 l=uLightP[i].xyz-wp;float d2=dot(l,l),r=uLightP[i].w;if(d2>r*r)continue;float k=1.-gIn;if(r<0.){bool high=r<-50.;k=gIn*(high?smoothstep(8.,6.,abs(l.y)):smoothstep(3.6,2.3,abs(l.y)));r=high?-50.-r:-r;}if(k<=0.||d2>r*r)continue;float f=sat(1.-d2/(r*r));l/=sqrt(d2);vec3 w=uLightC[i]*(f*f*k/(1.+d2*.22));s+=w*(.25+.75*sat(dot(n,l)*.8+.2));gBlaze+=w;gFlame+=l*dot(w,vec3(.35,.5,.15));}
  return s;
}
/** Indirect light without probes: sky dome, brighter toward the sun, and the ground giving back what it receives. */
vec3 indirect(vec3 n){
  if(gIn>=1.)return (uAmbient*vec3(1.2,1.06,.86)+uBounce*.6)*gRoom+uFill.rgb*(1.-.25*n.y); // it has been round the walls: warmer than the sky
  float up=n.y*.5+.5,s=dot(n,uSunDir)*.5+.5;return gRoom* (mix(uBounce*(.6+.8*gSun),uAmbient*1.15,sat(up*1.1))+uGlow*(s*s*.085*(.3+.7*up)))+uFill.rgb*gIn;
}
`;

export const FRAG = SUNLIGHT + AROUND + /* glsl */ `
// how far across the screen this point has come since the last frame, in the spare channel and below zero: whatever stands still never is
float moved(vec2 v){vec2 k=floor(clamp(sign(v)*log(1.+abs(v)*1e4)*11.,-87.,87.)+87.5);return unpackHalf2x16(0x8400u+uint(k.x)+175u*uint(k.y)).x;}
uniform sampler2D uPastZ;
/** Percentage-closer filter on a disc turned per pixel: soft edges without a visible pattern. */
float soft(sampler2DShadow s,vec3 q,float r){
  float a=6.2831853*DITHER;vec2 c=vec2(cos(a),sin(a))*r;mat2 m=mat2(c.x,c.y,-c.y,c.x);float v=0.;
  for(int i=0;i<uTaps;i++)v+=textureLod(s,vec3(q.xy+m*uDisc[i].xy,q.z),0.);
  return v/float(uTaps);
}
float shadowAt(vec3 wp,vec3 n){
  float far=farSun(wp)*cloudShade(wp.xz);gSun=far;
  if(uShadowOn<.5)return far;
  float d=distance(wp,uFocus);
  if(d>118.)return far;
  float s=1.;
  if(d<27.){
    vec3 q=(uShadowM0*vec4(wp+n*uTexel.x,1.)).xyz;
    if(uTaps>4)s=soft(uShadow0,q,.0011);
    else s=(textureLod(uShadow0,q+vec3(.00055,.0002,0.),0.)+textureLod(uShadow0,q+vec3(-.0002,.00055,0.),0.)+textureLod(uShadow0,q+vec3(-.00055,-.0002,0.),0.)+textureLod(uShadow0,q+vec3(.0002,-.00055,0.),0.))*.25;
    float k=smoothstep(22.,27.,d);
    if(k>0.){vec3 r=(uShadowM1*vec4(wp+n*uTexel.y,1.)).xyz;s=mix(s,textureLod(uShadow1,r,0.),k);}
  }else{
    vec3 r=(uShadowM1*vec4(wp+n*uTexel.y,1.)).xyz;
    if(uTaps>4)s=soft(uShadow1,r,.0009);
    else s=(textureLod(uShadow1,r+vec3(.0004,.0002,0.),0.)+textureLod(uShadow1,r-vec3(.0004,.0002,0.),0.))*.5;
    s=mix(s,1.,smoothstep(95.,118.,d));
  }
  return min(s,1.)*far;
}
/** Which way, and how fast per metre, a pair of coordinates grows across the surface. */
void tangents(vec3 n,vec3 wp,vec2 u,out vec3 gu,out vec3 gv){
  vec3 dx=dFdx(wp),dy=dFdy(wp),a=cross(dy,n),b=cross(n,dx);vec2 ux=dFdx(u),uy=dFdy(u);float d=dot(dx,a);d=1./(abs(d)<1e-14?1e-14:d);
  gu=(a*ux.x+b*uy.x)*d;gv=(a*ux.y+b*uy.y)*d;
}
/** 0 where something solid stands just behind this fragment, 1 with room metres of air. */
float airGap(vec3 wp,float room){
  if(uPastOn<.5)return 1.;vec4 q=uPastVP*vec4(wp,1.);vec2 u=q.xy/q.w*.5+.5;
  if(q.w<.3||u!=clamp(u,0.,1.))return 1.;return smoothstep(0.,room,textureLod(uPastZ,u,0.).r-q.w);
}
/** Sun + sky + bounce + torches with a GGX lobe. */
vec3 light(vec3 alb,vec3 n,vec3 wp,float rough,float metal,float ao,float trans,float sh){
  float soak=uAir.z*(1.-gIn)*sat(n.y*.9+.3)*(1.-metal*.6)*(1.-trans*.8);alb*=1.-.36*soak;rough=mix(rough,max(.2,rough*.5),soak);
  vec3 nx=dFdx(n),ny=dFdy(n);rough=sqrt(min(1.,rough*rough+min(.16,(dot(nx,nx)+dot(ny,ny))*.35))); // detail finer than a pixel widens the highlight instead of sparkling
  vec3 V=normalize(cameraPosition-wp),H=normalize(V+uSunDir),amb=indirect(n);
  float nl=dot(n,uSunDir),nv=max(mix(dot(n,V),abs(dot(n,V)),step(.01,trans)),.04),nh=max(dot(n,H),0.),vh=max(dot(V,H),0.);
  float dif=mix(max(nl,0.),sat((nl+.55)/1.55)*.85,trans);
  sh*=mix(1.,sat(abs(nl)+2.*ao*ao-.6),.55*(1.-trans)); // pores and gaps shade themselves under a low sun
  vec3 sun=uSunCol*sh;
  if(uPlain>.5&&metal<.35){ // stone, cloth, skin and wood give back little more than their colour: a broad gloss and the sky at a slant do for them
    float q=1.-rough,e=nh*nh,f=1.-nv;e*=e;e*=e;e=mix(e,e*e*e,q);f*=f;nh=sat(dot(-V,uSunDir));nh*=nh;
    return alb*(sun*(dif+trans*nh*nh*.55)+amb*ao+torches(wp,n)*(.4+.6*ao))+sun*(e*max(nl,0.)*q*q*.25*(1.-.7*trans))+amb*(ao*(.04+f*f*q*.7)*(1.-.9*trans));
  }
  vec3 F0=mix(vec3(.04),alb,metal),kd=alb*(1.-metal);
  float a=rough*rough,a2=a*a,dn=nh*nh*(a2-1.)+1.;
  float D=a2/(PI*dn*dn),k=(rough+1.);k=k*k*.125;
  float G=1./(4.*(max(nl,0.)*(1.-k)+k)*(nv*(1.-k)+k)+.001)*max(nl,0.);
  vec3 F=F0+(1.-F0)*pow(1.-vh,5.);
  vec3 c=kd*sun*dif+min(D*G,14.)*F*sun*(1.-.7*trans);
  c+=kd*sun*trans*pow(sat(dot(-V,uSunDir)),4.)*.55;
  c+=kd*amb*ao;
  vec3 R=reflect(-V,n);float up=smoothstep(-.35*rough-.06,.35*rough+.12,R.y);
  vec3 dome=skyBase(normalize(vec3(R.x,max(R.y,.02)+rough*.25,R.z)));dome=mix(dome,vec3(dot(dome,vec3(.3,.5,.2))),.34*metal);vec3 env=mix(uBounce*.8,dome,up);
  if(gIn>0.){ // under a roof a blade gives back walls, and sky only where a window would be
    float w=mix(smoothstep(.55,.95,sin(atan(R.z,R.x)*3.+.7))*smoothstep(.5,.12,abs(R.y-.1)),.14,smoothstep(.06,.55,rough));
    vec3 wall=uAmbient*vec3(1.2,1.06,.86)+uBounce*.6;wall=mix(vec3(dot(wall,vec3(.3,.5,.2))),wall,.4)*vec3(1.12,1.,.82);
    env=mix(env,(wall*.62+mix(dome,vec3(dot(dome,vec3(.3,.5,.2))),.55)*w*1.7)*gRoom+uFill.rgb*1.1,gIn);}
  vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  c+=env*Fe*sat(pow(nv+ao,exp2(-16.*rough-1.))-1.+ao)*mix(.45+.55*sh,1.,.35)*(1.-.9*trans);
  c+=(kd+F0*.14)*torches(wp,n)*(.4+.6*ao);float fl=length(gFlame);
  if(fl>.004){ // the glint of the flames: a flame is not a point, so it is never a sharp one
    vec3 L=gFlame/fl;H=normalize(V+L);nh=max(dot(n,H),0.);nl=max(dot(n,L),0.);a2=max(a2,.012);dn=nh*nh*(a2-1.)+1.;
    c+=gBlaze*min(a2/(PI*dn*dn)*nl/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k)+.001),9.)*(F0+(1.-F0)*pow(1.-max(dot(V,H),0.),5.))*(.3+.7*ao)*fl/(dot(gBlaze,vec3(.35,.5,.15))+1e-4)*(1.-.7*trans);
  }
  return c;
}
/** Foliage covers the screen several times over: one shadow tap and wrapped diffuse are enough. */
vec3 leafLight(vec3 alb,vec3 n,vec3 wp,float ao,float d){
  float sh=farSun(wp)*cloudShade(wp.xz),s=1.;gSun=sh;
  if(uShadowOn>.5){float f=distance(wp,uFocus);if(f<25.)s=textureLod(uShadow0,(uShadowM0*vec4(wp+n*uTexel.x,1.)).xyz,0.);else if(f<118.)s=mix(textureLod(uShadow1,(uShadowM1*vec4(wp+n*uTexel.y,1.)).xyz,0.),1.,smoothstep(95.,118.,f));}
  sh*=mix(.26,1.,min(s,1.))*mix(1.,ao,.55);vec3 V=(cameraPosition-wp)/d; // a leaf in the shade of another still glows
  // a leaf is thin: part of what falls on its other face comes through, yellower
  float nl=dot(n,uSunDir);vec3 c=alb*(uSunCol*sh*(sat((nl+.55)/1.55)*.82+vec3(1.1,1.15,.55)*(sat(.3-nl)*.34+pow(sat(dot(-V,uSunDir)),4.)*.55)+.03)+(indirect(n)*.66+indirect(-n)*vec3(.4,.44,.24))*ao);
  return d<60.?c+alb*torches(wp,n)*(.4+.6*ao):c;
}
`;

/**
 * Build a GLSL3 material that sees the shared uniforms. `late`: nothing the menu shows uses it, so its shader waits until that is up.
 * `slow`: seconds the driver takes to get it ready, more or less, so that the slowest are begun first.
 */
export function material({ defines = {}, late = false, slow = 0, ...o }: { late?: boolean; slow?: number; vert: string; frag: string; uniforms?: Record<string, T.IUniform>; defines?: Record<string, string | number> } & T.ShaderMaterialParameters): T.ShaderMaterial {
  const { vert, frag, uniforms, ...rest } = o;
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: COMMON + vert,
    fragmentShader: COMMON + FRAG + 'layout(location=0) out highp vec4 outColor;\n' + frag,
    uniforms: { ...EACH, ...uniforms },
    defines,
    ...rest,
  });
  m.userData.late = late; m.userData.slow = slow;
  // what is seen through leaves alone the movement of what lies behind
  if (m.transparent) { if (m.blending === T.NormalBlending) { m.blending = T.CustomBlending; m.blendSrc = T.SrcAlphaFactor; m.blendDst = T.OneMinusSrcAlphaFactor; } m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor; }
  return m;
}
/** Depth-only companion used by the shadow passes. */
export function depthMaterial(o: { vert: string; frag?: string; uniforms?: Record<string, T.IUniform>; side?: T.Side; defines?: Record<string, string | number> }): T.ShaderMaterial {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: COMMON + o.vert,
    fragmentShader: COMMON + (o.frag ?? 'void main(){}'),
    uniforms: { ...EACH, ...o.uniforms },
    side: o.side ?? T.DoubleSide,
    defines: { DEPTH: 1, ...o.defines },
    // the target has a colour plane nobody reads; without this the browser refuses to draw a shader that leaves it unwritten
    colorWrite: false,
  });
}
