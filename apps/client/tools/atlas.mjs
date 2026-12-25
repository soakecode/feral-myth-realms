// Lays a sculpted mesh flat and bakes what its triangles cannot carry: relief, shade, wear and colour,
// all read from the distance field itself.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { boneOf, clamp, mix, noise, fbm, polygonise, smooth } from './sdf.mjs';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Cuts a mesh in patches that face one way. Returns the patch of every triangle and the frame of every patch. */
function patches(pos, idx, span = 0, focus = null) {
  const F = idx.length / 3, fn = [], fa = new Float32Array(F), fc = [], edge = new Map(), P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  for (let f = 0; f < F; f++) {
    const [a, b, c] = [idx[f * 3], idx[f * 3 + 1], idx[f * 3 + 2]], A = P(a), B = P(b), C = P(c), n = cross([B[0] - A[0], B[1] - A[1], B[2] - A[2]], [C[0] - A[0], C[1] - A[1], C[2] - A[2]]), l = Math.hypot(...n); fa[f] = l / 2; fn.push(l ? [n[0] / l, n[1] / l, n[2] / l] : [0, 1, 0]); fc.push([0, 1, 2].map((k) => (A[k] + B[k] + C[k]) / 3));
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = u < v ? u * 1048576 + v : v * 1048576 + u, e = edge.get(k); if (e) e.push(f); else edge.set(k, [f]); }
  }
  const near = Array.from({ length: F }, () => []); for (const e of edge.values()) for (const f of e) for (const g of e) if (f !== g) near[f].push(g);
  const of = new Int32Array(F).fill(-1), order = [...Array(F).keys()].map((f) => [near[f].reduce((s, g) => s + dot(fn[f], fn[g]), 0) / 3 + fa[f] * 60, f]).sort((a, b) => b[0] - a[0]).map((q) => q[1]), sets = [];
  for (const seed of order) {
    if (of[seed] >= 0) continue; const id = sets.length, S = { f: [], n: [0, 0, 0] }, heap = [[0, seed]]; sets.push(S);
    while (heap.length) { // the flattest neighbour first
      let b = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[b][0]) b = i; const [, f] = heap[b]; heap[b] = heap[heap.length - 1]; heap.pop(); if (of[f] >= 0) continue; const N = S.f.length ? unit(S.n) : fn[f], d = dot(fn[f], N); if (d < 0.55) continue;
      of[f] = id; S.f.push(f); for (let k = 0; k < 3; k++) S.n[k] += fn[f][k] * (fa[f] + 1e-8); for (const g of near[f]) if (of[g] < 0) { const e = 1 - dot(fn[g], N); if (e < 0.45) heap.push([e + 0.5 * Math.hypot(fc[g][0] - fc[seed][0], fc[g][1] - fc[seed][1], fc[g][2] - fc[seed][2]), g]); }
    }
  }
  // crumbs join whoever they touch most
  for (let pass = 0; pass < 4; pass++) for (let id = 0; id < sets.length; id++) {
    const S = sets[id]; if (!S.f.length || S.f.length > (pass < 3 ? 9 : 3)) continue; const by = new Map(); for (const f of S.f) for (const g of near[f]) if (of[g] !== id) by.set(of[g], (by.get(of[g]) ?? 0) + 1); let best = -1, s = 0; for (const [q, n] of by) { const N = unit(sets[q].n), ok = S.f.every((f) => dot(fn[f], N) > (pass < 3 ? 0.22 : 0.05)); if (ok && n > s) { s = n; best = q; } } if (best < 0) continue;
    for (const f of S.f) { of[f] = best; sets[best].f.push(f); for (let k = 0; k < 3; k++) sets[best].n[k] += fn[f][k] * fa[f]; } S.f = [];
  }
  // a blade as long as the picture would leave the rest of it empty: long patches go in lengths
  if (span) for (let id = 0, n = sets.length; id < n; id++) {
    const S = sets[id]; if (!S.f.length) continue; let axis = 0, lo = 0, ext = 0; for (let k = 0; k < 3; k++) { let a = 1e9, b = -1e9; for (const f of S.f) { a = Math.min(a, fc[f][k]); b = Math.max(b, fc[f][k]); } if (b - a > ext) { ext = b - a; axis = k; lo = a; } }
    const parts = Math.ceil(ext / span); if (parts < 2) continue; const all = S.f; S.f = []; for (let k = 1; k < parts; k++) sets.push({ f: [], n: S.n }); const base = sets.length - parts + 1; for (const f of all) { const k = Math.min(parts - 1, Math.floor(((fc[f][axis] - lo) / ext) * parts)), to = k ? base + k - 1 : id; of[f] = to; sets[to].f.push(f); }
  }
  // what has to be read from up close gets a patch of its own
  if (focus) for (let id = 0, n = sets.length; id < n; id++) { const S = sets[id], mine = S.f.filter((f) => focus(...fc[f])); if (!mine.length || mine.length === S.f.length) continue; for (const f of mine) of[f] = sets.length; sets.push({ f: mine, n: S.n }); S.f = S.f.filter((f) => of[f] === id); }
  return { of, sets, P };
}

/** Finds a place for every patch in a square of `size` pixels, as large as they all fit: the biggest first, the rest in the gaps. */
function pack(list, size, pad) {
  const Q = Math.max(2, Math.round(size / 256)), G = Math.floor(size / Q), W = Math.ceil(G / 32);
  /** Which squares of the grid a patch touches, margin included, one row of bits after another. */
  const mask = (c, s) => {
    const w = Math.ceil((c.w * s + 2 * pad) / Q), h = Math.ceil((c.h * s + 2 * pad) / Q), n = Math.ceil(w / 32) + 1, m = new Uint32Array(n * h), set = (x, y) => { if (x >= 0 && y >= 0 && x < w && y < h) m[y * n + (x >> 5)] |= 1 << (x & 31); };
    for (const t of c.tris) {
      const X = [t[0] * s + pad, t[2] * s + pad, t[4] * s + pad], Y = [t[1] * s + pad, t[3] * s + pad, t[5] * s + pad]; for (let y = Math.floor((Math.min(...Y) - pad / 2) / Q); y <= Math.floor((Math.max(...Y) + pad / 2) / Q); y++) {
        let lo = 1e9, hi = -1e9; const y0 = y * Q - pad / 2, y1 = (y + 1) * Q + pad / 2; for (let e = 0; e < 3; e++) { let ax = X[e], ay = Y[e], bx = X[(e + 1) % 3], by = Y[(e + 1) % 3]; if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay]; if (by < y0 || ay > y1) continue; const u0 = by === ay ? 0 : clamp((y0 - ay) / (by - ay), 0, 1), u1 = by === ay ? 1 : clamp((y1 - ay) / (by - ay), 0, 1); for (const u of [u0, u1]) { const x = ax + (bx - ax) * u; if (x < lo) lo = x; if (x > hi) hi = x; } }
        if (hi >= lo) for (let x = Math.floor((lo - pad / 2) / Q); x <= Math.floor((hi + pad / 2) / Q); x++) set(x, y);
      }
    }
    return { w, h, n, m };
  };
  const attempt = (s) => {
    const full = new Uint32Array(W * G), out = [], low = new Map(); for (const c of list) {
      const { w, h, n, m } = mask(c, s); if (w > G || h > G) return null; const size1 = Math.ceil(Math.sqrt(w * h)); let done = false;
      for (let y = low.get(size1) ?? 0; y + h <= G && !done; y++) for (let x = 0; x + w <= G; x++) {
        const o = x >> 5, r = x & 31; let ok = true, skip = 0; for (let j = 0; j < h && ok; j++) for (let i = 0; i < n; i++) { const q = m[j * n + i]; if (!q) continue; const A = full[(y + j) * W + o + i] & (q << r); if (A) { ok = false; skip = i; break; } if (r && full[(y + j) * W + o + i + 1] & (q >>> (32 - r))) { ok = false; break; } }
        if (!ok) continue; for (let j = 0; j < h; j++) for (let i = 0; i < n; i++) { const q = m[j * n + i]; if (!q) continue; full[(y + j) * W + o + i] |= q << r; if (r && o + i + 1 < W) full[(y + j) * W + o + i + 1] |= q >>> (32 - r); } out.push([x * Q + pad, y * Q + pad]); low.set(size1, Math.max(0, y - 1)); done = true; break;
      }
      if (!done) return null;
    }
    return out;
  };
  let a = 40, b = 1200, got = null, at = 0; for (let k = 0; k < 9; k++) { const m = Math.sqrt(a * b), r = attempt(m); if (r) { a = m; got = r; at = m; } else b = m; } if (!got) throw new Error('no room'); return { at: got, s: at };
}

/** Texture coordinates for a mesh: vertices on the edge of a patch are split. */
export function unwrap(pos, idx, size, pad = 3, worth = () => 1, span = 0, focus = null) {
  const { of, sets, P } = patches(pos, idx, span, focus), live = sets.map((S, id) => ({ S, id })).filter((q) => q.S.f.length), list = live.map(({ S, id }) => {
    const q = worth(S.f.map((f) => idx[f * 3]));
    const N = unit(S.n), T0 = unit(cross(Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), B0 = cross(N, T0), pts = []; for (const f of S.f) for (let k = 0; k < 3; k++) { const p = P(idx[f * 3 + k]); pts.push([dot(p, T0), dot(p, B0)]); }
    let best = 0, area = 1e9; for (let k = 0; k < 18; k++) { const a = (k * Math.PI) / 18, c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [u, v] of pts) { const x = u * c + v * s, y = v * c - u * s; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const A = (x1 - x0 + 0.01) * (y1 - y0 + 0.01) * (x1 - x0 > y1 - y0 ? 1.0001 : 1); if (A < area) { area = A; best = a; } }
    const c = Math.cos(best) * q, s = Math.sin(best) * q, T = [0, 1, 2].map((k) => T0[k] * c + B0[k] * s), B = [0, 1, 2].map((k) => B0[k] * c - T0[k] * s); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const raw = pts.map(([u, v]) => [u * c + v * s, v * c - u * s]); for (const [x, y] of raw) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const tris = []; for (let i = 0; i < raw.length; i += 3) tris.push([raw[i][0] - x0, raw[i][1] - y0, raw[i + 1][0] - x0, raw[i + 1][1] - y0, raw[i + 2][0] - x0, raw[i + 2][1] - y0]); return { id, T, B, N, q, x0, y0, w: x1 - x0, h: y1 - y0, tris };
  }).sort((a, b) => b.w * b.h - a.w * a.h), { at, s } = pack(list, size, pad), split = new Map(), from = [], uv = [], frame = [], out = new Uint32Array(idx.length), by = new Map(list.map((c, i) => [c.id, i]));
  for (let i = 0; i < idx.length; i++) { const c = by.get(of[(i / 3) | 0]), key = c * 1048576 + idx[i]; let v = split.get(key); if (v === undefined) { v = from.length; split.set(key, v); from.push(idx[i]); const C = list[c], p = P(idx[i]); uv.push((dot(p, C.T) - C.x0) * s + at[c][0], (dot(p, C.B) - C.y0) * s + at[c][1]); frame.push(C); } out[i] = v; }
  return { idx: out, from, uv, frame, s, n: list.length };
}

/** How matt each material is, before wear. */
const ROUGH = [0.92, 0.62, 0.36, 0.95, 0.52, 0.72, 0.42, 0.86, 0.4];

/** Fills two square images of `size`: relief, shade and roughness; colour and how much of it is dyed. */
export function paint(model, U, pos, nor, size, tone) {
  const relief = new Float32Array(size * size * 4), color = new Float32Array(size * size * 4), have = new Uint8Array(size * size), D = (x, y, z) => model.dist(x, y, z);
  // four corners of a tetrahedron say as much about a slope as six neighbours
  const grad = (x, y, z, h) => { const a = D(x + h, y - h, z - h), b = D(x - h, y - h, z + h), c = D(x - h, y + h, z - h), d = D(x + h, y + h, z + h); return unit([a - b - c + d, c + d - a - b, b + d - a - c]); };
  for (let t = 0; t < U.idx.length; t += 3) {
    const v = [U.idx[t], U.idx[t + 1], U.idx[t + 2]], X = v.map((i) => U.uv[i * 2]), Y = v.map((i) => U.uv[i * 2 + 1]), o = v.map((i) => U.from[i]), C = U.frame[v[0]], det = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(det) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(...Y) - 1.2)); y <= Math.min(size - 1, Math.ceil(Math.max(...Y) + 1.2)); y++) for (let x = Math.max(0, Math.floor(Math.min(...X) - 1.2)); x <= Math.min(size - 1, Math.ceil(Math.max(...X) + 1.2)); x++) {
      const px = x + 0.5, py = y + 0.5; let b = ((px - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (py - Y[0])) / det, c = ((X[1] - X[0]) * (py - Y[0]) - (px - X[0]) * (Y[1] - Y[0])) / det, a = 1 - b - c; const k = y * size + x, inside = a >= -1e-4 && b >= -1e-4 && c >= -1e-4; if (have[k] === 2 || (have[k] === 1 && !inside)) continue;
      if (!inside) { const q = Math.max(0, a) + Math.max(0, b) + Math.max(0, c), A = Math.max(0, a) / q, B = Math.max(0, b) / q, E = Math.max(0, c) / q, ex = A * X[0] + B * X[1] + E * X[2] - px, ey = A * Y[0] + B * Y[1] + E * Y[2] - py; if (ex * ex + ey * ey > 1.7) continue; a = A; b = B; c = E; }
      have[k] = inside ? 2 : 1; let p = [0, 1, 2].map((q) => a * pos[o[0] * 3 + q] + b * pos[o[1] * 3 + q] + c * pos[o[2] * 3 + q]); const n0 = unit([0, 1, 2].map((q) => a * nor[o[0] * 3 + q] + b * nor[o[1] * 3 + q] + c * nor[o[2] * 3 + q])), p0 = p;
      { let g = null; for (let q = 0; q < 3; q++) { const d = D(...p); if (Math.abs(d) < 0.0005) break; g ??= grad(...p, 0.003); const m = clamp(d, -0.008, 0.008), w = dot(g, n0) < 0.1 && d < 0 ? n0 : g; p = [p[0] - w[0] * m, p[1] - w[1] * m, p[2] - w[2] * m]; } } if (Math.hypot(p[0] - p0[0], p[1] - p0[1], p[2] - p0[2]) > 0.02) p = p0;
      let n = grad(...p, 0.0016); if (dot(n, C.N) < 0.05) { const f = dot(n, C.N); n = unit([0, 1, 2].map((q) => n[q] + C.N[q] * (0.05 - f + 0.02))); }
      let occ = 0, w = 1, sum = 0; for (const h of [0.004, 0.01, 0.022, 0.045, 0.09, 0.17]) { occ += (w * Math.max(0, h - D(p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h))) / h; sum += w; w *= 0.8; }
      const ao = clamp(1.06 - (occ / sum) * 1.25, 0.08, 1), eh = model.fine ? 0.0036 : 0.008, edge = clamp((D(p[0] - n[0] * eh, p[1] - n[1] * eh, p[2] - n[2] * eh) + eh) * (1.52 / eh), 0, 1), s = tone(model, ...p, n, edge, ao), i = k * 4;
      relief[i] = (dot(n, C.T) / C.q) * 0.5 + 0.5; relief[i + 1] = (dot(n, C.B) / C.q) * 0.5 + 0.5; relief[i + 2] = ao; relief[i + 3] = s.rough; color[i] = s.c[0]; color[i + 1] = s.c[1]; color[i + 2] = s.c[2]; color[i + 3] = s.kind;
    }
  }
  // what lies between the patches takes after its neighbours, so that distant mips do not go dark at the seams
  let full = Uint8Array.from(have, (q) => (q ? 1 : 0)); for (let pass = 0; pass < 9; pass++) { const next = full.slice(); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const k = y * size + x; if (full[k]) continue; let m = 0; const s = new Float32Array(8); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = x + i, q = y + j; if (u < 0 || q < 0 || u >= size || q >= size || !full[q * size + u]) continue; m++; for (let e = 0; e < 4; e++) { s[e] += relief[(q * size + u) * 4 + e]; s[e + 4] += color[(q * size + u) * 4 + e]; } } if (m) { next[k] = 1; for (let e = 0; e < 4; e++) { relief[k * 4 + e] = s[e] / m; color[k * 4 + e] = s[e + 4] / m; } } } full = next; }
  for (let k = 0; k < size * size; k++) if (!full[k]) { relief.set([0.5, 0.5, 1, 0.8], k * 4); color.set([0.35, 0.33, 0.3, 0.65], k * 4); }
  const by = (a) => Uint8Array.from(a, (q) => Math.round(clamp(q, 0, 1) * 255)); let used = 0; for (const q of have) if (q) used++; return { relief: by(relief), color: by(color), used: used / have.length };
}

/** A mesh with three levels over the same vertices, its weights and its two pictures. */
export async function dress(model, { min, max, cell, tris, mid, lod, size, fine, span }, bones) {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready; const t0 = Date.now(), hi = polygonise(model, min, max, cell), nV = hi.pos.length / 3, nor = new Float32Array(nV * 3), D = (x, y, z) => model.dist(x, y, z), grad = (x, y, z, h) => unit([D(x + h, y, z) - D(x - h, y, z), D(x, y + h, z) - D(x, y - h, z), D(x, y, z + h) - D(x, y, z - h)]);
  for (let i = 0; i < nV; i++) nor.set(grad(hi.pos[i * 3], hi.pos[i * 3 + 1], hi.pos[i * 3 + 2], cell * 0.6), i * 3);
  // where a joint bends, triangles have to be short enough to go round with it
  const bend = model.bend, by = bend ? Float32Array.from({ length: nV * 4 }, (_, i) => (i % 4 < 3 ? nor[(i >> 2) * 3 + (i % 4)] : bend(hi.pos[(i >> 2) * 3]))) : nor, [raw] = MeshoptSimplifier.simplifyWithAttributes(hi.idx, hi.pos, 3, by, bend ? 4 : 3, bend ? [0.35, 0.35, 0.35, 0.8] : [0.35, 0.35, 0.35], null, tris * 3, 0.05, ['Prune']);
  // only what is left counts from here: every vertex goes back to the true surface
  const to = new Int32Array(nV).fill(-1), old = []; for (const i of raw) if (to[i] < 0) { to[i] = old.length; old.push(i); } const idx = raw.map((i) => to[i]), n = old.length, pos = new Float32Array(n * 3), nn = new Float32Array(n * 3), open = new Float32Array(n);
  for (let v = 0; v < n; v++) { const o = old[v] * 3; let x = hi.pos[o], y = hi.pos[o + 1], z = hi.pos[o + 2]; const g = grad(x, y, z, cell * 0.6), d = clamp(D(x, y, z), -cell, cell); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; const m = grad(x, y, z, 0.004); pos.set([x, y, z], v * 3); nn.set(m, v * 3); let occ = 0, w = 1, sum = 0; for (const h of [0.01, 0.03, 0.07, 0.15]) { occ += (w * Math.max(0, h - D(x + m[0] * h, y + m[1] * h, z + m[2] * h))) / h; sum += w; w *= 0.9; } open[v] = 1 - occ / sum; }
  const t1 = Date.now(), near = (l) => (model.focus && l.filter((v) => model.focus(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])).length > l.length * 0.45 ? 2.4 : 1), U = unwrap(pos, idx, size, 3, (l) => { let s = 0, f = 0; for (const v of l) { s += open[v]; if (fine) f += fine(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } s /= l.length; return (s < 0.12 ? 0.3 : s < 0.3 ? 0.55 : 1) * (fine ? f / l.length : 1) * near(l); }, span, model.focus), t2 = Date.now(), pic = paint(model, U, pos, nn, size, tone), t3 = Date.now(), midI = lighter(U, pos, nn, mid), lowI = lighter(U, pos, nn, lod, ['Prune']);
  const main = U.idx.slice(), [remap, unique] = MeshoptEncoder.reorderMesh(main, true, true), route = (a) => a.map((i) => remap[i]), out = { n: unique, idx: main, mid: route(midI), low: route(lowI), pos: new Float32Array(unique * 3), quat: new Int8Array(unique * 4), uv: new Float32Array(unique * 2), mat: new Uint8Array(unique), bi: new Uint8Array(unique * 4), bw: new Uint8Array(unique * 4), size, relief: pic.relief, color: pic.color };
  for (let o = 0; o < U.from.length; o++) {
    const v = remap[o]; if (v >= unique) continue; const s = U.from[o], [x, y, z] = [pos[s * 3], pos[s * 3 + 1], pos[s * 3 + 2]], C = U.frame[o]; out.pos.set([x, y, z], v * 3); out.uv.set([U.uv[o * 2] / size, U.uv[o * 2 + 1] / size], v * 2);
    // the frame of the patch as a quaternion
    const T = C.T.map((k) => k / C.q), B = C.B.map((k) => k / C.q), N = C.N, m = [T[0], B[0], N[0], T[1], B[1], N[1], T[2], B[2], N[2]], tr = m[0] + m[4] + m[8]; let q; if (tr > 0) { const k = 0.5 / Math.sqrt(tr + 1); q = [(m[7] - m[5]) * k, (m[2] - m[6]) * k, (m[3] - m[1]) * k, 0.25 / k]; } else if (m[0] > m[4] && m[0] > m[8]) { const k = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]); q = [0.25 * k, (m[1] + m[3]) / k, (m[2] + m[6]) / k, (m[7] - m[5]) / k]; } else if (m[4] > m[8]) { const k = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]); q = [(m[1] + m[3]) / k, 0.25 * k, (m[5] + m[7]) / k, (m[2] - m[6]) / k]; } else { const k = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]); q = [(m[2] + m[6]) / k, (m[5] + m[7]) / k, 0.25 * k, (m[3] - m[1]) / k]; } out.quat.set(q.map((k) => Math.round(clamp(k, -1, 1) * 127)), v * 4);
    const g = model.winner(x, y, z), near = g.parts.map((p) => ({ p, d: p.f(x, y, z) })).sort((a, b) => a.d - b.d), p0 = near[0].p; out.mat[v] = p0.mat ?? g.mat; if (model.tack && out.mat[v] === 1) out.mat[v] = 13; let W; if (p0.skin) W = p0.skin(x, y, z); else { W = {}; for (const { p, d } of near.slice(0, 8)) { const wt = Math.exp(-(d - near[0].d) / (model.fine ? 0.001 : 0.016)); if (wt > 0.02) { const b = boneOf(p); W[b] = Math.max(W[b] ?? 0, wt); } } }
    const L = Object.entries(W).filter((k) => k[1] > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = L.reduce((a, k) => a + k[1], 0); let left = 255; L.forEach(([b, wt], i) => { const bi = bones.indexOf(b); if (bi < 0) throw new Error('bone ' + b); const k = i === L.length - 1 ? left : Math.round((wt / sum) * 255); left -= k; out.bi[v * 4 + i] = bi; out.bw[v * 4 + i] = k; });
  }
  return Object.assign(out, { info: `${unique} verts, ${main.length / 3}/${midI.length / 3}/${lowI.length / 3} tris, ${U.n} patches, ${(1000 / U.s).toFixed(2)} mm/px, ${(pic.used * 100).toFixed(0)}% used; mesh ${t1 - t0} unwrap ${t2 - t1} paint ${t3 - t2} ms` });
}

/** How each material is told apart in the fourth channel of the colour: bare metal, second dye, undyed, dyed. */
const KIND = (mat, tint) => (mat === 2 || mat === 6 ? 0 : tint > 0.75 ? 0.65 + 0.35 * tint : tint > 0 ? 0.65 - 0.6 * tint : 0.65);

/** Colour of a point as something that has been worn, rained on and mended. */
export function tone(model, x, y, z, n, edge, ao) {
  const g = model.winner(x, y, z), near = g.parts.map((p) => ({ p, d: p.f(x, y, z) })).sort((a, b) => a.d - b.d), p0 = near[0].p, mat = p0.mat ?? g.mat, src = p0.col ?? g.col; let c = (typeof src === 'function' ? src(x, y, z, n) : src).slice(), tint = p0.tint ?? g.tint ?? 0; if (typeof tint === 'function') tint = tint(x, y, z); let rough = (p0.rough ?? g.rough ?? ROUGH[mat]) + 0.05 * noise(x * 31, y * 31, z * 31);
  const big = fbm(x * 9, y * 9, z * 9), fine = noise(x * 70 * (model.fine ?? 1), y * 70 * (model.fine ?? 1), z * 70 * (model.fine ?? 1)), deep = 1 - ao; c = c.map((q) => q * (1 + 0.14 * big + 0.07 * fine));
  if (mat === 2) { const w = smooth(0.45, 0.95, edge + 0.18 * big), rust = smooth(0.3, 0.75, deep + 0.22 * fbm(x * 21 + 3, y * 21, z * 21)); c = c.map((q) => mix(q, Math.min(0.85, q * 1.7 + 0.06), w * 0.75)); c = c.map((q, i) => mix(q, [0.1, 0.062, 0.04][i], rust * 0.6)); const scr = model.fine ? (noise(x * 24 + 5, y * 24, z * 24) > 0.12 && Math.min(Math.abs(noise(x * 21 + y * 96, y * 118 - z * 30, z * 122 + x * 9)), Math.abs(noise(x * 118 - z * 20, y * 112 + x * 24, z * 20 + 7))) < 0.045 ? 1 : 0) : noise(x * 160 + y * 40, y * 160 - z * 60, z * 40); if (scr > 0.62) c = c.map((q) => Math.min(0.9, q * 1.25)); rough = clamp(rough - 0.1 * w + 0.4 * rust + 0.08 * big, 0.2, 0.9); }
  else if (mat === 1) { const w = smooth(0.5, 1, edge + 0.25 * big); c = c.map((q, i) => mix(q, Math.min(0.8, q * 1.9 + [0.05, 0.032, 0.02][i]), w * 0.6)); rough = clamp(rough + 0.12 * w - 0.12 * smooth(0.2, 0.8, ao) + 0.1 * big, 0.35, 0.95); c = c.map((q) => q * (1 - 0.45 * smooth(0.35, 0.8, deep))); }
  else if (mat === 0) { const w = smooth(0.62, 1, edge + 0.2 * big); c = c.map((q) => mix(q, Math.min(0.9, q * 1.28 + 0.02), w * 0.45)); c = c.map((q) => q * (1 - 0.4 * smooth(0.3, 0.8, deep))); }
  // mud climbs from the ground
  if (mat !== 4 && !g.clean) { const mud = smooth(0.46, 0.02, y + 0.16 * fbm(x * 17, y * 17, z * 17)) * 0.62; c = c.map((q, i) => mix(q, [0.115, 0.083, 0.052][i], mud * (0.55 + 0.45 * deep))); if (tint > 0.75) tint = 1 - mud * 0.24; rough = mix(rough, 0.93, mud * 0.8); }
  return { c: c.map((q) => Math.sqrt(clamp(q, 0, 1))), tint, kind: KIND(mat, tint), rough: clamp(rough, 0.12, 1), mat };
}

/** A lighter index list over the same vertices that never crosses the edge of a patch. */
export function lighter(U, pos, nor, tris, how = []) {
  const n = U.from.length, P = new Float32Array(n * 3), A = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { P[i * 3 + k] = pos[U.from[i] * 3 + k]; A[i * 3 + k] = nor[U.from[i] * 3 + k]; }
  return MeshoptSimplifier.simplifyWithAttributes(U.idx, P, 3, A, 3, [0.25, 0.25, 0.25], null, tris * 3, 0.03, how)[0];
}
