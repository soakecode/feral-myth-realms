import type { Ground } from './ground.js';

/** Upright box (or drum when `round`) that bodies, arrows and the camera collide with. */
export interface Solid { x: number; z: number; hw: number; hd: number; c: number; s: number; y0: number; y1: number; round: boolean; group: number; thin: boolean }
const G = 8, key = (i: number, j: number) => (i + 512) * 2048 + j + 512;

export class Solids {
  private readonly cells = new Map<number, Solid[]>();
  constructor(readonly ground: Ground) {}

  add(s: Solid) {
    const ex = s.round ? s.hw : Math.abs(s.hw * s.c) + Math.abs(s.hd * s.s), ez = s.round ? s.hw : Math.abs(s.hw * s.s) + Math.abs(s.hd * s.c);
    for (let i = Math.floor((s.x - ex) / G); i <= Math.floor((s.x + ex) / G); i++) for (let j = Math.floor((s.z - ez) / G); j <= Math.floor((s.z + ez) / G); j++) {
      const k = key(i, j), a = this.cells.get(k); if (a) a.push(s); else this.cells.set(k, [s]);
    }
  }
  removeGroup(g: number) { for (const [k, a] of this.cells) { const b = a.filter((s) => s.group !== g); if (b.length !== a.length) this.cells.set(k, b); } }
  private at(x: number, z: number) { return this.cells.get(key(Math.floor(x / G), Math.floor(z / G))); }

  /** Highest surface a foot at `feet` can rest on, allowing a step up. */
  floor(x: number, z: number, feet: number, step = 0.55): number {
    let y = this.ground.y(x, z);
    const a = this.at(x, z);
    if (a) for (const s of a) {
      if (s.y1 <= y || s.y1 > feet + step || s.thin) continue;
      const dx = x - s.x, dz = z - s.z;
      if (s.round ? dx * dx + dz * dz < s.hw * s.hw : Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) y = s.y1;
    }
    return y;
  }

  /** Lowest ceiling above a height. */
  roof(x: number, z: number, from: number): number {
    let y = 1e9; const a = this.at(x, z);
    if (a) for (const s of a) { if (s.y0 < from || s.y0 >= y || s.thin) continue; const dx = x - s.x, dz = z - s.z; if (s.round ? dx * dx + dz * dz < s.hw * s.hw : Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) y = s.y0; }
    return y;
  }

  /** Slides a body of radius `r` out of walls. Returns true when something was touched. */
  push(p: { x: number; z: number }, r: number, feet: number, tall: number, step = 0.55): boolean {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (let i = Math.floor((p.x - r) / G); i <= Math.floor((p.x + r) / G); i++) for (let j = Math.floor((p.z - r) / G); j <= Math.floor((p.z + r) / G); j++) {
        const a = this.cells.get(key(i, j)); if (!a) continue;
        for (const s of a) {
          if (s.y1 <= feet + step || s.y0 >= feet + tall) continue;
          const dx = p.x - s.x, dz = p.z - s.z;
          if (s.round) { const d = Math.hypot(dx, dz), m = s.hw + r; if (d < m) { const k = d > 1e-4 ? m / d : 1; p.x = s.x + (d > 1e-4 ? dx * k : m); p.z = s.z + dz * k; hit = moved = true; } continue; }
          const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, qx = Math.max(-s.hw, Math.min(s.hw, lx)), qz = Math.max(-s.hd, Math.min(s.hd, lz));
          let ex = lx - qx, ez = lz - qz; const d = Math.hypot(ex, ez);
          if (d >= r) continue;
          if (d > 1e-5) { const k = (r - d) / d; ex *= k; ez *= k; }
          else { const ox = s.hw - Math.abs(lx), oz = s.hd - Math.abs(lz); if (ox < oz) { ex = (ox + r) * (lx < 0 ? -1 : 1); ez = 0; } else { ez = (oz + r) * (lz < 0 ? -1 : 1); ex = 0; } }
          p.x += ex * s.c + ez * s.s; p.z += -ex * s.s + ez * s.c; hit = moved = true;
        }
      }
      if (!moved) break;
    }
    return hit;
  }
  /** Upright face within `reach` of a body, for running along it or kicking off: normal and gap. */
  wall(x: number, z: number, reach: number, feet: number, tall: number): { nx: number; nz: number; d: number; top: number } | null {
    let best: { nx: number; nz: number; d: number; top: number } | null = null;
    for (let i = Math.floor((x - reach) / G); i <= Math.floor((x + reach) / G); i++) for (let j = Math.floor((z - reach) / G); j <= Math.floor((z + reach) / G); j++) for (const s of this.cells.get(key(i, j)) ?? []) {
      if (s.y1 < feet + tall || s.y0 > feet + 0.6 || (s.round && s.hw < 0.8)) continue; const dx = x - s.x, dz = z - s.z;
      if (s.round) { const d = Math.hypot(dx, dz) - s.hw; if (d < reach && d > -0.2 && (!best || d < best.d)) best = { nx: dx / (d + s.hw), nz: dz / (d + s.hw), d, top: s.y1 }; continue; }
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, ox = Math.abs(lx) - s.hw, oz = Math.abs(lz) - s.hd; let ex = 0, ez = 0, d: number;
      if (ox > oz) { if (oz > 0 || s.hd < 0.9) continue; d = ox; ex = Math.sign(lx); } else { if (ox > 0 || s.hw < 0.9) continue; d = oz; ez = Math.sign(lz); } if (d > reach || d < -0.2 || (best && d >= best.d)) continue;
      best = { nx: ex * s.c + ez * s.s, nz: -ex * s.s + ez * s.c, d, top: s.y1 };
    }
    return best;
  }
  /** Outward normal of the surface a ray has just met at this point. */
  face(x: number, y: number, z: number): [number, number, number] {
    let b: [number, number, number] | null = null, e = 0.14;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of this.at(x + i * 0.2, z + j * 0.2) ?? []) {
      const dx = x - s.x, dz = z - s.z, up = Math.abs(y - s.y1), dn = Math.abs(y - s.y0), lx = s.round ? 0 : dx * s.c - dz * s.s, lz = s.round ? 0 : dx * s.s + dz * s.c; if (y > s.y1 + 0.14 || y < s.y0 - 0.14) continue;
      const side = s.round ? Math.abs(Math.hypot(dx, dz) - s.hw * 0.95) : Math.min(Math.abs(Math.abs(lx) - s.hw), Math.abs(Math.abs(lz) - s.hd)), inside = s.round ? Math.hypot(dx, dz) < s.hw + 0.14 : Math.abs(lx) < s.hw + 0.14 && Math.abs(lz) < s.hd + 0.14; if (!inside) continue;
      if (up < e && up <= side) { e = up; b = [0, 1, 0]; } else if (dn < e && dn <= side) { e = dn; b = [0, -1, 0]; } else if (side < e) { e = side; if (s.round) { const l = Math.hypot(dx, dz) || 1; b = [dx / l, 0, dz / l]; } else if (Math.abs(Math.abs(lx) - s.hw) < Math.abs(Math.abs(lz) - s.hd)) { const q = Math.sign(lx); b = [q * s.c, 0, -q * s.s]; } else { const q = Math.sign(lz); b = [q * s.s, 0, q * s.c]; } }
    }
    if (b) return b; const g = this.ground.gradient(x, z), l = Math.hypot(g[0], 1, g[1]); return [-g[0] / l, 1 / l, -g[1] / l];
  }
  blocked(x: number, z: number, r: number, feet: number, tall: number) { const p = { x, z }; return this.push(p, r, feet, tall); }

  /** Distance travelled before ground or masonry is met, or `max`. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, land = true): number {
    let best = max;
    const seen = new Set<Solid>();
    for (let t = 0; t <= max + 4; t += 4) {
      const x = ox + dx * t, z = oz + dz * t;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const a = this.at(x + i * 5, z + j * 5); if (!a) continue;
        for (const s of a) {
          if (seen.has(s)) continue; seen.add(s);
          const rx = ox - s.x, rz = oz - s.z, c = s.round ? 1 : s.c, n = s.round ? 0 : s.s, hw = s.round ? s.hw * 0.9 : s.hw, hd = s.round ? s.hw * 0.9 : s.hd;
          const p = [rx * c - rz * n, oy, rx * n + rz * c], d = [dx * c - dz * n, dy, dx * n + dz * c], lo = [-hw, s.y0, -hd], hi = [hw, s.y1, hd];
          let a0 = 0, a1 = best, ok = true;
          for (let k = 0; k < 3 && ok; k++) {
            if (Math.abs(d[k]) < 1e-6) { ok = p[k] > lo[k] && p[k] < hi[k]; continue; }
            let u = (lo[k] - p[k]) / d[k], v = (hi[k] - p[k]) / d[k]; if (u > v) [u, v] = [v, u];
            a0 = Math.max(a0, u); a1 = Math.min(a1, v); ok = a0 <= a1;
          }
          if (ok && a0 < best) best = a0;
        }
      }
      if (t > best) break;
    }
    if (land) for (let t = 0.5, p = 0; t < best; p = t, t += t < 12 ? 0.5 : 2) if (oy + dy * t < this.ground.y(ox + dx * t, oz + dz * t)) { let a = p, b = t; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (oy + dy * m < this.ground.y(ox + dx * m, oz + dz * m)) b = m; else a = m; } best = Math.min(best, a); break; }
    return best;
  }
}

/** Walking routes over 2 m cells, evaluated only where someone needs to go. */
export class Nav {
  private readonly S = 1536;
  private readonly cost = new Uint8Array(1536 * 1536);
  constructor(private readonly solids: Solids, private readonly deck: (x: number, z: number) => number | null) {}
  /** Forget cells after a wall or building changes. */
  refresh(x: number, z: number, r: number) { for (let j = this.c(z - r); j <= this.c(z + r); j++) for (let i = this.c(x - r); i <= this.c(x + r); i++) this.cost[j * this.S + i] = 0; }
  private c(v: number) { return Math.max(1, Math.min(this.S - 2, Math.floor((v + 1536) / 2))); }
  private cell(i: number, j: number): number {
    const k = j * this.S + i; let v = this.cost[k];
    if (!v) {
      const x = i * 2 - 1535, z = j * 2 - 1535, g = this.solids.ground, up = g.up(x, z), y = g.y(x, z);
      const d = this.deck(x, z);
      if (d !== null) v = d > 50 && this.solids.blocked(x, z, 0.5, d, 1.7) ? 255 : 10;
      else if (y < -0.7 || up < 0.7 || this.solids.blocked(x, z, 0.45, y, 1.7)) v = 255;
      else v = 10 + Math.round((1 - up) * 90) + (y < 0.1 ? 14 : 0) - (g.road(x, z) > 0.4 ? 2 : 0) + (this.solids.blocked(x, z, 1.3, y, 1.7) ? 8 : 0);
      this.cost[k] = v;
    }
    return v;
  }
  open(x: number, z: number) { return this.cell(this.c(x), this.c(z)) < 255; }
  /** Waypoints from a to b, or null when unreachable within the budget. */
  path(ax: number, az: number, bx: number, bz: number, budget = 5000): Array<[number, number]> | null {
    const S = this.S, s = this.c(az) * S + this.c(ax); let ei = this.c(bx), ej = this.c(bz);
    if (this.cell(ei, ej) === 255) { let f = false; for (let r = 1; r < 6 && !f; r++) for (let a = 0; a < 12 && !f; a++) { const i = ei + Math.round(Math.cos(a / 1.91) * r), j = ej + Math.round(Math.sin(a / 1.91) * r); if (this.cell(i, j) < 255) { ei = i; ej = j; f = true; } } if (!f) return null; }
    const e = ej * S + ei, g = new Map<number, number>([[s, 0]]), from = new Map<number, number>(), heap: Array<[number, number]> = [[0, s]], done = new Set<number>();
    const h = (k: number) => { const dx = Math.abs((k % S) - ei), dz = Math.abs(((k / S) | 0) - ej); return (Math.max(dx, dz) + 0.41 * Math.min(dx, dz)) * 9; };
    let best = s, bh = h(s);
    while (heap.length && budget-- > 0) {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      const k = top[1]; if (done.has(k)) continue; done.add(k);
      if (k === e) { best = e; break; }
      const i = k % S, j = (k / S) | 0, gk = g.get(k)!;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue; const x = i + a, y = j + b; if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1) continue;
        const n = y * S + x; if (done.has(n)) continue; const c = this.cell(x, y); if (c === 255 || (a && b && (this.cell(i + a, j) === 255 || this.cell(i, j + b) === 255))) continue;
        const ng = gk + c * (a && b ? 1.41 : 1); if (ng >= (g.get(n) ?? 1e9)) continue;
        g.set(n, ng); from.set(n, k); const hn = h(n); if (hn < bh) { bh = hn; best = n; }
        let q = heap.push([ng + hn, n]) - 1; while (q > 0) { const p = (q - 1) >> 1; if (heap[p][0] <= heap[q][0]) break; [heap[p], heap[q]] = [heap[q], heap[p]]; q = p; }
      }
    }
    const out: Array<[number, number]> = []; for (let k: number | undefined = best; k !== undefined && k !== s; k = from.get(k)) out.push([(k % S) * 2 - 1535, ((k / S) | 0) * 2 - 1535]);
    out.reverse(); if (best === e && out.length) out[out.length - 1] = [bx, bz];
    // drop points in straight runs
    return out.filter((p, i) => i === out.length - 1 || i === 0 || Math.abs((out[i + 1][0] - p[0]) * (p[1] - out[i - 1][1]) - (out[i + 1][1] - p[1]) * (p[0] - out[i - 1][0])) > 0.01);
  }
}
