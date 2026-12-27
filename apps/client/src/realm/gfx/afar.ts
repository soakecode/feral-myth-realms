import * as T from 'three';

/** Corners the pictures keep apart although they are in one place still belong to the same surface: each of these surfaces gets a number. */
function sheets(ix: ArrayLike<number>, n: number): Uint32Array {
  const up = new Uint32Array(n); for (let i = 0; i < n; i++) up[i] = i;
  const top = (v: number) => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let i = 0; i < ix.length; i += 3) { const a = top(ix[i]); up[top(ix[i + 1])] = a; up[top(ix[i + 2])] = a; } for (let i = 0; i < n; i++) up[i] = top(i); return up;
}
const area = (P: ArrayLike<number>, ix: ArrayLike<number>, k: number) => {
  let s = 0; for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * k, b = ix[i + 1] * k, c = ix[i + 2] * k, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; s += Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u); } return s;
};

/**
 * How something looks from so far away that a hand is a point or two of the picture: whatever falls in the same cube of `cell` metres becomes a single corner,
 * and the triangles left without a face go. Gives back the same mesh when there is little to win, or when too much of it would be lost.
 */
export function afar(g: T.InstancedBufferGeometry, cell: number): T.InstancedBufferGeometry {
  const ix = g.index!.array, at = g.getAttribute('position') as T.BufferAttribute, P = at.array, k = at.itemSize, unit = at.normalized ? (g.userData.s as number) / 65535 : 1; if (ix.length < 780) return g;
  const sheet = sheets(ix, at.count), whole = area(P, ix, k);
  for (let c = cell / unit; c * unit > cell * 0.45; c *= 0.75) {
    const cubes = new Map<number, number>(), of = new Int32Array(at.count).fill(-1), sum: number[] = [];
    for (let i = 0; i < ix.length; i++) { const v = ix[i], o = v * k; if (of[v] >= 0) continue; const key = (Math.floor(P[o] / c) + 512) * 1048576 + (Math.floor(P[o + 1] / c) + 512) * 1024 + Math.floor(P[o + 2] / c) + 512; let q = cubes.get(key); if (q === undefined) cubes.set(key, (q = sum.length / 4)); if (q * 4 === sum.length) sum.push(0, 0, 0, 0); of[v] = q; q *= 4; sum[q] += P[o]; sum[q + 1] += P[o + 1]; sum[q + 2] += P[o + 2]; sum[q + 3]++; }
    const made = new Map<number, number>(), from: number[] = [], where: number[] = [], out: number[] = [];
    const corner = (v: number) => { const key = of[v] * 65536 + sheet[v]; let n = made.get(key); if (n === undefined) { made.set(key, (n = from.length)); from.push(v); where.push(of[v]); } return n; };
    // the point of each surface nearest to the middle of its cube lends its slope, its place in the pictures and its bones
    const off = (v: number) => { const q = of[v] * 4, o = v * k, w = sum[q + 3]; return Math.hypot(P[o] - sum[q] / w, P[o + 1] - sum[q + 1] / w, P[o + 2] - sum[q + 2] / w); };
    for (let i = 0; i < ix.length; i += 3) { if (of[ix[i]] === of[ix[i + 1]] || of[ix[i + 1]] === of[ix[i + 2]] || of[ix[i]] === of[ix[i + 2]]) continue; for (let j = 0; j < 3; j++) out.push(corner(ix[i + j])); }
    for (let i = 0; i < ix.length; i++) { const n = made.get(of[ix[i]] * 65536 + sheet[ix[i]]); if (n !== undefined && off(ix[i]) < off(from[n])) from[n] = ix[i]; }
    const seen = new Set<string>(), list: number[] = []; for (let i = 0; i < out.length; i += 3) { const a = where[out[i]], b = where[out[i + 1]], d = where[out[i + 2]], s = a < b && a < d ? `${a} ${b} ${d}` : b < d ? `${b} ${d} ${a}` : `${d} ${a} ${b}`; if (!seen.has(s)) { seen.add(s); list.push(out[i], out[i + 1], out[i + 2]); } }
    const far = new T.InstancedBufferGeometry(); for (const name in g.attributes) { if (g.attributes[name].count < at.count) continue; const A = g.attributes[name] as T.BufferAttribute, S = A.itemSize, a = new (A.array.constructor as new (n: number) => T.TypedArray)(from.length * S); for (let i = 0; i < from.length; i++) for (let j = 0; j < S; j++) a[i * S + j] = name === 'position' && j < 3 ? sum[where[i] * 4 + j] / sum[where[i] * 4 + 3] : A.array[from[i] * S + j]; far.setAttribute(name, new T.BufferAttribute(a, S, A.normalized)); }
    if (area(far.getAttribute('position').array, list, k) < whole * 0.74) continue; far.setIndex(new T.BufferAttribute(new Uint16Array(list), 1)); far.instanceCount = 0; far.userData = g.userData; return far;
  }
  return g;
}
