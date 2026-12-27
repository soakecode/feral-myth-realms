// Packs the heads that `people/heads.py` leaves in `.cache/heads`: one mesh for everybody in three levels, what each person adds to it,
// the shapes a face can take, hair and beards. The pictures of skin and strands go through `pack-heads.py`.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), from = here('./.cache/heads/'), read = (n) => JSON.parse(readFileSync(`${from}${n}.json`, 'utf8')), unpack = (v) => { const b = Buffer.from(v.b, 'base64'); return new globalThis[v.t](b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; MeshoptSimplifier.useExperimentalFeatures = true;
const M = read('mesh'), WHO = read('people'), CUT = read('hair'), n = M.n, pos = unpack(M.pos), idx = unpack(M.idx), kind = unpack(M.kind);
/** Kinds as the shaders know them: hair, skin, eye, tooth, the inside of the mouth, cloth. */ const KIND = { 4: 10, 5: 14, 6: 15, 9: 9, 11: 11, 0: 0 };
/** Places are kept in twentieths of a millimetre, shapes in fiftieths. */ const FINE = 20000, SHAPE = 50000;
const chunks = [], put16 = (get, count, stride) => { const lo = Buffer.alloc(count * stride), hi = Buffer.alloc(count * stride); for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const v = get(i, c), d = (v - p) & 0xffff, z = ((d << 1) ^ (d & 0x8000 ? 0xffff : 0)) & 0xffff; lo[c * count + i] = z & 255; hi[c * count + i] = z >> 8; p = v; } } chunks.push(lo, hi); };
const put8 = (a, count, stride) => { const o = Buffer.alloc(count * stride); for (let c = 0; c < stride; c++) { let p = 0; for (let i = 0; i < count; i++) { const v = a[i * stride + c]; o[c * count + i] = (v - p) & 255; p = v; } } chunks.push(o); };
const slopes = (P, ix, count) => { const N = new Float32Array(count * 3); for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += g[k]; } for (let i = 0; i < count; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; } return N; };
const thin = (ix, P, N, tris, err, how = []) => (ix.length / 3 <= tris ? ix : tris ? MeshoptSimplifier.simplifyWithAttributes(ix, P, 3, N, 3, [0.25, 0.25, 0.25], null, tris * 3, err, how)[0] : new Uint32Array(0)), join = (l) => { const o = new Uint32Array(l.reduce((s, a) => s + a.length, 0)); let at = 0; for (const a of l) { o.set(a, at); at += a.length; } return o; };
const order = (full, count) => { const main = full.slice(), [remap, unique] = MeshoptEncoder.reorderMesh(main, true, true); return { main, unique, remap, route: (a) => a.map((i) => remap[i]), take: (a, k) => { const out = new a.constructor(unique * k); for (let i = 0; i < count; i++) { const v = remap[i]; if (v < unique) for (let c = 0; c < k; c++) out[v * k + c] = a[i * k + c]; } return out; } }; };

// ---- the common mesh -------------------------------------------------------------------------------------
const N0 = slopes(pos, idx, n), group = (k) => { const o = []; for (let t = 0; t < idx.length; t += 3) if (k.includes(kind[idx[t]])) o.push(idx[t], idx[t + 1], idx[t + 2]); return new Uint32Array(o); }, skin = group([4]), eyes = group([11]), mouth = group([5, 6]);
const mids = join([thin(skin, pos, N0, 3000, 0.05), thin(eyes, pos, N0, 240, 0.2), thin(mouth, pos, N0, 260, 0.3)]), lows = join([thin(skin, pos, N0, 640, 0.3, ['Prune']), thin(eyes, pos, N0, 40, 0.6)]), O = order(idx, n), at = O.take(pos, 3), mid = O.route(mids), low = O.route(lows), k16 = (a, s) => Int16Array.from(a, (v) => Math.round(v * s));
const lo = [0, 1, 2].map((c) => { let m = 1e9; for (let i = c; i < at.length; i += 3) m = Math.min(m, at[i]); return Math.floor(m * 100) / 100; }), meta = { n: O.unique, i: [O.main.length, mid.length, low.length], o: lo, sheet: M.sheet, strand: M.strand, shapes: M.shapes.length, who: {}, cuts: {} };
for (const a of [O.main, mid, low]) put16((i) => a[i], a.length, 1);
put16((i, c) => Math.round((at[i * 3 + c] - lo[c]) * FINE), O.unique, 3); const uv = O.take(unpack(M.uv), 2); put16((i, c) => Math.round(Math.min(1, Math.max(0, uv[i * 2 + c])) * 65535), O.unique, 2);
put8(O.take(kind, 1).map((k) => KIND[k]), O.unique, 1); put8(O.take(unpack(M.ao), 1), O.unique, 1); put8(O.take(unpack(M.jaw), 1), O.unique, 1); put8(O.take(unpack(M.bi), 3), O.unique, 3); put8(O.take(unpack(M.bw), 3), O.unique, 3);
for (const s of M.shapes) { const d = k16(O.take(unpack(s), 3), SHAPE); put16((i, c) => d[i * 3 + c], O.unique, 3); }
for (const [k, p] of Object.entries(WHO)) { const d = O.take(unpack(p.d), 3); put16((i, c) => d[i * 3 + c], O.unique, 3); const { d: _, ...rest } = p; meta.who[k] = rest; }
// ---- hair ------------------------------------------------------------------------------------------------
/** Hair from far away. Braids are made of so many small pieces that pruning takes them all: those are gathered into one lump. */ const far = (m, P, N) => { const l = thin(m, P, N, 520, 1, ['Prune']); return l.length > 900 ? l : MeshoptSimplifier.simplifySloppy(m, P, 3, null, 520 * 3, 1)[0]; };
const oct = (N, count) => { const o = new Uint8Array(count * 2); for (let i = 0; i < count; i++) { let [x, y, z] = N.subarray(i * 3, i * 3 + 3); const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= l; y /= l; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; o[i * 2] = Math.round((x * 0.5 + 0.5) * 255); o[i * 2 + 1] = Math.round((y * 0.5 + 0.5) * 255); } return o; };
for (const [k, h] of Object.entries(CUT)) {
  const P = unpack(h.pos), N = unpack(h.nor), ix = unpack(h.idx), small = /^(brow|lash)/.test(k), beard = k.startsWith('beard'), full = small ? ix : thin(ix, P, N, 6200, 0.02), m = small ? (k[0] === 'b' ? thin(ix, P, N, 80, 0.2) : new Uint32Array(0)) : thin(full, P, N, beard ? 1300 : 2000, 0.2), l = small || beard ? new Uint32Array(0) : h.low ? unpack(h.low) : far(m, P, N), Q = order(full, h.n), q = Q.take(P, 3), t = Q.take(unpack(h.uv), 2), r = Q.take(unpack(h.ref), 1), a = [Q.main, Q.route(m), Q.route(l)], b = [0, 1, 2].map((c) => { let v = 1e9; for (let i = c; i < q.length; i += 3) v = Math.min(v, q[i]); return Math.floor(v * 100) / 100; });
  meta.cuts[k] = { n: Q.unique, i: a.map((v) => v.length), o: b, layer: h.layer, kind: KIND[h.kind], ...(h.own ? { own: 1 } : {}) }; for (const v of a) put16((i) => v[i], v.length, 1);
  put16((i, c) => Math.round((q[i * 3 + c] - b[c]) * FINE), Q.unique, 3); put8(oct(Q.take(N, 3), Q.unique), Q.unique, 2); put16((i, c) => Math.round(Math.min(1, Math.max(0, t[i * 2 + c])) * 65535), Q.unique, 2); put16((i) => O.remap[r[i]], Q.unique, 1); put8(Q.take(unpack(h.ao), 1), Q.unique, 1); if (!small) put8(Q.take(unpack(h.edge), 1), Q.unique, 1);
  if (!small) { const u = new Uint8Array(n); u.set(unpack(h.under)); put8(O.take(u, 1), O.unique, 1); }
  for (const s of h.own ?? []) { const d = k16(Q.take(unpack(s), 3), SHAPE); put16((i, c) => d[i * 3 + c], Q.unique, 3); }
}
const head = Buffer.from(JSON.stringify(meta)), len = Buffer.alloc(4); len.writeUInt32LE(head.length); const raw = Buffer.concat([len, head, ...chunks]), z = deflateRawSync(raw, { level: 9 }); writeFileSync(here('../public/realm/heads.bin'), z);
console.log(`heads.bin ${(z.length / 1024).toFixed(0)} KB of ${(raw.length / 1024).toFixed(0)}; ${O.unique} points, ${meta.i.map((v) => v / 3).join('/')} triangles; ${Object.entries(meta.cuts).filter(([k]) => !/^(brow|lash)/.test(k)).map(([k, c]) => `${k} ${c.i.map((v) => v / 3).join('/')}`).join(', ')}`);
if (process.argv[2] !== 'mesh') process.exit(spawnSync('python', [here('./pack-heads.py'), from, here('../public/realm/')], { stdio: 'inherit' }).status ?? 1);
