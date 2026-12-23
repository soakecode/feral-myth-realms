import * as T from 'three';
import type { Solids } from '../world/solids.js';
import { rng } from '../world/gen.js';
import { depthMaterial, material, U } from './glsl.js';
import type { View } from './view.js';

/** Texture layers. */
export const M = { rock: 2, dirt: 3, stone: 4, cobble: 5, bark: 6, wood: 7, tile: 8, plaster: 9, thatch: 10, cloth: 12, iron: 13, banner: 14, glow: 15 } as const;
const SCALE: Record<number, number> = { 2: 3.2, 3: 2, 4: 2.5, 5: 2, 6: 1.1, 7: 1.5, 8: 2.1, 9: 3, 10: 1.9, 12: 1.4, 13: 1, 14: 1.4, 15: 1 };
type V = [number, number, number];
export type TintIn = number | [number, number, number];
export interface Fire { x: number; y: number; z: number; s: number }
export interface BoxOpt { t?: TintIn; solid?: boolean; rot?: number; ao?: number; thin?: boolean; along?: boolean }

/** Assembles real-size carpentry and masonry into one mesh, registering collisions as it goes. */
export class Builder {
  private readonly p: number[] = []; private readonly n: number[] = []; private readonly u: number[] = []; private readonly c: number[] = []; private readonly l: number[] = []; private readonly e: number[] = []; private readonly i: number[] = [];
  readonly fires: Fire[] = [];
  readonly r: () => number;
  private f = { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0 };
  constructor(readonly solids: Solids | null, x: number, y: number, z: number, yaw = 0, readonly group = 0, seed = 1) { this.f = { x, y, z, c: Math.cos(yaw), s: Math.sin(yaw), yaw }; this.r = rng(seed * 7919 + 13); }

  /** Work inside a child frame. */
  in(x: number, y: number, z: number, yaw: number, fn: () => void) {
    const o = this.f, w = this.w([x, y, z]), a = o.yaw + yaw; this.f = { x: w[0], y: w[1], z: w[2], c: Math.cos(a), s: Math.sin(a), yaw: a }; fn(); this.f = o;
  }
  w(v: V): V { const f = this.f; return [f.x + v[0] * f.c + v[2] * f.s, f.y + v[1], f.z - v[0] * f.s + v[2] * f.c]; }
  /** Terrain height under a local point, relative to the frame. */
  ground(x: number, z: number) { const w = this.w([x, 0, z]); return this.solids ? this.solids.ground.y(w[0], w[2]) - this.f.y : 0; }
  private rgb(t: TintIn): V { return typeof t === 'number' ? [t, t, t] : t; }

  /** `edge` names the sides that end in a corner of the piece: all of them, only the two across it, or none. */
  quad(a: V, b: V, c: V, d: V, nrm: V, layer: number, tint: TintIn = 1, uv?: number[], ao: number[] = [1, 1, 1, 1], edge: 'all' | 'ends' | 'none' = 'all') {
    const o = this.p.length / 3, k = 1 / SCALE[layer], j = 0.94 + this.r() * 0.12, t = this.rgb(tint), f = this.f, N = [nrm[0] * f.c + nrm[2] * f.s, nrm[1], -nrm[0] * f.s + nrm[2] * f.c], q = [a, b, c, d].map((v) => this.w(v));
    q.forEach((v, m) => { this.p.push(...v); this.n.push(N[0] * 127, N[1] * 127, N[2] * 127, 0); this.u.push((uv ? uv[m * 2] : 0) * k, (uv ? uv[m * 2 + 1] : 0) * k); this.c.push(...t.map((x) => Math.min(255, x * j * 127)), ao[m] * 255); this.l.push(layer, 0, edge === 'all' ? (m === 1 || m === 2 ? 255 : 0) : 128, edge === 'none' ? 128 : m > 1 ? 255 : 0); });
    // how far apart the sides are, in millimetres, so that a worn edge is as wide on a crate as on a tower
    const span = (v: V, w: V, x: V, y: V) => Math.min(65000, Math.max(Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]), Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])) * 1000), S = span(a, b, c, d), R = span(b, c, d, a); for (let m = 0; m < 4; m++) this.e.push(S, R);
    const e = [0, 1, 2].map((m) => q[1][m] - q[0][m]), g = [0, 1, 2].map((m) => q[2][m] - q[0][m]), cr = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], front = cr[0] * N[0] + cr[1] * N[1] + cr[2] * N[2] >= 0;
    if (front) this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else this.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  solid(x: number, y: number, z: number, w: number, h: number, d: number, rot = 0, round = false, thin = false) {
    if (!this.solids) return; const p = this.w([x, y, z]), a = this.f.yaw + rot;
    this.solids.add({ x: p[0], z: p[2], hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), y0: p[1], y1: p[1] + h, round, group: this.group, thin });
  }
  /** Box resting on `y`. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, layer: number, o: BoxOpt = {}) {
    if (o.solid) this.solid(x, y, z, w, h, d, o.rot ?? 0, false, o.thin);
    const draw = () => {
      const W = w / 2, D = d / 2, t = o.t ?? 1, s = this.r() * 4, lo = o.ao ?? 1, A = [lo, lo, 1, 1], q = o.along; // `along` runs the grain down the long horizontal side
      const uv = (a: number, b: number) => (q ? [s, 0, s, a, s - b, a, s - b, 0] : [s, 0, s + a, 0, s + a, -b, s, -b]);
      this.quad([-W, 0, D], [W, 0, D], [W, h, D], [-W, h, D], [0, 0, 1], layer, t, uv(w, h), A);
      this.quad([W, 0, -D], [-W, 0, -D], [-W, h, -D], [W, h, -D], [0, 0, -1], layer, t, uv(w, h), A);
      this.quad([W, 0, D], [W, 0, -D], [W, h, -D], [W, h, D], [1, 0, 0], layer, t, uv(d, h), A);
      this.quad([-W, 0, -D], [-W, 0, D], [-W, h, D], [-W, h, -D], [-1, 0, 0], layer, t, uv(d, h), A);
      this.quad([-W, h, D], [W, h, D], [W, h, -D], [-W, h, -D], [0, 1, 0], layer, t, w > d === !q ? [s, 0, s + w, 0, s + w, d, s, d] : [0, s, 0, s + w, d, s + w, d, s]);
      if (y > 0.4) this.quad([-W, 0, -D], [W, 0, -D], [W, 0, D], [-W, 0, D], [0, -1, 0], layer, t, [s, 0, s + w, 0, s + w, d, s, d], [0.5, 0.5, 0.5, 0.5]);
    };
    this.in(x, y, z, o.rot ?? 0, draw);
  }
  /** Tapered drum, optionally capped. */
  drum(x: number, y: number, z: number, r0: number, r1: number, h: number, seg: number, layer: number, o: BoxOpt & { cap?: boolean } = {}) {
    if (o.solid) this.solid(x, y, z, Math.max(r0, r1) * 2, h, 0, 0, true);
    const s = this.r() * 5, sl = (r0 - r1) / h, nl = Math.hypot(1, sl), circ = Math.max(1, Math.round((Math.PI * 2 * Math.max(r0, r1)) / SCALE[layer])) * SCALE[layer], lo = o.ao ?? 1;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, b = ((k + 1) / seg) * Math.PI * 2, m = (a + b) / 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), o0 = this.n.length;
      this.quad([x + ca * r0, y, z + sa * r0], [x + cb * r0, y, z + sb * r0], [x + cb * r1, y + h, z + sb * r1], [x + ca * r1, y + h, z + sa * r1], [Math.cos(m) / nl, sl / nl, Math.sin(m) / nl], layer, o.t ?? 1, [s + (k / seg) * circ, 0, s + ((k + 1) / seg) * circ, 0, s + ((k + 1) / seg) * circ, -h * nl, s + (k / seg) * circ, -h * nl], [lo, lo, 1, 1], seg > 5 ? 'ends' : 'all');
      if (seg > 5) { const f = this.f; [a, b, b, a].forEach((g, q) => { const nx = Math.cos(g) / nl, nz = Math.sin(g) / nl; this.n[o0 + q * 4] = (nx * f.c + nz * f.s) * 127; this.n[o0 + q * 4 + 2] = (-nx * f.s + nz * f.c) * 127; }); }
      if (o.cap !== false && r1 > 0.02) this.quad([x, y + h, z], [x + ca * r1, y + h, z + sa * r1], [x + cb * r1, y + h, z + sb * r1], [x, y + h, z], [0, 1, 0], layer, o.t ?? 1, [0, 0, ca * r1, sa * r1, cb * r1, sb * r1, 0, 0], undefined, 'none');
    }
  }
  /** Square timber between two points. */
  beam(a: V, b: V, th: number, layer: number = M.wood, t: TintIn = 1, th2 = th) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...(d as V)) || 1, D = d.map((v) => v / L) as V, up: V = Math.abs(D[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
    const cr = (p: V, q: V): V => { const v: V = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
    const X = cr(up, D), Y = cr(D, X), s = this.r() * 3, P = (e: V, i: number, j: number): V => [0, 1, 2].map((k) => e[k] + (X[k] * i * th) / 2 + (Y[k] * j * th2) / 2) as V;
    for (const [i, j, ni, nj, w] of [[1, 0, 0, 1, th2], [-1, 0, 0, 1, th2], [0, 1, 1, 0, th], [0, -1, 1, 0, th]] as const) this.quad(P(a, i - ni, j - nj), P(a, i + ni, j + nj), P(b, i + ni, j + nj), P(b, i - ni, j - nj), [0, 1, 2].map((k) => X[k] * i + Y[k] * j) as V, layer, t, [s, 0, s + w, 0, s + w, L, s, L]);
    for (const [e, q] of [[a, -1], [b, 1]] as const) this.quad(P(e, -1, -1), P(e, 1, -1), P(e, 1, 1), P(e, -1, 1), D.map((v) => v * q) as V, layer, t, [0, 0, th, 0, th, th2, 0, th2]);
  }
  /** Pitched roof over a w × d plan, ridge along X. `y` is the eaves height. */
  gable(w: number, d: number, y: number, rise: number, layer: number, wall: number, o: { over?: number; t?: TintIn; wt?: TintIn; ends?: boolean } = {}) {
    const ov = o.over ?? 0.5, W = w / 2 + ov * 0.8, D = d / 2, sl = rise / D, y0 = y - ov * sl, Z = D + ov, th = layer === M.thatch ? 0.34 : 0.16, len = Math.hypot(Z, rise + ov * sl), nl = Math.hypot(1, sl), t = o.t ?? 1;
    for (const s of [1, -1]) {
      const nn: V = [0, 1 / nl, (sl / nl) * s];
      this.quad([-W, y0 + th, Z * s], [W, y0 + th, Z * s], [W, y + rise + th, 0], [-W, y + rise + th, 0], nn, layer, t, [0, 0, w + ov * 2, 0, w + ov * 2, -len, 0, -len]);
      this.quad([-W, y0, Z * s], [W, y0, Z * s], [W, y + rise, 0], [-W, y + rise, 0], [0, -1 / nl, (-sl / nl) * s], M.wood, 0.5, [0, 0, 0, w, len, w, len, 0], [0.4, 0.4, 0.4, 0.4]);
      this.quad([-W, y0, Z * s], [W, y0, Z * s], [W, y0 + th, Z * s], [-W, y0 + th, Z * s], [0, 0, s], layer === M.thatch ? layer : M.wood, 0.7, [0, 0, w, 0, w, th, 0, th]);
      for (const e of [1, -1]) {
        this.quad([W * e, y0, Z * s], [W * e, y0 + th, Z * s], [W * e, y + rise + th, 0], [W * e, y + rise, 0], [e, 0, 0], layer === M.thatch ? layer : M.wood, 0.7, [0, 0, th, 0, th, len, 0, len]);
        if (o.ends !== false) this.quad([(w / 2) * e, y, 0], [(w / 2) * e, y, D * s], [(w / 2) * e, y + rise, 0], [(w / 2) * e, y + rise, 0], [e, 0, 0], wall, o.wt ?? 1, [0, -y, D, -y, 0, -y - rise, 0, -y - rise]);
      }
    }
    if (layer !== M.thatch) this.beam([-W, y + rise + th, 0], [W, y + rise + th, 0], 0.22, M.wood, 0.7);
  }
  /** Four-sided roof. */
  hip(w: number, d: number, y: number, rise: number, layer: number, over = 0.4, t: TintIn = 1) {
    const W = w / 2 + over, D = d / 2 + over, r = Math.max(0, W - D);
    for (const s of [1, -1]) {
      const l1 = Math.hypot(D, rise), l2 = Math.hypot(W - r, rise);
      this.quad([-W, y, D * s], [W, y, D * s], [r, y + rise, 0], [-r, y + rise, 0], [0, D / l1, (rise / l1) * s], layer, t, [-W, 0, W, 0, r, -l1, -r, -l1]);
      this.quad([W * s, y, -D], [W * s, y, D], [r * s, y + rise, 0], [r * s, y + rise, 0], [(rise / l2) * s, (W - r) / l2, 0], layer, t, [-D, 0, D, 0, 0, -l2, 0, -l2]);
    }
    this.quad([-W, y, -D], [W, y, -D], [W, y, D], [-W, y, D], [0, -1, 0], M.wood, 0.5, [0, 0, 0, w, d, w, d, 0], [0.4, 0.4, 0.4, 0.4]);
  }
  /** Hanging cloth in the owner's colour. */
  flag(x: number, y: number, z: number, w: number, h: number, nz = 1, layer: number = M.banner) {
    const seg = 5; for (let k = 0; k < seg; k++) { const a = y - (k / seg) * h, b = y - ((k + 1) / seg) * h, tip = k === seg - 1 && layer === M.banner ? 0.5 : 1; this.quad([x - w / 2, a, z], [x + w / 2, a, z], [x + (w / 2) * tip, b, z], [x - (w / 2) * tip, b, z], [0, 0, nz], layer, 1, [0, (k / seg) * h, w, (k / seg) * h, w, ((k + 1) / seg) * h, 0, ((k + 1) / seg) * h]); const o = this.l.length - 16; for (const [m, v] of [[0, k], [1, k], [2, k + 1], [3, k + 1]]) this.l[o + m * 4 + 1] = (v / seg) * 255; }
  }
  fire(x: number, y: number, z: number, s: number) { const w = this.w([x, y, z]); this.fires.push({ x: w[0], y: w[1], z: w[2], s }); }
  get tris() { return this.i.length / 3; }

  mesh(view: View, owner: { value: T.Vector3 }, uniq?: Record<string, T.IUniform>): T.Mesh {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('aNor', new T.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aCol', new T.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aLay', new T.BufferAttribute(new Uint8Array(this.l), 4)); g.setAttribute('aSpan', new T.BufferAttribute(new Uint16Array(this.e), 2)); g.setIndex(this.i); g.computeBoundingSphere();
    const uni = { uAlb: U.uAlb, uNrm: U.uNrm, uOwner: owner, uDay: DAY, ...uniq }, defines: Record<string, number> = uniq?.uGrow ? { GROW: 1 } : {};
    const m = new T.Mesh(g, material({ vert: VERT, frag: FRAG, uniforms: uni, defines, side: T.DoubleSide }));
    m.renderOrder = 6; view.cast(m, depthMaterial({ vert: VERT, uniforms: uni, side: T.DoubleSide, defines, frag: '#ifdef GROW\nin vec3 vP;uniform vec2 uGrow;\n#endif\nvoid main(){\n#ifdef GROW\nif(vP.y>uGrow.x+uGrow.y)discard;\n#endif\n}' })); view.scene.add(m);
    return m;
  }
}
/** 1 in daylight, 0 at night: drives lit windows. */
export const DAY = { value: 1 };

const VERT = /* glsl */ `in vec4 aNor;in vec4 aCol;in vec4 aLay;in vec2 aSpan;out vec3 vP;out vec3 vN;out vec2 vUv;out vec4 vC;flat out float vL;out vec2 vQ;flat out vec2 vS;
void main(){vec3 p=position;float s=aLay.y/255.;if(s>0.)p+=vec3(uWind.x,0.,uWind.y)*s*(.22*sin(uTime*1.7+p.x*.6+p.y*1.3)+.1*sin(uTime*3.9+p.z*2.)+.14);vP=p;vN=aNor.xyz;vUv=uv;vC=aCol;vL=aLay.x;vQ=aLay.zw/255.;vS=aSpan*.001;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const FRAG = /* glsl */ `in vec3 vP;in vec3 vN;in vec2 vUv;in vec4 vC;flat in float vL;in vec2 vQ;flat in vec2 vS;uniform sampler2DArray uAlb,uNrm;uniform vec3 uOwner;uniform float uDay;
#ifdef GROW
uniform vec2 uGrow;
#endif
void main(){
  #ifdef GROW
  if(vP.y>uGrow.x+uGrow.y)discard;
  #endif
  int L=int(vL+.5);vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
  float lay=L==13?2.:L==14?12.:L==15?9.:vL;
  vec3 gu,gv;tangents(n,vP,vUv,gu,gv);vec2 uv=vUv;float far=distance(vP,cameraPosition);
  #if RELIEF>0
  vec2 ux=dFdx(vUv),uy=dFdy(vUv);
  if((L==4||L==5)&&far<15.){ // walk the ray into the wall until it meets a stone
    vec3 v=(vP-cameraPosition)/far;float nv=max(-dot(n,v),.14),st=1./float(RELIEF),y=1.,h=0.,b=0.;
    vec3 into=(v+n*nv)*(L==4?.05:.035)*smoothstep(15.,9.,far)/nv;vec2 q=vec2(dot(gu,into),dot(gv,into))*st;
    for(int i=0;i<RELIEF;i++){h=textureGrad(uAlb,vec3(uv,lay),ux,uy).a;if(h>=y)break;b=h;uv+=q;y-=st;}
    float over=max(h-y,0.);uv-=q*(over/max(over+y+st-b,1e-4));
  }
  vec4 t=textureGrad(uAlb,vec3(uv,lay),ux,uy),m=textureGrad(uNrm,vec3(uv,lay),ux,uy);
  #else
  vec4 t=texture(uAlb,vec3(uv,lay)),m=texture(uNrm,vec3(uv,lay));
  #endif
  vec3 c=t.rgb*t.rgb*vC.rgb*vC.rgb*4.;m.xy=m.xy*2.-1.;
  float gh=vP.y-groundH(vP.xz),nz=texture(uNoise,vP.xz*.11+vP.y*.07).r,ns=texture(uNoise,vec2((vP.x+vP.z)*.23,vP.y*.018)).g;
  // hand-cut pieces: corners are rounded off and rub down to bare material
  float bw=L==7?.016:L==4?.05:L==13?.008:0.,worn=0.;vec3 bev=vec3(0.);
  vec3 gs,gt;tangents(n,vP,vQ*vS,gs,gt);
  if(bw>0.&&far<60.){
    vec2 a=vQ*vS,b=(1.-vQ)*vS,k=1.-smoothstep(vec2(0.),vec2(bw),min(a,b)+(t.a-.5)*bw*.9),s=mix(vec2(1.),vec2(-1.),step(a,b));
    k*=L==4?smoothstep(26.,10.,far)*.7:smoothstep(60.,30.,far); // walls are built in lengths: from afar they read as one
    bev=(gs*s.x*k.x+gt*s.y*k.y)*.85;worn=max(k.x,k.y)*smoothstep(.25,.75,t.a*.6+ns*.7);
  }
  vec3 p=normalize(n+bev+(normalize(gu+1e-7)*m.x+normalize(gv+1e-7)*m.y)*(L==4||L==5?1.35:1.));
  float ao=vC.a*mix(.45,1.,smoothstep(-.15,1.1,gh))*m.w,rough=m.z+(nz-.5)*.2-worn*.12,metal=0.,tr=0.;
  if(L==7)c=mix(c,c*1.55+vec3(.035,.026,.015),worn*.7);
  if(L==4||L==5||L==9||L==2){ // rain streaks, moss at the foot and on ledges
    c*=mix(.62,1.12,smoothstep(.3,.68,ns*.6+nz*.4));
    float moss=smoothstep(.62,.8,nz+.32*smoothstep(1.6,.0,gh)+.3*max(n.y,0.)-.12);c=mix(c,vec3(.055,.075,.022)*(.5+t.a),moss*.75);
  }
  if(L==4)c=mix(c,c*1.4+.012,worn*.6)*vec3(1.18,1.13,1.02);
  if(L==8){float mo=smoothstep(.55,.75,nz);c=mix(c*1.25,vec3(.05,.065,.02)*(.4+t.a),mo*.6);}
  if(L==13){c=mix(vec3(.16,.16,.17)*(.6+.8*t.a),vec3(.46,.44,.42),worn*.8);c=mix(c,vec3(.12,.05,.022),smoothstep(.56,.78,nz)*.55);metal=mix(.9,.35,smoothstep(.56,.78,nz)*.55);rough=.5+(nz-.5)*.3-worn*.16;}
  if(L==12||L==14){tr=.55;if(L==14){c=uOwner*(.45+.7*t.a);float e=vUv.y*1.4;}}
  if(L==15){float on=(1.-uDay)*step(.32,fract(dot(floor(vC.rgb*255.+.5),vec3(.37,.71,.13))));vec3 g=mix(vec3(.02,.026,.034),vec3(1.9,.86,.24),on);outColor=vec4(applyFog(on>0.?g:light(vec3(.02,.025,.03),p,vP,.12,0.,1.,0.,shadowAt(vP,n)),vP),1.);return;}
  vec3 o=light(c,p,vP,clamp(rough,.2,1.),metal,ao,tr,shadowAt(vP,n));
  #ifdef GROW
  o+=vec3(2.6,1.3,.35)*smoothstep(.35,.0,uGrow.x+uGrow.y-vP.y)*step(uGrow.y,uGrow.x+1e3)*step(.001,1.-step(60.,uGrow.y));
  #endif
  outColor=vec4(applyFog(o,vP),1.);
}`;
