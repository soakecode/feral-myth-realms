import { type Point } from './settlement.js';
export function campaignMap(canvas: HTMLCanvasElement, radius: (a: number) => number) {
  const ctx = canvas.getContext('2d')!;
  const size = 164,
    scale = 0.65;
  canvas.width = canvas.height = size;
  const coast = new Path2D();
  for (let i = 0; i <= 120; i++) {
    const a = (i * Math.PI) / 60,
      r = radius(a) * scale,
      x = size / 2 + r * Math.cos(a),
      y = size / 2 + r * Math.sin(a);
    if (i === 0) coast.moveTo(x, y);
    else coast.lineTo(x, y);
  }
  coast.closePath();
  return (
    hero: Point,
    yaw: number,
    base: Point,
    fort: Point,
    mines: Array<Point & { owned: boolean }>,
    sites: Point[],
    order: Point | null,
    wagons: Point[]
  ) => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#192e30';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#505448';
    ctx.fill(coast);
    ctx.strokeStyle = '#c2b190';
    ctx.lineWidth = 1;
    ctx.stroke(coast);
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.scale(scale, scale);
    function mark(p: Point, color: string, w: number) {
      ctx.fillStyle = color;
      ctx.fillRect(p.x - w, p.z - w, w * 2, w * 2);
    }
    mark(base, '#a8c9cd', 5);
    mark(fort, '#ef8063', 6);
    for (const m of mines) mark(m, m.owned ? '#a8c9cd' : '#edc473', 4);
    for (const s of sites) mark(s, '#e5e2d5', 2);
    for (const w of wagons) mark(w, '#ffb96a', 3);
    if (order) {
      ctx.strokeStyle = '#e3c179';
      ctx.beginPath();
      ctx.arc(order.x, order.z, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.translate(hero.x, hero.z);
    ctx.rotate(-yaw);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-5, -5);
    ctx.lineTo(5, -5);
    ctx.closePath();
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.restore();
  };
}
