import { BRIDGE, HALF, HOMES, LAKE, LINKS, PLACES, RES, RIVER, SIZE, WORN, type Place, type WorldData } from './layout.js';

const PERM = new Uint8Array(512);
(() => {
  let s = 90210;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = (s >>> 8) % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
})();
const GX = new Float32Array(256), GZ = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  GX[i] = Math.cos((i / 256) * Math.PI * 2);
  GZ[i] = Math.sin((i / 256) * Math.PI * 2);
}
/** Gradient noise, roughly [-1, 1]. */
export function noise(x: number, z: number): number {
  const X = Math.floor(x), Z = Math.floor(z), fx = x - X, fz = z - Z;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const xi = X & 255, zi = Z & 255, a = PERM[xi] + zi, b = PERM[xi + 1] + zi;
  const g0 = PERM[a], g1 = PERM[b], g2 = PERM[a + 1], g3 = PERM[b + 1];
  const n0 = GX[g0] * fx + GZ[g0] * fz, n1 = GX[g1] * (fx - 1) + GZ[g1] * fz;
  const n2 = GX[g2] * fx + GZ[g2] * (fz - 1), n3 = GX[g3] * (fx - 1) + GZ[g3] * (fz - 1);
  const p = n0 + (n1 - n0) * u;
  return 1.5 * (p + (n2 + (n3 - n2) * u - p) * v);
}
export function fbm(x: number, z: number, oct: number): number {
  let s = 0, a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += a * noise(x, z);
    const t = x * 1.6 - z * 1.2;
    z = x * 1.2 + z * 1.6 + 17.3;
    x = t + 9.1;
    a *= 0.5;
  }
  return s;
}
function ridged(x: number, z: number, oct: number): number {
  let s = 0, a = 0.5, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise(x, z));
    n *= n * w;
    w = Math.min(1, Math.max(0, n * 1.7));
    s += n * a;
    const t = x * 1.6 - z * 1.2;
    z = x * 1.2 + z * 1.6 + 4.7;
    x = t + 2.9;
    a *= 0.48;
  }
  return s;
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** From a point in the frame of a place to the island, and back. */
const out = (p: Place, x: number, z: number): [number, number] => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return [p.x + x * c + z * s, p.z - x * s + z * c]; };
const back = (p: Place, x: number, z: number): [number, number] => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), a = x - p.x, b = z - p.z; return [a * c - b * s, a * s + b * c]; };
/** Distance to a line of points; the first number is not one of them. */
const along = (l: number[], x: number, z: number) => {
  if (l.length < 5) return Math.hypot(x - l[1], z - l[2]); let b = Infinity;
  for (let i = 1; i < l.length - 2; i += 2) { const ax = l[i], az = l[i + 1], dx = l[i + 2] - ax, dz = l[i + 3] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); const u = x - ax - dx * t, v = z - az - dz * t; b = Math.min(b, u * u + v * v); } return Math.sqrt(b);
};
/** The box round a line, a stride wider than what it can wear down. */
const BOX = new WeakMap<number[], number[]>(), boxOf = (l: number[]) => { let b = BOX.get(l); if (!b) { const m = l[0] + (l.length < 5 ? 6 : 2.5); b = [Infinity, -Infinity, Infinity, -Infinity]; for (let i = 1; i < l.length - 1; i += 2) { b[0] = Math.min(b[0], l[i] - m); b[1] = Math.max(b[1], l[i] + m); b[2] = Math.min(b[2], l[i + 1] - m); b[3] = Math.max(b[3], l[i + 1] + m); } BOX.set(l, b); } return b; };
/** How worn the ground is there: 0 grows what it likes, 0.5 is bare earth, 1 is cobbled. */
function wear(p: Place, wx: number, wz: number): number {
  const W = WORN[p.kind], d = Math.hypot(wx - p.x, wz - p.z), [x, z] = back(p, wx, wz), n = noise(wx / 2.7, wz / 2.7); let e = smooth(p.r * 0.92, p.r * 0.5, d + 14 * noise(wx / 15 + 4, wz / 15)) * (W?.bare ?? 0.45) * (0.75 + 0.7 * noise(wx / 6.5 + 9, wz / 6.5)), q = 0;
  for (const l of W?.lanes ?? []) { const b = boxOf(l); if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) e = Math.max(e, smooth(l[0] + 0.7, l[0] - 0.5, along(l, x, z) + n * (l.length < 5 ? 3 : 0.7))); }
  for (const [a, b, r, s] of W?.paved ?? []) q = Math.max(q, smooth(0.7, -0.5, (s === undefined ? Math.hypot(x - a, z - b) - r : Math.max(Math.abs(x - a) - r, Math.abs(z - b) - s)) + n * 0.9)); return Math.max(clamp(e, 0, 1) * 0.5, q > 0 ? 0.5 + 0.5 * q : 0);
}
/** Inside sown land. */
const sown = (p: Place, wx: number, wz: number) => { const [x, z] = back(p, wx, wz); let k = 0; for (const [a, b, r, s, t] of WORN[p.kind]?.fields ?? []) { const c = Math.cos(t), q = Math.sin(t), u = (x - a) * c - (z - b) * q, v = (x - a) * q + (z - b) * c; k = Math.max(k, smooth(2, -1.5, Math.max(Math.abs(u) - r, Math.abs(v) - s))); } return k; };
/** What the roads have to go round. */
const obstacles = () => PLACES.flatMap((p) => [...(p.kind === 'village' || p.kind === 'port' ? HOMES[p.kind].map(([x, z, , w, d]) => [x, z, Math.hypot(w, d) / 2 + 3.4]) : []), ...(WORN[p.kind]?.keep ?? [])].map(([x, z, r]) => [...out(p, x, z), r]));
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function river(x: number, z: number): { d: number; w: number } {
  let best = 1e9, bw = 20;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; bw = 15 + (i + t) * 4.2; }
  }
  return { d: best, w: bw };
}

function base(x: number, z: number): number {
  const wx = x + 150 * noise(x / 520 + 3.1, z / 520) + 46 * noise(x / 170, z / 170 + 8);
  const wz = z + 150 * noise(x / 520 - 7.7, z / 520 + 2) + 46 * noise(x / 170 + 5, z / 170);
  const r = Math.hypot(wx * 0.97, wz * 1.02);
  // capes and inlets; the landing and the harbour keep their own shoreline
  const keep = Math.max(Math.exp(-(((x - 40) / 260) ** 2 + ((z - 980) / 240) ** 2)), Math.exp(-(((x - 1080) / 240) ** 2 + ((z - 250) / 260) ** 2)));
  const coast = 1150 - r + (1 - keep) * (250 * noise(x / 410 + 21, z / 410 + 3) + 70 * noise(x / 150, z / 150 + 31));
  if (coast < -200) return -30;
  // shelving beaches in the south, cliffs in the north
  const cliff = smooth(-250, -800, z) * 0.9 + 0.1 * smooth(0.1, 0.5, noise(x / 330, z / 330 + 40));
  const land = lerp(smooth(-190, 210, coast), smooth(-60, 55, coast), cliff);
  let h = lerp(-30, lerp(9, 44, cliff * smooth(-20, 90, coast)), land);
  const inner = smooth(40, 380, coast);
  h += inner * (15 + 24 * fbm(x / 340, z / 340, 4) + 7 * fbm(x / 95 + 9, z / 95, 3));
  // two massifs joined by a saddle
  const m1 = Math.exp(-(((x + 590) / 400) ** 2 + ((z + 420) / 330) ** 2));
  const m2 = Math.exp(-(((x - 720) / 260) ** 2 + ((z + 330) / 300) ** 2));
  const m3 = 0.34 * Math.exp(-(((x - 60) / 560) ** 2 + ((z + 520) / 150) ** 2));
  const mass = Math.max(m1, m2 * 0.62) + m3 * (1 - m1);
  if (mass > 0.02) {
    const rx = x + 60 * noise(x / 210, z / 210), rz = z + 60 * noise(x / 210 + 30, z / 210);
    h += inner * mass * (70 + 420 * ridged(rx / 430, rz / 430, 6)) * smooth(0.02, 0.5, mass);
  }
  // landing bay
  h -= 26 * Math.exp(-(((x - 60) / 230) ** 2 + ((z - 1130) / 130) ** 2));
  // lake and river basins sit just below sea level
  const lk = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25) + 26 * noise(x / 70, z / 70), lakeT = smooth(LAKE.r + 95, LAKE.r - 14, lk);
  h = lerp(h, -7, lakeT);
  const rv = river(x + 16 * noise(x / 80, z / 80), z + 16 * noise(x / 80 + 4, z / 80)), rt = smooth(rv.w + 62, rv.w - 6, rv.d);
  if (h > -4.5) h = lerp(h, -4.5, rt * rt * (3 - 2 * rt));
  return h;
}

export function generate(progress: (p: number) => void = () => undefined): WorldData {
  const N = RES / 2, C = SIZE / N, H = new Float32Array(N * N), rand = rng(4711);
  // broad shapes on a 6 m grid, refined to 3 m before erosion adds the fine relief
  const L = N / 2, low = new Float32Array(L * L);
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) low[j * L + i] = base(i * C * 2 - HALF, j * C * 2 - HALF);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = i >> 1, b = j >> 1, a1 = Math.min(L - 1, a + (i & 1)), b1 = Math.min(L - 1, b + (j & 1)), h = (low[b * L + a] + low[b * L + a1] + low[b1 * L + a] + low[b1 * L + a1]) / 4;
    H[j * N + i] = h > 60 ? h + noise(i / 3.1, j / 3.1) * Math.min(3.2, (h - 60) * 0.03) : h;
  }
  progress(0.35);

  // ---- hydraulic erosion: gullies, fans and sharp divides -----------------------
  const drops = 62000, W = [0.05, 0.1, 0.05, 0.1, 0.4, 0.1, 0.05, 0.1, 0.05];
  for (let d = 0; d < drops; d++) {
    let x = 3 + rand() * (N - 7), z = 3 + rand() * (N - 7);
    if (H[(z | 0) * N + (x | 0)] < 6) continue;
    let dx = 0, dz = 0, v = 1, water = 1, sed = 0;
    for (let s = 0; s < 46; s++) {
      const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, k = zi * N + xi;
      const a = H[k], b = H[k + 1], c = H[k + N], e = H[k + N + 1];
      const gx = (b - a) * (1 - fz) + (e - c) * fz, gz = (c - a) * (1 - fx) + (e - b) * fx;
      dx = dx * 0.12 - gx * 0.88; dz = dz * 0.12 - gz * 0.88;
      const l = Math.hypot(dx, dz);
      if (l < 1e-5) break;
      dx /= l; dz /= l;
      const h0 = (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + e * fx) * fz;
      x += dx; z += dz;
      if (x < 2 || z < 2 || x >= N - 3 || z >= N - 3) break;
      const X = x | 0, Z = z | 0, ux = x - X, uz = z - Z, q = Z * N + X;
      const h1 = (H[q] * (1 - ux) + H[q + 1] * ux) * (1 - uz) + (H[q + N] * (1 - ux) + H[q + N + 1] * ux) * uz;
      const dh = h1 - h0, cap = Math.max(-dh, 0.02) * v * water * 5.5;
      if (sed > cap || dh > 0) {
        const put = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.28;
        sed -= put;
        H[k] += put * (1 - fx) * (1 - fz); H[k + 1] += put * fx * (1 - fz); H[k + N] += put * (1 - fx) * fz; H[k + N + 1] += put * fx * fz;
      } else {
        const take = Math.min((cap - sed) * 0.3, -dh);
        sed += take;
        for (let w = 0; w < 9; w++) H[k + (((w / 3) | 0) - 1) * N + (w % 3) - 1] -= take * W[w];
      }
      v = Math.sqrt(Math.max(0.05, v * v - dh * 0.35));
      water *= 0.965;
      if (h1 < 0.5) break;
    }
  }
  progress(0.62);
  const at = (x: number, z: number) => {
    const u = clamp((x + HALF) / C, 0, N - 1.001), v = clamp((z + HALF) / C, 0, N - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * N + i;
    return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + N] * (1 - fx) + H[k + N + 1] * fx) * fz;
  };
  const stamp = (x: number, z: number, r: number, f: (d: number, k: number, wx: number, wz: number) => void) => {
    const i0 = clamp(Math.floor((x - r + HALF) / C), 0, N - 1), i1 = clamp(Math.ceil((x + r + HALF) / C), 0, N - 1), j0 = clamp(Math.floor((z - r + HALF) / C), 0, N - 1), j1 = clamp(Math.ceil((z + r + HALF) / C), 0, N - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const wx = i * C - HALF, wz = j * C - HALF, d = Math.hypot(wx - x, wz - z);
      if (d <= r) f(d, j * N + i, wx, wz);
    }
  };

  // ---- levelled ground for every place --------------------------------------------
  const levels: Record<string, number> = {}, yard = new Float32Array(N * N);
  for (const p of PLACES) {
    let s = 0, n = 0;
    stamp(p.x, p.z, p.r * 0.7, (_, k) => { s += H[k]; n++; });
    const y = (levels[p.id] = p.y ?? Math.max(4, s / n));
    const skirt = p.r + Math.max(26, Math.abs(y - s / n) * 1.5 + 22);
    stamp(p.x, p.z, skirt, (d, k, wx, wz) => {
      const e = d + 7 * noise(wx / 24, wz / 24), t = smooth(skirt - 4, p.r, e);
      H[k] = lerp(H[k], y + 0.35 * noise(wx / 17, wz / 17), t);
      yard[k] = Math.max(yard[k], smooth(p.r * 0.92, p.r * 0.5, d + 14 * noise(wx / 15 + 4, wz / 15)) * (p.kind === 'shrine' || p.kind === 'circle' ? 0.45 : 0.9));
    });
  }
  // the old gallery runs level into its hill
  for (const p of PLACES) if (p.kind === 'mine') stamp(p.x, p.z, 58, (_, k, wx, wz) => { const [x, z] = back(p, wx, wz), t = smooth(4.5, 0, Math.max(Math.abs(x) - 7, Math.abs(z + 33.5) - 13)); H[k] = lerp(H[k], levels[p.id] - 0.14, t); yard[k] = Math.max(yard[k], t); });
  // abutments for the bridge
  for (const s of [-1, 1]) stamp(BRIDGE.x + s * (BRIDGE.half + 9), BRIDGE.z, 34, (d, k) => { H[k] = lerp(H[k], BRIDGE.deck - 0.35, smooth(34, 11, d)); });

  // ---- roads: cheapest walk over the real slopes -------------------------------------
  const G = 320, GC = SIZE / G, cost = new Float32Array(G * G), gh = new Float32Array(G * G), worn = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) gh[j * G + i] = at((i + 0.5) * GC - HALF, (j + 0.5) * GC - HALF);
  const castle = PLACES.find((p) => p.kind === 'castle')!, walls = PLACES.filter((p) => p.kind === 'camp'), blocks = obstacles(), bias = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const wx = (i + 0.5) * GC - HALF, wz = (j + 0.5) * GC - HALF; if (gh[j * G + i] >= 1.6) bias[j * G + i] = (Math.hypot(wx - castle.x, wz - castle.z) < castle.r + 6 || walls.some((q) => Math.hypot(wx - q.x, wz - q.z) < 32) ? 40 : 1) * (1 + 0.35 * noise(wx / 60, wz / 60)); }
  const node = (id: string): [number, number] => {
    if (id === 'bridgeE') return [BRIDGE.x + BRIDGE.half + 10, BRIDGE.z];
    if (id === 'bridgeW') return [BRIDGE.x - BRIDGE.half - 10, BRIDGE.z];
    const p = PLACES.find((q) => q.id === id)!;
    return out(p, ...(WORN[p.kind]?.door ?? [0, p.kind === 'castle' ? p.r + 14 : 0] as [number, number]));
  };
  const roads: WorldData['roads'] = [];
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]];
  const FAR = DIR.map(([a, b]) => Math.hypot(a, b) * GC);
  for (const [from, to] of LINKS) {
    const [sx, sz] = node(from), [tx, tz] = node(to), cell = (x: number, z: number) => clamp(Math.floor((z + HALF) / GC), 0, G - 1) * G + clamp(Math.floor((x + HALF) / GC), 0, G - 1);
    const S = cell(sx, sz), E = cell(tx, tz), prev = new Int32Array(G * G).fill(-1);
    cost.fill(1e9); cost[S] = 0;
    const heap: number[] = [S], key = new Float32Array(G * G);
    const push = (v: number) => { let i = heap.push(v) - 1; while (i > 0) { const p = (i - 1) >> 1; if (key[heap[p]] <= key[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && key[heap[l]] < key[heap[m]]) m = l; if (r < heap.length && key[heap[r]] < key[heap[m]]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const done = new Uint8Array(G * G);
    while (heap.length) {
      const c = pop();
      if (done[c]) continue;
      done[c] = 1;
      if (c === E) break;
      const ci = c % G, cj = (c / G) | 0;
      for (let q = 0; q < 16; q++) {
        const i = ci + DIR[q][0], j = cj + DIR[q][1];
        if (i < 0 || j < 0 || i >= G || j >= G) continue;
        const k = j * G + i;
        if (done[k]) continue;
        const h = gh[k], len = FAR[q], grade = Math.abs(h - gh[c]) / len;
        if (h < 1.6) continue;
        const step = len * (1 + 55 * grade * grade + 9 * Math.max(0, grade - 0.22) * 10) * (worn[k] ? 0.42 : 1) * bias[k];
        if (cost[c] + step < cost[k]) { const wx = (i + 0.5) * GC - HALF - tx, wz = (j + 0.5) * GC - HALF - tz; cost[k] = cost[c] + step; key[k] = cost[k] + Math.sqrt(wx * wx + wz * wz) * 0.42; prev[k] = c; push(k); }
      }
    }
    if (prev[E] < 0) continue;
    let pts: Array<[number, number]> = [[tx, tz]];
    for (let c = prev[E]; c >= 0 && c !== S; c = prev[c]) { pts.push([((c % G) + 0.5) * GC - HALF, (((c / G) | 0) + 0.5) * GC - HALF]); worn[c] = 1; }
    pts.push([sx, sz]); pts.reverse();
    for (let k = 0; k < 4; k++) pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4]));
    // resample every 4 m
    const line: number[] = []; let carry = 0;
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az); for (; carry < l; carry += 4) line.push(ax + ((bx - ax) * carry) / l, az + ((bz - az) * carry) / l); carry -= l; }
    line.push(tx, tz);
    // round the houses, not through them; only those that stand near this road count
    const by = blocks.filter(([a, b, r]) => { for (let i = 0; i < line.length; i += 2) { const dx = line[i] - a, dz = line[i + 1] - b, m = r + 90; if (dx * dx + dz * dz < m * m) return true; } return false; });
    for (let k = 0; k < 60; k++) for (let i = 2; i < line.length - 2; i += 2) {
      let x = (line[i - 2] + line[i] * 2 + line[i + 2]) / 4, z = (line[i - 1] + line[i + 1] * 2 + line[i + 3]) / 4, hit = false;
      for (const [a, b, r] of by) { const dx = x - a, dz = z - b; if (dx * dx + dz * dz < r * r) { const d = Math.hypot(dx, dz) || 1; hit = true; x = a + (dx / d) * r; z = b + (dz / d) * r; } }
      if (hit) { line[i] = x; line[i + 1] = z; } else if (k % 4 === 3 && by.some(([a, b, r]) => (x - a) * (x - a) + (z - b) * (z - b) < (r + 26) * (r + 26))) { line[i] = x; line[i + 1] = z; }
    }
    for (const id of [from, to]) if (id.startsWith('bridge')) { const s = id === 'bridgeE' ? 1 : -1, x = (d: number) => BRIDGE.x + s * (BRIDGE.half + d); if (id === to) line.push(x(6), BRIDGE.z, x(2.2), BRIDGE.z); else line.unshift(x(2.2), BRIDGE.z, x(6), BRIDGE.z); }
    roads.push({ from, to, pts: line });
  }
  const road = new Float32Array(N * N), side = new Float32Array(N * N), reach = new Float32Array(N * N).fill(1e9), w = new Float32Array(N * N), to = new Float32Array(N * N), hits: number[] = [];
  for (const r of roads) {
    const n = r.pts.length / 2, lev = new Float32Array(n);
    for (let i = 0; i < n; i++) lev[i] = at(r.pts[i * 2], r.pts[i * 2 + 1]);
    for (let k = 0; k < 24; k++) for (let i = 1; i < n - 1; i++) lev[i] = (lev[i - 1] + lev[i] * 2 + lev[i + 1]) / 4;
    for (let i = 0; i < n; i++) stamp(r.pts[i * 2], r.pts[i * 2 + 1], 13, (d, k, wx, wz) => {
      const t = smooth(12.5, 3.2, d);
      if (t > w[k]) { if (!w[k]) hits.push(k); w[k] = t; to[k] = lev[i]; }
      if (d < reach[k]) { const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2; let tx = r.pts[b] - r.pts[a], tz = r.pts[b + 1] - r.pts[a + 1]; const l = (Math.hypot(tx, tz) || 1) * (tx + tz * 0.31 < 0 ? -1 : 1); tx /= l; tz /= l; reach[k] = d; side[k] = (wx - r.pts[i * 2]) * tz - (wz - r.pts[i * 2 + 1]) * tx; }
      if (d < 6.5) road[k] = Math.max(road[k], smooth(3.9, 1.7, d + 1.3 * noise(wx / 5, wz / 5)));
    });
    for (const k of hits) { H[k] = lerp(H[k], to[k], w[k]); w[k] = 0; } hits.length = 0;
  }
  progress(0.75);

  // ---- 1.5 m field with rock detail ---------------------------------------------------
  const height = new Float32Array(RES * RES);
  const cub = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const rows = new Float32Array(N * RES);
  for (let j = 0; j < N; j++) for (let i = 0; i < RES; i++) {
    const u = i * 0.5, k = Math.min(N - 1, u | 0), t = u - k, o = j * N;
    rows[j * RES + i] = t === 0 ? H[o + k] : cub(H[o + Math.max(0, k - 1)], H[o + k], H[o + Math.min(N - 1, k + 1)], H[o + Math.min(N - 1, k + 2)], t);
  }
  for (let j = 0; j < RES; j++) {
    const v = j * 0.5, k = Math.min(N - 1, v | 0), t = v - k, a = Math.max(0, k - 1) * RES, b = k * RES, c = Math.min(N - 1, k + 1) * RES, d = Math.min(N - 1, k + 2) * RES;
    for (let i = 0; i < RES; i++) {
      let h = t === 0 ? rows[b + i] : cub(rows[a + i], rows[b + i], rows[c + i], rows[d + i], t);
      const slope = Math.abs(rows[b + Math.min(RES - 1, i + 2)] - rows[b + Math.max(0, i - 2)]) + Math.abs(rows[c + i] - rows[a + i]) * 0.66;
      const flat = Math.max(road[k * N + (i >> 1)], yard[k * N + (i >> 1)]);
      if (h > -6 && h < 420) {
        const rough = smooth(2.4, 7, slope) * (1 - flat), x = i * 1.5, z = j * 1.5;
        if (rough > 0.02) h += rough * (2.6 * Math.abs(noise(x / 11, z / 11)) + 1.1 * noise(x / 4.6, z / 4.6) - 0.8);
        else if (h > 1) h += 0.16 * noise(x / 6.5, z / 6.5) * (1 - flat);
      }
      height[j * RES + i] = h;
    }
  }
  // the road climbs on to the bridge without a step
  for (let j = Math.floor((BRIDGE.z - 10 + HALF) / 1.5); j * 1.5 - HALF < BRIDGE.z + 10; j++) for (const s of [-1, 1]) for (let q = 0; q < 15; q++) { const i = Math.round((BRIDGE.x + s * (BRIDGE.half + 1 + q * 1.5) + HALF) / 1.5), X = Math.abs(i * 1.5 - HALF - BRIDGE.x) - BRIDGE.half - 3, k = j * RES + i; if (X > -2.3) height[k] = lerp(height[k], BRIDGE.deck - 0.06, smooth(18, 6, X) * smooth(9, 5, Math.abs(j * 1.5 - HALF - BRIDGE.z))); }
  progress(0.85);

  // ---- normals and curvature ------------------------------------------------------------
  const normal = new Uint8Array(RES * RES * 4), I = SIZE / RES;
  const near = (n: number) => Int32Array.from({ length: RES }, (_, i) => clamp(i + n, 0, RES - 1)), m1 = near(-1), p1 = near(1), m2 = near(-2), p2 = near(2), m7 = near(-7), p7 = near(7);
  let dice = 77; const bump = 1 / (2 * I);
  for (let j = 0; j < RES; j++) {
    const R = j * RES, U1 = m1[j] * RES, D1 = p1[j] * RES, U2 = m2[j] * RES, D2 = p2[j] * RES, U7 = m7[j] * RES, D7 = p7[j] * RES;
    for (let i = 0; i < RES; i++) {
      const k = R + i, h = height[k], nx = (height[R + m1[i]] - height[R + p1[i]]) * bump, nz = (height[U1 + i] - height[D1 + i]) * bump, q = 127.5 / Math.sqrt(nx * nx + nz * nz + 1);
      const c2 = height[D2 + i] + height[U2 + i] + height[R + p2[i]] + height[R + m2[i]] - 4 * h, c7 = height[D7 + i] + height[U7 + i] + height[R + p7[i]] + height[R + m7[i]] - 4 * h;
      // dithered: eight bits alone show contour bands under a low sun
      dice = (Math.imul(dice, 1664525) + 1013904223) | 0;
      normal[k * 4] = Math.min(255, nx * q + 127.5 + (dice >>> 24) / 256); normal[k * 4 + 1] = Math.min(255, nz * q + 127.5 + ((dice >>> 16) & 255) / 256);
      normal[k * 4 + 2] = clamp(128 - c2 * 9 - c7 * 2.2, 0, 255); normal[k * 4 + 3] = 255;
    }
  }

  // ---- ground cover, trees and boulders --------------------------------------------------
  const splat = new Uint8Array(N * N * 4), forest = new Float32Array(N * N);
  const upAt = (x: number, z: number) => { const i = clamp(Math.round((x + HALF) / I), 0, RES - 1), j = clamp(Math.round((z + HALF) / I), 0, RES - 1), k = (j * RES + i) * 4, a = normal[k] / 127.5 - 1, b = normal[k + 1] / 127.5 - 1; return Math.sqrt(Math.max(0, 1 - a * a - b * b)); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = i * C - HALF, z = j * C - HALF, h = H[k];
    if (h <= 3.4 || yard[k] >= 0.4) continue;
    let f = smooth(-0.1, 0.2, fbm(x / 230 + 11, z / 230, 3) + 0.12) * smooth(3.4, 7, h) * smooth(215, 150, h + 26 * noise(x / 60, z / 60));
    f *= smooth(0.72, 0.84, upAt(x, z)) * (1 - smooth(0.02, 0.4, yard[k]));
    forest[k] = f;
  }
  for (const p of PLACES) stamp(p.x, p.z, p.r + 26, (d, k) => { forest[k] *= smooth(p.r - 6, p.r + 24, d); });
  for (const r of roads) for (let i = 0; i < r.pts.length; i += 2) stamp(r.pts[i], r.pts[i + 1], 10, (d, k) => { forest[k] *= smooth(4, 10, d); });
  for (let k = 0; k < N * N; k++) { splat[k * 4] = road[k] * 255; splat[k * 4 + 1] = forest[k] * 255; splat[k * 4 + 2] = 128 + clamp(side[k] * 20 * smooth(5.8, 4.2, Math.abs(side[k])), -120, 120); }
  // lanes, cobbles and sown land
  for (const p of PLACES) {
    stamp(p.x, p.z, p.r + 34, (_, k, wx, wz) => { const v = wear(p, wx, wz), f = sown(p, wx, wz); splat[k * 4 + 3] = Math.max(splat[k * 4 + 3], v * 235); if (f > 0) splat[k * 4 + 2] = Math.max(splat[k * 4 + 2], 128 + 127 * f); });
    const R = p.r + 34, i0 = Math.max(0, Math.floor((p.x - R + HALF) / I)), i1 = Math.min(RES - 1, Math.ceil((p.x + R + HALF) / I)), j1 = Math.min(RES - 1, Math.ceil((p.z + R + HALF) / I));
    for (let j = Math.max(0, Math.floor((p.z - R + HALF) / I)); j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = (j * RES + i) * 4 + 3; normal[q] = Math.min(normal[q], 255 - 255 * wear(p, i * I - HALF, j * I - HALF)); }
  }

  const trees: number[] = [], rocks: number[] = [], step = 6.6, cells = Math.floor(SIZE / step);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const x = (i + 0.12 + 0.76 * rand()) * step - HALF, z = (j + 0.12 + 0.76 * rand()) * step - HALF, pick = rand(), size = rand(), rot = rand();
    const gi = clamp(Math.round((x + HALF) / C), 0, N - 1), gj = clamp(Math.round((z + HALF) / C), 0, N - 1), k = gj * N + gi, h = H[k];
    if (h < 2.2 || h > 330) continue;
    const f = forest[k], open = road[k] < 0.05 && yard[k] < 0.05 && upAt(x, z) > 0.8 && h < 190;
    if (pick < f * 0.86 || (open && pick > 0.988)) {
      const lone = pick > 0.988, high = smooth(45, 120, h + 30 * noise(x / 90, z / 90)), kind = rand() < 0.12 + 0.86 * high ? 1 : noise(x / 75 + 3, z / 75) > 0.12 ? 2 : 0;
      const tall = kind === 1 ? 13 + size * 13 : kind === 2 ? 11 + size * 9 : 10 + size * 8;
      if (Math.abs(x - BRIDGE.x) > BRIDGE.half + 5 || Math.abs(z - BRIDGE.z) > BRIDGE.width / 2 + 3.4) trees.push(x, z, lone ? tall * 1.12 : tall * (0.72 + 0.28 * f), kind + rot * 0.999);
    }
    const steep = 1 - upAt(x, z), shore = h < 3.4 ? 0.02 : 0, rk = rand();
    if (rk < 0.006 + steep * 0.13 + shore && road[k] < 0.05 && yard[k] < 0.2) rocks.push(x, z, 0.35 + Math.pow(rand(), 3.2) * (steep > 0.2 ? 4.2 : 2.4), rand() * 6.283);
  }
  // no boulder hangs from a cliff: each rolls down to where the ground holds it; what ends on another, in a road, in a yard or in the sea is left out
  const lie: number[] = [], cell = new Map<number, number[]>(), hi = (x: number, z: number) => height[clamp(Math.round((z + HALF) / I), 0, RES - 1) * RES + clamp(Math.round((x + HALF) / I), 0, RES - 1)];
  for (let i = 0; i < rocks.length; i += 4) {
    let x = rocks[i], z = rocks[i + 1], held = false; const r = rocks[i + 2], s = Math.max(1.5, r);
    for (let n = 0; n < 130 && !held; n++) { const a = (hi(x - s, z) - hi(x + s, z)) / (2 * s), b = (hi(x, z - s) - hi(x, z + s)) / (2 * s), g = Math.hypot(a, b); if (g < 0.62) held = true; else { x += (a / g) * 1.7; z += (b / g) * 1.7; } }
    const k = clamp(Math.round((z + HALF) / C), 0, N - 1) * N + clamp(Math.round((x + HALF) / C), 0, N - 1); if (!held || hi(x, z) < 2 || road[k] > 0.05 || yard[k] > 0.2) continue;
    const cx = Math.floor(x / 10), cz = Math.floor(z / 10); let free = true; for (let q = 0; q < 9 && free; q++) for (const j of cell.get((cx + (q % 3) - 1) * 4096 + cz + Math.floor(q / 3) - 1) ?? []) if (Math.hypot(lie[j] - x, lie[j + 1] - z) < (lie[j + 2] + r) * 0.8) { free = false; break; }
    if (!free) continue; const key = cx * 4096 + cz, c = cell.get(key); if (c) c.push(lie.length); else cell.set(key, [lie.length]); lie.push(x, z, r, rocks[i + 3]);
  }
  for (const p of PLACES) for (const [x, z, h, kind] of WORN[p.kind]?.trees ?? []) trees.push(...out(p, x, z), h, kind + (((x * 7.3 + z * 3.1) % 1) + 1) % 1 * 0.999);
  progress(1);
  return { height, normal, splat, trees: new Float32Array(trees), rocks: new Float32Array(lie), roads, levels };
}
