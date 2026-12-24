import { characters } from '@/lib/fireworksText';
import { surface } from './landscape';
import type { Point } from './show';

export { edges, type OutlineMode } from './outline';
export { analyse } from './rhythm';

export function thumbnail(
  image: HTMLImageElement | HTMLCanvasElement,
  crop?: { x: number; y: number; w: number; h: number },
  size = 480
) {
  const region = crop ?? {
    x: 0,
    y: 0,
    w: 'naturalWidth' in image ? image.naturalWidth : image.width,
    h: 'naturalHeight' in image ? image.naturalHeight : image.height
  };
  const scale = size / Math.max(region.w, region.h);
  const w = Math.max(1, Math.round(region.w * scale)),
    h = Math.max(1, Math.round(region.h * scale));
  const ctx = surface(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, region.x, region.y, region.w, region.h, 0, 0, w, h);
  return ctx;
}

/** 解码本机音乐，只取前两分钟。 */
export async function decodeSong(context: BaseAudioContext, file: Blob) {
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  if (buffer.duration <= 120) return buffer;
  const { sampleRate, numberOfChannels } = buffer;
  const clip = context.createBuffer(numberOfChannels, sampleRate * 120, sampleRate);
  for (let ch = 0; ch < numberOfChannels; ch++) clip.getChannelData(ch).set(buffer.getChannelData(ch).subarray(0, clip.length));
  return clip;
}

// At most 24 graphemes. Balance measured widths across all rows, favouring
// pauses over hard breaks in words and avoiding isolated closing punctuation.
function wrap(c: CanvasRenderingContext2D, text: string, limit: number) {
  const chars = characters(text.trim()).slice(0, 24);
  const widths = chars.map((ch) => c.measureText(ch).width / 60);
  const cost = Array(chars.length + 1).fill(Infinity);
  const next: number[] = [];
  cost[chars.length] = 0;
  for (let i = chars.length - 1; i >= 0; i--) {
    let width = 0;
    for (let j = i + 1; j <= chars.length; j++) {
      width += widths[j - 1];
      if (width > limit + 0.05 && j > i + 1) break;
      const end = chars[j - 1];
      const start = chars[j] ?? '';
      let penalty = (limit - width) ** 2 + 25;
      if (j - i === 1) penalty += 45;
      if (/[，。！？、；：）】》”’.,!?;:)]/.test(start) || /[（【《“‘(]/.test(end)) penalty += 130;
      if (/[a-z0-9]/i.test(end) && /[a-z0-9]/i.test(start)) penalty += 55;
      if (/[，。！？、；：.,!?;:\s]/.test(end)) penalty -= 14;
      if (cost[j] + penalty < cost[i]) {
        cost[i] = cost[j] + penalty;
        next[i] = j;
      }
    }
  }
  const rows = [];
  for (let i = 0; i < chars.length; i = next[i]) {
    const line = chars.slice(i, next[i]).join('').trim();
    if (line) rows.push(line);
  }
  return rows;
}

export function lettering(text: string, narrow: boolean) {
  const c = surface(1, 1);
  const font = '600 60px "Kaiti SC", "STKaiti", "Songti SC", "Noto Serif CJK SC", "PingFang SC", "Microsoft YaHei", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  c.font = font;
  const rows = wrap(c, text, narrow ? 8 : 12);
  const w = Math.ceil(Math.max(60, ...rows.map((line) => c.measureText(line).width))) + 24;
  const h = Math.max(1, rows.length) * 84;
  c.canvas.width = w;
  c.canvas.height = h;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = font;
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
