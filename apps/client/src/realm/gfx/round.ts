/** How far, in metres, an edge may stay from the curve it stands for before it gets a point in its middle: less than a dot of the screen at arm's length. */
const SLACK = 0.0012;
type Bytes = Uint8Array | Int8Array | Uint16Array;
/** A garment as it goes to the graphics card: what it knows of each point, by name, and the size of a step of its places. */
export interface Cloth { size: number; index: Uint16Array | Uint32Array; points: Record<string, { a: Bytes; s: number }> }

/**
 * Clothes seen from close by: wherever a flat facet cuts across a curve, the curve is put back as the slopes at both ends tell it.
 * It is worked out on the spot, so that shoulders and sleeves are round up close and nothing more has to be fetched.
 */
export const rounded = (c: Cloth) => bend(bend(c));

function bend({ size, index, points }: Cloth): Cloth {
  const names = Object.keys(points);
  // only what this level uses
  const from = new Int32Array(points.position.a.length / points.position.s).fill(-1), old: number[] = [], ix = new Uint32Array(index.length); for (let i = 0; i < ix.length; i++) { const v = index[i]; if (from[v] < 0) { from[v] = old.length; old.push(v); } ix[i] = from[v]; }
  const n = old.length, src: Record<string, Float32Array> = {}; for (const k of names) { const { a, s } = points[k], o = (src[k] = new Float32Array(n * s)); for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) o[i * s + c] = a[old[i] * s + c]; }
  const P = src.position, Q = src.aQ, M = src.aMat;
  // points in the same place move together: the slope they share, and how far they agree on it
  const spot = new Int32Array(n), spots = new Map<number, number>(); for (let i = 0; i < n; i++) { const k = P[i * 4] + P[i * 4 + 1] * 65536 + P[i * 4 + 2] * 4294967296; let s = spots.get(k); if (s === undefined) spots.set(k, (s = spots.size)); spot[i] = s; }
  const m = spots.size, N = new Float32Array(m * 3), agree = new Float32Array(m).fill(1), own = new Float32Array(n * 3), place = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) { let x = Q[i * 4], y = Q[i * 4 + 1], z = Q[i * 4 + 2], w = Q[i * 4 + 3]; const l = Math.hypot(x, y, z, w) || 1, f = M[i * 4 + 1] > 99 ? -1 : 1, s = spot[i] * 3; x /= l; y /= l; z /= l; w /= l; own[i * 3] = 2 * (x * z + y * w) * f; own[i * 3 + 1] = 2 * (y * z - x * w) * f; own[i * 3 + 2] = (1 - 2 * (x * x + y * y)) * f; for (let c = 0; c < 3; c++) { N[s + c] += own[i * 3 + c]; place[s + c] = P[i * 4 + c]; } }
  for (let s = 0; s < m; s++) { const l = Math.hypot(N[s * 3], N[s * 3 + 1], N[s * 3 + 2]) || 1; for (let c = 0; c < 3; c++) N[s * 3 + c] /= l; }
  for (let i = 0; i < n; i++) { const s = spot[i] * 3; agree[spot[i]] = Math.min(agree[spot[i]], own[i * 3] * N[s] + own[i * 3 + 1] * N[s + 1] + own[i * 3 + 2] * N[s + 2]); }
  const sure = (v: number) => { const t = Math.min(1, Math.max(0, (v - 0.5) / 0.35)); return t * t * (3 - 2 * t); };
  // where the middle of an edge belongs, the same for every facet that shares it; nothing for the edges that are straight enough
  const mids = new Map<number, number>(), where: number[] = [], middle = (a: number, b: number): number => {
    if (a === b) return -1; const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * m + hi, known = mids.get(k); if (known !== undefined) return known; let id = -1;
    const A = lo * 3, B = hi * 3, dx = place[B] - place[A], dy = place[B + 1] - place[A + 1], dz = place[B + 2] - place[A + 2], u = (dx * N[A] + dy * N[A + 1] + dz * N[A + 2]) * sure(agree[lo]), v = -(dx * N[B] + dy * N[B + 1] + dz * N[B + 2]) * sure(agree[hi]);
    const x = -(u * N[A] + v * N[B]) / 8, y = -(u * N[A + 1] + v * N[B + 1]) / 8, z = -(u * N[A + 2] + v * N[B + 2]) / 8, off = Math.hypot(x, y, z);
    if (off * size > SLACK) { const f = Math.min(1, (Math.hypot(dx, dy, dz) * 0.14) / off); id = where.length / 3; where.push((place[A] + place[B]) / 2 + x * f, (place[A + 1] + place[B + 1]) / 2 + y * f, (place[A + 2] + place[B + 2]) / 2 + z * f); }
    mids.set(k, id); return id;
  };
  const extra: Array<[number, number, number]> = [], made = new Map<number, number>(), point = (a: number, b: number): number => { const e = middle(spot[a], spot[b]); if (e < 0) return -1; const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * n + hi; let v = made.get(k); if (v === undefined) { v = n + extra.length; extra.push([lo, hi, e]); made.set(k, v); } return v; };
  const out: number[] = []; for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], ab = point(a, b), bc = point(b, c), ca = point(c, a), k = (ab >= 0 ? 1 : 0) + (bc >= 0 ? 1 : 0) + (ca >= 0 ? 1 : 0);
    if (!k) out.push(a, b, c); else if (k === 3) out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    else if (k === 1) { if (ab >= 0) out.push(a, ab, c, ab, b, c); else if (bc >= 0) out.push(b, bc, a, bc, c, a); else out.push(c, ca, b, ca, a, b); }
    else { const [p, q, r, pq, qr] = ca < 0 ? [a, b, c, ab, bc] : ab < 0 ? [b, c, a, bc, ca] : [c, a, b, ca, ab]; out.push(pq, q, qr, p, pq, qr, p, qr, r); }
  }
  const all = n + extra.length, O: Cloth['points'] = {}; for (const k of names) {
    const { a, s } = points[k], f = src[k], o = new (a.constructor as { new (l: number): Bytes })(all * s); for (let i = 0; i < f.length; i++) o[i] = f[i]; O[k] = { a: o, s };
    extra.forEach(([p, q, e], j) => {
      const d = (n + j) * s, x = p * s, y = q * s;
      if (k === 'position') for (let c = 0; c < 3; c++) o[d + c] = Math.min(65535, Math.max(0, Math.round(where[e * 3 + c])));
      else if (k === 'aQ' || k === 'aQF') { const g = f[x] * f[y] + f[x + 1] * f[y + 1] + f[x + 2] * f[y + 2] + f[x + 3] * f[y + 3] < 0 ? -1 : 1, v = [0, 1, 2, 3].map((c) => f[x + c] + f[y + c] * g), l = 127 / (Math.hypot(...v) || 1); for (let c = 0; c < 4; c++) o[d + c] = Math.round(v[c] * l); }
      else if (k === 'aMat') { o[d] = f[x]; o[d + 1] = f[x + 1]; o[d + 2] = Math.round((f[x + 2] + f[y + 2]) / 2); o[d + 3] = Math.round((f[x + 3] + f[y + 3]) / 2); }
      else if (k !== 'aB' && k !== 'aW') for (let c = 0; c < s; c++) o[d + c] = Math.round((f[x + c] + f[y + c]) / 2);
    });
  }
  // what moves a point in between is whatever moves both ends, by halves
  const bones = O.aB.a, shares = O.aW.a; extra.forEach(([p, q], j) => { const by = new Map<number, number>(); for (const v of [p, q]) for (let c = 0; c < 4; c++) { const w = src.aW[v * 4 + c]; if (w) { const b = src.aB[v * 4 + c]; by.set(b, (by.get(b) ?? 0) + w); } } const l = [...by].sort((u, v) => v[1] - u[1] || u[0] - v[0]).slice(0, 4), sum = l.reduce((s, u) => s + u[1], 0) || 1, d = (n + j) * 4; let left = 255; for (let c = l.length - 1; c >= 0; c--) { const w = c ? Math.round((l[c][1] / sum) * 255) : left; left -= w; bones[d + c] = l[c][0]; shares[d + c] = w; } });
  return { size, index: all < 65536 ? new Uint16Array(out) : new Uint32Array(out), points: O };
}
