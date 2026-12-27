import { len3 } from '../world/metric.js';
import type { Solids } from '../world/solids.js';

/** A point that moves: the lens. */
export interface Spot { x: number; y: number; z: number }

/** Clear metres around the line from head to lens, and between the lens and what stands behind it. */
export const BODY = 0.09, GRIP = 0.24;

/** How far from the lens the corners of the nearest thing it shows are: closer than that, a wall would be seen from within. */
export function corner(near: number, fov: number, aspect: number) { const t = Math.tan((fov * Math.PI) / 360); return near * Math.sqrt(1 + t * t * (1 + aspect * aspect)); }

/** Metres a lens can back away from a head, in the direction d, before something stands in the way. */
export function room(S: Solids, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number) { return Math.max(0.04, S.ray(x, y, z, dx, dy, dz, far + GRIP, true, BODY) - GRIP); }

/**
 * How far to the side of the head the lens hangs from, `wide` at most: over the shoulder, or nearer the middle when a jamb or
 * a corner stands behind it. `ax, az`: where the head will be in a moment, so that the lens is already moving by then.
 */
export function perch(S: Solids, x: number, y: number, z: number, dx: number, dy: number, dz: number, rx: number, rz: number, wide: number, far: number, ax = 0, az = 0): number {
  let aim = wide, top = -1; if (wide > 0) for (let i = 0; i < 3; i++) { const o = wide * (1 - i * 0.5), X = x + rx * o, Z = z + rz * o; let r = room(S, X, y, Z, dx, dy, dz, far); if (ax || az) r = Math.min(r, room(S, X + ax, y, Z + az, dx, dy, dz, far)); r -= (wide - o) * 1.1; if (r > top + 0.15) { top = r; aim = o; } } return aim;
}

/**
 * Keeps a lens out of everything solid: `r` away from what it touches, and on the near side of whatever comes between it
 * and the head it looks after. When there is no room at all it ends up in the head, the one place that is surely free.
 */
export function free(S: Solids, p: Spot, hx: number, hy: number, hz: number, r: number): boolean {
  let any = S.clear(p, r, true); for (let k = 0; k < 3; k++) {
    const dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, l = len3(dx, dy, dz); if (l < 1e-3) return any; const t = S.ray(hx, hy, hz, dx / l, dy / l, dz / l, l, true); if (t >= l - 1e-4) return any;
    any = true; const q = Math.max(0, t - r * (1.15 + k * 0.5)) / l; p.x = hx + dx * q; p.y = hy + dy * q; p.z = hz + dz * q; if (k < 2) S.clear(p, r * (1 - k * 0.3), true);
  }
  const dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, l = len3(dx, dy, dz); if (l > 1e-3 && S.ray(hx, hy, hz, dx / l, dy / l, dz / l, l, true) < l - 1e-4) { p.x = hx; p.y = hy; p.z = hz; } return any;
}
