import type { Beauty } from './beauty';
import type { Point } from './image';
import { bounds, sample } from './warp';

export type Face = Point[];

// Lipstick pigments are artwork colours, independent of the UI theme.
export const shades = [
  ['#b4585a', '豆沙'],
  ['#c01425', '正红'],
  ['#e3604a', '珊瑚'],
  ['#cc3d6b', '玫瑰'],
  ['#a0452c', '枫叶'],
  ['#74203c', '梅子']
] as const;

// MediaPipe face mesh indices.
const OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const BRIDGE = 168;
const CHIN = 152;
const JAWS = [58, 288];

const smooth = (n: number) => {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
};

/**
 * Tint pixels with a pigment. Shading comes from the photo, so creases and
 * gloss survive. The mask is RGBA and only its alpha channel is used.
 */
export function tint(data: Uint8ClampedArray, mask: Uint8ClampedArray, color: string, amount: number) {
  const luma = (p: number) => 0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2];
  let total = 0,
    weight = 0;
  for (let p = 0; p < data.length; p += 4) {
    total += luma(p) * mask[p + 3];
    weight += mask[p + 3];
  }
  if (!weight) return;
  const mean = Math.max(12, total / weight);
  const pigment = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  // Partly follow the scene exposure, otherwise lips glow in dark photos.
  const exposure = 1 / Math.sqrt(mean * 118);
  for (let p = 0; p < data.length; p += 4) {
    const alpha = (mask[p + 3] / 255) * amount;
    if (!alpha) continue;
    const l = luma(p);
    const gloss = Math.max(0, l - mean * 1.2) * 0.5;
    for (let c = 0; c < 3; c++) data[p + c] += alpha * (pigment[c] * l * exposure + gloss - data[p + c]);
  }
}

function paintLips(ctx: CanvasRenderingContext2D, face: Face, color: string, amount: number) {
  const outer = OUTER.map((i) => face[i]);
  const feather = Math.max(1, Math.hypot(face[291].x - face[61].x, face[291].y - face[61].y) * 0.06);
  const box = bounds(outer, feather * 2, ctx.canvas.width, ctx.canvas.height);
  if (!box) return;
  const mask = document.createElement('canvas');
  mask.width = box.w;
  mask.height = box.h;
  const pen = mask.getContext('2d')!;
  // Only the shadow lands on the canvas: a feathered edge without ctx.filter, which older Safari lacks.
  const away = box.w * 3;
  pen.shadowColor = '#000';
  pen.shadowBlur = feather;
  pen.shadowOffsetX = away;
  pen.beginPath();
  for (const ring of [outer, INNER.map((i) => face[i])]) {
    ring.forEach((p, i) => {
      const next = ring[(i + 1) % ring.length];
      const x = (p.x + next.x) / 2 - box.x - away,
        y = (p.y + next.y) / 2 - box.y;
      if (i) pen.quadraticCurveTo(p.x - box.x - away, p.y - box.y, x, y);
      else pen.moveTo(x, y);
    });
    const [first, next] = ring;
    pen.quadraticCurveTo(first.x - box.x - away, first.y - box.y, (first.x + next.x) / 2 - box.x - away, (first.y + next.y) / 2 - box.y);
    pen.closePath();
  }
  // Even-odd keeps teeth untouched when the mouth is open.
  pen.fill('evenodd');
  const image = ctx.getImageData(box.x, box.y, box.w, box.h);
  tint(image.data, pen.getImageData(0, 0, box.w, box.h).data, color, amount);
  ctx.putImageData(image, box.x, box.y);
  mask.width = 0;
}

/**
 * Pull the cheeks and jaw towards the face axis. The shift is zero at the axis,
 * above the eyes and outside the face, and never folds, so no seams appear.
 */
export function slimFace(ctx: CanvasRenderingContext2D, face: Face, amount: number) {
  const { width, height } = ctx.canvas;
  const origin = face[BRIDGE];
  const down = { x: face[CHIN].x - origin.x, y: face[CHIN].y - origin.y };
  const length = Math.hypot(down.x, down.y);
  if (length < 8) return;
  const vx = down.x / length,
    vy = down.y / length;
  const sides = JAWS.map((i) => (face[i].x - origin.x) * vy - (face[i].y - origin.y) * vx);
  // A turned head has one narrow cheek. Keep its warp wide enough to stay smooth.
  const left = Math.max(length * 0.35, -Math.min(...sides)),
    right = Math.max(length * 0.35, ...sides);
  const reach = 1.9,
    depth = 1.6;
  const corners = [-left * reach, right * reach].flatMap((s) => [0, length * depth].map((v) => ({ x: origin.x + s * vy + v * vx, y: origin.y - s * vx + v * vy })));
  const box = bounds(corners, 1, width, height);
  if (!box) return;
  const image = ctx.getImageData(box.x, box.y, box.w, box.h);
  const { data } = image;
  const from = data.slice();
  for (let row = 0, p = 0; row < box.h; row++) {
    for (let col = 0; col < box.w; col++, p += 4) {
      const dx = box.x + col - origin.x,
        dy = box.y + row - origin.y;
      const v = (dx * vx + dy * vy) / length;
      if (v <= 0 || v >= depth) continue;
      const s = dx * vy - dy * vx;
      const half = s < 0 ? left : right;
      const t = Math.abs(s) / half;
      if (!t || t >= reach) continue;
      const across = t < 1 ? smooth(t) : 1 - smooth((t - 1) / (reach - 1));
      const along = smooth(v / 0.55) * (1 - smooth((v - 1) / (depth - 1)));
      const shift = Math.sign(s) * half * amount * 0.16 * across * along;
      sample(from, box.w, box.h, col + shift * vy, row - shift * vx, data, p);
    }
  }
  ctx.putImageData(image, box.x, box.y);
}

/** Faces are in canvas pixels. Paint before warping so the colour follows the lips. */
export function applyMakeup(ctx: CanvasRenderingContext2D, faces: Face[], { slim, lip, shade }: Beauty) {
  for (const face of faces) {
    if (lip) paintLips(ctx, face, shade, lip * 0.009);
    if (slim) slimFace(ctx, face, slim / 100);
  }
}
