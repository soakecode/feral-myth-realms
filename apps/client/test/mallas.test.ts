import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { InstancedBufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CastData } from '../src/realm/gfx/cast';
import { hair, UNDER, type Hair } from '../src/realm/gfx/coats';
import { antlers } from '../src/realm/gfx/deer';
import { face, LOOKS } from '../src/realm/gfx/faces';
import { pelt, type Pelt } from '../src/realm/gfx/pelts';

type V = [number, number, number];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const data = new CastData(new Uint8Array(inflateRawSync(readFileSync(new URL('../public/realm/cast.bin', import.meta.url)))));
/** The whole number that was stored: what a shader reads, and `getX`, is that number as a fraction. */
const code = (g: InstancedBufferGeometry, name: string) => { const a = g.getAttribute(name); return (i: number, k = 0): number => a.array[i * a.itemSize + k]; };
const spot = (g: InstancedBufferGeometry) => { const p = g.getAttribute('position'); return (i: number): V => [p.getX(i), p.getY(i), p.getZ(i)]; };
/** Share of a piece whose triangles look the other way from its own slopes: from outside they are holes. */
function inward(g: InstancedBufferGeometry) {
  const P = spot(g), q = g.getAttribute('aQ'), turned = code(g, 'aMat')(0, 1) > 99 ? -1 : 1, ix = g.index!, N = (i: number): V => { let x = q.getX(i), y = q.getY(i), z = q.getZ(i), w = q.getW(i); const l = Math.hypot(x, y, z, w) || 1; x /= l; y /= l; z /= l; w /= l; const n = cross([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)]); return [n[0] * turned, n[1] * turned, n[2] * turned]; };
  let bad = 0, all = 0; for (let t = 0; t < ix.count; t += 3) { const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2), k = cross(sub(P(b), P(a)), sub(P(c), P(a))), l = Math.hypot(...k), n = N(a), m = N(b), o = N(c); all += l; if (l > 1e-12 && dot(k, [n[0] + m[0] + o[0], n[1] + m[1] + o[1], n[2] + m[2] + o[2]]) < 0) bad += l; } return bad / all;
}
/** Edges with a triangle on one side only: there the piece is open and the air shows through. */
function gaps(g: InstancedBufferGeometry) {
  const p = g.getAttribute('position'), ix = g.index!, at = new Map<string, number>(), id = Array.from({ length: p.count }, (_, i) => { const k = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`; let v = at.get(k); if (v === undefined) at.set(k, (v = at.size)); return v; }), E = new Map<number, number>();
  for (let t = 0; t < ix.count; t += 3) { const a = [0, 1, 2].map((k) => id[ix.getX(t + k)]); if (a[0] === a[1] || a[1] === a[2] || a[0] === a[2]) continue; for (let i = 0; i < 3; i++) { const x = a[i], y = a[(i + 1) % 3], k = Math.min(x, y) * 1e6 + Math.max(x, y); E.set(k, (E.get(k) ?? 0) + 1); } } let n = 0; for (const c of E.values()) if (c % 2) n++; return n;
}
/** From this code on, hair that is seen from both sides or lies open on a body. */ const LINED = 9 + 16 * 8;
/** Volume each loose piece of skin or hair shuts in, against the cube of its size: negative when it is inside out. */
function volumes(g: InstancedBufferGeometry) {
  const P = spot(g), ix = g.index!, kind = code(g, 'aMat'), n = g.getAttribute('position').count, up = Array.from({ length: n }, (_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let t = 0; t < ix.count; t += 3) { const a = top(ix.getX(t)); up[top(ix.getX(t + 1))] = a; up[top(ix.getX(t + 2))] = a; }
  const L = new Map<number, number[]>(); for (let t = 0; t < ix.count; t += 3) { const k = top(ix.getX(t)); (L.get(k) ?? L.set(k, []).get(k)!).push(t); }
  return [...L.values()].filter((l) => l.length > 11 && [9, 10].includes(kind(ix.getX(l[0])) % 16) && kind(ix.getX(l[0])) < LINED).map((l) => { const m: V = [0, 0, 0]; for (const t of l) for (let k = 0; k < 3; k++) { const p = P(ix.getX(t + k)); for (let c = 0; c < 3; c++) m[c] += p[c] / l.length / 3; } let v = 0, area = 0; for (const t of l) { const a = sub(P(ix.getX(t)), m), b = sub(P(ix.getX(t + 1)), m), c = sub(P(ix.getX(t + 2)), m); v += dot(a, cross(b, c)) / 6; area += Math.hypot(...cross(sub(b, a), sub(c, a))) / 2; } return v / area ** 1.5; });
}

describe('los cuerpos y la ropa', () => {
  const worn = Object.entries(data.parts).filter(([, p]) => p.full.userData.worn);
  it('están todas las piezas que se ponen los personajes', () => { for (const n of ['guardian', 'berserker', 'arcanist', 'soldier', 'tunic', 'dress', 'smith', 'coat', 'robe', 'guardianArm', 'guardianArmR', 'berserkerArm', 'arcanistArm']) expect(Object.keys(data.parts)).toContain(n); expect(worn.length).toBeGreaterThan(25); });
  it('ningún triángulo mira hacia dentro, ni de cerca ni de lejos', () => { for (const [name, p] of worn) for (const [k, g] of [['cerca', p.full], ['medio', p.mid], ['lejos', p.low]] as const) if (g) expect(inward(g), `${name}, ${k}`).toBeLessThan(0.001); });
  // the cape is a cloth, and the hood is open at the neck, inside the shoulders
  it('ninguna pieza tiene agujeros', () => { for (const [name, p] of worn) if (name !== 'cape' && name !== 'bearHood') for (const g of [p.full, p.mid, p.low]) if (g) expect(gaps(g), name).toBe(0); });
  it('lo que va bajo una falda sabe que va debajo, y lo de fuera, que nadie lo tapa', () => {
    for (const n of ['soldier', 'guardian', 'berserker', 'arcanist', 'tunic', 'dress', 'coat', 'robe', 'smith']) { const g = data.parts[n].full, k = code(g, 'aMat'), P = spot(g), all = g.getAttribute('aMat').count; let under = 0, free = 0, high = 0; for (let i = 0; i < all; i++) { if (k(i, 2) > 12) under++; if (!k(i, 2)) free++; else high = Math.max(high, g.userData.o[1] + P(i)[1] * g.userData.s); } expect(under / all, n).toBeGreaterThan(0.08); expect(free / all, n).toBeGreaterThan(0.4); expect(high, n).toBeLessThan(1.1); }
  });
  it('los números enteros viajan como fracciones, que es como los espera el sombreador', () => {
    const all: Array<[string, InstancedBufferGeometry]> = [...worn.map(([n, p]): [string, InstancedBufferGeometry] => [n, p.full]), ...Object.entries(LOOKS).map(([n, l]): [string, InstancedBufferGeometry] => [n, face(l).full]), ['astas', antlers().full], ...(Object.keys(UNDER) as Hair[]).map((k): [string, InstancedBufferGeometry] => [k, hair(k, data.parts[UNDER[k]].full).full])];
    expect(all.flatMap(([name, g]) => Object.entries(g.attributes).filter(([, v]) => !(v.array instanceof Float32Array) && !v.normalized).map(([k]) => `${name}.${k}`))).toEqual([]);
  });
  it('cada punto cuelga de huesos que existen', () => { for (const [name, p] of worn) { const b = code(p.full, 'aB'), w = p.full.getAttribute('aW'); for (let i = 0; i < w.count; i += 7) { expect(w.getX(i) + w.getY(i) + w.getZ(i), name).toBeGreaterThan(0.6); for (const k of [b(i), b(i, 1), b(i, 2)]) expect(k, name).toBeLessThan(24); } } });
});

describe('las pieles', () => {
  // seen from the middle of the chest, of each shoulder or of the head, a lock shows its back
  const inside: Record<Pelt, V[]> = { wolf: [[0, 1.42, 0], [0.19, 1.46, -0.01], [-0.19, 1.46, -0.01]], bear: [[0, 1.38, 0], [0.19, 1.45, -0.01], [-0.19, 1.45, -0.01]], hood: [[0, 1.72, 0.01], [0, 1.56, 0]], mane: [[0, 1.72, 0], [0, 1.56, -0.02]] };
  it('los mechones miran hacia fuera y no se separan del cuerpo', () => {
    for (const k of ['wolf', 'bear', 'hood', 'mane'] as const) for (const g of [pelt(k).full, pelt(k).low]) {
      const P = spot(g), ix = g.index!; let back = 0, all = 0, far = 0; expect(g.getAttribute('position').count).toBeLessThan(65536);
      for (let t = 0; t < ix.count; t += 3) { const a = P(ix.getX(t)), n = cross(sub(P(ix.getX(t + 1)), a), sub(P(ix.getX(t + 2)), a)), l = Math.hypot(...n), c = inside[k].reduce((m, q) => (Math.hypot(...sub(a, q)) < Math.hypot(...sub(a, m)) ? q : m)); all += l; if (dot(n, sub(a, c)) < 0) back += l; far = Math.max(far, Math.hypot(...sub(a, c))); }
      expect(back / all, k).toBeLessThan(0.06); expect(far, k).toBeLessThan(0.36);
    }
  });
});

describe('los rostros', () => {
  it('ni la piel ni un solo mechón están del revés', () => { for (const id of Object.keys(LOOKS)) { const v = volumes(face(LOOKS[id]).full); expect(v.length, id).toBeGreaterThan(3); expect(Math.min(...v), id).toBeGreaterThan(-0.004); } });
});
