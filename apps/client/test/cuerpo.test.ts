import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { damp, ease, Spring, trail, waver } from '../src/realm/game/motion';
import { CastData, type CastRenderer } from '../src/realm/gfx/cast';
import { Heads } from '../src/realm/gfx/heads';
import { Packed } from '../src/realm/gfx/packed';
import { Beast } from '../src/realm/gfx/beast';
import { Figure } from '../src/realm/gfx/figure';
import { PACE } from '../src/realm/gfx/gait';
import { bend } from '../src/realm/gfx/limb';
import type { Ground } from '../src/realm/world/ground';
import { Solids, type Solid } from '../src/realm/world/solids';

const packed = <M>(name: string) => new Packed<M>(new Uint8Array(inflateRawSync(readFileSync(new URL(`../public/realm/${name}.bin`, import.meta.url)))));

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
  const data = new CastData(packed('cast'), new Heads(packed('heads')));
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

describe('lo que se lleva en la mano', () => {
  beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.3); }); afterEach(() => { vi.restoreAllMocks(); });
  const data = new CastData(packed('cast'), new Heads(packed('heads'))), r = { data, skin() {}, set() {}, own() {}, push() {}, alloc: () => 0, free() {} } as unknown as CastRenderer, GAITS = ['Old', 'Stroll', 'Walk', 'March', 'Jog', 'Run'];
  // metres from the grip to each end
  const ENDS: Record<string, [number, number]> = { staff: [-0.871, 1.036], spear: [-0.814, 1.398], maul: [-0.482, 1.101], sword: [-0.151, 0.971], axe: [-0.284, 0.518] }, axis = { x: 0, y: 0, z: 0 };
  const ends = (f: Figure, what: string) => { const q = data.restQ, [x, y, z, w] = [-q[44], -q[45], -q[46], q[47]], a = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]; return ENDS[what].map((d) => { f.point(11, a[0] * d, a[1] * d, a[2] * d, axis); return [axis.x, axis.y, axis.z]; }); };
  const carry = (parts: string[], clip: string, each: (f: Figure, beat: number) => void) => { const f = new Figure(r, parts, [1, 1, 1]), go = GAITS.includes(clip); f.floor = () => 0; f.play('Stand', 0); for (let i = 0; i < 200; i++) { if (go) { f.gait(clip, clip, 0, 1 / data.clips[clip].dur); f.z += PACE[clip] / 60; } else f.play(clip, 0.2); f.update(1 / 60, 2, true, i / 60); if (i > 70) each(f, f.beat); } };
  /** Hips to belly, to chest, to neck, and both legs: how thick each one is. */
  const FLESH: Array<[number, number, number]> = [[0, 1, 0.15], [1, 2, 0.16], [2, 3, 0.09], [12, 13, 0.085], [13, 14, 0.06], [16, 17, 0.085], [17, 18, 0.06]];
  const inside = (f: Figure, [a, b]: number[][]) => { let worst = 0; const P = f.wp; for (const [i, j, rad] of FLESH) for (let k = 0; k <= 20; k++) { const p = a.map((v, c) => v + ((b[c] - v) * k) / 20), o = [0, 1, 2].map((c) => P[i * 3 + c]), u = [0, 1, 2].map((c) => P[j * 3 + c] - o[c]), t = Math.max(0, Math.min(1, u.reduce((s, v, c) => s + v * (p[c] - o[c]), 0) / u.reduce((s, v) => s + v * v, 0))); worst = Math.max(worst, rad - Math.hypot(...p.map((v, c) => v - o[c] - u[c] * t))); } return worst; };
  it('nada atraviesa a quien lo lleva, ni parado ni andando ni corriendo', () => {
    for (const [body, what] of [['robe', 'staff'], ['arcanist', 'staff'], ['soldier', 'spear'], ['berserker', 'maul'], ['guardian', 'sword'], ['berserker', 'axe']]) for (const clip of [body === 'robe' ? 'StandOld' : 'StandHip', 'Stand', 'StandEasy', ...GAITS]) { let worst = 0; carry([body, what], clip, (f) => { worst = Math.max(worst, inside(f, ends(f, what))); }); expect(worst, `${what} en ${clip}`).toBeLessThan(0.035); }
  });
  it('quien se apoya en un asta abre, coge y bebe con la mano izquierda', () => {
    for (const what of ['staff', 'spear', 'maul']) for (const act of ['Interact', 'Taste']) {
      let worst = 0, far = 0, near = 9, n = 0; const f = new Figure(r, ['soldier', what], [1, 1, 1]); f.floor = () => 0; f.play('StandEasy', 0); for (let i = 0; i < 60; i++) f.update(1 / 60, 2, true, i / 60); f.action(act, 1.4, true);
      for (; f.acting !== '' && n < 200; n++) { f.update(1 / 60, 2, true, 1 + n / 60); worst = Math.max(worst, inside(f, ends(f, what))); const P = f.wp; far = Math.max(far, P[20] - f.z); near = Math.min(near, Math.hypot(P[18] - P[9], P[19] - P[10] - 0.08, P[20] - P[11])); }
      expect(n, `${act} con ${what} termina`).toBeLessThan(200); expect(worst, `${what} en ${act}`).toBeLessThan(0.035); if (act === 'Interact') expect(far, `la izquierda llega adelante con ${what}`).toBeGreaterThan(0.35); else expect(near, `la izquierda llega a la boca con ${what}`).toBeLessThan(0.3);
    }
  });
  it('para beber, el frasco llega a los labios y la hoja deja la mano libre mientras tanto', () => {
    const drawn: string[] = [], pen = { ...r, push: (p: string) => { drawn.push(p); } } as unknown as CastRenderer;
    for (const [what, hand, flask] of [['sword', 11, '+flask'], ['axe', 11, '+flask'], ['staff', 7, '+flaskL'], ['spear', 7, '+flaskL']] as const) {
      const f = new Figure(pen, ['soldier', what], [1, 1, 1]); f.floor = () => 0; f.play('Stand', 0); for (let i = 0; i < 60; i++) f.update(1 / 60, 2, true, i / 60); f.action('Taste', 1, true); let near = 9, seen = false;
      for (let n = 0; f.acting !== '' && n < 200; n++) {
        f.update(1 / 60, 2, true, 1 + n / 60); drawn.length = 0; f.submit(1); if (!drawn.includes(flask)) { expect(drawn).toContain(what); continue; } seen = true; expect(drawn.includes(what)).toBe(hand === 7);
        const q = data.restQ, o = hand * 4, [x, y, z, w] = [-q[o], -q[o + 1], -q[o + 2], q[o + 3]]; f.point(hand, 2 * (x * z + w * y) * 0.071, 2 * (y * z - w * x) * 0.071, (1 - 2 * (x * x + y * y)) * 0.071, axis); near = Math.min(near, Math.hypot(axis.x, axis.y - 1.6, axis.z - 0.13));
      }
      expect(seen, `frasco con ${what}`).toBe(true); expect(near, `del frasco a los labios con ${what}`).toBeLessThan(0.05);
    }
  });
  it('la vara se apoya en el suelo y no resbala mientras el cuerpo pasa', () => {
    carry(['robe', 'staff'], 'StandOld', (f) => { const [foot, top] = ends(f, 'staff'); expect(Math.abs(foot[1])).toBeLessThan(0.02); expect(top[1]).toBeGreaterThan(1.7); });
    let at = 0, on = false, steps = 0; carry(['robe', 'staff'], 'Walk', (f, beat) => { const [foot] = ends(f, 'staff'); if (beat > 0.06 && beat < 0.5) { if (!on) { on = true; steps++; at = foot[2]; } expect(Math.abs(foot[1])).toBeLessThan(0.03); expect(Math.abs(foot[2] - at)).toBeLessThan(0.05); } else on = false; }); expect(steps).toBeGreaterThan(1);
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
