import { shaped } from '../game/reel.js';
import { SHAPE as S, SHAPES } from './heads.js';

/** What a face is feeling: the moods of the script, and those of whoever fights, falls ill or is simply there. */
export type Feeling = 'calm' | 'warm' | 'bright' | 'low' | 'sad' | 'tired' | 'urgent' | 'dry' | 'stern' | 'heed' | 'fury' | 'effort' | 'pain' | 'fear' | 'gone';
type Shapes = Partial<Record<keyof typeof S, number>>;
const LOOK: Record<Feeling, Shapes> = {
  calm: {}, warm: { smile: 0.42, squint: 0.24, up: 0.1 }, bright: { smile: 0.6, squint: 0.3, up: 0.34 }, low: { down: 0.22, squint: 0.16, blink: 0.06 }, sad: { sour: 0.38, grief: 0.72, blink: 0.12, press: 0.08 }, tired: { blink: 0.2, sour: 0.2, grief: 0.26 }, urgent: { up: 0.3, down: 0.36, wide: 0.12, blink: -0.08 }, dry: { smile: 0.16, squint: 0.26, up: 0.2, blink: 0.06 }, stern: { down: 0.58, squint: 0.24, press: 0.16, sour: 0.14 },
  heed: { up: 0.16, grief: 0.08 }, fury: { down: 0.95, squint: 0.34, sour: 0.3, wide: 0.4, open: 0.16 }, effort: { down: 0.72, squint: 0.5, wide: 0.55, press: 0.1, open: 0.12 }, pain: { down: 0.5, squint: 0.85, grief: 0.55, wide: 0.7, open: 0.42, blink: 0.25 }, fear: { up: 0.75, grief: 0.7, wide: 0.24, open: 0.2, blink: -0.16 }, gone: { blink: 0.74, open: 0.3, sour: 0.1 },
};
const TARGET = Object.fromEntries(Object.entries(LOOK).map(([k, v]) => { const a = new Float32Array(SHAPES); for (const [q, w] of Object.entries(v)) a[S[q as keyof typeof S]] = w; return [k, a]; })) as Record<Feeling, Float32Array>;
const lim = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** The living part of a face. It blinks, the eyes jump from one thing to the next and drag the lids along, a mood settles on it little by little, and the lips shape what is being said. */
export class Mien {
  /** How much of each shape, as the shaders read them. */ readonly w = new Float32Array(SHAPES); /** Where the eyes look, in radians to its left and up. */ x = 0; y = 0;
  feel: Feeling = 'calm'; /** How strongly. */ heat = 1; /** Somewhere the eyes want to be and the head has not turned to yet, in radians to its left and up; and whether it is somebody's face. */ aimX = 0; aimY = 0; onFace = false;
  /** The recording the lips follow, and how far into it. */ private track: Uint8Array | null = null; private head = 0; private readonly lips = new Float32Array(5);
  private readonly at = new Float32Array(SHAPES); private readonly mouth = new Float32Array(5); private t = Math.random() * 100; private wink = -1; private rest = 1 + Math.random() * 4; private hop = 0; private hopX = 0; private hopY = 0; private wasX = 0; private wasY = 0; private was = 0; private form = 0; private felt: Feeling = 'calm'; private flash = 0;
  /** A feeling that comes over it at once and passes: a blow, a fright. */ start(f: Feeling, s = 0.5) { this.felt = f; this.flash = s; }
  /** The lips follow a recording from here on, by themselves; or stop doing so. */ say(track: Uint8Array | null, at = 0) { this.track = track; this.head = at; }
  /** Winks out of turn. */ blink() { if (this.wink < 0) this.wink = 0; }

  /** One more frame. `jaw` is how far the mouth is open when nobody says how the lips go. */
  tick(dt: number, jaw: number) {
    const w = this.w, a = this.at, t = (this.t += dt); if ((this.flash -= dt) < 0) this.felt = this.feel; const T = TARGET[this.felt], k = 1 - Math.exp(-dt * (this.flash > 0 ? 16 : 4.2)); for (let i = 0; i < SHAPES; i++) a[i] += (T[i] * this.heat - a[i]) * k;
    // the eyes: a jump every so often, small ones on a face, wider ones when nothing holds them
    const gone = this.felt === 'gone'; if ((this.hop -= dt) < 0) { const r = Math.random(), f = this.onFace; this.hop = f ? 0.5 + r * r * 2.2 : 0.35 + r * 2.4; const away = f && Math.random() < 0.12; this.hopX = (Math.random() - 0.5) * (f && !away ? 0.085 : 0.42); this.hopY = (Math.random() - (away ? 0.75 : 0.6)) * (f && !away ? 0.075 : 0.2); }
    const X = gone ? 0 : lim(this.aimX + this.hopX, -0.62, 0.62), Y = gone ? 0.12 : lim(this.aimY + this.hopY, -0.5, 0.36), e = 1 - Math.exp(-dt * 42); if (Math.abs(X - this.wasX) + Math.abs(Y - this.wasY) > 0.34) { if (Math.random() < 0.55) this.blink(); } this.wasX = X; this.wasY = Y; this.x += (X - this.x) * e; this.y += (Y - this.y) * e;
    // the lids: down in a seventh of a second and up again a little slower
    if (!gone && (this.rest -= dt) < 0) { this.rest = 1.6 + Math.random() * 4.6; if (Math.random() < 0.14) this.rest = 0.32; this.blink(); } let lid = 0; if (this.wink >= 0) { const s = (this.wink += dt); lid = s < 0.07 ? s / 0.07 : s < 0.1 ? 1 : 1 - (s - 0.1) / 0.17; if (s > 0.27) { this.wink = -1; lid = 0; } lid = lid * lid * (3 - 2 * lid); }
    const slow = Math.sin(t * 0.53) * 0.5 + Math.sin(t * 0.91 + 2.1) * 0.5, slower = Math.sin(t * 0.37 + 4) * 0.6 + Math.sin(t * 0.19) * 0.4; for (let i = 0; i < SHAPES; i++) w[i] = a[i]; const low = 0.1 + a[S.blink] + Math.max(0, -this.y) * 0.95 - Math.max(0, this.y) * 0.34; w[S.blink] = gone ? a[S.blink] : lim(low + (1 - low) * lid, -0.1, 1);
    // nothing in a living face keeps still for long
    w[S.up] += Math.max(0, slow) * 0.09; w[S.press] += Math.max(0, slower) * 0.07; w[S.smile] += Math.max(0, -slower) * 0.05; w[S.squint] += lid * 0.12;
    // the lips
    const m = this.mouth, L = this.lips; if (this.track && !shaped(this.track, (this.head += dt), L)) this.track = null; if (this.track) { const q = 1 - Math.exp(-dt * 34); for (let i = 0; i < 5; i++) m[i] += (L[i] - m[i]) * (i === 3 ? Math.min(1, q * 1.6) : q); } else {
      if (jaw > 0.22 && this.was <= 0.22) this.form = Math.random(); const v = jaw > 0.04, f = this.form, q = 1 - Math.exp(-dt * 20), to = (i: number, x: number) => { m[i] += (x - m[i]) * q; }; this.was = jaw; m[0] = jaw * 0.62; to(1, v && f < 0.36 ? 0.5 * Math.min(1, jaw * 3) : 0); to(2, v && f > 0.36 && f < 0.62 ? 0.62 * Math.min(1, jaw * 3) : 0); to(3, 0); to(4, 0);
    }
    w[S.open] += m[0]; w[S.wide] += m[1]; w[S.round] += m[2]; w[S.press] = w[S.press] * (1 - Math.min(1, m[0] * 4)) + m[3]; w[S.bite] += m[4]; if (m[0] > 0.02) { w[S.smile] *= 0.75; w[S.sour] *= 0.7; w[S.up] += Math.max(0, m[0] - 0.3) * 0.35; }
  }
}
