import { describe, expect, it } from 'vitest';
import { caps, curve, PAD_KEYS, sony } from '../src/realm/game/pad';
import { dread, relief } from '../src/realm/game/tactics';
import { SPECS } from '../src/realm/game/defs';
import { SHOUTS } from '../src/realm/game/voice';
import { follow, WEATHER, type Sort } from '../src/realm/game/weather';
import { antlers } from '../src/realm/gfx/deer';

const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const sorts = Object.keys(WEATHER) as Sort[];

describe('el tiempo', () => {
  it('siempre cambia a otra cosa que existe', () => { for (const s of sorts) for (let r = 0; r < 1; r += 0.01) for (const h of [2, 6, 12, 21]) { const n = follow(s, h, r); expect(sorts).toContain(n); expect(n).not.toBe(s); } });
  it('la niebla solo baja al alba y al anochecer', () => { for (const s of sorts) for (let r = 0; r < 1; r += 0.01) expect(follow(s, 13, r)).not.toBe('niebla'); expect(Array.from({ length: 100 }, (_, i) => follow('claro', 6, i / 100))).toContain('niebla'); });
  it('la tormenta avisa: antes hay nubes o lluvia', () => { for (const s of ['claro', 'niebla'] as Sort[]) for (let r = 0; r < 1; r += 0.01) for (const h of [6, 12]) expect(follow(s, h, r)).not.toBe('tormenta'); });
  it('la mayor parte del tiempo no llueve', () => {
    const rnd = seeded(77), hours: Record<string, number> = {}; let s: Sort = 'claro', t = 8, all = 0;
    for (let i = 0; i < 6000; i++) { const [a, b] = WEATHER[s].hours, d = a + rnd() * (b - a); hours[s] = (hours[s] ?? 0) + d; all += d; t = (t + d) % 24; s = follow(s, t, rnd()); }
    for (const k of sorts) expect(hours[k] / all, k).toBeGreaterThan(0.02); expect((hours.lluvia + hours.tormenta) / all).toBeLessThan(0.35); expect(hours.claro / all).toBeGreaterThan(0.4);
  });
});

describe('los enemigos en grupo', () => {
  it('la caída de un jefe asusta más que la de cualquiera', () => { for (const id of ['raider', 'archer', 'knight']) expect(dread(id, true, 4)).toBeGreaterThan(dread(id, false, 4) * 3); });
  it('cuantos menos quedan, más miedo', () => { expect(dread('raider', false, 2)).toBeGreaterThan(dread('raider', false, 4)); expect(dread('raider', false, 4)).toBeGreaterThan(dread('raider', false, 8)); });
  it('un caballero aguanta más que un arquero', () => { expect(dread('knight', false, 3)).toBeLessThan(dread('archer', false, 3) / 2); });
  it('el cuerno llama a gente que existe, y a más cuanto más alto es el nivel', () => { let n = 0; for (let l = 1; l < 10; l++) { const r = relief(l); for (const id of r) expect(SPECS[id], id).toBeDefined(); expect(r.length).toBeGreaterThanOrEqual(n); n = r.length; } });
  it('tienen algo que gritar', () => { expect(SHOUTS.horn.length).toBeGreaterThan(1); expect(SHOUTS.rout.length).toBeGreaterThan(1); });
});

describe('el mando', () => {
  it('la palanca suelta no mueve nada', () => { for (const [x, y] of [[0, 0], [0.1, 0.05], [-0.09, 0.09]]) expect(curve(x, y)).toEqual([0, 0]); });
  it('a fondo llega a uno y no se pasa', () => { for (let a = 0; a < 6.28; a += 0.2) { const [x, y] = curve(Math.cos(a), Math.sin(a)); expect(Math.hypot(x, y)).toBeCloseTo(1, 5); } });
  it('crece sin saltos y conserva la dirección', () => { let last = 0; for (let l = 0; l <= 1; l += 0.01) { const [x, y] = curve(l * 0.6, l * 0.8), v = Math.hypot(x, y); expect(v).toBeGreaterThan(last - 1e-9); expect(v - last).toBeLessThan(0.04); if (v) expect(y / x).toBeCloseTo(4 / 3, 5); last = v; } });
  it('distingue un mando de PlayStation por su fabricante', () => {
    expect(sony('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 05c4)')).toBe(4); expect(sony('Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)')).toBe(4); expect(sony('054c-09cc-Wireless Controller')).toBe(4); expect(sony('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe(5);
    for (const id of ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xinput', 'Wireless Controller', '']) expect(sony(id)).toBe(0);
  });
  it('los rótulos son los del mando que se tiene en la mano', () => {
    expect(caps('LB + A B X', 4)).toBe('L1 + ✕ ○ □'); expect(caps(' (LB y Menú)', 4)).toBe(' (L1 y Options)'); expect(caps('Vista', 4)).toBe('Share'); expect(caps('Vista', 5)).toBe('Crear'); expect(caps('Vista de mando', 4)).toBe('Vista de mando'); expect(caps('Avatar, con la furia llena', 4)).toBe('Avatar, con la furia llena');
    for (const [k, t] of PAD_KEYS) { expect(caps(k, 0) + caps(t, 0)).toBe(k + t); expect(caps(k, 4) + ' ' + caps(t, 4)).not.toMatch(/(^|[^\p{L}])([LR][BT]|[ABXY]|Menú)(?!\p{L})/u); }
    expect(new Set(PAD_KEYS.map(([k]) => caps(k, 4))).size).toBe(PAD_KEYS.length);
  });
  it('cada botón se explica una vez', () => { expect(new Set(PAD_KEYS.map(([k]) => k)).size).toBe(PAD_KEYS.length); });
});

describe('la cornamenta', () => {
  it('la malla está entera y nace en la cabeza', () => {
    for (const g of [antlers().full, antlers().low]) {
      const p = g.getAttribute('position'), n = p.count, ix = g.index!, w = g.getAttribute('aW'), b = g.getAttribute('aB'); for (let i = 0; i < ix.count; i++) expect(ix.getX(i)).toBeLessThan(n); let low = 9;
      for (let i = 0; i < n; i++) { low = Math.min(low, p.getY(i)); for (const v of [p.getX(i), p.getY(i), p.getZ(i)]) expect(Number.isFinite(v)).toBe(true); expect(w.getX(i) + w.getY(i)).toBeCloseTo(1, 1); expect(Math.max(b.array[i * 4], b.array[i * 4 + 1])).toBe(4); } expect(low).toBeGreaterThan(1.45);
    }
  });
});
