import { describe, expect, it } from 'vitest';
import { face, JAW, LID, LOOKS } from '../src/realm/gfx/faces';
import { pack } from '../src/realm/gfx/packs';

type Mesh = ReturnType<typeof face>; const array = (g: Mesh['full'], k: string) => g.getAttribute(k).array as ArrayLike<number>;
const whole = (name: string, m: Mesh) => {
  const p = Array.from(array(m.full, 'position')), n = p.length / 3; expect(n, name).toBeGreaterThan(300); expect(n, name).toBeLessThan(65536); expect(p.every(Number.isFinite), name).toBe(true);
  for (const g of [m.full, m.low]) { const i = Array.from(g.index!.array); expect(i.length % 3).toBe(0); expect(i.reduce((a, b) => Math.max(a, b), 0), name).toBeLessThan(n); }
  expect(m.low.index!.count, name).toBeLessThan(m.full.index!.count);
};

describe('los rostros', () => {
  it('todos se esculpen enteros, con mandíbula y párpados que se mueven', () => {
    for (const [name, look] of Object.entries(LOOKS)) { const m = face(look); whole(name, m); expect(m.low.index!.count / 3, name).toBeLessThan(6000); const codes = new Set(Array.from(array(m.full, 'aB'))); expect(codes.has(JAW), name).toBe(true); expect(codes.has(LID), name).toBe(true); }
  });
  it('no hay dos caras iguales', () => { const sum = Object.values(LOOKS).map((l) => { let s = 0; for (const x of Array.from(array(face(l).full, 'position'))) s = (s * 31 + Math.round(x * 1e4)) % 1000003; return s; }); expect(new Set(sum).size).toBe(sum.length); });
  it('las cargas de madera, hierro y oro se ven a la espalda', () => { for (const k of ['wood', 'iron', 'gold'] as const) whole(k, pack(k)); });
});
