import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Hero } from '../src/realm/game/hero';
import { corner, free, perch, room } from '../src/realm/game/lens';
import { Marks } from '../src/realm/game/marks';
import { Rooms } from '../src/realm/game/rooms';
import { Track } from '../src/realm/game/scene';
import { PEOPLE, SCENES, type Line } from '../src/realm/game/tale';
import { War } from '../src/realm/game/war';
import { KIDS } from '../src/realm/game/wear';
import { Builder, M } from '../src/realm/gfx/build';
import { Forest } from '../src/realm/gfx/flora';
import { Kit, SHAPES } from '../src/realm/gfx/foci';
import { bridge } from '../src/realm/world/bridge';
import { dress } from '../src/realm/world/dress';
import { generate, type World } from '../src/realm/world/gen';
import { Ground } from '../src/realm/world/ground';
import { BRIDGE, CELL, HALF, PLACES, RES } from '../src/realm/world/layout';
import { hurry, type Perch, type Plan } from '../src/realm/world/rooms';
import { SITE, type Spots } from '../src/realm/world/sites';
import { Nav, Solids } from '../src/realm/world/solids';
import { UMBRAL, umbral } from '../src/realm/world/umbral';

type V3 = [number, number, number]; type P2 = [number, number];
/** What a builder has drawn so far. */
interface Drawn { p: Float64Array; n: Float32Array; l: Uint8Array; i: Uint32Array }
vi.setConfig({ testTimeout: 90_000 });
const drawn = (b: Builder): Drawn => { const o = b as unknown as { [K in keyof Drawn]: { all: Drawn[K] } }; return { p: o.p.all, n: o.n.all, l: o.l.all, i: o.i.all }; }, len = Math.hypot;
let W: World, G: Ground, S: Solids; const plans: Plan[] = [], yard: Perch[] = [], zones: Array<{ p: (typeof PLACES)[number]; y: number; spots: { chief: P2 } }> = [], looked = new Map<Plan, { T: Float32Array; at: (x: number, z: number) => number[] }>(), wrong: string[] = []; let faces = 0, back = 0;

/** Faces are drawn from the side their normal points to: whoever looks from there has to see them. */
function check(b: Builder, name: string) {
  const { p, n, i } = drawn(b); faces += i.length / 3; let bad = 0; for (let k = 0; k < i.length; k += 3) {
    const [A, B, C] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3], ex = p[B] - p[A], ey = p[B + 1] - p[A + 1], ez = p[B + 2] - p[A + 2], gx = p[C] - p[A], gy = p[C + 1] - p[A + 1], gz = p[C + 2] - p[A + 2], x = ey * gz - ez * gy, y = ez * gx - ex * gz, z = ex * gy - ey * gx, l = len(x, y, z); if (l < 1e-6) continue;
    let nx = 0, ny = 0, nz = 0; for (const q of [i[k] * NW, i[k + 1] * NW, i[k + 2] * NW]) { nx += n[q]; ny += n[q + 1]; nz += n[q + 2]; } if ((x * nx + y * ny + z * nz) / (l * (len(nx, ny, nz) || 1)) > -0.05) continue;
    let twin = false; for (let q = Math.max(0, k - 12); q <= k + 12 && !twin; q += 3) twin = q !== k && q < i.length && (i[q] === i[k] || i[q] === i[k + 1] || i[q] === i[k + 2]) && i[q] + i[q + 1] + i[q + 2] === i[k] + i[k + 1] + i[k + 2]; if (!twin) bad++;
  } back += bad; if (bad > 6) wrong.push(`${name}: ${bad}`);
}
let NW = 3;
/** Triangles near a building, by square metre. */
function near(p: Plan, from: Drawn[]) {
  const T: number[] = [], R = Math.max(p.hw, p.hd || p.hw) + 4, cells = new Map<number, number[]>(); for (const { p: q, i, l } of from) for (let k = 0; k < i.length; k += 3) {
    const a = i[k] * 3, L = l[i[k] * 4]; if (Math.abs(q[a] - p.x) > R || Math.abs(q[a + 2] - p.z) > R || L === M.banner || L === M.glow || L === M.leaf || (p.open && L === M.cloth)) continue; const n = T.length / 9; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let c = 0; c < 3; c++) { const b = i[k + c] * 3; T.push(q[b], q[b + 1], q[b + 2]); x0 = Math.min(x0, q[b]); x1 = Math.max(x1, q[b]); z0 = Math.min(z0, q[b + 2]); z1 = Math.max(z1, q[b + 2]); }
    for (let u = Math.floor(x0 - 0.3); u <= x1 + 0.3; u++) for (let v = Math.floor(z0 - 0.3); v <= z1 + 0.3; v++) { const key = u * 8192 + v, c = cells.get(key); if (c) c.push(n); else cells.set(key, [n]); }
  } return { T: new Float32Array(T), at: (x: number, z: number) => cells.get(Math.floor(x) * 8192 + Math.floor(z)) ?? [] };
}

beforeAll(() => {
  W = generate(() => {}); G = new Ground(W); S = new Solids(G); let n = 0;
  for (const p of PLACES) {
    const y = W.levels[p.id], s: Spots = { chests: [], posts: [], plots: [], chief: [0, 0] }, b = new Builder(S, p.x, y, p.z, p.yaw, ++n, n); SITE[p.kind](b, s); const d = new Builder(S, p.x, y, p.z, p.yaw, n, n + 60); dress(d, p.kind, s); NW = drawn(b).n.length / (drawn(b).p.length / 3); check(b, p.id); check(d, `${p.id}, enseres`); yard.push(...b.perches, ...d.perches);
    for (const q of b.rooms) {
      q.zone = p.id; const f = new Builder(S, q.x, q.y, q.z, q.yaw, q.group, q.seed); f.inner = true; f.plan = q; hurry(q.furnish(f, q)); q.made = true; check(f, q.name); if (plans.length % 7 === 1 || q.name === 'Casa del concejo' || q.name === 'Oratorio') looked.set(q, near(q, [drawn(b), drawn(f)])); plans.push(q);
    } const c = Math.cos(p.yaw), q = Math.sin(p.yaw); zones.push({ p, y, spots: { chief: [p.x + s.chief[0] * c + s.chief[1] * q, p.z - s.chief[0] * q + s.chief[1] * c] } });
  }
  { const b = new Builder(S, BRIDGE.x, 0, BRIDGE.z, 0, ++n, n); bridge(b, BRIDGE.half, BRIDGE.width, BRIDGE.deck); check(b, 'puente'); }
  const dig = (Rooms.prototype as unknown as { dig: (p: Plan) => void }).dig; for (const p of plans) dig.call({ g: { ground: G, engine: { view: {} } } }, p);
}, 240_000);

describe('las mallas', () => {
  it('cada cara mira hacia donde dice su normal', () => { expect(faces).toBeGreaterThan(1e6); expect(wrong).toEqual([]); expect(back / faces).toBeLessThan(1e-5); });
  it('las piezas de los focos están cerradas y ninguna está del revés', () => {
    for (const id of Object.keys(SHAPES) as Array<keyof typeof SHAPES>) {
      const k = new Kit(); SHAPES[id].build(k); const tri = (k as unknown as { tri: Array<{ p: number[][]; k: number }> }).tri, ids = new Map<string, number>(), up: number[] = [], find = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
      const at = (v: number[], part: number) => { const s = `${v.map((q) => Math.round(q * 2e5)).join()}|${part}`; let i = ids.get(s); if (i === undefined) { i = up.length; ids.set(s, i); up.push(i); } return i; }, T = tri.map((t) => t.p.map((v) => at(v, t.k))); for (const [a, b, c] of T) { up[find(a)] = find(b); up[find(b)] = find(c); }
      const vol = new Map<number, number>(); tri.forEach((t, i) => { const [p, q, r] = t.p, o = find(T[i][0]); vol.set(o, (vol.get(o) ?? 0) + (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6); }); expect(tri.length, id).toBeGreaterThan(9000); expect([...vol.values()].filter((v) => v < -1e-12).length, id).toBe(0);
    }
  });
});

describe('andar por la isla', () => {
  /** One body on foot along a line of points, as the game moves it. */
  const walk = (way: readonly V3[], off: number, v = 2.4, r = 0.34, tall = 1.62) => {
    const p = { x: way[0][0], z: way[0][2] }; let y = S.stand(p.x, p.z, r, way[0][1] + 0.1), t = 0, still = 0; for (let k = 1; k < way.length; k++) {
      const [ax, , az] = way[k - 1], [bx, , bz] = way[k], L = len(bx - ax, bz - az) || 1, gx = bx + ((bz - az) / L) * off, gz = bz - ((bx - ax) / L) * off;
      for (;;) { const dx = gx - p.x, dz = gz - p.z, d = len(dx, dz); if (d < 0.12) break; const s = Math.min(d, v / 60), ox = p.x, oz = p.z; S.walk(p, (dx / d) * s, (dz / d) * s, r, y, tall, true); y = S.stand(p.x, p.z, r, y); t += 1 / 60; still = len(p.x - ox, p.z - oz) < s * 0.15 ? still + 1 : 0; if (still > 40 || t > 40) return { y, ok: false, x: p.x, z: p.z }; }
    } return { y, ok: true, x: p.x, z: p.z };
  };
  it('todas las escaleras se suben y se bajan, por el centro y arrimado a los lados', () => {
    const bad: string[] = []; let n = 0; for (const p of plans) p.storeys.forEach((s, f) => { if (!s.up) return; const up = s.up as V3[], down = [...up].reverse(), top = p.storeys[f + 1]?.y ?? up[up.length - 1][1]; for (const off of [0, 0.14, -0.14]) { n++; const a = walk(up, off), b = walk(down, off); if (!a.ok || Math.abs(a.y - top) > 0.2) bad.push(`${p.zone} · ${p.name}: sube ${off} y se queda a ${(a.y - s.y).toFixed(2)} de ${(top - s.y).toFixed(2)} m`); if (!b.ok || Math.abs(b.y - s.y) > 0.4) bad.push(`${p.zone} · ${p.name}: baja ${off} y se queda a ${(b.y - s.y).toFixed(2)} m`); } });
    expect(n).toBeGreaterThan(50); expect(bad).toEqual([]);
  });
  it('se pisa el mismo suelo que se dibuja', () => { // two flat triangles to a square, split from the corner of least x and z to the opposite one
    const h = W.height, bad: string[] = [];
    for (let n = 0; n < 4000; n++) {
      const i = 200 + ((n * 7919) % 1600), j = 200 + ((n * 104729) % 1600), k = j * RES + i, a = h[k], b = h[k + 1], c = h[k + RES], d = h[k + RES + 1];
      for (const [u, v, y] of [[0.5, 0.5, (a + d) / 2], [0.5, 0, (a + b) / 2], [0, 0.5, (a + c) / 2], [0.75, 0.25, (a + 2 * b + d) / 4], [0.25, 0.75, (a + 2 * c + d) / 4]]) if (Math.abs(G.y((i + u) * CELL - HALF, (j + v) * CELL - HALF) - y) > 1e-3) bad.push(`${i} ${j} ${u} ${v}`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('el terreno nunca asoma por un suelo', () => { const bad: string[] = []; for (const p of plans) { const H = p.hd || p.hw, s = p.storeys[0]; for (let u = -p.hw; u <= p.hw; u += 0.5) for (let v = -H; v <= H; v += 0.5) { const x = p.x + u * p.c + v * p.s, z = p.z - u * p.s + v * p.c; if (p.depth(x, z) > 0.35 && G.y(x, z) > s.y + 0.02) bad.push(`${p.zone} · ${p.name}: ${(G.y(x, z) - s.y).toFixed(2)} m en ${u.toFixed(1)}, ${v.toFixed(1)}`); } } expect(bad).toEqual([]); });
  it('del camino al puente se pasa sin escalón y se cruza entero', () => { for (const z of [-1.4, 0, 1.4]) { const e = BRIDGE.half + 9, a = walk([[BRIDGE.x - e, G.y(BRIDGE.x - e, BRIDGE.z + z), BRIDGE.z + z], [BRIDGE.x, BRIDGE.deck, BRIDGE.z + z], [BRIDGE.x + e, 0, BRIDGE.z + z]], 0, 3.4, 0.36, 1.8); expect(a.ok, `z ${z}`).toBe(true); expect(Math.abs(a.y - G.y(a.x, a.z)), `z ${z}`).toBeLessThan(0.3); } for (const s of [-1, 1]) for (const z of [-1.5, 0, 1.5]) { let y = S.floor(BRIDGE.x + s * (BRIDGE.half - 1), BRIDGE.z + z, BRIDGE.deck + 0.2); for (let d = -1; d < 9; d += 0.2) { const f = S.floor(BRIDGE.x + s * (BRIDGE.half + d), BRIDGE.z + z, y + 0.3); expect(Math.abs(f - y), `a ${d.toFixed(1)} m`).toBeLessThan(0.2); y = f; } } });
  it('las rocas se apoyan en el suelo y ninguna se mete en otra', () => {
    const B = W.rocks, n = B.length / 4, bad: string[] = []; expect(n).toBeGreaterThan(900); for (let i = 0; i < n; i++) {
      const x = B[i * 4], z = B[i * 4 + 1], q = B[i * 4 + 2], y = G.y(x, z); let hang = 0; for (let k = 0; k < 8; k++) hang += +(G.y(x + Math.sin((k * Math.PI) / 4) * q * 0.8, z + Math.cos((k * Math.PI) / 4) * q * 0.8) < y - q * 0.95); if (q > 0.6 && hang > 3) bad.push(`en el aire ${x.toFixed(0)}, ${z.toFixed(0)} (${q.toFixed(1)} m)`);
      for (let j = i + 1; j < n; j++) { const d = len(B[j * 4] - x, B[j * 4 + 1] - z); if (d < Math.max(q, B[j * 4 + 2]) * 0.55 && Math.min(q, B[j * 4 + 2]) > 0.6) bad.push(`una dentro de otra ${x.toFixed(0)}, ${z.toFixed(0)}`); }
    } expect(bad.length / n, bad.join('; ')).toBeLessThan(0.002);
  });
});

describe('lo que se ve es lo que hay', () => {
  /** Distance on the plan from a point to the part of a triangle between two heights. */
  const gap = (T: Float32Array, k: number, x: number, z: number, lo: number, hi: number) => {
    let P = [...T.subarray(k * 9, k * 9 + 9)], Q: number[] = []; for (const [h, s] of [[lo, 1], [hi, -1]]) { Q = []; const m = P.length / 3; for (let a = 0; a < m; a++) { const i = a * 3, j = ((a + 1) % m) * 3, u = (P[i + 1] - h) * s, v = (P[j + 1] - h) * s; if (u >= 0) Q.push(P[i], P[i + 1], P[i + 2]); if (u * v < 0) { const f = u / (u - v); Q.push(P[i] + (P[j] - P[i]) * f, h, P[i + 2] + (P[j + 2] - P[i + 2]) * f); } } P = Q; if (!P.length) return 9; }
    let d = 9, pos = 0, neg = 0; const m = P.length / 3; for (let a = 0; a < m; a++) { const i = a * 3, j = ((a + 1) % m) * 3, ax = P[i] - x, az = P[i + 2] - z, ex = P[j] - P[i], ez = P[j + 2] - P[i + 2], l = ex * ex + ez * ez, f = l > 1e-12 ? Math.max(0, Math.min(1, -(ax * ex + az * ez) / l)) : 0; d = Math.min(d, len(ax + ex * f, az + ez * f)); const c = ez * ax - ex * az; if (c > 1e-9) pos++; else if (c < -1e-9) neg++; } return m > 2 && (!pos || !neg) && pos + neg > 0 ? 0 : d;
  };
  it('donde cabe el cuerpo no lo atraviesa nada', () => {
    let all = 0, bad = 0; const who = new Map<string, number>(); for (const [p, { T, at }] of looked) { const H = p.hd || p.hw; for (const s of p.storeys) for (let u = -p.hw; u <= p.hw; u += 0.31) for (let v = -H; v <= H; v += 0.31) { const x = p.x + u * p.c + v * p.s, z = p.z - u * p.s + v * p.c; if (p.depth(x, z) < 0.3) continue; const y = S.floor(x, z, s.y + 0.25, 0.3); if (Math.abs(y - s.y) > 0.35 || S.blocked(x, z, 0.36, y, 1.8)) continue; all++; for (const k of at(x, z)) if (gap(T, k, x, z, y + 0.4, y + 1.72) < 0.2) { bad++; who.set(p.name, (who.get(p.name) ?? 0) + 1); break; } } }
    expect(all).toBeGreaterThan(1500); expect(bad / all, JSON.stringify([...who])).toBeLessThan(0.002);
  });
  it('la cámara no se mete en los muros ni corta los muebles', () => {
    const seg = (T: Float32Array, k: number, a: V3, b: V3) => { const t = k * 9, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], ux = T[t + 3] - T[t], uy = T[t + 4] - T[t + 1], uz = T[t + 5] - T[t + 2], vx = T[t + 6] - T[t], vy = T[t + 7] - T[t + 1], vz = T[t + 8] - T[t + 2], px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-12) return false; const i = 1 / det, sx = a[0] - T[t], sy = a[1] - T[t + 1], sz = a[2] - T[t + 2], u = (sx * px + sy * py + sz * pz) * i; if (u < 0 || u > 1) return false; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, w = (dx * qx + dy * qy + dz * qz) * i; if (w < 0 || u + w > 1) return false; const h = (vx * qx + vy * qy + vz * qz) * i; return h >= 0 && h <= 1; };
    let all = 0, bad = 0; const near0 = 0.1, FOV = 62, A = 16 / 9, r = corner(near0, FOV, A) + 0.035; for (const [p, { T, at }] of looked) { const H = p.hd || p.hw; for (const s of p.storeys) for (let u = -p.hw; u <= p.hw; u += 1.4) for (let v = -H; v <= H; v += 1.4) { const x = p.x + u * p.c + v * p.s, z = p.z - u * p.s + v * p.c; if (p.depth(x, z) < 0.3) continue; const y = S.stand(x, z, 0.34, s.y); if (Math.abs(y - s.y) > 0.35 || S.blocked(x, z, 0.34, y, 1.62)) continue;
      for (let a = 0; a < 8; a++) for (const pitch of [-0.35, 0.1, 0.6]) { const yaw = (a / 8) * 6.2832 + 0.2, cp = Math.cos(pitch), f: V3 = [Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp], rx = -Math.cos(yaw), rz = Math.sin(yaw), eye = y + 1.66, far = 2.35, wide = Math.max(-0.1, S.ray(x, eye, z, rx, 0, rz, 0.88, false) - 0.36), side = perch(S, x, eye + 0.06, z, -f[0], -f[1], -f[2], rx, rz, wide, far), ox = x + rx * side, oz = z + rz * side, b = room(S, ox, eye + 0.06, oz, -f[0], -f[1], -f[2], far), g = side * (1 - Math.min(1, b / 0.95)), q = { x: ox - rx * g - f[0] * b, y: eye + 0.06 - f[1] * b, z: oz - rz * g - f[2] * b }; free(S, q, x, y + 1.6, z, r);
        const L: V3 = [q.x, q.y, q.z], t = Math.tan((FOV * Math.PI) / 360), hh = near0 * t, ww = hh * A, U: V3 = [-rz * f[1], rz * f[0] - rx * f[2], rx * f[1]], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, n]) => [L[0] + f[0] * near0 + rx * m * ww + U[0] * n * hh, L[1] + f[1] * near0 + U[1] * n * hh, L[2] + f[2] * near0 + rz * m * ww + U[2] * n * hh] as V3); all++; let cut = false; for (const k of at(L[0], L[2])) { for (let i = 0; i < 4 && !cut; i++) cut = seg(T, k, L, c[i]) || seg(T, k, c[i], c[(i + 1) % 4]); if (cut) break; } if (cut) bad++; } } }
    expect(all).toBeGreaterThan(1000); expect(bad / all).toBeLessThan(0.008);
  });
});

describe('el bosque', () => {
  it('los troncos paran lo mismo aunque solo se levanten donde alguien se acerca', () => {
    const src = W.trees, n = src.length / 4, trees = new Float32Array(n * 5), grid = new Map<number, number[]>(), told = new Uint8Array(n); expect(n).toBeGreaterThan(5000);
    for (let i = 0; i < n; i++) { const x = src[i * 4], z = src[i * 4 + 1], c = (Math.floor((x + HALF) / 32) << 8) | Math.floor((z + HALF) / 32), a = grid.get(c); trees.set([x, G.y(x, z) - 0.05, z, src[i * 4 + 2], src[i * 4 + 3]], i * 5); if (a) a.push(i); else grid.set(c, [i]); }
    const tell = (to: Solids) => (a: number, b: number) => Forest.prototype.trunks.call({ trees, grid, told } as never, a, b, (x, y, z, h, r) => { to.add({ x, z, hw: r, hd: 0, c: 1, s: 0, y0: y - 1, y1: y + h * 0.85, round: true, group: 901, thin: true }); });
    const all = new Solids(G), some = new Solids(G); for (let a = 0; a < 96; a++) for (let b = 0; b < 96; b++) tell(all)(a, b); expect(told.every((t) => t === 1)).toBe(true); told.fill(0); let calls = 0; const put = tell(some); some.plant((a, b) => { calls++; put(a, b); });
    let hits = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; for (let k = 0; k < 2500; k++) {
      const o = Math.floor(rnd() * n) * 5, x = trees[o] + (rnd() - 0.5) * 5, z = trees[o + 2] + (rnd() - 0.5) * 5, y = G.y(x, z), a = rnd() * 6.283, p = { x, z }, q = { x, z }, X = Math.sin(a), Z = Math.cos(a);
      const h = some.walk(p, X * 3, Z * 3, 0.35, y, 1.7); expect(h).toBe(all.walk(q, X * 3, Z * 3, 0.35, y, 1.7)); expect(p.x).toBeCloseTo(q.x, 6); expect(p.z).toBeCloseTo(q.z, 6); if (h) hits++;
      expect(some.ray(x, y + 1.5, z, X, 0, Z, 60, false)).toBeCloseTo(all.ray(x, y + 1.5, z, X, 0, Z, 60, false), 5);
    }
    expect(hits).toBeGreaterThan(200); expect(calls).toBeLessThanOrEqual(96 * 96); for (const [x, z] of [[1535.9, 0], [-1536, -1536], [1600, 1600], [-1700, 12]]) expect(() => some.ray(x, 50, z, 1, 0, 0, 90, false)).not.toThrow();
  });
});

describe('las escenas', () => {
  it('a cada sitio al que van se llega andando y con sitio para dos', () => {
    const war = { zones, zone: (id: string) => zones.find((z) => z.p.id === id)!, graph: new Map(), link: (War.prototype as unknown as { link: (a: string, b: string, p: P2[]) => void }).link, route: War.prototype.route }; for (const r of W.roads) { const pts: P2[] = []; for (let i = 0; i < r.pts.length; i += 2) pts.push([r.pts[i], r.pts[i + 1]]); war.link(r.from, r.to, pts); } war.link('bridgeW', 'bridgeE', [[BRIDGE.x - BRIDGE.half, BRIDGE.z], [BRIDGE.x + BRIDGE.half, BRIDGE.z]]);
    const view = { add() {}, own() {}, spread() {}, buildings() {}, mesh() {}, cast() {}, uncast() {}, stand() {}, raise() {}, root() {}, lone() {}, blocks: [], scene: { add() {}, remove() {}, children: [] } }, arena = umbral(view as never, S), on = (x: number, z: number) => Math.abs(x - BRIDGE.x) < BRIDGE.half + 2 && Math.abs(z - BRIDGE.z) < BRIDGE.width / 2 - 0.5, nav = new Nav(S, (x, z) => arena.deck(x, z) ?? (on(x, z) ? BRIDGE.deck : null));
    const K = new Marks({ war, rooms: { yard }, solids: S, ground: G, nav, hero: {}, engine: { sky: { hour: 22 } }, hud: { fade() {} }, pass() {}, rift: { deck: (x: number, z: number) => arena.deck(x, z) } } as never), foot = (x: number, z: number, y: number, r: number) => { const f = S.floor(x, z, y, 0.3); return f < -0.7 || f < y - 1.1 || S.blocked(x, z, r, f, 1.75, 0.3) ? null : f; }, by = (id: string, x: number, z: number): P2 => { const c = war.zone(id).spots.chief; return [c[0] + x, c[1] + z]; };
    const watch = war.zone('watch').p, pass = (war.route as (a: string, b: string) => P2[]).call(war, 'shrine', 'watch').reverse().find((q) => len(q[0] - watch.x, q[1] - watch.z) > watch.r + 32)!, FROM: Record<string, P2> = { fire: [33.4, 904.4], targets: [40, 903.6], road: [36, 892], bench: by('aliso', 3, 3), altar: K.at('shrine', 3.4, 8.2) as P2, stone: K.at('shrine', 3.4, 8.2) as P2, pit: by('mine', 2, 3), quay: by('port', 4, 2), gate: by('aliso', 5.2, 4), hearth: by('aliso', 3, 2), view: pass, brink: [UMBRAL.x + 2, UMBRAL.z + 4] };
    const goes = new Set<string>(), look = (l: Line[]) => { for (const o of l) { const go = (o as { go?: string }).go; if (go) goes.add(go); for (const p of o.pick ?? []) if (p.then) look(p.then); } }; for (const l of Object.values(SCENES)) look(l as Line[]); expect([...goes].filter((g) => !FROM[g])).toEqual([]); expect(goes.size).toBeGreaterThan(9);
    for (const name of goes) { const from = FROM[name], m = K.mark(name as never, from as never) as unknown as { x: number; z: number; way?: P2[]; seats?: Array<{ y: number }> } | null; expect(m, name).not.toBeNull(); const way = m!.way ?? nav.path(from[0], from[1], m!.x, m!.z, 9000) ?? [], y0 = name === 'brink' ? UMBRAL.y : (foot(from[0], from[1], G.y(from[0], from[1]) + 1, 0.3) ?? G.y(from[0], from[1])), T = new Track([from, ...way, [m!.x, m!.z]] as never, y0, foot) as unknown as { xs: number[]; zs: number[] }; let y = y0, stuck = 0; for (let i = 0; i < T.xs.length; i++) { const f = foot(T.xs[i], T.zs[i], y, 0.3); if (f === null) stuck++; else y = f; } expect(stuck / T.xs.length, name).toBeLessThan(0.06); expect(len(T.xs[T.xs.length - 1] - m!.x, T.zs[T.zs.length - 1] - m!.z), name).toBeLessThan(1.5); if (m!.seats) for (const q of m!.seats) expect(Number.isFinite(q.y), name).toBe(true); }
  });
  it('los niños llevan cuerpo y ropa de niño', () => { for (const o of [...KIDS, PEOPLE.ena, PEOPLE.tello] as Array<{ parts?: string[]; body?: string }>) { const l = JSON.stringify(o); expect(l, l).toMatch(/\^/); expect(l).not.toMatch(/~|"(robe|tunic|dress|villager|soldier)"/); } });
  it('quien cambia de sitio de golpe se levanta antes del asiento', () => {
    const q = { x: 5, y: 1, z: 5, yaw: 0, who: null as unknown, k: 'seat' }, h = Object.create(Hero.prototype) as Hero & Record<string, unknown>; let reset = 0; Object.assign(h, { riding: false, seat: q, sat: 1, up: false, stood: { x: 5, y: 0.5, z: 5.5, yaw: 0 }, g: { solids: { floor: () => 0.56, blocked: () => false } }, agile: { reset: () => reset++ } }); q.who = h; h.place(-40, 7, 12, 1.5);
    expect([h.x, h.y, h.z, h.yaw]).toEqual([-40, 7, 12, 1.5]); expect(q.who).toBeNull(); expect(h.settled).toBe(0); expect(reset).toBe(1);
  });
});

describe('el código', () => {
  const root = fileURLToPath(new URL('../src/realm', import.meta.url)), files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []; });
  it('ningún comentario deja fuera el resto de su línea', () => {
    const bad: string[] = []; for (const f of files(root)) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { for (const m of l.matchAll(/(?<!:)\/\/(?!\/)/g)) { const a = l.slice(0, m.index), z = l.slice(m.index + 2); if (!a.trim() || ["'", '`', '"'].some((q) => a.split(q).length % 2 === 0)) continue; if (/;\s*\S+.*[;})]\s*$|=>|\bconst |\bfor \(|\) \{/.test(z)) bad.push(`${f.slice(root.length + 1)}:${i + 1}`); } }); expect(bad).toEqual([]);
  });
  it('los números enteros de los edificios se leen como enteros en el sombreador', () => { const s = readFileSync(join(root, 'gfx/build.ts'), 'utf8'); expect(s).toMatch(/floor\(aLay\*255\.\+\.5\)/); expect(s.match(/aLay\.[xy]/g) ?? []).toEqual([]); });
});
