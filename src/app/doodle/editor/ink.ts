import type { Point } from './image';

export const brushes = ['星光', '爱心', '霓虹', '彩虹', '画笔', '橡皮'] as const;
export type Pen = { kind: (typeof brushes)[number]; color: string; size: number };
export type Stroke = Pen & { points: Point[] };
export const defaultPen: Pen = { kind: '星光', color: '#ffdc4a', size: 5 };
const rainbow = ['#ff756d', '#ffc954', '#fff596', '#59dcad', '#79cfff', '#bc99ff'];

// Points are normalized to the photo. Stamp spacing and brush width follow
// its short edge, so saving at a higher resolution preserves the drawing.
export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const { points, kind, color, size } = stroke;
  if (!points.length) return;
  const { width, height } = ctx.canvas;
  const radius = (Math.min(width, height) * size) / 500;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let first = points[0];
  if (kind === '星光' || kind === '爱心') {
    const shape = new Path2D(
      kind === '星光' ? 'M0 -1Q0 -.13 .8 0Q0 .13 0 1Q0 .13 -.8 0Q0 -.13 0 -1Z' : 'M0 -.44C.55 -1.3 1.65 -.18 0 .93C-1.65 -.18 -.55 -1.3 0 -.44Z'
    );
    let next = 0,
      count = 0;
    for (const p of points) {
      const dx = (p.x - first.x) * width,
        dy = (p.y - first.y) * height,
        length = Math.hypot(dx, dy);
      while (next <= length) {
        const t = length ? next / length : 0;
        ctx.save();
        ctx.translate(first.x * width + dx * t, first.y * height + dy * t);
        const scale = radius * (count % 3 === 0 ? 2.7 : count % 3 === 1 ? 1.4 : 1.85);
        ctx.scale(scale, scale);
        ctx.rotate(Math.sin(count * 13) * 0.4);
        ctx.fillStyle = count % 3 === 1 ? '#fff' : color;
        ctx.fill(shape);
        ctx.restore();
        count++;
        next += radius * 4;
      }
      first = p;
      next -= length;
    }
  } else {
    ctx.lineWidth = radius * 2;
    const line = new Path2D();
    line.moveTo(first.x * width, first.y * height);
    line.lineTo(first.x * width + 0.001, first.y * height + 0.001);
    for (const p of points) line.lineTo(p.x * width, p.y * height);
    ctx.strokeStyle = color;
    if (kind === '彩虹') {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      for (let i = 0; i <= 24; i++) gradient.addColorStop(i / 24, rainbow[i % rainbow.length]);
      ctx.strokeStyle = gradient;
    }
    if (kind === '橡皮') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineWidth = radius * 6;
    }
    if (kind === '霓虹') {
      ctx.shadowBlur = radius * 3;
      ctx.shadowColor = color;
      ctx.stroke(line);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = radius * 0.85;
    }
    ctx.stroke(line);
  }
  ctx.restore();
}

export function inkLayer(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const stroke of strokes) drawStroke(ctx, stroke);
}
