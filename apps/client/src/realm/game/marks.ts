import type { Game } from './game.js';
import type { Mark, P2, Spot } from './scene.js';
import { angle, type Unit, type Walker } from './unit.js';
import { len, len3 } from '../world/metric.js';
import type { Perch } from '../world/rooms.js';

const TAU = Math.PI * 2;
/** Somewhere to sit with the legs over a drop. */
const brim = (x: number, y: number, z: number, yaw: number): Perch => ({ k: 'seat', x, y, z, yaw, who: null, how: 'edge' });

/** The places the script speaks of, worked out on the island as it stands at that moment: where two people stop, which way they go and what they see there. */
export class Marks {
  constructor(private readonly g: Game) {}
  /** From the measures of a place to those of the island. */
  at(id: string, x: number, z: number): P2 { const p = this.g.war.zone(id).p, c = Math.cos(p.yaw), s = Math.sin(p.yaw); return [p.x + x * c + z * s, p.z - x * s + z * c]; }
  private high([x, z]: P2, h = 1.5): Spot { return { x, y: this.g.ground.y(x, z) + h, z }; }

  /** Two seats side by side, the nearest to a point; whoever sits there gets up. */
  private pair(x: number, z: number, r: number, way?: P2[]): Mark | null {
    const L = this.g.rooms.yard.filter((q) => q.k === 'seat' && len(q.x - x, q.z - z) < r), busy = (q: Perch) => +!!(q.who && !(q.who as Unit).part && q.who !== this.g.hero); let best: [Perch, Perch] | null = null, s = 1e9;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], d = len(a.x - b.x, a.z - b.z); if (d > 1.15 || d < 0.5 || Math.abs(a.y - b.y) > 0.15 || Math.abs(angle(a.yaw - b.yaw)) > 0.35) continue; const v = len((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z) + (busy(a) + busy(b)) * r; if (v < s) { s = v; best = [a, b]; } }
    if (!best) return null; for (const q of best) { if (busy(q)) (q.who as Walker).rise(); q.who = this.g.hero; } const [a, b] = best; return { x: (a.x + b.x) / 2 + Math.sin(a.yaw) * 1.05, z: (a.z + b.z) / 2 + Math.cos(a.yaw) * 1.05, seats: best, way };
  }
  /** Two seats on the edge at (x, z), looking away along `yaw`. */
  private edge(x: number, y: number, z: number, yaw: number): Mark { const s = Math.sin(yaw), c = Math.cos(yaw), at = (o: number) => brim(x - s * 0.33 + c * o, y, z - c * 0.33 - s * o, yaw); return { x: x - s * 1.5, z: z - c * 1.5, seats: [at(-0.42), at(0.42)] }; }

  /** A road from where somebody stands: the point `d` metres on, and the way to it. */
  private road(a: string, b: string, from: P2, d: number): { p: P2; way: P2[]; on: (m: number) => P2 } | null {
    const l = this.g.war.route(a, b); if (!l || l.length < 2) return null; let i = 0, s = 1e9; l.forEach((q, k) => { const e = len(q[0] - from[0], q[1] - from[1]); if (e < s) { s = e; i = k; } });
    const on = (m: number): P2 => { let k = i; for (; k + 1 < l.length; k++) { const e = len(l[k + 1][0] - l[k][0], l[k + 1][1] - l[k][1]); if (m <= e) { const f = m / (e || 1); return [l[k][0] + (l[k + 1][0] - l[k][0]) * f, l[k][1] + (l[k + 1][1] - l[k][1]) * f]; } m -= e; } return l[k]; };
    const way: P2[] = []; for (let m = 4; m < d - 2; m += 4) way.push(on(m)); return { p: on(d), way, on };
  }
  /** Nothing comes between the eyes of someone who stands at a point and something far away. */
  private sees([x, z]: P2, s: Spot, short: number) { const y = this.g.ground.y(x, z) + 1.6, dx = s.x - x, dy = s.y - y, dz = s.z - z, l = len3(dx, dy, dz), far = l - short; return far <= 0 || this.g.solids.ray(x, y, z, dx / l, dy / l, dz / l, far) >= far - 0.5; }

  mark(name: string, from: P2): Mark | null {
    const g = this.g, L = (id: string, l: P2[]) => l.map(([x, z]) => this.at(id, x, z));
    switch (name) {
      case 'fire': return this.pair(40, 905, 3.4);
      case 'targets': { const [x, z] = this.at('landing', 4, 9.4); return { x, z, way: L('landing', [[-3.4, -2.6], [-6.4, -0.4], [-7, 5.4], [-1, 13]]) }; }
      case 'road': { const r = this.road('landing', 'aliso', from, 24); if (!r) return null; let see = this.high(r.on(60), 1.7); for (let m = 170; m > 60; m -= 8) { const q = this.high(r.on(m), 1.7); if (this.sees(r.p, q, 4)) { see = q; break; } } return { x: r.p[0], z: r.p[1], way: r.way, see }; }
      case 'bench': return this.pair(...this.at('aliso', 6.4, 6), 12, L('aliso', [[-3, -14.6], [-8.4, -6.4], [-7.6, 1.6], [-3.6, 9.4], [3.4, 10.4]]));
      case 'altar': { const [x, z] = this.at('shrine', -6.3, 7.6); return { x, z, way: this.round(from, [x, z], true), see: this.sight('crack')! }; }
      case 'stone': { const p = this.at('shrine', -5.7, 5.5); return this.pair(...p, 4, this.round(from, p, false)); }
      case 'pit': { const [x, z] = this.at('mine', 0, -20.4); return { x, z, see: this.sight('pit')! }; }
      case 'quay': return this.quay(from);
      case 'gate': { const r = this.road('aliso', 'castle', from, 30); return r && { x: r.p[0], z: r.p[1], see: this.sight('column')! }; }
      case 'hearth': { const k = g.engine.sky, H = k.hour; if (H < 20 && H > 4.5) { g.hud.fade(); g.pass((21.2 - H + 24) % 24); } return this.pair(...this.at('aliso', -1.5, -22), 6); }
      case 'view': return this.view(from);
      case 'brink': return this.brink(from);
      default: return null;
    }
  }

  /** Around the altar, between the bowls of fire and the columns: the long way, or the short one. */
  private round(from: P2, to: P2, long: boolean): P2[] { const o = this.g.war.zone('shrine').p, a0 = Math.atan2(from[0] - o.x, from[1] - o.z), a1 = Math.atan2(to[0] - o.x, to[1] - o.z), out: P2[] = []; let d = angle(a1 - a0); if (long && Math.abs(d) < Math.PI * 1.1) d -= Math.sign(d || 1) * TAU; const n = Math.ceil(Math.abs(d) / 0.26); for (let k = 1; k <= n - +!long; k++) { const a = a0 + (d * k) / n; out.push([o.x + Math.sin(a) * 5.97, o.z + Math.cos(a) * 5.97]); } return out; }

  /** Something to look at; null for the names of people. */
  sight(name: string): Spot | null {
    const Z = this.g.war; switch (name) {
      case 'dummies': return this.high([36, 883.4], 1.1);
      case 'crack': return this.high(this.at('shrine', -4.6, 9.5), 1.3);
      case 'pit': { const [x, z] = this.at('mine', 0, -32); return { x, y: Z.zone('mine').y + 1.5, z }; }
      case 'column': { const r = this.road('aliso', 'castle', [Z.zone('aliso').p.x, Z.zone('aliso').p.z], 190); return r && this.high(r.p, 2); }
      case 'valley': { const { x, z } = Z.zone('aliso').p; return { x, y: Z.zone('aliso').y + 14, z }; }
      default: return null;
    }
  }

  /** The side of the nearest pier that looks to the open water, a little way along it. */
  private quay(from: P2): Mark | null {
    const S = this.g.solids, y0 = this.g.war.zone('port').y, deck = (x: number, z: number) => { const [X, Z] = this.at('port', x, z), f = S.floor(X, Z, y0 - 1.4, 0.5); return f > y0 - 2.6 && this.g.ground.y(X, Z) < f - 1.2 ? f : null; };
    let best: Mark | null = null, s = 1e9; for (const [cx, side] of [[-10, -1], [12, 1]]) for (let z = 24, n = 0; z < 150; z += 0.7) { const y = deck(cx, z); if (y === null) { n = 0; continue; } n += 0.7; if (n < 9) continue; const [x, q] = this.at('port', cx + side * 2, z), ok = [-0.9, 0, 0.9].every((o) => { const [a, b] = this.at('port', cx + side * 1.1, z + o); return deck(cx + side * 1.7, z + o) !== null && !S.blocked(a, b, 0.34, y, 1.7); }), d = len(x - from[0], q - from[1]); if (ok && d < s) { s = d; const [ox, oz] = this.at('port', cx + side * 3, z); best = this.edge(x, y, q, Math.atan2(ox - x, oz - q)); best.way = [this.at('port', cx, z - 13), this.at('port', cx, z - 3)]; } break; }
    return best;
  }
  /** Down the road or beside it, to where the ground falls away and the island lies open. */
  private view(from: P2): Mark | null {
    const g = this.g, see = this.sight('valley')!; let best: P2 | null = null, s = 1e9; const add = (p: P2, more: number) => { const d = Math.abs(len(p[0] - from[0], p[1] - from[1]) - 26) + more; if (d < s && g.nav.open(p[0], p[1]) && this.sees(p, see, 30)) { s = d; best = p; } };
    { const r = this.road('watch', 'shrine', from, 10); if (r) for (let m = 12; m < 60; m += 3) add(r.on(m), 0); } for (let r = 14; r < 44; r += 6) for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; add([from[0] + Math.sin(a) * r, from[1] + Math.cos(a) * r], 12); }
    const p = best ?? this.road('watch', 'shrine', from, 24)?.p; return p ? { x: p[0], z: p[1], see } : null;
  }
  /** The nearest edge of the slab under one's feet with nothing in front. */
  private brink(from: P2): Mark | null {
    const g = this.g, R = g.rift, S = g.solids, y = R.deck(from[0], from[1]); if (y === null) return null; const flat = (x: number, z: number) => { const d = R.deck(x, z); return d !== null && Math.abs(d - y) < 0.05; }, clear = (x: number, z: number) => flat(x, z) && !S.blocked(x, z, 0.4, y, 1.7); let best: Mark | null = null, s = 1e9;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let o = -12; o <= 12; o += 0.75) { const x0 = from[0] + dz * o, z0 = from[1] + dx * o; if (!flat(x0, z0)) continue; let m = 0; while (m < 40 && flat(x0 + dx * m, z0 + dz * m)) m += 0.1; const x = x0 + dx * (m - 0.1), z = z0 + dz * (m - 0.1), side = (k: number, b: number): P2 => [x - dx * b + dz * k, z - dz * b + dx * k]; if (m < 2) continue;
      if (![-0.9, 0, 0.9].every((k) => clear(...side(k, 0.75)) && flat(...side(k, 0.16)) && R.deck(...side(k, -0.4)) === null && R.deck(...side(k, -3)) === null && !S.blocked(...side(k, -0.5), 0.4, y - 1, 2.4))) continue; const d = Math.abs(len(x - from[0], z - from[1]) - 8) + Math.abs(o) * 0.2; if (d < s) { s = d; best = this.edge(x, y, z, Math.atan2(dx, dz)); } }
    return best;
  }
}
