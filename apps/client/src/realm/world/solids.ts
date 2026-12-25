import type { Ground } from './ground.js';
import { len, len3 } from './metric.js';

/** Upright box (or drum when `round`) that bodies, arrows and the camera collide with. */
export interface Solid { x: number; z: number; hw: number; hd: number; c: number; s: number; y0: number; y1: number; round: boolean; group: number; thin: boolean; /** Rounded top, for boulders: feet follow the curve. */ dome?: boolean; /** Low furniture: the camera looks over it. */ soft?: boolean; /** Last ray that looked at it. */ seen?: number }
const G = 8, key = (i: number, j: number) => (i + 512) * 2048 + j + 512;

export class Solids {
  private readonly cells = new Map<number, Solid[]>(); private mark = 0; private readonly probe = { x: 0, z: 0 };
  /** The last post, trunk or barrel a body slid along. */ touched: Solid | null = null;
  /** Ground taken by buildings, for whoever plans a way across. */ readonly plots: Solids;
  constructor(readonly ground: Ground, plots = true) { this.plots = plots ? new Solids(ground, false) : this; }

  add(s: Solid) {
    s.seen = 0; const m = 0.35; // a little wider than it is, for rays with a body
    const ex = m + (s.round ? s.hw : Math.abs(s.hw * s.c) + Math.abs(s.hd * s.s)), ez = m + (s.round ? s.hw : Math.abs(s.hw * s.s) + Math.abs(s.hd * s.c));
    for (let i = Math.floor((s.x - ex) / G); i <= Math.floor((s.x + ex) / G); i++) for (let j = Math.floor((s.z - ez) / G); j <= Math.floor((s.z + ez) / G); j++) {
      const k = key(i, j), a = this.cells.get(k); if (a) a.push(s); else this.cells.set(k, [s]);
    }
  }
  /** Takes one piece away. */
  remove(o: Solid) { for (const [k, a] of this.cells) { const i = a.indexOf(o); if (i >= 0) { a.splice(i, 1); if (!a.length) this.cells.delete(k); } } }
  removeGroup(g: number) { if (this.plots !== this) this.plots.removeGroup(g); for (const [k, a] of this.cells) { const b = a.filter((s) => s.group !== g); if (b.length !== a.length) this.cells.set(k, b); } }
  private at(x: number, z: number) { return this.cells.get(key(Math.floor(x / G), Math.floor(z / G))); }

  /** Highest surface a foot at `feet` can rest on, allowing a step up. */
  floor(x: number, z: number, feet: number, step = 0.55): number {
    let y = this.ground.y(x, z);
    const a = this.at(x, z);
    if (a) for (const s of a) {
      if (s.y1 <= y || s.y1 > feet + step || s.thin) continue;
      const dx = x - s.x, dz = z - s.z;
      if (s.round) { const q = (dx * dx + dz * dz) / (s.hw * s.hw); if (q < 1) y = s.dome ? Math.max(y, s.y1 - (s.y1 - s.y0) * 0.5 * (1 - Math.sqrt(1 - q))) : s.y1; }
      else if (Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd) y = s.y1;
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
    let hit = false; this.touched = null;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let i = Math.floor((p.x - r) / G); i <= Math.floor((p.x + r) / G); i++) for (let j = Math.floor((p.z - r) / G); j <= Math.floor((p.z + r) / G); j++) {
        const a = this.cells.get(key(i, j)); if (!a) continue;
        for (const s of a) {
          if (s.y1 <= feet + step || s.y0 >= feet + tall) continue;
          const dx = p.x - s.x, dz = p.z - s.z;
          if (s.round) { const d = len(dx, dz), m = s.hw + r; if (d < m) { const k = d > 1e-4 ? m / d : 1; p.x = s.x + (d > 1e-4 ? dx * k : m); p.z = s.z + dz * k; hit = moved = true; this.touched = s; } continue; }
          const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, qx = Math.max(-s.hw, Math.min(s.hw, lx)), qz = Math.max(-s.hd, Math.min(s.hd, lz));
          let ex = lx - qx, ez = lz - qz; const d = len(ex, ez);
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
      if (s.round) { const d = len(dx, dz) - s.hw; if (d < reach && d > -0.2 && (!best || d < best.d)) best = { nx: dx / (d + s.hw), nz: dz / (d + s.hw), d, top: s.y1 }; continue; }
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
      const side = s.round ? Math.abs(len(dx, dz) - s.hw) : Math.min(Math.abs(Math.abs(lx) - s.hw), Math.abs(Math.abs(lz) - s.hd)), inside = s.round ? len(dx, dz) < s.hw + 0.14 : Math.abs(lx) < s.hw + 0.14 && Math.abs(lz) < s.hd + 0.14; if (!inside) continue;
      if (up < e && up <= side) { e = up; b = [0, 1, 0]; } else if (dn < e && dn <= side) { e = dn; b = [0, -1, 0]; } else if (side < e) { e = side; if (s.round) { const l = len(dx, dz) || 1; b = [dx / l, 0, dz / l]; } else if (Math.abs(Math.abs(lx) - s.hw) < Math.abs(Math.abs(lz) - s.hd)) { const q = Math.sign(lx); b = [q * s.c, 0, -q * s.s]; } else { const q = Math.sign(lz); b = [q * s.s, 0, q * s.c]; } }
    }
    if (b) return b; const g = this.ground.gradient(x, z), l = len3(g[0], 1, g[1]); return [-g[0] / l, 1 / l, -g[1] / l];
  }
  /**
   * Moves a body in short steps, so that nothing thin is crossed at speed. Posts and trunks are walked around,
   * on whichever side is nearer, instead of stopping it dead. True when something was in the way.
   */
  walk(p: { x: number; z: number }, mx: number, mz: number, r: number, feet: number, tall: number): boolean {
    const l = len(mx, mz); if (l < 1e-6) return this.push(p, r, feet, tall); const n = Math.min(10, Math.ceil(l / 0.25)), ux = mx / l, uz = mz / l; let hit = false;
    for (let i = 0; i < n; i++) {
      p.x += mx / n; p.z += mz / n; if (!this.push(p, r, feet, tall)) continue; hit = true;
      const s = this.touched; if (!s || s.hw > 1.5) continue; const ex = p.x - s.x, ez = p.z - s.z, d = len(ex, ez) || 1, nx = ex / d, nz = ez / d, into = -(ux * nx + uz * nz); if (into < 0.2) continue;
      let tx = -nz, tz = nx; if (ux * tx + uz * tz < -1e-3) { tx = -tx; tz = -tz; } const k = (l / n) * into * 0.85; p.x += tx * k; p.z += tz * k; this.push(p, r, feet, tall);
    }
    return hit;
  }
  blocked(x: number, z: number, r: number, feet: number, tall: number) { const p = this.probe; p.x = x; p.z = z; return this.push(p, r, feet, tall); }

  /** Distance at which a ray enters a solid `fat` metres wider than it is: 0 from inside, `max` when it passes by. */
  private enter(s: Solid, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, fat: number): number {
    const rx = ox - s.x, rz = oz - s.z; let t0 = 0, t1 = max;
    if (s.round) {
      const r = s.hw + fat, a = dx * dx + dz * dz, c = rx * rx + rz * rz - r * r;
      if (fat > 0 && c <= 0 && rx * rx + rz * rz > s.hw * s.hw) return this.enter(s, ox, oy, oz, dx, dy, dz, max, 0); // already brushing it: only the thing itself counts
      if (a < 1e-9) { if (c > 0) return max; } else { const b = rx * dx + rz * dz, q = b * b - a * c; if (q <= 0) return max; const w = Math.sqrt(q); t0 = Math.max(0, (-b - w) / a); t1 = Math.min(max, (-b + w) / a); if (t0 > t1) return max; }
      return this.slab(s, oy, dy, t0, t1, max);
    }
    const px = rx * s.c - rz * s.s, pz = rx * s.s + rz * s.c, vx = dx * s.c - dz * s.s, vz = dx * s.s + dz * s.c, hw = s.hw + fat, hd = s.hd + fat;
    if (fat > 0 && Math.abs(px) <= hw && Math.abs(pz) <= hd && (Math.abs(px) > s.hw || Math.abs(pz) > s.hd)) return this.enter(s, ox, oy, oz, dx, dy, dz, max, 0);
    if (Math.abs(vx) < 1e-6) { if (px <= -hw || px >= hw) return max; } else { const i = 1 / vx, m = -px * i, h = Math.abs(hw * i); if (m - h > t0) t0 = m - h; if (m + h < t1) t1 = m + h; if (t0 > t1) return max; }
    if (Math.abs(vz) < 1e-6) { if (pz <= -hd || pz >= hd) return max; } else { const i = 1 / vz, m = -pz * i, h = Math.abs(hd * i); if (m - h > t0) t0 = m - h; if (m + h < t1) t1 = m + h; if (t0 > t1) return max; }
    return this.slab(s, oy, dy, t0, t1, max);
  }
  private slab(s: Solid, oy: number, dy: number, t0: number, t1: number, max: number) {
    if (Math.abs(dy) < 1e-6) return oy <= s.y0 || oy >= s.y1 ? max : t0;
    const i = 1 / dy, m = ((s.y0 + s.y1) * 0.5 - oy) * i, h = Math.abs((s.y1 - s.y0) * 0.5 * i); if (m - h > t0) t0 = m - h; if (m + h < t1) t1 = m + h; return t0 > t1 ? max : t0;
  }
  /** Distance travelled before ground or masonry is met, or `max`. Walks the grid cell by cell and allocates nothing. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, land = true, fat = 0): number {
    let best = max, i = Math.floor(ox / G), j = Math.floor(oz / G); const mark = ++this.mark, si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, wx = Math.abs(dx) < 1e-9 ? Infinity : G / Math.abs(dx), wz = Math.abs(dz) < 1e-9 ? Infinity : G / Math.abs(dz);
    let tx = wx === Infinity ? wx : ((dx > 0 ? i + 1 : i) * G - ox) / dx, tz = wz === Infinity ? wz : ((dz > 0 ? j + 1 : j) * G - oz) / dz;
    for (let t = 0; t <= best;) {
      const a = this.cells.get(key(i, j));
      if (a) for (let n = 0; n < a.length; n++) { const s = a[n]; if (s.seen === mark || (fat > 0 && s.soft)) continue; s.seen = mark; best = this.enter(s, ox, oy, oz, dx, dy, dz, best, fat); }
      if (tx < tz) { t = tx; tx += wx; i += si; } else { t = tz; tz += wz; j += sj; }
    }
    if (land) for (let t = 0.5, p = 0; t < best; p = t, t += t < 12 ? 0.5 : 2) if (oy + dy * t < this.ground.y(ox + dx * t, oz + dz * t)) { let a = p, b = t; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (oy + dy * m < this.ground.y(ox + dx * m, oz + dz * m)) b = m; else a = m; } best = Math.min(best, a); break; }
    return best;
  }
}

/** Walking routes over 2 m cells, evaluated only where someone needs to go. */
const CORNER = [[0, 0], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]];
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
      else if (y < -0.7 || up < 0.7 || this.steep(x, z) || this.solids.plots.blocked(x, z, 0.5, 0, 1) || this.solids.blocked(x, z, 0.45, y, 1.7)) v = 255;
      else v = 10 + Math.round((1 - up) * 90) + (y < 0.1 ? 14 : 0) - (g.road(x, z) > 0.4 ? 2 : 0) + (this.solids.blocked(x, z, 1.3, y, 1.7) ? 8 : 0);
      this.cost[k] = v;
    }
    return v;
  }
  /** Whether any part of a cell is too steep to climb: the slope changes within two metres. */
  private steep(x: number, z: number) { const g = this.solids.ground; for (let i = 0; i < 5; i++) { const a = g.gradient(x + CORNER[i][0], z + CORNER[i][1]); if (a[0] * a[0] + a[1] * a[1] > 0.884) return true; } return false; }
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
    // the grid only knows eight directions: whoever walks goes straight wherever nothing is in the way
    const way: Array<[number, number]> = []; let x = ax, z = az; for (let i = 0; i < out.length;) { let n = i; while (n + 1 < out.length && n - i < 9 && this.straight(x, z, out[n + 1][0], out[n + 1][1])) n++; way.push(out[n]); [x, z] = out[n]; i = n + 1; }
    return way;
  }
  /** Room for a body all along a line, and no worse ground than at its ends. */
  private straight(ax: number, az: number, bx: number, bz: number) {
    const d = len(bx - ax, bz - az), n = Math.ceil(d / 0.8), most = Math.max(this.cell(this.c(ax), this.c(az)), this.cell(this.c(bx), this.c(bz))) + 5;
    for (let i = 1; i < n; i++) { const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n, s = this.deck(x, z) === null ? this.solids.ground.gradient(x, z) : null; if (s && s[0] * s[0] + s[1] * s[1] > 0.81) return false; if (this.cell(this.c(x), this.c(z)) > most || this.solids.blocked(x, z, 0.5, this.deck(x, z) ?? this.solids.ground.y(x, z), 1.7)) return false; }
    return true;
  }
}
