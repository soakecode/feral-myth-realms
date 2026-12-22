/** Small tiling patterns, computed off the main thread. */
const hash = (x: number, y: number, s: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function tileNoise(x: number, y: number, p: number, s: number, py = p) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => hash(((X + i) % p + p) % p, ((Y + j) % py + py) % py, s);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}

/** Tiling micro-relief for cloth, leather, steel, fur, skin, wood, mail, bone and glow. */
export function makeDetail(): Uint8Array {
  const S = 128, L = 9, data = new Uint8Array(S * S * L * 4), h = new Float32Array(S * S);
  const f: Array<(x: number, y: number) => number> = [
    (x, y) => { const a = Math.sin(x * Math.PI * 64), b = Math.sin(y * Math.PI * 64), o = (Math.floor(x * 32) + Math.floor(y * 32)) % 2; return 0.32 + 0.3 * (o ? Math.abs(a) : Math.abs(b)) + 0.4 * tileNoise(x * 6, y * 6, 6, 1); },
    (x, y) => { let m = 1; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const cx = Math.floor(x * 18) + i, cy = Math.floor(y * 18) + j, px = cx + hash((cx + 18) % 18, (cy + 18) % 18, 3), py = cy + hash((cx + 18) % 18, (cy + 18) % 18, 4); m = Math.min(m, Math.hypot(x * 18 - px, y * 18 - py)); } return 0.85 - m * 0.55 + 0.25 * tileNoise(x * 5, y * 5, 5, 5); },
    (x, y) => 0.5 + 0.22 * (tileNoise(x * 4, y * 90, 4, 6, 90) - 0.5) + 0.35 * (tileNoise(x * 7, y * 7, 7, 7) - 0.5) - 0.35 * Math.pow(tileNoise(x * 22, y * 22, 22, 8), 9),
    (x, y) => { const w = tileNoise(x * 4, y * 4, 4, 9) * 0.35; return Math.pow(tileNoise((x + w) * 40, y * 5, 40, 10, 5), 1.3) * 0.75 + 0.35 * tileNoise(x * 80, y * 9, 80, 11, 9); },
    (x, y) => 0.45 + 0.22 * tileNoise(x * 34, y * 34, 34, 12) + 0.25 * tileNoise(x * 6, y * 6, 6, 13),
    (x, y) => 0.35 + 0.5 * tileNoise(x * 24, y * 3, 24, 14, 3) + 0.2 * tileNoise(x * 60, y * 5, 60, 15, 5),
    (x, y) => { const r = Math.floor(y * 20), u = (x * 14 + (r % 2) * 0.5) % 1 - 0.5, v = (y * 20) % 1 - 0.5, d = Math.hypot(u, v * 0.95); return Math.exp(-Math.pow((d - 0.31) * 8.5, 2)) * (0.75 + 0.25 * Math.sign(u)); },
    (x, y) => 0.3 + 0.45 * tileNoise(x * 6, y * 6, 6, 16) + 0.3 * tileNoise(x * 19, y * 19, 19, 17) - 0.3 * Math.pow(1 - Math.abs(tileNoise(x * 5, y * 5, 5, 18) - 0.5) * 2, 14),
    () => 0.5,
  ];
  const k = [2.2, 2.2, 1.1, 2.6, 0.9, 1.8, 3.2, 2.4, 0];
  for (let l = 0; l < L; l++) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = f[l](x / S, y / S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = (l * S * S + y * S + x) * 4, at = (i: number, j: number) => h[((y + j + S) % S) * S + ((x + i + S) % S)];
      const nx = (at(-1, 0) - at(1, 0)) * k[l], ny = (at(0, -1) - at(0, 1)) * k[l], q = 1 / Math.hypot(nx, ny, 1);
      data[o] = (nx * q * 0.5 + 0.5) * 255; data[o + 1] = (ny * q * 0.5 + 0.5) * 255;
      data[o + 2] = Math.min(255, Math.max(0, h[y * S + x] * 255)); data[o + 3] = 255;
    }
  }
  return data;
}

/** Tileable fbm (R), a second octave set (G), ripple normals (BA). */
export function makeNoise(): Uint8Array {
  const S = 256, d = new Uint8Array(S * S * 4), w = new Float32Array(S * S);
  const fb = (x: number, y: number, p: number, s: number, o: number) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { v += a * tileNoise(x * p, y * p, p, s + i); t += a; a *= 0.5; p *= 2; } return v / t; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    d[(y * S + x) * 4] = 255 * fb(u, v, 4, 20, 6);
    d[(y * S + x) * 4 + 1] = 255 * fb(u, v, 11, 40, 4);
    w[y * S + x] = Math.pow(1 - Math.abs(fb(u, v, 7, 60, 3) * 2 - 1), 1.6) + 0.4 * fb(u, v, 26, 70, 2);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = (i: number, j: number) => w[((y + j + S) % S) * S + ((x + i + S) % S)];
    d[(y * S + x) * 4 + 2] = 128 + Math.max(-127, Math.min(127, (at(-1, 0) - at(1, 0)) * 420));
    d[(y * S + x) * 4 + 3] = 128 + Math.max(-127, Math.min(127, (at(0, -1) - at(0, 1)) * 420));
  }
  return d;
}
