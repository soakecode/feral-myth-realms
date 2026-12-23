/** Lengths of small vectors. Same result as `Math.hypot` at the scale of a map, several times faster and with nothing left for the collector. */
export const len = (x: number, y: number) => Math.sqrt(x * x + y * y);
export const len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
export const len4 = (x: number, y: number, z: number, w: number) => Math.sqrt(x * x + y * y + z * z + w * w);
