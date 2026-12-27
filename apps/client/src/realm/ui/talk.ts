import { bare } from '../game/prose.js';
import './story.css';

export interface Say { name: string; role?: string; /** Sentence by sentence, with the weight marked between asterisks. */ parts: string[]; /** css colour of the speaker's name */ tone?: string }
/** Whoever reads the words aloud, or counts the time it takes to read them. */
export interface Reader { /** The sentence that is out, from 0; -1 before the first. */ readonly index: number; /** Everything has been said. */ readonly over: boolean; /** Cuts this sentence short; false when there are no more. */ skip(): boolean }
export interface Keys { raw(code: string): boolean }
type Sound = (name: string, volume: number, pitch?: number) => void;

const GUARD = 0.18, /** Letters that fit on screen at a time. */ ROOM = 92;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const any = (keys: Keys, ...codes: string[]) => codes.some((c) => keys.raw(c));
/** Keeps Enter and Space from also firing a native click: those keys are read once, in update(). */
const mute = (b: HTMLButtonElement) => { const stop = (e: KeyboardEvent) => { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.preventDefault(); }; b.addEventListener('keydown', stop); b.addEventListener('keyup', stop); };
/** Sentences that are on screen together, by the number of the first one. */
export function sheets(parts: readonly string[]): number[] { const out: number[] = []; let n = 0; parts.forEach((p, i) => { const l = bare(p).length; if (!i || n + l > ROOM) { out.push(i); n = 0; } n += l + 1; }); return out; }
/** A sentence with its *weight* set in another hand. */
const sentence = (t: string) => { const s = el('span', 't-part'); t.split('*').forEach((w, i) => { if (w) s.append(i % 2 ? el('em', '', w) : w); }); return s; };

/** What is being said, over the picture and at the pace of the voice, and the answers when one is asked for. */
export class Talk {
  private readonly wrap = el('div', 't-talk'); private readonly list = el('div', 't-choices'); private readonly box = el('div', 't-box'); private readonly who = el('b', 't-name'); private readonly role = el('span', 't-role'); private readonly text = el('p', 't-text'); private readonly more = el('button', 't-more'); private readonly live = el('div', 't-live'); private readonly pass = el('div', 't-pass');
  private buttons: HTMLButtonElement[] = []; private parts: HTMLElement[] = []; private starts: number[] = []; private shown = -1; private sheet = -1;
  private t = 0; private ready = 0; private frames = 0; private done = false; private sel = 0; private open = false; private next: ((choice: number) => void) | null = null; private reader: Reader | null = null; /** Waits for a key when a line is over. */ private wait = false; private tipT = 0; /** A finger rests on the screen. */ finger = false;

  constructor(root: HTMLElement, private readonly sound: Sound) {
    const head = el('div', 't-head'); head.append(this.who, this.role); this.text.setAttribute('aria-hidden', 'true'); this.text.lang = 'es'; this.more.type = 'button'; this.more.setAttribute('aria-label', 'Continuar'); mute(this.more);
    this.box.append(head, this.text, this.more); this.wrap.append(this.list, this.box); this.live.setAttribute('aria-live', 'polite'); this.box.addEventListener('click', () => this.press()); this.pass.append(el('i', ''), el('span', '')); root.append(this.wrap, this.live, this.pass); const doc = root.ownerDocument, touch = (e: PointerEvent) => { if (!root.isConnected) { for (const n of ['pointerdown', 'pointerup', 'pointercancel'] as const) doc.removeEventListener(n, touch); return; } this.finger = this.open && e.pointerType === 'touch' && e.type === 'pointerdown'; }; for (const n of ['pointerdown', 'pointerup', 'pointercancel'] as const) doc.addEventListener(n, touch);
  }

  get on() { return this.open; }
  /** The answers are on screen. */
  get asking() { return this.open && !!this.next && this.done && this.buttons.length > 0; }

  /** Shows a line as `reader` goes through it. It carries on by itself, or with a key when `wait`; with choices, picking one calls next(index), otherwise next(-1). */
  say(line: Say, choices: string[], next: (choice: number) => void, reader: Reader, wait = false): void {
    this.open = true; this.next = next; this.reader = reader; this.wait = wait; this.done = false; this.t = this.frames = this.sel = 0; this.shown = this.sheet = -1;
    this.who.textContent = line.name; this.who.style.color = line.tone ?? ''; this.role.textContent = line.role ?? ''; this.parts = line.parts.map(sentence); this.starts = sheets(line.parts); this.live.textContent = `${line.name}: ${line.parts.map(bare).join(' ')}`; this.turn(0);
    this.buttons = choices.map((c, i) => this.choice(c, i)); this.list.replaceChildren(...this.buttons); this.list.classList.remove('on'); this.more.classList.remove('on'); this.wrap.classList.add('on');
  }
  /** Nobody speaks for a while: the picture is left alone. `cut`: the line that was on is dropped. */
  hush(cut = false) { if (this.next && !cut) return; this.open = true; this.next = null; this.wrap.classList.remove('on'); this.list.classList.remove('on'); this.more.classList.remove('on'); }
  close(): void {
    this.open = false; this.next = null; this.reader = null; const f = document.activeElement; if (f instanceof HTMLElement && this.wrap.contains(f)) f.blur();
    this.wrap.classList.remove('on'); this.list.classList.remove('on'); this.more.classList.remove('on'); this.pass.classList.remove('on'); this.live.textContent = '';
  }
  /** How to leave the scene, and how much of the key press is left, 0 to 1; it goes away by itself. */
  tip(text: string, k: number, real: number, call: boolean) { if (call || k > 0) this.tipT = 3.2; else this.tipT -= real; this.pass.classList.toggle('on', this.open && this.tipT > 0); if (this.pass.lastChild!.textContent !== text) this.pass.lastChild!.textContent = text; this.pass.style.setProperty('--k', `${Math.round(Math.min(1, k) * 100)}%`); }

  /** Every frame while open. */
  update(real: number, keys: Keys): void {
    if (!this.open || !this.next || !this.reader) return; this.t += real; const R = this.reader; if (R.index > this.shown) this.reveal(R.index); if (!this.done && R.over) this.finish();
    // the key press that opened this line must not skip it
    if (this.frames++ === 0 || this.t < GUARD) return; const go = any(keys, 'KeyE', 'Space', 'Enter', 'NumpadEnter');
    if (!this.done) { if (go || keys.raw('M0')) this.press(); return; }
    if (!this.buttons.length) { if (!this.wait || go || keys.raw('M0')) this.advance(-1); return; }
    if (this.t < this.ready) return; const digit = this.buttons.findIndex((_, i) => any(keys, `Digit${i + 1}`, `Numpad${i + 1}`));
    if (digit >= 0) this.advance(digit); else if (any(keys, 'ArrowUp', 'KeyW')) this.mark(this.sel - 1); else if (any(keys, 'ArrowDown', 'KeyS')) this.mark(this.sel + 1); else if (go) this.advance(this.sel);
  }

  private choice(text: string, i: number) {
    const b = el('button', 't-choice'); b.type = 'button'; b.append(el('kbd', 't-key', String(i + 1)), el('span', 't-label', text)); mute(b);
    b.addEventListener('click', () => { if (this.done && this.t >= this.ready && this.buttons[i] === b) this.advance(i); }); b.addEventListener('pointerenter', () => { if (this.done) this.mark(i); }); b.addEventListener('focus', () => { this.sel = i; this.paint(); }); return b;
  }
  /** Lays out the sentences that share the screen; they come up together, when the first of them begins to be said. */
  private turn(k: number) { this.sheet = k; const a = this.starts[k] ?? 0, b = this.starts[k + 1] ?? this.parts.length; this.text.replaceChildren(...this.parts.slice(a, b).flatMap((p, i) => (i ? [' ', p] : [p]))); }
  private reveal(i: number) { let k = this.sheet; while (k + 1 < this.starts.length && this.starts[k + 1] <= i) k++; if (k !== this.sheet) this.turn(k); for (let j = this.starts[k] ?? 0; j < (this.starts[k + 1] ?? this.parts.length); j++) { const p = this.parts[j]; if (!p.classList.contains('on')) requestAnimationFrame(() => p.classList.add('on')); } this.shown = i; }
  private finish() { this.done = true; this.ready = this.t + GUARD; this.reveal(this.parts.length - 1); if (this.buttons.length) { this.list.classList.add('on'); this.mark(0); } else if (this.wait) this.more.classList.add('on'); }
  private mark(i: number) { const n = this.buttons.length; if (!n) return; this.sel = (i + n) % n; this.paint(); this.buttons[this.sel].focus({ preventScroll: true }); this.buttons[this.sel].scrollIntoView({ block: 'nearest' }); }
  private paint() { this.buttons.forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }
  /** A key, a click or a tap: on to the next sentence, or to the next line. */
  private press() { if (!this.open || !this.next || !this.reader || this.t < GUARD) return; if (!this.done) { if (!this.reader.skip()) this.finish(); } else if (!this.buttons.length) this.advance(-1); }
  /** Straight to the answers, or to the next line. */
  rush() { if (!this.open || !this.next) return; if (!this.done) this.finish(); if (!this.buttons.length) this.advance(-1); }
  private advance(choice: number) { const next = this.next; if (!next) return; this.next = null; // consumed before calling: next() may say() again
    this.list.classList.remove('on'); if (choice >= 0) this.sound('ui', 0.4); next(choice); }
}

/** Letterbox bars that slide in for scenes. */
export class Bars {
  private readonly bars = [el('div', 'k-bar k-top'), el('div', 'k-bar k-bottom')];
  // first in the tree, so the conversation box and the cards stay above them
  constructor(root: HTMLElement, private readonly hides: (share: number) => void) {
    root.prepend(...this.bars); const b = this.bars[0]; b.addEventListener('transitionend', () => { if (b.classList.contains('on')) hides(Math.max(0, b.offsetHeight / innerHeight - 0.012)); });
  }
  /** Once they are in, what lies behind them need not be painted. */
  set(on: boolean): void { for (const b of this.bars) b.classList.toggle('on', on); if (!on) this.hides(0); }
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
