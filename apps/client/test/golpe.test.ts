import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { arcOf, meet, moment, stroke, type Arc, type Contact, type Limb } from '../src/realm/game/blow';
import { HEROES, SPECS, type Swing } from '../src/realm/game/defs';
import { Haptics } from '../src/realm/game/haptics';
import { Beast } from '../src/realm/gfx/beast';
import { CastData, type CastRenderer } from '../src/realm/gfx/cast';
import { Heads } from '../src/realm/gfx/heads';
import { Packed } from '../src/realm/gfx/packed';
import { Figure, SPAN } from '../src/realm/gfx/figure';

const packed = <M>(name: string) => new Packed<M>(new Uint8Array(inflateRawSync(readFileSync(new URL(`../public/realm/${name}.bin`, import.meta.url)))));

const data = new CastData(packed('cast'), new Heads(packed('heads')));
const r = { data, skin() {}, set() {}, own() {}, push() {}, alloc: () => 0, free() {}, release() {} } as unknown as CastRenderer;
const limbOf = (clip: string): Limb => (clip.includes('Kick') ? 'F' : clip.startsWith('Block') ? 'L' : 'R');
const lengthOf = (parts: readonly string[]) => parts.reduce((L, p) => SPAN[p] ?? L, 0);

/** Every blow that lands by contact, with whoever deals it. */
const BLOWS: Array<{ who: string; s: Swing; parts: string[]; scale: number }> = [];
for (const s of Object.values(SPECS)) if (!s.beast && s.id !== 'colossus') for (const w of s.swings) if (!w.kind && !w.aoe) BLOWS.push({ who: s.id, s: w, parts: s.parts, scale: s.scale });
for (const [id, h] of Object.entries(HEROES)) for (const w of [...h.combo, h.heavy]) if (!w.kind) BLOWS.push({ who: id, s: w, parts: h.parts, scale: 1 });
const arc = (b: (typeof BLOWS)[number]) => { const limb = limbOf(b.s.clip); return arcOf(data, b.s.clip, limb, limb === 'F' ? 0 : lengthOf(b.parts)); };
const times = (a: Arc, s: Swing) => { const at = (s.wind ?? 0) + a.hit / s.speed, end = Math.max(at + 0.22, (s.wind ?? 0) * 0.6 + a.dur / s.speed - 0.12); return { at, end }; };

/** Heel and tip of the weapon in the present pose, as the game takes them. */
function edge(f: Figure, limb: Limb, out: Float32Array) {
  const p = { x: 0, y: 0, z: 0 }; if (limb === 'F') { f.point(17, 0, 0, 0, p); out.set([p.x, p.y, p.z]); f.point(19, 0, 0, 0, p); out.set([p.x, p.y, p.z], 3); return; }
  const b = limb === 'L' ? 7 : 11, R = data.restQ, n = b * 4, [x, y, z, w] = [-R[n], -R[n + 1], -R[n + 2], R[n + 3]], ax = 2 * (x * z + w * y), ay = 2 * (y * z - w * x), az = 1 - 2 * (x * x + y * y); let L = 0; for (const q of f.parts) if (SPAN[q] && (q === 'axeL') === (limb === 'L')) L = SPAN[q];
  if (!L) { f.point(b - 2, 0, 0, 0, p); out.set([p.x, p.y, p.z]); L = 0.09; } else { f.point(b, ax * L * 0.14, ay * L * 0.14, az * L * 0.14, p); out.set([p.x, p.y, p.z]); } f.point(b, ax * L, ay * L, az * L, p); out.set([p.x, p.y, p.z], 3);
}
const hinge = ({ wp: P }: Figure) => [0, 1, 2].map((c) => (P[12 + c] + P[24 + c]) / 2);
/** Plays a whole blow against a body that stands still and says when it was touched, if it was. */
function play(b: (typeof BLOWS)[number], x: number, z: number, fps = 60, fat = 0.06): { t: number; c: number; hit: Contact } | null {
  const a = arc(b), { at, end } = times(a, b.s), me = new Figure(r, b.parts, [1, 1, 1]), foe = new Figure(r, ['soldier'], [1, 1, 1]), out: Contact = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, part: 'chest', t: 0 }; me.scale = b.scale; me.play('Idle', 0); foe.play('Idle', 0); foe.x = x; foe.z = z; foe.yaw = Math.PI;
  for (let i = 0; i < 30; i++) { me.update(1 / 60, 2, true, 0); foe.update(1 / 60, 2, true, 0); } me.action(b.s.clip, 0, false);
  const go = at - Math.min(at * 0.5, stroke(a, b.s.speed)), two = b.s.clip.startsWith('Dual') || (b.s.clip.includes('Spin') && b.parts.includes('axeL')), hands: Limb[] = two ? ['R', 'L'] : [limbOf(b.s.clip)], E = hands.map(() => [new Float32Array(9), new Float32Array(9)]); let was = 0, ready = false;
  for (let t = 1 / fps; t < end; t += 1 / fps) {
    const c = moment(a, t, at, end, b.s.speed), k = t < go ? t / go : 1; me.seek(c); me.brace = a.aim * k; me.pinch = a.pinch * k; me.update(1 / fps, 2, true, 0);
    for (let i = 0; i < hands.length; i++) { E[i][0].set(E[i][1]); edge(me, hands[i], E[i][1]); E[i][1].set(hinge(me), 6); if (ready && c > a.live && was < a.dead + 0.02 && meet(E[i][0], E[i][1], 1 / fps, { fig: foe, beast: null }, fat, false, out)) return { t, c, hit: out }; } was = c; ready = true;
  }
  return null;
}

describe('el tiempo de un golpe', () => {
  it('se prepara, pega y se recoge en este orden', () => {
    for (const b of BLOWS) { const a = arc(b), n = `${b.who} ${b.s.clip}`; expect(a.back, n).toBeLessThanOrEqual(a.live + 0.051); expect(a.live, n).toBeLessThan(a.hit); expect(a.hit, n).toBeLessThanOrEqual(a.dead); expect(a.dead, n).toBeLessThan(a.dur); expect(a.reach * b.scale, n).toBeGreaterThan(lengthOf(b.parts) ? 0.7 : 0.45); expect(a.reach, n).toBeLessThan(2.1); }
  });
  it('el brazo nunca va hacia atrás ni da saltos, y llega al golpe en su momento', () => {
    for (const b of BLOWS) {
      const a = arc(b), { at, end } = times(a, b.s), n = `${b.who} ${b.s.clip}`; let last = 0; for (let t = 0; t <= end; t += 1 / 240) { const c = moment(a, t, at, end, b.s.speed); expect(c, n).toBeGreaterThanOrEqual(last - 1e-6); expect(c - last, `${n} ${t}`).toBeLessThan(0.055 * Math.max(1, b.s.speed)); last = c; }
      expect(moment(a, at, at, end, b.s.speed), n).toBeCloseTo(a.hit, 2); expect(last, n).toBeLessThanOrEqual(a.dur);
    }
  });
  it('tarda más en prepararse que en pegar', () => { for (const b of BLOWS) { const a = arc(b), { at } = times(a, b.s), S = Math.min(at * 0.5, stroke(a, b.s.speed)); expect(at - S, `${b.who} ${b.s.clip}`).toBeGreaterThanOrEqual(S * 0.99); } });
});

describe('el filo', () => {
  it('toca a quien tiene delante, a su alcance y sólo mientras barre', () => {
    for (const b of BLOWS) { const a = arc(b), n = `${b.who} ${b.s.clip}`, h = play(b, 0, a.reach * b.scale * 0.8 + 0.22); expect(h, n).not.toBeNull(); expect(h!.c, n).toBeGreaterThan(a.live); expect(Math.hypot(h!.hit.x, h!.hit.z - (a.reach * b.scale * 0.8 + 0.22)), n).toBeLessThan(0.55); expect(h!.hit.y, n).toBeGreaterThan(0.2); expect(h!.hit.y, n).toBeLessThan(1.95); }
  });
  it('no toca a quien está más lejos que el arma ni a quien queda a la espalda', () => { for (const b of BLOWS) { const a = arc(b), n = `${b.who} ${b.s.clip}`; expect(play(b, 0, a.reach * b.scale + 0.75), n).toBeNull(); if (!b.s.clip.includes('Spin')) expect(play(b, 0, -1.1), n).toBeNull(); } });
  it('encuentra el cuerpo también a pocas imágenes por segundo', () => { for (const b of BLOWS) for (const fps of [20, 30, 144]) expect(play(b, 0, arc(b).reach * b.scale * 0.8 + 0.18, fps, 0.13), `${b.who} ${b.s.clip} ${fps}`).not.toBeNull(); });
  it('un escudo en guardia lo para antes que el cuerpo', () => {
    const foe = new Figure(r, ['soldier', 'shield'], [1, 1, 1]), out = { part: 'chest' } as Contact; foe.play('Idle', 0); foe.action('Blocking', 1, true, 0, 0.01); foe.loopAction(); for (let i = 0; i < 60; i++) foe.update(1 / 60, 2, true, i / 60); const y = foe.wp[22], x = foe.wp[21], z = foe.wp[23];
    expect(meet(new Float32Array([x, y, z + 1.6, x, y, z + 0.9, x, y, z + 2]), new Float32Array([x, y, z + 1, x, y, z + 0.25, x, y, z + 2]), 1 / 60, { fig: foe, beast: null }, 0.05, true, out)).toBe(true); expect(out.part).toBe('shield');
  });
  it('alcanza el tronco de un lobo', () => { const w = new Beast(r as never, 'wolf'), out = {} as Contact; for (let i = 0; i < 30; i++) w.update(1 / 60, true); expect(meet(new Float32Array([-0.8, 1.1, 0.1, -0.7, 1.4, 0.1, -1.2, 1.2, 0]), new Float32Array([-0.6, 0.6, 0, 0.3, 0.55, 0, -1.2, 1.2, 0]), 1 / 60, { fig: null, beast: w }, 0.06, false, out)).toBe(true); expect(out.y).toBeGreaterThan(0.3); expect(out.y).toBeLessThan(0.85); });
});

describe('la vibración', () => {
  const pad = () => { const felt: Array<[number, number]> = []; return { felt, p: { vibrationActuator: { playEffect: (_: string, o: { strongMagnitude: number; duration: number }) => { felt.push([o.strongMagnitude, o.duration]); return Promise.resolve('complete'); } } } as unknown as Gamepad }; };
  it('de varios impulsos a la vez se siente el más fuerte', () => { const h = new Haptics(), { felt, p } = pad(); h.give(0.2, 0.1, 60); h.give(0.9, 0.5, 140); h.give(0.3, 0.2, 60); h.update(1 / 60, p, false); expect(felt).toEqual([[0.9, 140]]); });
  it('uno débil no corta a uno fuerte, y uno con espera llega a su hora', () => { const h = new Haptics(), { felt, p } = pad(); h.give(1, 0.6, 150); h.update(0.016, p, false); h.give(0.2, 0.2, 60); h.give(0.8, 0.9, 90, 0.2); for (let i = 0; i < 20; i++) h.update(0.016, p, false); expect(felt).toEqual([[1, 150], [0.8, 90]]); });
});
