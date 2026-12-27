/** The hand that holds the game: thumbs, or keys and mouse. */
export const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Keyboard, mouse and touch folded into one state read once per frame. */
export class Input {
  private readonly keys = new Set<string>(); private readonly edge = new Set<string>(); private readonly lift = new Set<string>();
  /** Where the mouse was when a button went down: by the time a slow frame asks, it may have gone far. */ private spot: Record<string, [number, number]> = {}; struck(k: string): [number, number] { return this.spot[k] ?? [this.mx, this.my]; }
  dx = 0; dy = 0; wheel = 0; mx = innerWidth / 2; my = innerHeight / 2; sens = 1; invert = false; enabled = false; touch = false; /** A gamepad is the last thing that was used. */ pad = false; /** Which PlayStation it belongs to, 0 for any other maker. */ ps = 0; stick: [number, number] = [0, 0];
  /** The pointer is over the page. */ inside = true;
  onLockLost: () => void = () => undefined;
  private wantLock = false; private readonly off: Array<() => void> = [];
  constructor(private readonly el: HTMLElement) {
    const on = <E extends Event>(t: EventTarget, n: string, f: (e: E) => void, o?: AddEventListenerOptions) => { t.addEventListener(n, f as EventListener, o); this.off.push(() => t.removeEventListener(n, f as EventListener, o)); };
    on<KeyboardEvent>(window, 'keydown', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'text') return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'F1'].includes(e.code) || (this.enabled && (e.ctrlKey || e.altKey) && e.code !== 'KeyR')) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); this.edge.add(e.code); });
    on<KeyboardEvent>(window, 'keyup', (e) => { this.keys.delete(e.code); this.lift.add(e.code); });
    on<MouseEvent>(window, 'mousemove', (e) => { this.mx = e.clientX; this.my = e.clientY; if (document.pointerLockElement) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.dx += e.movementX; this.dy += e.movementY; } } });
    on<MouseEvent>(this.el, 'mousedown', (e) => { const k = 'M' + e.button; if (this.wantLock && !document.pointerLockElement) { this.lock(); if (e.button === 0) return; } this.keys.add(k); this.edge.add(k); this.spot[k] = [e.clientX, e.clientY]; });
    on<MouseEvent>(window, 'mouseup', (e) => { const k = 'M' + e.button; if (this.keys.delete(k)) this.lift.add(k); });
    on<WheelEvent>(this.el, 'wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    on(this.el, 'contextmenu', (e) => e.preventDefault()); on(window, 'blur', () => this.clear()); on(document.documentElement, 'mouseleave', () => (this.inside = false)); on(document.documentElement, 'mouseenter', () => (this.inside = true));
    on(document, 'pointerlockchange', () => { if (!document.pointerLockElement && this.wantLock) this.onLockLost(); });
    // look by dragging on the right half of a touch screen
    let id = -1, lx = 0, ly = 0; on<TouchEvent>(this.el, 'touchstart', (e) => { this.touch = true; for (const t of e.changedTouches) if (id < 0 && t.clientX > innerWidth * 0.4) { id = t.identifier; lx = t.clientX; ly = t.clientY; } }, { passive: true });
    on<TouchEvent>(this.el, 'touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === id) { this.dx += (t.clientX - lx) * 2.1; this.dy += (t.clientY - ly) * 2.1; lx = t.clientX; ly = t.clientY; } }, { passive: true }); const end = (e: TouchEvent) => { for (const t of e.changedTouches) if (t.identifier === id) id = -1; }; on(this.el, 'touchend', end); on(this.el, 'touchcancel', end);
  }
  lock() { this.wantLock = true; if (this.touch || matchMedia('(pointer: coarse)').matches) return; try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => undefined); } catch { /* the browser asks for another click */ } }
  release() { this.wantLock = false; if (document.pointerLockElement) document.exitPointerLock(); }
  down(c: string) { return this.enabled && this.keys.has(c); }
  private readonly eaten = new Set<string>();
  hit(c: string) { return this.enabled && this.edge.has(c) && !this.eaten.has(c); }
  up(c: string) { return this.enabled && this.lift.has(c); }
  /** Keeps a key for the interface: play will not see it this frame. */
  eat(c: string) { this.eaten.add(c); }
  raw(c: string) { return this.edge.has(c); }
  has(c: string) { return this.keys.has(c); }
  press(c: string) { this.keys.add(c); this.edge.add(c); } drop(c: string) { this.keys.delete(c); this.lift.add(c); }
  private readonly lean: [number, number] = [0, 0];
  /** Right and forward, up to 1. The pair is reused: take the numbers, not the array. */
  axis(): [number, number] { const o = this.lean; o[0] = o[1] = 0; if (!this.enabled) return o; const x = +(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - +(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.stick[0], y = +(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - +(this.keys.has('KeyS') || this.keys.has('ArrowDown')) + this.stick[1], l = Math.max(1, Math.hypot(x, y)); o[0] = x / l; o[1] = y / l; return o; }
  flush() { if (this.edge.size) this.spot = {}; this.eaten.clear(); this.edge.clear(); this.lift.clear(); this.dx = this.dy = this.wheel = 0; }
  clear() { this.keys.clear(); this.edge.clear(); this.stick = [0, 0]; }
  dispose() { this.release(); this.off.forEach((f) => f()); }
}
