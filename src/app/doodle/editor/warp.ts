import type { Point } from './image';

/** One drag. Points are normalized to the uncropped photo, size is the radius in % of its long edge. */
export type Nudge = { size: number; points: Point[] };
/** Where the photo sits on a canvas: centre, drawn size, and an orthogonal rotate/mirror matrix. */
export type Placement = { x: number; y: number; dw: number; dh: number; a: number; b: number; c: number; d: number };
type Field = { cols: number; rows: number; dx: Float32Array; dy: Float32Array; corners: Point[] };

// Grid cells along the long edge. Brush falloff is smooth, so interpolation hides the grid.
const CELLS = 192;
// The photo trails the finger a little, which makes small corrections easier to control.
const PRESSURE = 0.6;

export function toCanvas(p: Point, { x, y, dw, dh, a, b, c, d }: Placement): Point {
  const px = (p.x - 0.5) * dw,
    py = (p.y - 0.5) * dh;
  return { x: x + a * px + b * py, y: y + c * px + d * py };
}

export function toPhoto(p: Point, { x, y, dw, dh, a, b, c, d }: Placement): Point {
  const px = p.x - x,
    py = p.y - y;
  return { x: (a * px + c * py) / dw + 0.5, y: (b * px + d * py) / dh + 0.5 };
}

/** Whole-pixel bounds clipped to the canvas, or null when everything is cropped out. */
export function bounds(points: Point[], pad: number, width: number, height: number) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x = Math.max(0, Math.floor(Math.min(...xs) - pad)),
    y = Math.max(0, Math.floor(Math.min(...ys) - pad));
  const w = Math.min(width, Math.ceil(Math.max(...xs) + pad)) - x,
    h = Math.min(height, Math.ceil(Math.max(...ys) + pad)) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** Bilinear RGBA lookup, clamped to the edge. */
export function sample(from: Uint8ClampedArray, w: number, h: number, sx: number, sy: number, to: Uint8ClampedArray, p: number) {
  const x = Math.min(w - 1, Math.max(0, sx)),
    y = Math.min(h - 1, Math.max(0, sy));
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const fx = x - x0,
    fy = y - y0;
  const i = (y0 * w + x0) * 4;
  const right = x0 + 1 < w ? 4 : 0,
    below = y0 + 1 < h ? w * 4 : 0;
  for (let c = 0; c < 4; c++) {
    const top = from[i + c] + (from[i + right + c] - from[i + c]) * fx;
    const bottom = from[i + below + c] + (from[i + below + right + c] - from[i + below + c]) * fx;
    to[p + c] = top + (bottom - top) * fy;
  }
}

function interpolate(values: Float32Array, cols: number, rows: number, gx: number, gy: number) {
  const x = Math.min(cols - 1.001, Math.max(0, gx)),
    y = Math.min(rows - 1.001, Math.max(0, gy));
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const fx = x - x0,
    i = y0 * cols + x0;
  const top = values[i] + (values[i + 1] - values[i]) * fx;
  const bottom = values[i + cols] + (values[i + cols + 1] - values[i + cols]) * fx;
  return top + (bottom - top) * (y - y0);
}

/**
 * Merge every drag into one displacement grid, measured in cells. The photo is
 * then resampled once, however many strokes there are, and never gets blurry.
 */
export function buildField(nudges: Nudge[], aspect: number): Field | null {
  const width = Math.min(1, aspect) * CELLS,
    height = Math.min(1, 1 / aspect) * CELLS;
  const cols = Math.ceil(width) + 2,
    rows = Math.ceil(height) + 2;
  const dx = new Float32Array(cols * rows),
    dy = new Float32Array(cols * rows);
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;

  function push(cx: number, cy: number, mx: number, my: number, radius: number) {
    const x0 = Math.max(0, Math.floor(cx - radius)),
      x1 = Math.min(cols - 1, Math.ceil(cx + radius)),
      y0 = Math.max(0, Math.floor(cy - radius)),
      y1 = Math.min(rows - 1, Math.ceil(cy + radius));
    if (x0 > x1 || y0 > y1) return;
    // Read the previous field for the whole patch before writing any of it.
    const next: number[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const distance = ((x - cx) ** 2 + (y - cy) ** 2) / radius ** 2;
        const weight = distance < 1 ? (1 - distance) ** 2 : 0;
        const sx = weight * mx,
          sy = weight * my;
        next.push(interpolate(dx, cols, rows, x - sx, y - sy) - sx, interpolate(dy, cols, rows, x - sx, y - sy) - sy);
      }
    }
    for (let y = y0, n = 0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        dx[y * cols + x] = next[n++];
        dy[y * cols + x] = next[n++];
      }
    }
    left = Math.min(left, x0 - 1);
    top = Math.min(top, y0 - 1);
    right = Math.max(right, x1 + 1);
    bottom = Math.max(bottom, y1 + 1);
  }

  for (const { size, points } of nudges) {
    const radius = (size / 100) * CELLS;
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1];
      const mx = (points[i].x - from.x) * width,
        my = (points[i].y - from.y) * height;
      // Short steps keep a fast swipe from folding the photo over itself.
      const steps = Math.ceil(Math.hypot(mx, my) / (radius * 0.25));
      for (let n = 1; n <= steps; n++) push(from.x * width + (mx * n) / steps, from.y * height + (my * n) / steps, (mx / steps) * PRESSURE, (my / steps) * PRESSURE, radius);
    }
  }
  if (left > right) return null;
  const corners = [left, right].flatMap((x) => [top, bottom].map((y) => ({ x: x / width, y: y / height })));
  return { cols, rows, dx, dy, corners };
}

export function warpPhoto(ctx: CanvasRenderingContext2D, field: Field, place: Placement) {
  const box = bounds(
    field.corners.map((p) => toCanvas(p, place)),
    1,
    ctx.canvas.width,
    ctx.canvas.height
  );
  if (!box) return;
  const { cols, rows, dx, dy } = field;
  const { a, b, c, d, dw, dh } = place;
  const scale = Math.max(dw, dh) / CELLS;
  const image = ctx.getImageData(box.x, box.y, box.w, box.h);
  const from = image.data.slice();
  for (let row = 0, p = 0; row < box.h; row++) {
    for (let col = 0; col < box.w; col++, p += 4) {
      const px = box.x + col - place.x,
        py = box.y + row - place.y;
      const gx = (a * px + c * py + dw / 2) / scale,
        gy = (b * px + d * py + dh / 2) / scale;
      const mx = interpolate(dx, cols, rows, gx, gy) * scale,
        my = interpolate(dy, cols, rows, gx, gy) * scale;
      if (mx || my) sample(from, box.w, box.h, col + a * mx + b * my, row + c * mx + d * my, image.data, p);
    }
  }
  ctx.putImageData(image, box.x, box.y);
}
