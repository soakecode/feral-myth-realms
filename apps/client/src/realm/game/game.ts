import * as T from 'three';
import { Bolts, L } from '../gfx/bolts.js';
import { Cracks } from '../gfx/cracks.js';
import { SPAN, type Figure } from '../gfx/figure.js';
import { Foci } from '../gfx/foci.js';
import { Fx } from '../gfx/fx.js';
import { DAY } from '../gfx/build.js';
import { material, U } from '../gfx/glsl.js';
import type { Tier } from '../gfx/view.js';
import type { Engine } from '../engine.js';
import type { Ground } from '../world/ground.js';
import { Nav, Solids } from '../world/solids.js';
import type { Hud } from '../ui/hud.js';
import { Audio } from './audio.js';
import { makeItem, RARITY, worth, type HeroId, type Item, type Side, type Swing } from './defs.js';
import type { ArsenalSave } from './guns.js';
import { Fauna } from './fauna.js';
import { Haptics } from './haptics.js';
import { Hero } from './hero.js';
import { Input } from './input.js';
import { Rooms } from './rooms.js';
import { Rift } from './rift.js';
import { Errands, type ErrandSave } from './errands.js';
import { Story, type StorySave } from './story.js';
import { angle, clamp, Mob, Unit, type Act } from './unit.js';
import { SHOT } from '../gfx/gait.js';
import { arcOf, meet, type Arc, type Contact, type Limb, type Part } from './blow.js';
import { Tactics } from './tactics.js';
import { War, type WarSave } from './war.js';
import { Weather, type WeatherSave } from './weather.js';
import { Works, type WorksSave } from './works.js';
import { BRIDGE } from '../world/layout.js';
import { len, len3 } from '../world/metric.js';

export interface Settings { quality: 'auto' | Tier; sens: number; invert: boolean; shake: number; /** Lens blur. */ blur: boolean; /** The camera leaves the hero in key moments. */ scenes: boolean; /** Lightning lights the screen up. */ flashes: boolean; /** The gamepad shakes with the blows. */ rumble: boolean; master: number; effects: number; music: number; /** How people are heard: as they were recorded, read by a voice of the device, or not at all. */ speaks: 'cast' | 'device' | 'off'; speech: number; /** Conversations wait for a key before they go on. */ wait: boolean; mute: boolean; fps: boolean }
export const SETTINGS: Settings = { quality: 'auto', sens: 1, invert: false, shake: 1, blur: true, scenes: true, flashes: typeof matchMedia === 'undefined' || !matchMedia('(prefers-reduced-motion: reduce)').matches, rumble: true, master: 0.6, effects: 0.8, music: 0.45, speaks: 'cast', speech: 0.9, wait: false, mute: false, fps: false };
export interface Save { v: 1; hero: HeroId; level: number; xp: number; points: number; perks: Record<string, number>; gear: Hero['gear']; bag: Item[]; potions: number; at: [number, number, number?]; day?: number; rooms?: Record<string, number>; errands?: ErrandSave; hour: number; time: number; kills: number; war: WarSave; arms?: ArsenalSave; works?: WorksSave; story?: StorySave; weather?: WeatherSave }
export interface Hit { push?: number; stun?: number; heavy?: boolean; crit?: boolean; head?: boolean; dot?: boolean; dir?: [number, number]; at?: [number, number, number]; quiet?: boolean; shot?: boolean; /** An edge that has met a body: how fast it came through it, and what it met. */ cut?: Contact }
type RGB = [number, number, number];

interface Shot { k: 'arrow' | 'orb' | 'lance' | 'axe' | 'rock' | 'ember'; x: number; y: number; z: number; vx: number; vy: number; vz: number; g: number; life: number; dmg: number; from: Unit; hit: Set<Unit>; pierce: boolean; push: number; stun: number; row: number; blast: number; crit: boolean; back?: boolean }
interface Drop { kind: 'gold' | 'potion' | 'item' | 'shard'; n: number; item?: Item; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }

/** The last rival standing has fallen to the hero's own hand. */
const mineLast = (g: Game, m: Mob, src: Unit | null) => src === g.hero && m.side === 1 && !m.spec.boss && !g.hero.riding && g.hero.distTo(m) < 4 && !g.mobs.some((o) => o !== m && o.alive && o.side === 1 && o.alert > 0 && o.distTo(g.hero) < 26);
const SPOT = { x: 0, y: 0, z: 0 }, MET: Contact = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, part: 'chest', t: 0 };
export interface Trace { units: Array<{ unit: Mob; t: number; head: boolean }>; end: number; wall: boolean }
/** Scratch for whatever flies. */
const FLY = { q: new T.Quaternion(), q2: new T.Quaternion(), Z: new T.Vector3(0, 0, 1), v: new T.Vector3(), e: new T.Euler(), qa: new Float32Array(4), at: new Float32Array(3), zero: [0, 0, 0], id: [0, 0, 0, 1] };
/** Rules of the island: who hits whom, what falls, and the passing of the day. */
export class Game {
  readonly fx: Fx; readonly solids: Solids; readonly ground: Ground; readonly nav: Nav; readonly input: Input; readonly audio: Audio; readonly war: War; readonly rooms: Rooms; readonly bolts: Bolts; readonly cracks: Cracks; readonly foci: Foci; readonly works: Works; readonly rift: Rift; readonly story: Story; readonly errands: Errands; readonly weather: Weather; readonly fauna: Fauna; readonly tactics: Tactics;
  hero!: Hero; mobs: Mob[] = []; fighters: Unit[] = []; hud!: Hud; mode: 'fight' | 'command' | 'talk' = 'fight'; /** A run of the Umbral opened from the menu: the campaign is left alone. */ arcade = false; time = 0; played = 0; /** Mornings seen. */ day = 0; paused = false; over = false; kills = 0; calm = 20; pathBudget = 2; settings: Settings = SETTINGS;
  /** Whatever a foot would rest on. */ readonly sole = (x: number, z: number, y: number) => this.solids.sole(x, z, y, 0.5);
  readonly eye = new T.Vector3(); private readonly frustum = new T.Frustum(); private readonly pm = new T.Matrix4(); private readonly sph = new T.Sphere();
  private readonly shots: Shot[] = []; readonly drops: Drop[] = []; private readonly waves: Array<{ x: number; z: number; r: number; c: RGB; t: number; m: number; y?: number }> = []; private readonly falls: Array<{ x: number; z: number; t: number; dmg: number; r: number; from: Unit }> = [];
  private freeze = 0; private slow = 1; private slowT = 0; /** Which way a weapon points, seen from each hand. */ readonly tips: Record<'L' | 'R', [number, number, number]>; /** Outward face of a shield, seen from the forearm. */ readonly boss: [number, number, number]; private readonly claims = new Set<Mob>(); private readonly boulders: T.Mesh[] = []; private deadT = 0; private painT = -9; private saveT = 20;
  readonly focus = new T.Vector3(); /** What the view from above looks at, and whether it goes where the hero goes. */ readonly cmd = { x: 0, z: 0, yaw: Math.PI, h: 44, tail: true, grab: null as [number, number] | null };

  constructor(readonly engine: Engine, root: HTMLElement, readonly look = { bridge: (_x: number, _z: number) => false }) {
    const V = engine.view;
    this.ground = engine.ground; this.solids = new Solids(this.ground); this.nav = new Nav(this.solids, (x, z) => this.rift.deck(x, z) ?? (this.war.onBridge(x, z) ? BRIDGE.deck : null)); this.fx = V.both(() => new Fx(V, (x, z) => this.solids.floor(x, z, this.eye.y + 2))); this.bolts = V.both(() => new Bolts(V)); this.cracks = new Cracks(V); this.foci = V.both(() => new Foci(V)); this.input = new Input(root); this.audio = new Audio(this); V.order(); /* while the towns are raised, the driver gets on with what has just been added */
    const D = engine.cast.data, inv = (b: number, y = 0): [number, number, number] => { const q = new T.Quaternion().fromArray(D.restQ, b * 4).invert(), v = new T.Vector3(0, y, 1 - y).applyQuaternion(q); return [v.x, v.y, v.z]; }; this.tips = { L: inv(7), R: inv(11) }; this.boss = inv(5, 1);
    const mat = material({ late: true, vert: 'out vec3 vP;out vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}', frag: 'in vec3 vP;in vec3 vN;uniform vec4 uHot;void main(){vec3 n=normalize(vN);vec3 c=light(vec3(.14,.13,.12),n,vP,.9,0.,1.,0.,1.);float k=texture(uNoise,vN.xy*.8+vN.z).r;c+=uHot.rgb*smoothstep(.45,.62,k)*uHot.a;outColor=vec4(applyFog(c,vP),1.);}', uniforms: { uHot: { value: new T.Vector4(5, 1.4, 0.2, 1) } } });
    for (let i = 0; i < 4; i++) { const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position as T.BufferAttribute; for (let k = 0; k < p.count; k++) { const s = 0.8 + 0.3 * Math.abs(Math.sin(p.getX(k) * 9.1 + p.getY(k) * 7.3 + p.getZ(k) * 5.7)); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); } g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.visible = false; m.renderOrder = 8; m.frustumCulled = false; m.layers.enable(2); engine.view.scene.add(m); this.boulders.push(m); }
    this.solids.plant((a, b) => engine.forest.trunks(a, b, (x, y, z, h, r) => this.solids.add({ x, z, hw: r, hd: 0, c: 1, s: 0, y0: y - 1, y1: y + h * 0.85, round: true, group: 901, thin: true })));
    this.errands = new Errands(this); this.rooms = new Rooms(this); this.war = new War(this); this.works = new Works(this); this.rift = new Rift(this); this.story = new Story(this); this.weather = new Weather(this); this.fauna = new Fauna(this); this.tactics = new Tactics(this);
  }

  begin(id: HeroId, save: Save | null) {
    while (this.war.dressed()); // whoever is quick at the menu gets here before the last place is ready
    const at = save?.at ?? [36, 912]; this.hero = new Hero(this, id, at[0], at[1]); const h = this.hero;
    if (save) { Object.assign(h, { level: save.level, xp: save.xp, points: save.points, perks: save.perks, gear: save.gear, bag: save.bag, potions: save.potions }); h.refresh(); h.hp = h.max; this.engine.sky.hour = save.hour; this.played = save.time; this.kills = save.kills; h.arms.begin(save.arms); this.works.begin(save.works); } else this.engine.sky.hour = 7.4;
    this.day = save?.day ?? 0; this.weather.begin(save?.weather); this.errands.begin(save?.errands); this.war.begin(save?.war ?? null); this.story.begin(save?.story, !!save); this.rooms.begin(save?.rooms); h.refresh(); h.hp = h.max; this.fighters = [h, ...this.mobs];
    this.rooms.prime(h.x, h.z); const y = save?.at[2]; if (y !== undefined && Math.abs(this.solids.floor(h.x, h.z, y + 0.4) - y) < 0.8 && !this.solids.blocked(h.x, h.z, 0.2, y + 0.1, 1.5)) h.y = this.solids.floor(h.x, h.z, y + 0.4); else { const p = { x: h.x, z: h.z }; this.solids.push(p, 0.45, h.y, 1.8); h.x = p.x; h.z = p.z; h.y = this.solids.floor(h.x, h.z, h.y + 1.6); } h.camYaw = h.yaw = save ? h.camYaw : Math.PI; this.saveT = 15;
  }
  save(): Save { const h = this.hero; return { v: 1, hero: h.def.id, level: h.level, xp: h.xp, points: h.points, perks: h.perks, gear: h.gear, bag: h.bag, potions: h.potions, at: [h.x, h.z, h.y], day: this.day, rooms: this.rooms.save(), errands: this.errands.save(), hour: this.engine.sky.hour, time: this.played, kills: this.kills, war: this.war.save(), arms: h.arms.save(), works: this.works.save(), story: this.story.save(), weather: this.weather.save() }; }
  /** Hours that go by all at once: a night's sleep, a journey. */
  pass(hours: number) { this.turn(hours); this.weather.pass(hours); this.engine.sky.update(0); }
  /** The clock moves on; a new day starts before dawn. */
  private turn(hours: number) { const a = this.engine.sky.hour, b = a + hours; this.engine.sky.update(hours); if ((a < 5.5 && b >= 5.5) || b >= 29.5) { this.day++; this.rooms.morning(); } }
  /** A run of the Umbral straight from the menu, with a hero already seasoned. */
  plunge() { const h = this.hero; h.level = 6; h.points = 5; h.potions = 3; h.refresh(); h.hp = h.max; h.arms.give('colmillo'); this.rift.enter({ title: 'El Umbral', waves: 0, level: 1 }); }
  store() { if (this.arcade || this.rift.on || this.mode === 'talk') return; try { localStorage.setItem('fmr-realm', JSON.stringify(this.save())); } catch { /* private mode: the session simply is not kept */ } }

  // ---- the other side -------------------------------------------------------------------------------------
  get beyond() { return this.engine.view.beyond; }
  /** Height under which nothing comes back. */
  get floorY() { return this.beyond ? this.rift.bottom : -4; }
  base(x: number, z: number) { return this.beyond ? this.solids.floor(x, z, this.hero.y + 3) : this.ground.y(x, z); }
  anchors(): ReadonlyArray<[number, number, number]> { return this.beyond ? this.rift.hooks : this.story.anchors; }
  private readonly soon: Array<{ t: number; f: () => void }> = [];
  after(t: number, f: () => void) { this.soon.push({ t, f }); }

  // ---- queries --------------------------------------------------------------------------------------------
  sees(x: number, y: number, z: number, r: number) { this.sph.center.set(x, y, z); this.sph.radius = r; return this.frustum.intersectsSphere(this.sph); }
  /** Lines of the picture that a metre takes up a metre away. */ lines = 400;
  eyeDist(u: { x: number; y: number; z: number }) { return len3(u.x - this.eye.x, u.y + 1 - this.eye.y, u.z - this.eye.z); }
  clear(a: Unit, b: Unit) { const ay = a.y + a.tall * 0.88, by = b.y + b.tall * 0.7, dx = b.x - a.x, dy = by - ay, dz = b.z - a.z, d = len3(dx, dy, dz) || 1; return this.solids.ray(a.x, ay, a.z, dx / d, dy / d, dz / d, d) > d - 0.9; }
  nearest(u: Unit, r: number, yaw: number, arc: number): Unit | null { let b: Unit | null = null, s = 1e9; for (const o of this.mobs) { if (!o.alive || o.side === u.side || o.hidden) continue; const d = u.distTo(o) - o.spec.r, a = Math.abs(angle(u.yawTo(o) - yaw)); if (d > r || a > arc || Math.abs(o.y - u.y) > 2.2 + o.spec.scale) continue; const k = d + a * 1.8; if (k < s) { s = k; b = o; } } return b; }
  /** What a straight shot meets, nearest first, up to `pierce` bodies. */
  trace(o: T.Vector3, d: T.Vector3, range: number, side: Side, skip: number, pierce: number, fat = 0): Trace {
    const far = this.solids.ray(o.x, o.y, o.z, d.x, d.y, d.z, range, !this.beyond), h2 = d.x * d.x + d.z * d.z, units: Trace['units'] = [];
    for (const m of this.mobs) {
      if (!m.alive || m.side === side || m.hidden || m.leave > 0) continue; const dx = m.x - o.x, dz = m.z - o.z, t = h2 > 1e-6 ? (dx * d.x + dz * d.z) / h2 : 0, r = m.spec.r + 0.07 + fat; if (t < skip || t > far + r) continue;
      const ex = d.x * t - dx, ez = d.z * t - dz, q = ex * ex + ez * ez; if (q > r * r) continue; const back = Math.sqrt((r * r - q) / Math.max(h2, 0.04)), t0 = Math.max(skip, t - back), y0 = o.y + d.y * t0, y1 = o.y + d.y * t, top = m.y + m.tall + 0.1 + fat, low = m.y - 0.05 - fat; if ((y0 > top && y1 > top) || (y0 < low && y1 < low) || t0 > far) continue;
      const k = clamp((y1 - m.y) / m.tall, 0, 1.1); units.push({ unit: m, t: t0, head: k > 0.81 && Math.sqrt(q) < 0.24 * m.spec.scale + 0.04 });
    }
    units.sort((a, b) => a.t - b.t); if (units.length > pierce) units.length = pierce; const full = units.length >= pierce; return { units, end: full ? units[units.length - 1].t : far, wall: !full && far < range - 0.01 };
  }
  tip(f: Figure, side: 'L' | 'R', len: number, out: { x: number; y: number; z: number }) { const h = this.hero; if (f === h.fig && h.firstEye && h.palms.arms.shown) return h.palms.arms.tip(side, len, this.engine.view.camera, out); const t = this.tips[side]; return f.point(side === 'L' ? 7 : 11, t[0] * len, t[1] * len, t[2] * len, out); }
  private readonly arcs = new Map<string, Arc>();
  /** How a clip deals its blow with whatever these hands hold. */
  arc(clip: string, parts: readonly string[]): Arc {
    let L = 0; for (const p of parts) L = SPAN[p] ?? L; const kick = clip.includes('Kick'), key = kick ? clip : clip + L, known = this.arcs.get(key); if (known) return known;
    const D = this.engine.cast.data, a = arcOf(D, clip, kick ? 'F' : clip.startsWith('Block') ? 'L' : 'R', kick ? 0 : L, clip === '2H_Ranged_Shoot' ? 0.12 : clip === 'BowShoot' ? D.clip(clip).dur * SHOT.loose : clip === 'Spellcast_Raise' ? 0.75 : undefined); this.arcs.set(key, a); return a;
  }
  /** Where the edge of a weapon is, from its heel to its tip; the forearm and the fist when there is none, or the foot. */
  edge(f: Figure, limb: Limb, out: Float32Array) {
    const p = SPOT; if (limb === 'F') { f.point(17, 0, 0, 0, p); out[0] = p.x; out[1] = p.y; out[2] = p.z; f.point(19, 0, 0, 0, p); out[3] = p.x; out[4] = p.y; out[5] = p.z; return; }
    const t = this.tips[limb], b = limb === 'L' ? 7 : 11; let L = 0; for (const n of f.parts) if (SPAN[n] && (n === 'axeL') === (limb === 'L')) L = SPAN[n]; if (!L) { f.point(b - 2, 0, 0, 0, p); out[0] = p.x; out[1] = p.y; out[2] = p.z; L = 0.09; } else { f.point(b, t[0] * L * 0.14, t[1] * L * 0.14, t[2] * L * 0.14, p); out[0] = p.x; out[1] = p.y; out[2] = p.z; }
    f.point(b, t[0] * L, t[1] * L, t[2] * L, p); out[3] = p.x; out[4] = p.y; out[5] = p.z;
  }

  // ---- feel ---------------------------------------------------------------------------------------------------
  readonly haptics = new Haptics();
  /** Light runs along the edge of a blow that cannot be stopped with a plain guard. */
  glint(u: Unit) { if (u.dist > 26 || !u.fig) return; const p = { x: 0, y: 0, z: 0 }; this.tip(u.fig, 'R', 0.8, p); this.fx.emit(5, p.x, p.y, p.z, { n: 1, v: 0, s: 0.34 * u.spec.scale, life: 0.2, c: [1.2, 0.75, 0.3] }); }
  stop(t: number) { this.freeze = Math.max(this.freeze, t); } slowmo(k: number, t: number) { this.slow = k; this.slowT = t; }
  wave(x: number, z: number, r: number, c: RGB, t: number) { this.waves.push({ x, z, r, c, t: 0, m: t, y: this.beyond ? this.solids.floor(x, z, this.hero.y + 3) : undefined }); }
  canClaim(m: Mob) { return this.claims.has(m) || this.claims.size < (this.hero.level > 7 ? 4 : this.hero.level > 2 ? 3 : 2); }
  claim(m: Mob, t: Unit) { if (t !== this.hero || m.spec.boss) return true; if (!this.canClaim(m)) return false; this.claims.add(m); return true; }
  warn(m: Mob, _s: Swing) { this.audio.at('warn', m.x, m.y + 1, m.z, 0.5); }
  phase(m: Mob, n: number) { m.stun = 1.2; m.cancel(); this.wave(m.x, m.z, 14, [1, 0.35, 0.1], 0.9); this.area(m, m.x, m.y + 1, m.z, 6, 14, { push: 13, stun: 0.6 }); this.audio.at('roar', m.x, m.y + 2, m.z, 1.4); this.hero.shake = 1; if (m.wardMax) m.ward = m.wardMax; this.hud.banner(m.spec.lines?.[n - 1] ?? (m.spec.id === 'king' ? ['', '«¡Ahí abajo no baja nadie!»', '«¡Es mi hija! ¿No lo entiendes?»'][n] : ['', 'El Coloso se ha despertado del todo', 'El Coloso empieza a romperse'][n]), ''); if (this.beyond) this.rift.phase(m, n); if (m.spec.id === 'king') this.war.summon(m, 2 + n); }

  // ---- blows -----------------------------------------------------------------------------------------------------
  fire(u: Unit, a: NonNullable<Unit['act']>) {
    const s = a.s, fx = Math.sin(u.yaw), fz = Math.cos(u.yaw), D = s.dmg * a.mult;
    if (s.bomb) { if (!u.alive) return; const m = u as Mob; this.fx.boom(u.x, u.y + 0.6, u.z, 2.6, [1, 0.4, 0.06]); this.audio.at('boomG', u.x, u.y + 1, u.z, 0.8); this.area(u, u.x, u.y + 0.9, u.z, s.aoe!, D, { push: s.push, stun: s.stun, heavy: true, shot: true }); for (const o of this.mobs) if (o !== m && o.alive && o.side === u.side && o.distTo(u) < s.aoe! && Math.abs(o.y - u.y) < 2) this.hurt(o, 60 * u.power, null, { push: 6, stun: 1, heavy: true, dir: [Math.sin(u.yawTo(o)), Math.cos(u.yawTo(o))] }); if (u.alive) { u.hp = 0; this.killed(u, null); } return; }
    if (u === this.hero && !this.beyond) { this.war.crew.chop(this.hero, !!s.heavy); if (s.heavy) this.audio.cry(u, 'push', 0.62); else if (Math.random() < 0.3) this.audio.cry(u, 'push', 0.34); }
    if (!s.kind) { if (s.aoe) { const R = this.ahead(u, s); this.slam(u, u.x + fx * R, u.z + fz * R, s.aoe, D, { push: s.push, stun: s.stun, heavy: s.heavy, crit: a.crit }, u.side === 0 ? [0.6, 0.7, 1] : [1, 0.45, 0.15]); } return; }
    if (s.kind === 'heal') { this.wave(u.x, u.z, 15, [0.4, 1, 0.35], 0.8); this.audio.at('heal', u.x, u.y + 1, u.z, 0.8); for (const m of this.mobs) if (m.side === u.side && m.alive && m.distTo(u) < 16) { m.hp = Math.min(m.max, m.hp + D * 1.5); this.fx.emit(5, m.x, m.y + 1.2, m.z, { n: 8, v: 0.8, up: 1, s: 0.1, life: 0.8, c: [0.4, 1, 0.3], r: 0.4 }); } return; }
    if (s.kind === 'summon') { this.war.summon(u as Mob, 2); return; }
    if (s.burst && !a.crit) { for (let k = 1; k < s.burst; k++) this.after(k * 0.14, () => { if (u.alive && !u.busy) this.fire(u, { ...a, crit: true }); }); }
    const o = { x: u.x + fx * 0.5, y: u.y + u.tall * 0.75, z: u.z + fz * 0.5 }; if (u.fig) this.tip(u.fig, s.kind === 'arrow' ? 'L' : 'R', s.kind === 'arrow' ? 0 : u.fig.parts.includes('staff') ? 1 : 0.1, o);
    if (u === this.hero) { const h = this.hero, t = a.aim && !h.act ? a.aim : [h.aim.x, h.aim.y, h.aim.z], dx = t[0] - o.x, dy = t[1] - o.y, dz = t[2] - o.z, d = len3(dx, dy, dz) || 1, axe = s.clip === 'Throw', heavy = !!s.heavy, v = axe ? 27 : heavy ? 85 : 52; this.shoot({ k: axe ? 'axe' : heavy ? 'lance' : 'orb', ...o, vx: (dx / d) * v, vy: (dy / d) * v + (axe ? d * 0.12 : 0), vz: (dz / d) * v, g: axe ? 6 : 0, dmg: D, from: u, pierce: heavy || axe, push: s.push, stun: s.stun, crit: a.crit }); h.kick += heavy ? 0.9 : 0.25; this.audio.at(axe ? 'swing' : heavy ? 'ice' : 'cast', o.x, o.y, o.z, 0.75); return; }
    if (s.laser && a.aim) { const dx = a.aim[0] - o.x, dy = a.aim[1] - o.y, dz = a.aim[2] - o.z, d = len3(dx, dy, dz) || 1, v = 110; this.shoot({ k: 'arrow', ...o, vx: (dx / d) * v, vy: (dy / d) * v, vz: (dz / d) * v, g: 0, dmg: D, from: u, pierce: false, push: s.push, stun: s.stun }); this.bolts.tracer([o.x, o.y, o.z], [o.x + (dx / d) * (d + 6), o.y + (dy / d) * (d + 6), o.z + (dz / d) * (d + 6)], [1.6, 0.25, 0.7], 0.05, 0.22); this.audio.at('ojo', o.x, o.y, o.z, 0.6); return; }
    const t = (u as Mob).target, aim = t && t.alive ? [t.x, t.y + t.tall * 0.62, t.z] : a.aim!, v = s.kind === 'arrow' ? 44 : s.kind === 'rock' ? 23 : s.burst ? 25 : 19, d0 = len(aim[0] - o.x, aim[2] - o.z), tt = d0 / v, near = this.hero.focus > 0 ? 0.4 : 0; if (t) { aim[0] += (t.vx + t.kx) * tt * 0.8; aim[2] += (t.vz + t.kz) * tt * 0.8; }
    const err = s.kind === 'arrow' ? (u.side === 0 ? 0.35 : 0.55 + near) * (d0 / 25) * (1 + this.weather.sway) : 0.3; aim[0] += (Math.random() - 0.5) * 2 * err; aim[2] += (Math.random() - 0.5) * 2 * err; const dx = aim[0] - o.x, dy = aim[1] - o.y, dz = aim[2] - o.z, g = s.kind === 'arrow' ? 9.8 : s.kind === 'rock' ? 12 : 0, h = len(dx, dz) || 1, q = h / v;
    this.shoot({ k: s.kind === 'arrow' ? 'arrow' : s.kind === 'rock' ? 'rock' : 'ember', ...o, vx: (dx / h) * v, vy: dy / Math.max(0.05, q) + 0.5 * g * q, vz: (dz / h) * v, g, dmg: D, from: u, pierce: false, push: s.push, stun: s.stun }); this.audio.at(s.kind === 'arrow' ? 'bow' : 'cast', o.x, o.y, o.z, 0.7);
  }
  shoot(s: Omit<Shot, 'hit' | 'row' | 'life' | 'blast' | 'crit'> & { crit?: boolean; blast?: number }) { if (this.shots.length > 60) return; this.shots.push({ life: 4, hit: new Set(), blast: s.k === 'rock' ? 3 : s.k === 'ember' ? 1.5 : 0, crit: false, ...s, row: s.k === 'arrow' || s.k === 'axe' ? this.engine.cast.alloc() : -1 }); }

  /** How far ahead a weapon comes down on the ground. */
  private ahead(u: Unit, s: Swing) { return s.reach > 1 && u.fig ? Math.max(this.arc(s.clip, u.fig.parts).reach * u.spec.scale, s.reach * 0.75) : s.reach; }
  /** Nothing solid between a chest and a point. */
  private open(u: Unit, x: number, y: number, z: number) { const oy = u.y + u.tall * 0.62, dx = x - u.x, dy = y - oy, dz = z - u.z, d = len3(dx, dy, dz); return d < 0.35 || this.solids.ray(u.x, oy, u.z, dx / d, dy / d, dz / d, d, false) > d - 0.22; }
  /** An edge goes through a stretch of air: whoever is in it gets the blow, there and nowhere else. */
  sweep(u: Unit, a: Act, from: Float32Array, to: Float32Array, dt: number) {
    const s = a.s, big = Math.max(1, u.spec.scale * 0.85), fat = (u === this.hero ? (this.hero.whirl > 0 ? 0.45 : this.hero.view === 'first' ? 0.26 : 0.16) : u.side === 0 ? 0.13 : 0.06) * big;
    for (const o of this.fighters) {
      if (o === u || !o.alive || o.side === u.side || a.hit.has(o) || o.hidden || u.distTo(o) > 2.4 * big + s.reach + o.spec.r || Math.abs(o.y - u.y) > 3.4 * big) continue;
      if (!(o.fig?.fresh ?? o.beast!.fresh) || (a.arc && a.arc.reach * u.spec.scale + 0.5 < s.reach * 0.6)) { if (a.t >= a.at) this.cone(u, a, o); continue; }
      if (!meet(from, to, dt, o, o.beast && o.tall < 1.4 && u.side === 0 ? fat + 0.09 : fat, o.blocking, MET) || !this.open(u, MET.x, MET.y, MET.z)) continue; a.hit.add(o); if (u === this.hero && this.hero.firstEye) this.ahand(o); const c = { ...MET }, d = len(o.x - u.x, o.z - u.z) || 1, v = len(c.vx, c.vz) || 1; let x = ((o.x - u.x) / d) * 0.72 + (c.vx / v) * 0.4, z = ((o.z - u.z) / d) * 0.72 + (c.vz / v) * 0.4; const l = len(x, z) || 1; x /= l; z /= l;
      this.hurt(o, s.dmg * a.mult, u, { push: s.push, stun: s.stun, heavy: s.heavy, crit: a.crit, dir: [x, z], at: [c.x, c.y, c.z], cut: c });
    }
  }
  /** From the hero's own eyes the wound opens where the blade in sight is going through. */
  private ahand(o: Unit) {
    const h = this.hero, e = this.eye, p = SPOT; if (!h.palms.arms.shown) return; let L = 0.6; for (const n of h.fig!.parts) L = SPAN[n] ?? L; this.tip(h.fig!, 'R', L * 0.75, p);
    const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, l = len(dx, dz) || 1, k = Math.max(0.4, len(o.x - e.x, o.z - e.z) - o.spec.r * 0.7) / l, r = o.spec.r * 0.7, x = e.x + dx * k - o.x, z = e.z + dz * k - o.z, d = len(x, z), q = d > r ? r / d : 1;
    MET.x = o.x + x * q; MET.z = o.z + z * q; MET.y = clamp(e.y + dy * k, o.y + o.tall * 0.38, o.y + o.tall * 0.93);
  }
  /** The same by distance and angle, for bodies nobody is looking at and for giants. */
  cone(u: Unit, a: Act, only?: Unit) {
    const s = a.s; for (const o of only ? [only] : this.fighters) {
      if (o === u || !o.alive || o.side === u.side || a.hit.has(o) || o.hidden) continue; const d = u.distTo(o) - o.spec.r; if (d > s.reach || Math.abs(o.y + o.tall * 0.5 - u.y - u.tall * 0.5) > 1.7 + (o.spec.scale + u.spec.scale) * 0.5) continue; const an = Math.abs(angle(u.yawTo(o) - u.yaw)); if (an > s.arc + (d < 0.9 ? 0.5 : 0)) continue;
      if (!this.open(u, o.x, o.y + o.tall * 0.6, o.z)) continue; a.hit.add(o); this.hurt(o, s.dmg * a.mult, u, { push: s.push, stun: s.stun, heavy: s.heavy, crit: a.crit });
    }
  }
  /** What a blow meets that is nobody: defences, game and the gate. */
  brush(u: Unit, a: Act) {
    const s = a.s, at = (k: number) => [u.x + Math.sin(u.yaw) * s.reach * k, u.z + Math.cos(u.yaw) * s.reach * k] as const, D = s.dmg * a.mult * (s.heavy ? 1.6 : 1);
    if (u.side === 1 && this.works.list.length) { const [x, z] = at(0.75); if (this.works.hit(x, u.y + 1, z, D, 0.5)) a.hit.add(u); }
    if (u === this.hero && !this.beyond) { const [x, z] = at(0.6); if (this.fauna.strike(x, u.y + 1, z, s.reach * 0.55)) a.hit.add(u); }
    if (u.side === 0 && !a.hit.has(u)) { const [x, z] = at(0.7); if (this.war.hitGate(x, u.y + 1.2, z, D)) a.hit.add(u); }
  }
  /** Steel against a wall: it rings, and the hand feels it. */
  ring(u: Unit, a: Act, e: Float32Array) {
    const dx = e[3] - e[0], dy = e[4] - e[1], dz = e[5] - e[2], l = len3(dx, dy, dz); if (l < 0.3) return; const t = this.solids.ray(e[0], e[1], e[2], dx / l, dy / l, dz / l, l, false); if (t >= l * 0.94) return; a.rang = true;
    const x = e[0] + (dx / l) * t, y = e[1] + (dy / l) * t, z = e[2] + (dz / l) * t, n = this.solids.face(x, y, z); this.fx.hit(x, y, z, [n[0], n[1] + 0.2, n[2]], 'metal', 0.8); this.fx.dust(x, y - 0.1, z, 1, 0.12); this.audio.at('block', x, y, z, 0.45); if (u === this.hero) { u.hold = Math.max(u.hold, 0.035); this.hero.shake = Math.max(this.hero.shake, 0.12); this.haptics.give(0.25, 0.7, 70); }
  }
  /** A body thrown against something solid. */
  smash(u: Unit, v: number) {
    const x = u.kx / v, z = u.kz / v; u.kx *= -0.18; u.kz *= -0.18; u.hold = Math.max(u.hold, 0.05); u.fig?.jar(-Math.cos(angle(Math.atan2(x, z) - u.yaw)) * 5, 0, 0); this.fx.dust(u.x + x * u.spec.r, u.y + 0.5, u.z + z * u.spec.r, 5, 0.3); this.audio.at('slam', u.x, u.y + 1, u.z, 0.42); if (!u.spec.boss) u.stun = Math.max(u.stun, 0.55 + v * 0.05);
    this.hurt(u, (v - 3.5) * 3.2, u.lastFrom, { dot: true, quiet: true }); if (u === this.hero) { this.hero.shake = Math.max(this.hero.shake, 0.5); this.haptics.give(0.9, 0.5, 160); } else if (u.lastFrom === this.hero) this.haptics.give(0.45, 0.3, 90, 0.03);
  }
  /** Round blow with falloff. */
  area(from: Unit, x: number, y: number, z: number, r: number, dmg: number, h: Hit) { for (const o of this.fighters) { if (!o.alive || o === from || o.side === from.side) continue; const d = len(o.x - x, o.z - z) - o.spec.r; if (d > r || Math.abs(o.y + 0.9 - y) > r * 0.8 + 1.6 || (o === this.hero && !o.grounded && o.y - y > 0.2)) continue; const l = len(o.x - x, o.z - z) || 1; this.hurt(o, dmg * (1 - Math.max(0, d / r) * 0.45), from, { ...h, dir: [(o.x - x) / l, (o.z - z) / l] }); } if (from.side === 0) this.war.hitGate(x, y, z, dmg, r); else if (this.works.list.length) this.works.hit(x, y, z, dmg, r * 0.7); }
  slam(from: Unit, x: number, z: number, r: number, dmg: number, h: Hit, c: RGB) { const y = this.solids.floor(x, z, from.y + 1); this.area(from, x, y + 0.9, z, r, dmg, h); this.wave(x, z, r * 1.25, c, 0.45); this.fx.emit(0, x, y + 0.2, z, { n: 14, v: r * 1.5, up: 0.8, s: r * 0.16, gs: 0.9, life: 1, c: [0.3, 0.26, 0.2], a: 0.55, r: r * 0.35 }); this.fx.emit(4, x, y + 0.2, z, { n: 14, v: 4, up: 4, s: 0.07, life: 0.9, g: 13, c: [0.13, 0.1, 0.07], r: r * 0.4 }); this.fx.flashLight(x, y + 1, z, r * 3, c.map((v) => v * 4) as RGB, 0.22); this.audio.at('slam', x, y, z, Math.min(1.3, 0.5 + r * 0.14)); const d = len(x - this.hero.x, z - this.hero.z); this.hero.shake = Math.max(this.hero.shake, clamp(1.1 - d / 24, 0, 1) * Math.min(1, r / 4)); }
  meteor(x: number, z: number, dmg: number, r: number, from: Unit) { this.falls.push({ x, z, t: 0, dmg, r, from }); this.audio.at('cast', x, this.base(x, z) + 20, z, 1); }

  /** What an edge finds there: plates, dry bones, stone, wood or flesh. */
  private stuff(t: Unit, part: Part): 'flesh' | 'bone' | 'stone' | 'metal' | 'wood' {
    const s = t.spec, P = s.parts; if (s.id === 'colossus') return 'stone'; if (s.id === 'dummy') return 'wood'; if (s.bone) return 'bone'; if (t.beast) return 'flesh'; if (part === 'shield') return 'metal';
    return part === 'head' ? (P.some((p) => /Helm|Hat|Crown/.test(p)) ? 'metal' : 'flesh') : part !== 'leg' && P.includes('guardian') ? 'metal' : 'flesh';
  }
  /** Both bodies stop dead for an instant where the edge bites, and the rest of the world goes on. */
  private bite(t: Unit, src: Unit | null, k: number) {
    if (t !== this.hero && t.dist > 28) return; t.hold = Math.max(t.hold, k * 1.2); if (src?.act && !(src.fig && src.fig.riding > 0)) src.hold = Math.max(src.hold, k);
  }
  hurt(t: Unit, raw: number, src: Unit | null, o: Hit): number {
    if (!t.alive || this.over) return 0; const h = this.hero; let dmg = raw, dir: [number, number] = o.dir ?? (src ? [Math.sin(src.yawTo(t)), Math.cos(src.yawTo(t))] : [0, 0]); const ey = t.y + t.tall * 0.62, at = o.at ?? [t.x - dir[0] * t.spec.r, ey, t.z - dir[1] * t.spec.r], C = o.cut, cv = C ? len3(C.vx, C.vy, C.vz) || 1 : 1, v3: RGB = C ? [(C.vx / cv) * 0.75 + dir[0] * 0.35, (C.vy / cv) * 0.55 + 0.3, (C.vz / cv) * 0.75 + dir[1] * 0.35] : [dir[0], 0.25, dir[1]], front = src ? Math.abs(angle(Math.atan2(-dir[0], -dir[1]) - t.yaw)) < 1.25 : false;
    if (t === h) {
      if (h.invuln > 0 && !o.dot) { if (h.dodge > 0 && src) h.perfect(); return 0; }
      if (h.blocking && front && !o.dot) {
        this.fx.hit(at[0], at[1], at[2], [-dir[0], 0.3, -dir[1]], 'metal', 1.3);
        if (h.parrying()) { h.riposte = 2.6; h.addFury(12); this.audio.at('parry', t.x, ey, t.z, 1); this.bite(h, src, 0.1); this.haptics.give(0.35, 1, 50); this.haptics.give(1, 0.6, 110, 0.1); this.slowmo(0.4, 0.35); this.hud.word('Desvío'); this.fx.flashLight(at[0], at[1], at[2], 8, [8, 6, 3], 0.2); if (src && !o.shot) { src.cancel(); src.stun = src.spec.boss ? 1 : 1.7; src.kx = -dir[0] * 4; src.kz = -dir[1] * 4; src.fig?.action('Hit_B', 0.9, false); src.flinch(-dir[0], -dir[1], at[0], at[2], 5); } return 0; }
        h.spend(o.heavy ? 38 : 9 + dmg * 0.55); this.audio.at('block', t.x, ey, t.z, 0.9); h.flinch(dir[0], dir[1], at[0], at[2], o.heavy ? 5 : 2.4); if (!o.shot) { this.bite(h, src, o.heavy ? 0.08 : 0.045); if (!o.heavy && !src?.spec.boss) src?.recoil(); } this.haptics.give(o.heavy ? 1 : 0.5, 0.75, o.heavy ? 170 : 90); t.kx += dir[0] * (o.push ?? 1) * 1.2; t.kz += dir[1] * (o.push ?? 1) * 1.2; h.shake = Math.max(h.shake, 0.35); h.rig.jolt(dir[0], dir[1], o.heavy ? 0.9 : clamp(raw / 40, 0.3, 0.6)); this.fx.hit(at[0], at[1], at[2], [-dir[0], 0.3, -dir[1]], h.def.id === 'arcanist' ? 'wood' : 'metal'); h.fig!.action('Block_Hit', 1.6, true); if (h.stamina <= 0) { h.blocking = false; h.stun = 1; this.hud.word('Guardia rota'); this.audio.play('break', 0.8); dmg *= 0.5; } else if (o.heavy) dmg *= 0.3; else return 0;
      }
      dmg *= (100 / (100 + h.stats.armor * 1.6)) * (h.cry > 0 ? 0.7 : 1) * (h.ult > 0 ? 0.6 : 1); if (h.has('thorns') && src && !o.dot) this.hurt(src, dmg * 0.5, h, { quiet: true, dot: true });
    } else {
      const m = t as Mob; if (m.asleep) { m.rouse(src, 0); return 0; } if (m.leave > 0) return 0;
      if (m.ward > 0 && !o.dot) { m.ward -= raw * (o.head || o.crit ? 1.3 : 1); m.lastHit = 0; m.barT = 5; m.lastFrom = src ?? m.lastFrom; this.fx.emit(5, at[0], at[1], at[2], { n: 5, v: 2.4, s: 0.12, life: 0.35, c: [0.35, 0.65, 1.7] }); if (src === h) { this.hud.number(t.x, t.y + t.tall + 0.15, t.z, Math.round(raw), 'ward'); this.hud.mark('hit'); } if (src?.side === 0) m.rouse(src, 20); if (m.ward <= 0) { m.ward = 0; m.stun = m.spec.boss ? 1.1 : 1.8; m.cancel(); this.audio.at('caeEscudo', t.x, ey, t.z, 1); this.word3(t, 'Escudo roto'); this.fx.emit(5, t.x, ey, t.z, { n: 34, v: 5, s: 0.16, life: 0.6, c: [0.35, 0.65, 1.7] }); this.fx.flashLight(t.x, ey, t.z, 9, [2, 4, 11], 0.3); } else this.audio.at('block', t.x, ey, t.z, 0.4); return 1; } if (t.side === 0) dmg /= this.war.might(); else if (m.elite === 'pétreo') dmg *= 0.62;
      if (t.blocking && front && !o.dot && !t.frozen && !(o.head && o.shot)) { if (!o.heavy) { dmg *= 0.22; t.poise += raw * 0.9; this.fx.hit(at[0], at[1], at[2], [-dir[0], 0.3, -dir[1]], 'metal'); this.audio.at('block', t.x, ey, t.z, 0.8); t.fig?.action('Block_Hit', 1.7, true); t.flinch(dir[0], dir[1], at[0], at[2], 2.6); if (!o.shot) { this.bite(t, src, 0.05); src?.recoil(); if (src === h) this.haptics.give(0.2, 1, 65); } if (t.poise > t.spec.poise * 2.2) { t.poise = 0; t.stun = 1.1; t.blocking = false; this.word3(t, 'Guardia rota'); } } else { t.blocking = false; t.stun = 1.3; dmg *= 1.15; this.audio.at('break', t.x, ey, t.z, 0.9); if (src === h) this.word3(t, 'Guardia rota'); } }
      if (t.frozen > 0 && !o.dot) { dmg *= 1.35; if (o.heavy) { t.frozen = 0; this.fx.emit(5, t.x, ey, t.z, { n: 24, v: 5, s: 0.12, life: 0.5, c: [0.6, 0.9, 1.3] }); this.audio.at('ice', t.x, ey, t.z, 0.8); } }
      if (o.head) dmg *= h.has('hunter') && src === h ? 3 : 1.7; if (o.crit) dmg *= 1.85; if (src === h && h.riposte > 0 && !o.dot) dmg *= 1.4 + (h.perks.parry ?? 0) * 0.2; if (m.spec.id === 'colossus' && !m.stun && !o.dot) dmg *= 0.75;
      if (src?.side === 0 && m.side !== 0) m.rouse(src, 20);
    }
    dmg = Math.max(0, dmg); t.hp -= dmg; t.lastFrom = src ?? t.lastFrom;
    if (!o.dot) {
      t.lastHit = 0; t.barT = 5; const f = t.fig ?? t.beast!, hard = o.crit || o.heavy, M = this.stuff(t, C?.part ?? 'chest'), low = t.y + t.tall * 0.5; f.flash = 1; this.fx.hit(at[0], at[1], at[2], v3, M, hard ? 1.6 : 1); if (M === 'metal' && dmg > 6) this.fx.hit(at[0], at[1], at[2], v3, 'flesh', 0.5); if (C) this.fx.slash(at, C, hard ? 1.5 : 1);
      this.audio.at(M === 'metal' ? 'placa' : M === 'bone' ? 'hueso' : M === 'stone' ? 'stone' : M === 'wood' ? 'hacha' : C && src?.fig && !src.fig.parts.includes('maul') && !src.beast ? 'corte' : 'flesh', at[0], at[1], at[2], clamp(0.5 + dmg / 70, 0.5, 1.1)); if (hard && !o.quiet) this.audio.at('mazo', at[0], at[1], at[2], 0.8);
      if (t === h && dmg > 5 && this.time - this.painT > 1.1) { this.painT = this.time; this.audio.cry(t, 'hurt', 0.7); } else if (t !== h && !t.beast && t.hp > 0 && t.voiceT <= 0 && Math.random() < (hard ? 0.75 : 0.22)) this.audio.cry(t, 'hurt', 0.6); const w = t === h ? 1 : Math.min(1.4, 30 / Math.max(14, t.spec.poise)), push = (o.push ?? 1) * w * 1.5; t.kx += dir[0] * push; t.kz += dir[1] * push; t.poise += dmg * (o.heavy ? 1.7 : 1) + (o.stun ?? 0) * 12;
      if (!o.quiet) { t.flinch(dir[0], dir[1], at[0], at[2], (hard ? 8 : 4.6) * Math.min(1, 0.5 + w * 0.5) * (at[1] < low - t.tall * 0.12 ? 0.6 : 1)); if (!o.shot) this.bite(t, src, hard ? 0.1 : 0.055); }
      if (t.poise > t.spec.poise * (t === h ? (h.ult > 0 ? 99 : 1.4) : 1) || (o.heavy && !t.spec.boss && t.spec.poise < 50)) { t.poise = 0; if (!t.spec.boss) { t.cancel(); t.stun = Math.max(t.stun, o.stun ?? 0.3); const back = Math.atan2(-dir[0], -dir[1]); if (o.heavy && !o.shot && !t.beast && t !== h && t.hp > 0 && t.spec.poise < 50 && (o.push ?? 1) >= 4 && Math.abs(angle(back - t.yaw)) < 1.3 && t.grounded) t.floored(back, 0.45 + (o.stun ?? 0.4)); else t.fig?.action((o.stun ?? 0) > 0.7 ? 'Hit_B' : 'Hit_A', 1.25, false, 0, 0.05); if (t === h && h.riding && o.heavy) h.dismount(true); } }
      if (src === h) { h.addFury(o.heavy ? 5 : 3); const leech = h.stats.leech / 100 + (h.thirst > 0 ? 0.14 : 0); if (leech && dmg > 0) h.hp = Math.min(h.max, h.hp + dmg * leech); if (h.stats.fire && t.alive) { t.burn = 2.5; t.burnDps = h.stats.fire * (1 + h.level * 0.05); } this.hud.number(t.x, t.y + t.tall + 0.15, t.z, Math.round(dmg), o.crit ? 'crit' : o.head ? 'head' : ''); this.hud.mark(t.hp <= 0 ? 'kill' : o.crit || o.head ? 'crit' : 'hit'); if (!o.quiet) this.haptics.give(o.shot ? 0.1 : hard ? 0.95 : 0.4, o.shot ? 0.35 : 0.7, o.shot ? 45 : t.hp <= 0 ? 170 : hard ? 140 : 75); if (!o.shot) { h.shake = Math.max(h.shake, o.heavy ? 0.42 : 0.2); h.rig.jolt(dir[0], dir[1], o.heavy ? 0.45 : 0.2); if (o.heavy || o.crit) h.rig.zoom.knock(-60); } if (o.crit && h.has('storm')) this.storm(t as Mob, dmg * 0.6); }
      if (t === h) { h.shake = Math.max(h.shake, clamp(dmg / 45, 0.2, 0.9)); h.rig.jolt(dir[0], dir[1], clamp(dmg / 22, 0.35, 1.3)); if (src) this.hud.from(angle(h.yawTo(src) - h.rig.heading)); this.engine.view.grade.hurt = Math.min(1, this.engine.view.grade.hurt + 0.25 + dmg / h.max); this.calm = 0; h.addFury(4); this.haptics.give(clamp(dmg / 34, 0.4, 1), 0.7, 130 + clamp(dmg * 4, 0, 140)); }
    }
    if (t.hp <= 0 && !(t.side === 1 && this.story.spare(t as Mob))) this.killed(t, src); return dmg;
  }
  private word3(t: Unit, s: string) { this.hud.number(t.x, t.y + t.tall + 0.35, t.z, s, 'word'); }
  private storm(t: Mob, dmg: number) { let from: Unit = t, n = 0; for (const m of this.mobs) { if (n >= 2 + +this.weather.live) break; if (m === t || !m.alive || m.side === 0 || m.distTo(from) > 9) continue; n++; for (let k = 0; k <= 10; k++) { const q = k / 10; this.fx.emit(2, from.x + (m.x - from.x) * q + (Math.random() - 0.5) * 0.4, from.y + 1.2 + (m.y - from.y) * q + (Math.random() - 0.5) * 0.4, from.z + (m.z - from.z) * q, { v: 0.1, s: 0.12, life: 0.16, c: [0.5, 0.75, 1.6] }); } this.fx.flashLight(m.x, m.y + 1.2, m.z, 9, [3, 5, 10], 0.15); this.hurt(m, dmg, this.hero, { stun: 0.5, quiet: true, dot: true }); this.audio.at('spark', m.x, m.y + 1, m.z, 0.8); from = m; } }

  killed(t: Unit, src: Unit | null) {
    const h = this.hero; t.hp = 0;
    if (t === h) { if (h.has('phoenix') && h.phoenix <= 0) { h.phoenix = 180; h.hp = h.max * 0.5; h.invuln = 2; this.fx.boom(h.x, h.y + 0.5, h.z, 3, [1, 0.5, 0.1]); this.area(h, h.x, h.y + 1, h.z, 6, 40 * h.damage(), { push: 9, stun: 1, heavy: true }); this.hud.word('Pluma de Fénix'); return; } h.die(); this.deadT = 0.01; this.audio.cry(h, 'fall', 0.8); this.audio.play('death', 0.8); this.slowmo(0.3, 1.4); return; }
    const m = t as Mob; m.die(); this.claims.delete(m); if (mineLast(this, m, src)) { this.slowmo(0.3, 0.5); h.rig.zoom.knock(-80); } if (this.beyond) { this.rift.slain(m, src === h || !src); return; } if (m.beast) this.audio.at('yelp', m.x, m.y + 1, m.z, 0.7); else this.audio.cry(m, 'fall', 0.75);
    if (m.side === 0) { this.hud.feed(`${m.title || m.name} ha caído`, 'bad'); this.war.fallen(m); return; }
    this.kills++; const lv = m.level, mult = (m.elite ? 2.6 : 1) * (1 + (h.perks.loot ?? 0) * 0.12), mine = src === h || !src; h.gain(Math.round(m.spec.xp * (1 + (lv - 1) * 0.16) * (m.elite ? 2 : 1) * (mine ? 1 : 0.6))); if (mine && src) { h.addFury(6); this.hud.feed(m.title || m.name, 'kill'); }
    const gold = Math.round(m.spec.gold * (1 + (lv - 1) * 0.14) * mult * (0.7 + Math.random() * 0.6)); if (gold > 0) this.drop({ kind: 'gold', n: gold }, m); const big = m.spec.boss || m.spec.id === 'captain' || m.spec.id === 'alpha', luck = (h.perks.loot ?? 0) + (m.spec.boss ? 3 : big ? 1.5 : m.elite ? 1 : 0); if (Math.random() < 0.1) this.drop({ kind: 'potion', n: 1 }, m); const sh = !h.arms.own.size || m.beast ? 0 : m.spec.boss ? 14 : m.spec.id === 'captain' ? 7 : m.elite ? 3 : Math.random() < 0.16 ? 1 : 0; if (sh) this.drop({ kind: 'shard', n: sh }, m); const n = m.spec.boss ? 3 : big ? 2 : m.elite ? 1 : Math.random() < 0.11 + (h.perks.loot ?? 0) * 0.03 ? 1 : 0; for (let i = 0; i < n; i++) this.drop({ kind: 'item', n: 1, item: makeItem(Math.max(1, Math.round((lv + h.level) / 2)), luck, undefined, m.spec.boss ? 3 : big ? 2 : m.elite ? 1 : 0) }, m);
    if (mine && src && h.has('nova')) { this.fx.boom(m.x, m.y + 0.8, m.z, 2.2, [1, 0.4, 0.08]); this.area(h, m.x, m.y + 1, m.z, 3.4, 22 * h.damage(), { push: 3, stun: 0.3, quiet: true, dot: false }); } if (m.elite === 'ardiente') { this.fx.boom(m.x, m.y + 0.6, m.z, 2.6, [1, 0.35, 0.06]); this.area(m, m.x, m.y + 1, m.z, 3.6, 20 * m.power, { push: 5, stun: 0.4 }); }
    if (m.spec.boss) { this.haptics.give(1, 1, 420); this.slowmo(0.25, 1.8); h.shake = 1; h.rig.stage(m, 2.8); this.audio.play('horn', 0.7); } this.war.slain(m); this.story.slain(m); this.errands.slain(m); this.tactics.fallen(m);
  }
  drop(d: Pick<Drop, 'kind' | 'n' | 'item'>, at: { x: number; y: number; z: number }) { const a = Math.random() * 6.28, v = 1.2 + Math.random() * 1.6; this.drops.push({ ...d, x: at.x, y: at.y + 1, z: at.z, vx: Math.sin(a) * v, vy: 3.4 + Math.random(), vz: Math.cos(a) * v, t: 0 }); }

  // ---- frame --------------------------------------------------------------------------------------------------------
  /** The hero stands for the lens while their gear is looked over. */ posing = false; private stand: [number, number] = [0, 0];
  /** Looks for a clear side to be seen from. */
  canPose() {
    const h = this.hero; if (this.mode !== 'fight' || h.dead || h.riding || !h.grounded || !h.fig) return false; let best = 0;
    for (const a of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, 3.1]) { const y = h.yaw + a, l = this.solids.ray(h.x, h.y + 1.3, h.z, Math.sin(y), 0.02, Math.cos(y), 4.6); if (l > best + 0.3) { best = l; this.stand = [y, l]; } if (l >= 4.5) break; } return best > 2.6;
  }
  /** One frame of that, with the rest of the world left as it was. */
  pose(real: number) {
    const h = this.hero, f = h.fig!, V = this.engine.view, C = V.camera, [a, free] = this.stand, s = Math.sin(a), c = Math.cos(a), d = Math.min(4.1, free - 0.4), o = 0.6 * Math.tan((36 * Math.PI) / 360) * d * C.aspect, room = this.solids.ray(h.x + s * d, h.y + 1.3, h.z + c * d, c, 0, -s, o + 0.3), q = Math.min(o, room - 0.3);
    C.position.set(h.x + s * d + c * q, h.y + 1.3, h.z + c * d - s * q); C.fov = 36; C.rotation.set(-0.05, a, 0, 'YXZ'); C.updateProjectionMatrix(); V.lens.focus = d; V.lens.near = 0; V.lens.far = 0.3; U.uGaze.value.w = 0;
    this.time += real; h.palms.arms.hide(); f.parts = h.def.parts; f.eyes = 0; f.veil = 0; f.yaw = a + 0.35; f.pitch = 0; f.headYaw = -0.2; f.headPitch = 0; f.twist = 0; f.hipYaw = 0; f.stopAction(0.1); f.play('Stand', 0.2); this.engine.cast.begin(); f.update(real, 3, true, this.time); f.submit(400); this.engine.cast.end();
  }
  update(real: number) {
    const h = this.hero, V = this.engine.view, C = V.camera; let dt = real; if ((this.slowT -= real) > 0) dt *= this.slow; if ((this.freeze -= real) > 0) dt *= 0.04; this.time += dt; this.played += real; this.pathBudget = 2; this.input.sens = this.settings.sens; this.input.invert = this.settings.invert;
    this.eye.copy(C.position); this.lines = this.engine.view.lines; this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse)); this.engine.cast.begin(); const F = this.fighters; F.length = 0; F.push(h); for (const m of this.mobs) F.push(m);
    for (const m of this.claims) if (!m.alive || (!m.act && m.cool > 0.25 && m.cool < 1.4) || m.target !== h || m.distTo(h) > 40) this.claims.delete(m);
    for (let k = this.soon.length - 1; k >= 0; k--) if ((this.soon[k].t -= dt) <= 0) this.soon.splice(k, 1)[0].f();
    // from above, keys and clicks move the view and give orders: none of them reaches the hero's hands
    const hands = this.input.enabled; if (this.mode === 'command') this.input.enabled = false; h.update(dt, real); this.input.enabled = hands; let i = 0, heat = false; for (const m of this.mobs) { if (m.update(dt)) this.mobs[i++] = m; else m.dispose(); if (m.alive && m.side !== 0 && m.target && m.alert > 0 && m.dist < 46) heat = true; } this.mobs.length = i; this.calm = heat ? 0 : this.calm + real;
    this.fly(dt); this.loot(dt); if (this.rift.on) this.rift.update(dt, real); else { this.war.update(dt, real); this.works.update(dt); this.fauna.update(dt); this.tactics.update(dt); this.errands.update(dt); } this.story.update(dt, real); if (this.mode === 'command') this.command(real); else U.uClear.value.w = Math.max(0, U.uClear.value.w - real * 3); if (this.rift.on) this.rooms.shut(); else this.rooms.update(dt, real);
    this.marks(); this.engine.cast.end();
    const night = this.engine.sky.isNight; const hours = this.beyond ? 0 : (dt / 62) * (night ? 1.7 : 1); this.weather.update(dt, hours); this.turn(hours); if (this.beyond) this.rift.sky(); DAY.value = T.MathUtils.smoothstep(U.uSunCol.value.x, 0.6, 2.6);
    this.focus.set(h.x, h.y, h.z); if (this.mode === 'command') this.focus.set(this.cmd.x, this.ground.y(this.cmd.x, this.cmd.z), this.cmd.z); else { const a = this.mode === 'fight' ? h.rig.heading : C.rotation.y - Math.PI, k = 9 * Math.cos(C.rotation.x); this.focus.x += Math.sin(a) * k; this.focus.z += Math.cos(a) * k; }
    V.grade.hurt = Math.max(h.hp < h.max * 0.28 && !h.dead ? 0.3 + 0.12 * Math.sin(this.time * 5) : 0, V.grade.hurt - real * 1.2); V.grade.focus += ((h.focus > 0 && this.slowT > 0 ? 1 : 0) - V.grade.focus) * Math.min(1, real * 9); V.grade.saturation = h.dead ? 0.25 : 1;
    this.fx.update(dt, C.position); this.bolts.update(dt); this.cracks.update(); this.audio.update(real);
    if (this.deadT > 0 && (this.deadT += real) > 4.2) this.revive(); if ((this.saveT -= real) <= 0) { this.saveT = 12; if (h.alive) this.store(); }
  }
  private revive() { if (this.rift.on) { this.deadT = 0; this.rift.fell(); return; } this.rise(); const h = this.hero, p = this.war.refuge(h.x, h.z), lost = Math.round(this.war.res.gold * 0.1); this.war.res.gold -= lost; h.place(p[0], this.ground.y(p[0], p[1]), p[1]); h.potions = Math.max(h.potions, 2); for (const m of this.mobs) if (m.side !== 0) { m.target = null; m.alert = 0; } this.claims.clear(); this.hud.fade(); this.hud.banner(p[2], lost ? `Has perdido ${lost} de oro` : 'Vuelves a levantarte'); }

  /** Puts the hero back on their feet, wherever they are. */
  rise() { const h = this.hero; this.deadT = 0; h.dead = 0; h.hp = h.max; h.stamina = h.maxStamina; h.fig!.stopAction(0.01); h.fig!.glow = 0; h.vx = h.vz = h.vy = h.kx = h.kz = 0; h.stun = h.down = h.frozen = h.burn = 0; h.invuln = 3; h.agile.reset(); }

  private marks() {
    const f = this.fx, h = this.hero, deep = this.beyond; for (const m of this.mobs) {
      if (!m.alive || m.leave > 0) continue; const a = m.act, y = deep ? m.y : undefined; if (a?.s.laser && !a.fired && m.target) { const t = m.target, o = { x: 0, y: 0, z: 0 }, left = a.at - a.t; if (left > 0.28) a.aim = [t.x + t.vx * 0.05, t.y + t.tall * 0.62, t.z + t.vz * 0.05]; this.tip(m.fig!, 'L', 0, o); const dx = a.aim![0] - o.x, dy = a.aim![1] - o.y, dz = a.aim![2] - o.z, d = len3(dx, dy, dz) || 1, l = this.solids.ray(o.x, o.y, o.z, dx / d, dy / d, dz / d, 110, !deep), k = l / d; this.bolts.line(o.x, o.y, o.z, o.x + dx * k, o.y + dy * k, o.z + dz * k, left > 0.28 ? 0.012 : 0.03, [1.5, 0.12, 0.3], L.laser, clamp(a.t / a.at, 0.2, 1)); }
      if (a && !a.fired && m.side !== 0 && m.dist < 60 && (a.s.heavy || a.s.aoe || a.s.arc > 3) && !a.s.kind) { const k = clamp(a.t / a.at, 0, 1), s = Math.sin(m.yaw), c = Math.cos(m.yaw); if (a.s.aoe) { const R = this.ahead(m, a.s); f.rings.push({ x: m.x + s * R, z: m.z + c * R, y, r: a.s.aoe, k: 1, fill: k, c: [1, 0.16, 0.05], a: 0.75 }); } else if (a.s.arc > 3) f.rings.push({ x: m.x, z: m.z, y, r: (a.arc?.reach ?? 1.5) * m.spec.scale + 0.3, k: 1, fill: k, c: [1, 0.16, 0.05], a: 0.75 }); else f.rings.push({ x: m.x, z: m.z, y, r: a.s.reach + 0.5, k: 3, fill: k, yaw: m.yaw, c: [1, 0.2, 0.06], a: 0.7 }); }
      if (m.spec.boss || m.asleep) continue; const show = this.mode === 'command' || (m.barT > 0 && m.dist < 45) || (m.side === 0 && m.hp < m.max * 0.7 && m.dist < 30) || (m.elite && m.dist < 26) || h.aimUnit === m; if (show) f.bars.push({ x: m.x, y: m.y + m.tall + 0.32, z: m.z, w: m.elite || m.spec.id === 'captain' ? 1.5 : 1, v: m.hp / m.max, g: 0, c: m.side === 0 ? [0.14, 0.42, 0.85] : m.elite ? [0.95, 0.5, 0.06] : [0.72, 0.055, 0.03], a: 0.95 }); if (show && m.ward > 0) f.bars.push({ x: m.x, y: m.y + m.tall + 0.46, z: m.z, w: 1.2, v: m.ward / m.wardMax, g: 0, c: [0.2, 0.5, 1.2], a: 0.95 });
      if (m.selected) f.rings.push({ x: m.x, z: m.z, r: 0.62, k: 0, fill: 0, c: [0.35, 0.75, 1.2], a: 0.9 });
    }
    for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]; w.t += 1 / 60; if (w.t > w.m) { this.waves.splice(i, 1); continue; } f.rings.push({ x: w.x, z: w.z, y: w.y, r: w.r, k: 2, fill: Math.pow(w.t / w.m, 0.6), c: w.c, a: 1 }); }
    if (h.cds[1] > 0 && h.def.id === 'arcanist') return; if (h.def.id === 'arcanist' && this.input.down('Digit2') && !this.works.pick) { const p = h.groundAim(38); f.rings.push({ x: p.x, z: p.z, y: deep ? this.base(p.x, p.z) : undefined, r: 5.2, k: 4, fill: 0, c: [1, 0.5, 0.15], a: 0.9 }); }
  }

  private fly(dt: number) {
    const { q, q2, Z, v, e: eul, qa, at, zero, id } = FLY, cast = this.engine.cast; let boulder = 0;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt; s.vy -= s.g * dt; const sp = len3(s.vx, s.vy, s.vz) || 1, st = sp * dt, ux = s.vx / sp, uy = s.vy / sp, uz = s.vz / sp; let end = s.life <= 0;
      if (s.back) { const h = s.from, dx = h.x - s.x, dy = h.y + 1.2 - s.y, dz = h.z - s.z, d = len3(dx, dy, dz); if (d < 1) end = true; else { s.vx = (dx / d) * 30; s.vy = (dy / d) * 30; s.vz = (dz / d) * 30; } }
      const wall = s.back ? st + 1 : this.solids.ray(s.x, s.y, s.z, ux, uy, uz, st, true); let hit: Unit | null = null, ht = Math.min(st, wall), head = false;
      for (const o of this.fighters) { if (!o.alive || o.side === s.from.side || s.hit.has(o) || o.hidden) continue; const cy = clamp(s.y, o.y + 0.2, o.y + o.tall), dx = o.x - s.x, dy = cy - s.y, dz = o.z - s.z, t = clamp(dx * ux + dy * uy + dz * uz, 0, st), ex = ux * t - dx, ez = uz * t - dz, py = s.y + uy * t, r = o.spec.r + (s.k === 'arrow' ? 0.06 : s.k === 'rock' ? 0.7 : 0.2); if (ex * ex + ez * ez < r * r && py > o.y - 0.1 && py < o.y + o.tall + 0.12 && t <= ht) { ht = t; hit = o; head = py > o.y + o.tall * 0.84; } }
      s.x += ux * ht; s.y += uy * ht; s.z += uz * ht;
      if (hit) { s.hit.add(hit); this.hurt(hit, s.dmg, s.from, { push: s.push, stun: s.stun, heavy: s.k === 'rock' || s.k === 'lance', crit: s.crit, head: head && !hit.spec.boss, dir: [ux, uz], at: [s.x, s.y, s.z], shot: true }); if (s.from === this.hero && s.k === 'orb') { hit.burn = Math.max(hit.burn, 1.6); hit.burnDps = s.dmg * 0.12; } if (!s.pierce) end = true; }
      else if (wall < st - 1e-3) { if (s.from.side === 1 && this.works.list.length) this.works.hit(s.x, s.y, s.z, s.dmg * 0.7, 0.4); if (s.from.side === 0) this.war.hitGate(s.x, s.y, s.z, s.dmg * 0.7); if (s.k === 'axe' && !s.back) { s.back = true; s.hit.clear(); this.fx.hit(s.x, s.y, s.z, [-ux, 0.3, -uz], 'stone'); this.audio.at('block', s.x, s.y, s.z, 0.5); } else { end = true; if (s.k === 'arrow') { this.fx.hit(s.x, s.y, s.z, [-ux, 0.4, -uz], 'wood', 0.6); this.audio.at('thud', s.x, s.y, s.z, 0.5); } } }
      if (s.from.side === 0 && !this.beyond && this.fauna.strike(s.x, s.y, s.z, 0.35) && !s.pierce) end = true;
      if (s.k === 'axe' && !s.back && s.life < 3.1) { s.back = true; s.hit.clear(); }
      if (s.k === 'orb') { this.fx.emit(2, s.x, s.y, s.z, { n: 2, v: 0.4, s: 0.13, life: 0.22, c: [1, 0.42, 0.1] }); this.fx.lamps.push({ x: s.x, y: s.y, z: s.z, r: 8, c: [5, 2, 0.4] }); if (end) { this.fx.boom(s.x, s.y - 0.4, s.z, 0.7, [1, 0.45, 0.12]); this.audio.at('burst', s.x, s.y, s.z, 0.5); } }
      else if (s.k === 'lance') { this.fx.emit(5, s.x, s.y, s.z, { n: 3, v: 0.5, s: 0.16, life: 0.4, c: [0.5, 0.85, 1.4] }); this.fx.lamps.push({ x: s.x, y: s.y, z: s.z, r: 10, c: [1.5, 3, 6] }); if (hit && !hit.spec.boss) hit.frozen = Math.max(hit.frozen, 1.1); if (end) this.fx.boom(s.x, s.y - 0.4, s.z, 1, [0.5, 0.8, 1.4]); }
      else if (s.k === 'ember') { this.fx.emit(2, s.x, s.y, s.z, { n: 2, v: 0.5, s: 0.2, life: 0.35, c: [1, 0.22, 0.04] }); this.fx.lamps.push({ x: s.x, y: s.y, z: s.z, r: 9, c: [6, 1.4, 0.2] }); if (end) { this.fx.boom(s.x, s.y - 0.4, s.z, 1.3, [1, 0.3, 0.05]); this.audio.at('burst', s.x, s.y, s.z, 0.8); if (!hit) this.area(s.from, s.x, s.y, s.z, s.blast, s.dmg * 0.6, { push: 3 }); } }
      else if (s.k === 'rock') { if (Math.random() < 0.6) this.fx.dust(s.x, s.y, s.z, 1, 0.5); const m = this.boulders[boulder++]; if (m) { m.visible = true; m.position.set(s.x, s.y, s.z); m.scale.setScalar(0.75); m.rotation.set(s.life * 5, s.life * 3, 0); (m.material as T.ShaderMaterial).uniforms.uHot.value.w = 0; } if (end) this.slam(s.from, s.x, s.z, s.blast, s.dmg * 0.8, { push: 7, stun: 0.7, heavy: true }, [1, 0.7, 0.4]); }
      if (s.row >= 0) { at[0] = s.x; at[1] = s.y; at[2] = s.z; q.setFromUnitVectors(Z, v.set(s.vx, s.vy, s.vz).normalize()); if (s.k === 'arrow') { q.toArray(qa); cast.write(s.row, 0, qa, 0, at, 0, id, zero, 1.05); cast.push('arrow', s.row, 0); } else { q.setFromEuler(eul.set(s.life * 22, Math.atan2(s.vx, s.vz), 0, 'YXZ')).multiply(q2.fromArray(cast.data.restQ, 44)); q.toArray(qa); cast.write(s.row, 11, qa, 0, at, 0, cast.data.restQ, cast.data.restP, 1.1); cast.push('axe', s.row, 0); this.fx.trail(s, s.x, s.y - 0.2, s.z, s.x, s.y + 0.3, s.z, [1, 0.5, 0.25]); } cast.set(s.row, 0, 1, 1, 1, 0); cast.set(s.row, 1, 0, 0, 0, 0); }
      if (end) { if (s.row >= 0) cast.release(s.row); this.fx.endTrail(s); this.shots.splice(i, 1); }
    }
    for (let i = this.falls.length - 1; i >= 0; i--) { const f = this.falls[i], T1 = 1.05; f.t += dt; const k = f.t / T1, y = this.base(f.x, f.z), m = this.boulders[boulder++], X = f.x - (1 - k) * 16, Y = y + (1 - k) * 44; this.fx.rings.push({ x: f.x, z: f.z, y: this.beyond ? y : undefined, r: f.r, k: 1, fill: k, c: [1, 0.45, 0.1], a: 0.8 }); this.fx.emit(2, X, Y, f.z, { n: 4, v: 1.4, s: 0.7, gs: -0.6, life: 0.5, c: [1, 0.35, 0.06], r: 0.6 }); this.fx.emit(0, X, Y, f.z, { n: 1, v: 0.6, s: 0.8, gs: 1.2, life: 1, c: [0.12, 0.1, 0.09], a: 0.6 }); this.fx.lamps.push({ x: X, y: Y, z: f.z, r: 24, c: [14, 5, 1] }); if (m) { m.visible = true; m.position.set(X, Y, f.z); m.scale.setScalar(1.15); m.rotation.set(f.t * 4, f.t * 3, 0); (m.material as T.ShaderMaterial).uniforms.uHot.value.w = 1; } if (k >= 1) { this.falls.splice(i, 1); this.fx.boom(f.x, y + 0.4, f.z, 4, [1, 0.42, 0.1]); this.slam(f.from, f.x, f.z, f.r, f.dmg, { push: 10, stun: 1.2, heavy: true }, [1, 0.45, 0.12]); for (const o of this.mobs) if (o.alive && o.side !== 0 && len(o.x - f.x, o.z - f.z) < f.r) { o.burn = 4; o.burnDps = f.dmg * 0.09; o.lastFrom = f.from; } } }
    for (; boulder < this.boulders.length; boulder++) this.boulders[boulder].visible = false;
  }

  private loot(dt: number) {
    const h = this.hero; for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]; d.t += dt; const f = this.solids.floor(d.x, d.z, d.y + 0.5) + 0.12; if (d.y > f || d.vy > 0) { d.vy -= 14 * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.y = Math.max(f, d.y + d.vy * dt); }
      const dist = len(d.x - h.x, d.z - h.z), c = (d.kind === 'item' ? RARITY[d.item!.rarity].rgb : d.kind === 'gold' ? [1, 0.68, 0.2] : d.kind === 'shard' ? [1.4, 0.4, 0.08] : [1, 0.12, 0.1]) as unknown as RGB; if (dist < 90) { if (d.kind === 'item') this.fx.beams.push({ x: d.x, y: d.y - 0.1, z: d.z, h: 2.2 + d.item!.rarity * 2.2, w: 0.2 + d.item!.rarity * 0.05, c, a: 0.5 + d.item!.rarity * 0.18 }); if (Math.random() < dt * (d.kind === 'item' ? 14 : 8)) this.fx.emit(d.kind === 'item' ? 5 : 2, d.x, d.y + 0.05, d.z, { v: 0.15, up: 0.5, s: d.kind === 'item' ? 0.1 : 0.06, life: 0.6, c, r: 0.12 }); }
      if (d.t > 0.5 && h.alive && dist < (d.kind === 'item' ? 1.5 : this.beyond ? 7 : 4) && Math.abs(d.y - h.y) < 2.5) {
        if (d.kind !== 'item' && dist > 0.9) { d.x += (h.x - d.x) * Math.min(1, dt * 9); d.z += (h.z - d.z) * Math.min(1, dt * 9); continue; } if (d.kind === 'potion' && h.potions >= h.maxPotions) { if (d.t > 90) this.drops.splice(i, 1); continue; }
        if (d.kind === 'gold') { this.war.res.gold += d.n; this.hud.toast(`+${d.n} de oro`, 'gold'); this.audio.play('coin', 0.4); } else if (d.kind === 'shard') { h.arms.shards += d.n; this.hud.toast(d.n === 1 ? 'Una esquirla' : `${d.n} esquirlas`, 'ember'); this.audio.play('spark', 0.4); } else if (d.kind === 'potion') { h.potions++; this.hud.toast('Poción de vida', 'red'); this.audio.play('drink', 0.3); } else this.take(d.item!); this.drops.splice(i, 1);
      } else if (d.t > 240) this.drops.splice(i, 1);
    }
  }
  take(it: Item) { const h = this.hero; if (h.bag.length >= 24) { const low = [...h.bag].sort((a, b) => worth(a) - worth(b))[0]; if (worth(low) > worth(it)) { this.war.res.gold += worth(it); this.hud.toast(`Bolsa llena: ${it.name} por ${worth(it)} de oro`, 'gold'); return; } h.bag.splice(h.bag.indexOf(low), 1); this.war.res.gold += worth(low); } if (!h.gear[it.slot]) { h.gear[it.slot] = it; h.refresh(); this.hud.item(it, true); } else { h.bag.push(it); this.hud.item(it, false); } this.audio.play(it.rarity > 2 ? 'rare' : 'pick', 0.6); }

  // ---- command view -----------------------------------------------------------------------------------------------------
  toggleCommand() { if (this.hero.dead || this.hero.rig.staging || this.rift.on || this.mode === 'talk') return; if (this.works.pick) this.works.choose(null); this.hero.halt(); if (this.mode === 'fight') { if (this.hero.riding) this.hero.dismount(); this.hero.arms.draw(null); this.cmd.tail = true; this.cmd.grab = null; this.input.roam = true; this.mode = 'command'; this.cmd.x = this.hero.x; this.cmd.z = this.hero.z; this.cmd.yaw = this.hero.camYaw; this.cmd.h = Math.min(this.cmd.h, 34); this.input.release(); this.input.mx = innerWidth / 2; this.input.my = innerHeight / 2; } else { this.input.roam = this.input.lasso = false; this.mode = 'fight'; for (const m of this.mobs) m.selected = false; this.input.lock(); } this.hud.command(this.mode === 'command'); }
  private command(real: number) {
    const I = this.input, c = this.cmd, still = !!this.works.pick, edge = !I.touch && !I.pad && I.inside, ax = clamp(+(I.down('KeyD') || I.down('ArrowRight') || (edge && I.mx > innerWidth - 3)) - +(I.down('KeyA') || I.down('ArrowLeft') || (edge && I.mx < 3)) + I.stick[0], -1, 1), ay = clamp(+(I.down('KeyW') || I.down('ArrowUp') || (edge && I.my < 3)) - +(I.down('KeyS') || I.down('ArrowDown') || (edge && I.my > innerHeight - 3)) + I.stick[1], -1, 1), v = c.h * (I.down('ShiftLeft') ? 2.2 : 1.1) * real, s = Math.sin(c.yaw), k = Math.cos(c.yaw); c.x = clamp(c.x + (s * ay - k * ax) * v, -1450, 1450); c.z = clamp(c.z + (k * ay + s * ax) * v, -1450, 1450); if (I.down('KeyQ')) c.yaw += real * 1.6; if (I.down('KeyE')) c.yaw -= real * 1.6; c.h = clamp(c.h * (1 + (still ? 0 : I.wheel) * 0.12) * I.pinch, 13, 130); c.yaw += I.twist;
    // a finger, or the wheel of the mouse held down, takes hold of the ground: it stays under the hand
    let gx = I.touch ? I.dx / 2.1 : 0, gy0 = I.touch ? I.dy / 2.1 : 0; if (I.has('M1')) { if (c.grab) { gx = I.mx - c.grab[0]; gy0 = I.my - c.grab[1]; } c.grab = [I.mx, I.my]; } else c.grab = null;
    if (gx || gy0) { const q = (1.151 * c.h) / innerHeight, a = gx * q, b = (gy0 * q) / 0.773; c.x += k * a + s * b; c.z += k * b - s * a; } if (gx || gy0 || ax || ay) c.tail = false; if (I.hit('Space')) c.tail = true; if (c.tail) { const f = 1 - Math.exp(-7 * real); c.x += (this.hero.x - c.x) * f; c.z += (this.hero.z - c.z) * f; }
    U.uClear.value.set(c.x + s * c.h * 0.1, c.z + k * c.h * 0.1, 20 + c.h * 0.85, Math.min(1, U.uClear.value.w + real * 3));
    const C = this.engine.view.camera, gy = Math.max(0, this.ground.y(c.x, c.z)), back = c.h * 0.82, y = gy + c.h; C.fov += (48 - C.fov) * 0.2; const tx = c.x - s * back, tz = c.z - k * back, ty = Math.max(y, this.ground.y(tx, tz) + 6), l = Math.min(1, real * (gx || gy0 ? 40 : 11)); C.position.x += (tx - C.position.x) * l; C.position.y += (ty - C.position.y) * l; C.position.z += (tz - C.position.z) * l; C.rotation.set(-Math.atan2(c.h, back), c.yaw + Math.PI, 0, 'YXZ');
  }
  /** Ground or foe beneath a screen point. */
  under(mx: number, my: number): { x: number; z: number; y: number; unit: Mob | null } { const C = this.engine.view.camera, v = new T.Vector3((mx / innerWidth) * 2 - 1, -(my / innerHeight) * 2 + 1, 0.5).unproject(C).sub(C.position).normalize(), t = this.solids.ray(C.position.x, C.position.y, C.position.z, v.x, v.y, v.z, 600), p = C.position.clone().addScaledVector(v, t); let unit: Mob | null = null, b = 1; for (const m of this.mobs) { if (!m.alive || m.hidden) continue; const s = this.screen(m.x, m.y + 0.9, m.z), top = s && this.screen(m.x, m.y + 2.4, m.z); if (!s || !top) continue; const d = len(s[0] - mx, s[1] - my) / Math.max(m.side === 0 ? 24 : 20, len(top[0] - s[0], top[1] - s[1])); if (d < b) { b = d; unit = m; } } return { x: p.x, y: p.y, z: p.z, unit }; }
  screen(x: number, y: number, z: number): [number, number] | null { const v = new T.Vector3(x, y, z).project(this.engine.view.camera); return v.z > 1 || v.z < -1 ? null : [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; }
  spawn(id: string, side: Side, x: number, z: number, level = 1, y?: number) { const m = new Mob(this, id, side, x, z, y, level); this.mobs.push(m); return m; }
  dispose() { this.input.dispose(); this.audio.dispose(); }
}
