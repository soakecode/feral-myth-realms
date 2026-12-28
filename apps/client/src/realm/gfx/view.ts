import * as T from 'three';
import { share, U } from './glsl.js';
import { Clock, type Cut, keep, recall, trim } from './pace.js';
import * as post from './post.js';
import { SIZES } from './build.js';
import { len3 } from '../world/metric.js';

export type Tier = 'low' | 'medium' | 'high' | 'ultra';
/** Layer of those who move by themselves: 0 is the island, 1 whatever throws a shadow and 2 the Umbral. */
export const MOVING = 3;
export interface TierSpec {
  shadow: number;
  /** Size of each frame against the picture that several of them make, and the most lines that picture has. */
  minScale: number; maxScale: number; maxLines: number;
  grass: number; treeNear: number; treeMid: number; bloom: number;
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
  motes: number; /** Lines of the picture that a piece of what was built has to fill to be drawn. */ grain: number;
  /** Milliseconds of the graphics card a picture may take before it is drawn with fewer points, the least it is left with of what is small or far off, and of its lines. */ room: number; least: number; fewest: number;
  /** Simpler light for whatever does not shine. */ plain: boolean;
  /** Frames put together from five samples around each point instead of nine. */ quick: boolean;
}
export const TIERS: Record<Tier, TierSpec> = {
  low: { shadow: 768, minScale: 0.52, maxScale: 0.78, maxLines: 640, grass: 0.45, treeNear: 26, treeMid: 80, bloom: 4, every: 2, ao: [0, 0], air: 0, mirror: 0, dof: 0, taps: 4, relief: 0, motes: 120, grain: 2, room: 12.2, least: 0.8, fewest: 0.74, plain: true, quick: true },
  medium: { shadow: 1024, minScale: 0.52, maxScale: 0.8, maxLines: 810, grass: 0.75, treeNear: 36, treeMid: 110, bloom: 5, every: 2, ao: [1, 4], air: 10, mirror: 16, dof: 1, taps: 4, relief: 0, motes: 260, grain: 1.5, room: 12.2, least: 0.7, fewest: 0.7, plain: true, quick: true },
  high: { shadow: 2048, minScale: 0.5, maxScale: 0.87, maxLines: 1440, grass: 1, treeNear: 62, treeMid: 170, bloom: 6, every: 1, ao: [2, 4], air: 20, mirror: 20, dof: 2, taps: 8, relief: 10, motes: 480, grain: 1.1, room: 12.6, least: 0.5, fewest: 0.62, plain: false, quick: true },
  ultra: { shadow: 2560, minScale: 0.54, maxScale: 1, maxLines: 2160, grass: 1.2, treeNear: 84, treeMid: 220, bloom: 7, every: 1, ao: [3, 5], air: 32, mirror: 32, dof: 2, taps: 12, relief: 18, motes: 760, grain: 0.8, room: 13.2, least: 0.5, fewest: 0.62, plain: false, quick: false },
};
/** From lightest to heaviest. */
export const LADDER: Tier[] = ['low', 'medium', 'high', 'ultra'];

const HALF = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false } as const;
/** Ten bits of each colour as `post` keeps it, and two of how much has been gathered. */
const KEPT = { type: 'UNSIGNED_INT_2_10_10_10_REV' as unknown as T.TextureDataType, internalFormat: 'RGB10_A2' as const, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false } as const;
const SLIM = { format: T.RGBFormat, type: T.UnsignedInt101111Type, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false } as const;
/** A sequence that spreads evenly between 0 and 1. */
const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
/** Tiles on each side of a shadow map. */
const TILES = 32;
/** A square of shadow around the hero: `kept` holds what stands still, seen from `cam`, and `rt` adds everything that moves. */
interface Cascade {
  rt: T.WebGLRenderTarget; kept: T.WebGLRenderTarget; cam: T.OrthographicCamera; ahead: T.OrthographicCamera; mat: T.Matrix4;
  /** Half the side, and how far the hero may stray from the middle, in metres. */ half: number; slack: number;
  age: number; at: T.Vector3; next: T.Vector3; sun: T.Vector3; still: T.Mesh[]; /** The tiles of `rt` that something moving falls on, and whether `kept` is a new one or nobody knows where they fall. */ soil: Uint8Array; anew: boolean;
}

/** Something built: the middle and the reach of its blocks, where each step of size begins in each of them, and the stretches of its list that this picture takes, nearest first. */
interface Raised { mesh: T.Mesh; /** What goes on and off with the place it belongs to. */ of: T.Mesh; ball: Float32Array; from: Uint32Array; at: Int32Array; many: Int32Array; off: Float32Array; n: number; wide: number; /** How many steps of size there are: one, when its pieces are not told apart. */ steps: number }

export class View {
  readonly gl: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(62, 1, 0.2, 5200);
  readonly grade = { exposure: 1, hurt: 0, focus: 0, fade: 0, saturation: 1, warmth: 0, /** How far the shade opens to the eye. */ shade: 0.5 };
  /** Metres to the plane in focus and how fast things blur in front of it and behind it. */
  readonly lens = { focus: 12, near: 0, far: 0 };
  spec: TierSpec;
  frameMs = 16;
  calls = 0;
  tris = 0;
  /** The light of the scene, and in its alpha how each point of whoever moves has come here. */ private hdr!: T.WebGLRenderTarget; private lit: T.WebGLRenderTarget | null = null;
  /** The picture put together so far and the one before it. */
  private now!: T.WebGLRenderTarget; private old!: T.WebGLRenderTarget; private keep = 0; private tick = 0;
  private readonly from = new T.Vector3(); private readonly ahead = new T.Vector3(); private readonly to = new T.Matrix4();
  private chain: T.WebGLRenderTarget[] = [];
  private lin: T.WebGLRenderTarget | null = null;
  private ao: T.WebGLRenderTarget[] = [];
  private air: T.WebGLRenderTarget[] = [];
  private blur: T.WebGLRenderTarget[] = [];
  private past: T.WebGLRenderTarget | null = null;
  /** The light the eye has got used to, and what it was a frame ago. */
  private readonly eye = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false })); private felt = false;
  private readonly fsScene = new T.Scene();
  private readonly fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly fsQuad = new T.Mesh(new T.PlaneGeometry(2, 2));
  private readonly p = {
    lin: post.linearDepth(), ao: post.occlusion(), aoBlur: post.occlusionBlur(), air: post.airlight(), airBlur: post.airBlur(), prep: post.lensPrepare(), gather: post.lensGather(),
    compose: post.compose(), resolve: post.resolve(false), swift: post.resolve(true), down: post.glowDown(), up: post.glowUp(), copy: post.copy(), carry: post.carry(), meter: post.meter(), finish: post.finish(), sun: post.sunReach(),
  };
  private readonly sh: Cascade[] = [];
  private readonly casters: T.Mesh[] = [];
  private readonly worn: T.Material[] = [];
  private readonly visRT: T.WebGLRenderTarget;
  private readonly visSun = new T.Vector3();
  private readonly tmp = new T.Vector3();
  private readonly inv = new T.Matrix4();
  private cssW = 1; private cssH = 1; private acc = 0; private frames = 0; private settle = 0;
  /** How far the eye has opened to a dark place. */ iris = 1;
  shadowsDirty = true;
  /** Map being drawn, the cascade it is for (-1: none) and how much of its wood is in. */
  private spare: T.WebGLRenderTarget; private making = -1; private part = 0;
  /** One-off drawings the page has to wait for: their shaders, all small, are asked for before any other. */
  readonly early: Array<[T.Scene, T.Camera]> = [];

  constructor(canvas: HTMLCanvasElement, public tier: Tier, gl?: T.WebGLRenderer) {
    this.spec = { ...TIERS[tier] };
    this.gl = gl ?? new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.gl.debug.checkShaderErrors = import.meta.env.DEV;
    // Direct3D takes flat values from the first corner of a triangle; made to take them from the last, it sends every triangle through a stage that halves the frame rate
    (this.gl.getContext().getExtension('WEBGL_provoking_vertex') as { provokingVertexWEBGL(mode: number): void } | null)?.provokingVertexWEBGL(0x8e4d);
    this.gl.autoClear = false; share(this.gl.getContext() as WebGL2RenderingContext);
    this.gl.info.autoReset = false;
    this.gl.outputColorSpace = T.LinearSRGBColorSpace;
    this.gl.toneMapping = T.NoToneMapping;
    this.scene.matrixWorldAutoUpdate = true;
    this.camera.rotation.order = 'YXZ'; this.scene.matrixWorldAutoUpdate = false;
    this.fsQuad.frustumCulled = false;
    this.fsScene.add(this.fsQuad);
    this.p.air.uniforms.uCam.value = this.camera.matrixWorld;
    this.spare = this.shadowTarget(true);
    for (const [half, slack, mat] of [[32, 2.6, U.uShadowM0.value], [126, 8, U.uShadowM1.value]] as const) {
      const cam = () => { const c = new T.OrthographicCamera(-half, half, half, -half, 1, 900); c.layers.set(1); return c; };
      this.sh.push({ rt: this.shadowTarget(), kept: this.shadowTarget(true), cam: cam(), ahead: cam(), mat, half, slack, age: 99, at: new T.Vector3(1e9, 0, 0), next: new T.Vector3(), sun: new T.Vector3(), still: [], soil: new Uint8Array(TILES * TILES), anew: true });
    }
    this.bind();
    this.visRT = new T.WebGLRenderTarget(512, 512, { depthBuffer: false, format: T.RedFormat, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    U.uSunVis.value = this.visRT.texture;
    this.p.swift.uniforms = this.p.resolve.uniforms; this.wanted = tier; this.apply();
    this.clock = new Clock(this.gl.getContext() as WebGL2RenderingContext); this.cut = recall(tier, this.spec); this.thin(); this.resize(1280, 720);
  }

  private shadowTarget(kept = false) {
    const s = this.spec.shadow, rt = new T.WebGLRenderTarget(s, s, { format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const d = new T.DepthTexture(s, s, T.UnsignedIntType);
    if (!kept) d.compareFunction = T.LessEqualCompare;
    d.minFilter = d.magFilter = kept ? T.NearestFilter : T.LinearFilter;
    rt.depthTexture = d;
    this.gl.initRenderTarget(rt);
    return rt;
  }
  private bind() { U.uShadow0.value = this.sh[0].rt.depthTexture; U.uShadow1.value = this.sh[1].rt.depthTexture; }
  private drop(rt: T.WebGLRenderTarget) { rt.depthTexture?.dispose(); rt.dispose(); }

  /** The quality asked for last. */ private wanted: Tier;
  /** Goes over to another quality once the driver has what that one does to the whole picture; everything else is drawn with the same shaders in all of them. */
  async setTier(tier: Tier) {
    this.wanted = tier; if (tier === this.tier) return; const S = TIERS[tier], mats = new Set<T.Material>();
    for (const m of this.passes(S)) { this.fsQuad.material = m; (this.gl.compile(this.fsScene, this.fsCam) as unknown as Set<T.Material>).forEach((q) => mats.add(q)); } await this.until(mats); if (this.wanted !== tier) return;
    const short = S.room >= this.spec.room && S.maxLines > this.spec.maxLines && this.cut.scale < this.spec.minScale + 0.06;
    this.tier = tier;
    this.spec = { ...S };
    this.drop(this.spare); this.spare = this.shadowTarget(true);
    for (const s of this.sh) { this.drop(s.rt); this.drop(s.kept); s.rt = this.shadowTarget(); s.kept = this.shadowTarget(true); s.anew = true; }
    this.bind(); this.shadowsDirty = true;
    this.cut = recall(tier, S, short); this.other = null; this.thin();
    this.apply();
    this.resize(this.cssW, this.cssH);
  }
  /** What is small or far off, down to what the cut leaves of it. */
  private thin() { const S = this.spec, B = TIERS[this.tier], k = this.cut.wealth; S.grass = B.grass * k; S.treeNear = B.treeNear * k; S.treeMid = B.treeMid * (0.4 + 0.6 * k); S.grain = B.grain / k; S.motes = Math.round(B.motes * k); }
  private apply() { const S = this.spec; U.uTexel.value.set(96 / S.shadow, 378 / S.shadow).clampScalar(0.03, 0.42); U.uTaps.value = S.taps; U.uMirror.value = S.mirror; U.uRelief.value = S.relief; U.uPlain.value = S.plain ? 1 : 0; }

  resize(w: number, h: number) {
    w = Math.max(1, w); h = Math.max(1, h); const was = this.keep && w === this.cssW && h === this.cssH ? this.now : null;
    this.cssW = w; this.cssH = h; this.camera.aspect = w / h; if (!was) { this.now?.dispose(); this.keep = 0; } this.old?.dispose();
    const H = Math.max(240, Math.round((Math.min(this.cssH * Math.min(devicePixelRatio, 1.5), this.spec.maxLines) * this.cut.lines) / 2) * 2), W = Math.max(320, Math.round((H * this.cssW) / this.cssH / 2) * 2);
    this.gl.setPixelRatio(1); this.gl.setSize(W, H, false); // whatever is left to fill the screen, the browser stretches for less
    this.now = new T.WebGLRenderTarget(W, H, KEPT); this.old = new T.WebGLRenderTarget(W, H, KEPT);
    const F = this.p.finish.uniforms; F.uP.value.set(1 / W, 1 / H); this.p.resolve.uniforms.uOut.value.set(1 / W, 1 / H, W, H);
    if (was) { this.p.carry.uniforms.uT.value = was.texture; this.fs(this.p.carry, this.now, true); was.dispose(); F.uT.value = this.now.texture; this.fs(this.p.finish, null); } // a canvas that changes size is wiped: what was on it goes back
    this.targets();
  }

  private free() {
    this.hdr?.depthTexture?.dispose();
    this.hdr?.dispose();
    this.lin?.dispose(); this.past?.dispose(); this.lit?.dispose(); this.lit = null;
    for (const l of [this.chain, this.ao, this.air, this.blur]) { for (const t of l) t.dispose(); l.length = 0; }
    this.lin = this.past = null;
    U.uPast.value = U.uPastZ.value = null; U.uPastOn.value = 0;
  }
  private targets() {
    const S = this.spec, h = Math.max(160, Math.round((this.now.height * this.cut.scale) / 4) * 4), w = Math.max(240, Math.round((this.now.width * this.cut.scale) / 4) * 4), W = w >> 1, H = h >> 1;
    this.free();
    this.hdr = new T.WebGLRenderTarget(w, h, { ...HALF, depthBuffer: true });
    for (let i = 1; i <= S.bloom; i++) this.chain.push(new T.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), SLIM));
    this.hdr.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); this.lit = new T.WebGLRenderTarget(w, h, KEPT);
    this.gl.initRenderTarget(this.hdr); this.p.resolve.uniforms.uV.value = this.hdr.texture;
    this.p.resolve.uniforms.uIn.value.set(1 / w, 1 / h, w, h); U.uKeen.value = Math.log2(h / this.now.height) - 0.35;
    if (!S.ao[0] && !S.air && !S.mirror && !S.dof) return;
    this.lin = new T.WebGLRenderTarget(W, H, { format: T.RedFormat, type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
    U.uPastZ.value = this.lin.texture;
    if (S.ao[0]) for (let i = 0; i < 2; i++) this.ao.push(new T.WebGLRenderTarget(W, H, { ...HALF, format: T.RGFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
    if (S.air) for (let i = 0; i < 2; i++) this.air.push(new T.WebGLRenderTarget(W >> 1, H >> 1, { ...HALF, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
    if (S.mirror) { this.past = new T.WebGLRenderTarget(W, H, SLIM); U.uPast.value = this.past.texture; }
    this.p.ao.uniforms.uRes.value.set(W, H);
    this.p.gather.uniforms.uP.value.set(1 / W, 1 / H);
    this.p.gather.uniforms.uMax.value = Math.max(4, H * 0.018);
    this.p.compose.uniforms.uAs.value.set(W, H); this.p.compose.uniforms.uVs.value.set(W >> 1, H >> 1);
  }

  get internal(): [number, number] { return [this.hdr.width, this.hdr.height]; }
  /** Lines of the picture that a metre takes up a metre away, counted by the finest thing worth drawing: what decides how much of a body is drawn. */
  get lines() { return this.hdr.height / (2 * this.spec.grain * Math.tan((this.camera.fov * Math.PI) / 360)); }
  /** The points of the shadow map are wider than a hand. */
  get coarse() { return this.spec.shadow < 1500; }

  /** Opt a mesh into the shadow passes with its own depth material. */
  cast(mesh: T.Mesh, depth: T.Material) {
    mesh.layers.enable(1);
    mesh.userData.depth = depth;
    if (!this.casters.includes(mesh)) this.casters.push(mesh);
  }
  /** Shadow of things that never move, near the hero or around: drawn now and then, and kept. */
  root(mesh: T.Mesh, far: boolean) { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.layers.set(1); this.sh[far ? 1 : 0].still.push(mesh); }
  /** Something built that stays as it is: it is raised, and its shadow kept along with that of the wood. */
  stand(mesh: T.Mesh, depth: T.Material, ball: Float32Array, from: Uint32Array) { this.raise(mesh, ball, from); const t = new T.Mesh(mesh.geometry, depth); this.stood.set(t, this.lot(t, ball, from, mesh)); this.root(t, false); this.root(t, true); }
  private readonly stood = new Map<T.Mesh, Raised>();
  /** Something that stands has moved around here, such as a door: its shadow is due again. */
  stir(x: number, z: number, big = false) { const f = U.uFocus.value; for (const s of big ? this.sh : [this.sh[0]]) if (Math.hypot(x - f.x, z - f.z) < s.half + (big ? 20 : 0)) s.sun.set(0, 0, 0); }
  /** Whoever moves about says here where they are, for the shadow maps to know which of their tiles to wipe. */ readonly movers: Array<(mark: (x: number, y: number, z: number, r: number) => void) => void> = [];
  private readonly raised: Raised[] = []; private readonly walls = new Float64Array(24);
  /** Takes in something built. The first of its blocks in sight is drawn like any other mesh; the rest follow in a single order, with everything already in place. */
  raise(mesh: T.Mesh, ball: Float32Array, from: Uint32Array) {
    const r = this.lot(mesh, ball, from, mesh); mesh.userData.told = true; mesh.geometry.boundingSphere = new T.Sphere(); this.raised.push(r);
    for (const a of [mesh.geometry.index!, ...Object.values(mesh.geometry.attributes)] as T.BufferAttribute[]) a.onUpload(() => { (a as { array: unknown }).array = null; }); // once the card has a list, the page keeps no copy of it
  }
  private lot(mesh: T.Mesh, ball: Float32Array, from: Uint32Array, of: T.Mesh): Raised {
    const n = ball.length / 4, wide = mesh.geometry.index!.array.BYTES_PER_ELEMENT, r: Raised = { mesh, of, ball, from, at: new Int32Array(n), many: new Int32Array(n), off: new Float32Array(n), n: 0, wide, steps: (from.length - 1) / n }, G = this.gl.getContext() as WebGL2RenderingContext, type = wide > 2 ? G.UNSIGNED_INT : G.UNSIGNED_SHORT, info = this.gl.info.render;
    const all = G.getExtension('WEBGL_multi_draw') as { multiDrawElementsWEBGL(mode: number, many: Int32Array, i: number, type: number, at: Int32Array, j: number, n: number): void } | null; mesh.frustumCulled = false;
    mesh.onAfterRender = () => { if (r.n < 2) return; if (all) all.multiDrawElementsWEBGL(G.TRIANGLES, r.many, 1, type, r.at, 1, r.n - 1); else for (let k = 1; k < r.n; k++) G.drawElements(G.TRIANGLES, r.many[k], type, r.at[k]); for (let k = 1; k < r.n; k++) info.triangles += r.many[k] / 3; };
    return r;
  }
  /**
   * Picks what is drawn of everything built: the blocks before a camera and, of each, the pieces no smaller than `least` plus `more` for every metre
   * between it and the eye. Within a few strides `close` takes the place of `least`.
   */
  private sift(cam: T.Camera, eye: T.Vector3, close: number, least: number, more: number, shade = false) { this.sight(cam); for (const r of this.raised) if (!shade || r.mesh.layers.mask & 2) this.pick(r, eye, close, least, more, shade); }
  private sight(cam: T.Camera) {
    const W = this.walls, m = this.inv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
    for (let i = 0; i < 6; i++) { const a = i >> 1, s = i & 1 ? -1 : 1, x = m[3] + s * m[a], y = m[7] + s * m[4 + a], z = m[11] + s * m[8 + a], l = len3(x, y, z); W[i * 4] = x / l; W[i * 4 + 1] = y / l; W[i * 4 + 2] = z / l; W[i * 4 + 3] = (m[15] + s * m[12 + a]) / l; }
  }
  private pick(r: Raised, eye: T.Vector3, close: number, least: number, more: number, mark: boolean) {
    const { ball: B, from: F, at, many, off, steps: N } = r, W = this.walls; let n = 0, first = 0;
    if (r.of.parent!.visible) for (let b = 0, o = 0; o < B.length; b += N, o += 4) {
      const x = B[o], y = B[o + 1], z = B[o + 2], R = B[o + 3]; let i = 0; while (i < 24 && W[i] * x + W[i + 1] * y + W[i + 2] * z + W[i + 3] > -R) i += 4; if (i < 24) continue;
      const d = Math.max(0, len3(x - eye.x, y - eye.y, z - eye.z) - R), size = (d < 7 ? close : least) + more * d; let g = 0; while (g < N - 1 && SIZES[g] > size) g++; const q = F[b + g + 1] - F[b]; if (!q) continue;
      let k = n++; for (; k > 0 && off[k - 1] > d; k--) { off[k] = off[k - 1]; at[k] = at[k - 1]; many[k] = many[k - 1]; } off[k] = d; at[k] = F[b] * r.wide; many[k] = q; if (!k) first = o; if (mark) this.mark(x, y, z, R);
    }
    r.n = n; r.mesh.visible = n > 0; if (n) { r.mesh.geometry.setDrawRange(at[0] / r.wide, many[0]); r.mesh.geometry.boundingSphere!.center.fromArray(B, first); } // by where its nearest block is, it takes its turn among the rest
  }
  uncast(mesh: T.Mesh) { const i = this.casters.indexOf(mesh), j = this.small.indexOf(mesh); if (i >= 0) this.casters.splice(i, 1); if (j >= 0) this.small.splice(j, 1); }
  /** Things that stand by themselves, such as a chest: from where they would be a couple of points they are left out. */ private readonly small: T.Mesh[] = []; private glance = 0;
  lone(mesh: T.Mesh) { this.small.push(mesh); }
  /** A few of them each frame. */
  private overlook(eye: T.Vector3) {
    const L = this.small, far = this.lines / 2.5; for (let k = Math.min(L.length, 12); k > 0; k--) { const m = L[(this.glance = (this.glance + 1) % L.length)], b = m.geometry.boundingSphere; if (!b) continue; const gone = eye.distanceTo(this.tmp.copy(b.center).applyMatrix4(m.matrixWorld)) > 12 + b.radius * 2 * far, was = m.userData.seen as number | undefined; if (gone && was === undefined) { m.userData.seen = m.layers.mask; m.layers.mask = 0; } else if (!gone && was !== undefined) { m.layers.mask = was; m.userData.seen = undefined; } }
  }
  /** Whatever `f` adds to the scene is also drawn in the Umbral. */
  both<R>(f: () => R): R { const n = this.scene.children.length, r = f(); for (const o of this.scene.children.slice(n)) o.traverse((q) => q.layers.enable(2)); return r; }
  /** Switches between the island and the Umbral: the camera only sees one of them. */
  set beyond(on: boolean) { this.camera.layers.set(on ? 2 : 0); this.shadowsDirty = true; U.uPastOn.value = 0; this.keep = 0; }
  get beyond() { return this.camera.layers.mask === 4; }

  /** Share of the picture that a bar hides at the top, and another at the bottom: nothing is painted there. */ band = 0;
  private slit(to: T.WebGLRenderTarget | null, on = this.band > 0) {
    const w = to ? to.width : this.now.width, h = to ? to.height : this.now.height, y = Math.floor(h * this.band);
    if (to) { to.scissorTest = on; to.scissor.set(0, on ? y : 0, w, on ? h - 2 * y : h); } else { this.gl.setScissorTest(on); this.gl.setScissor(0, on ? y : 0, w, on ? h - 2 * y : h); }
  }
  private fs(mat: T.ShaderMaterial, to: T.WebGLRenderTarget | null, all = false) {
    this.fsQuad.material = mat; this.slit(to, !all && this.band > 0);
    this.gl.setRenderTarget(to);
    this.gl.render(this.fsScene, this.fsCam);
  }

  /**
   * Draws one triangle with every shader. The driver only finishes each of them the first time it is used, one after
   * another and with the page stopped: this has it over with while the island is still being raised.
   */
  prime() {
    const P = this.gl.properties, of = (m?: T.Material) => m && (P.get(m) as { currentProgram?: object }).currentProgram, seen = new Set<object>(), back: Array<() => void> = [];
    this.scene.traverse((o) => {
      const m = o as T.Mesh, g = m.geometry as T.InstancedBufferGeometry | undefined; o.visible = true; if (!g) return;
      const own = [of(m.material as T.Material), of(m.userData.depth as T.Material | undefined)].filter((p): p is object => !!p && !seen.has(p)); if (!own.length) { m.layers.mask = 0; return; }
      own.forEach((p) => seen.add(p)); m.frustumCulled = false; const { start, count } = g.drawRange, n = g.instanceCount; g.setDrawRange(0, 3); if (g.isInstancedBufferGeometry) g.instanceCount = 1; back.push(() => { g.setDrawRange(start, count); g.instanceCount = n; });
    });
    this.render(1e-4); this.sh[0].soil[0] = 1; this.mend(this.sh[0]); back.reverse().forEach((f) => f());
  }
  /** What the menu does not show, off screen until its shader is ready, and the layers it goes back to. */ private late: Array<[T.Mesh, number]> = [];
  /** Compiles in the driver every shader the menu needs, leaving the page free; resolves once they are ready. */
  async warm() { const mats = new Set<T.Material>(); this.late = this.order(mats).map((o) => [o, o.layers.mask]); for (const [o] of this.late) o.layers.mask = 0; await this.until(mats); }
  /** The shaders of everything else, one a frame now that somebody is looking; each thing comes on screen as soon as its own is there. */
  async rest() {
    const left = this.late.splice(0), t = performance.now(); for (const [o] of left) { this.join(o); await new Promise((r) => (document.hidden ? setTimeout(r, 20) : requestAnimationFrame(r))); }
    while (left.length) { await new Promise((r) => setTimeout(r, 120)); const tired = performance.now() - t > 30000; for (let i = left.length; i--;) if (tired || this.ready(left[i][0].material as T.Material)) { left[i][0].layers.mask = left[i][1]; left.splice(i, 1); } }
  }
  /** Everything done to the whole picture in a quality. */
  private passes(S: TierSpec) {
    const P = this.p, list = [P.sun, P.down, P.up, P.meter, P.finish, P.compose, P.carry, S.quick ? P.swift : P.resolve]; if (S.ao[0]) list.push(P.ao, P.aoBlur); if (S.air) list.push(P.air, P.airBlur); if (S.dof) list.push(P.prep, P.gather); if (S.mirror) list.push(P.copy); if (S.ao[0] || S.air || S.mirror || S.dof) list.push(P.lin); return list;
  }
  /** Asks the driver for the shaders of whatever is in the scene by now and goes on without waiting: it works on them while the rest of the island is raised. Gives back what can wait. */
  order(mats = new Set<T.Material>()) {
    const gl = this.gl, S = this.spec, add = (s: T.Scene, c: T.Camera) => (gl.compile(s, c) as unknown as Set<T.Material>).forEach((m) => mats.add(m));
    gl.setRenderTarget(this.hdr); const all: T.Mesh[] = [], late: T.Mesh[] = []; this.scene.traverse((o) => { const m = (o as T.Mesh).material as T.Material | undefined; if (m) (m.userData.late ? late : all).push(o as T.Mesh); }); const slow = (o: T.Mesh) => (o.material as T.Material).userData.slow as number; for (const l of [all, late]) l.sort((a, b) => (slow(b) || 0) - (slow(a) || 0));
    const some = (list: T.Mesh[]) => this.ask(list); for (const [s, c] of this.early) add(s, c);
    some(all).forEach((m) => { this.known(m); mats.add(m); });
    const kept = this.casters.map((c) => { const m = c.material; c.material = c.userData.depth as T.Material; return m; });
    some(this.casters).forEach((m) => mats.add(m)); this.casters.forEach((c, i) => (c.material = kept[i]));
    for (const s of this.sh) for (const m of s.still) add(m as unknown as T.Scene, s.cam);
    for (const m of this.passes(S)) { this.fsQuad.material = m; add(this.fsScene, this.fsCam); }
    gl.setRenderTarget(this.sh[0].rt); add(this.mender as unknown as T.Scene, this.fsCam); gl.setRenderTarget(null); return late;
  }
  private ask(list: T.Mesh[]) { return this.gl.compile({ traverse: (f: (o: T.Object3D) => void) => list.forEach(f), traverseVisible: () => undefined } as unknown as T.Object3D, this.camera, this.scene) as unknown as Set<T.Material>; }
  /** Spares the first draw from asking for the same shader again. */
  private known(m: T.Material) { (this.gl.properties.get(m) as { __version?: number }).__version = m.version; }
  private ready(m: T.Material) { return (this.gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() ?? true; }
  private async until(list: Set<T.Material>, every = 16) {
    for (const t = performance.now(); performance.now() - t < 30000;) { for (const m of list) if (this.ready(m)) list.delete(m); if (!list.size) return; await new Promise((r) => setTimeout(r, every)); }
  }
  /** Takes in a mesh that arrives once the game is on screen: its first picture asks the driver for nothing new. */
  join(on: T.Mesh) { this.gl.setRenderTarget(this.hdr); this.ask([on]); this.known(on.material as T.Material); this.gl.setRenderTarget(null); }
  /** Has one more shader built for a mesh that is already on screen, without holding up the game. */
  async build(m: T.Material, on: T.Mesh) { const was = on.material; on.material = m; this.gl.setRenderTarget(this.hdr); this.ask([on]); this.known(m); this.gl.setRenderTarget(null); on.material = was; await this.until(new Set([m]), 120); }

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
      if (!jump && (this.making >= 0 || (d < s.slack && s.sun.distanceToSquared(sun) < (i ? 2.4e-4 : 6e-5)))) continue;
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
    const texel = (s.half * 2) / s.rt.width; this.gl.setRenderTarget(this.spare); this.sight(s.ahead);
    for (; parts > 0 && this.part < s.still.length; this.part++) {
      const m = s.still[this.part], r = this.stood.get(m); if (r) this.pick(r, s.next, texel * 0.8, texel * 2, 0, false); if (!m.visible) continue;
      this.gl.render(m, s.ahead); parts--;
    }
    if (this.part < s.still.length) return;
    const old = s.kept, cam = s.cam; s.kept = this.spare; this.spare = old; s.cam = s.ahead; s.ahead = cam;
    s.at.copy(s.next); s.age = 99; s.anew = true; this.making = -1;
    s.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(s.cam.projectionMatrix).multiply(s.cam.matrixWorldInverse);
  }

  /** The map being drawn, and the tiles that go back to how they were when nothing moved on them. */ private on!: Cascade;
  private readonly mark = (x: number, y: number, z: number, r: number) => {
    const { mat, half, soil } = this.on, m = mat.elements, u = m[0] * x + m[4] * y + m[8] * z + m[12], v = m[1] * x + m[5] * y + m[9] * z + m[13], k = r / (2 * half), b = Math.min(TILES - 1, Math.floor((v + k) * TILES)), a = Math.min(TILES - 1, Math.floor((u + k) * TILES)), i0 = Math.max(0, Math.floor((u - k) * TILES));
    for (let j = Math.max(0, Math.floor((v - k) * TILES)); j <= b; j++) for (let i = i0; i <= a; i++) soil[j * TILES + i] = 1;
  };
  private readonly mender = (() => {
    const g = new T.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('iTile', new T.InstancedBufferAttribute(new Float32Array(TILES * TILES), 1).setUsage(T.DynamicDrawUsage)); g.instanceCount = 0;
    const m = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.DoubleSide, depthFunc: T.AlwaysDepth, colorWrite: false, uniforms: { uKept: { value: null } },
      vertexShader: `in float iTile;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)+vec2(mod(iTile,${TILES}.),floor(iTile/${TILES}.));gl_Position=vec4(c*${2 / TILES}-1.,0.,1.);}`,
      fragmentShader: 'uniform highp sampler2D uKept;void main(){gl_FragDepth=texelFetch(uKept,ivec2(gl_FragCoord.xy),0).r;}' })); m.frustumCulled = false; return m;
  })();
  private mend(s: Cascade) {
    const g = this.mender.geometry as T.InstancedBufferGeometry, at = g.attributes.iTile as T.InstancedBufferAttribute; let n = 0; for (let i = 0; i < s.soil.length; i++) if (s.soil[i]) at.array[n++] = i;
    if (s.anew || n > TILES * TILES * 0.6) { s.anew = false; this.gl.copyTextureToTexture(s.kept.depthTexture!, s.rt.depthTexture!); return; } if (!n) return;
    at.clearUpdateRanges(); at.addUpdateRange(0, n); at.needsUpdate = true; g.instanceCount = n; (this.mender.material as T.ShaderMaterial).uniforms.uKept.value = s.kept.depthTexture; this.gl.setRenderTarget(s.rt); this.gl.render(this.mender as unknown as T.Scene, this.fsCam);
  }
  private shadows() {
    const sun = U.uSunDir.value, f = U.uFocus.value, cast = this.casters, worn = this.worn;
    if (this.visSun.distanceTo(sun) > 0.012) {
      this.visSun.copy(sun);
      this.fs(this.p.sun, this.visRT, true);
    }
    this.woods(f, sun);
    let swapped = false; const every = this.cut.wealth < 0.8 ? Math.max(2, this.spec.every) : this.spec.every;
    for (let i = 0; i < 2; i++) {
      const s = this.sh[i];
      if (++s.age < (i ? 14 : every) || (swapped && every > 1 && s.age < 20)) continue; // never both in one picture if it can be helped
      s.age = 0;
      if (!swapped) {
        swapped = true;
        for (let k = 0; k < cast.length; k++) { worn[k] = cast[k].material as T.Material; cast[k].material = cast[k].userData.depth as T.Material; }
      }
      const texel = (s.half * 2) / s.rt.width; this.on = s; this.mend(s); s.soil.fill(0); this.sift(s.cam, f, texel * 0.8, texel * 2, 0, true); for (const m of this.movers) m(this.mark);
      for (const c of cast) if (c.visible && c.layers.mask & 2 && !c.userData.told) { const g = c.geometry; if ((g as T.InstancedBufferGeometry).isInstancedBufferGeometry) { s.anew = true; break; } if (!g.boundingSphere) g.computeBoundingSphere(); const b = this.ball.copy(g.boundingSphere!).applyMatrix4(c.matrixWorld); this.mark(b.center.x, b.center.y, b.center.z, b.radius); }
      this.gl.setRenderTarget(s.rt);
      this.gl.render(this.scene, s.cam);
    }
    if (swapped) for (let k = 0; k < cast.length; k++) cast[k].material = worn[k];
    this.shadowsDirty = false;
  }
  private readonly ball = new T.Sphere();

  render(dt: number) {
    this.clock.start();
    const gl = this.gl, g = this.grade, S = this.spec, P = this.p, C = this.camera;
    gl.info.reset();
    C.updateProjectionMatrix();
    // each frame looks through another point of the pixel, on a walk that covers it evenly
    const w = this.hdr.width, h = this.hdr.height, i = (this.tick = (this.tick + 1) % 8192) % Math.min(32, Math.ceil((8 * this.now.width * this.now.height) / (w * h))), jx = halton(i + 1, 2) - 0.5, jy = halton(i + 1, 3) - 0.5, M = C.projectionMatrix.elements, m8 = M[8], m9 = M[9];
    U.uTick.value = 5.588238 * (this.tick % 64); U.uJit.value.set((jx * 2) / w, (jy * 2) / h);
    for (const o of this.scene.children) if (o.visible && (o.matrixAutoUpdate || o.matrixWorldNeedsUpdate || o.children.length)) o.updateMatrixWorld(); // most of what there is never moves
    this.overlook(C.position);
    this.scene.matrixWorldAutoUpdate = false;
    U.uMist.value = U.uFog.value.x * Math.exp(-U.uFog.value.y * Math.max(C.position.y, 0));
    const card = gl.getContext() as WebGL2RenderingContext; share(card); if (U.uHeight.value) this.shadows(); share(card); C.updateMatrixWorld(); this.sift(C, C.position, 0, 0, (S.grain * 2 * Math.tan((C.fov * Math.PI) / 360)) / this.now.height);
    gl.setClearColor(0x000000, 0);
    M[8] -= U.uJit.value.x; M[9] -= U.uJit.value.y; const seen = C.layers.mask;
    this.slit(this.hdr); gl.setRenderTarget(this.hdr); gl.clear(true, true, false); C.layers.set(MOVING); gl.render(this.scene, C);
    C.layers.mask = seen; gl.render(this.scene, C); M[8] = m8; M[9] = m9;
    this.scene.matrixWorldAutoUpdate = true;
    this.calls = gl.info.render.calls;
    this.tris = gl.info.render.triangles;

    const F = P.finish.uniforms, K = P.compose.uniforms, on = K.uOn.value as T.Vector4, ty = Math.tan((C.fov * Math.PI) / 360), tx = ty * C.aspect, e = C.matrixWorld.elements;
    on.set(0, 0, 0, 0); K.uZ.value = this.hdr.depthTexture; K.uNF.value.set(C.near, C.far);
    if (this.lin) {
      P.lin.uniforms.uZ.value = this.hdr.depthTexture; P.lin.uniforms.uNF.value.set(C.near, C.far);
      this.fs(P.lin, this.lin);
      if (S.ao[0]) {
        const u = P.ao.uniforms, b = P.aoBlur.uniforms, [A, B] = this.ao;
        u.uL.value = this.lin.texture; u.uRay.value.set(tx, ty); u.uPx.value = A.height / (2 * ty); u.uN.value.set(S.ao[0], S.ao[1]);
        if (this.beyond) u.uUp.value.set(0, 0, 0, 1); else u.uUp.value.set(e[1], e[5], e[9], e[13]);
        this.fs(P.ao, A);
        b.uT.value = A.texture; b.uD.value.set(1 / A.width, 0); this.fs(P.aoBlur, B);
        b.uT.value = B.texture; b.uD.value.set(0, 1 / A.height); this.fs(P.aoBlur, A);
        K.uA.value = A.texture; on.x = 1;
      }
      if (S.air) {
        const u = P.air.uniforms, b = P.airBlur.uniforms, [A, B] = this.air;
        u.uL.value = this.lin.texture; u.uRay.value.set(tx, ty); u.uN.value = S.air; u.uHaze.value = this.beyond ? 0.55 : 1; u.uDust.value = U.uRoomN.value ? 44 : 0;
        this.fs(P.air, A);
        b.uT.value = A.texture; b.uP.value.set(1 / A.width, 1 / A.height); this.fs(P.airBlur, B);
        K.uV.value = B.texture; on.y = 1;
      }
      const L = this.lens;
      if (S.dof && L.near + L.far > 0.02) {
        if (!this.blur.length) for (let i = 0; i < 2; i++) this.blur.push(new T.WebGLRenderTarget(this.lin.width, this.lin.height, HALF));
        const [A, B] = this.blur;
        P.prep.uniforms.uT.value = this.hdr.texture; P.prep.uniforms.uL.value = this.lin.texture; P.prep.uniforms.uLens.value.set(L.focus, L.near, L.far); P.prep.uniforms.uA.value = K.uA.value; P.prep.uniforms.uK.value = on.x; this.fs(P.prep, A);
        P.gather.uniforms.uT.value = A.texture; this.fs(P.gather, B);
        K.uD.value = B.texture; K.uLens.value.set(L.focus, L.near, L.far); on.z = 1;
      }
    }
    K.uT.value = this.hdr.texture; this.fs(P.compose, this.lit!);
    // the frames so far and this one, put together
    const Q = P.resolve.uniforms, last = this.old, near = this.from.distanceToSquared(C.position) < 9 && this.ahead.x * e[8] + this.ahead.y * e[9] + this.ahead.z * e[10] > 0.6;
    Q.uT.value = this.lit!.texture; Q.uZ.value = this.hdr.depthTexture; Q.uJ.value.set(jx, jy); Q.uNF.value.set(C.near, C.far); Q.uRay.value.set(tx, ty); Q.uCam.value.setFromMatrix4(C.matrixWorld); Q.uKeep.value = near ? this.keep : 0;
    Q.uTo.value.copy(this.to).multiply(this.inv.makeTranslation(C.position.x - this.from.x, C.position.y - this.from.y, C.position.z - this.from.z));
    this.old = this.now; this.now = last; Q.uH.value = this.old.texture; this.fs(S.quick ? P.swift : P.resolve, this.now); this.keep = 1;
    this.from.copy(C.position); this.ahead.set(e[8], e[9], e[10]); this.to.multiplyMatrices(C.projectionMatrix, this.inv.copy(C.matrixWorld).setPosition(0, 0, 0).invert());
    let src: T.WebGLRenderTarget = this.now;
    for (let i = 0; i < this.chain.length; i++) {
      const c = this.chain[i], u = P.down.uniforms;
      u.uT.value = src.texture;
      u.uP.value.set(0.5 / c.width, 0.5 / c.height).multiplyScalar(i ? 1 : 0.75);
      u.uFirst.value = i ? 0 : 1; u.uBar.value = this.band ? this.band + 2 / this.now.height : 0;
      this.fs(P.down, c, true);
      src = c;
    }
    for (let i = this.chain.length - 1; i > 0; i--) {
      const s = this.chain[i], u = P.up.uniforms;
      u.uT.value = s.texture;
      u.uP.value.set(1 / s.width, 1 / s.height);
      u.uK.value = 1.15;
      this.fs(P.up, this.chain[i - 1], true);
    }
    const N = P.meter.uniforms; N.uBar.value = this.band ? this.band + 2 / this.now.height : 0; N.uT.value = this.now.texture; N.uWas.value = this.eye[0].texture; N.uK.value = near && this.felt ? 1 - Math.exp(-dt * 2.2) : 1; this.fs(P.meter, this.eye[1], true); this.eye.reverse(); this.felt = true;
    F.uEye.value = this.eye[0].texture; F.uT.value = this.now.texture;
    F.uB.value = this.chain[0].texture;
    F.uExp.value = g.exposure * this.iris; F.uHurt.value = g.hurt; F.uFade.value = g.fade; F.uSat.value = g.saturation; F.uShade.value = g.shade; F.uFocusK.value = g.focus;
    F.uSharp.value = 0.24 + 0.36 * Math.min(1, Math.max(0, (this.cssH * Math.min(devicePixelRatio, 1.5)) / this.gl.domElement.height - 1) * 1.2); // a picture that will be stretched starts out crisper
    F.uFringe.value = S.dof > 1 ? 0.0045 + g.hurt * 0.012 : g.hurt * 0.012;
    this.fs(P.finish, null);
    // what this frame saw serves the next one: reflections on water and smoke that meets walls
    if (this.lin) {
      if (this.past) { P.copy.uniforms.uT.value = this.now.texture; this.fs(P.copy, this.past); }
      U.uPastOn.value = 1;
    }
    U.uPastVP.value.multiplyMatrices(C.projectionMatrix, this.inv.copy(C.matrixWorld).invert()); U.uPastLens.value.multiplyMatrices(U.uLens.value, this.inv.copy(C.matrixWorld).setPosition(0, 0, 0).invert());

    this.frameMs += (Math.min(100, dt * 1000) - this.frameMs) * 0.05;
    this.clock.stop(); this.adapt(dt);
  }

  /** How long the graphics card takes over each picture. */ readonly clock: Clock;
  private cut: Cut; private since = 0; /** The one that is not in use, of play and of conversation. */ private other: Cut | null = null; private still = false;
  /** While people talk fewer pictures a second will do, each with more in it. */
  set staged(on: boolean) {
    if (on === this.still) return; this.still = on; const c = this.cut; this.cut = this.other ?? c; this.other = c; this.thin(); this.clock.reset(); this.settle = 0.4;
    if (c.lines !== this.cut.lines) this.resize(this.cssW, this.cssH); else this.targets();
  }
  /** Points along each side drawn for each one shown. */ get scale() { return this.cut.scale; }
  /** Frames come slowly although there is nothing left to save on points, or saving them would not help. */
  get strained() { const ms = this.clock.ms; return !this.still && this.frameMs > 23 && ((ms > 0 && ms < this.spec.room * 0.8) || trim(this.cut, 1e3, this.spec) === this.cut); }
  /** The graphics card has so much to spare that a better quality would fit. */
  get rested() { const c = this.cut, S = this.spec, ms = this.clock.ms; return ms > 0 && ms < S.room * 0.5 && this.frameMs < 18 && c.scale >= S.maxScale && c.wealth >= 1 && c.lines >= 1; }
  /** Trades points of the picture for time, going by what the graphics card says it takes or, if it does not say, by how often frames come: a slow processor is no reason to blur. */
  private adapt(dt: number) {
    if (dt > 0.25) return; this.acc += dt; this.frames++; this.settle -= dt; const S = this.spec, C = this.clock; let ms = 0;
    if (C.tells) ms = C.ms; if (!ms && this.acc > (C.tells ? 2.5 : 1.1)) { // it may fall silent, too
      const f = (this.acc / this.frames) * 1000; ms = f > 22 ? (S.room * f) / 17 : f < 17.4 ? S.room * 0.6 : S.room; }
    if (!ms) return; this.acc = this.frames = 0; if (this.settle > 0) return;
    const c = this.cut, n = trim(c, ms, this.still ? { ...S, room: S.room * (S.plain ? 1.5 : 1.3), enough: c.wealth } : S); if (n === c || (Math.abs(n.scale - c.scale) < 0.012 && n.lines === c.lines && n.wealth === c.wealth)) { if (this.since++ === 40 && !this.still) keep(this.tier, c); return; }
    this.since = 0; this.settle = n.scale * n.lines * n.wealth > c.scale * c.lines * c.wealth + 0.005 ? (this.still ? 1 : 2.2) : 0.25; this.cut = n; if (n.wealth !== c.wealth) this.thin(); if (n.lines !== c.lines) this.resize(this.cssW, this.cssH); else if (n.scale !== c.scale) this.targets(); C.reset();
  }

  dispose() { this.release(); this.gl.dispose(); }
  /** Frees the targets; the renderer and its compiled shaders live on. */
  release() {
    this.free(); this.now.dispose(); this.old.dispose();
    this.visRT.dispose();
    this.drop(this.spare); for (const s of this.sh) { this.drop(s.rt); this.drop(s.kept); }
  }
}
