/** Curves the camera and the bodies share. Nothing here allocates. */

/** From 0 to 1 leaving and arriving without a jerk (quintic). */
export const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * k * (k * (k * 6 - 15) + 10));

/** Share of a gap closed in `dt` when `rate` of it closes every second. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/**
 * Gap left between a follower and a target that has just moved `step`.
 * Solved exactly for the length of the frame, so an uneven frame rate does not shake what follows.
 */
export const trail = (gap: number, step: number, rate: number, dt: number) => {
  if (dt <= 1e-5) return gap + step;
  const steady = step / (rate * dt);
  return (gap - steady) * Math.exp(-rate * dt) + steady;
};

const hash = (i: number, seed: number) => {
  let h = Math.imul(i ^ Math.imul(seed, 374761393), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
};
/** Smooth noise along a line, from −1 to 1. */
export const waver = (t: number, seed: number) => {
  const i = Math.floor(t), a = hash(i, seed);
  return a + (hash(i + 1, seed) - a) * ease(t - i);
};

/** A weight on a spring: takes knocks and comes back to rest. */
export class Spring {
  x = 0;
  private v = 0;
  constructor(private readonly stiff: number, private readonly drag: number) {}
  knock(v: number) { this.v += v; }
  rest() { this.x = this.v = 0; }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt / 0.012)), t = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i++) { this.v += (-this.x * this.stiff - this.v * this.drag) * t; this.x += this.v * t; }
    return this.x;
  }
}
