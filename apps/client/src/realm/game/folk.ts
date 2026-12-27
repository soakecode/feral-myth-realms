import type { Feeling } from '../gfx/mien.js';
import type { Perch, Plan } from '../world/rooms.js';
import { len } from '../world/metric.js';
import type { Spec } from './defs.js';
import type { Game } from './game.js';
import { MANNERS, Walker, type Unit } from './unit.js';
import type { Zone } from './war.js';
import { CALLS, type Soul } from './town.js';
import { KIDS, WEAR, type Outfit } from './wear.js';

/** What the hour asks for. */
type Duty = 'sleep' | 'eat' | 'work' | 'stroll' | 'tavern' | 'play' | 'shelter';
/** Houses with a bed for whoever lives in the village, and houses with a table where strangers sit down too. */
const LODGING = new Set(['home', 'farm', 'lodge', 'fisher', 'store', 'smith', 'bakery', 'healer', 'study', 'tavern']), BOARD = new Set(['tavern', 'kitchen', 'home', 'farm', 'lodge', 'fisher', 'bakery']);
/** How people show that they are glad. */
const GLAD = ['Clap', 'Hurrah', 'Clap', 'Hurrah', 'Wave'], /** Long hanging sleeves are not for lifting. */ LOOSE = /coat|robe/;
const pick = <A>(l: readonly A[]): A | undefined => l[Math.floor(Math.random() * l.length)];

const TEMPERS: readonly Feeling[] = ['calm', 'calm', 'warm', 'low', 'tired', 'dry', 'heed', 'stern'];
/** Someone who lives here: works, eats, talks, shelters from the rain and sleeps at home. */
export class Folk extends Walker {
  hired = false; joy = 0; readonly home: [number, number]; readonly kind: Outfit['kind'];
  /** Hours ahead of everybody else, or behind. */ private readonly early = (Math.random() - 0.5) * 1.7; private bed: Perch | null = null; private peril: Unit | null = null; private scanT = Math.random(); private hello = 8 + Math.random() * 20; private load = ''; private itch = 5 + Math.random() * 30; /** How long it has been talked to. */ heed = 0;
  readonly look: number; readonly kid: boolean;
  constructor(g: Game, readonly zone: Zone, x: number, z: number, readonly soul: Soul) {
    const kid = !!soul.kid, w = (kid ? KIDS : WEAR)[soul.look % (kid ? KIDS : WEAR).length], spec: Spec = { id: 'folk', name: soul.name, parts: [w.body, w.head], tint: w.tint, scale: w.scale, hp: 1, walk: { man: 1.24, woman: 1.2, old: 0.74, child: 1.45 }[w.kind], run: w.kind === 'old' ? 2.4 : kid ? 3.3 : 3.8, poise: 1, r: kid ? 0.26 : 0.34, xp: 0, gold: 0, sight: 0, swings: [] };
    super(g, spec, 2, x, z); this.look = soul.look; this.kid = kid; this.kind = w.kind; this.manner = MANNERS[w.kind]; this.home = [x, z]; this.yaw = Math.random() * 6; this.doing.t = Math.random() * 1.5;
  }
  /** How each of them takes life, when nothing happens. */ private readonly temper: Feeling = TEMPERS[Math.floor(Math.random() * TEMPERS.length)];
  protected override mood(): Feeling { return this.part || this.dead ? super.mood() : this.peril ? 'fear' : this.joy > 0 ? 'bright' : this.heed > 0 ? 'warm' : this.kid ? 'bright' : this.fig?.acting === 'Laugh' ? 'bright' : this.temper; }
  /** Within earshot and free to answer. */
  get atEase() { return !this.hidden && !this.peril && this.joy <= 0 && !(this.still && this.doing.q?.k === 'bed'); }
  update(dt: number) {
    const g = this.g, h = g.hero; if (this.hidden) { this.dist = g.eyeDist(this); if ((this.doing.t -= dt) <= 0) this.next(); return; }
    this.tick(dt); this.wishX = this.wishZ = 0; if (this.part) { this.perform(dt); return; } this.hurry = 7; this.easy = false; this.hello -= dt; this.heed -= dt;
    if ((this.scanT -= dt) < 0) { this.scanT = 0.35 + Math.random() * 0.3; let s = 15; this.peril = null; for (const m of g.mobs) if (m.side === 1 && m.alive && !m.hidden) { const d = m.distTo(this); if (d < s && Math.abs(m.y - this.y) < 5) { s = d; this.peril = m; } } }
    // behind a closed door nobody runs: whoever sits or sleeps goes on, and nobody sets foot outside
    const safe = !!this.peril && !!this.room && !this.room.open && this.peril.room !== this.room; if (safe && !this.still && this.doing.k === 'walk') { this.quit(); this.doing.t = 2 + Math.random() * 2; this.face = this.yawTo(this.peril!); }
    if (this.peril && !safe) { this.flee(this.peril, dt); }
    else if ((this.joy -= dt) > 0) { this.rise(true); this.face = this.yawTo(h); if (this.fig!.acting === '') this.fig!.action(LOOSE.test(this.fig!.parts[0]) ? 'Clap' : pick(GLAD)!, 0.92 + Math.random() * 0.2, false); }
    else if (this.ensconce(dt)) { if (this.heed > 0) this.eyeOn = h; else this.greetHero(); this.animate(dt); return; }
    else if (this.heed > 0) { this.easy = true; this.face = this.yawTo(h); this.eyeOn = h; }
    else { if (!this.spend(dt, this.load ? Math.min(this.spec.walk, 1.04) : this.kid && this.doing.k === 'walk' ? (this.doing.clip === 'run' ? 2.7 : 1.7) : this.spec.walk)) this.next(); this.greetHero(); this.ease(dt); }
    this.turn(dt, this.easy ? 3.1 : 8); this.crowd(dt); this.move(dt, this.dist > 60); this.animate(dt);
  }
  protected override animate(dt: number) { this.wield(); super.animate(dt); }
  protected override outfit() { this.fig!.parts = [this.spec.parts[0], this.spec.parts[1], ...(this.load ? [this.load] : []), ...(this.tool ? [this.tool] : [])]; }
  /** Something funny said between two, or the arms up after a long while on the feet. */
  private ease(dt: number) { if ((this.itch -= dt) > 0) return; this.itch = 12 + Math.random() * 34; const D = this.doing, f = this.fig!; if (this.load || this.tool || f.acting || len(this.vx, this.vz) > 0.15 || this.g.calm < 6) return; if (D.k === 'talk' && D.who && this.distTo(D.who) < 1.8) { if (D.clip === 'Listen' && !['low', 'tired', 'stern'].includes(this.temper)) f.action('Laugh', 1, true, 0, 0.4); } else if (D.k === 'stand' && !D.clip && !LOOSE.test(f.parts[0]) && Math.random() < 0.6) f.action('Stretch', 1, true, 0, 0.55); }
  /** A nod for whoever freed the place. */
  private greetHero() { const h = this.g.hero; if (this.hello > 0 || this.g.mode !== 'fight' || this.distTo(h) > 4.2 || !this.atEase || Math.abs(this.yawTo(h) - this.yaw) % 6.283 > 1.6 || h.riding || this.g.calm < 4) return; this.hello = 45 + Math.random() * 60; this.eyeOn = h; if (this.g.errands.due(this.soul.name)) { this.hello = 26; this.heed = 3.4; if (!this.still) this.fig!.action('Wave', 1, true); this.g.errands.say(this, pick(CALLS)!); return; } if (!this.still && this.doing.k !== 'talk') this.fig!.action(this.kid ? 'Wave' : Math.random() < 0.6 ? 'Bow' : 'Wave', 1, true); this.g.audio.bark(this, this.g.engine.sky.isNight ? 'night' : Math.random() < 0.6 ? 'hello' : 'day'); }
  private flee(from: Unit, dt: number) {
    if (this.still) this.rise(true); else this.quit(); this.drop(); const g = this.g;
    let b: Plan | null = null, s = 26; for (const p of g.rooms.near) { if (!p.made || p.open || p.zone !== this.zone.p.id || !p.ways.length) continue; const d = len(p.x - this.x, p.z - this.z), away = len(p.x - from.x, p.z - from.z); if (d < s && away > d * 0.8) { s = d; b = p; } }
    if (b && this.go(b.x, b.z, this.spec.run, dt, 1, b.y) === false) return; const a = from.yawTo(this); this.wishX = Math.sin(a) * this.spec.run; this.wishZ = Math.cos(a) * this.spec.run; this.face = a;
  }

  // ---- the day ------------------------------------------------------------------------------------------
  private duty(): Duty {
    const g = this.g, H = (g.engine.sky.hour + this.early + 24) % 24; if (H < 6 || H > (this.kid ? 21 : 22.6)) return 'sleep'; if (H < 7.2) return 'eat'; if (g.weather.rain > 0.3 && Math.random() < 0.85) return 'shelter'; if (H > 13 && H < 14.5) return Math.random() < 0.8 ? 'eat' : 'stroll';
    if (this.kid) return 'play'; if (H > 19.3) return Math.random() < 0.68 ? 'tavern' : 'stroll'; return Math.random() < (this.kind === 'old' ? 0.25 : 0.64) ? 'work' : 'stroll';
  }
  /** Free places of a kind in this village; what stands in the street counts too. */
  private free(k: Perch['k'], ok: (p: Plan | null, q: Perch) => boolean) {
    const g = this.g, out: Array<{ q: Perch; p: Plan | null; d: number }> = [], z = this.zone.p, add = (p: Plan | null, l: readonly Perch[]) => { for (const q of l) if (q.k === k && !q.who && ok(p, q)) out.push({ q, p, d: len(q.x - this.x, q.z - this.z) + Math.random() * 16 }); };
    for (const p of g.rooms.near) if (p.made && p.ready && p.zone === z.id) add(p, p.perches); for (const q of g.rooms.yard) if (q.k === k && !q.who && len(q.x - z.x, q.z - z.z) < z.r + 6 && ok(null, q)) out.push({ q, p: null, d: len(q.x - this.x, q.z - this.z) + Math.random() * 16 }); return out.sort((a, b) => a.d - b.d);
  }
  private unseen(x: number, y: number, z: number, p: Plan | null) { const g = this.g; return (p ? !p.shown : false) || !g.sees(x, y + 1, z, 1.6) || len(x - g.eye.x, z - g.eye.z) > 75; }
  /** Goes there, or is simply there already if nobody could tell. */
  private settleAt(q: Perch, p: Plan | null, t: number, clip = '') { const was = this.hidden || this.unseen(this.x, this.y, this.z, this.room); this.occupy(q, t, clip); if (was && this.unseen(q.x, q.y, q.z, p)) this.appear(); else if (this.hidden) this.doing.t = 0; if (!this.hidden || was) this.hidden = false; }
  private next() {
    const g = this.g, r = Math.random; this.drop(); if (this.dist > 120) { this.doing.t = 6 + r() * 8; return; } const D = this.duty();
    if (D === 'sleep') {
      const H = (g.engine.sky.hour + this.early + 24) % 24, left = (((6.1 - H + 24) % 24) * 62) / 1.7; if (!this.bed || this.bed.who || !g.rooms.home(this.bed)) this.bed = this.free('bed', (p) => !!p && LODGING.has(p.kind))[0]?.q ?? null; if (this.bed) { this.settleAt(this.bed, g.rooms.home(this.bed), left); return; }
      if (this.unseen(this.x, this.y, this.z, this.room)) { this.hidden = true; this.quit(); this.doing.t = 3 + r() * 3; return; } const s = this.free('seat', (p) => !!p)[0]; if (s) this.settleAt(s.q, s.p, 40 + r() * 40); else this.wander(18); return;
    }
    if (this.hidden) { if (!this.unseen(this.x, this.y, this.z, null)) { this.doing.t = 2; return; } this.hidden = false; }
    if (D === 'eat' || D === 'tavern' || D === 'shelter') { const drink = D === 'tavern', l = this.free('seat', (p) => !!p && (drink ? p.kind === 'tavern' : BOARD.has(p.kind))), s = l[0] ?? (D === 'shelter' ? this.free('stand', (p) => !!p)[0] : undefined); if (s) { this.settleAt(s.q, s.p, 45 + r() * 60, s.q.k !== 'seat' ? '' : D === 'shelter' ? '' : drink ? (r() < 0.6 ? 'SitDrink' : 'SitTalk') : 'SitEat'); return; } }
    if (D === 'work') { const s = this.free('work', (_p, q) => q.how !== 'Strike'); if (s.length && r() < 0.72) { const o = s[Math.min(s.length - 1, Math.floor(r() * r() * s.length))]; this.settleAt(o.q, o.p, 50 + r() * 70); return; } if (this.errand()) return; }
    if (D === 'play' && this.romp()) return;
    // a word with a neighbour, a seat in the sun, a walk
    const o = r() < 0.55 ? g.war.folk.find((f) => f !== this && f.kid === this.kid && f.zone === this.zone && f.atEase && !f.still && f.doing.k !== 'talk' && f.doing.k !== 'perch' && f.distTo(this) < 16) : undefined; if (o) { this.greet(o, 12 + r() * 22); return; }
    if (r() < 0.4) { const s = this.free('seat', (p) => !p)[0]; if (s) { this.settleAt(s.q, null, 25 + r() * 50); return; } } this.wander(16);
  }
  private wander(r: number) { const g = this.g; for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, d = 4 + Math.random() * r, x = this.home[0] + Math.sin(a) * d, z = this.home[1] + Math.cos(a) * d; if (!g.nav.open(x, z)) continue; this.visit(x, z, 4 + Math.random() * 12, a + (Math.random() - 0.5) * 2, Math.random() < 0.16 ? 'Sweep' : ''); return; } this.doing.t = 3; }
  /** Something heavy from one door to another. */
  private errand(): boolean {
    const g = this.g, l = g.rooms.near.filter((p) => p.zone === this.zone.p.id && p.ready && !p.open && p.ways.length); if (this.kind === 'old' || l.length < 2) return false; const p = pick(l)!, w = p.ways[0], x = w.x + w.nx * 1.7, z = w.z + w.nz * 1.7; if (!g.nav.open(x, z) || len(x - this.x, z - this.z) < 8) return false;
    this.visit(x, z, 2.2, Math.atan2(-w.nx, -w.nz), 'Tinker'); const back = this.kind === 'man' && Math.random() < 0.55; this.load = back ? pick(['+wood', '+wood', '+iron'])! : '+basket'; this.manner = back ? MANNERS.laden : MANNERS.bearer; this.outfit(); return true;
  }
  private drop() { if (!this.load) return; this.load = ''; this.outfit(); this.manner = MANNERS[this.kind]; }
  /** Children chase one another, watch those who work, or tag along behind a stranger. */
  private romp(): boolean {
    const g = this.g, r = Math.random, h = g.hero; if (r() < 0.22 && this.distTo(h) < 14 && g.calm > 6 && !h.riding && !h.room) { const a = h.yaw + Math.PI + (r() - 0.5) * 1.6, x = h.x + Math.sin(a) * 2.4, z = h.z + Math.cos(a) * 2.4; if (g.nav.open(x, z)) { this.visit(x, z, 2 + r() * 3, h.yawTo(this) + Math.PI, 'run'); this.eyeOn = h; return true; } }
    const m = g.war.folk.find((f) => f !== this && f.kid && f.zone === this.zone && !f.hidden && f.distTo(this) < 30), c = m && r() < 0.62 ? [m.doing.k === 'walk' ? m.doing.x : m.x, m.doing.k === 'walk' ? m.doing.z : m.z] : this.home;
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = m ? 1.5 + r() * 4 : 5 + r() * 9, x = c[0] + Math.sin(a) * d, z = c[1] + Math.cos(a) * d; if (!g.nav.open(x, z)) continue; this.visit(x, z, 0.8 + r() * (r() < 0.3 ? 9 : 1.6), a, r() < 0.8 ? 'run' : ''); return true; } return false;
  }
  protected override stand(): string { const c = this.doing.clip; if (c === 'run') return this.manner.stands[this.id % this.manner.stands.length]; return super.stand(); }
  /** Stops for whoever has come to talk. */
  hear() { this.heed = 6.5; if (this.doing.k === 'talk') this.quit(); this.hello = 60; this.eyeOn = this.g.hero; }
}
