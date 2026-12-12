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

export function edges(ctx: CanvasRenderingContext2D, detail: number): Point[] {
  const { width: w, height: h } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const result: Point[] = [];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) * 4;
      let delta = 0;
      for (let i = p; i < p + 4; i++) {
        delta += Math.abs(pixels[i - 4] - pixels[i + 4]) + Math.abs(pixels[i - w * 4] - pixels[i + w * 4]);
      }
      if (delta > 350 - detail * 3.25)
        result.push([
          Math.round(((x + (240 - w) / 2) * 10000) / 240) / 10000,
          Math.round(((y + (240 - h) / 2) * 10000) / 240) / 10000
        ]);
    }
  if (result.length < 12) throw Error('未识别到清晰轮廓，请提高细节或更换图片');
  return result.length <= 1400
    ? result
    : Array.from({ length: 1400 }, (_, i) => result[Math.floor((i * result.length) / 1400)]);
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
  c.font = '600 60px "Songti SC","Noto Serif CJK SC","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif';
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
