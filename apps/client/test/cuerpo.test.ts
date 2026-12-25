import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { damp, ease, Spring, trail, waver } from '../src/realm/game/motion';
import { CastData, type CastRenderer } from '../src/realm/gfx/cast';
import { Beast } from '../src/realm/gfx/beast';
import { Figure } from '../src/realm/gfx/figure';
import { bend } from '../src/realm/gfx/limb';
import type { Ground } from '../src/realm/world/ground';
import { Solids, type Solid } from '../src/realm/world/solids';

const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const gap = (P: ArrayLike<number>, a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);

describe('el movimiento de la cámara', () => {
  it('las transiciones salen y llegan paradas', () => {
    expect([ease(-1), ease(0), ease(0.5), ease(1), ease(2)]).toEqual([0, 0, 0.5, 1, 1]);
    expect(ease(0.01)).toBeLessThan(1e-4); expect(1 - ease(0.99)).toBeLessThan(1e-4);
    for (let k = 0; k < 1; k += 0.01) expect(ease(k + 0.01)).toBeGreaterThanOrEqual(ease(k));
  });
  it('seguir al héroe da lo mismo a 30 que a 144 imágenes por segundo', () => {
    const run = (fps: number) => { let g = 0; for (let i = 0; i < fps; i++) g = trail(g, 6 / fps, 9, 1 / fps); return g; };
    expect(run(30)).toBeCloseTo(run(144), 6); expect(run(60)).toBeCloseTo((6 / 9) * (1 - Math.exp(-9)), 6);
    expect(1 - damp(5, 0.1)).toBeCloseTo((1 - damp(5, 0.05)) ** 2, 10); expect(trail(0.4, 0, 9, 0)).toBe(0.4);
  });
  it('el muelle vuelve al reposo aunque se pierdan imágenes', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 15, 0.4]) { const s = new Spring(180, 18); s.knock(4); let top = 0; for (let t = 0; t < 40; t++) top = Math.max(top, Math.abs(s.step(dt))); expect(top).toBeLessThan(1); expect(Math.abs(s.x), String(dt)).toBeLessThan(0.05); }
  });
  it('el temblor es continuo y no se sale de su margen', () => {
    let last = waver(0, 3); for (let t = 0.01; t < 60; t += 0.01) { const v = waver(t, 3); expect(Math.abs(v)).toBeLessThanOrEqual(1); expect(Math.abs(v - last)).toBeLessThan(0.05); last = v; }
    expect(waver(4.2, 1)).not.toBe(waver(4.2, 2));
  });
});

describe('las extremidades', () => {
  const limb = () => ({ Q: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), P: new Float32Array([0, 1, 0, 0, 0.55, 0.05, 0, 0.1, 0]) });
  it('la punta llega a donde se le pide y los huesos no se estiran', () => {
    const r = seeded(11);
    for (let i = 0; i < 400; i++) {
      const { Q, P } = limb(), la = gap(P, 0, 1), lb = gap(P, 1, 2), d = 0.15 + r() * 0.7, a = r() * 6.28, b = (r() - 0.5) * 2.6, t = [Math.cos(a) * Math.cos(b) * d, 1 + Math.sin(b) * d, Math.sin(a) * Math.cos(b) * d];
      bend(Q, P, 0, 1, 2, t[0], t[1], t[2], 0, 0, 1);
      for (let k = 0; k < 3; k++) expect(P[6 + k]).toBeCloseTo(t[k], 4); expect(gap(P, 0, 1)).toBeCloseTo(la, 4); expect(gap(P, 1, 2)).toBeCloseTo(lb, 4);
      for (let q = 0; q < 2; q++) expect(Math.hypot(Q[q * 4], Q[q * 4 + 1], Q[q * 4 + 2], Q[q * 4 + 3])).toBeCloseTo(1, 4);
    }
  });
  it('lo que queda lejos lo señala sin estirarse', () => { const { Q, P } = limb(), all = gap(P, 0, 1) + gap(P, 1, 2); bend(Q, P, 0, 1, 2, 0, 1, 5, 0, -1, 0); expect(P[8]).toBeGreaterThan(all * 0.99); expect(P[8]).toBeLessThanOrEqual(all); });
  it('la rodilla dobla siempre hacia delante', () => { for (let h = 0.15; h < 0.85; h += 0.05) { const { Q, P } = limb(); bend(Q, P, 0, 1, 2, 0, h, 0, 0, 0, 1); expect(P[5], String(h)).toBeGreaterThan(0); } });
});

describe('los pies en el suelo', () => {
  // everybody starts a movement at a moment of their own: here, all at the same one
  beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.3); }); afterEach(() => { vi.restoreAllMocks(); });
  const data = new CastData(new Uint8Array(inflateRawSync(readFileSync(new URL('../public/realm/cast.bin', import.meta.url)))));
  const stand = (floor: ((x: number, z: number) => number) | null, clip = 'Idle') => {
    const r = { data, skin() {}, set() {}, own() {}, push() {}, alloc: () => 0, free() {} } as unknown as CastRenderer, f = new Figure(r, ['guardian'], [1, 1, 1]);
    f.play(clip, 0); f.y = floor ? floor(0, 0) : 0; f.floor = floor; for (let i = 0; i < 90; i++) f.update(1 / 60, 2, true, i / 60); return f;
  };
  it('en llano la postura es la de siempre', () => { const a = stand(null), b = stand(() => 0); for (let i = 0; i < 57; i++) expect(b.wp[i], `hueso ${(i / 3) | 0}`).toBeCloseTo(a.wp[i], 2); });
  it('en una cuesta cada pie encuentra su altura', () => {
    const flat = stand(null), h = (x: number) => x * 0.5, f = stand((x) => h(x));
    for (const b of [14, 18]) expect(f.wp[b * 3 + 1] - h(f.wp[b * 3])).toBeCloseTo(flat.wp[b * 3 + 1], 1);
    expect(Math.abs(f.wp[43] - f.wp[55])).toBeGreaterThan(0.06);
    for (const [a, b] of [[12, 13], [13, 14], [16, 17], [17, 18]]) expect(gap(f.wp, a, b)).toBeCloseTo(gap(flat.wp, a, b), 3);
  });
  it('un barranco o un muro no arrastran la pierna', () => { const flat = stand(null), f = stand((x) => (x > 0.02 ? -4 : 0)); for (const b of [14, 18]) expect(f.wp[b * 3 + 1]).toBeCloseTo(flat.wp[b * 3 + 1], 1); });
  it('a caballo se sienta en la silla con los pies en los estribos', () => {
    const f = stand(null), b = new Beast({ data, skin() {}, set() {}, own() {}, push() {}, alloc: () => 0, release() {}, free() {} } as unknown as CastRenderer, 'horse'), seat = { x: 0, y: 0, z: 0 }, foot = { x: 0, y: 0, z: 0 }; f.riding = 1; f.play('Stand', 0);
    for (let i = 0; i < 30; i++) { b.update(1 / 60, true); b.seat(seat); for (let s = 0; s < 2; s++) { b.point(0, s ? -0.318 : 0.318, 0.925, -0.09, foot); f.irons.set([foot.x, foot.y, foot.z], s * 3); } f.x = seat.x; f.y = seat.y - 0.74; f.z = seat.z; f.update(1 / 60, 2, true, i / 60); }
    for (const [n, s] of [[14, 0], [18, 1]]) { for (let c = 0; c < 3; c++) expect(f.wp[n * 3 + c]).toBeCloseTo(f.irons[s * 3 + c], 2); expect(f.wp[(n - 1) * 3 + 2]).toBeGreaterThan(f.wp[n * 3 + 2] + 0.05); expect(f.wp[1]).toBeGreaterThan(f.wp[n * 3 + 1] + 0.5); }
  });
  it('la capa cuelga de los hombros y llega entera a la tarjeta gráfica', () => {
    const sent: number[] = [], r = { data, skin: (_: number, a: number, n: number) => { sent.push(a + n); }, set() {}, own() {}, push() {}, alloc: () => 0, free() {} } as unknown as CastRenderer, f = new Figure(r, ['guardian', 'cape'], [1, 1, 1]);
    for (let i = 0; i < 60; i++) f.update(1 / 60, 2, true, i / 60); expect(sent.every((n) => n === data.bones.length)).toBe(true); expect(gap(f.wp, 20, 21)).toBeCloseTo(0.37, 2); expect(f.wp[22 * 3 + 1]).toBeLessThan(f.wp[20 * 3 + 1] - 0.5);
  });
  it('la capa ni vuela sobre la cabeza ni se retuerce, por muy deprisa que gire o golpee', () => {
    const r = { data, skin() {}, set() {}, own() {}, push() {}, alloc: () => 0, free() {} } as unknown as CastRenderer;
    for (const step of [1 / 30, 1 / 60, 1 / 144]) {
      const f = new Figure(r, ['guardian', 'cape'], [1, 1, 1]); f.play('Idle', 0); let t = 0;
      for (const [clip, spin, run] of [['1H_Melee_Attack_Slice_Diagonal', 0, 0], ['1H_Melee_Attack_Slice_Horizontal', 9, 6], ['1H_Melee_Attack_Chop', -9, 7]] as const) {
        f.action(clip, 1.5, false);
        for (let s = 0; s < 1; s += step) {
          t += step; f.yaw += spin * step; f.x += Math.sin(f.yaw) * run * step; f.z += Math.cos(f.yaw) * run * step; f.update(step, 2, true, t); const top = f.wp[20 * 3 + 1];
          for (const b of [21, 22]) expect(f.wp[b * 3 + 1], `${clip} ${t.toFixed(2)}`).toBeLessThan(top + 0.1);
          // flung aside by a turn it may stand almost on edge, but never shows its lining outwards
          for (const b of [20, 21, 22]) { const [x, y, z, w] = f.wq.subarray(b * 4, b * 4 + 4), [hx, hy, hz, hw] = f.wq.subarray(0, 4), ax = 1 - 2 * (y * y + z * z), az = 2 * (x * z - y * w), hipx = 1 - 2 * (hy * hy + hz * hz), hipz = 2 * (hx * hz - hy * hw); expect(ax * hipx + az * hipz, `${clip} ${t.toFixed(2)}, tramo ${b}`).toBeGreaterThan(-0.1); }
        }
      }
    }
  });
  it('la mano va al sitio que se le da', () => {
    const f = stand(null), h = f.left, sh = [f.wp[12], f.wp[13], f.wp[14]]; h.w = 1; h.x = sh[0] - 0.05; h.y = sh[1] - 0.2; h.z = sh[2] + 0.35; f.update(1 / 60, 2, true, 2);
    expect(Math.hypot(f.wp[21] - h.x, f.wp[22] - h.y, f.wp[23] - h.z)).toBeLessThan(0.02);
  });
});

describe('los rayos contra la piedra', () => {
  const r = seeded(5), ground = { y: () => -50 } as unknown as Ground, solids = new Solids(ground), all: Solid[] = [];
  for (let i = 0; i < 260; i++) { const a = r() * 3.14, y0 = r() * 6 - 1, s: Solid = { x: (r() - 0.5) * 120, z: (r() - 0.5) * 120, hw: 0.2 + r() * 5, hd: 0.2 + r() * 5, c: Math.cos(a), s: Math.sin(a), y0, y1: y0 + 0.4 + r() * 7, round: i % 4 === 0, group: 0, thin: false }; all.push(s); solids.add(s); }
  /** The same question asked in small steps. */
  const inside = (x: number, y: number, z: number, m: number) => all.some((s) => { const dx = x - s.x, dz = z - s.z; return y > s.y0 + m && y < s.y1 - m && (s.round ? Math.hypot(dx, dz) < s.hw - m : Math.abs(dx * s.c - dz * s.s) < s.hw - m && Math.abs(dx * s.s + dz * s.c) < s.hd - m); });
  it('para justo en la primera pared, desde cualquier sitio y en cualquier dirección', () => {
    let hits = 0;
    for (let i = 0; i < 500; i++) {
      const ox = (r() - 0.5) * 150, oy = r() * 8, oz = (r() - 0.5) * 150, a = r() * 6.283, p = i % 5 ? (r() - 0.5) * 1.2 : 0, dx = i % 7 ? Math.sin(a) * Math.cos(p) : 0, dy = Math.sin(p), dz = i % 7 ? Math.cos(a) * Math.cos(p) : Math.cos(p), t = solids.ray(ox, oy, oz, dx, dy, dz, 70);
      let early = -1; for (let q = 0; q < t - 0.02 && early < 0; q += 0.05) if (inside(ox + dx * q, oy + dy * q, oz + dz * q, 0.02)) early = q; expect(early, `rayo ${i}`).toBe(-1);
      if (t < 70) { hits++; expect(inside(ox + dx * (t + 1e-3), oy + dy * (t + 1e-3), oz + dz * (t + 1e-3), -2e-3), `rayo ${i} para en ${t}`).toBe(true); }
    }
    expect(hits).toBeGreaterThan(150);
  });
  it('el suelo también lo detiene', () => { const s = new Solids({ y: () => 1 } as unknown as Ground); expect(s.ray(0, 5, 0, 0, -1, 0, 50)).toBeCloseTo(4, 1); expect(s.ray(0, 5, 0, 0, -1, 0, 50, false)).toBe(50); });
});
