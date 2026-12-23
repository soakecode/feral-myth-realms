import * as T from 'three';
import { tune, U } from './glsl.js';
import * as post from './post.js';

export type Tier = 'low' | 'medium' | 'high' | 'ultra';
export interface TierSpec {
  samples: number; shadow: number; minScale: number; maxScale: number; maxLines: number; grass: number; treeNear: number; treeMid: number; bloom: number;
  /** Frames between two drawings of the near shadow cascade. */
  every: number;
  /** Occlusion: slices and steps per slice. 0 leaves it out. */
  ao: [number, number];
  /** Steps of light through the air. */
  air: number;
  /** Steps of a ray reflected on water. */
  mirror: number;
  /** Lens blur: 0 never, 1 in staged moments, 2 always. */
  dof: number;
  taps: number;
  /** Steps into the relief of masonry. */
  relief: number;
  /** Specks in the air. */
  motes: number;
  /** Four bytes per pixel instead of eight. */
  slim: boolean;
}
export const TIERS: Record<Tier, TierSpec> = {
  low: { samples: 0, shadow: 768, minScale: 0.5, maxScale: 0.85, maxLines: 720, grass: 0.45, treeNear: 26, treeMid: 80, bloom: 4, every: 2, ao: [0, 0], air: 0, mirror: 0, dof: 0, taps: 4, relief: 0, motes: 120, slim: true },
  medium: { samples: 2, shadow: 1024, minScale: 0.55, maxScale: 1, maxLines: 800, grass: 0.75, treeNear: 36, treeMid: 110, bloom: 5, every: 2, ao: [1, 4], air: 10, mirror: 16, dof: 1, taps: 4, relief: 0, motes: 260, slim: true },
  high: { samples: 4, shadow: 2048, minScale: 0.7, maxScale: 1, maxLines: 1440, grass: 1, treeNear: 62, treeMid: 170, bloom: 6, every: 1, ao: [2, 4], air: 20, mirror: 20, dof: 2, taps: 8, relief: 10, motes: 480, slim: false },
  ultra: { samples: 4, shadow: 3072, minScale: 0.75, maxScale: 1, maxLines: 2160, grass: 1.2, treeNear: 84, treeMid: 220, bloom: 7, every: 1, ao: [3, 5], air: 32, mirror: 32, dof: 2, taps: 12, relief: 18, motes: 760, slim: false },
};
/** From lightest to heaviest. */
export const LADDER: Tier[] = ['low', 'medium', 'high', 'ultra'];

const HALF = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false } as const;
const SLIM = { format: T.RGBFormat, type: T.UnsignedInt101111Type, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false } as const;
/** A square of shadow around the hero: `kept` holds the wood alone, seen from `cam`, and `rt` adds everything that moves. */
interface Cascade {
  rt: T.WebGLRenderTarget; kept: T.WebGLRenderTarget; cam: T.OrthographicCamera; ahead: T.OrthographicCamera; mat: T.Matrix4;
  /** Half the side, and how far the hero may stray from the middle, in metres. */ half: number; slack: number;
  age: number; at: T.Vector3; next: T.Vector3; sun: T.Vector3; still: T.Mesh[];
}

export class View {
  readonly gl: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(62, 1, 0.2, 5200);
  readonly grade = { exposure: 1, hurt: 0, focus: 0, fade: 0, saturation: 1, warmth: 0 };
  /** Metres to the plane in focus and how fast things blur in front of it and behind it. */
  readonly lens = { focus: 12, near: 0, far: 0 };
  spec: TierSpec;
  scale = 1;
  frameMs = 16;
  calls = 0;
  tris = 0;
  private hdr!: T.WebGLRenderTarget;
  private chain: T.WebGLRenderTarget[] = [];
  private lin: T.WebGLRenderTarget | null = null;
  private ao: T.WebGLRenderTarget[] = [];
  private air: T.WebGLRenderTarget[] = [];
  private blur: T.WebGLRenderTarget[] = [];
  private past: T.WebGLRenderTarget | null = null;
  private readonly fsScene = new T.Scene();
  private readonly fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly fsQuad = new T.Mesh(new T.PlaneGeometry(2, 2));
  private readonly p = {
    lin: post.linearDepth(), ao: post.occlusion(), aoBlur: post.occlusionBlur(), air: post.airlight(), airBlur: post.airBlur(), prep: post.lensPrepare(), gather: post.lensGather(),
    down: post.glowDown(), up: post.glowUp(), copy: post.copy(), finish: post.finish(), sun: post.sunReach(),
  };
  private readonly sh: Cascade[] = [];
  private readonly casters: T.Mesh[] = [];
  private readonly worn: T.Material[] = [];
  private readonly hidden: T.Mesh[] = [];
  private readonly visRT: T.WebGLRenderTarget;
  private readonly visSun = new T.Vector3();
  private readonly tmp = new T.Vector3();
  private readonly inv = new T.Matrix4();
  private cssW = 1; private cssH = 1; private acc = 0; private frames = 0; private settle = 0;
  /** How far the eye has opened to a dark place. */ iris = 1;
  shadowsDirty = true;
  /** Map being drawn, the cascade it is for (-1: none) and how much of its wood is in. */
  private spare: T.WebGLRenderTarget; private making = -1; private part = 0;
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
    this.p.air.uniforms.uCam.value = this.camera.matrixWorld;
    this.spare = this.shadowTarget();
    for (const [half, slack, mat] of [[32, 2.6, U.uShadowM0.value], [126, 8, U.uShadowM1.value]] as const) {
      const cam = () => { const c = new T.OrthographicCamera(-half, half, half, -half, 1, 900); c.layers.set(1); return c; };
      this.sh.push({ rt: this.shadowTarget(), kept: this.shadowTarget(), cam: cam(), ahead: cam(), mat, half, slack, age: 99, at: new T.Vector3(1e9, 0, 0), next: new T.Vector3(), sun: new T.Vector3(), still: [] });
    }
    this.bind();
    this.visRT = new T.WebGLRenderTarget(512, 512, { depthBuffer: false, format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    U.uSunVis.value = this.visRT.texture;
    this.apply();
    this.targets();
  }

  private shadowTarget() {
    const s = this.spec.shadow, rt = new T.WebGLRenderTarget(s, s, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const d = new T.DepthTexture(s, s, T.UnsignedIntType);
    d.compareFunction = T.LessEqualCompare;
    d.minFilter = d.magFilter = T.LinearFilter;
    rt.depthTexture = d;
    this.gl.initRenderTarget(rt);
    return rt;
  }
  private bind() { U.uShadow0.value = this.sh[0].rt.depthTexture; U.uShadow1.value = this.sh[1].rt.depthTexture; }
  private drop(rt: T.WebGLRenderTarget) { rt.depthTexture?.dispose(); rt.dispose(); }

  setTier(tier: Tier) {
    if (tier === this.tier) return;
    this.tier = tier;
    this.spec = TIERS[tier];
    this.drop(this.spare); this.spare = this.shadowTarget();
    for (const s of this.sh) { this.drop(s.rt); this.drop(s.kept); s.rt = this.shadowTarget(); s.kept = this.shadowTarget(); }
    this.bind(); this.shadowsDirty = true;
    this.scale = Math.min(this.scale, this.spec.maxScale);
    this.apply();
    this.resize(this.cssW, this.cssH);
  }
  private apply() { const S = this.spec; U.uTexel.value.set(96 / S.shadow, 378 / S.shadow).clampScalar(0.03, 0.42); tune({ TAPS: S.taps, MIRROR: S.mirror, RELIEF: S.relief }, S.samples > 0); }

  resize(w: number, h: number) {
    this.cssW = Math.max(1, w);
    this.cssH = Math.max(1, h);
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.gl.setSize(this.cssW, this.cssH, false);
    this.camera.aspect = this.cssW / this.cssH;
    this.targets();
  }

  private free() {
    this.hdr?.depthTexture?.dispose();
    this.hdr?.dispose();
    this.lin?.dispose(); this.past?.dispose();
    for (const l of [this.chain, this.ao, this.air, this.blur]) { for (const t of l) t.dispose(); l.length = 0; }
    this.lin = this.past = null;
    U.uPast.value = U.uPastZ.value = null; U.uPastOn.value = 0;
  }
  private targets() {
    const dpr = Math.min(devicePixelRatio, 1.5), S = this.spec, lines = Math.min(this.cssH * dpr, S.maxLines) * this.scale;
    const h = Math.max(240, Math.round(lines / 4) * 4), w = Math.max(320, Math.round((h * this.cssW) / this.cssH / 4) * 4), W = w >> 1, H = h >> 1;
    this.free();
    this.hdr = new T.WebGLRenderTarget(w, h, { ...(S.slim ? SLIM : HALF), samples: S.samples, depthBuffer: true });
    for (let i = 1; i <= S.bloom; i++) this.chain.push(new T.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), SLIM));
    const F = this.p.finish.uniforms;
    F.uP.value.set(1 / w, 1 / h);
    if (!S.ao[0] && !S.air && !S.mirror && !S.dof) return;
    this.hdr.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    this.lin = new T.WebGLRenderTarget(W, H, { format: T.RedFormat, type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
    U.uPastZ.value = this.lin.texture;
    if (S.ao[0]) for (let i = 0; i < 2; i++) this.ao.push(new T.WebGLRenderTarget(W, H, { ...HALF, format: T.RGFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
    if (S.air) for (let i = 0; i < 2; i++) this.air.push(new T.WebGLRenderTarget(W >> 1, H >> 1, { ...HALF, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
    if (S.mirror) { this.past = new T.WebGLRenderTarget(W, H, SLIM); U.uPast.value = this.past.texture; }
    this.p.ao.uniforms.uRes.value.set(W, H);
    this.p.gather.uniforms.uP.value.set(1 / W, 1 / H);
    this.p.gather.uniforms.uMax.value = Math.max(4, H * 0.018);
    F.uAs.value.set(W, H); F.uVs.value.set(W >> 1, H >> 1);
  }

  get internal(): [number, number] { return [this.hdr.width, this.hdr.height]; }

  /** Opt a mesh into the shadow passes with its own depth material. */
  cast(mesh: T.Mesh, depth: T.Material, onlyFar = false) {
    mesh.layers.enable(1);
    mesh.userData.depth = depth;
    mesh.userData.onlyFar = onlyFar;
    if (!this.casters.includes(mesh)) this.casters.push(mesh);
  }
  /** Shadow of things that never move, near the hero or around: drawn now and then, and kept. */
  root(mesh: T.Mesh, far: boolean) { mesh.frustumCulled = false; mesh.layers.set(1); this.sh[far ? 1 : 0].still.push(mesh); }
  uncast(mesh: T.Mesh) { const i = this.casters.indexOf(mesh); if (i >= 0) this.casters.splice(i, 1); }
  /** Whatever `f` adds to the scene is also drawn in the Umbral. */
  both<R>(f: () => R): R { const n = this.scene.children.length, r = f(); for (const o of this.scene.children.slice(n)) o.layers.enable(2); return r; }
  /** Switches between the island and the Umbral: the camera only sees one of them. */
  set beyond(on: boolean) { this.camera.layers.set(on ? 2 : 0); this.shadowsDirty = true; U.uPastOn.value = 0; }
  get beyond() { return this.camera.layers.mask === 4; }

  private fs(mat: T.ShaderMaterial, to: T.WebGLRenderTarget | null) {
    this.fsQuad.material = mat;
    this.gl.setRenderTarget(to);
    this.gl.render(this.fsScene, this.fsCam);
  }

  /** Compiles every shader side by side in the driver, leaving the page free; resolves once they can be drawn with. */
  async warm() {
    const gl = this.gl, S = this.spec, P = this.p, mats = new Set<T.Material>(), add = (s: T.Scene, c: T.Camera) => (gl.compile(s, c) as unknown as Set<T.Material>).forEach((m) => mats.add(m));
    add(this.scene, this.camera);
    const kept = this.casters.map((c) => { const m = c.material; c.material = c.userData.depth as T.Material; return m; });
    add(this.scene, this.camera); this.casters.forEach((c, i) => (c.material = kept[i]));
    for (const s of this.sh) for (const m of s.still) add(m as unknown as T.Scene, s.cam);
    const passes = [P.sun, P.down, P.up, P.finish]; if (this.lin) passes.push(P.lin); if (S.ao[0]) passes.push(P.ao, P.aoBlur); if (S.air) passes.push(P.air, P.airBlur); if (S.dof) passes.push(P.prep, P.gather); if (S.mirror) passes.push(P.copy);
    for (const m of passes) { this.fsQuad.material = m; add(this.fsScene, this.fsCam); }
    for (const [s, c] of this.later) add(s, c);
    const ready = (m: T.Material) => (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true;
    for (const t = performance.now(); performance.now() - t < 30000;) { for (const m of mats) if (ready(m)) mats.delete(m); if (!mats.size) return; await new Promise((r) => setTimeout(r, 16)); }
  }

  /** Points a cascade's camera at the focus, on whole texels so edges do not crawl. */
  private aim(s: Cascade, f: T.Vector3, sun: T.Vector3) {
    const cam = s.ahead, texel = (s.half * 2) / s.rt.width;
    cam.position.copy(f).addScaledVector(sun, 420);
    cam.up.set(0, 1, 0);
    cam.lookAt(f);
    cam.updateMatrixWorld();
    this.tmp.copy(cam.position).applyMatrix4(cam.matrixWorldInverse.copy(cam.matrixWorld).setPosition(0, 0, 0).invert());
    cam.translateX(Math.round(this.tmp.x / texel) * texel - this.tmp.x); cam.translateY(Math.round(this.tmp.y / texel) * texel - this.tmp.y);
    cam.updateMatrixWorld();
    s.next.copy(f); s.sun.copy(sun);
  }

  /**
   * The wood stands still, so its shadow is kept and only drawn again once the hero has moved on or the sun has turned,
   * a kind of tree at a time into a spare map that takes the place of the old one when it is whole.
   */
  private woods(f: T.Vector3, sun: T.Vector3) {
    const S = this.sh, all = this.shadowsDirty;
    for (let i = 0; i < 2; i++) {
      const s = S[i], d = s.at.distanceTo(f), jump = all || d > s.slack * 4;
      if (!jump && (this.making >= 0 || (d < s.slack && s.sun.distanceToSquared(sun) < 6e-5))) continue;
      this.aim(s, f, sun);
      this.making = i; this.part = 0;
      this.gl.setRenderTarget(this.spare); this.gl.clear(true, true, false);
      if (jump) this.plant(s, 99);
    }
    if (this.making < 0) return;
    // a little each frame, faster when the hero is about to run off the near map
    const late = S[0].at.distanceTo(f) / S[0].slack;
    this.plant(S[this.making], this.making ? (late > 1 ? 3 : 1) : late > 1.6 ? 2 : 1);
  }
  private plant(s: Cascade, parts: number) {
    this.gl.setRenderTarget(this.spare);
    for (; parts > 0 && this.part < s.still.length; this.part++) {
      const m = s.still[this.part]; if (!m.visible) continue;
      this.gl.render(m, s.ahead); parts--;
    }
    if (this.part < s.still.length) return;
    const old = s.kept, cam = s.cam; s.kept = this.spare; this.spare = old; s.cam = s.ahead; s.ahead = cam;
    s.at.copy(s.next); s.age = 99; this.making = -1;
    s.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(s.cam.projectionMatrix).multiply(s.cam.matrixWorldInverse);
  }

  private shadows() {
    const sun = U.uSunDir.value, f = U.uFocus.value, cast = this.casters, worn = this.worn;
    if (this.visSun.distanceTo(sun) > 0.012) {
      this.visSun.copy(sun);
      this.fs(this.p.sun, this.visRT);
    }
    this.woods(f, sun);
    let swapped = false;
    for (let i = 0; i < 2; i++) {
      const s = this.sh[i], far = i === 1;
      if (++s.age < (far ? 14 : this.spec.every)) continue;
      s.age = 0;
      if (!swapped) {
        swapped = true;
        for (let k = 0; k < cast.length; k++) { worn[k] = cast[k].material as T.Material; cast[k].material = cast[k].userData.depth as T.Material; }
      }
      if (!far) for (const c of cast) if (c.visible && c.userData.onlyFar) { c.visible = false; this.hidden.push(c); }
      this.gl.copyTextureToTexture(s.kept.depthTexture!, s.rt.depthTexture!);
      this.gl.setRenderTarget(s.rt);
      this.gl.render(this.scene, s.cam);
      for (const c of this.hidden) c.visible = true;
      this.hidden.length = 0;
    }
    if (swapped) for (let k = 0; k < cast.length; k++) cast[k].material = worn[k];
    this.shadowsDirty = false;
  }

  render(dt: number) {
    const gl = this.gl, g = this.grade, S = this.spec, P = this.p, C = this.camera;
    gl.info.reset();
    C.updateProjectionMatrix();
    this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
    if (U.uHeight.value) this.shadows();
    gl.setRenderTarget(this.hdr);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, false);
    gl.render(this.scene, C);
    this.scene.matrixWorldAutoUpdate = true;
    this.calls = gl.info.render.calls;
    this.tris = gl.info.render.triangles;

    const F = P.finish.uniforms, on = F.uOn.value as T.Vector4, ty = Math.tan((C.fov * Math.PI) / 360), tx = ty * C.aspect, e = C.matrixWorld.elements;
    on.set(0, 0, 0, 0);
    if (this.lin) {
      P.lin.uniforms.uZ.value = F.uZ.value = this.hdr.depthTexture;
      this.fs(P.lin, this.lin);
      if (S.ao[0]) {
        const u = P.ao.uniforms, b = P.aoBlur.uniforms, [A, B] = this.ao;
        u.uL.value = this.lin.texture; u.uRay.value.set(tx, ty); u.uPx.value = A.height / (2 * ty); u.uN.value.set(S.ao[0], S.ao[1]);
        if (this.beyond) u.uUp.value.set(0, 0, 0, 1); else u.uUp.value.set(e[1], e[5], e[9], e[13]);
        this.fs(P.ao, A);
        b.uT.value = A.texture; b.uD.value.set(1 / A.width, 0); this.fs(P.aoBlur, B);
        b.uT.value = B.texture; b.uD.value.set(0, 1 / A.height); this.fs(P.aoBlur, A);
        F.uA.value = A.texture; on.x = 1;
      }
      if (S.air) {
        const u = P.air.uniforms, b = P.airBlur.uniforms, [A, B] = this.air;
        u.uL.value = this.lin.texture; u.uRay.value.set(tx, ty); u.uN.value = S.air; u.uHaze.value = this.beyond ? 0.55 : 1;
        this.fs(P.air, A);
        b.uT.value = A.texture; b.uP.value.set(1 / A.width, 1 / A.height); this.fs(P.airBlur, B);
        F.uV.value = B.texture; on.y = 1;
      }
      const L = this.lens;
      if (S.dof && L.near + L.far > 0.02) {
        if (!this.blur.length) for (let i = 0; i < 2; i++) this.blur.push(new T.WebGLRenderTarget(this.lin.width, this.lin.height, HALF));
        const [A, B] = this.blur;
        P.prep.uniforms.uT.value = this.hdr.texture; P.prep.uniforms.uL.value = this.lin.texture; P.prep.uniforms.uLens.value.set(L.focus, L.near, L.far); this.fs(P.prep, A);
        P.gather.uniforms.uT.value = A.texture; this.fs(P.gather, B);
        F.uD.value = B.texture; F.uLens.value.set(L.focus, L.near, L.far); on.z = 1;
      }
    }
    let src: T.WebGLRenderTarget = this.hdr;
    for (let i = 0; i < this.chain.length; i++) {
      const c = this.chain[i], u = P.down.uniforms;
      u.uT.value = src.texture;
      u.uP.value.set(0.5 / c.width, 0.5 / c.height).multiplyScalar(i ? 1 : 0.75);
      u.uFirst.value = i ? 0 : 1;
      this.fs(P.down, c);
      src = c;
    }
    for (let i = this.chain.length - 1; i > 0; i--) {
      const s = this.chain[i], u = P.up.uniforms;
      u.uT.value = s.texture;
      u.uP.value.set(1 / s.width, 1 / s.height);
      u.uK.value = 1.15;
      this.fs(P.up, this.chain[i - 1]);
    }
    F.uT.value = this.hdr.texture;
    F.uB.value = this.chain[0].texture;
    F.uExp.value = g.exposure * this.iris; F.uHurt.value = g.hurt; F.uFade.value = g.fade; F.uSat.value = g.saturation; F.uFocusK.value = g.focus;
    F.uSharp.value = S.samples ? 0.16 : 0.1;
    F.uFringe.value = S.dof ? 0.0045 + g.hurt * 0.012 : 0;
    this.fs(P.finish, null);
    // what this frame saw serves the next one: reflections on water and smoke that meets walls
    if (this.lin) {
      if (this.past) { P.copy.uniforms.uT.value = this.hdr.texture; this.fs(P.copy, this.past); }
      U.uPastVP.value.multiplyMatrices(C.projectionMatrix, this.inv.copy(C.matrixWorld).invert());
      U.uPastOn.value = 1;
    }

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
    this.free();
    this.visRT.dispose();
    this.drop(this.spare); for (const s of this.sh) { this.drop(s.rt); this.drop(s.kept); }
  }
}
