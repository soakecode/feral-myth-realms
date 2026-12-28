import type { Game } from './game.js';
import type { Input } from './input.js';

/** Buttons of the standard layout. */
const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const;
/** What each button is while playing, alone and with LB held. */
const PLAIN: Partial<Record<number, string>> = { [B.a]: 'Space', [B.b]: 'KeyQ', [B.y]: 'Digit4', [B.lt]: 'M2', [B.rt]: 'M0', [B.r3]: 'KeyC', [B.up]: 'KeyF', [B.down]: 'KeyH', [B.left]: 'KeyZ', [B.right]: 'Tab', [B.menu]: 'KeyP', [B.view]: 'KeyM' };
const WITH_LB: Partial<Record<number, string>> = { [B.a]: 'Digit1', [B.b]: 'Digit2', [B.x]: 'Digit3', [B.y]: 'KeyX', [B.up]: 'KeyG', [B.down]: 'KeyT', [B.left]: 'KeyN', [B.right]: 'KeyB', [B.r3]: 'KeyV', [B.view]: 'KeyJ', [B.menu]: 'KeyI', [B.lt]: 'M2', [B.rt]: 'M0' };
/** Shown instead of the keys while a pad is in use. */
export const PAD_KEYS: Array<[string, string]> = [['Palanca izq.', 'Moverte; púlsala para correr'], ['Palanca der.', 'Mirar; púlsala para agacharte o deslizarte'], ['RT', 'Golpear o disparar'], ['LT', 'Bloquear, apuntar o lanzar'], ['A', 'Saltar, trepar y planear'], ['B', 'Esquivar; en el aire, impulso'], ['X', 'Usar, hablar, montar o recargar'], ['Y', 'Acero o último foco'], ['RB', 'Siguiente foco'], ['LB', 'Un toque: lanzar la Garra'], ['LB + A B X', 'Habilidades'], ['LB + Y', 'Avatar, con la furia llena'], ['Cruceta ↑', 'Beber poción'], ['Cruceta ↓', 'Llamar al caballo o desmontar'], ['Cruceta ←', 'Construir defensas'], ['Cruceta →', 'Vista de mando'], ['LB + ↑', 'Soldados: cargar donde miras'], ['LB + ↓', 'Todos: volver contigo'], ['LB + ←', 'Mandar a los tuyos a por el árbol o la roca que miras'], ['LB + →', 'Gobernar un lugar tuyo'], ['LB + palanca der.', 'Primera o tercera persona; mantén para verte desde fuera'], ['Vista', 'Mapa; con LB, diario'], ['Menú', 'Pausa; con LB, equipo y talentos']];
/** The PlayStation a pad was made for, 0 for the rest: by the maker's number, since a plain «Wireless Controller» can be anybody's. */
export const sony = (id: string) => (/dualsense|0ce6|0df2/i.test(id) ? 5 : /054c|dualshock|playstation/i.test(id) ? 4 : 0);
const SONY: Record<string, string> = { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', Menú: 'Options' };
/** Button names as they are printed on the pad in hand. */
export const caps = (t: string, ps: number) => (ps ? t.replace(/(?<![\p{L}\d])(?:[LR][BT]|[ABXY]|Menú)(?![\p{L}\d])/gu, (m) => SONY[m]).replace(/^Vista$/, ps > 4 ? 'Crear' : 'Share') : t);
/** Dead middle, then a gentle start and a quick end. */
export function curve(x: number, y: number, dead = 0.14, power = 1.7): [number, number] { const l = Math.hypot(x, y); if (l < dead) return [0, 0]; const k = Math.pow(Math.min(1, (l - dead) / (0.97 - dead)), power) / l; return [x * k, y * k]; }
type Where = 'menu' | 'panel' | 'talk' | 'gift' | 'command' | 'works' | 'play';
const LIST = ['pause', 'gear', 'arms', 'journal', 'map'] as const;

/** A gamepad: plays by pressing the same keys a hand would, and walks the menus from button to button. */
export class Pad {
  private readonly was = new Array<boolean>(17).fill(false); private readonly now = new Array<boolean>(17).fill(false); private readonly held = new Map<number, string>(); private readonly taps: string[] = [];
  private where: Where = 'menu'; private run = false; private lb = 0; private lbUsed = false; private rep = 0; private repT = 0; private shake = 0; private fast = 0; private spot: DOMRect | null = null; private told = false; private aimed: Element | null = null; private id = ''; private maker = 0;
  constructor(private readonly I: Input, private readonly g: Game, private readonly live: () => boolean) {
    const hand = () => this.leave(); addEventListener('keydown', hand); addEventListener('mousedown', hand); addEventListener('gamepadconnected', () => (this.rest = 0)); addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) hand(); });
  }
  /** The button A would press, marked by hand: the page may not have the keyboard. */
  private aim(e: Element | null) { if (this.aimed === e) return; this.aimed?.classList.remove('aimed'); this.aimed = e; e?.classList.add('aimed'); }
  private leave() { if (!this.I.pad) return; this.I.pad = false; this.I.ps = 0; this.aim(null); document.body.classList.remove('padded'); this.release(); }
  private release() { for (const c of this.held.values()) this.I.drop(c); this.held.clear(); if (this.run) { this.run = false; this.I.drop('ShiftLeft'); } this.lb = 0; if (this.I.pad || !this.I.touch) this.I.stick[0] = this.I.stick[1] = 0; }
  private hit(b: number) { return this.now[b] && !this.was[b]; }
  private tap(c: string) { this.I.press(c); this.taps.push(c); }
  private hold(b: number, c: string) { this.I.press(c); this.held.set(b, c); }
  /** Asking the browser for its pads every frame costs more than reading one: with none about, it is asked twice a second. */
  private rest = 0;
  private pad(): Gamepad | null { if (this.rest-- > 0) return null; const l = navigator.getGamepads?.() ?? []; for (const p of l) if (p?.connected && p.buttons.length >= 12) { this.rest = 0; return p; } this.rest = 30; return null; }
  private place(): Where { if (!this.live()) return 'menu'; const g = this.g, H = g.hud; return H.panel ? 'panel' : H.card.on || H.talk.on ? 'talk' : H.gifts.on ? 'gift' : g.works.pick ? 'works' : g.mode === 'command' ? 'command' : 'play'; }

  update(dt: number) {
    const I = this.I, p = this.pad(); for (const c of this.taps) I.drop(c); this.taps.length = 0; const H = this.g.haptics; if (!p) { if (I.touch && this.g.settings.rumble && !this.g.paused && this.live()) H.update(dt, null, true); else H.hush(); this.leave(); return; }
    for (let i = 0; i < 17; i++) { this.was[i] = this.now[i]; const b = p.buttons[i]; this.now[i] = !!b && (b.pressed || b.value > 0.4); } const [lx, ly] = curve(p.axes[0] ?? 0, p.axes[1] ?? 0, 0.16, 1.15), [rx, ry] = curve(p.axes[2] ?? 0, p.axes[3] ?? 0);
    if (!I.pad) { H.hush(); if (!this.now.some(Boolean) && !lx && !ly && !rx && !ry) return; I.pad = true; document.body.classList.add('padded'); if (this.live() && !this.told && this.g.audio.asleep) { this.told = true; this.g.hud.toast('Pulsa una tecla o haz clic una vez para que suene el juego'); } }
    if (p.id !== this.id) { this.id = p.id; this.maker = sony(p.id); } I.ps = this.maker;
    const at = this.place(); if (at !== this.where) { this.release(); this.where = at; this.spot = null; this.rep = 0; this.aim(null); if (at !== 'panel' && at !== 'menu') (document.activeElement as HTMLElement | null)?.blur?.(); }
    for (const [b, c] of this.held) if (!this.now[b]) { this.held.delete(b); I.drop(c); }
    // one step per push of the stick or the cross, then a steady pace
    const vx = +this.now[B.right] - +this.now[B.left] || (Math.abs(lx) > 0.5 ? Math.sign(lx) : 0), vy = +this.now[B.down] - +this.now[B.up] || (Math.abs(ly) > 0.5 ? Math.sign(ly) : 0), dir = Math.abs(ly) > Math.abs(lx) || !vx ? (vy ? (vy > 0 ? 3 : 1) : 0) : vx > 0 ? 2 : 4; let step = 0; if (dir !== this.rep) { this.rep = dir; this.repT = 0.38; step = dir; } else if (dir && (this.repT -= dt) < 0) { this.repT = 0.11; step = dir; }
    if (at === 'menu' || at === 'panel') this.menu(at, step, ry, dt); else if (at === 'talk') { for (const b of [B.a, B.x, B.b]) if (this.hit(b)) this.hold(b, 'Enter'); I.stick[1] = -ly; I.dx += rx * 900 * dt; I.dy += ry * 520 * dt; if (step === 1) this.tap('ArrowUp'); if (step === 3) this.tap('ArrowDown'); if (this.hit(B.menu)) this.tap('Escape'); }
    else if (at === 'command') this.command(lx, ly, rx, ry); else this.play(at, lx, ly, rx, ry, dt);
    this.rumble(p, dt);
  }

  // ---- playing ------------------------------------------------------------------------------------------------------
  private look(rx: number, ry: number, dt: number) {
    const I = this.I, h = this.g.hero, far = Math.hypot(rx, ry) > 0.92; this.fast += ((far ? 1 : 0) - this.fast) * Math.min(1, dt * (far ? 3 : 12)); if (!rx && !ry) return;
    // the view slows down over a rival, so that the stick can stop on them
    const k = dt * (1 + this.fast * 0.45) * (h.aimUnit ? 0.62 : 1); I.dx += rx * 1450 * k; I.dy += ry * 860 * k;
  }
  private play(at: Where, lx: number, ly: number, rx: number, ry: number, dt: number) {
    const I = this.I, g = this.g, h = g.hero, W = g.works; I.stick[0] = lx; I.stick[1] = -ly; this.look(rx, ry, dt);
    if (this.hit(B.l3)) { this.run = true; I.press('ShiftLeft'); } if (this.run && Math.hypot(lx, ly) < 0.35) { this.run = false; I.drop('ShiftLeft'); }
    if (at === 'works') { if (this.hit(B.a) || this.hit(B.rt)) this.tap('M0'); if (this.hit(B.x) || this.hit(B.lt)) this.tap('M2'); if (this.hit(B.b)) this.tap('KeyZ'); if (this.hit(B.left)) I.wheel--; if (this.hit(B.right)) I.wheel++; if (this.hit(B.rb)) W.next(1); if (this.hit(B.lb)) W.next(-1); if (this.hit(B.menu)) this.tap('KeyP'); return; }
    if (at === 'gift') { const i = this.hit(B.left) ? 1 : this.hit(B.up) ? 2 : this.hit(B.right) ? 3 : 0; if (i) { this.tap('Digit' + i); return; } }
    if (this.hit(B.lb)) { this.lb = 0.001; this.lbUsed = false; } if (this.lb > 0) { this.lb += dt; if (!this.now[B.lb]) { if (!this.lbUsed && this.lb < 0.35) this.tap('KeyE'); this.lb = 0; } }
    const alt = this.lb > 0; for (let b = 0; b < 16; b++) {
      if (!this.hit(b) || b === B.lb || b === B.l3 || (at === 'gift' && b >= B.up)) continue; if (alt) this.lbUsed = true; if (b === B.rb) { I.wheel += 1; continue; }
      if (b === B.x && !alt) { const p = g.war.prompt; this.hold(b, p ? 'Key' + p.key : h.arms.cur && !h.riding ? 'KeyR' : 'KeyE'); continue; } const c = (alt ? WITH_LB : PLAIN)[b]; if (c) this.hold(b, c);
    }
  }
  /** From above: the middle of the screen is the pointer. */
  private command(lx: number, ly: number, rx: number, ry: number) {
    const I = this.I, O = this.g.hud.orders; I.stick[0] = lx; I.stick[1] = -ly; I.mx = innerWidth / 2; I.my = innerHeight / 2; const turn = (b: number, c: string, on: boolean) => { if (on && !this.held.has(b)) this.hold(b, c); else if (!on && this.held.has(b)) { this.held.delete(b); I.drop(c); } }; turn(90, 'KeyQ', rx < -0.3); turn(91, 'KeyE', rx > 0.3); I.wheel += ry * 0.35;
    if (this.hit(B.a)) O.brush(true); else if (this.now[B.a]) O.brush(false); if (this.hit(B.x) || this.hit(B.rt)) this.tap('M2'); if (this.hit(B.y)) O.cycle(); if (this.hit(B.r3)) this.tap('Space'); if (this.hit(B.down)) this.tap('KeyB'); if (this.hit(B.b) || this.hit(B.menu)) this.tap('Tab'); if (this.hit(B.up)) this.tap('KeyZ'); if (this.hit(B.left)) this.tap('KeyX'); if (this.hit(B.right)) this.tap('KeyC'); if (this.hit(B.lb)) this.tap('KeyT'); if (this.hit(B.rb)) this.tap('KeyG');
  }
  /** Every blow says what it feels like; explosions, falls and roars are told by how much they shake the view. */
  private rumble(p: Gamepad, real: number) {
    const g = this.g, H = g.haptics, s = this.live() ? g.hero.shake : 0, up = s - this.shake; this.shake = s; if (!g.settings.rumble || g.paused || !this.live()) { H.hush(); return; }
    if (up > 0.12) H.give(s * 0.7, 0.2 + s * 0.45, 80 + s * 180); H.update(real, p, false);
  }

  // ---- menus ----------------------------------------------------------------------------------------------------------
  private items(box: Element) { return [...box.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')].filter((e) => e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? e.offsetParent !== null); }
  private menu(at: Where, step: number, ry: number, dt: number) {
    const box = at === 'menu' ? document.querySelector('#menu') : document.querySelector('#hud .pane'), I = this.I, H = this.live() ? this.g.hud : null; if (!box) return; const list = this.items(box), f = document.activeElement as HTMLElement | null; let e = f && list.includes(f) ? f : null;
    // what was pressed may have redrawn everything: stay where it was
    if (!e && list.length) { const s = this.spot; e = s ? list.reduce((a, b) => (this.gap(b, s) < this.gap(a, s) ? b : a)) : (list.find((b) => b.classList.contains('go')) ?? list[0]); e.focus({ preventScroll: !s }); } if (!e) return;
    if (step) { const range = e instanceof HTMLInputElement && e.type === 'range'; if (range && step % 2 === 0) { const i = e as HTMLInputElement; if (step === 2) i.stepUp(); else i.stepDown(); i.dispatchEvent(new Event('input', { bubbles: true })); } else { const n = this.next(e, list, step); if (n) { n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); e = n; if (this.live()) this.g.audio.play('ui', 0.15); } } }
    this.aim(e); this.spot = e.getBoundingClientRect(); if (ry) box.scrollTop += ry * 1100 * dt;
    if (this.hit(B.a)) { if (e instanceof HTMLSelectElement) { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } else e.click(); return; }
    if (at === 'menu') { if (this.hit(B.b) && document.body.classList.contains('pick')) document.querySelector<HTMLElement>('#back')?.click(); return; }
    if (this.hit(B.b) || this.hit(B.menu)) { this.tap('Escape'); return; } const turn = +this.hit(B.rb) - +this.hit(B.lb), p = H!.panel; if (!turn || !p || !(LIST as readonly string[]).includes(p)) return; const open = LIST.filter((q) => (q !== 'map' || !this.g.rift.on) && (q !== 'journal' || !this.g.arcade) && (q !== 'map' || !this.g.arcade)); this.spot = null; if (p === 'pause') this.g.audio.hold(false); H!.open(open[(open.indexOf(p as (typeof LIST)[number]) + turn + open.length) % open.length]); void I;
  }
  private gap(e: Element, s: DOMRect) { const r = e.getBoundingClientRect(); return Math.hypot(r.left - s.left, r.top - s.top); }
  /** The nearest button on that side: 1 up, 2 right, 3 down, 4 left. */
  private next(e: Element, list: HTMLElement[], step: number) {
    const a = e.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let b: HTMLElement | null = null, s = 1e9;
    for (const o of list) { if (o === e) continue; const r = o.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay, up = step % 2 === 1, along = step === 1 ? -dy : step === 3 ? dy : step === 2 ? dx : -dx; if (along < 4) continue; const side = up ? Math.max(0, r.left - a.right, a.left - r.right) : Math.max(0, r.top - a.bottom, a.top - r.bottom), k = along + side * 2.4 + (up ? Math.abs(dx) : Math.abs(dy)) * 0.12; if (k < s) { s = k; b = o; } } return b;
  }
}
