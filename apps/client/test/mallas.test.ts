import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import type { InstancedBufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CastData, sewn, spread } from '../src/realm/gfx/cast';
import { hair, UNDER, type Hair } from '../src/realm/gfx/coats';
import { antlers } from '../src/realm/gfx/deer';
import { LOOKS } from '../src/realm/gfx/faces';
import { Heads } from '../src/realm/gfx/heads';
import { Packed } from '../src/realm/gfx/packed';
import { rounded } from '../src/realm/gfx/round';

type V = [number, number, number];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const read = (f: string) => new Uint8Array(inflateRawSync(readFileSync(new URL(`../public/realm/${f}`, import.meta.url))));
const data = new CastData(new Packed(read('cast.bin')), new Heads(new Packed(read('heads.bin'))));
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
/** How long the open edges of a piece are altogether, in the units of the piece. */
function border(g: InstancedBufferGeometry) {
  const P = spot(g), ix = g.index!, E = new Map<string, number>(), k = (i: number) => P(i).join(); for (let t = 0; t < ix.count; t += 3) for (let e = 0; e < 3; e++) { const a = ix.getX(t + e), b = ix.getX(t + ((e + 1) % 3)), x = k(a), y = k(b); if (x === y) continue; const q = x < y ? x + '|' + y : y + '|' + x; if (E.has(q)) E.set(q, 0); else E.set(q, Math.hypot(...sub(P(a), P(b)))); } let l = 0; for (const v of E.values()) l += v; return l;
}
describe('los cuerpos y la ropa', () => {
  // clothes are cloth, open at the neck, the sleeves and the hem; whatever is solid has no way in
  const cloth = /^(cape|bearHood|tunic|dress|smith|coat|robe|soldier|guardian|berserker|arcanist)/;
  const worn = Object.entries(data.parts).filter(([, p]) => p.full.userData.worn);
  it('están todas las piezas que se ponen los personajes', () => { for (const n of ['guardian', 'berserker', 'arcanist', 'soldier', 'tunic', 'dress', 'smith', 'coat', 'robe', 'guardianArm', 'guardianArmR', 'berserkerArm', 'arcanistArm']) expect(Object.keys(data.parts)).toContain(n); expect(worn.length).toBeGreaterThan(25); });
  it('ningún triángulo mira hacia dentro, ni de cerca ni de lejos', () => { const bad: string[] = []; for (const [name, p] of worn) for (const [k, g] of [['cerca', p.full], ['medio', p.mid], ['lejos', p.low]] as const) if (g && inward(g) > (cloth.test(name) ? 0.05 : 0.001)) bad.push(`${name}, ${k}: ${inward(g).toFixed(4)}`); expect(bad).toEqual([]); });
  it('ninguna pieza maciza tiene agujeros', () => { let seen = 0; for (const [name, p] of worn) if (!cloth.test(name)) { seen++; for (const g of [p.full, p.mid, p.low]) if (g) expect(gaps(g), name).toBe(0); } expect(seen).toBeGreaterThan(10); });
  it('redondear de cerca no abre grietas ni saca nada de su sitio', () => {
    for (const n of ['staff', 'horse', 'wolf', 'wolfHelm']) expect(gaps(sewn(rounded(spread(data.parts[n].full)), data.parts[n].full)), n).toBe(0);
    for (const n of ['tunic', 'coat~', 'robe', 'soldier', 'guardian']) {
      const g = data.parts[n].full, r = sewn(rounded(spread(g)), g), more = r.index!.count / g.index!.count, u = g.userData.s as number; expect(more, n).toBeGreaterThan(1.5); expect(more, n).toBeLessThan(4); expect(inward(r), n).toBeLessThan(0.05); expect(border(r) / border(g), n).toBeLessThan(1.04); expect(border(r) / border(g), n).toBeGreaterThan(0.97);
      const w = r.getAttribute('aW'), P = spot(r), Q = spot(g), ix = g.index!, cells = new Map<string, V[]>(), cell = (v: V) => v.map((c) => Math.floor((c * u) / 0.04)), lay = (v: V) => { const k = cell(v).join(), l = cells.get(k); if (l) l.push(v); else cells.set(k, [v]); }; // dots all over the flat facets it starts from
      for (let t = 0; t < ix.count; t += 3) { const [a, b, c] = [0, 1, 2].map((e) => Q(ix.getX(t + e))), steps = Math.ceil((Math.max(Math.hypot(...sub(a, b)), Math.hypot(...sub(b, c)), Math.hypot(...sub(c, a))) * u) / 0.012); for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) lay([0, 1, 2].map((e) => a[e] + ((b[e] - a[e]) * i + (c[e] - a[e]) * j) / steps) as V); }
      let far = 0; for (let i = 0; i < w.count; i++) { expect(Math.round((w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)) * 255)).toBe(255); if (i % 5) continue; const v = P(i), c = cell(v); let d = 9; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const q of cells.get([c[0] + x, c[1] + y, c[2] + z].join()) ?? []) d = Math.min(d, Math.hypot(...sub(v, q)) * u); far = Math.max(far, d); } expect(far, n).toBeLessThan(0.035);
    }
  });
  it('lo que asoma por debajo de otra prenda sabe que va debajo', () => { for (const n of ['soldier', 'guardian', 'berserker', 'arcanist', 'tunic', 'dress', 'coat', 'robe', 'smith']) { const g = data.parts[n].full, k = code(g, 'aMat'), all = g.getAttribute('aMat').count; let under = 0; for (let i = 0; i < all; i++) if (k(i, 2)) under++; expect(under / all, n).toBeGreaterThan(0.01); expect(under / all, n).toBeLessThan(0.5); } });
  it('las manos se cierran alrededor de lo que empuñan', () => {
    for (const n of ['soldier', 'guardian', 'berserker', 'arcanist', 'tunic', 'smith', 'robe']) {
      const g = data.parts[n].full, f = g.getAttribute('aFist'), P = spot(g), o = g.userData.o as V, u = g.userData.s as number, k = g.userData.fist as number, axis: [number, number] = [0.84, 1.4275]; expect(f, n).toBeTruthy(); const round = new Set<number>(); let through = 0, near = 9;
      for (let i = 0; i < f.count; i++) { const d: V = [f.getX(i) * k, f.getY(i) * k, f.getZ(i) * k]; if (Math.hypot(...d) < 0.004) continue; const v = P(i), x = o[0] + v[0] * u + d[0] - axis[0], y = o[1] + v[1] * u + d[1] - axis[1], z = o[2] + v[2] * u + d[2], l = Math.hypot(x, y); if (o[0] + v[0] * u < 0.5 || Math.abs(z) > 0.06) continue; near = Math.min(near, l); if (l < 0.009) through++; if (l < 0.032) round.add(Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 12)); }
      expect(through, `${n}: dedos que atraviesan el mango`).toBeLessThan(6); expect(round.size, `${n}: cuánto rodean el mango`).toBeGreaterThan(8); expect(near, n).toBeLessThan(0.021);
    }
  });
  it('los números enteros viajan como fracciones, que es como los espera el sombreador', () => {
    const all: Array<[string, InstancedBufferGeometry]> = [...worn.map(([n, p]): [string, InstancedBufferGeometry] => [n, p.full]), ...Object.keys(LOOKS).map((n): [string, InstancedBufferGeometry] => [n, data.carve(`@${n}`).full]), ['astas', antlers().full], ...(Object.keys(UNDER) as Hair[]).map((k): [string, InstancedBufferGeometry] => [k, hair(k, data.parts[UNDER[k]].full).full])];
    expect(all.flatMap(([name, g]) => Object.entries(g.attributes).filter(([k, v]) => k !== 'aRef' && !(v.array instanceof Float32Array) && !v.normalized).map(([k]) => `${name}.${k}`))).toEqual([]);
  });
  it('cada punto cuelga de huesos que existen', () => { for (const [name, p] of worn) { const b = code(p.full, 'aB'), w = p.full.getAttribute('aW'); for (let i = 0; i < w.count; i += 7) { expect(w.getX(i) + w.getY(i) + w.getZ(i), name).toBeGreaterThan(0.6); for (const k of [b(i), b(i, 1), b(i, 2)]) expect(k, name).toBeLessThan(24); } } });
});

describe('las pieles', () => {
  // the tufts of a coat are flat cards: what matters is that they stay on whoever wears it
  const near: Record<Hair, [V, number]> = { crin: [[0, 1.5, 0.2], 1.75], lobo: [[0, 0.75, 0], 1.3], gola: [[0, 1.35, 0.35], 1.1], wolf: [[0, 1.42, 0], 0.42], bear: [[0, 1.36, 0], 0.52], hood: [[0, 1.68, 0], 0.4], mane: [[0, 1.66, -0.04], 0.36], trim: [[0, 1.3, 0], 1.03], 'trim~': [[0, 1.3, 0], 1.03] };
  it('los mechones no se separan de quien los lleva', () => {
    for (const k of Object.keys(UNDER) as Hair[]) { const p = hair(k, data.parts[UNDER[k]].full); for (const g of [p.full, p.low]) { const P = spot(g), n = g.getAttribute('position').count, o = g.userData.o ?? [0, 0, 0], u = g.userData.s ?? 1; expect(n, k).toBeGreaterThan(200); expect(n, k).toBeLessThan(65536); let far = 0; for (let i = 0; i < n; i++) { const v = P(i); far = Math.max(far, Math.hypot(o[0] + v[0] * u - near[k][0][0], o[1] + v[1] * u - near[k][0][1], o[2] + v[2] * u - near[k][0][2])); } expect(far, k).toBeLessThan(near[k][1]); } }
  });
});
