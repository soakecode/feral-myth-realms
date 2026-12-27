import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LOOKS } from '../src/realm/gfx/faces';
import { Heads, SHAPE, SHAPES, SPAN } from '../src/realm/gfx/heads';
import { Packed } from '../src/realm/gfx/packed';
import { pack } from '../src/realm/gfx/packs';

type Mesh = ReturnType<typeof pack>; const array = (g: Mesh['full'], k: string) => g.getAttribute(k).array as ArrayLike<number>;
const heads = new Heads(new Packed(new Uint8Array(inflateRawSync(readFileSync(new URL('../public/realm/heads.bin', import.meta.url))))));
const whole = (name: string, m: Mesh) => {
  const p = array(m.full, 'position'), n = p.length / 3; expect(n, name).toBeGreaterThan(300); expect(n, name).toBeLessThan(65536); let odd = 0; for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) odd++; expect(odd, name).toBe(0);
  for (const g of [m.full, m.low]) { const a = g.index!.array; let top = 0; for (let i = 0; i < a.length; i++) top = Math.max(top, a[i]); expect(a.length % 3).toBe(0); expect(top, name).toBeLessThan(n); }
  expect(m.low.index!.count, name).toBeLessThan(m.full.index!.count);
};
/** What a shape does to every point of the head, in metres. */
const moved = (shape: number) => { const t = heads.tables[0].image, a = t.data as unknown as Int16Array, out: Array<[number, number, number]> = []; for (let i = 0; i < (t.height / SHAPES) * SPAN; i++) { const o = ((Math.floor(i / SPAN) * SHAPES + shape) * SPAN + (i % SPAN)) * 4; out.push([a[o] * 2e-5, a[o + 1] * 2e-5, a[o + 2] * 2e-5]); } return out; };

describe('los rostros', () => {
  it('cada persona de la isla tiene una cabeza entera, más ligera de lejos', () => {
    for (const name of Object.keys(LOOKS)) { expect(Object.keys(heads.who)).toContain(name); const m = heads.carve(name); whole(name, m); expect(m.full.index!.count / 3, name).toBeLessThan(26000); expect(m.low.index!.count / 3, name).toBeLessThan(4200); }
  });
  it('la boca se abre, los párpados se cierran y ningún gesto se queda en nada', () => {
    expect(Math.min(...moved(SHAPE.open).map((v) => v[1]))).toBeLessThan(-0.012); expect(Math.min(...moved(SHAPE.blink).map((v) => v[1]))).toBeLessThan(-0.005);
    for (const [k, i] of Object.entries(SHAPE)) expect(moved(i).filter((v) => Math.hypot(...v) > 0.0008).length, k).toBeGreaterThan(20);
  });
  it('no hay dos caras iguales', () => { const sum = Object.keys(LOOKS).map((n) => { const p = array(heads.carve(n).full, 'position'); let s = 0; for (let i = 0; i < p.length; i++) s = (s * 31 + Math.round(p[i] * 1e4)) % 1000003; return s; }); expect(new Set(sum).size).toBe(sum.length); });
  it('la piel del cuello se mete bajo la ropa de los hombros', () => { for (const name of Object.keys(LOOKS)) { const g = heads.carve(name).full, p = g.getAttribute('position'), k = g.getAttribute('aMat').array; let high = 0; for (let i = 0; i < p.count; i++) if (k[i * 4] === 10 && Math.abs(p.getX(i)) > 0.115 && p.getY(i) < 1.56) high = Math.max(high, p.getY(i)); expect(high, name).toBeLessThan(1.5); } });
  it('las cargas de madera, hierro y oro se ven a la espalda', () => { for (const k of ['wood', 'iron', 'gold'] as const) whole(k, pack(k)); });
});
