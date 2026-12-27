/** How finely a picture is drawn: points along each side against those it is shown with, how much of what is small or far off is in it, and how many lines it has out of all it could. */
export interface Cut { scale: number; wealth: number; lines: number }
/** What a quality allows: the scale it moves between, the milliseconds of the graphics card a picture may take, and the least it may be left with of everything else. */
export interface Leeway { minScale: number; maxScale: number; room: number; least: number; fewest: number; /** The most of what is far off that is worth its time; all of it unless told otherwise. */ enough?: number }

/** Share of what a picture costs that is the same however many points it has. */
const FIXED = 0.35, STEP = 0.86;
/** The best a quality can do. */ export const whole = (l: Leeway): Cut => ({ scale: l.maxScale, wealth: 1, lines: 1 });

/** The next cut, when pictures with this one take `ms`. Points go first, then what is far off, and lines only when nothing else is left; they come back the other way round. */
export function trim(c: Cut, ms: number, { minScale, maxScale, room, least, fewest, enough = 1 }: Leeway): Cut {
  if (ms > room * 1.06) {
    const far = ms > room * 1.35, step = far ? STEP ** 3 : STEP; // a long way off: whole strides, and two things at once
    if (c.scale > minScale + 0.005) { const scale = Math.max(minScale, c.scale * Math.max(0.64, Math.sqrt(Math.max(0.05, (room / ms - FIXED) / (1 - FIXED))))); return { ...c, scale, wealth: far && scale <= minScale ? Math.max(Math.min(least, c.wealth), c.wealth * step) : c.wealth }; }
    if (c.wealth > least + 0.005) return { ...c, wealth: Math.max(least, c.wealth * step) };
    const lines = Math.max(Math.min(fewest, c.lines), c.lines * (far ? STEP ** 2 : STEP)); return lines < c.lines - 0.01 ? { ...c, scale: Math.min(maxScale, (c.scale * c.lines) / lines), lines } : c;
  }
  if (ms > room * 0.8) return c;
  if (c.lines < 1 && c.scale > 0.66) return ms < room * 0.7 ? { ...c, scale: Math.max(minScale, c.scale * STEP), lines: Math.min(1, c.lines / STEP) } : c;
  if (c.lines >= 1 && c.wealth < enough && c.scale > Math.min(0.6, maxScale - 0.05)) return ms < room * 0.7 ? { ...c, wealth: Math.min(enough, c.wealth / STEP) } : c;
  return { ...c, scale: Math.min(maxScale, c.scale * Math.min(1.25, Math.max(1.05, Math.sqrt(((room * 0.9) / ms - FIXED) / (1 - FIXED))))) }; // as far as it may go at once without having to come back
}

/** Asks the graphics card how long it takes over a picture, one of every few, more of them while it does not know yet: the answer comes some frames later. */
export class Clock {
  on = true;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private open: WebGLQuery | null = null; private readonly asked: WebGLQuery[] = []; private readonly spare: WebGLQuery[] = []; private readonly took: number[] = []; private k = 0; private skip = 0;
  constructor(private readonly gl: WebGL2RenderingContext) { this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.ext; }
  /** Whether this card answers at all. */
  get tells() { return !!this.ext && this.on; }
  /** What a picture takes, once there are enough answers to go by. */
  get ms() { return this.took.length < 5 ? 0 : [...this.took].sort((a, b) => a - b)[2]; }
  /** Forgets what is known, because pictures are now of another size; those already on their way do not count either. */
  reset() { this.took.length = 0; this.skip = this.asked.length + 1; }
  start() {
    const { gl, ext } = this; if (!ext || !this.on || this.asked.length > 2 || ++this.k % (this.took.length < 5 ? 2 : 4)) return;
    const q = this.spare.pop() ?? gl.createQuery(); if (!q) return; gl.beginQuery(ext.TIME_ELAPSED_EXT, q); this.open = q;
  }
  stop() {
    const { gl, ext, asked } = this; if (!ext) return; if (this.open) { gl.endQuery(ext.TIME_ELAPSED_EXT); asked.push(this.open); this.open = null; }
    const q = asked[0]; if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return; asked.shift(); this.spare.push(q);
    if (gl.getParameter(ext.GPU_DISJOINT_EXT) || this.skip-- > 0) return; this.took.push((gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6); if (this.took.length > 5) this.took.shift();
  }
}

const KEY = 'fmr-corte';
const all = (): Record<string, Cut> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Cut>; } catch { return {}; } };
/** The cut a quality ended up with the last time, so that nobody has to wait for it again. The first time it starts from the best, or from near the least on a card that is known to be short of breath. */
export function recall(tier: string, l: Leeway, short = false): Cut { const c = all()[tier], k = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)); return c && c.scale > 0 && c.wealth > 0 && c.lines > 0 ? { scale: k(c.scale, l.minScale, l.maxScale), wealth: k(c.wealth, l.least, 1), lines: k(c.lines, l.fewest, 1) } : short ? { scale: l.minScale, wealth: l.least, lines: (1 + l.fewest) / 2 } : whole(l); }
export function keep(tier: string, c: Cut) { try { localStorage.setItem(KEY, JSON.stringify({ ...all(), [tier]: { scale: +c.scale.toFixed(3), wealth: +c.wealth.toFixed(3), lines: +c.lines.toFixed(3) } })); } catch { /* it will be found out again */ } }
const CHOSE = 'fmr-auto';
/** The quality this computer went for by itself the last time, if it had to. */
export const settled = () => { try { return localStorage.getItem(CHOSE) ?? ''; } catch { return ''; } };
export const settle = (tier: string) => { try { localStorage.setItem(CHOSE, tier); } catch { /* it will be found out again */ } };
