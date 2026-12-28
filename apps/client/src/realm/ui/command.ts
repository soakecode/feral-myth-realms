import './command.css';
import { RES, RES_NAME, type Res, type Source } from '../game/crew.js';
import type { Game } from '../game/game.js';
import { COARSE } from '../game/input.js';
import { caps } from '../game/pad.js';
import type { Mob } from '../game/unit.js';
import { art } from './art.js';

const el = (cls: string, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const RES_ICON: Record<Res, string> = {
  wood: 'M6 8l11 3M6 16l11 3M6 8a4 4 0 100 8 4 4 0 100-8M17 11a4 4 0 110 8M6 12h.01', iron: 'M5 20L15 9M7 5c5-1 10 2 13 8-3-3-6-4-9-4M12 8l3 3', gold: 'M12 4a8 8 0 100 16 8 8 0 100-16M12 8v8M9.500 10h4a1.600 1.600 0 010 4H10',
};
const ICON = { follow: 'M8 8m-3 0a3 3 0 106 0 3 3 0 10-6 0M3 20c0-4 2-6 5-6s5 2 5 6M21 10h-6M18 7l-3 3 3 3', stay: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', soldier: 'M5 19l3-3M6.500 14.500l3 3M9 15L19 5V3h-2L7 13', peasant: 'M12 7m-3 0a3 3 0 106 0 3 3 0 10-6 0M5 21c0-5 3-8 7-8s7 3 7 8', hero: 'M4 18h16M5 15L3 7l5 3 4-6 4 6 5-3-2 8z', back: 'M10 5l-6 6 6 6M4 11h10c4 0 6 2 6 6', centre: 'M12 2v5M12 17v5M2 12h5M17 12h5M12 12m-4 0a4 4 0 108 0 4 4 0 10-8 0', box: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 12h6M12 9v6', house: 'M3 12l9-8 9 8M6 10v10h12V10M10 20v-6h4v6', wall: 'M4 21V7l2-3 2 3v14M10 21V7l2-3 2 3v14M16 21V7l2-3 2 3v14M2 12h20M2 17h20', all: 'M4 4h5M4 4v5M20 4h-5M20 4v5M4 20h5M4 20v-5M20 20h-5M20 20v-5M9 12h6M12 9v6' };
/** Where each order sits on a pad. */
const PAD: Record<string, string> = { Z: '↑', X: '←', C: '→', T: 'LB', G: 'RB' };
type Act = Res | 'follow' | 'stay';
const TAGS = 44, CLICK = 10;

/** The view from above: picking people and telling them what to do. */
export class CommandBar {
  private readonly bar = el('c-bar off'); private readonly who = el('c-who'); private readonly tip = el('c-tip off'); private readonly box: HTMLElement; private readonly tags: Array<{ e: HTMLElement; k: string }> = []; private readonly picks: Record<string, HTMLButtonElement> = {}; private readonly acts: HTMLButtonElement[] = [];
  private readonly groups: Record<string, number[]> = {}; private drag: [number, number] | null = null; private slow = 0; private hover: { unit: Mob | null; at: Source | null } = { unit: null, at: null }; private lastClick = 0; private said = ''; private hand = '';
  private me = true; private readonly side = el('c-side off'); private readonly tools: Record<string, HTMLButtonElement> = {}; private readonly sets: HTMLElement[] = [];
  constructor(root: HTMLElement, private readonly g: Game, sel: HTMLElement) {
    this.box = sel; const row = el('c-row'), group = (name: string) => { const e = el('c-group', `<small>${name}</small>`), r = el('c-set'); e.append(r); row.append(e); this.sets.push(e); return r; };
    const button = (to: HTMLElement, text: string, icon: string, key: string, run: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${art(icon)}<span>${text}</span>${key && !COARSE ? `<kbd>${key}</kbd>` : '<em></em>'}`; b.addEventListener('click', () => { b.blur(); run(); }); to.append(b); return b; };
    const a = group('Elegir'); this.picks.hero = button(a, g.hero.def.name, 'helm', '', () => this.alone()); this.picks.soldier = button(a, 'Soldados', 'shieldi', '', () => this.pick((m) => m.spec.id !== 'peasant')); this.picks.peasant = button(a, 'Campesinos', 'pick', '', () => this.pick((m) => m.spec.id === 'peasant')); this.picks.all = button(a, 'Todos', 'flag', '', () => { this.pick(() => true); this.me = true; });
    const b = group('Mandar a por'); (['wood', 'iron', 'gold'] as Res[]).forEach((r, i) => { const e = button(b, RES_NAME[r].replace(/^./, (c) => c.toUpperCase()), { wood: 'logs', iron: 'ingots', gold: 'coins' }[r], 'ZXC'[i], () => this.order(r)); e.dataset.r = r; this.acts.push(e); });
    const c = group('Ordenar'); this.acts.push(button(c, 'Conmigo', 'boots', 'T', () => this.order('follow')), button(c, 'Quedaos', 'spear', 'G', () => this.order('stay')));
    const tool = (id: string, text: string, icon: string, key: string, run: () => void) => { const e = document.createElement('button'); e.type = 'button'; e.innerHTML = `${icon[0] === '<' ? icon : svg(icon)}<span>${text}</span>${key && !COARSE ? `<kbd>${key}</kbd>` : ''}`; e.setAttribute('aria-label', text); e.addEventListener('click', () => { e.blur(); run(); }); this.side.append(e); this.tools[id] = e; };
    tool('back', 'Volver a pie', ICON.back, 'Tab', () => g.toggleCommand()); tool('centre', 'Ir al héroe', ICON.centre, 'Esp', () => { g.cmd.tail = true; }); if (COARSE) tool('box', 'Elegir varios', ICON.box, '', () => { g.input.lasso = !g.input.lasso; this.slow = 0; }); tool('rule', 'Edificios', art('house'), 'B', () => this.rule()); tool('wall', 'Defensas', art('wall'), 'R', () => { g.input.press('KeyR'); g.input.drop('KeyR'); }); root.append(this.side);
    this.bar.append(this.who, row); for (let i = 0; i < TAGS; i++) { const e = el('c-tag off'); root.append(e); this.tags.push({ e, k: '' }); } root.append(this.tip, this.bar);
  }
  private mine() { return this.g.war.crew.all(); }
  /** Buildings and recruits of the place in view. */
  rule() { const g = this.g; if (g.war.here?.owner === 0) g.hud.open('hold'); else g.hud.toast('Lleva la vista a un lugar tuyo'); }
  /** Orders are for the hero when nobody else is picked. */
  private get self() { return this.me || !this.picked().length; }
  private alone() { for (const m of this.mine()) m.selected = false; this.me = true; this.slow = 0; this.g.audio.play('ui', 0.4); }
  private picked() { return this.mine().filter((m) => m.selected); }
  show(on: boolean) { this.bar.classList.toggle('off', !on); this.side.classList.toggle('off', !on); this.me = true; this.drag = null; this.said = ''; this.slow = 0; if (!on) { this.tip.classList.add('off'); for (const t of this.tags) t.e.classList.add('off'); } }

  // ---- choosing --------------------------------------------------------------------------------------------
  private pick(f: (m: Mob) => boolean) { const l = this.mine(); this.me = false; for (const m of l) m.selected = f(m); this.g.audio.play('ui', 0.4); if (!l.some((m) => m.selected)) this.g.hud.toast(l.length ? 'No tienes a nadie de esos' : 'Todavía no tienes a nadie'); else this.reply(l.find((m) => m.selected)!); this.slow = 0; }
  private reply(m: Mob) { this.g.audio.bark(m, 'yes'); }
  /** A passer-by who lives on the player's land can be taken on with a click. */
  private neighbour(x: number, z: number): Mob | null { const g = this.g, f = g.war.neighbour({ x, z }, 2.2); if (!f || !g.war.crew.room()) return null; const m = g.war.crew.hire(f, f.x, f.z); g.war.leave(f); g.audio.play('recruit', 0.5); g.hud.toast(`${m.title} trabaja para ti`, 'gold'); return m; }
  private click(x: number, y: number, add: boolean) {
    const g = this.g, p = g.under(x, y), u = p.unit && p.unit.side === 0 && !p.unit.post ? p.unit : null, twice = performance.now() - this.lastClick < 340; this.lastClick = performance.now();
    const h = g.hero, at = g.screen(h.x, h.y + 0.9, h.z); if (!u && at && Math.hypot(at[0] - x, at[1] - y) < (COARSE ? 30 : 22)) { if (add) this.me = true; else this.alone(); return; }
    // a finger has no second button: a tap elsewhere is the order. With the hero alone a click is enough too
    if (!u && !g.war.neighbour(p, 2.2) && (COARSE || (!add && !this.picked().length))) { this.go(x, y); return; }
    if (!add) this.me = false; if (!add) for (const m of this.mine()) m.selected = false; const m = u ?? this.neighbour(p.x, p.z); if (!m) return; m.selected = !(add && m.selected); if (twice) for (const o of this.mine()) if ((o.spec.id === 'peasant') === (m.spec.id === 'peasant') && this.seen(o)) o.selected = true; g.audio.play('ui', 0.3); this.reply(m);
  }
  private seen(m: Mob) { const p = this.g.screen(m.x, m.y + 0.9, m.z); return !!p && p[0] > 0 && p[1] > 0 && p[0] < innerWidth && p[1] < innerHeight; }

  /** With a pad: whoever comes near the middle of the screen while the button is held. The first touch may be a neighbour. */
  brush(first: boolean) {
    const g = this.g, x = innerWidth / 2, y = innerHeight / 2, R = Math.min(innerWidth, innerHeight) * 0.09; let n: Mob | null = null; if (first) for (const m of this.mine()) m.selected = false;
    for (const m of this.mine()) { if (m.selected) continue; const p = g.screen(m.x, m.y + 0.9, m.z); if (p && Math.hypot(p[0] - x, p[1] - y) < R) { m.selected = true; n = m; } } if (!n && first) { const p = g.under(x, y); n = this.neighbour(p.x, p.z); if (n) n.selected = true; } if (n) { g.audio.play('ui', 0.3); if (first) this.reply(n); this.slow = 0; }
  }
  private turn = 0;
  /** Everyone, then the soldiers, then the villagers. */
  cycle() { const k = this.turn++ % 3; this.pick((m) => k === 0 || (m.spec.id === 'peasant') === (k === 2)); }

  // ---- telling ------------------------------------------------------------------------------------------------
  /** The villagers among the picked ones, or whoever is picked; with nobody picked, every villager. */
  private crowd() { const P = (m: Mob) => m.spec.id === 'peasant', l = this.picked(), all = this.mine(), p = l.filter(P), q = all.filter(P); return l.length ? (p.length ? p : l) : q.length ? q : all; }
  private order(a: Act) {
    const g = this.g, w = g.war; if (a !== 'follow' && a !== 'stay') { const l = this.crowd(); if (w.crew.send(l, a)) g.audio.bark(l[0], 'work'); return; }
    const l = this.picked().length ? this.picked() : this.mine(); if (!l.length) { g.hud.toast('Todavía no tienes a nadie'); return; } if (a === 'follow') w.order({ kind: 'follow' }, l); else for (const m of l) { m.order = { kind: 'hold', x: m.x, z: m.z, yaw: m.yaw }; m.path = null; } g.audio.play('order', 0.4); g.audio.bark(l[0], 'yes'); g.hud.toast(a === 'follow' ? '¡Conmigo!' : 'Se quedan donde están');
  }
  /** Right button: gather, attack or walk, depending on what lies there. */
  private go(x: number, y: number) {
    const g = this.g, w = g.war, p = g.under(x, y), foe = p.unit && p.unit.side !== 0 ? p.unit : null, all = this.picked(), hands = all.filter((m) => m.spec.id === 'peasant'), s = foe || !all.length ? null : w.crew.source(p.x, p.z);
    // everyone to their own: villagers gather and stay out of fights
    if (this.self) { g.hero.send(foe?.x ?? p.x, foe?.z ?? p.z, foe); if (!all.length) { g.wave(foe?.x ?? p.x, foe?.z ?? p.z, 2, foe ? [1, 0.3, 0.15] : [1.1, 0.8, 0.3], 0.5); g.audio.play('order', 0.4); return; } }
    if (s) { const l = hands.length ? hands : all; if (w.crew.send(l, s.res, s)) { g.wave(s.x, s.z, s.r + 1.8, [0.9, 0.7, 0.25], 0.6); g.audio.bark(l[0], 'work'); } return; }
    const war = all.filter((m) => m.spec.id !== 'peasant'), l = foe && war.length ? war : all; w.order({ kind: 'attack', x: foe?.x ?? p.x, z: foe?.z ?? p.z }, l); if (foe) for (const m of l) if (m.spec.id !== 'peasant') { m.target = foe; m.alert = 12; } g.wave(foe?.x ?? p.x, foe?.z ?? p.z, 3, foe ? [1, 0.3, 0.15] : [0.3, 0.7, 1.2], 0.5); g.audio.play('order', 0.4); g.audio.bark(l[0], foe ? 'fight' : 'yes');
  }

  // ---- frame ------------------------------------------------------------------------------------------------------
  update(real: number) {
    const g = this.g, I = g.input, S = this.box; if (g.works.pick) { this.drag = null; S.classList.add('off'); this.tip.classList.add('off'); this.aim(); this.mark(); return; } if (I.hit('M0')) this.drag = I.struck('M0'); if (I.hit('KeyB')) { this.rule(); return; }
    if (this.drag) {
      const [a, b] = this.drag, x0 = Math.min(a, I.mx), y0 = Math.min(b, I.my), w = Math.abs(a - I.mx), h = Math.abs(b - I.my), wide = w + h >= CLICK; S.classList.toggle('off', !wide); Object.assign(S.style, { left: `${x0}px`, top: `${y0}px`, width: `${w}px`, height: `${h}px` });
      if (!I.has('M0')) { this.drag = null; S.classList.add('off'); const add = I.down('ShiftLeft'); if (!wide) this.click(I.mx, I.my, add); else { const l: Mob[] = [], q = g.screen(g.hero.x, g.hero.y + 0.9, g.hero.z), me = !!q && q[0] > x0 && q[0] < x0 + w && q[1] > y0 && q[1] < y0 + h; this.me = me || (add && this.me); for (const m of this.mine()) { const p = g.screen(m.x, m.y + 0.9, m.z), on = !!p && p[0] > x0 && p[0] < x0 + w && p[1] > y0 && p[1] < y0 + h; m.selected = on || (add && m.selected); if (on) l.push(m); } if (l[0]) { g.audio.play('ui', 0.3); this.reply(l[0]); } } this.slow = 0; }
    }
    if (I.hit('M2')) this.go(...I.struck('M2')); (['KeyZ', 'KeyX', 'KeyC'] as const).forEach((k, i) => { if (I.hit(k)) this.order(RES[i]); }); if (I.hit('KeyT')) this.order('follow'); if (I.hit('KeyG')) this.order('stay');
    for (const k of ['1', '2', '3']) if (I.hit('Digit' + k)) { if (I.down('ShiftLeft')) { this.groups[k] = this.picked().map((m) => m.id); g.hud.toast(`Grupo ${k}: ${this.groups[k].length}`); } else { const s = new Set(this.groups[k] ?? []); for (const m of this.mine()) m.selected = s.has(m.id); this.slow = 0; } }
    if ((this.slow -= real) <= 0) { this.slow = 0.12; this.refresh(); } this.mark();
  }
  /** Where the piece in hand goes: under the mouse, or where the ground was last tapped. */
  private aim() {
    const g = this.g, I = g.input, W = g.works; if (I.touch && !I.pad) { if (I.hit('M0') && I.spotted) { const p = g.under(...I.struck('M0')); W.spot.x = p.x; W.spot.y = p.y; W.spot.z = p.z; } return; }
    const p = g.under(I.mx, I.my); W.spot.x = p.x; W.spot.y = p.y; W.spot.z = p.z;
  }
  private refresh() {
    const I = this.g.input, hand = `${I.pad}${I.ps}`; if (this.hand !== hand) { this.hand = hand; for (const b of this.acts) { const k = b.querySelector('kbd'); if (k) k.textContent = I.pad ? caps(PAD[(k.dataset.k ??= k.textContent ?? '')], I.ps) : (k.dataset.k ?? k.textContent); } }
    const g = this.g, l = this.mine(), s = l.filter((m) => m.selected), n = (f: (m: Mob) => boolean, of = l) => of.filter(f).length, P = (m: Mob) => m.spec.id === 'peasant', sol = n((m) => !P(m), s), pea = n(P, s), some = (k: number, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : '');
    for (const [k, on] of [['hero', this.self], ['soldier', !!sol], ['peasant', !!pea], ['all', this.me && s.length === l.length && l.length > 0]] as Array<[string, boolean]>) this.picks[k].classList.toggle('on', on); this.tools.centre.classList.toggle('on', g.cmd.tail); this.tools.box?.classList.toggle('on', I.lasso); const mine = g.war.here?.owner === 0; this.tools.rule.disabled = this.tools.wall.disabled = !mine; this.sets[1].classList.toggle('off', COARSE && !pea); this.sets[2].classList.toggle('off', COARSE && !s.length);
    for (const [k, v] of [['all', l.length], ['soldier', n((m) => !P(m))], ['peasant', n(P)]] as Array<[string, number]>) { const e = this.picks[k].querySelector('em') ?? this.picks[k].querySelector('kbd'); if (e) e.textContent = String(v); this.picks[k].disabled = !v; }
    const at = RES.map((r) => { const k = g.war.crew.at(r).length; return k ? `${k} a por ${RES_NAME[r]}` : ''; }).filter(Boolean).join(', '), pick = [some(sol, 'soldado', 'soldados'), some(pea, 'campesino', 'campesinos')].filter(Boolean).join(' y ');
    const where = COARSE ? 'toca el suelo, un árbol, una roca o un enemigo' : g.input.pad ? `${caps('X', I.ps)}: ir, recoger o atacar` : 'clic derecho: ir, recoger o atacar', t = I.lasso ? 'Arrastra un recuadro alrededor de la gente' : s.length === 1 && !this.me ? `<b>${s[0].title || s[0].name}</b> ${s[0].name.toLowerCase()}, ${this.doing(s[0])}` : s.length ? `<b>${this.me ? `${g.hero.def.name}, ` : ''}${pick}</b> ${where}` : COARSE ? `<b>${g.hero.def.name}</b> toca adonde quieras ir` : l.length ? `<b>${g.hero.def.name}</b> ${g.input.pad ? `Apunta a alguien y pulsa ${caps('A', I.ps)}; mantén y muévete para elegir a varios` : 'haz clic adonde quieras ir, o arrastra un recuadro para elegir a tu gente'}${at ? `. Ahora mismo: ${at}` : ''}` : `${g.input.pad ? `Pulsa ${caps('A', I.ps)} sobre` : 'Haz clic en'} un vecino de un lugar tuyo para que trabaje para ti`; if (t !== this.said) { this.said = t; this.who.innerHTML = t; }
    if (!COARSE) { const over = document.elementFromPoint(g.input.mx, g.input.my), out = !!over && this.bar.contains(over); const p = out ? null : g.under(g.input.mx, g.input.my), u = p?.unit ?? null; this.hover = { unit: u, at: p && !u ? g.war.crew.source(p.x, p.z) : null }; const folk = p && !u && !this.hover.at ? g.war.neighbour(p, 2.2) : null, r = this.hover.at, T = u ? (u.side === 0 ? `<b>${u.title || u.name}</b> ${this.doing(u)}` : `<b>${u.title || u.name}</b> ${l.length ? `${I.pad ? caps('X', I.ps) : 'clic derecho'}: atacar` : ''}`) : r ? `<b>${r.id >= 0 ? 'Árbol' : r.res === 'gold' ? 'Veta de oro' : 'Roca con hierro'}</b> ${l.length ? `${I.pad ? caps('X', I.ps) : 'clic derecho'}: a por ${RES_NAME[r.res]}` : `da ${RES_NAME[r.res]}`}` : folk ? `<b>Vecino</b> ${I.pad ? caps('A', I.ps) : 'clic'}: que trabaje para ti` : ''; this.tip.classList.toggle('off', !T); if (T) { this.tip.innerHTML = T; } }
  }
  private doing(m: Mob) { const o = m.order; return !o || o.kind === 'follow' ? 'te sigue' : o.kind === 'gather' ? (o.state === 'carry' ? `lleva ${RES_NAME[o.res]} al depósito` : `a por ${RES_NAME[o.res]}`) : o.kind === 'hold' ? 'en su puesto' : 'en marcha'; }
  /** Signs over heads and over the stones worth a trip, and rings on the ground. */
  private mark() {
    const g = this.g, I = g.input, f = g.fx, c = g.cmd, H = g.hero; let n = 0; if (this.self) f.rings.push({ x: H.x, z: H.z, r: 0.72, k: 0, fill: 0, c: [1.3, 0.95, 0.35], a: 1 }); if (H.bid) f.rings.push({ x: H.bid.x, z: H.bid.z, r: 0.55, k: 0, fill: 0.35, c: H.bid.foe ? [1.3, 0.3, 0.12] : [1.2, 0.9, 0.35], a: 0.9 }); const put = (x: number, y: number, z: number, k: string, html: string, cls: string) => { if (n >= TAGS) return; const p = g.screen(x, y, z); if (!p || p[0] < -30 || p[1] < -30 || p[0] > innerWidth + 30 || p[1] > innerHeight + 30) return; const t = this.tags[n++]; if (t.k !== k) { t.k = k; t.e.className = `c-tag ${cls}`; t.e.innerHTML = html; } else t.e.classList.remove('off'); t.e.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-100%)`; };
    put(H.x, H.y + 2.35, H.z, `h${+this.self}`, svg(ICON.hero), `hero ${this.self ? 'on' : ''}`);
    for (const m of this.mine()) { const o = m.order, r = o?.kind === 'gather' ? o.res : '', i = r ? RES_ICON[r] : m.spec.id === 'peasant' ? ICON.peasant : ICON.soldier; put(m.x, m.y + m.tall + 0.55, m.z, `${r || m.spec.id}${+m.selected}`, svg(i), `${r} ${m.selected ? 'on' : ''}`); }
    const near = g.war.crew.stones.filter((s) => Math.hypot(s.x - c.x, s.z - c.z) < 24 + c.h * 1.1).slice(0, 18); for (const s of near) { put(s.x, g.ground.y(s.x, s.z) + s.r + 0.7, s.z, `s${s.res}`, svg(RES_ICON[s.res]), `at ${s.res}`); f.rings.push({ x: s.x, z: s.z, r: s.r + 0.5, k: 0, fill: 0, c: s.res === 'gold' ? [1.1, 0.75, 0.15] : [0.5, 0.62, 0.78], a: 0.55 }); }
    for (const d of g.war.crew.depots) if (d.zone.owner === 0 && Math.hypot(d.x - c.x, d.z - c.z) < 60 + c.h) put(d.x, g.ground.y(d.x, d.z) + 3.2, d.z, 'depot', 'Depósito', 'pile');
    const h = this.hover.at; if (h) f.rings.push({ x: h.x, z: h.z, r: h.r + 0.9, k: 0, fill: 0.25, c: [1.2, 0.95, 0.4], a: 1 }); const u = this.hover.unit; if (u && !u.selected && u.alive) f.rings.push({ x: u.x, z: u.z, r: 0.75, k: 0, fill: 0, c: u.side === 0 ? [0.4, 0.8, 1.2] : [1.2, 0.3, 0.15], a: 0.8 });
    for (; n < TAGS; n++) this.tags[n].e.classList.add('off'); this.tip.style.transform = `translate(${I.mx + 18}px,${I.my + 16}px)`;
  }
}
