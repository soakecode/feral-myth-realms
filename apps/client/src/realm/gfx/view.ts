import * as T from 'three';
import { U } from './glsl.js';

export type Tier = 'low' | 'medium' | 'high';
export interface TierSpec { samples: number; shadow: number; minScale: number; maxScale: number; maxLines: number; grass: number; treeNear: number; treeMid: number; bloom: number; rays: boolean }
export const TIERS: Record<Tier, TierSpec> = {
  low: { samples: 0, shadow: 768, minScale: 0.5, maxScale: 0.85, maxLines: 720, grass: 0.45, treeNear: 26, treeMid: 80, bloom: 4, rays: false },
  medium: { samples: 2, shadow: 1024, minScale: 0.55, maxScale: 1, maxLines: 800, grass: 0.75, treeNear: 36, treeMid: 110, bloom: 5, rays: true },
  high: { samples: 4, shadow: 2048, minScale: 0.7, maxScale: 1, maxLines: 1440, grass: 1, treeNear: 62, treeMid: 170, bloom: 6, rays: true },
};

const FSQ = 'precision highp float;out vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (frag: string, uniforms: Record<string, T.IUniform>, extra: T.ShaderMaterialParameters = {}) =>
  new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: FSQ, fragmentShader: 'precision highp float;in vec2 vUv;layout(location=0) out vec4 o;\n' + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

export class View {
  readonly gl: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(62, 1, 0.2, 5200);
  readonly grade = { exposure: 1, hurt: 0, focus: 0, fade: 0, saturation: 1, warmth: 0 };
  spec: TierSpec;
  scale = 1;
  frameMs = 16;
  calls = 0;
  tris = 0;
  private hdr!: T.WebGLRenderTarget;
  private chain: T.WebGLRenderTarget[] = [];
  private rays!: T.WebGLRenderTarget;
  private readonly fsScene = new T.Scene();
  private readonly fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly fsQuad = new T.Mesh(new T.PlaneGeometry(2, 2));
  private readonly down; private readonly up; private readonly ray; private readonly final;
  private readonly sh: Array<{ rt: T.WebGLRenderTarget; cam: T.OrthographicCamera; half: number; age: number; at: T.Vector3 }> = [];
  private readonly casters = new Set<T.Mesh>();
  private readonly visRT: T.WebGLRenderTarget;
  private readonly visMat: T.ShaderMaterial;
  private readonly visSun = new T.Vector3();
  private readonly tmp = new T.Vector3();
  private cssW = 1; private cssH = 1; private acc = 0; private frames = 0; private settle = 0;
  shadowsDirty = true;
  /** One-off bakes whose shaders `warm` should also get ready. */
  readonly later: Array<[T.Scene, T.Camera]> = [];

  constructor(canvas: HTMLCanvasElement, public tier: Tier, gl?: T.WebGLRenderer) {
    this.spec = TIERS[tier];
    this.gl = gl ?? new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.gl.debug.checkShaderErrors = import.meta.env.DEV;
    this.gl.autoClear = false;
    this.gl.info.autoReset = false;
    this.gl.outputColorSpace = T.LinearSRGBColorSpace;
    this.gl.toneMapping = T.NoToneMapping;
    this.scene.matrixWorldAutoUpdate = true;
    this.camera.rotation.order = 'YXZ';
    this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);
    const t = () => ({ value: null as T.Texture | null });
    this.down = pass(`uniform sampler2D uT;uniform vec2 uP;uniform float uFirst;
      vec3 g(vec2 d){vec3 c=min(texture(uT,vUv+d*uP).rgb,vec3(24.));if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,l);c/=1.+l*.06;}return c;}
      void main(){o=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.);}`, { uT: t(), uP: { value: new T.Vector2() }, uFirst: { value: 0 } });
    this.up = pass(`uniform sampler2D uT;uniform vec2 uP;uniform float uK;
      void main(){vec3 c=texture(uT,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 d=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.);c+=texture(uT,vUv+d*uP).rgb*2.+texture(uT,vUv+vec2(d.x,0.)*uP*1.4).rgb*.5+texture(uT,vUv+vec2(0.,d.y)*uP*1.4).rgb*.5;}o=vec4(c/16.*uK,1.);}`,
      { uT: t(), uP: { value: new T.Vector2() }, uK: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true });
    this.ray = pass(`uniform sampler2D uT;uniform vec2 uSun;uniform float uA;
      void main(){vec2 d=(uSun-vUv)/20.*.85;vec2 p=vUv+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);float s=0.,w=1.;for(int i=0;i<20;i++){vec4 c=texture(uT,clamp(p,0.,1.));float m=(1.-c.a)*smoothstep(.5,2.6,max(c.r,c.g));s+=m*w;w*=.945;p+=d;}o=vec4(vec3(s/13.*uA),1.);}`,
      { uT: t(), uSun: { value: new T.Vector2() }, uA: { value: 0 } });
    this.final = pass(`uniform sampler2D uT,uB,uR;uniform vec2 uP;uniform vec3 uGlow;uniform float uExp,uHurt,uFade,uTime,uSat,uSharp,uFocusK;
      vec3 tone(vec3 x){ // filmic curve with a soft shoulder and restrained hue shift
        const mat3 A=mat3(.842479,.0423283,.0423756,.0784336,.878469,.0784336,.0792237,.0791661,.879142),B=mat3(1.19688,-.0528969,-.0529716,-.0980209,1.1519,-.0980434,-.0990297,-.0989612,1.15107);
        x=A*x;x=clamp((log2(max(x,1e-7))+12.47393)/16.5,0.,1.);
        vec3 x2=x*x,x4=x2*x2;x=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;
        float l=dot(x,vec3(.2126,.7152,.0722));x=pow(max(x,0.),vec3(1.32));x=l*0.+x;l=dot(x,vec3(.2126,.7152,.0722));x=l+(x-l)*1.34;
        x=B*x;return clamp(x,0.,1.);}
      void main(){
        vec2 q=vUv-.5;float v=dot(q,q);
        vec3 c=texture(uT,vUv).rgb;
        vec3 n=texture(uT,vUv+vec2(0.,uP.y)).rgb,s=texture(uT,vUv-vec2(0.,uP.y)).rgb,e=texture(uT,vUv+vec2(uP.x,0.)).rgb,w=texture(uT,vUv-vec2(uP.x,0.)).rgb;
        vec3 mn=min(c,min(min(n,s),min(e,w))),mx=max(c,max(max(n,s),max(e,w)));
        c=clamp(c+(c*4.-n-s-e-w)*uSharp,mn,mx);
        vec3 b=texture(uB,vUv).rgb;
        c=c+b*.085+uGlow*texture(uR,vUv).r;
        if(uFocusK>0.){float g=dot(c,vec3(.3,.6,.1));c=mix(c,vec3(g)*vec3(.72,.86,1.1),uFocusK*smoothstep(.02,.3,v));}
        c*=uExp*(1.-v*.95);
        c=tone(c);
        float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,uSat);
        c=mix(c*vec3(.955,.99,1.05),c*vec3(1.035,1.005,.955),smoothstep(.12,.7,l));
        c=mix(c,vec3(.32,.012,.0)*(.35+l),uHurt*smoothstep(.06,.42,v));
        c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
        o=vec4(c*(1.-uFade),1.);}`,
      { uT: t(), uB: t(), uR: t(), uP: { value: new T.Vector2() }, uGlow: U.uGlow, uExp: { value: 1 }, uHurt: { value: 0 }, uFade: { value: 0 }, uTime: U.uTime, uSat: { value: 1 }, uSharp: { value: 0.12 }, uFocusK: { value: 0 } });

    for (const [i, half] of [[0, 30], [1, 122]] as const) {
      const cam = new T.OrthographicCamera(-half, half, half, -half, 1, 900);
      cam.layers.set(1);
      this.sh.push({ rt: this.shadowTarget(), cam, half, age: 99, at: new T.Vector3(1e9, 0, 0) });
      (i ? U.uShadow1 : U.uShadow0).value = this.sh[i].rt.depthTexture;
    }
    this.visRT = new T.WebGLRenderTarget(512, 512, { depthBuffer: false, format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    this.visMat = pass(`precision highp sampler2D;uniform sampler2D uHeight;uniform vec3 uSunDir;
      float H(vec2 u){return texelFetch(uHeight,clamp(ivec2(u*2048.),ivec2(0),ivec2(2047)),0).r;}
      void main(){float h=max(H(vUv),0.)+2.5,r=1.;vec2 d=normalize(uSunDir.xz+1e-5);float g=uSunDir.y/max(length(uSunDir.xz),.05),s=9.;
        for(int i=0;i<42;i++){float y=h+g*s;if(y>420.)break;float k=(y-H(vUv+d*s/3072.))/(s*.045+1.);r=min(r,k*.5+.5);if(r<=0.)break;s*=1.115;s+=5.;}
        o=vec4(clamp(r,0.,1.));}`, { uHeight: U.uHeight, uSunDir: U.uSunDir });
    U.uSunVis.value = this.visRT.texture;
    this.targets();
  }

  private shadowTarget() {
    const s = this.spec.shadow, rt = new T.WebGLRenderTarget(s, s, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const d = new T.DepthTexture(s, s, T.UnsignedIntType);
    d.compareFunction = T.LessEqualCompare;
    d.minFilter = d.magFilter = T.LinearFilter;
    rt.depthTexture = d;
    return rt;
  }

  setTier(tier: Tier) {
    if (tier === this.tier) return;
    this.tier = tier;
    this.spec = TIERS[tier];
    this.sh.forEach((s, i) => {
      s.rt.depthTexture?.dispose();
      s.rt.dispose();
      s.rt = this.shadowTarget();
      s.age = 99;
      (i ? U.uShadow1 : U.uShadow0).value = s.rt.depthTexture;
    });
    this.scale = Math.min(this.scale, this.spec.maxScale);
    this.resize(this.cssW, this.cssH);
  }

  resize(w: number, h: number) {
    this.cssW = Math.max(1, w);
    this.cssH = Math.max(1, h);
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.gl.setSize(this.cssW, this.cssH, false);
    this.camera.aspect = this.cssW / this.cssH;
    this.targets();
  }

  private targets() {
    const dpr = Math.min(devicePixelRatio, 1.5), lines = Math.min(this.cssH * dpr, this.spec.maxLines) * this.scale;
    const h = Math.max(240, Math.round(lines / 4) * 4), w = Math.max(320, Math.round((h * this.cssW) / this.cssH / 4) * 4);
    this.hdr?.dispose();
    this.chain.forEach((c) => c.dispose());
    this.rays?.dispose();
    const hf = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter } as const;
    this.hdr = new T.WebGLRenderTarget(w, h, { ...hf, samples: this.spec.samples, depthBuffer: true });
    this.chain = [];
    for (let i = 1; i <= this.spec.bloom; i++) this.chain.push(new T.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), { ...hf, depthBuffer: false }));
    this.rays = new T.WebGLRenderTarget(w >> 2, h >> 2, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
  }

  get internal(): [number, number] { return [this.hdr.width, this.hdr.height]; }

  /** Opt a mesh into the shadow passes with its own depth material. */
  cast(mesh: T.Mesh, depth: T.Material, onlyFar = false) {
    mesh.layers.enable(1);
    mesh.userData.depth = depth;
    mesh.userData.onlyFar = onlyFar;
    this.casters.add(mesh);
  }
  uncast(mesh: T.Mesh) { this.casters.delete(mesh); }
  /** Whatever `f` adds to the scene is also drawn in the Umbral. */
  both<R>(f: () => R): R { const n = this.scene.children.length, r = f(); for (const o of this.scene.children.slice(n)) o.layers.enable(2); return r; }
  /** Switches between the island and the Umbral: the camera only sees one of them. */
  set beyond(on: boolean) { this.camera.layers.set(on ? 2 : 0); this.shadowsDirty = true; }
  get beyond() { return this.camera.layers.mask === 4; }

  private fs(mat: T.ShaderMaterial, to: T.WebGLRenderTarget | null) {
    this.fsQuad.material = mat;
    this.gl.setRenderTarget(to);
    this.gl.render(this.fsScene, this.fsCam);
  }

  /** Compiles every shader side by side in the driver, leaving the page free; resolves once they can be drawn with. */
  async warm() {
    const gl = this.gl, mats = new Set<T.Material>(), add = (s: T.Scene, c: T.Camera) => (gl.compile(s, c) as unknown as Set<T.Material>).forEach((m) => mats.add(m));
    add(this.scene, this.camera);
    const kept = [...this.casters].map((c) => { const m = c.material; c.material = c.userData.depth as T.Material; return m; });
    add(this.scene, this.camera); let i = 0; for (const c of this.casters) c.material = kept[i++];
    for (const m of [this.visMat, this.down, this.up, this.ray, this.final]) { this.fsQuad.material = m; add(this.fsScene, this.fsCam); }
    for (const [s, c] of this.later) add(s, c);
    const ready = (m: T.Material) => (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true;
    for (const t = performance.now(); performance.now() - t < 30000;) { for (const m of mats) if (ready(m)) mats.delete(m); if (!mats.size) return; await new Promise((r) => setTimeout(r, 16)); }
  }

  private shadows() {
    if (this.visSun.distanceTo(U.uSunDir.value) > 0.012) {
      this.visSun.copy(U.uSunDir.value);
      this.fs(this.visMat, this.visRT);
    }
    const f = U.uFocus.value, mats: T.Material[] = [];
    let swapped = false;
    this.sh.forEach((s, i) => {
      s.age++;
      const far = i === 1, moved = s.at.distanceTo(f);
      if (far ? s.age < 14 && moved < 7 : s.age < (this.tier === 'high' ? 1 : 2) && !this.shadowsDirty) return;
      s.age = 0;
      s.at.copy(f);
      const cam = s.cam, texel = (s.half * 2) / s.rt.width;
      cam.position.copy(f).addScaledVector(U.uSunDir.value, 420);
      cam.up.set(0, 1, 0);
      cam.lookAt(f);
      cam.updateMatrixWorld();
      // snap to whole texels so edges do not crawl
      this.tmp.copy(cam.position).applyMatrix4(cam.matrixWorldInverse.copy(cam.matrixWorld).setPosition(0, 0, 0).invert());
      const ox = this.tmp.x - Math.round(this.tmp.x / texel) * texel, oy = this.tmp.y - Math.round(this.tmp.y / texel) * texel;
      cam.translateX(-ox); cam.translateY(-oy);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      const m = far ? U.uShadowM1.value : U.uShadowM0.value;
      m.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      if (!swapped) {
        swapped = true;
        for (const c of this.casters) { mats.push(c.material as T.Material); c.material = c.userData.depth; }
      }
      const hidden: T.Mesh[] = [];
      if (!far) for (const c of this.casters) if (c.userData.onlyFar && c.visible) { c.visible = false; hidden.push(c); }
      this.gl.setRenderTarget(s.rt);
      this.gl.clear(true, true, false);
      this.gl.render(this.scene, cam);
      for (const c of hidden) c.visible = true;
    });
    if (swapped) { let i = 0; for (const c of this.casters) c.material = mats[i++]; }
    this.shadowsDirty = false;
  }

  render(dt: number) {
    const gl = this.gl, g = this.grade;
    gl.info.reset();
    this.camera.updateProjectionMatrix();
    this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
    if (U.uHeight.value) this.shadows();
    gl.setRenderTarget(this.hdr);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, false);
    gl.render(this.scene, this.camera);
    this.scene.matrixWorldAutoUpdate = true;
    this.calls = gl.info.render.calls;
    this.tris = gl.info.render.triangles;

    // god rays read the sky mask kept in alpha
    const sun = this.tmp.copy(U.uSunDir.value).multiplyScalar(1000).add(this.camera.position), front = sun.clone().sub(this.camera.position).normalize().dot(this.camera.getWorldDirection(new T.Vector3()));
    sun.project(this.camera);
    const strength = this.spec.rays ? T.MathUtils.smoothstep(front, 0.15, 0.75) * 0.16 : 0;
    this.ray.uniforms.uA.value = strength;
    if (strength > 0) {
      this.ray.uniforms.uT.value = this.hdr.texture;
      this.ray.uniforms.uSun.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5);
      this.fs(this.ray, this.rays);
    }
    let src: T.WebGLRenderTarget = this.hdr;
    this.chain.forEach((c, i) => {
      this.down.uniforms.uT.value = src.texture;
      this.down.uniforms.uP.value.set(0.5 / c.width, 0.5 / c.height).multiplyScalar(i ? 1 : 0.75);
      this.down.uniforms.uFirst.value = i ? 0 : 1;
      this.fs(this.down, c);
      src = c;
    });
    for (let i = this.chain.length - 1; i > 0; i--) {
      const s = this.chain[i];
      this.up.uniforms.uT.value = s.texture;
      this.up.uniforms.uP.value.set(1 / s.width, 1 / s.height);
      this.up.uniforms.uK.value = 1.15;
      this.fs(this.up, this.chain[i - 1]);
    }
    const f = this.final.uniforms;
    f.uT.value = this.hdr.texture;
    f.uB.value = this.chain[0].texture;
    f.uR.value = strength > 0 ? this.rays.texture : null;
    f.uP.value.set(1 / this.hdr.width, 1 / this.hdr.height);
    f.uExp.value = g.exposure; f.uHurt.value = g.hurt; f.uFade.value = g.fade; f.uSat.value = g.saturation; f.uFocusK.value = g.focus;
    f.uSharp.value = this.spec.samples ? 0.16 : 0.1;
    this.fs(this.final, null);

    this.frameMs += (Math.min(100, dt * 1000) - this.frameMs) * 0.05;
    this.adapt(dt);
  }

  /** Holds the frame budget by trading internal resolution. */
  private adapt(dt: number) {
    if (dt > 0.25) return;
    this.acc += dt;
    this.frames++;
    this.settle -= dt;
    if (this.acc < 1.2) return;
    const ms = (this.acc / this.frames) * 1000;
    this.acc = 0; this.frames = 0;
    if (this.settle > 0) return;
    let next = this.scale;
    if (ms > 22) next = Math.max(this.spec.minScale, this.scale * (ms > 34 ? 0.82 : 0.92));
    else if (ms < 17.4) next = Math.min(this.spec.maxScale, this.scale * 1.05);
    if (Math.abs(next - this.scale) > 0.02) {
      const grew = next > this.scale;
      this.scale = next;
      this.settle = grew ? 5 : 1.5;
      this.targets();
    }
  }

  dispose() { this.release(); this.gl.dispose(); }
  /** Frees the targets; the renderer and its compiled shaders live on. */
  release() {
    this.hdr.dispose(); this.rays.dispose(); this.visRT.dispose();
    this.chain.forEach((c) => c.dispose());
    this.sh.forEach((s) => s.rt.dispose());
  }
}
