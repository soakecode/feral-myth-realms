import * as T from 'three';
import { Builder, M, type Fire } from '../gfx/build.js';
import { material } from '../gfx/glsl.js';
import type { Ring } from '../gfx/fx.js';
import type { Cost } from './defs.js';
import type { Game } from './game.js';
import { angle, clamp, type Unit } from './unit.js';
import type { Zone } from './war.js';
import { len, len3 } from '../world/metric.js';

export type PieceId = 'wall' | 'gate' | 'barricade' | 'spikes' | 'brazier' | 'ballista' | 'platform' | 'ramp';
export interface PieceDef { name: string; text: string; cost: Cost; hp: number; /** width, height, depth in metres */ size: [number, number, number]; /** svg path, 24x24, stroke only */ icon: string }
export const PIECES: Record<PieceId, PieceDef> = {
  wall: { name: 'Empalizada', text: 'Troncos afilados que cierran el paso.', cost: { gold: 0, wood: 14, iron: 0 }, hp: 420, size: [4, 3.2, 0.5], icon: 'M4 21V7l2.5-3L9 7v14M9 7l3-3 3 3v14M15 7l2.5-3L20 7v14M3 16h18M3 11h18' },
  gate: { name: 'Portón', text: 'Se abre a los tuyos y se cierra ante el enemigo.', cost: { gold: 0, wood: 24, iron: 6 }, hp: 520, size: [4, 3.2, 0.5], icon: 'M3 21V4M21 21V4M3 5h18M6 21V9h12v12M12 9v12M9 15h.5M14.5 15h.5' },
  barricade: { name: 'Barricada', text: 'Estacas y sacos. Dispara por encima o sáltala.', cost: { gold: 0, wood: 8, iron: 0 }, hp: 200, size: [2.4, 1.15, 0.8], icon: 'M4 20L12 6M12 20L4 6M12 20l8-14M20 20L12 6M2 13h20' },
  spikes: { name: 'Estacas', text: 'Estacas afiladas. Frenan y hieren a quien las pisa.', cost: { gold: 0, wood: 8, iron: 6 }, hp: 160, size: [3, 0.4, 2], icon: 'M3 20h18M4 20l3-10 3 10M10 20l3-13 3 13M16 20l2.5-9L21 20' },
  brazier: { name: 'Brasero', text: 'Quema a los enemigos cercanos. En la calma, cura a los tuyos.', cost: { gold: 12, wood: 8, iron: 0 }, hp: 150, size: [1, 1.4, 1], icon: 'M6 11h12l-2 5H8zM10 16l-2 5M14 16l2 5M12 3c3 3 3 5 0 7-3-2-3-4 0-7z' },
  ballista: { name: 'Ballesta', text: 'Dispara sola a los enemigos que ve.', cost: { gold: 30, wood: 24, iron: 18 }, hp: 240, size: [1.6, 1.7, 1.6], icon: 'M4 9c4-5 12-5 16 0M4 9l8 5 8-5M12 3v14M8 21l4-6 4 6' },
  platform: { name: 'Tarima', text: 'Suelo de madera en alto para disparar desde arriba.', cost: { gold: 0, wood: 22, iron: 0 }, hp: 320, size: [4, 2.8, 4], icon: 'M3 8h18M3 11h18M5 11v10M19 11v10M5 16l4-5M19 16l-4-5' },
  ramp: { name: 'Rampa', text: 'Sube hasta la altura de una tarima.', cost: { gold: 0, wood: 14, iron: 0 }, hp: 260, size: [2, 2.8, 4], icon: 'M3 20L20 7v13zM8 20v-4M13 20v-8' },
};

export interface Piece {
  id: PieceId; x: number; y: number; z: number; yaw: number; hp: number; max: number;
  /** cos and sin of yaw. */ readonly c: number; readonly s: number; readonly zone: Zone; readonly group: number;
  /** meshes[0] is the body; a gate adds shut and open leaves, a ballista its head. */ readonly meshes: T.Mesh[]; readonly grow: { value: T.Vector2 }; fires: Fire[];
  /** 0 while rising, 1 when done. */ t: number; hurtT: number; cool: number; scan: number; open: boolean; target: Unit | null; head: Head | null;
  readonly bar: { x: number; y: number; z: number; w: number; v: number; g: number; c: [number, number, number]; a: number };
}
/** Ballista head turned on the CPU: the building shader draws world-space vertices. */
interface Head { yaw: number; drawn: number; readonly pos: Float32Array; readonly nor: Int8Array }
export type WorksSave = Array<[PieceId, number, number, number, number, number]>; // id, x, y, z, yaw, hp

const MAX_PER_ZONE = 28, FIRST_GROUP = 20000, RISE = 1.5, DECK = 2.8, QUARTER = Math.PI / 2, STEP = Math.PI / 12;
const wallKind = (id: PieceId) => id === 'wall' || id === 'gate' || id === 'barricade';
const r2 = (v: number) => Math.round(v * 100) / 100;

// ---- models ----------------------------------------------------------------------------------
/** Sharpened upright log. */
function stake(b: Builder, x: number, z: number, h: number, r: number) {
  const t = 0.8 + b.r() * 0.35; b.drum(x, -0.6, z, r, r, h + 0.6, 6, M.bark, { t, cap: false }); b.drum(x, h, z, r, 0.015, 0.36, 6, M.wood, { t: 1.5 * t, cap: false });
}
function wall(b: Builder) {
  b.solid(0, -0.6, 0, 4, 3.8, 0.46);
  for (let k = 0; k < 12; k++) stake(b, -1.833 + k * 0.3333, 0, 2.72 + b.r() * 0.3, 0.16 + b.r() * 0.015);
  for (const y of [0.7, 2.15]) b.box(0, y, -0.19, 3.96, 0.18, 0.12, M.wood, { t: 0.7, along: true });
}
function gatePosts(b: Builder) {
  for (const s of [-1, 1]) { b.solid(s * 1.82, -0.6, 0, 0.36, 3.8, 0.46); stake(b, s * 1.82, 0, 3.05, 0.2); b.beam([s * 1.82, 0.1, -0.9], [s * 1.82, 1.7, -0.12], 0.14, M.wood, 0.7); }
  b.box(0, 2.86, 0, 4, 0.24, 0.34, M.wood, { t: 0.65, along: true });
}
/** Both leaves, shut across the opening or swung back against the posts. */
function gateDoor(b: Builder, open: boolean) {
  for (const s of [-1, 1]) b.in(s * 1.62, 0, 0, open ? s * QUARTER : 0, () => {
    const mid = -s * 0.81; for (let k = 0; k < 4; k++) b.box(-s * (0.21 + k * 0.4), 0.06, 0, 0.385, 2.68 + b.r() * 0.08, 0.14, M.wood, { t: 0.68 + b.r() * 0.2 });
    for (const y of [0.45, 2.2]) for (const f of [-0.085, 0.085]) b.box(mid, y, f, 1.58, 0.13, 0.04, M.iron);
    for (const f of [-0.09, 0.09]) { b.beam([mid - 0.7, 0.62, f], [mid + 0.7, 2.14, f], 0.09, M.wood, 0.55); b.box(-s * 1.45, 1.3, f, 0.09, 0.2, 0.05, M.iron); }
  });
}
function barricade(b: Builder) {
  b.solid(0, -0.5, 0, 2.4, 1.65, 0.7);
  for (let k = 0; k < 4; k++) { const x = -0.93 + k * 0.62; for (const s of [-1, 1]) b.beam([x + s * 0.04, -0.15, -0.34 * s], [x + s * 0.04, 1.12, 0.3 * s], 0.11, M.wood, 0.7 + b.r() * 0.3); }
  b.beam([-1.2, 0.66, 0], [1.2, 0.66, 0], 0.14, M.bark);
  for (let row = 0; row < 2; row++) for (let k = 0; k < 4 - row; k++) b.box(-0.87 + k * 0.58 + row * 0.29, row * 0.25, 0.3 - row * 0.05, 0.56, 0.27, 0.34, M.cloth, { rot: (b.r() - 0.5) * 0.25, t: 0.75 + b.r() * 0.2 });
}
function spikes(b: Builder) {
  for (const z of [-0.75, 0, 0.75]) b.box(0, -0.12, z, 3, 0.17, 0.22, M.wood, { t: 0.45, along: true });
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) {
    const x = -1.32 + i * 0.44 + (b.r() - 0.5) * 0.12, z = -0.78 + j * 0.52 + (b.r() - 0.5) * 0.12, lx = (b.r() - 0.5) * 0.14, lz = (b.r() - 0.5) * 0.14;
    b.beam([x, -0.05, z], [x + lx, 0.26, z + lz], 0.075, M.wood, 0.7); b.drum(x + lx, 0.24, z + lz, 0.048, 0.004, 0.18, 4, M.iron, { t: 1.3, cap: false });
  }
}
function brazier(b: Builder) {
  b.solid(0, -0.3, 0, 0.84, 1.65, 0.84, 0, true);
  b.drum(0, -0.3, 0, 0.46, 0.36, 0.62, 8, M.stone); b.drum(0, 0.32, 0, 0.11, 0.08, 0.6, 6, M.iron); b.drum(0, 0.9, 0, 0.2, 0.46, 0.34, 10, M.iron, { cap: false }); b.drum(0, 1.2, 0, 0.47, 0.47, 0.07, 10, M.iron, { cap: false });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.beam([Math.cos(a) * 0.45, 1.18, Math.sin(a) * 0.45], [Math.cos(a) * 0.55, 1.45, Math.sin(a) * 0.55], 0.05, M.iron); }
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; b.beam([Math.cos(a) * 0.3, 1.02, Math.sin(a) * 0.3], [-Math.cos(a) * 0.1, 1.26, -Math.sin(a) * 0.1], 0.1, M.bark, 0.4); }
  b.fire(0, 1.14, 0, 0.75);
}
function ballistaBase(b: Builder) {
  b.solid(0, -0.3, 0, 0.9, 1.5, 0.9, 0, true);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; b.beam([Math.sin(a) * 0.75, -0.2, Math.cos(a) * 0.75], [Math.sin(a) * 0.1, 0.85, Math.cos(a) * 0.1], 0.14, M.wood, 0.75); }
  b.drum(0, -0.2, 0, 0.17, 0.13, 1.4, 8, M.bark); b.drum(0, 1.12, 0, 0.2, 0.2, 0.1, 8, M.iron);
}
function ballistaHead(b: Builder) {
  b.box(0, 1.22, 0.05, 0.22, 0.18, 1.5, M.wood, { t: 0.85 }); b.box(0, 1.2, 0.68, 0.34, 0.26, 0.2, M.iron);
  for (const s of [-1, 1]) {
    b.beam([s * 0.12, 1.33, 0.7], [s * 0.5, 1.33, 0.62], 0.12, M.wood, 0.7); b.beam([s * 0.5, 1.33, 0.62], [s * 0.82, 1.33, 0.32], 0.09, M.wood, 0.7); b.box(s * 0.82, 1.28, 0.32, 0.09, 0.1, 0.09, M.iron);
    b.beam([s * 0.82, 1.35, 0.32], [0, 1.43, -0.32], 0.02, M.iron, 1.6); b.beam([s * 0.09, 1.3, -0.62], [s * 0.27, 1.34, -0.82], 0.06, M.wood);
  }
  b.beam([0, 1.44, -0.32], [0, 1.44, 0.82], 0.05, M.wood, 1.2); b.drum(0, 1.4, 0.86, 0.06, 0.005, 0.2, 4, M.iron, { t: 1.4, cap: false });
}
function platform(b: Builder) {
  b.solid(0, DECK - 0.25, 0, 4, 0.25, 4);
  for (let k = 0; k < 10; k++) b.box(-1.8 + k * 0.4, DECK - 0.09, 0, 0.385, 0.09, 4, M.wood, { t: 0.75 + b.r() * 0.25 });
  for (const s of [-1, 1]) { b.box(0, DECK - 0.25, s * 1.85, 4, 0.17, 0.2, M.wood, { t: 0.6, along: true }); b.box(s * 1.85, DECK - 0.25, 0, 0.2, 0.17, 3.5, M.wood, { t: 0.6, along: true }); }
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    b.solid(i * 1.8, -1.2, j * 1.8, 0.3, DECK + 0.95, 0.3); b.box(i * 1.8, -1.2, j * 1.8, 0.28, DECK + 0.95, 0.28, M.bark, { t: 0.9 });
    b.beam([i * 1.8, 1.5, j * 1.8], [i * 0.7, DECK - 0.2, j * 1.8], 0.13, M.wood, 0.7); b.beam([i * 1.8, 1.5, j * 1.8], [i * 1.8, DECK - 0.2, j * 0.7], 0.13, M.wood, 0.7);
  }
}
function ramp(b: Builder) {
  // collision steps straddle the slope so feet never stray more than 0.2 m from the planks
  for (let k = 0; k < 7; k++) b.solid(0, -0.3, -2 + ((k + 0.5) * 4) / 7, 2, 0.3 + (k + 0.5) * 0.4, 4 / 7 + 0.01);
  const L = len(4, DECK), ny = 4 / L, nz = -DECK / L;
  b.quad([-1, 0.02, -2], [1, 0.02, -2], [1, DECK, 2], [-1, DECK, 2], [0, ny, nz], M.wood, 0.9, [0, 0, 0, 2, L, 2, L, 0]);
  for (let k = 1; k < 9; k++) { const z = -2 + k * 0.45, y = ((z + 2) / 4) * DECK; b.beam([-1, y + 0.03, z], [1, y + 0.03, z], 0.08, M.wood, 0.6); }
  for (const s of [-1, 1]) {
    b.beam([s * 0.92, -0.12, -2], [s * 0.92, DECK - 0.14, 2], 0.2, M.bark);
    for (const z of [0, 1.8]) b.box(s * 0.85, -0.5, z, 0.2, ((z + 2) / 4) * DECK + 0.4, 0.2, M.bark);
    b.beam([s * 0.85, 0, 0], [s * 0.85, 2.4, 1.8], 0.1, M.wood, 0.65);
  }
}
/** Body of each piece; moving parts are built on their own. */
const MODEL: Record<PieceId, (b: Builder) => void> = { wall, gate: gatePosts, barricade, spikes, brazier, ballista: ballistaBase, platform, ramp };
/** A piece complete, with what moves in it at rest. */
export function whole(id: PieceId): Builder { const b = new Builder(null, 0, 0, 0); MODEL[id](b); if (id === 'gate') gateDoor(b, false); if (id === 'ballista') ballistaHead(b); return b; }

// ---- footprints ------------------------------------------------------------------------------
/** Horizontal distance from a point to a w × d rectangle turned by (c, s). */
function rectDist(px: number, pz: number, x: number, z: number, c: number, s: number, hw: number, hd: number) {
  const dx = px - x, dz = pz - z; return len(Math.max(0, Math.abs(dx * c - dz * s) - hw), Math.max(0, Math.abs(dx * s + dz * c) - hd));
}
const distTo = (p: Piece, x: number, z: number) => rectDist(x, z, p.x, p.z, p.c, p.s, PIECES[p.id].size[0] / 2, PIECES[p.id].size[2] / 2);
/** True when two rectangles sink into each other by more than a corner joint. */
function crosses(ax: number, az: number, ac: number, as: number, aw: number, ad: number, bx: number, bz: number, bc: number, bs: number, bw: number, bd: number) {
  const dx = bx - ax, dz = bz - az;
  const pen = (nx: number, nz: number) => aw * Math.abs(ac * nx - as * nz) + ad * Math.abs(as * nx + ac * nz) + bw * Math.abs(bc * nx - bs * nz) + bd * Math.abs(bs * nx + bc * nz) - Math.abs(dx * nx + dz * nz);
  return pen(ac, -as) > 0.28 && pen(as, ac) > 0.28 && pen(bc, -bs) > 0.28 && pen(bs, bc) > 0.28;
}
/** Lowest occupied height above the base: under a platform the ground stays free. */
const under = (id: PieceId) => (id === 'platform' ? DECK - 0.3 : 0);

/** Free-placement defences inside the places the player holds. */
export class Works {
  readonly list: Piece[] = [];
  /** Piece being placed, or null when not building. */
  pick: PieceId | null = null;
  /** Why the ghost cannot be placed right now ('' when it can). */
  why = '';
  private groups = FIRST_GROUP; private rot = 0; private tick = 0; private gateT = 0;
  private gx = 0; private gy = 0; private gz = 0; private gyaw = 0; private snapped = false;
  private readonly ghosts = new Map<PieceId, T.Mesh>();
  private readonly tint = { value: new T.Vector4(0.6, 0.85, 1.4, 0.4) };
  /** What a piece looks like while its place is being chosen. */
  private readonly ghostMat = material({ late: true,
    vert: 'in vec4 aNor;out vec3 vN;void main(){vN=mat3(modelMatrix)*aNor.xyz;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}',
    frag: 'in vec3 vN;uniform vec4 uTint;void main(){vec3 n=normalize(vN);float k=.65+.35*abs(n.y)+.15*n.x;outColor=vec4(uTint.rgb*k,uTint.a);}',
    uniforms: { uTint: this.tint }, transparent: true, depthWrite: false,
  });
  private readonly ring: Ring = { x: 0, z: 0, y: 0, r: 1, k: 0, fill: 0, c: [0.6, 0.85, 1.3], a: 0.8 };

  constructor(private readonly g: Game) { const m = new T.Mesh(new T.BufferGeometry(), this.ghostMat); m.visible = false; g.engine.view.scene.add(m); /* so that its shader is ready before the first piece is chosen */ }

  // ---- save ----------------------------------------------------------------------------------
  /** Rebuild from a save, silently. */
  begin(s: WorksSave | undefined): void {
    for (let i = this.list.length - 1; i >= 0; i--) this.drop(this.list[i]);
    this.choose(null);
    for (const [id, x, y, z, yaw, hp] of s ?? []) if (PIECES[id] && [x, y, z, yaw, hp].every(Number.isFinite)) this.add(id, x, y, z, yaw, clamp(hp, 1, PIECES[id].hp), true);
  }
  save(): WorksSave { return this.list.map((p) => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.hp)]); }

  // ---- building ------------------------------------------------------------------------------
  /** The piece `by` places further along the bar. */
  next(by: number): void { const l = Object.keys(PIECES) as PieceId[]; if (this.pick) this.choose(l[(l.indexOf(this.pick) + by + l.length) % l.length]); }
  choose(id: PieceId | null): void {
    if (this.pick) { const old = this.ghosts.get(this.pick); if (old) old.visible = false; }
    this.pick = id; this.why = '';
  }
  /** 15 degrees per step. */
  spin(steps: number): void { this.rot = angle(this.rot + steps * STEP); }

  /** Try to place the ghost; pays, builds, plays sound, returns success. */
  place(): boolean {
    const id = this.pick, g = this.g; if (!id) return false;
    this.evaluate(id); if (this.why) { g.audio.play('deny', 0.4); return false; }
    const d = PIECES[id], res = g.war.res; res.gold -= d.cost.gold; res.wood -= d.cost.wood; res.iron -= d.cost.iron;
    this.add(id, r2(this.gx), r2(this.gy), r2(this.gz), r2(this.gyaw), d.hp, false);
    g.audio.play('build', 0.6); g.fx.dust(this.gx, this.gy, this.gz, 8, 0.35);
    return true;
  }
  /** Dismantle the piece the reticle is on (or nearest within 3 m of the aimed point); gives back half its cost. */
  salvage(): boolean {
    const g = this.g, p = this.aimed(3); if (!p || (g.mode !== 'command' && g.hero.distTo(p) > 18)) { g.audio.play('deny', 0.4); return false; }
    g.audio.at('hammer', p.x, p.y + 1, p.z, 0.8); this.destroy(p, true); return true;
  }

  /** From above: the point of the ground the piece goes to. */ readonly spot = { x: 0, y: 0, z: 0 };
  private get eye() { return this.g.mode === 'command' ? this.spot : this.g.hero.aim; }
  /** The piece under the reticle, else the closest one within `reach` of the aimed point. */
  private aimed(reach: number): Piece | null {
    const a = this.eye; let best: Piece | null = null, bs = reach;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i]; if (Math.abs(p.x - a.x) > 6 || Math.abs(p.z - a.z) > 6) continue;
      const lo = p.y + under(p.id), hi = p.y + PIECES[p.id].size[1], d = len(distTo(p, a.x, a.z), Math.max(0, lo - a.y, a.y - hi));
      if (d <= bs) { bs = d; best = p; }
    }
    return best;
  }

  /** Is there a deck of ours at height `y` under this point? */
  private onDeck(x: number, z: number, y: number) { return this.list.some((p) => p.id === 'platform' && Math.abs(p.y + DECK - y) < 0.15 && distTo(p, x, z) < 0.01); }

  /** Moves the ghost pose next to a neighbour when it is close to a natural joint. */
  private snap(id: PieceId) {
    this.snapped = false; const x = this.gx, z = this.gz, yaw = this.gyaw, w = PIECES[id].size[0]; let best = wallKind(id) ? 1.2 : 1.6;
    if (!wallKind(id) && id !== 'platform' && id !== 'ramp') return;
    const consider = (cx: number, cz: number, cy: number, a: number) => { const d = len(cx - x, cz - z); if (d < best) { best = d; this.gx = cx; this.gz = cz; this.gy = cy; this.gyaw = angle(a); this.snapped = true; } };
    for (const n of this.list) {
      if (Math.abs(n.x - x) > 8 || Math.abs(n.z - z) > 8) continue;
      if (wallKind(id)) {
        if (!wallKind(n.id) || Math.abs(n.y - this.gy) > 1.5) continue;
        const k = Math.round(angle(yaw - n.yaw) / QUARTER), a = n.yaw + k * QUARTER; if (Math.abs(angle(yaw - a)) > Math.PI / 6 + 0.01) continue;
        const half = PIECES[n.id].size[0] / 2, straight = k % 2 === 0;
        for (const e of [-1, 1]) {
          const ex = n.x + e * n.c * half, ez = n.z - e * n.s * half, base = (cx: number, cz: number) => (this.onDeck(cx, cz, n.y) ? n.y : this.g.ground.y(cx, cz));
          if (straight) { const cx = ex + (e * n.c * w) / 2, cz = ez - (e * n.s * w) / 2; consider(cx, cz, base(cx, cz), a); }
          else for (const f of [-1, 1]) { const cx = ex + (f * n.s * w) / 2, cz = ez + (f * n.c * w) / 2; consider(cx, cz, base(cx, cz), a); }
        }
      } else if (n.id === 'platform' && Math.abs(n.y - this.gy) < 1.5) {
        for (let k = 0; k < 4; k++) {
          const a = n.yaw + k * QUARTER, sx = Math.sin(a), sz = Math.cos(a);
          if (id === 'platform') consider(n.x + sx * 4, n.z + sz * 4, n.y, n.yaw); else consider(n.x - sx * 4, n.z - sz * 4, n.y, a);
        }
      }
    }
  }

  /** Poses the ghost where the player looks and works out whether it may go there. */
  private evaluate(id: PieceId) {
    const g = this.g, h = g.hero, above = g.mode === 'command', a = this.eye, d = PIECES[id], [w, tall, deep] = d.size;
    let dx = a.x - h.x, dz = a.z - h.z; const far = len(dx, dz); if (far > 14 && !above) { dx *= 14 / far; dz *= 14 / far; }
    this.gx = h.x + dx; this.gz = h.z + dz; this.gy = g.solids.floor(this.gx, this.gz, above ? a.y + 0.3 : Math.min(a.y, h.y + 3.2), 0.35); this.gyaw = angle(Math.round((above ? g.cmd.yaw : h.camYaw) / STEP) * STEP + this.rot);
    this.snap(id);
    const x = this.gx, y = this.gy, z = this.gz, c = Math.cos(this.gyaw), s = Math.sin(this.gyaw), zone = above ? (g.war.zones.filter((q) => q.owner === 0 && len(x - q.p.x, z - q.p.z) <= q.p.r + 26)[0] ?? null) : g.war.near;
    if (!zone || zone.owner !== 0 || len(x - zone.p.x, z - zone.p.z) > zone.p.r + 26) { this.why = 'Construye dentro de un lugar tuyo'; return; }
    let n = 0; for (const p of this.list) if (p.zone === zone) n++; if (n >= MAX_PER_ZONE) { this.why = 'Aquí no caben más defensas'; return; }
    const ground = g.ground.y(x, z), deck = this.onDeck(x, z, y);
    if (!deck) {
      if (ground < 0.1) { this.why = 'No se puede construir en el agua'; return; }
      if (g.ground.up(x, z) <= 0.8) { this.why = 'El terreno está muy inclinado'; return; }
      if (y - ground > 1.2) { this.why = 'Aquí no hay dónde apoyarlo'; return; }
      if (this.snapped && ground - y > 1) { this.why = 'El terreno queda demasiado alto'; return; }
    }
    const low = y + under(id), high = y + tall;
    for (const p of this.list) {
      if (Math.abs(p.x - x) > 6 || Math.abs(p.z - z) > 6 || low >= p.y + PIECES[p.id].size[1] - 0.2 || p.y + under(p.id) >= high - 0.2) continue;
      const q = PIECES[p.id].size; if (crosses(x, z, c, s, w / 2, deep / 2, p.x, p.z, p.c, p.s, q[0] / 2, q[2] / 2)) { this.why = 'Hay algo en medio'; return; }
    }
    // probe the world over the footprint; spots touching our own pieces were settled above
    const r = Math.min(0.35, deep / 2 + 0.05), nx = Math.max(1, Math.ceil((w - 2 * r) / 0.9)), nz = deep - 2 * r > 0.05 ? Math.ceil((deep - 2 * r) / 0.9) : 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const lx = -w / 2 + r + (i / nx) * (w - 2 * r), lz = nz ? -deep / 2 + r + (j / nz) * (deep - 2 * r) : 0, px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
      if (this.list.some((p) => distTo(p, px, pz) < r + 0.05)) continue;
      if (g.solids.blocked(px, pz, r, y, Math.max(1, tall))) { this.why = 'Hay algo en medio'; return; }
    }
    let tree = false; g.engine.forest.near(x, z, Math.max(w, deep) / 2 + 1, (tx, tz, rad) => { if (rectDist(tx, tz, x, z, c, s, w / 2, deep / 2) < rad) tree = true; }); if (tree) { this.why = 'Hay un árbol en medio'; return; }
    const stands = (u: Unit) => u.alive && !u.hidden && u.y < high - 0.1 && u.y + u.tall > low + 0.05 && rectDist(u.x, u.z, x, z, c, s, w / 2, deep / 2) < u.spec.r;
    if (stands(h) || g.mobs.some(stands)) { this.why = 'Hay alguien ahí'; return; }
    this.why = g.war.can(d.cost) ? '' : 'Te faltan recursos';
  }

  private ghost(id: PieceId): T.Mesh {
    let m = this.ghosts.get(id); if (m) return m;
    const b = whole(id);
    const view = this.g.engine.view; m = b.mesh(view, { value: new T.Vector3(1, 1, 1) });
    // borrow the geometry only: no shadows, and a material that follows the mesh transform
    view.uncast(m); (m.material as T.Material).dispose(); (m.userData.depth as T.Material).dispose(); m.layers.disable(1);
    m.material = this.ghostMat; m.renderOrder = 60; m.visible = false; this.ghosts.set(id, m); return m;
  }

  // ---- pieces --------------------------------------------------------------------------------
  private add(id: PieceId, x: number, y: number, z: number, yaw: number, hp: number, done: boolean) {
    const g = this.g, view = g.engine.view, d = PIECES[id], group = this.groups; this.groups += 2;
    let zone = g.war.zones[0], best = Infinity; for (const q of g.war.zones) { const k = len(q.p.x - x, q.p.z - z) - q.p.r; if (k < best) { best = k; zone = q; } }
    const grow = { value: new T.Vector2(y - 0.6, done ? 90 : 0) };
    const b = new Builder(g.solids, x, y, z, yaw, group, group); MODEL[id](b);
    const uniq = done ? undefined : { uGrow: grow }, meshes = [b.mesh(view, zone.col, uniq)];
    let head: Head | null = null;
    if (id === 'gate') {
      for (const open of [false, true]) { const leaf = new Builder(null, x, y, z, yaw, 0, group); gateDoor(leaf, open); const m = leaf.mesh(view, zone.col, uniq); m.visible = !open; meshes.push(m); }
      this.bar(x, y, z, yaw, group + 1);
    }
    if (id === 'ballista') {
      const hb = new Builder(null, x, y, z, 0, 0, group); ballistaHead(hb); const m = hb.mesh(view, zone.col, uniq); meshes.push(m);
      const geo = m.geometry; geo.boundingSphere!.center.set(x, y + 1.35, z); geo.boundingSphere!.radius = 1.4;
      head = { yaw, drawn: 0, pos: (geo.getAttribute('position').array as Float32Array).slice(), nor: (geo.getAttribute('aNor').array as Int8Array).slice() };
    }
    const p: Piece = {
      id, x, y, z, yaw, hp, max: d.hp, c: Math.cos(yaw), s: Math.sin(yaw), zone, group, meshes, grow, fires: b.fires, t: done ? 1 : 0,
      hurtT: 99, cool: Math.random(), scan: Math.random() * 0.5, open: false, target: null, head,
      bar: { x, y: y + d.size[1] + 0.45, z, w: 1.6, v: 1, g: 0, c: [0.8, 0.55, 0.14], a: 0.95 },
    };
    this.list.push(p); if (head) this.turn(p, head);
    if (done) g.war.fires.push(...p.fires);
    g.nav.refresh(x, z, Math.max(d.size[0], d.size[2]) / 2 + 3);
  }
  /** Collision of the shut gate leaves. */
  private bar(x: number, y: number, z: number, yaw: number, group: number) { new Builder(this.g.solids, x, y, z, yaw, group).solid(0, -0.6, 0, 3.3, 3.45, 0.3); }

  /** Takes a piece out of the world without effects. */
  private drop(p: Piece) {
    const g = this.g, view = g.engine.view, i = this.list.indexOf(p); if (i < 0) return; this.list.splice(i, 1);
    for (const m of p.meshes) { view.uncast(m); view.scene.remove(m); m.geometry.dispose(); (m.material as T.Material).dispose(); (m.userData.depth as T.Material).dispose(); }
    for (const f of p.fires) { const k = g.war.fires.indexOf(f); if (k >= 0) g.war.fires.splice(k, 1); }
    g.solids.removeGroup(p.group); if (p.id === 'gate') g.solids.removeGroup(p.group + 1);
    g.nav.refresh(p.x, p.z, Math.max(PIECES[p.id].size[0], PIECES[p.id].size[2]) / 2 + 3);
  }
  /** Breaks or dismantles a piece, and whatever was standing on it. */
  private destroy(p: Piece, refund: boolean) {
    if (!this.list.includes(p)) return;
    const g = this.g, h = PIECES[p.id].size[1], above = p.id === 'platform' ? this.list.filter((o) => o !== p && Math.abs(o.y - p.y - DECK) < 0.2 && distTo(p, o.x, o.z) < 0.01) : [];
    this.drop(p);
    if (refund) { const c = PIECES[p.id].cost, res = g.war.res; res.gold += Math.floor(c.gold / 2); res.wood += Math.floor(c.wood / 2); res.iron += Math.floor(c.iron / 2); }
    g.fx.emit(4, p.x, p.y + h * 0.6, p.z, { n: 24, v: 4.5, up: 2.5, s: 0.1, life: 1.1, g: 11, c: [0.22, 0.13, 0.06], r: 1 }); g.fx.dust(p.x, p.y + 0.3, p.z, 9, 0.5);
    g.audio.at('break', p.x, p.y + 1, p.z, 0.9);
    for (const o of above) this.destroy(o, refund);
  }
  private damage(p: Piece, dmg: number) { p.hp -= dmg; p.hurtT = 0; if (p.hp <= 0) this.destroy(p, false); }

  // ---- queries used by the enemy -------------------------------------------------------------
  /** Damage dealt to defences by the enemy at a world point; true when something was hit. */
  hit(x: number, y: number, z: number, dmg: number, r = 0.5): boolean {
    let best: Piece | null = null, bs = r;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i]; if (Math.abs(p.x - x) > 4 + r || Math.abs(p.z - z) > 4 + r || y < p.y - r - 0.3 || y > p.y + PIECES[p.id].size[1] + r) continue;
      const d = distTo(p, x, z); if (d <= bs) { bs = d; best = p; }
    }
    if (!best) return false;
    this.g.fx.hit(x, y, z, [0, 0.5, 0], 'wood', 1.1); this.g.audio.at('thud', x, y, z, 0.7); this.damage(best, dmg); return true;
  }
  /** Piece blocking a body that walks toward `yaw`, within `reach` metres; null if none. */
  blocker(x: number, z: number, yaw: number, reach: number): Piece | null {
    if (!this.list.length) return null;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), ground = this.g.ground.y(x, z);
    for (let t = 0; ; t = Math.min(reach, t + 0.25)) {
      const px = x + fx * t, pz = z + fz * t;
      for (let i = 0; i < this.list.length; i++) {
        const p = this.list[i];
        if (p.id === 'spikes' || p.id === 'platform' || (p.id === 'gate' && p.open) || p.y > ground + 1.5 || Math.abs(p.x - px) > 3 || Math.abs(p.z - pz) > 3 || distTo(p, px, pz) > 0.35) continue;
        // the low end of a ramp is a way up, not an obstacle
        if (p.id === 'ramp' && (px - p.x) * p.s + (pz - p.z) * p.c < -1.3) continue;
        return p;
      }
      if (t >= reach) return null;
    }
  }

  // ---- frame ---------------------------------------------------------------------------------
  /** Per frame. `dt` is game time. */
  update(dt: number): void {
    if (this.pick) this.preview(this.pick);
    if (!this.list.length) return;
    const g = this.g, h = g.hero;
    let slow = false, gates = false; if ((this.tick -= dt) <= 0) { this.tick = 0.5; slow = true; } if ((this.gateT -= dt) <= 0) { this.gateT = 0.15; gates = true; }
    const calm = g.calm > 12, look = g.mode === 'fight' ? this.aimed(0.3) : null;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; if (!p) continue;
      p.hurtT += dt;
      if (p.t < 1) { p.t = Math.min(1, p.t + dt / RISE); p.grow.value.y = p.t >= 1 ? 90 : p.t * (PIECES[p.id].size[1] + 1.2); if (p.t >= 1) { g.war.fires.push(...p.fires); for (const m of p.meshes) Builder.done(m, p.zone.col); } }
      if (p.hp < p.max) {
        if (calm && p.hurtT > 5) p.hp = Math.min(p.max, p.hp + p.max * 0.02 * dt);
        if (p.hurtT < 5 || p === look) { p.bar.v = p.hp / p.max; g.fx.bars.push(p.bar); }
      }
      if (p.id === 'gate') { if (gates) this.gate(p); }
      else if (p.id === 'ballista') { if (p.t >= 1) this.ballista(p, dt); }
      else if (p.id === 'brazier') { if (p.t >= 1 && (p.cool -= dt) <= 0) { p.cool = 3; this.scorch(p); } }
      else if (p.id === 'spikes' && slow && p.t >= 1) this.bite(p);
    }
    if (slow && g.calm > 2 && !h.dead) { this.mend(h); for (const m of g.mobs) if (m.side === 0 && m.alive) this.mend(m); }
  }

  private preview(id: PieceId) {
    const g = this.g, m = this.ghost(id);
    if (g.mode === 'talk' || g.hero.dead) { m.visible = false; return; }
    this.evaluate(id);
    m.visible = true; m.position.set(this.gx, this.gy, this.gz); m.rotation.y = this.gyaw;
    const ok = !this.why, size = PIECES[id].size;
    if (ok) this.tint.value.set(0.6, 0.85, 1.4, 0.42); else this.tint.value.set(1.5, 0.16, 0.08, 0.42);
    const ring = this.ring; ring.x = this.gx; ring.z = this.gz; ring.y = this.gy; ring.r = Math.max(size[0], size[2]) * 0.62;
    ring.c[0] = ok ? 0.55 : 1.2; ring.c[1] = ok ? 0.8 : 0.15; ring.c[2] = ok ? 1.3 : 0.08; g.fx.rings.push(ring);
  }

  private gate(p: Piece) {
    const g = this.g, h = g.hero, reach = p.open ? 3.8 : 3.2; let friend = !h.dead && h.distTo(p) < reach && Math.abs(h.y - p.y) < 3, foe = false;
    for (const m of g.mobs) {
      if (!m.alive || m.hidden || Math.abs(m.y - p.y) > 3) continue;
      if (m.side === 1) { if (m.distTo(p) < 6) { foe = true; break; } } else if (m.side === 0 && m.distTo(p) < reach) friend = true;
    }
    const open = friend && !foe; if (open === p.open) return;
    p.open = open; p.meshes[1].visible = !open; p.meshes[2].visible = open;
    if (open) g.solids.removeGroup(p.group + 1); else this.bar(p.x, p.y, p.z, p.yaw, p.group + 1);
    g.nav.refresh(p.x, p.z, 5); g.audio.at('thud', p.x, p.y + 1.4, p.z, 0.7);
  }

  private turn(p: Piece, head: Head) {
    head.drawn = head.yaw;
    const geo = p.meshes[1].geometry, at = geo.getAttribute('position') as T.BufferAttribute, an = geo.getAttribute('aNor') as T.BufferAttribute, v = at.array as Float32Array, n = an.array as Int8Array, c = Math.cos(head.yaw), s = Math.sin(head.yaw);
    for (let i = 0; i < v.length; i += 3) { const x = head.pos[i] - p.x, z = head.pos[i + 2] - p.z; v[i] = p.x + x * c + z * s; v[i + 2] = p.z - x * s + z * c; }
    for (let i = 0; i < n.length; i += 4) { const x = head.nor[i], z = head.nor[i + 2]; n[i] = x * c + z * s; n[i + 2] = -x * s + z * c; }
    at.needsUpdate = an.needsUpdate = true;
  }

  private ballista(p: Piece, dt: number) {
    const g = this.g, head = p.head!, y = p.y + 1.45;
    p.cool -= dt;
    if ((p.scan -= dt) <= 0) {
      p.scan = 0.5; p.target = null; let best = 46;
      for (const m of g.mobs) {
        if (m.side !== 1 || !m.alive || m.asleep || m.hidden) continue;
        const dx = m.x - p.x, dy = m.y + m.tall * 0.6 - y, dz = m.z - p.z, d = len3(dx, dy, dz); if (d >= best || d < 1.5) continue;
        if (g.solids.ray(p.x, y, p.z, dx / d, dy / d, dz / d, d) > d - 0.9) { best = d; p.target = m; }
      }
    }
    const t = p.target; if (!t || !t.alive || t.hidden) return;
    // lead the walker by the flight time of the bolt
    const speed = 62, drop = 9.8; let tx = t.x, tz = t.z;
    for (let k = 0; k < 2; k++) { const q = len(tx - p.x, tz - p.z) / speed; tx = t.x + (t.vx + t.kx) * q; tz = t.z + (t.vz + t.kz) * q; }
    const want = Math.atan2(tx - p.x, tz - p.z), off = angle(want - head.yaw), max = 4.5 * dt;
    head.yaw = angle(head.yaw + clamp(off, -max, max)); if (Math.abs(angle(head.yaw - head.drawn)) > 0.01) this.turn(p, head);
    if (p.cool > 0 || Math.abs(off) > 0.16) return;
    p.cool = 1.9;
    const x = p.x + Math.sin(want) * 0.95, z = p.z + Math.cos(want) * 0.95, dx = tx - x, dz = tz - z, flat = len(dx, dz) || 1, q = flat / speed;
    g.shoot({ k: 'arrow', x, y, z, vx: (dx / flat) * speed, vy: (t.y + t.tall * 0.6 - y) / Math.max(0.05, q) + 0.5 * drop * q, vz: (dz / flat) * speed, g: drop, dmg: 42 * (1 + g.hero.level * 0.06), from: g.hero, pierce: true, push: 3, stun: 0.3 });
    g.audio.at('ballesta', p.x, y, p.z, 0.9);
  }

  private scorch(p: Piece) {
    for (const m of this.g.mobs) {
      if (m.side !== 1 || !m.alive || m.asleep || m.hidden || Math.abs(m.y - p.y) > 2.5 || m.distTo(p) > 4) continue;
      m.burn = 2; m.burnDps = 9; this.g.fx.emit(2, m.x, m.y + 0.9, m.z, { n: 10, v: 1.2, up: 1.5, s: 0.14, life: 0.5, c: [1, 0.4, 0.06], r: 0.3 });
    }
  }
  private bite(p: Piece) {
    const g = this.g; let n = 0;
    for (const m of g.mobs) {
      if (m.side !== 1 || !m.alive || m.asleep || m.hidden || Math.abs(m.y - p.y) > 0.8 || Math.abs(m.x - p.x) > 3 || Math.abs(m.z - p.z) > 3 || distTo(p, m.x, m.z) > 0.15) continue;
      m.weak = 0.6; n++; g.hurt(m, 14, null, { dot: true }); g.fx.emit(3, m.x, m.y + 0.3, m.z, { n: 6, v: 2, up: 1.5, s: 0.035, life: 0.6, g: 9.8, c: [0.16, 0.006, 0.004] });
    }
    if (n) { g.audio.at('flesh', p.x, p.y + 0.3, p.z, 0.6); this.damage(p, 2 * n); }
  }
  private mend(u: Unit) {
    if (u.hp >= u.max) return;
    for (let i = 0; i < this.list.length; i++) { const p = this.list[i]; if (p.id === 'brazier' && p.t >= 1 && u.distTo(p) < 9 && Math.abs(u.y - p.y) < 4) { u.hp = Math.min(u.max, u.hp + u.max * 0.025 * 0.5); return; } }
  }
}
