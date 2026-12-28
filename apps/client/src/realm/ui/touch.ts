import './touch.css';
import { wide } from './wide.js';
import { GUN_IDS, GUNS, type GunId } from '../game/guns.js';
import type { Game } from '../game/game.js';
import { art, gun as shot, WEAPON } from './art.js';

/** A photograph as it comes, or a sign drawn with one line. */
const face = (d: string) => (d[0] === '<' ? d : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`);

export const I = {
  more: 'M5 12h.01M12 12h.01M19 12h.01', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  crew: 'M8 9m-3 0a3 3 0 106 0 3 3 0 10-6 0M2.500 19c0-3.500 2-5.500 5.500-5.500s5.500 2 5.500 5.500M16.500 8m-2.300 0a2.300 2.300 0 104.600 0 2.300 2.300 0 10-4.600 0M16 13c3.500 0 5.500 2 5.500 5',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0',
  sword: 'M5 19l3-3M6.500 14.500l3 3M9 15L19 5V3h-2L7 13', aim: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 12m-6 0a6 6 0 1012 0 6 6 0 10-12 0', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', dash: 'M3 8h9M5 12h10M3 16h9M15 7l5 5-5 5', jump: 'M12 20V6M6 11l6-6 6 6M6 21h12', slide: 'M4 7l6 5h6l4 5M4 20h16M14 6m-2 0a2 2 0 104 0 2 2 0 10-4 0', reload: 'M19 12a7 7 0 11-2-5M18 3v4h-4', hook: 'M4 4l9 9M13 13c4 0 6 2 6 5M13 13c0 4 2 6 5 6M9 9l3-1', avatar: 'M12 3l2.600 5.600 6 .7-4.400 4.200 1.100 6L12 16.600 6.700 19.500l1.100-6L3.400 9.300l6-.7z', potion: 'M10 3h4M11 3v5l-4 7a4 4 0 003.500 6h3a4 4 0 003.500-6l-4-7V3M8 15h8', horse: 'M5 20V10l4-5 1 2 6 2 2 4-3 1-3-1v7M9 13v7', charge: 'M5 21V3M5 4h13l-3 4 3 4H5', follow: 'M8 8m-3 0a3 3 0 106 0 3 3 0 10-6 0M3 20c0-4 2-6 5-6s5 2 5 6M21 10h-6M18 7l-3 3 3 3', build: 'M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6', turn: 'M5 12a7 7 0 107-7M12 2L9 5l3 3', undo: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', quit: 'M6 6l12 12M18 6L6 18', pause: 'M9 5v14M15 5v14', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', gear: 'M8 4L4 7l2 4 2-1v10h8V10l2 1 2-4-4-3c-1 2-7 2-8 0z', focus: GUNS.colmillo.icon, book: 'M12 6c-2-2-5-2-8-1v14c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v14',
};
type Spot = { r?: number; l?: number; b: number; s: number };
interface Btn { el: HTMLButtonElement; pic: HTMLElement; veil: HTMLElement; note: HTMLElement; d: string; /** Its usual sign. */ sign: string; when: () => boolean; icon?: () => string; rest?: () => number; count?: () => string; shown: boolean; last: string; sync: () => void }

/** Thumbs: a stick, the attack cluster, and actions that show up only while they serve. */
export class Thumbs {
  private readonly box = document.createElement('div'); private readonly btns: Btn[] = [];
  constructor(root: HTMLElement, private readonly g: Game, open: (p: 'pause' | 'map' | 'gear' | 'arms' | 'journal') => void) {
    const h = g.hero, A = h.arms, K = g.input, W = g.works, S = h.def.skills, steel = art(WEAPON[h.def.id]); this.box.className = 'touch'; root.classList.add('tc'); this.stick();
    const play = () => !W.pick, idle = () => g.calm > 2 && !g.rift.on && !h.riding, foot = () => play() && !h.riding, gun = () => !!A.cur, fray = () => g.calm < 8 || g.rift.on || !!h.aimUnit || h.cds.some((v) => v > 0);
    // attack cluster: a finger on it can also turn the view. Whatever serves only at times shows up only then
    this.add('Atacar', I.sword, { r: 18, b: 18, s: 74 }, 'M0', { icon: () => (W.pick ? art('wall') : A.cur ? shot(A.cur) : steel), look: true });
    this.add(h.def.right, I.shield, { r: 102, b: 14, s: 50 }, 'M2', { icon: () => (W.pick ? I.undo : gun() ? I.aim : h.def.id === 'guardian' ? art('shieldi') : steel), when: () => !h.riding && (W.pick !== null || gun() || fray()), hold: () => gun() && !W.pick });
    this.add('Saltar', I.jump, { r: 22, b: 102, s: 50 }, 'Space', { when: play }); this.add('Esquivar', I.dash, { r: 92, b: 74, s: 46 }, 'KeyQ', { when: foot });
    S.forEach((s, i) => this.add(s.name, art(h.def.id + i), [{ r: 160, b: 14, s: 44 }, { r: 146, b: 66, s: 44 }, { r: 82, b: 130, s: 44 }][i], `Digit${i + 1}`, { when: () => foot() && fray(), rest: () => h.cds[i] / h.recharge(s.cd), count: () => (h.cds[i] > 0 ? String(Math.ceil(h.cds[i])) : '') }));
    this.add('Beber poción', art('flask'), { r: 212, b: 14, s: 42 }, 'KeyF', { when: () => play() && h.potions > 0 && h.hp < h.max * 0.75, count: () => String(h.potions) }); this.add('Avatar', '<i class="mk"></i>', { r: 22, b: 160, s: 48 }, 'KeyX', { when: () => foot() && h.fury >= 100 });
    this.add('Garra', I.hook, { r: 198, b: 64, s: 44 }, 'KeyE', { when: () => foot() && h.agile.can.hook, rest: () => h.agile.rest }); this.add('Recargar', I.reload, { r: 134, b: 116, s: 42 }, 'KeyR', { when: () => foot() && gun() && (A.ammo.get(A.cur!) ?? 0) < A.size(A.cur!) });
    this.add('Girar la pieza', I.turn, { r: 22, b: 102, s: 50 }, () => (K.wheel = 1), { when: () => !!W.pick }); this.add('Dejar de construir', I.quit, { r: 92, b: 74, s: 46 }, 'KeyZ', { when: () => !!W.pick }); this.add('Bajar del caballo', I.horse, { r: 92, b: 74, s: 46 }, 'KeyH', { when: () => h.riding });
    this.swap(() => foot() && A.own.size > 0);
    // the rest waits in a drawer, each with its name
    const T = { r: 0, b: 0, s: 0 }, inn = (name: string, d: string, act: string | (() => void), when: () => boolean) => this.add(name, d, T, act, { when, drawer: true }); this.drawer.className = 't-drawer'; this.drawer.hidden = true;
    inn('Cambiar de vista', I.eye, 'KeyV', () => play()); inn('Agacharte', I.slide, 'KeyC', foot); inn('Llamar al caballo', I.horse, 'KeyH', idle); inn('Construir', art('wall'), 'KeyZ', () => play() && idle() && g.war.near?.owner === 0);
    inn('Todos conmigo', I.follow, 'KeyT', () => play() && !g.rift.on && g.war.crew.all().length > 0); inn('¡A la carga!', art('flag'), 'KeyG', () => play() && !g.rift.on && g.war.troops().length > 0); inn('Equipo', art('helm'), () => open('gear'), () => true); inn('Focos', shot('colmillo'), () => open('arms'), () => A.own.size > 0); if (!g.arcade) inn('Diario', I.book, () => open('journal'), () => true); if (document.fullscreenEnabled) inn('Pantalla completa', I.full, () => void wide(!document.fullscreenElement), () => true);
    const bar = document.createElement('nav'), top = (name: string, d: string, run: () => void) => { const e = document.createElement('button'); e.type = 'button'; e.setAttribute('aria-label', name); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; e.addEventListener('click', run); bar.append(e); return e; };
    if (!g.arcade) this.above = top('Vista de mando', I.crew, () => { this.shut(); g.toggleCommand(); }); this.more = top('Más acciones', I.more, () => { this.drawer.hidden = !this.drawer.hidden; this.more!.classList.toggle('on', !this.drawer.hidden); }); top('Pausa', I.pause, () => { this.shut(); open('pause'); });
    root.addEventListener('touchstart', (e) => { if (!this.drawer.hidden && !(e.target as Element).closest('.t-drawer,nav')) this.shut(); }, { passive: true }); g.engine.view.gl.domElement.addEventListener('touchstart', () => this.shut(), { passive: true });
    const turn = document.createElement('div'); turn.className = 'turn'; turn.innerHTML = '<p>Gira el móvil para jugar</p>'; this.box.append(bar, this.drawer); root.append(this.box, turn);
  }
  private readonly drawer = document.createElement('div'); private more: HTMLElement | null = null; private above: HTMLElement | null = null;
  private shut() { this.drawer.hidden = true; this.more?.classList.remove('on'); }
  private stick() {
    const K = this.g.input, pad = document.createElement('div'); pad.className = 'pad'; pad.innerHTML = '<b><i></i></b>'; const ring = pad.firstChild as HTMLElement, nub = ring.firstChild as HTMLElement; let id = -1, ox = 0, oy = 0;
    // it comes to wherever the thumb lands
    const mv = (t: Touch) => { const x = (t.clientX - ox) / 42, y = (t.clientY - oy) / 42, m = Math.hypot(x, y), l = Math.max(1, m); K.stick = [x / l, -y / l]; nub.style.transform = `translate(${(x / l) * 34}px,${(y / l) * 34}px)`; pad.classList.toggle('run', m > 1.15); if (m > 1.15) K.press('ShiftLeft'); else K.drop('ShiftLeft'); };
    pad.addEventListener('touchstart', (e) => { if (id >= 0) return; const t = e.targetTouches[0], r = pad.getBoundingClientRect(); id = t.identifier; ox = Math.max(r.left + 50, t.clientX); oy = Math.min(r.bottom - 50, t.clientY); ring.style.left = `${ox - r.left - 50}px`; ring.style.top = `${oy - r.top - 50}px`; pad.classList.add('held'); mv(t); e.preventDefault(); }); pad.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === id) mv(t); e.preventDefault(); }); const end = (e: TouchEvent) => { let mine = false; for (const t of e.changedTouches) if (t.identifier === id) mine = true; if (!mine) return; id = -1; ring.style.left = ring.style.top = ''; pad.classList.remove('held'); K.stick = [0, 0]; K.drop('ShiftLeft'); nub.style.transform = ''; pad.classList.remove('run'); }; pad.addEventListener('touchend', end); pad.addEventListener('touchcancel', end); this.box.append(pad);
  }
  private readonly rack = document.createElement('div'); private rackT = 0;
  /** What a tap brings to hand: the last focus used, or steel when a focus is already there. */
  private get other(): GunId | null { const A = this.g.hero.arms; return A.cur ? null : A.own.has(A.last) ? A.last : (GUN_IDS.find((k) => A.own.has(k)) ?? null); }
  private readonly arm = (id: GunId | null) => (id ? shot(id) : art(WEAPON[this.g.hero.def.id]));
  /** Weapons at a tap: one switches between the last two, and a finger that stays opens them all, to slide onto one or tap it. */
  private swap(when: () => boolean) {
    const A = this.g.hero.arms, box = this.rack; box.className = 't-rack'; box.hidden = true;
    this.add('Cambiar de arma', I.sword, { r: 80, b: 182, s: 50 }, () => undefined, { when: () => { const v = when(); if (!v || (!box.hidden && performance.now() > this.rackT)) box.hidden = true; return v; }, icon: () => this.arm(this.other) });
    const b = this.btns.at(-1)!, el = b.el; el.classList.add('t-swap'); b.sign = shot('colmillo'); let id = -1, wait = 0;
    const cell = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('.t-rack button') as HTMLElement | null), take = (c: HTMLElement) => { A.draw((c.dataset.arm || null) as GunId | null); box.hidden = true; };
    const open = () => { wait = 0; this.rackT = performance.now() + 5000; box.replaceChildren(...[null, ...GUN_IDS.filter((k) => A.own.has(k))].map((k) => { const c = document.createElement('button'); c.type = 'button'; c.dataset.arm = k ?? ''; c.innerHTML = `${this.arm(k)}<span>${k ? GUNS[k].name : 'Acero'}</span><small>${k ? A.ammo.get(k) ?? 0 : ''}</small>`; c.classList.toggle('on', k === A.cur); return c; })); box.hidden = false; };
    box.addEventListener('touchstart', (e) => { e.preventDefault(); const c = (e.target as Element).closest('button'); if (c) take(c); });
    const mine = (e: TouchEvent) => { for (const t of e.changedTouches) if (t.identifier === id) return t; return null; };
    el.addEventListener('touchstart', (e) => { id = e.targetTouches[0].identifier; el.classList.add('on'); clearTimeout(wait); if (box.hidden) wait = window.setTimeout(open, 260); });
    el.addEventListener('touchmove', (e) => { const t = mine(e), c = t && !box.hidden ? cell(t.clientX, t.clientY) : null; if (t) for (const o of box.children) o.classList.toggle('over', o === c); });
    el.addEventListener('touchend', (e) => { const t = mine(e); if (!t) return; id = -1; el.classList.remove('on'); if (wait) { clearTimeout(wait); wait = 0; A.draw(this.other); return; } const c = cell(t.clientX, t.clientY); if (c) take(c); else if (performance.now() > this.rackT - 4700) this.rackT = performance.now() + 4000; });
    el.addEventListener('touchcancel', () => { id = -1; clearTimeout(wait); wait = 0; el.classList.remove('on'); }); this.box.append(box);
    this.g.engine.view.gl.domElement.addEventListener('touchstart', () => (box.hidden = true), { passive: true });
  }
  private add(name: string, d: string, at: Spot, act: string | (() => void), o: { when?: () => boolean; icon?: () => string; rest?: () => number; count?: () => string; /** A tap keeps it down until the next one. */ hold?: () => boolean; look?: boolean; drawer?: boolean } = {}) {
    const K = this.g.input, el = document.createElement('button'); el.setAttribute('aria-label', name); el.innerHTML = `<s></s><b class="f">${face(d)}</b><em></em>`; Object.assign(el.style, { [at.l === undefined ? 'right' : 'left']: `${at.l ?? at.r}px`, bottom: `${at.b}px`, width: `${at.s}px`, height: `${at.s}px` }); let on = false, x = 0, y = 0, held = false, id = -1;
    if (o.drawer) { el.removeAttribute('style'); el.insertAdjacentHTML('beforeend', `<span>${name}</span>`); el.addEventListener('click', () => { this.shut(); if (typeof act === 'string') { K.press(act); K.drop(act); } else act(); }); this.btns.push({ el, pic: el.querySelector('.f')!, veil: el.querySelector('s')!, note: el.querySelector('em')!, d, sign: d, when: o.when ?? (() => true), shown: true, last: '', sync: () => undefined }); this.drawer.append(el); return; }
    const set = (v: boolean) => { on = v; el.classList.toggle('on', v); if (typeof act === 'string') { if (v) K.press(act); else K.drop(act); } };
    el.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.targetTouches[0]; id = t.identifier; x = t.clientX; y = t.clientY; if (typeof act !== 'string') { act(); return; } held = !!o.hold?.(); if (held && on) set(false); else set(true); });
    if (o.look) el.addEventListener('touchmove', (e) => { e.preventDefault(); /* the list of what moved carries the other thumb too */ for (const t of e.changedTouches) if (t.identifier === id) { K.dx += (t.clientX - x) * 2.1; K.dy += (t.clientY - y) * 2.1; x = t.clientX; y = t.clientY; } });
    const end = (e: Event) => { e.preventDefault(); if (typeof act === 'string' && !held) set(false); }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    const b: Btn = { el, pic: el.querySelector('.f')!, veil: el.querySelector('s')!, note: el.querySelector('em')!, d, sign: d, when: o.when ?? (() => true), icon: o.icon, rest: o.rest, count: o.count, shown: true, last: '', sync: () => { if (on && typeof act === 'string' && (!K.has(act) || (held && !o.hold?.()))) set(false); } }; this.btns.push(b); this.box.append(el);
  }
  /** What each button does, for the pause panel. */
  get legend() { return this.btns.map((b) => `<p><span class="tk">${face(b.sign)}</span>${b.el.getAttribute('aria-label')}</p>`).join(''); }
  /** Ten times a second. */
  update() { this.above?.toggleAttribute('hidden', this.g.rift.on || this.g.hero.riding); for (const b of this.btns) { const v = b.when(); if (v !== b.shown) { b.shown = v; b.el.hidden = !v; } b.sync(); if (!v) continue; const d = b.icon?.() ?? b.d; if (d !== b.d) { b.d = d; b.pic.innerHTML = face(d); } const r = b.rest ? Math.max(0, Math.min(1, b.rest())).toFixed(2) : '0', n = b.count?.() ?? ''; if (b.last !== r + n) { b.last = r + n; b.veil.style.transform = `scaleY(${r})`; b.note.textContent = n; } } }
}
