import { describe, expect, it } from 'vitest';
import { type Cut, type Leeway, trim, whole } from '../src/realm/gfx/pace.js';

const LEEWAY: Leeway = { minScale: 0.5, maxScale: 0.87, room: 16, least: 0.5, fewest: 0.6 }, BEST = whole(LEEWAY);
/** A card on which a picture costs so many milliseconds with everything in it: some of it whatever its size, some by what is far off, some by the points shown and the rest by those drawn. */
const card = (all: number) => (c: Cut) => all * (0.12 + 0.18 * c.wealth + 0.25 * c.lines ** 2 + 0.45 * (c.lines * c.scale) ** 2);
const settle = (cost: (c: Cut) => number, c: Cut, n = 80) => { const seen: Cut[] = [c]; for (let i = 0; i < n; i++) seen.push((c = trim(c, cost(c), LEEWAY))); return { c, seen }; };

describe('la finura de la imagen', () => {
  it('se queda en la más alta si a la gráfica le sobra tiempo', () => {
    expect(settle(card(8), BEST).c).toEqual(BEST);
  });
  it('baja los puntos hasta caber en el tiempo, sin tocar lo demás', () => {
    const cost = card(24), { c } = settle(cost, BEST); expect(cost(c)).toBeLessThan(LEEWAY.room * 1.07); expect(c.lines).toBe(1); expect(c.wealth).toBe(1); expect(c.scale).toBeGreaterThan(0.5);
  });
  it('sin puntos que quitar, prescinde de lo lejano antes que de la nitidez', () => {
    const cost = card(29), { c } = settle(cost, BEST); expect(cost(c)).toBeLessThan(LEEWAY.room * 1.07); expect(c.scale).toBe(0.5); expect(c.wealth).toBeLessThan(1); expect(c.lines).toBe(1);
  });
  it('quita líneas cuando ya no queda otra cosa, y nunca menos de las justas', () => {
    expect(settle(card(70), BEST).c).toEqual({ scale: 0.5, wealth: LEEWAY.least, lines: LEEWAY.fewest });
  });
  it('vuelve a subir en cuanto la escena se aligera', () => {
    expect(settle(card(8), settle(card(70), BEST).c).c).toEqual(BEST);
  });
  it('en una conversación guarda el tiempo para las caras, no para lo lejano', () => {
    let c: Cut = { scale: 0.5, wealth: 0.6, lines: 0.6 }; for (let i = 0; i < 60; i++) c = trim(c, card(12)(c), { ...LEEWAY, enough: 0.6 }); expect(c).toEqual({ scale: 0.87, wealth: 0.6, lines: 1 });
  });
  it('no va y viene con la misma escena', () => {
    for (let all = 10; all <= 80; all += 1.5) for (const from of [BEST, { scale: 0.5, wealth: 0.5, lines: 0.6 }]) { const { seen } = settle(card(all), from, 90), last = seen.slice(-20); for (const c of last) expect(c, `con ${all} ms`).toEqual(last[0]); }
  });
});
