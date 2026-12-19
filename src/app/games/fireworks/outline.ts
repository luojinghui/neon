import type { Point } from './show';

export type OutlineMode = 'auto' | 'silhouette' | 'lines';
const limit = 1400;

function frame(w: number, h: number) {
  const border: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) border.push(i * 4);
  }
  return border;
}

// Stickers and solid-backdrop graphics already have a precise boundary.
// Avoid loading the segmentation model or mistaking a drawing for a face.
export function needsPortrait(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  const border = frame(width, height);
  if (border.filter((p) => data[p + 3] < 32).length > border.length * 0.4) return false;
  return border.some((p) => data[p] !== data[0] || data[p + 1] !== data[1] || data[p + 2] !== data[2]);
}

// A uniform frame gives us a background colour even when the subject touches
// one corner. Never infer a cutout from a busy photograph's average colour.
function subject(image: ImageData, detail: number, portrait?: Uint8Array) {
  const { width: w, height: h, data } = image;
  const border = frame(w, h);
  const mask = new Uint8Array(w * h);
  if (border.filter((p) => data[p + 3] < 32).length > border.length * 0.4) {
    for (let i = 0; i < mask.length; i++) mask[i] = Number(data[i * 4 + 3] > 160 - detail);
    return mask;
  }
  if (portrait?.length === mask.length) return portrait;

  const [r, g, b] = [0, 1, 2].map((c) =>
    border.map((p) => data[p + c]).sort((a, b) => a - b)[Math.floor(border.length / 2)]
  );
  const threshold = (38 - detail * 0.34) ** 2;
  const foreground = (p: number) =>
    (data[p] - r) ** 2 + (data[p + 1] - g) ** 2 + (data[p + 2] - b) ** 2 > threshold;
  if (border.filter(foreground).length > border.length * 0.28) return;
  for (let i = 0; i < mask.length; i++) mask[i] = Number(foreground(i * 4));
  return mask;
}

// Trace every component, including cutouts and disconnected subjects. Thin
// lines survive because a diagonal neighbour counts for connectivity.
function paths(field: Float32Array, w: number, high: number, minLength: number) {
  const offsets = [-w - 1, -w + 1, w - 1, w + 1, -w, w, -1, 1];
  const lines: { pixels: number[]; score: number }[] = [];
  for (let start = 0; start < field.length; start++) {
    if (field[start] < high) continue;
    const stack = [start];
    const pixels: number[] = [];
    let score = 0;
    while (stack.length) {
      const i = stack.pop()!;
      if (!field[i]) continue;
      score += field[i];
      field[i] = 0;
      pixels.push(i);
      // Both edge fields have a zero border, so these cannot wrap rows.
      for (const d of offsets) if (field[i + d]) stack.push(i + d);
    }
    if (pixels.length >= minLength) lines.push({ pixels, score });
  }
  return lines.sort((a, b) => b.score - a.score);
}

function sample(lines: ReturnType<typeof paths>, w: number, spacing: number, budget: number) {
  const result: number[] = [];
  const total = lines.reduce((sum, line) => sum + line.pixels.length, 0);
  const step = Math.max(spacing, total / budget);
  for (const { pixels } of lines) {
    // Accumulate distance along the curve instead of subsampling scan lines.
    // At a branch, restart at the next actual pixel rather than drawing a chord.
    let distance = 0;
    let last = pixels[0];
    for (const i of pixels) {
      const jump = Math.abs(i - last);
      if (jump === 1 || jump === w) distance += 1;
      else if (jump === w + 1 || jump === w - 1) distance += Math.SQRT2;
      else distance = step;
      if (distance >= step) {
        result.push(i);
        distance -= step;
      }
      last = i;
    }
  }
  if (result.length <= budget) return result;
  return Array.from({ length: budget }, (_, j) => result[Math.floor((j * result.length) / budget)]);
}

// Sobel on premultiplied channels preserves edges between equally bright
// colours. Hysteresis follows weaker connected edges from strong seeds.
function features(image: ImageData, detail: number, mask?: Uint8Array) {
  const { width: w, height: h, data } = image;
  const light = new Float32Array(w * h);
  const strength = new Float32Array(w * h);
  const direction = new Int16Array(w * h);
  const polarity = new Int8Array(w * h);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < light.length; i++) {
      const a = data[i * 4 + 3];
      light[i] = c === 3 ? a : (data[i * 4 + c] * a) / 255;
    }
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (mask && !(mask[i] && mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w])) continue;
        const a = light[i + w + 1] - light[i - w - 1];
        const b = light[i - w + 1] - light[i + w - 1];
        const dx = a + b + 2 * (light[i + 1] - light[i - 1]);
        const dy = a - b + 2 * (light[i + w] - light[i - w]);
        const power = dx * dx + dy * dy;
        if (power <= strength[i]) continue;
        strength[i] = power;
        polarity[i] = Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy);
        if (Math.abs(dx) > Math.abs(dy) * 2) direction[i] = 1;
        else if (Math.abs(dy) > Math.abs(dx) * 2) direction[i] = w;
        else direction[i] = dx * dy > 0 ? w + 1 : w - 1;
      }
    }
  }
  const high = 12 + (100 - detail) * (mask ? 1.4 : 2.4);
  const thin = new Float32Array(w * h);
  for (let i = 0; i < strength.length; i++) {
    const d = direction[i];
    // Opposing gradients belong to different sides of a thin stroke.
    const peak = strength[i] > strength[i - d] || polarity[i] !== polarity[i - d];
    if (strength[i] >= (high * 0.45) ** 2 && peak && strength[i] >= strength[i + d]) {
      thin[i] = Math.sqrt(strength[i]);
    }
  }
  return paths(thin, w, high, Math.round(13 - detail * 0.1));
}

export function edges(
  ctx: CanvasRenderingContext2D,
  detail: number,
  mode: OutlineMode = 'auto',
  portrait?: Uint8Array
): Point[] {
  const { width: w, height: h } = ctx.canvas;
  const image = ctx.getImageData(0, 0, w, h);
  const mask = mode === 'lines' ? undefined : subject(image, detail, portrait);
  const points: number[] = [];
  if (mask) {
    const boundary = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (mask[i] && !(mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w])) boundary[i] = 1;
      }
    }
    const lines = paths(boundary, w, 1, Math.round(11 - detail * 0.07));
    points.push(...sample(lines, w, 2.1 - detail * 0.012, limit));
  }
  const face = mask && mask === portrait;
  if (mode !== 'silhouette' && (points.length < 12 || face) && points.length < limit) {
    const lines = features(image, detail, face ? mask : undefined);
    const budget = Math.min(limit - points.length, face ? Math.round(160 + 6 * detail) : limit);
    points.push(...sample(lines, w, 3.2 - detail * 0.022, budget));
  }
  if (points.length < 12) throw Error('轮廓不清晰，请尝试线稿、提高细节或换图');
  const size = Math.max(w, h);
  const unit = (p: number, length: number) => Math.round((((size - length) / 2 + p + 0.5) / size) * 10000) / 10000;
  return points.map((i) => [unit(i % w, w), unit(Math.floor(i / w), h)]);
}
