import './touch.css';
import { GUNS } from '../game/guns.js';
import type { Game } from '../game/game.js';

const I = {
  crew: 'M8 9m-3 0a3 3 0 106 0 3 3 0 10-6 0M2.500 19c0-3.500 2-5.500 5.500-5.500s5.500 2 5.500 5.500M16.500 8m-2.300 0a2.300 2.300 0 104.600 0 2.300 2.300 0 10-4.600 0M16 13c3.500 0 5.500 2 5.500 5',
  eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0',
  sword: 'M5 19l3-3M6.500 14.500l3 3M9 15L19 5V3h-2L7 13', aim: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 12m-6 0a6 6 0 1012 0 6 6 0 10-12 0', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', dash: 'M3 8h9M5 12h10M3 16h9M15 7l5 5-5 5', jump: 'M12 20V6M6 11l6-6 6 6M6 21h12', slide: 'M4 7l6 5h6l4 5M4 20h16M14 6m-2 0a2 2 0 104 0 2 2 0 10-4 0', reload: 'M19 12a7 7 0 11-2-5M18 3v4h-4', hook: 'M4 4l9 9M13 13c4 0 6 2 6 5M13 13c0 4 2 6 5 6M9 9l3-1', avatar: 'M12 3l2.600 5.600 6 .7-4.400 4.200 1.100 6L12 16.600 6.700 19.500l1.100-6L3.400 9.300l6-.7z', potion: 'M10 3h4M11 3v5l-4 7a4 4 0 003.500 6h3a4 4 0 003.500-6l-4-7V3M8 15h8', horse: 'M5 20V10l4-5 1 2 6 2 2 4-3 1-3-1v7M9 13v7', charge: 'M5 21V3M5 4h13l-3 4 3 4H5', follow: 'M8 8m-3 0a3 3 0 106 0 3 3 0 10-6 0M3 20c0-4 2-6 5-6s5 2 5 6M21 10h-6M18 7l-3 3 3 3', build: 'M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6', turn: 'M5 12a7 7 0 107-7M12 2L9 5l3 3', undo: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', quit: 'M6 6l12 12M18 6L6 18', pause: 'M9 5v14M15 5v14', map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', gear: 'M8 4L4 7l2 4 2-1v10h8V10l2 1 2-4-4-3c-1 2-7 2-8 0z', focus: GUNS.colmillo.icon, book: 'M12 6c-2-2-5-2-8-1v14c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1zM12 6v14',
};
type Spot = { r?: number; l?: number; b: number; s: number };
interface Btn { el: HTMLButtonElement; pic: SVGPathElement; veil: HTMLElement; note: HTMLElement; d: string; when: () => boolean; icon?: () => string; rest?: () => number; count?: () => string; shown: boolean; last: string; sync: () => void }

/** Thumbs: a stick, the attack cluster, and actions that show up only while they serve. */
export class Thumbs {
  private readonly box = document.createElement('div'); private readonly btns: Btn[] = [];
  constructor(root: HTMLElement, private readonly g: Game, open: (p: 'pause' | 'map' | 'gear' | 'arms' | 'journal') => void) {
    const h = g.hero, A = h.arms, K = g.input, W = g.works, S = h.def.skills; this.box.className = 'touch'; root.classList.add('tc'); this.stick();
    const play = () => !W.pick, idle = () => g.calm > 2 && !g.rift.on && !h.riding, foot = () => play() && !h.riding, gun = () => !!A.cur;
    // attack cluster: a finger on it can also turn the view
    this.add('Atacar', I.sword, { r: 20, b: 24, s: 84 }, 'M0', { icon: () => (W.pick ? I.build : A.cur ? GUNS[A.cur].icon : I.sword), look: true });
    this.add(h.def.right, I.shield, { r: 116, b: 16, s: 58 }, 'M2', { icon: () => (W.pick ? I.undo : gun() ? I.aim : h.def.id === 'guardian' ? I.shield : I.sword), when: () => !h.riding, hold: () => gun() && !W.pick });
    this.add('Saltar', I.jump, { r: 26, b: 120, s: 62 }, 'Space', { when: play }); this.add('Esquivar', I.dash, { r: 112, b: 84, s: 56 }, 'KeyQ', { when: foot }); this.add('Deslizarte o agacharte', I.slide, { r: 240, b: 74, s: 48 }, 'KeyC', { when: foot });
    S.forEach((s, i) => this.add(s.name, s.icon, [{ r: 184, b: 16, s: 50 }, { r: 180, b: 74, s: 50 }, { r: 158, b: 132, s: 50 }][i], `Digit${i + 1}`, { when: foot, rest: () => h.cds[i] / h.recharge(s.cd), count: () => (h.cds[i] > 0 ? String(Math.ceil(h.cds[i])) : '') }));
    this.add('Beber poción', I.potion, { r: 242, b: 16, s: 48 }, 'KeyF', { when: () => play() && h.potions > 0, count: () => String(h.potions) }); this.add('Avatar', I.avatar, { r: 30, b: 190, s: 54 }, 'KeyX', { when: () => foot() && h.fury >= 100 });
    this.add('Garra', I.hook, { r: 94, b: 148, s: 54 }, 'KeyE', { when: () => foot() && h.agile.can.hook, rest: () => h.agile.rest }); this.add('Recargar', I.reload, { r: 216, b: 130, s: 48 }, 'KeyR', { when: () => foot() && gun() && (A.ammo.get(A.cur!) ?? 0) < A.size(A.cur!) });
    this.add('Cambiar de foco', I.focus, { r: 96, b: 208, s: 46 }, () => (K.wheel = 1), { when: () => foot() && A.own.size > 0 });
    const army = () => play() && !g.rift.on && g.war.troops().length > 0; this.add('Tropas: cargar', I.charge, { r: 154, b: 190, s: 46 }, 'KeyG', { when: army }); this.add('Todos conmigo', I.follow, { r: 208, b: 186, s: 46 }, 'KeyT', { when: () => play() && !g.rift.on && g.war.crew.all().length > 0 }); this.add('Vista de mando', I.crew, { l: 164, b: 188, s: 48 }, () => g.toggleCommand(), { when: () => g.mode === 'command' || (play() && !g.rift.on && !g.arcade && !h.riding) });
    this.add('Caballo', I.horse, { l: 164, b: 20, s: 48 }, 'KeyH', { when: () => play() && (h.riding || idle()) }); this.add('Cambiar de vista', I.eye, { l: 164, b: 132, s: 48 }, 'KeyV', { when: () => play() && idle() }); this.add('Construir', I.build, { l: 164, b: 76, s: 48 }, 'KeyZ', { when: () => play() && idle() && g.war.near?.owner === 0 }); this.add('Girar la pieza', I.turn, { r: 26, b: 120, s: 62 }, () => (K.wheel = 1), { when: () => !!W.pick }); this.add('Dejar de construir', I.quit, { l: 164, b: 76, s: 48 }, 'KeyZ', { when: () => !!W.pick });
    const bar = document.createElement('nav'), top = (name: string, d: string, p: Parameters<typeof open>[0]) => { const e = document.createElement('button'); e.setAttribute('aria-label', name); e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; e.addEventListener('click', () => { if (p !== 'map' || !g.rift.on) open(p); }); bar.append(e); }; top('Pausa', I.pause, 'pause'); if (!g.arcade) top('Mapa', I.map, 'map'); top('Equipo y talentos', I.gear, 'gear'); top('Focos', I.focus, 'arms'); if (!g.arcade) top('Diario', I.book, 'journal');
    const turn = document.createElement('div'); turn.className = 'turn'; turn.innerHTML = '<p>Gira el móvil para jugar</p>'; this.box.append(bar); root.append(this.box, turn);
  }
  private stick() {
    const K = this.g.input, pad = document.createElement('div'); pad.className = 'pad'; pad.innerHTML = '<i></i>'; const nub = pad.firstChild as HTMLElement; let id = -1;
    const mv = (t: Touch) => { const r = pad.getBoundingClientRect(), x = (t.clientX - r.left - r.width / 2) / 52, y = (t.clientY - r.top - r.height / 2) / 52, m = Math.hypot(x, y), l = Math.max(1, m); K.stick = [x / l, -y / l]; nub.style.transform = `translate(${(x / l) * 42}px,${(y / l) * 42}px)`; pad.classList.toggle('run', m > 1.15); if (m > 1.15) K.press('ShiftLeft'); else K.drop('ShiftLeft'); };
    pad.addEventListener('touchstart', (e) => { id = e.changedTouches[0].identifier; mv(e.changedTouches[0]); e.preventDefault(); }); pad.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === id) mv(t); e.preventDefault(); }); const end = () => { id = -1; K.stick = [0, 0]; K.drop('ShiftLeft'); nub.style.transform = ''; pad.classList.remove('run'); }; pad.addEventListener('touchend', end); pad.addEventListener('touchcancel', end); this.box.append(pad);
  }
  private add(name: string, d: string, at: Spot, act: string | (() => void), o: { when?: () => boolean; icon?: () => string; rest?: () => number; count?: () => string; /** A tap keeps it down until the next one. */ hold?: () => boolean; look?: boolean } = {}) {
    const K = this.g.input, el = document.createElement('button'); el.setAttribute('aria-label', name); el.innerHTML = `<s></s><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><em></em>`; Object.assign(el.style, { [at.l === undefined ? 'right' : 'left']: `${at.l ?? at.r}px`, bottom: `${at.b}px`, width: `${at.s}px`, height: `${at.s}px` }); let on = false, x = 0, y = 0, held = false;
    const set = (v: boolean) => { on = v; el.classList.toggle('on', v); if (typeof act === 'string') { if (v) K.press(act); else K.drop(act); } };
    el.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; x = t.clientX; y = t.clientY; if (typeof act !== 'string') { act(); return; } held = !!o.hold?.(); if (held && on) set(false); else set(true); });
    if (o.look) el.addEventListener('touchmove', (e) => { const t = e.changedTouches[0]; K.dx += (t.clientX - x) * 2.1; K.dy += (t.clientY - y) * 2.1; x = t.clientX; y = t.clientY; e.preventDefault(); });
    const end = (e: Event) => { e.preventDefault(); if (typeof act === 'string' && !held) set(false); }; el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    const b: Btn = { el, pic: el.querySelector('path')!, veil: el.querySelector('s')!, note: el.querySelector('em')!, d, when: o.when ?? (() => true), icon: o.icon, rest: o.rest, count: o.count, shown: true, last: '', sync: () => { if (on && typeof act === 'string' && (!K.has(act) || (held && !o.hold?.()))) set(false); } }; this.btns.push(b); this.box.append(el);
  }
  /** What each button does, for the pause panel. */
  get legend() { return this.btns.map((b) => `<span class="tk"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${b.d}"/></svg></span><div>${b.el.getAttribute('aria-label')}</div>`).join(''); }
  /** Ten times a second. */
  update() { for (const b of this.btns) { const v = b.when(); if (v !== b.shown) { b.shown = v; b.el.hidden = !v; } b.sync(); if (!v) continue; const d = b.icon?.() ?? b.d; if (d !== b.d) { b.d = d; b.pic.setAttribute('d', d); } const r = b.rest ? Math.max(0, Math.min(1, b.rest())).toFixed(2) : '0', n = b.count?.() ?? ''; if (b.last !== r + n) { b.last = r + n; b.veil.style.transform = `scaleY(${r})`; b.note.textContent = n; } } }
}
