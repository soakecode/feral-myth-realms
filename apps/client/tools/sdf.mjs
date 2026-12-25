// Small signed-distance modelling kit used to bake the cast offline.
// Metres, Y up, characters face +Z in a T-pose.
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const len2 = (a, b) => Math.sqrt(a * a + b * b);
export const len3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
export const mix = (a, b, t) => a + (b - a) * t;

const P = new Uint8Array(512);
{
  let s = 1337;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
}
/** Value noise in [-1, 1]. */
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const fx = x - X, fy = y - Y, fz = z - Z;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const h = (i, j, k) => P[P[P[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)] / 127.5 - 1;
  const l = (i) => mix(mix(h(0, 0, i), h(1, 0, i), u), mix(h(0, 1, i), h(1, 1, i), u), v);
  return mix(l(0), l(1), w);
}
export const fbm = (x, y, z) =>
  noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;

const rot = (e) => {
  const [a, b, c] = e, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  // R = Ry * Rx * Rz
  return [cb * cc + sb * sa * sc, -cb * sc + sb * sa * cc, sb * ca, ca * sc, ca * cc, -sa, -sb * cc + cb * sa * sc, sb * sc + cb * sa * cc, cb * ca];
};
/** Wrap f so it is evaluated in a rotated frame around c. */
function framed(c, e, f) {
  if (!e) return (x, y, z) => f(x - c[0], y - c[1], z - c[2]);
  const m = rot(e);
  return (x, y, z) => {
    x -= c[0]; y -= c[1]; z -= c[2];
    return f(m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z);
  };
}
export const cap = (a, b, ra, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], bb = bx * bx + by * by + bz * bz;
  const f = (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = clamp((px * bx + py * by + pz * bz) / bb, 0, 1);
    return len3(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h);
  };
  return { f, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: Math.sqrt(bb) / 2 + Math.max(ra, rb) };
};
/** A tapered limb, `flat` times as deep as it is wide. */
export const limb = (a, b, ra, rb, flat = 1) => {
  const bx = (b[0] - a[0]) * flat, by = b[1] - a[1], bz = b[2] - a[2], bb = bx * bx + by * by + bz * bz;
  const f = (x, y, z) => {
    const px = (x - a[0]) * flat, py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / bb, 0, 1), qx = px - bx * h, qy = py - by * h, qz = pz - bz * h, l = len3(qx, qy, qz) || 1e-9;
    return ((l - mix(ra, rb, h)) * l) / (len3(qx * flat, qy, qz) || 1e-9);
  };
  return { f, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], R: len3(b[0] - a[0], by, bz) / 2 + Math.max(ra, rb) };
};
export const ell = (c, r, e) => ({
  f: framed(c, e, (x, y, z) => {
    const k0 = len3(x / r[0], y / r[1], z / r[2]);
    const k1 = len3(x / (r[0] * r[0]), y / (r[1] * r[1]), z / (r[2] * r[2]));
    return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  }),
  c, R: Math.max(...r),
});
export const box = (c, h, r = 0.004, e) => ({
  f: framed(c, e, (x, y, z) => {
    const qx = Math.abs(x) - h[0] + r, qy = Math.abs(y) - h[1] + r, qz = Math.abs(z) - h[2] + r;
    return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  }),
  c, R: Math.hypot(...h),
});
/** Ring around Y, elliptical radii rx/rz, tube half-height h and thickness t. */
export const band = (c, rx, rz, h, t, e) => ({
  f: framed(c, e, (x, y, z) => {
    const k = len2(x / rx, z / rz), d = Math.abs((k - 1) * Math.min(rx, rz)) - t, q = Math.abs(y) - h;
    return len2(Math.max(d, 0), Math.max(q, 0)) + Math.min(Math.max(d, q), 0) - 0.003;
  }),
  c, R: len2(Math.max(rx, rz) + t, h),
});
/** Hollow cone-like garment between y0 (bottom) and y1 (top). */
export const drape = (y0, y1, bot, top, t, o = {}) => ({
  f: (x, y, z) => {
    z -= o.z ?? 0;
    const th = Math.atan2(x, z), k = clamp((y1 - y) / (y1 - y0), -0.2, 1.2), kk = Math.pow(Math.max(0, k), o.pow ?? 1), n = o.n ?? 9, h = Math.round(n * 2.3), R = len2(x, z) || 1e-6;
    const rx = mix(top[0], bot[0], kk), rz = mix(top[1], bot[1], kk), A = (o.fold ?? 0.02) * Math.max(0, k) * (1 + 0.5 * noise((x / R) * 1.7 + 9, y * 2, (z / R) * 1.7)), a = th * n + noise((x / R) * 1.4, y * 3, (z / R) * 1.4) * 1.9, b = th * h + 1.7;
    // how steep the fold is: the cloth keeps its thickness on the way in and out
    const s = (A * (n * Math.cos(a) + 0.45 * h * Math.cos(b))) / Math.max(0.06, R), r = len2(x / rx, z / rz), d = Math.abs((r - 1) * Math.min(rx, rz) - A * (Math.sin(a) + 0.45 * Math.sin(b))) / Math.sqrt(1 + s * s) - t;
    const hem = y0 + (o.rag ?? 0) * (noise(x * 14, 1, z * 14) + noise(x * 40, 5, z * 40) * 0.5);
    let q = Math.max(hem - y, y - y1);
    if (o.slit) q = Math.max(q, o.slit(x, y, z, th));
    return Math.max(d, q) * 0.8;
  },
  c: [0, (y0 + y1) / 2, o.z ?? 0], R: len2((y1 - y0) / 2, Math.max(...bot, ...top) + 0.06) + 0.03,
});
/** Displace a primitive. */
export const disp = (p, amp, fn) => ({ ...p, f: (x, y, z) => p.f(x, y, z) - amp * fn(x, y, z), R: p.R + Math.abs(amp) * 1.6 });
export const furry = (p, amp = 0.012, s = 60) =>
  disp(p, amp, (x, y, z) => 0.6 * noise(x * s, y * s * 0.35, z * s) + 0.5 * noise(x * s * 0.4, y * s * 0.2, z * s * 0.4));
export const cut = (p, fn) => ({ ...p, f: (x, y, z) => Math.max(p.f(x, y, z), fn(x, y, z)) });
/** Creases of a whole garment: they belong to the group, so they are worked out once per point. */
export const worn = (parts, amp, wave) => Object.assign([...parts], { amp, wave });
export const shell = (p, t) => ({ ...p, f: (x, y, z) => Math.abs(p.f(x, y, z)) - t, R: p.R + t });

const CELL = 0.07, REACH = 0.2;
/**
 * A model is a list of groups: { k, mat, col, tint, parts:[prim & {bone, mirror, skin, col}] }.
 * Parts inside a group blend smoothly (radius k, or one of their own); groups are a hard union.
 */
export class Model {
  constructor() { this.groups = []; this.cells = new Map(); }
  add(o, ...parts) {
    const g = { k: 0, mat: 0, col: [0.5, 0.5, 0.5], tint: 0, bone: 'hips', mirror: false, ...o, parts: [] };
    for (const p of parts) if (p.wave) { g.amp = p.amp; g.wave = p.wave; }
    for (const p of parts.flat()) {
      const q = { ...p, bone: p.bone ?? g.bone, mirror: p.mirror ?? g.mirror, skin: p.skin ?? g.skin };
      if (q.mirror) {
        q.side = 1; g.parts.push(q);
        g.parts.push({ ...q, side: -1, c: [-q.c[0], q.c[1], q.c[2]], f: (x, y, z) => q.f(-x, y, z) });
      } else g.parts.push({ ...q, side: 0 });
    }
    g.K = g.parts.reduce((k, p) => Math.max(k, p.k ?? 0), g.k); this.groups.push(g); this.cells.clear();
    return this;
  }
  groupDist(g, x, y, z, lim) {
    let d = 1e9;
    for (const p of g.parts) {
      const b = len3(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R;
      if (b > Math.min(d, lim) + g.K) { if (b < d) d = Math.max(Math.min(d, b + 0.02), Math.min(d, b)); continue; }
      const v = p.f(x, y, z), k = p.k ?? g.k;
      if (k > 0 && d < 1e8) {
        const h = Math.max(k - Math.abs(d - v), 0) / k;
        d = Math.min(d, v) - (h * h * h * k) / 6;
      } else d = Math.min(d, v);
    }
    return g.wave ? d - g.amp * (d < 0.03 && d > -0.03 ? g.wave(x, y, z) : 1) : d;
  }
  /** Only what can matter around a point: the groups with a part within reach of its cell. */
  around(x, y, z) {
    const i = Math.floor(x / CELL) + 128, j = Math.floor(y / CELL) + 128, k = Math.floor(z / CELL) + 128, key = (i * 256 + j) * 256 + k; let L = this.cells.get(key); if (L) return L; L = [];
    const X = (i - 127.5) * CELL, Y = (j - 127.5) * CELL, Z = (k - 127.5) * CELL; for (const g of this.groups) { const parts = g.parts.filter((p) => len3(X - p.c[0], Y - p.c[1], Z - p.c[2]) - p.R < REACH + CELL * 0.87 + g.K + (g.amp ?? 0) * 1.5); if (parts.length) L.push(parts.length === g.parts.length ? g : { ...g, parts }); } this.cells.set(key, L); return L;
  }
  /** Distance to the surface; beyond `REACH` it only says that it is far. */
  dist(x, y, z) {
    let d = REACH;
    for (const g of this.around(x, y, z)) d = Math.min(d, this.groupDist(g, x, y, z, d));
    return d;
  }
  winner(x, y, z) {
    let d = 1e9, w = null;
    for (const g of this.around(x, y, z)) {
      const v = this.groupDist(g, x, y, z, 1e9);
      if (v < d - 1e-6) { d = v; w = g; }
    }
    return w;
  }
}
export const boneOf = (p) => (p.side && /^(upper|lower|hand|slot|foot|toes)/.test(p.bone) ? p.bone + (p.side > 0 ? 'L' : 'R') : p.bone);

/** Naive surface nets with coarse block culling. */
export function polygonise(model, min, max, cell) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1), B = 6;
  const [nx, ny, nz] = n, val = new Float32Array(nx * ny * nz).fill(1);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const c = [min[0] + (bi + B / 2) * cell, min[1] + (bj + B / 2) * cell, min[2] + (bk + B / 2) * cell];
    const d = model.dist(...c), rad = (B * 0.87 + 1.5) * cell;
    if (Math.abs(d) > rad * 1.35) {
      if (d < 0) for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++) val[at(i, j, k)] = -1;
      continue;
    }
    for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++)
      val[at(i, j, k)] = model.dist(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = []; let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = val[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of E) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += mix(a & 1, b & 1, t); sy += mix((a >> 1) & 1, (b >> 1) & 1, t); sz += mix(a >> 2, b >> 2, t); cnt++;
    }
    id[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / cnt) * cell, min[1] + (j + sy / cnt) * cell, min[2] + (k + sz / cnt) * cell);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = val[at(i, j, k)] < 0;
    if (s !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/** Mesh, simplify and derive every per-vertex channel from the field itself. */
export async function bake(model, { min, max, cell, tris, lod, ao = 0.16, wear = true }, bones) {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const hi = polygonise(model, min, max, cell);
  const nV = hi.pos.length / 3, nor = new Float32Array(nV * 3), e = cell * 0.6;
  const grad = (x, y, z, h = e) => {
    const gx = model.dist(x + h, y, z) - model.dist(x - h, y, z), gy = model.dist(x, y + h, z) - model.dist(x, y - h, z), gz = model.dist(x, y, z + h) - model.dist(x, y, z - h);
    const l = len3(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  };
  for (let i = 0; i < nV; i++) nor.set(grad(hi.pos[i * 3], hi.pos[i * 3 + 1], hi.pos[i * 3 + 2]), i * 3);
  let [idx] = MeshoptSimplifier.simplifyWithAttributes(hi.idx, hi.pos, 3, nor, 3, [0.35, 0.35, 0.35], null, tris * 3, 0.05, ['Prune']);
  let [low] = MeshoptSimplifier.simplifyWithAttributes(idx, hi.pos, 3, nor, 3, [0.2, 0.2, 0.2], null, lod * 3, 0.4, ['Permissive']);
  const all = new Uint32Array(idx.length + low.length); all.set(idx); all.set(low, idx.length);
  // vertices dropped by the simplifier must not be routed anywhere
  const used = new Uint8Array(nV); for (const i of idx) used[i] = 1;
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
  // reorderMesh rewrites idx in place; route the coarse level through the same remap
  for (let i = 0; i < low.length; i++) low[i] = remap[low[i]];
  const out = { n: unique, idx, low, pos: new Float32Array(unique * 3), nor: new Float32Array(unique * 3), col: new Uint8Array(unique * 4), mat: new Uint8Array(unique * 2), bi: new Uint8Array(unique * 4), bw: new Uint8Array(unique * 4) };
  for (let o = 0; o < nV; o++) {
    const v = remap[o]; if (!used[o] || v === 0xffffffff || v >= unique) continue;
    let x = hi.pos[o * 3], y = hi.pos[o * 3 + 1], z = hi.pos[o * 3 + 2];
    const g0 = grad(x, y, z);
    const d = clamp(model.dist(x, y, z), -cell, cell); x -= g0[0] * d; y -= g0[1] * d; z -= g0[2] * d;
    const n = grad(x, y, z, 0.004);
    let occ = 0, w = 1;
    for (let s = 1; s <= 5; s++) { const h = 0.008 + (ao * s * s) / 25; occ += w * Math.max(0, h - model.dist(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h; w *= 0.72; }
    const aov = clamp(1 - occ * 0.36, 0.12, 1);
    const g = model.winner(x, y, z), curv = clamp((model.dist(x - n[0] * 0.02, y - n[1] * 0.02, z - n[2] * 0.02) + 0.02) * 60, 0, 1);
    // nearest parts inside the winning group: colour + automatic weights
    const near = g.parts.map((p) => ({ p, d: p.f(x, y, z) })).sort((a, b) => a.d - b.d);
    const p0 = near[0].p;
    let c = (typeof (p0.col ?? g.col) === 'function' ? (p0.col ?? g.col)(x, y, z, n) : p0.col ?? g.col).slice();
    const grime = 1 + 0.13 * fbm(x * 9, y * 9, z * 9) + 0.06 * noise(x * 45, y * 45, z * 45);
    const mat = p0.mat ?? g.mat;
    if (wear && (mat === 2 || mat === 1)) c = c.map((q) => mix(q, Math.min(1, q * 1.75 + 0.05), curv * 0.7));
    c = c.map((q) => clamp(q * grime, 0, 1));
    const skin = p0.skin;
    let W;
    if (skin) W = skin(x, y, z);
    else {
      W = {};
      for (const { p, d: pd } of near.slice(0, 8)) {
        const wt = Math.exp(-(pd - near[0].d) / 0.016);
        if (wt > 0.02) { const b = boneOf(p); W[b] = Math.max(W[b] ?? 0, wt); }
      }
    }
    let L = Object.entries(W).filter((q) => q[1] > 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = L.reduce((a, q) => a + q[1], 0);
    let left = 255;
    L.forEach(([b, wt], i) => {
      const bi = bones.indexOf(b); if (bi < 0) throw new Error('bone ' + b);
      const q = i === L.length - 1 ? left : Math.round((wt / sum) * 255);
      left -= q; out.bi[v * 4 + i] = bi; out.bw[v * 4 + i] = q;
    });
    out.pos.set([x, y, z], v * 3); out.nor.set(n, v * 3);
    out.col.set([...c.map((q) => Math.round(Math.sqrt(q) * 255)), Math.round((p0.tint ?? g.tint) * 255)], v * 4);
    out.mat.set([mat, Math.round(aov * 255)], v * 2);
  }
  return out;
}
