import { Builder, M } from '../gfx/build.js';
import { barrel, cart, crate, woodpile } from '../world/props.js';
import { len, len3 } from '../world/metric.js';
import type { Game } from './game.js';
import type { Hero } from './hero.js';
import { COARSE } from './input.js';
import { MANNERS, type Mob, type Unit } from './unit.js';
import { WEAR } from './wear.js';
import type { Zone } from './war.js';

export type Res = 'gold' | 'wood' | 'iron';
export const RES: Res[] = ['wood', 'iron', 'gold'], RES_NAME: Record<Res, string> = { gold: 'oro', wood: 'madera', iron: 'hierro' };
/** Where something can be gathered: a tree or a boulder. Trees keep their own index; boulders count down from −1. */
export interface Source { id: number; res: Res; x: number; z: number; /** Radius of the trunk or the stone. */ r: number }
export interface Gather { kind: 'gather'; res: Res; at: Source; /** Where the worker stands. */ x: number; z: number; state: 'go' | 'work' | 'carry'; t: number; beat: number; blows: number; load: number; to: Depot | null; /** Seconds a whole trip takes, measured. */ loop: number; since: number; /** Seconds a leg may take before something must be wrong. */ due: number; /** Where it was a while ago, to notice when it is stuck. */ px?: number; pz?: number; still?: number }
export interface Depot { zone: Zone; x: number; z: number }
/** What a worker keeps between sessions: resource and place. */
export type Job = [Res, number, number];
type P2 = [number, number];

/** What fits on a back, blows to fill it and seconds between them. */
export const LOAD: Record<Res, number> = { wood: 5, iron: 4, gold: 3 };
const BLOWS = 9, BEAT = 1.2, SOLDIER = 1.5, REACH = 200, PACE = 3.1, CHOP = '1H_Melee_Attack_Chop', spare = (d: number) => 25 + d * 0.9;
const ARMS = new Set(['sword', 'shield', 'spear', 'bow', 'axe', 'maul']);
/** The angle of a boulder also tells what it holds: the shader paints the vein from the same number. */
export const VEIN = 5.2, BIG = 0.62;

/** Everyone who fetches and carries: villagers above all, soldiers when they are told to. */
export class Crew {
  readonly stones: Source[] = []; readonly depots: Depot[] = []; private readonly bad = new Set<number>(); private shine: Source[] = []; private lookT = 0; private tick = 0;
  /** What the hero is looking at, if anyone could be sent to it. */ sight: Source | null = null;
  constructor(private readonly g: Game) {
    const R = g.ground.data.rocks; for (let i = 0; i < R.length; i += 4) if (R[i + 2] >= BIG && g.ground.y(R[i], R[i + 1]) > -0.3) this.stones.push({ id: -1 - i / 4, res: R[i + 3] > VEIN ? 'gold' : 'iron', x: R[i], z: R[i + 1], r: R[i + 2] * 0.82 });
  }

  // ---- people -----------------------------------------------------------------------------------------------
  /** Villagers in the player's service. */
  hands() { return this.g.mobs.filter((m) => m.side === 0 && m.alive && m.spec.id === 'peasant'); }
  /** Villagers and soldiers alike, leaving out those on towers. */
  all() { return this.g.mobs.filter((m) => m.side === 0 && m.alive && !m.post); }
  cap() { const w = this.g.war; return 4 + w.held() * 2 + w.count('farm') * 2; }
  at(res: Res) { return this.all().filter((m) => m.order?.kind === 'gather' && m.order.res === res); }
  /** What the workers bring in a minute, from the time each trip takes them. */
  rate(res: Res) { let n = 0; for (const m of this.g.mobs) if (m.side === 0 && m.alive && m.order?.kind === 'gather' && m.order.res === res) n += (LOAD[res] * 60) / m.order.loop; return n; }
  /** A villager who lives here starts working for the player. */
  hire(f: Unit | null, x: number, z: number, look = Math.floor(Math.random() * WEAR.length), name?: string): Mob {
    const g = this.g, m = g.war.enlist('peasant', x, z, 1, name), w = WEAR[look % WEAR.length]; m.look = look; m.manner = MANNERS[w.kind]; m.fig!.parts = [w.body, w.head]; m.fig!.tint = w.tint; m.fig!.scale = w.scale; m.fig!.cape = false; m.garb = [...m.fig!.parts];
    if (f) { m.yaw = f.yaw; m.y = f.y; } return m;
  }
  /** Says why when nobody else can be taken on. */
  room(quiet = false) { if (this.hands().length < this.cap()) return true; if (!quiet) { this.g.hud.toast('No puedes mantener a más campesinos: libera lugares o levanta granjas'); this.g.audio.play('deny', 0.4); } return false; }
  /** One more, or one less, on a task. */
  assign(res: Res, more: boolean) {
    const g = this.g, w = g.war; if (!more) { const l = this.at(res), m = l.find((o) => o.spec.id !== 'peasant') ?? l[l.length - 1]; if (m) { const d = this.near(m.x, m.z); m.order = d ? { kind: 'hold', x: d.x + Math.random() * 3 - 1.5, z: d.z + Math.random() * 3 } : { kind: 'follow' }; m.path = null; } return; }
    let m: Mob | undefined = this.hands().filter((o) => o.order?.kind !== 'gather').sort((a, b) => a.distTo(g.hero) - b.distTo(g.hero))[0];
    if (!m) { if (!this.room()) return; const f = w.neighbour(g.hero, 60), at = w.here, z = at?.owner === 0 ? at : null, p = f ? [f.x, f.z] : (z && w.spot(z, 0.5)) ?? [g.hero.x + 2, g.hero.z]; m = this.hire(f, p[0], p[1], f?.look, f?.soul.name); if (f) { g.errands.gone.add(f.soul.name); w.leave(f); } g.audio.play('recruit', 0.5); }
    this.send([m], res);
  }

  // ---- places ------------------------------------------------------------------------------------------------
  /** Nearest pile the player owns. */
  near(x: number, z: number): Depot | null { let b: Depot | null = null, s = 1e9; for (const d of this.depots) { if (d.zone.owner !== 0) continue; const l = len(d.x - x, d.z - z); if (l < s) { s = l; b = d; } } return b; }
  /** Logs, crates and a cart where everything gathered nearby ends up. */
  pile(z: Zone) {
    if (this.depots.some((d) => d.zone === z)) return; const g = this.g, S = g.solids, G = g.ground, stone = this.stones.map((s) => ({ s, d: len(s.x - z.p.x, s.z - z.p.z) })).filter((o) => o.d > z.p.r * 0.8).sort((a, b) => a.d - b.d)[0], base = stone ? Math.atan2(stone.s.x - z.p.x, stone.s.z - z.p.z) : 0;
    const flat = (x: number, q: number) => { const y = G.y(x, q); if (y < 0.6 || S.blocked(x, q, 2.6, y, 2) || z.spots.plots.some((p) => len(p[0] - x, p[1] - q) < 9) || G.road(x, q) > 0.6) return false; for (let k = 0; k < 6; k++) { const a = k * 1.047, u = x + Math.sin(a) * 3.4, v = q + Math.cos(a) * 3.4; if (!g.nav.open(u, v) || Math.abs(G.y(u, v) - y) > 0.8) return false; } return true; };
    for (const k of [0.62, 0.74, 0.5, 0.86, 0.38]) for (let i = 0; i < 22; i++) {
      const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.29, x = z.p.x + Math.sin(a) * z.p.r * k, q = z.p.z + Math.cos(a) * z.p.r * k; if (!flat(x, q)) continue;
      const n = g.war.zones.indexOf(z), b = new Builder(S, x, G.y(x, q), q, a, 2000 + n, n + 31), up = (u: number, v: number) => b.ground(u, v); b.firm = true; b.in(-1.9, up(-1.9, -0.6), -0.6, 1.57, () => woodpile(b, 3, 2.4, 0.2)); b.in(1.9, up(1.9, -1.1), -1.1, 0.35, () => cart(b)); crate(b, -0.2, -1.9, 0.75); crate(b, 0.7, -2.2, 0.6); crate(b, 0.1, -2, 0.5, up(0, -2) + 0.76); barrel(b, -1.1, -2.1);
      for (let j = 0; j < 7; j++) { const c = j * 0.9, r = 0.2 + b.r() * 0.45; b.box(-0.4 + Math.sin(c) * r, up(0, 0.1) - 0.05, -0.5 + Math.cos(c) * r, 0.24 + b.r() * 0.14, 0.2 + b.r() * 0.12, 0.26, M.rock, { rot: c, t: j % 3 ? [1.05, 0.8, 0.66] : [2, 1.3, 0.4] }); }
      b.box(2.9, up(2.9, 0.6) - 0.5, 0.6, 0.12, 4.1, 0.12, M.wood); b.flag(3.3, up(2.9, 0.6) + 3.4, 0.6, 0.8, 1.1); b.mesh(g.engine.view, z.col); g.nav.refresh(x, q, 7); this.depots.push({ zone: z, x: x + Math.sin(a) * 1.7, z: q + Math.cos(a) * 1.7 }); return;
    }
  }
  private busy(id: number) { let n = 0; for (const m of this.g.mobs) if (m.side === 0 && m.alive && m.order?.kind === 'gather' && m.order.at.id === id) n++; return n; }
  /** How many can work side by side. */
  private fits(s: Source) { return this.busy(s.id) < (s.id >= 0 ? 2 : s.r > 1.2 ? 5 : 3); }
  /** Land the Crown still holds: nobody is sent there on their own. */
  private hostile(x: number, z: number) { return this.g.war.zones.some((q) => q.owner === 1 && q.p.kind !== 'circle' && len(q.p.x - x, q.p.z - z) < q.p.r + 28); }
  /** Nearest free source to a point. */
  find(res: Res, x: number, z: number, max: number): Source | null {
    let best: Source | null = null, s = max; const ok = (o: Source) => !this.bad.has(o.id) && this.fits(o) && !this.hostile(o.x, o.z);
    if (res !== 'wood') { const l = this.stones.filter((o) => o.res === res && len(o.x - x, o.z - z) < max).sort((a, b) => len(a.x - x, a.z - z) - len(b.x - x, b.z - z)); return l.find(ok) ?? null; }
    const hard = this.hostile(x, z); for (let r = Math.min(24, max); !best; r = Math.min(max, r * 2)) { this.g.engine.forest.near(x, z, r, (tx, tz, rad, id) => { const d = len(tx - x, tz - z); if (d >= s) return; const o: Source = { id, res, x: tx, z: tz, r: rad }; if (this.bad.has(id) || !this.fits(o) || (hard && this.hostile(tx, tz))) return; s = d; best = o; }); if (r >= max) break; } return best;
  }
  /** The tree or boulder at a spot of ground. */
  source(x: number, z: number, slack = 2.4): Source | null {
    let best: Source | null = null, s = 1e9; for (const o of this.stones) { const d = len(o.x - x, o.z - z) - o.r; if (d < Math.min(1.1, slack) && d < s) { s = d; best = o; } } if (best) return best;
    this.g.engine.forest.near(x, z, slack, (tx, tz, rad, id) => { const d = len(tx - x, tz - z); if (d < s) { s = d; best = { id, res: 'wood', x: tx, z: tz, r: rad }; } }); return best;
  }
  /** The first tree or boulder along the reticle. */
  private spy(): Source | null {
    const g = this.g, h = g.hero, { o, d, skip } = h.rig.sight, end = Math.min(48, h.rig.range + 1.5); for (let t = Math.max(1.2, skip); t < end; t += 1.4) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y > g.ground.y(x, z) + 7) continue; const s = this.source(x, z, 0.9); if (s) return s; } return null;
  }

  // ---- orders --------------------------------------------------------------------------------------------------
  /** Sends people for something; with no source given each one takes the handiest. Returns how many went. */
  send(list: Mob[], res: Res, at: Source | null = null, quiet = false): number {
    const g = this.g; let n = 0, far = 0, why = '';
    for (const m of list) {
      let s = at && this.fits(at) ? at : at ? this.find(res, at.x, at.z, 45) : null;
      if (at) { const d = this.near(at.x, at.z), l = d ? len(d.x - at.x, d.z - at.z) : 1e9; if (l > REACH) { far = l; continue; } this.bad.delete(at.id); }
      else { let b = 1e9; for (const d of this.depots) { if (d.zone.owner !== 0) continue; const o = this.find(res, d.x, d.z, REACH); if (!o) continue; const c = len(o.x - d.x, o.z - d.z) * 2 + m.distTo(d); if (c < b) { b = c; s = o; } } }
      if (!s) { why = `No queda ${RES_NAME[res]} libre cerca de tus depósitos`; continue; } if (this.post(m, s)) n++;
    }
    if (quiet) return n; if (n) { g.audio.play('order', 0.4); g.hud.toast(n === 1 ? `${list[0].title || list[0].name} va a por ${RES_NAME[res]}` : `${n} van a por ${RES_NAME[res]}`, 'gold'); }
    else { g.audio.play('deny', 0.4); g.hud.toast(far ? `Tu depósito más cercano queda a ${Math.round(far)} metros: demasiado lejos` : why || 'No hay nadie a quien mandar'); } return n;
  }
  private post(m: Mob, s: Source): boolean {
    const d = this.near(s.x, s.z), p = this.stand(s, d ?? m, m); if (!p) { this.bad.add(s.id); return false; } const trip = d ? len(d.x - s.x, d.z - s.z) : 40, slow = m.spec.id === 'peasant' ? 1 : SOLDIER, was = m.order?.kind === 'gather' ? m.order : null;
    m.order = { kind: 'gather', res: s.res, at: s, x: p[0], z: p[1], state: 'go', t: 0, beat: 0, blows: 0, load: 0, to: null, loop: was?.res === s.res ? was.loop : BLOWS * BEAT * slow + (trip * 2) / PACE + 3, since: 0, due: spare(len(m.x - p[0], m.z - p[1])) }; m.path = null; m.pathT = 0; m.target = null; return true;
  }
  /** Free footing around a source, on the side of the pile if possible. */
  private stand(s: Source, to: { x: number; z: number }, m: Mob): P2 | null {
    const g = this.g, base = Math.atan2(to.x - s.x, to.z - s.z); for (let k = 0; k < 11; k++) { const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.62, x = s.x + Math.sin(a) * (s.r + 0.74), z = s.z + Math.cos(a) * (s.r + 0.74), y = g.ground.y(x, z); if (y < -0.4 || g.ground.up(x, z) < 0.72 || g.solids.blocked(x, z, 0.3, y, 1.7)) continue; if (this.g.mobs.some((o) => o !== m && o.side === 0 && o.alive && o.order?.kind === 'gather' && o.order.state !== 'carry' && len(o.order.x - x, o.order.z - z) < 0.85)) continue; return [x, z]; } return null;
  }

  // ---- the work ---------------------------------------------------------------------------------------------------
  /** Tools in hand and the load on the back, or the usual clothes. */
  wear(m: Mob, o: Gather | null) {
    const key = o ? (o.load ? o.res : 'tool') : ''; if (m.kit === key || !m.fig) return; m.kit = key; const f = m.fig; m.garb ??= [...f.parts]; f.parts = o ? [...m.garb.filter((p) => !ARMS.has(p)), 'axe', ...(o.load ? [`+${o.res}`] : [])] : [...m.garb]; f.cape = f.parts.includes('cape') && !o?.load;
  }
  /** One worker, one frame. */
  work(m: Mob, o: Gather, dt: number, run: number) {
    const g = this.g, h = g.hero, hand = m.spec.id === 'peasant'; o.t += dt; o.since += dt; this.wear(m, o); if (o.state !== 'work') this.free(m, o, dt);
    if (o.state === 'carry') {
      if (h.alive && m.distTo(h) < 4.5 && Math.abs(m.y - h.y) < 2.5 && !h.riding) { this.deliver(m, o); return; } o.to ??= this.near(m.x, m.z); if (!o.to || o.to.zone.owner !== 0) { o.to = this.near(m.x, m.z); if (!o.to) { m.order = { kind: 'follow' }; return; } }
      if (m.go(o.to.x, o.to.z, Math.min(run, PACE), dt, 1.5) || (o.t > o.due && m.dist > 60)) this.deliver(m, o); return;
    }
    if (o.state === 'go') {
      if (m.go(o.x, o.z, Math.min(run, PACE * 1.15), dt, 0.45)) { o.state = 'work'; o.t = 0; o.blows = 0; o.beat = 0.15 + Math.random() * 0.3; } else if (o.t > o.due || (o.t > 5 && m.distTo(o) < 2.2 && m.pace < 0.6)) { if (m.distTo(o) < 2.2) { o.state = 'work'; o.t = 0; o.beat = 0.2; } else { this.bad.add(o.at.id); this.again(m, o); } } return;
    }
    m.wishX = m.wishZ = 0; m.face = m.yawTo(o.at); if (m.distTo(o) > 2.6) { o.state = 'go'; o.t = 0; return; }
    if ((o.beat -= dt) > 0) return; o.beat = BEAT * (hand ? 1 : SOLDIER) * (0.92 + Math.random() * 0.16);
    if (o.blows >= BLOWS) { o.load = LOAD[o.res]; o.state = 'carry'; o.t = 0; o.to = this.near(m.x, m.z); o.due = o.to ? spare(m.distTo(o.to)) : 60; m.path = null; this.wear(m, o); return; } o.blows++; m.fig!.action(CHOP, 1.2, true); g.after(g.arc(CHOP, m.fig!.parts).hit / 1.2, () => { if (m.alive && m.order === o) this.chips(o.at, m, m.dist, 0.8); });
  }
  /** Caught between crates or rocks: steps out to the nearest open ground. */
  private free(m: Mob, o: Gather, dt: number) {
    if (o.px === undefined || len(m.x - o.px, m.z - o.pz!) > 0.7) { o.px = m.x; o.pz = m.z; o.still = 0; return; } if ((o.still = (o.still ?? 0) + dt) < 3) return; o.still = 0; m.path = null; m.pathT = 0; const g = this.g;
    for (let r = 1; r < 5; r += 0.5) for (let k = 0; k < 12; k++) { const a = k * 0.524 + r, x = m.x + Math.sin(a) * r, z = m.z + Math.cos(a) * r, y = g.ground.y(x, z); if (!g.nav.open(x, z) || g.solids.blocked(x, z, 0.45, y, 1.7) || Math.abs(y - m.y) > 2.5) continue; m.x = x; m.z = z; m.y = y; m.vx = m.vz = 0; return; }
  }
  private again(m: Mob, o: Gather) { const s = this.find(o.res, o.at.x, o.at.z, 45); if (s && this.post(m, s)) return; if (!this.send([m], o.res, null, true)) { const d = this.near(m.x, m.z); m.order = d ? { kind: 'hold', x: d.x, z: d.z } : { kind: 'follow' }; if (m.dist < 80) this.g.hud.toast(`${m.title} no encuentra más ${RES_NAME[o.res]} cerca`); } }
  private deliver(m: Mob, o: Gather) {
    const g = this.g; g.war.res[o.res] += o.load; if (m.dist < 75) { g.hud.number(m.x, m.y + 2.1, m.z, `+${o.load} ${RES_NAME[o.res]}`, `gain ${o.res}`); g.audio.at('suelta', m.x, m.y + 0.5, m.z, 0.7); if (m.dist < 30) g.audio.bark(m, 'done'); g.fx.dust(m.x, m.y, m.z, 3, 0.2); } g.hud.gain(o.res);
    if (o.since > 6 && o.since < 400) o.loop += (o.since - o.loop) * 0.5; o.since = 0; o.load = 0; o.state = 'go'; o.t = 0; m.path = null; const p = this.stand(o.at, this.near(o.at.x, o.at.z) ?? m, m); if (p) { o.x = p[0]; o.z = p[1]; o.due = spare(m.distTo(o)); } else this.again(m, o);
  }
  /** Chips fly where the edge bites. */
  private chips(s: Source, u: Unit, dist: number, v: number) {
    const g = this.g; if (dist > 70) return; const dx = u.x - s.x, dz = u.z - s.z, l = len(dx, dz) || 1, x = s.x + (dx / l) * s.r, z = s.z + (dz / l) * s.r, y = g.ground.y(x, z) + (s.id >= 0 ? 1.05 : Math.min(1, s.r * 0.6)), wood = s.id >= 0;
    g.fx.hit(x, y, z, [dx / l, 0.4, dz / l], wood ? 'wood' : 'stone', wood ? 1 : 0.8); if (wood) { if (Math.random() < 0.6) g.fx.emit(4, x, y + 2.6, z, { n: 3, v: 0.7, up: -0.2, s: 0.07, life: 1.6, g: 1.6, drag: 1.5, c: [0.1, 0.17, 0.03], r: 1.2 }); } else g.fx.emit(5, x, y, z, { n: s.res === 'gold' ? 7 : 3, v: 1.8, up: 1.2, s: 0.05, life: 0.5, g: 6, c: s.res === 'gold' ? [1.8, 1.1, 0.25] : [1.5, 0.8, 0.3], r: 0.1 }); g.audio.at(wood ? 'hacha' : 'pico', x, y, z, v);
  }
  /** The hero's own steel on wood or stone. */
  chop(h: Hero, heavy: boolean): boolean {
    const g = this.g; if (g.calm < 1.5 || h.riding) return false; const s = this.source(h.x + Math.sin(h.yaw) * 1.1, h.z + Math.cos(h.yaw) * 1.1, 1.7); if (!s || len3(s.x - h.x, g.ground.y(s.x, s.z) - h.y, s.z - h.z) > s.r + 2.6) return false;
    const n = heavy ? 3 : 1; g.war.res[s.res] += n; this.chips(s, h, 0, 1); g.hud.number(s.x + (h.x - s.x) * 0.4, h.y + 1.9, s.z + (h.z - s.z) * 0.4, `+${n} ${RES_NAME[s.res]}`, `gain ${s.res}`); g.hud.gain(s.res); h.shake = Math.max(h.shake, 0.12); return true;
  }
  /** Where a frightened villager runs to. */
  haven(m: Mob): { x: number; z: number } { const h = this.g.hero; return h.alive && m.distTo(h) < 45 ? h : this.near(m.x, m.z) ?? h; }

  // ---- frame ---------------------------------------------------------------------------------------------------------
  update(dt: number, real: number) {
    const g = this.g, h = g.hero; if ((this.tick -= real) <= 0) { this.tick = 1; for (const z of g.war.zones) if (z.owner === 0) this.pile(z); this.shine = this.stones.filter((s) => s.res === 'gold' && len(s.x - g.eye.x, s.z - g.eye.z) < 55); }
    for (const s of this.shine) if (Math.random() < dt * 1.6) { const a = Math.random() * 6.28, y = g.ground.y(s.x, s.z); g.fx.emit(5, s.x + Math.sin(a) * s.r * 0.9, y + Math.random() * s.r * 0.75, s.z + Math.cos(a) * s.r * 0.9, { v: 0.05, up: 0.1, s: 0.09, life: 0.7, c: [2, 1.35, 0.4] }); }
    if (g.mode !== 'fight' || h.dead || g.rift.on) { this.sight = null; return; } if ((this.lookT -= real) <= 0) { this.lookT = 0.2; this.sight = g.calm > 3 && !h.riding && !g.works.pick && this.squad().length ? this.spy() : null; } if (this.sight && g.input.hit('KeyN')) this.point();
  }
  /** Who goes when the hero points: those who follow, or else the villagers at hand. */
  private squad() { const h = this.g.hero, l = this.all(), f = l.filter((m) => m.order?.kind === 'follow' && m.distTo(h) < 60); return f.length ? f : l.filter((m) => m.spec.id === 'peasant' && m.distTo(h) < 90); }
  point() { const s = this.sight, h = this.g.hero; if (!s) return; if (this.send(this.squad(), s.res, s) && !h.act) h.fig!.action('Interact', 1.6, true); this.g.wave(s.x, s.z, s.r + 1.6, [0.9, 0.7, 0.25], 0.6); }
  get hint() { const s = this.sight; return s ? { key: 'N', label: `${COARSE ? 'Mandarlos' : 'Mandar a los tuyos'} a por ${RES_NAME[s.res]}`, run: () => this.point() } : null; }

  // ---- begin and save ----------------------------------------------------------------------------------------------------
  /** Two neighbours lend a hand from the first day. */
  begin(fresh: boolean) { for (const z of this.g.war.zones) if (z.owner === 0) this.pile(z); if (!fresh) return; const d = this.depots.find((o) => o.zone.owner === 0); if (!d) return; for (let k = 0; k < 2; k++) this.send([this.hire(null, d.x + k * 1.4, d.z + 1.2, 1 + k * 6)], 'wood', null, true); }
  job(m: Mob): Job | null { return m.order?.kind === 'gather' ? [m.order.res, Math.round(m.order.at.x), Math.round(m.order.at.z)] : null; }
  /** Back to the same task, already on the spot. */
  resume(m: Mob, j: Job) { const s = this.find(j[0], j[1], j[2], 30); if (!s || !this.post(m, s) || m.order?.kind !== 'gather') { this.send([m], j[0], null, true); return; } m.x = m.order.x; m.z = m.order.z; m.y = this.g.solids.floor(m.x, m.z, this.g.ground.y(m.x, m.z) + 1); }
}
