import './story.css';

export interface Say { name: string; role?: string; text: string; /** css colour of the speaker's name */ tone?: string; /** pitch of the text blips, 0.6 to 1.6 */ pitch?: number }
export interface Keys { raw(code: string): boolean }
type Sound = (name: string, volume: number, pitch?: number) => void;

const GUARD = 0.18, SPEED = 55;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const any = (keys: Keys, ...codes: string[]) => codes.some((c) => keys.raw(c));
/** Seconds at which each character shows up, with a breath after punctuation. */
const timing = (chars: string[]) => {
  let t = 0;
  return chars.map((c, i) => { const at = (t += 1 / SPEED); if (',.:;…?!'.includes(c) && /\s/.test(chars[i + 1] ?? ' ')) t += c === ',' ? 0.13 : 0.28; return at; });
};
/** Keeps Enter and Space from also firing a native click: those keys are read once, in update(). */
const mute = (b: HTMLButtonElement) => { const stop = (e: KeyboardEvent) => { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.preventDefault(); }; b.addEventListener('keydown', stop); b.addEventListener('keyup', stop); };

/** Conversation box: cinematic, bottom of the screen, over the 3D scene. */
export class Talk {
  private readonly wrap = el('div', 't-talk');
  private readonly list = el('div', 't-choices');
  private readonly box = el('div', 't-box');
  private readonly who = el('b', 't-name');
  private readonly role = el('span', 't-role');
  private readonly seen = el('span', 't-seen');
  private readonly rest = el('span', 't-rest');
  private readonly more = el('button', 't-more');
  private readonly live = el('div', 't-live');
  private buttons: HTMLButtonElement[] = [];
  private chars: string[] = [];
  private at: number[] = [];
  private shown = 0;
  private letters = 0;
  private t = 0;
  private ready = 0;
  private frames = 0;
  private done = false;
  private sel = 0;
  private pitch = 1;
  private open = false;
  private next: ((choice: number) => void) | null = null;

  constructor(root: HTMLElement, private readonly sound: Sound) {
    const head = el('div', 't-head'), text = el('p', 't-text');
    head.append(this.who, this.role); text.append(this.seen, this.rest); text.setAttribute('aria-hidden', 'true'); text.lang = 'es';
    this.more.type = 'button'; this.more.setAttribute('aria-label', 'Continuar'); mute(this.more);
    this.box.append(head, text, this.more); this.wrap.append(this.list, this.box);
    this.live.setAttribute('aria-live', 'polite');
    this.box.addEventListener('click', () => this.press());
    root.append(this.wrap, this.live);
  }

  get on() { return this.open; }
  /** Words are still coming out. */
  get speaking() { return this.open && !this.done; }

  /** Shows a line with a typewriter. When there are no choices, continuing calls next(-1). With choices, picking one calls next(index). */
  say(line: Say, choices: string[], next: (choice: number) => void): void {
    this.open = true; this.next = next; this.done = false; this.t = 0; this.frames = 0; this.shown = 0; this.letters = 0; this.sel = 0; this.pitch = line.pitch ?? 1;
    this.who.textContent = line.name; this.who.style.color = line.tone ?? ''; this.role.textContent = line.role ?? '';
    this.chars = Array.from(line.text); this.at = timing(this.chars);
    this.seen.textContent = ''; this.rest.textContent = line.text;
    this.live.textContent = `${line.name}: ${line.text}`;
    this.buttons = choices.map((c, i) => this.choice(c, i));
    this.list.replaceChildren(...this.buttons);
    this.list.classList.remove('on'); this.more.classList.remove('on');
    this.wrap.classList.add('on');
    if (calm()) this.finish();
  }

  close(): void {
    this.open = false; this.next = null;
    const f = document.activeElement;
    if (f instanceof HTMLElement && this.wrap.contains(f)) f.blur();
    this.wrap.classList.remove('on'); this.list.classList.remove('on'); this.more.classList.remove('on'); this.live.textContent = '';
  }

  /** Every frame while open. */
  update(real: number, keys: Keys): void {
    if (!this.open) return;
    this.t += real;
    if (!this.done) this.type();
    // the key press that opened this line must not skip it
    if (this.frames++ === 0 || this.t < GUARD || !this.next) return;
    const go = any(keys, 'KeyE', 'Space', 'Enter', 'NumpadEnter');
    if (!this.done) { if (go || keys.raw('M0')) this.finish(); return; }
    if (!this.buttons.length) { if (go || keys.raw('M0')) this.advance(-1); return; }
    if (this.t < this.ready) return;
    const digit = this.buttons.findIndex((_, i) => any(keys, `Digit${i + 1}`, `Numpad${i + 1}`));
    if (digit >= 0) this.advance(digit);
    else if (any(keys, 'ArrowUp', 'KeyW')) this.mark(this.sel - 1);
    else if (any(keys, 'ArrowDown', 'KeyS')) this.mark(this.sel + 1);
    else if (go) this.advance(this.sel);
  }

  private choice(text: string, i: number) {
    const b = el('button', 't-choice');
    b.type = 'button'; b.append(el('kbd', 't-key', String(i + 1)), el('span', 't-label', text)); mute(b);
    b.addEventListener('click', () => { if (this.done && this.t >= GUARD && this.buttons[i] === b) this.advance(i); });
    b.addEventListener('pointerenter', () => { if (this.done) this.mark(i); });
    b.addEventListener('focus', () => { this.sel = i; this.paint(); });
    return b;
  }

  private type() {
    let n = this.shown, spoke = false;
    while (n < this.chars.length && this.at[n] <= this.t) {
      if (/[\p{L}\p{N}]/u.test(this.chars[n]) && this.letters++ % 3 === 0) spoke = true;
      n++;
    }
    if (n === this.shown) return;
    this.shown = n;
    if (spoke) this.sound('voz', 0.25, this.pitch);
    if (n >= this.chars.length) this.finish();
    else { this.seen.textContent = this.chars.slice(0, n).join(''); this.rest.textContent = this.chars.slice(n).join(''); }
  }

  private finish() {
    this.done = true; this.shown = this.chars.length; this.ready = this.t + GUARD;
    this.seen.textContent = this.chars.join(''); this.rest.textContent = '';
    if (!this.buttons.length) { this.more.classList.add('on'); return; }
    this.list.classList.add('on'); this.mark(0);
  }

  private mark(i: number) {
    const n = this.buttons.length;
    if (!n) return;
    this.sel = (i + n) % n; this.paint();
    this.buttons[this.sel].focus({ preventScroll: true });
    this.buttons[this.sel].scrollIntoView({ block: 'nearest' });
  }

  private paint() { this.buttons.forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }

  /** Click or tap on the box. */
  private press() {
    if (!this.open || !this.next || this.t < GUARD) return;
    if (!this.done) this.finish();
    else if (!this.buttons.length) this.advance(-1);
  }

  private advance(choice: number) {
    const next = this.next;
    if (!next) return;
    this.next = null; // consumed before calling: next() may say() again
    if (choice >= 0) this.sound('ui', 0.4);
    next(choice);
  }
}

/** Letterbox bars that slide in for scenes. */
export class Bars {
  private readonly bars = [el('div', 'k-bar k-top'), el('div', 'k-bar k-bottom')];
  // first in the tree, so the conversation box and the cards stay above them
  constructor(root: HTMLElement) { root.prepend(...this.bars); }
  set(on: boolean): void { for (const b of this.bars) b.classList.toggle('on', on); }
}

/** Chapter card over the 3D view: act label, title and one short paragraph. */
export class Card {
  private readonly wrap = el('div', 'k-card');
  private readonly act = el('div', 'k-act');
  private readonly title = el('h1', 'k-title');
  private readonly text = el('p', 'k-text');
  private t = 0;
  private frames = 0;
  private life = 0;
  private wait = 0.8;
  private done: (() => void) | null = null;

  constructor(root: HTMLElement, private readonly sound: Sound) {
    const body = el('div', 'k-body'), hint = el('button', 'k-skip', 'Continuar');
    hint.type = 'button'; mute(hint); body.lang = 'es'; body.setAttribute('aria-live', 'polite');
    body.append(this.act, this.title, el('i', 'k-rule'), this.text);
    this.wrap.append(body, hint);
    this.wrap.addEventListener('click', () => this.skip());
    root.append(this.wrap);
  }

  get on() { return this.done !== null; }

  show(o: { act: string; title: string; text: string; /** A sheet of paper held in the hand, for as long as it takes to read. */ page?: boolean }, done: () => void): void {
    const before = this.done;
    this.done = before ? () => { before(); done(); } : done; // a card replaced on screen still reports back
    this.t = 0; this.frames = 0; this.life = o.page ? Infinity : Math.min(9, 2.2 + 0.045 * o.text.length); this.wait = o.page ? 0.3 : 0.8; this.wrap.classList.toggle('page', !!o.page);
    this.wrap.classList.remove('ready');
    this.act.textContent = o.act; this.title.textContent = o.title; this.text.textContent = o.text;
    this.wrap.classList.add('on');
    this.sound('carta', 0.7);
  }

  update(real: number, keys: Keys): void {
    if (!this.done) return;
    this.t += real;
    if (this.t >= this.wait) this.wrap.classList.add('ready');
    if (this.frames++ === 0) return;
    if (this.t >= this.life) this.end();
    else if (any(keys, 'KeyE', 'Space', 'Enter', 'NumpadEnter', 'M0', 'Escape')) this.skip();
  }

  private skip() { if (this.t >= this.wait) this.end(); }

  private end() {
    const done = this.done;
    if (!done) return;
    this.done = null;
    this.wrap.classList.remove('on', 'ready');
    done();
  }
}
