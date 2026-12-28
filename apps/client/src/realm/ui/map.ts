import type { Ground } from '../world/ground.js';
/** Drawn chart of the island: grey slopes on a dark sea, one pixel every six metres. Painted a few rows at a time, the ones around the hero first. */
export class Chart {
  readonly sheet = document.createElement('canvas'); private readonly pen: CanvasRenderingContext2D; private readonly line: ImageData; private readonly done: Uint8Array; private left: number; /** Where the painting goes on from, in metres north to south. */ from = 0;
  constructor(private readonly g: Ground, private readonly N = 512) { this.sheet.width = this.sheet.height = this.left = N; this.pen = this.sheet.getContext('2d')!; this.line = this.pen.createImageData(N, 1); this.done = new Uint8Array(N); }
  get ready() { return !this.left; }
  /** Paints for as long as it is given; true once there is nothing left to paint. */
  paint(ms: number) { for (const t = performance.now(); this.left && performance.now() - t < ms; ) this.row(this.next()); return !this.left; }
  private next() { const N = this.N, c = Math.min(N - 1, Math.max(0, Math.floor(((this.from + 1536) / 3072) * N))); for (let i = 0; ; i++) { if (c - i >= 0 && !this.done[c - i]) return c - i; if (c + i < N && !this.done[c + i]) return c + i; } }
  private row(j: number) {
    const { g, N } = this, d = this.line.data, S = 3072 / N, Z = (j + 0.5) * S - 1536; this.done[j] = 1; this.left--;
    for (let i = 0; i < N; i++) {
      const X = (i + 0.5) * S - 1536, y = g.y(X, Z), k = i * 4; let r, G, b;
      if (y < 0) { const q = Math.min(1, -y / 26), w = y > -1.6 ? 0.25 : 0; r = 52 - q * 28 + w * 62; G = 76 - q * 38 + w * 60; b = 90 - q * 38 + w * 52; }
      else { const s = (g.y(X + S, Z) - g.y(X - S, Z)) * 0.55 + (g.y(X, Z + S) - g.y(X, Z - S)) * 0.4, l = Math.max(-1, Math.min(1, s / S)), h = Math.min(1, y / 190), f = g.forest(X, Z), rd = g.road(X, Z); r = 132 + h * 62 - f * 62; G = 136 + h * 58 - f * 42; b = 112 + h * 74 - f * 54; const m = 1 - l * 0.55, cn = y > 6 && y % 24 < 1.5 ? 0.9 : 1; r *= m * cn; G *= m * cn; b *= m * cn; if (rd > 0.35) { r = 222; G = 206; b = 172; } if (y < 1.4) { r += 24; G += 18; b += 8; } }
      d[k] = r; d[k + 1] = G; d[k + 2] = b; d[k + 3] = 255;
    }
    this.pen.putImageData(this.line, 0, j);
  }
}
