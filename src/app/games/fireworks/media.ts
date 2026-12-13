import { characters } from '@/lib/fireworksText';
import { surface } from './landscape';
import { duration, type Point } from './show';

export function thumbnail(image: HTMLImageElement) {
  const scale = 240 / Math.max(image.naturalWidth, image.naturalHeight);
  const w = Math.max(1, Math.round(image.naturalWidth * scale)),
    h = Math.max(1, Math.round(image.naturalHeight * scale));
  const ctx = surface(w, h);
  ctx.drawImage(image, 0, 0, w, h);
  return ctx;
}

export function edges(ctx: CanvasRenderingContext2D, detail: number, mask?: Uint8Array): Point[] {
  const { width: w, height: h } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const light = new Float32Array(w * h);
  const strength = new Float32Array(w * h);
  const direction = new Int16Array(w * h);
  const silhouette: number[] = [];
  const features: number[] = [];
  for (let i = 0; i < light.length; i++) {
    const p = i * 4;
    light[i] = pixels[p] * 0.299 + pixels[p + 1] * 0.587 + pixels[p + 2] * 0.114;
  }

  // Trace the subject boundary independently of contrast. Use Sobel gradients
  // inside it, keeping alpha edges for transparent drawings and stickers.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (mask && !mask[i]) continue;
      if (mask && !(mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w])) {
        silhouette.push(i);
        continue;
      }
      const a = light[i + w + 1] - light[i - w - 1];
      const b = light[i - w + 1] - light[i + w - 1];
      let dx = a + b + 2 * (light[i + 1] - light[i - 1]);
      let dy = a - b + 2 * (light[i + w] - light[i - w]);
      const p = i * 4 + 3;
      const ax = 4 * (pixels[p + 4] - pixels[p - 4]);
      const ay = 4 * (pixels[p + w * 4] - pixels[p - w * 4]);
      if (ax * ax + ay * ay > dx * dx + dy * dy) {
        dx = ax;
        dy = ay;
      }
      strength[i] = Math.hypot(dx, dy);
      if (Math.abs(dx) > Math.abs(dy) * 2) direction[i] = 1;
      else if (Math.abs(dy) > Math.abs(dx) * 2) direction[i] = w;
      else direction[i] = dx * dy > 0 ? w + 1 : w - 1;
    }
  }

  // Non-maximum suppression turns thick edges into single lines. Reserve the
  // point budget for the silhouette before selecting the strongest details.
  const threshold = 12 + (100 - detail) * (mask ? 1.4 : 2.4);
  for (let i = 0; i < strength.length; i++) {
    const d = direction[i];
    if (strength[i] >= threshold && strength[i] > strength[i - d] && strength[i] >= strength[i + d]) features.push(i);
  }
  const limit = 1400;
  const outline = silhouette.length <= limit ? silhouette :
    Array.from({ length: limit }, (_, i) => silhouette[Math.floor(i * silhouette.length / limit)]);
  features.sort((a, b) => strength[b] - strength[a]);
  // Avoid spending all the sparks on adjacent high-contrast pixels (hair,
  // clothing). Coarser cells leave more room for quieter features like eyes.
  const spacing = 4 - detail * 0.03;
  const cell = (i: number) => Math.floor((i % w) / spacing) + w * Math.floor(Math.floor(i / w) / spacing);
  const occupied = new Set(outline.map(cell));
  const points = [...outline];
  for (const i of features) {
    if (points.length === limit) break;
    const key = cell(i);
    if (occupied.has(key)) continue;
    occupied.add(key);
    points.push(i);
  }
  if (points.length < 12) throw Error('未识别到清晰轮廓，请提高细节或更换图片');
  return points.map((i) => [
    Math.round((((i % w) + (240 - w) / 2) * 10000) / 240) / 10000,
    Math.round(((Math.floor(i / w) + (240 - h) / 2) * 10000) / 240) / 10000
  ]);
}

export function lettering(text: string, narrow: boolean) {
  const chars = characters(text);
  const limit = narrow ? 8 : 12;
  const rows = [];
  for (let i = 0; i < chars.length; i += limit) rows.push(chars.slice(i, i + limit).join(''));
  const w = 72 * Math.max(1, Math.min(limit, chars.length)) + 12;
  const h = Math.max(1, rows.length) * 84;
  const c = surface(w, h);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `600 60px ${getComputedStyle(document.body).fontFamily}`;
  c.fillStyle = '#ffffff';
  rows.forEach((line, i) => c.fillText(line, w / 2, (i + 0.5) * 84, w - 8));
  const pixels = c.getImageData(0, 0, w, h).data;
  const points: Point[] = [];
  const colors: (string | undefined)[] = [];
  // Quantise coloured emoji to a tiny sprite palette. Dark details (eyes, mouths)
  // remain gaps in the sparks. Plain white glyphs follow the selected colour.
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const p = (y * w + x) * 4;
      if (pixels[p + 3] < 90) continue;
      const r = pixels[p],
        g = pixels[p + 1],
        b = pixels[p + 2];
      const high = Math.max(r, g, b);
      if (high < 62) continue;
      const channel = (n: number) => Math.round((3 * n) / high) * 85;
      points.push([x / w - 0.5, (y - h / 2) / w]);
      colors.push(high - Math.min(r, g, b) > 30 ? [channel(r), channel(g), channel(b)].join(',') : undefined);
    }
  return { points, colors, w, h };
}

// Detect onsets from short-window energy changes. Leave smooth tracks on the fallback tempo.
export function analyse(buffer: AudioBuffer) {
  const data = buffer.getChannelData(0),
    step = Math.round(buffer.sampleRate * 0.04);
  const beats: number[] = [];
  let base = 0;
  for (let i = 0; i < Math.min(data.length, buffer.sampleRate * duration); i += step) {
    let power = 0;
    for (let j = i; j < Math.min(i + step, data.length); j += 4) power += data[j] * data[j];
    const t = i / buffer.sampleRate;
    if (power > Math.max(step * 0.0002, base * 1.55) && t - (beats.at(-1) ?? -1) > 0.26) beats.push(t);
    base = base * 0.74 + power * 0.26;
  }
  if (beats.length < 4) return [];
  const loop = beats.slice();
  for (let start = buffer.duration; start < duration; start += buffer.duration) {
    for (const beat of loop) {
      const at = start + beat;
      if (at >= duration) break;
      if (at - beats[beats.length - 1] > 0.2) beats.push(at);
    }
  }
  return beats;
}
