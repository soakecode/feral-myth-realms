// The last step for a dressed body: three levels of detail over the same points, and these in the order the card likes best.
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const unpack = (v) => { const b = Buffer.from(v.b, 'base64'); return new globalThis[v.t](b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

/** Turns what `people.py` wrote into what the packer of the cast takes. `keep`: how much each layer counts when corners are thinned out. */
export async function finish(raw, { tris, mid, lod }, keep = {}) {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready; const o = {}; for (const [k, v] of Object.entries(raw)) if (k !== 'alts') o[k] = v?.t ? unpack(v) : v; const alts = Object.fromEntries(Object.entries(raw.alts ?? {}).map(([k, v]) => [k, { pos: unpack(v.pos), quat: unpack(v.quat) }]));
  const n = o.n, nor = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const [x, y, z, w] = o.quat.subarray(i * 4, i * 4 + 4), l = x * x + y * y + z * z + w * w || 1, k = keep[o.piece[i]] ?? 1; nor.set([((2 * (x * z + y * w)) / l) * k, ((2 * (y * z - x * w)) / l) * k, (1 - (2 * (x * x + y * y)) / l) * k, k], i * 4); }
  const thin = (idx, t, err, how = []) => (idx.length / 3 <= t ? idx : MeshoptSimplifier.simplifyWithAttributes(idx, o.pos, 3, nor, 4, [0.3, 0.3, 0.3, 0.02], null, t * 3, err, how)[0]);
  // from afar every piece keeps its share, the small ones a little more: nobody loses their hands on the way
  const area = (a) => { let s = 0; for (let i = 0; i < a.length; i += 3) { const [p, q, r] = [a[i], a[i + 1], a[i + 2]].map((v) => o.pos.subarray(v * 3, v * 3 + 3)), u = [0, 1, 2].map((k) => q[k] - p[k]), v = [0, 1, 2].map((k) => r[k] - p[k]); s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
  const rough = (a, t) => { const used = [...new Set(a)], at = new Map(used.map((v, i) => [v, i])), P = new Float32Array(used.length * 3); used.forEach((v, i) => P.set(o.pos.subarray(v * 3, v * 3 + 3), i * 3)); return Array.from(MeshoptSimplifier.simplifySloppy(new Uint32Array(Array.from(a, (v) => at.get(v))), P, 3, null, t * 3, 0.1)[0], (i) => used[i]); };
  const far = (idx, t) => {
    const by = {}; for (let i = 0; i < idx.length; i += 3) (by[o.piece[idx[i]]] ??= []).push(idx[i], idx[i + 1], idx[i + 2]);
    const all = Object.values(by).map((a) => ({ a: new Uint32Array(a), w: area(a) ** 0.6 })).sort((p, q) => p.a.length / p.w - q.a.length / q.w), out = []; let left = t, sum = all.reduce((s, p) => s + p.w, 0);
    for (const p of all) { const want = Math.min(p.a.length / 3, Math.max(24, Math.round((left * p.w) / sum))); let b = thin(p.a, want, 0.1); if (b.length > want * 4.5) b = rough(p.a, want); out.push(...b); left -= b.length / 3; sum -= p.w; }
    return new Uint32Array(out);
  };
  const hi = thin(o.idx, tris, 0.02), mi = thin(hi, mid, 0.05), lo = far(mi, lod), main = hi.slice(), [remap, unique] = MeshoptEncoder.reorderMesh(main, true, true), route = (a) => a.map((i) => remap[i]);
  const take = (a, k) => { const out = new a.constructor(unique * k); for (let i = 0; i < n; i++) { const v = remap[i]; if (v < unique) for (let c = 0; c < k; c++) out[v * k + c] = a[i * k + c]; } return out; }, K = { pos: 3, quat: 4, uv: 2, mat: 1, m: 1, bi: 4, bw: 4, fist: 3, fq: 4 };
  const out = { n: unique, idx: main, mid: route(mi), low: route(lo), size: o.size, relief: o.relief, color: o.color, alts: {} }; for (const k in K) if (o[k]) out[k] = take(o[k], K[k]); for (const [k, v] of Object.entries(alts)) out.alts[k] = { pos: take(v.pos, 3), quat: take(v.quat, 4) };
  return Object.assign(out, { info: `${unique} verts, ${main.length / 3}/${mi.length / 3}/${lo.length / 3} tris of ${o.idx.length / 3}` });
}
