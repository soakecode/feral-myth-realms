import type { Ground } from '../world/ground.js';
/** Drawn chart of the island: ink on vellum, one pixel every six metres. */
export function chart(g: Ground, N = 512): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, im = x.createImageData(N, N), d = im.data, S = 3072 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const X = (i + 0.5) * S - 1536, Z = (j + 0.5) * S - 1536, y = g.y(X, Z), k = (j * N + i) * 4; let r, G, b;
    if (y < 0) { const q = Math.min(1, -y / 26), w = y > -1.6 ? 0.25 : 0; r = 88 - q * 46 + w * 70; G = 118 - q * 50 + w * 60; b = 126 - q * 38 + w * 45; }
    else { const s = (g.y(X + S, Z) - g.y(X - S, Z)) * 0.55 + (g.y(X, Z + S) - g.y(X, Z - S)) * 0.4, l = Math.max(-1, Math.min(1, s / S)), h = Math.min(1, y / 190), f = g.forest(X, Z), rd = g.road(X, Z); r = 190 + h * 22 - f * 78; G = 172 + h * 20 - f * 46; b = 126 + h * 40 - f * 58; const m = 1 - l * 0.55, cn = y > 6 && y % 24 < 1.5 ? 0.9 : 1; r *= m * cn; G *= m * cn; b *= m * cn; if (rd > 0.35) { r = 232; G = 205; b = 150; } if (y < 1.4) { r += 24; G += 18; b += 8; } }
    d[k] = r; d[k + 1] = G; d[k + 2] = b; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0); return c;
}
