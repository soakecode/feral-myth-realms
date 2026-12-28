import './story.css';
import { gun } from './art.js';

export interface Step { title: string; text: string; state: 'now' | 'done' }
export interface JournalData { acts: Array<{ name: string; steps: Step[] }>; echoes: Array<{ title: string; text: string | null; place: string }>; voices: Array<{ name: string; text: string; got: boolean }>; people: Array<{ name: string; text: string }>; errands: Array<{ id: string; title: string; who: string; text: string; state: 'now' | 'done'; on: boolean }>; follow: (id: string) => void }

export interface ArmsItem {
  id: string; name: string; text: string; icon: string /* svg path 24x24, stroke */; owned: boolean; equipped: boolean; level: number; max: number;
  cost: number /* shards for the next level, 0 at max */; stats: Array<{ label: string; now: number; next: number; shown: string }> /* now/next 0..1 for bars */;
  traits: Array<{ text: string; level: number; on: boolean }>; where: string /* how to get it, shown when not owned */;
}

export interface Gift { name: string; text: string; beast: 'Lobo' | 'Oso' | 'Cuervo' | 'Ciervo'; tone: string; icon: string; have: number }

export interface Tally { title: string; line: string; won: boolean; rows: Array<[string, string]>; best: string; /** Label of the way out. */ out: string }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const num = (n: number) => n.toLocaleString('es-ES');
const shards = (n: number) => `${num(n)} ${n === 1 ? 'esquirla' : 'esquirlas'}`;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

const NS = 'http://www.w3.org/2000/svg';
function icon(d: string, cls: string, box = 24): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', `0 0 ${box} ${box}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  p.setAttribute('d', d); s.append(p);
  return s;
}

/** `key` identifies a control across re-renders, so focus can return to it. */
function button(cls: string, key: string, text: string, act: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button'; b.dataset.k = key; b.addEventListener('click', act);
  return b;
}

/**
 * Replaces the section's content keeping scroll positions and focus when it is the same panel.
 * The game swallows Tab, so every panel puts focus somewhere and moves it with the arrows.
 */
function paint(host: HTMLElement, kind: 'j' | 'a' | 'y', first: string, nodes: Node[]) {
  const same = host.dataset.panel === kind, active = document.activeElement;
  const key = same && active instanceof HTMLElement && host.contains(active) ? active.dataset.k : undefined;
  const scroll = new Map<string, [number, number]>();
  if (same) host.querySelectorAll<HTMLElement>('[data-s]').forEach((e) => scroll.set(e.dataset.s!, [e.scrollTop, e.scrollLeft]));
  const top = same ? host.scrollTop : 0;
  host.classList.remove('j-host', 'a-host', 'y-host'); host.classList.add(`${kind}-host`);
  host.dataset.panel = kind; host.lang = 'es';
  host.replaceChildren(...nodes);
  host.scrollTop = top;
  host.querySelectorAll<HTMLElement>('[data-s]').forEach((e) => { const at = scroll.get(e.dataset.s!); if (at) [e.scrollTop, e.scrollLeft] = at; });
  const find = (k: string) => Array.from(host.querySelectorAll<HTMLElement>('[data-k]')).find((e) => e.dataset.k === k);
  (find(key ?? first) ?? find(first))?.focus({ preventScroll: true });
}

function arrows(e: KeyboardEvent, list: HTMLElement[], i: number, back: string[], forth: string[]): HTMLElement | null {
  const n = list.length, to = back.includes(e.code) ? i - 1 : forth.includes(e.code) ? i + 1 : e.code === 'Home' ? 0 : e.code === 'End' ? n - 1 : null;
  if (to === null) return null;
  e.preventDefault();
  return list[(to + n) % n];
}

// ---- journal --------------------------------------------------------------------------------------------------
let tab = 0; // the journal reopens on the last tab read

const CHECK = 'M5 12.500l4.500 4.500L19 7.500';

function story(d: JournalData): Node[] {
  return d.acts.filter((a) => a.steps.length).flatMap((a) => {
    const list = el('ol', 'j-steps');
    for (const s of a.steps) {
      const li = el('li', `j-step j-${s.state}`), mark = el('span', 'j-mark'), body = el('div');
      mark.setAttribute('aria-hidden', 'true');
      if (s.state === 'done') mark.append(icon(CHECK, 'j-check'));
      else li.setAttribute('aria-current', 'step');
      body.append(el('b', '', s.title), el('p', '', s.text), el('span', 't-live', s.state === 'done' ? 'Completado' : 'En curso'));
      li.append(mark, body); list.append(li);
    }
    return [el('h3', '', a.name), list];
  });
}

function errands(d: JournalData): Node[] {
  if (!d.errands.length) return [el('p', '', 'Nadie te ha pedido nada todavía. En los pueblos libres siempre hay quien necesita una mano.')];
  const list = el('ol', 'j-steps');
  for (const s of d.errands) {
    const li = el('li', `j-step j-${s.on ? 'now' : s.state === 'done' ? 'done' : 'wait'}`), mark = el('span', 'j-mark'), body = el('div');
    mark.setAttribute('aria-hidden', 'true');
    if (s.state === 'done') mark.append(icon(CHECK, 'j-check'));
    body.append(el('b', '', s.title), el('p', '', s.text), el('span', 't-live', s.state === 'done' ? 'Completado' : 'En curso'));
    if (s.state === 'now' && !s.on) body.append(button('j-follow', `f-${s.id}`, 'Seguir este encargo', () => d.follow(s.id)));
    li.append(mark, body); list.append(li);
  }
  return [list];
}

function echoes(d: JournalData): Node[] {
  const list = el('ol', 'j-echoes');
  for (const e of d.echoes) {
    const found = e.text !== null, li = el('li', found ? 'j-echo' : 'j-echo j-lost');
    li.append(el('b', '', found ? e.title : 'Sin encontrar'), el('p', '', e.text ?? e.place));
    if (found) li.append(el('small', '', e.place));
    list.append(li);
  }
  const n = d.echoes.filter((e) => e.text !== null).length;
  return [el('p', 'j-count', `${num(n)} de ${num(d.echoes.length)} ecos`), list];
}

function folk(d: JournalData): Node[] {
  const cols = el('div', 'j-cols'), voices = el('div'), people = el('div');
  voices.append(el('h3', '', 'Voces'));
  for (const v of d.voices) {
    const row = el('div', v.got ? 'j-voice' : 'j-voice j-mute');
    row.append(el('b', '', v.name), el('small', '', v.got ? 'Recuperada' : 'Aún callada'), el('p', '', v.text)); voices.append(row);
  }
  people.append(el('h3', '', 'Gente'));
  for (const p of d.people) { const row = el('div', 'j-person'); row.append(el('b', '', p.name), el('p', '', p.text)); people.append(row); }
  if (!d.people.length) people.append(el('p', '', 'Aún no conoces a nadie.'));
  cols.append(people, voices);
  return [cols];
}

export function journal(host: HTMLElement, d: JournalData, close: () => void): void {
  const bar = el('div', 'j-tabs'), views: HTMLElement[] = [], tabs: HTMLButtonElement[] = [];
  bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Diario');
  const choose = (i: number) => {
    tab = i;
    tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; views[j].hidden = i !== j; });
  };
  ([['Historia', story], ['Encargos', errands], ['Ecos', echoes], ['Gente y voces', folk]] as const).forEach(([name, fill], i) => {
    const t = button('j-tab', `tab${i}`, name, () => choose(i)), v = el('div', 'j-view');
    t.id = `j-tab-${i}`; t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', `j-view-${i}`);
    v.id = `j-view-${i}`; v.dataset.s = v.id; v.dataset.k = v.id; v.tabIndex = 0; v.setAttribute('role', 'tabpanel'); v.setAttribute('aria-labelledby', t.id);
    v.append(...fill(d));
    t.addEventListener('keydown', (e) => {
      // up and down read the page without leaving the tabs
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); v.scrollTop += e.code === 'ArrowUp' ? -80 : 80; return; }
      const to = arrows(e, tabs, i, ['ArrowLeft'], ['ArrowRight']);
      if (to) { choose(tabs.indexOf(to as HTMLButtonElement)); to.focus(); }
    });
    tabs.push(t); views.push(v); bar.append(t);
  });
  const foot = el('div', 'btns');
  foot.append(button('', 'close', 'Cerrar', close));
  choose(tab);
  paint(host, 'j', `tab${tab}`, [el('h2', '', 'Diario'), bar, ...views, foot]);
  // open the story at the step in progress
  const view = views[0], now = view.querySelector<HTMLElement>('.j-now');
  if (now && !view.hidden && view.scrollTop === 0) view.scrollTop = Math.max(0, now.getBoundingClientRect().top - view.getBoundingClientRect().top - 60);
}

// ---- armory ---------------------------------------------------------------------------------------------------
function pips(level: number, max: number) {
  const p = el('span', 'a-pips');
  p.setAttribute('role', 'img'); p.setAttribute('aria-label', `Nivel ${level} de ${max}`);
  for (let i = 0; i < max; i++) p.append(el('i', i < level ? 'on' : ''));
  return p;
}

function stat(s: ArmsItem['stats'][number]) {
  const row = el('div', 'a-stat'), bar = el('span', 'a-bar'), now = el('i', 'a-now'), gain = el('i', 'a-gain');
  const a = clamp(s.now), b = clamp(s.next);
  bar.setAttribute('aria-hidden', 'true');
  now.style.transform = `scaleX(${a})`; gain.style.left = `${a * 100}%`; gain.style.width = `${Math.max(0, b - a) * 100}%`;
  bar.append(now, gain); row.append(el('span', 'a-label', s.label), bar, el('b', '', s.shown));
  return row;
}

export function armory(host: HTMLElement, d: { shards: number; items: ArmsItem[]; selected: string; canForge: boolean }, on: { select(id: string): void; upgrade(id: string): void; close(): void }): void {
  const cur = d.items.find((i) => i.id === d.selected) ?? d.items[0];
  const head = el('div', 'a-head'), grid = el('div', 'a-grid'), list = el('div', 'a-list'), info = el('div', 'a-info'), foot = el('div', 'btns');
  head.append(el('h2', '', 'Focos'), el('p', 'a-shards', `Tienes ${shards(d.shards)}`));
  list.dataset.s = 'list'; info.dataset.s = 'info';
  let upgrade: HTMLButtonElement | null = null;
  const buttons: HTMLButtonElement[] = d.items.map((it, i) => {
    const b = button(`a-item${it.owned ? '' : ' a-none'}`, `i:${it.id}`, '', () => on.select(it.id)), words = el('span', 'a-words');
    words.append(el('b', '', it.name), it.owned ? pips(it.level, it.max) : el('small', '', 'Sin conseguir'));
    if (it.equipped) words.append(el('small', 'a-worn', 'En uso'));
    b.setAttribute('aria-pressed', String(it === cur));
    b.innerHTML = gun(it.id); b.append(words);
    b.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowRight' && upgrade) { e.preventDefault(); upgrade.focus(); return; }
      const to = arrows(e, buttons, i, ['ArrowUp'], ['ArrowDown']);
      if (to) { to.focus(); on.select(d.items[buttons.indexOf(to as HTMLButtonElement)].id); }
    });
    return b;
  });
  list.append(...buttons);
  if (cur) {
    info.innerHTML = gun(cur.id); info.append(el('h3', 'a-name', cur.name), el('p', '', cur.text));
    if (cur.stats.length) { const s = el('div', 'a-stats'); s.append(...cur.stats.map(stat)); info.append(s); }
    if (cur.traits.length) {
      const ul = el('ul', 'a-traits');
      for (const t of cur.traits) { const li = el('li', t.on ? 'on' : ''); li.append(el('small', '', `Nivel ${num(t.level)}`), el('span', '', t.text)); if (t.on) li.append(el('span', 't-live', 'Activo')); ul.append(li); }
      info.append(ul);
    }
    if (!cur.owned) info.append(el('h3', '', 'Cómo conseguirlo'), el('p', '', cur.where));
    else if (cur.level >= cur.max) info.append(el('p', 'a-full', 'Templado al máximo'));
    else {
      const why = !d.canForge ? 'Necesitas una fragua cerca' : d.shards < cur.cost ? `Te faltan ${shards(cur.cost - d.shards)}` : '';
      // aria-disabled rather than disabled: the button keeps focus after the last affordable level
      upgrade = button('go a-up', 'up', `Templar por ${shards(cur.cost)}`, () => { if (!why) on.upgrade(cur.id); });
      upgrade.addEventListener('keydown', (e) => { if (e.code === 'ArrowLeft') { e.preventDefault(); buttons[d.items.indexOf(cur)].focus(); } });
      info.append(upgrade);
      if (why) { const p = el('p', 'a-why', why); p.id = 'a-why'; upgrade.setAttribute('aria-disabled', 'true'); upgrade.setAttribute('aria-describedby', p.id); info.append(p); }
    }
  }
  grid.append(list, info); foot.append(button('', 'close', 'Cerrar', on.close));
  // a different focus starts its description from the top
  const changed = host.dataset.sel !== cur?.id;
  host.dataset.sel = cur?.id ?? '';
  paint(host, 'a', cur ? `i:${cur.id}` : 'close', [head, grid, foot]);
  if (changed) info.scrollTop = 0;
}

// ---- gifts ----------------------------------------------------------------------------------------------------
/** Beast heads, 64x64, one stroke weight. */
const BEAST: Record<Gift['beast'], string> = {
  Lobo: 'M12 7l11 13q9-4 18 0L52 7l2 21 5 9-12 5-9 13q-6 4-12 0l-9-13-12-5 5-9zM19 30l9 4M45 30l-9 4M28 48h8l-4 4zM32 52v4',
  Oso: 'M18 22C9 23 7 12 13 9c5-3 11 1 9 7q10-4 20 0c-2-6 4-10 9-7 6 3 4 14-5 13 8 6 10 14 6 22s-12 13-20 13-16-4-20-13-2-16 6-22z'
    + 'M22 31h1M41 31h1M32 37c7 0 11 4 11 9s-5 7-11 7-11-2-11-7 4-9 11-9zM28 42h8l-4 4zM32 46v4',
  Cuervo: 'M12 57C10 38 14 18 30 11c9-4 17 0 20 8q10 4 11 16-8-4-17-3c-5 8-3 17 4 25M50 19q-4 8-14 8 11 3 25 8M34 21h2M24 38l-4 11M31 42l-4 13',
  Ciervo: 'M25 31C16 26 11 19 13 6M14 18L6 13M19 25l2-13M39 31c9-5 14-12 12-25M50 18l8-5M45 25l-2-13M25 31q7-4 14 0l3 8-5 16q-5 5-10 0l-5-16z'
    + 'M23 37l-13-3q4 10 13 8M41 37l13-3q-4 10-13 8M27 41h1M36 41h1M29 52h6',
};

/** Three blessings between waves: cards chosen with 1, 2, 3 or a click. */
export class Gifts {
  private readonly wrap = el('div', 'g-gifts');
  private readonly row = el('div', 'g-row');
  private readonly line = el('i', 'g-line');
  private count = 0;
  private t = 0;
  private life = 1;
  private frames = 0;
  private pick: ((i: number) => void) | null = null;

  constructor(root: HTMLElement, private readonly sound: (name: string, volume: number) => void) {
    const time = el('div', 'g-time');
    time.setAttribute('aria-hidden', 'true'); time.append(this.line);
    this.wrap.lang = 'es'; this.wrap.setAttribute('role', 'group'); this.wrap.setAttribute('aria-label', 'Elige un don');
    this.wrap.append(el('h2', 'g-title', 'Elige un don'), time, this.row);
    root.append(this.wrap);
  }

  get on() { return this.pick !== null; }

  show(list: Gift[], seconds: number, pick: (i: number) => void): void {
    this.hide();
    if (!list.length) return;
    this.pick = pick; this.t = 0; this.frames = 0; this.life = Math.max(0.1, seconds); this.count = Math.min(3, list.length);
    this.row.replaceChildren(...list.slice(0, 3).map((g, i) => this.card(g, i)));
    this.line.style.transform = 'scaleX(1)';
    void this.wrap.offsetWidth; // so the cards enter again
    this.wrap.classList.add('on');
  }

  hide(): void {
    this.pick = null;
    const f = document.activeElement;
    if (f instanceof HTMLElement && this.wrap.contains(f)) f.blur();
    this.wrap.classList.remove('on');
  }

  update(real: number, keys: { raw(code: string): boolean }): void {
    if (!this.pick) return;
    this.t += real;
    this.line.style.transform = `scaleX(${clamp(1 - this.t / this.life).toFixed(4)})`;
    if (this.t >= this.life) { this.choose(0); return; }
    if (this.frames++ === 0 || this.t < 0.18) return;
    for (let i = 0; i < this.count; i++) if (keys.raw(`Digit${i + 1}`) || keys.raw(`Numpad${i + 1}`)) { this.choose(i); return; }
  }

  private card(g: Gift, i: number) {
    const slot = el('div', 'g-slot'), b = el('button', 'g-card'), beast = el('span', 'g-beast'), name = el('b', 'g-name'), words = el('span', 'g-words');
    b.type = 'button'; b.style.setProperty('--tone', g.tone);
    beast.textContent = g.beast; name.append(icon(g.icon, 'g-icon'), el('span', '', g.name));
    words.append(beast, name, el('span', 'g-text', g.text));
    if (g.have > 0) words.append(el('small', 'g-have', `Ya tienes ${num(g.have)}`));
    const key = el('kbd', 'g-key', String(i + 1)); key.dataset.pad = '←↑→'[i];
    b.append(key, icon(BEAST[g.beast], 'g-emblem', 64), words);
    b.addEventListener('click', () => this.choose(i));
    slot.append(b);
    return slot;
  }

  private choose(i: number) {
    const pick = this.pick;
    if (!pick) return;
    this.hide(); // before pick(): it may show the next three
    this.sound('ui', 0.4);
    pick(i);
  }
}

// ---- tally ----------------------------------------------------------------------------------------------------
export function tally(host: HTMLElement, d: Tally, on: { again(): void; leave(): void }): void {
  const title = el('h2', d.won ? 'y-title' : 'y-title y-lost', d.title), rows = el('dl', 'y-rows'), foot = el('div', 'btns y-btns');
  for (const [k, v] of d.rows) { const r = el('div'); r.append(el('dt', '', k), el('dd', '', v)); rows.append(r); }
  const buttons = [button('go', 'again', 'Otra vez', on.again), button('', 'leave', d.out, on.leave)];
  buttons.forEach((b, i) => b.addEventListener('keydown', (e) => arrows(e, buttons, i, ['ArrowLeft', 'ArrowUp'], ['ArrowRight', 'ArrowDown'])?.focus()));
  foot.append(...buttons);
  paint(host, 'y', 'again', [title, el('p', 'y-line', d.line), rows, el('p', 'y-best', d.best), foot]);
}
