import { random } from './landscape';
import { lettering } from './media';
import { decodeParticles } from './particlesCodec';
import type { Point, Show } from './show';

type Ember = {
  pigment?: string;
  x: number;
  y: number;
  delay: number;
  heat: number;
  phase: number;
  wind: number;
  fall: number;
  release: number;
  life: number;
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));

// Keep a little darkness between sparks even when the input contains several
// neighbouring edge pixels per stroke. Distances are in CSS pixels.
function scatter(points: Point[], width: number, spacing: number, text: boolean, colors?: (string | undefined)[]) {
  const rand = random(text ? 0.272 : 0.739);
  const cells = new Set<string>();
  const stars: Ember[] = [];
  for (const [i, [u, v]] of points.entries()) {
    const x = (text ? u : u - 0.5) * width,
      y = (text ? v : v - 0.5) * width;
    const key = Math.round(x / spacing) + ',' + Math.round(y / spacing);
    if (cells.has(key)) continue;
    cells.add(key);
    // Use the same local time scale across all show lengths.
    const release = (text ? 5.38 : 3.12) + rand() * 0.46;
    const offset = spacing * (text ? 0.61 : 0.15);
    stars.push({
      pigment: colors?.[i],
      x: x + (rand() - 0.5) * offset,
      y: y + (rand() - 0.5) * offset,
      delay: text ? rand() * 0.18 : (i / points.length) * 0.55 + rand() * 0.035,
      heat: rand(),
      phase: rand() * Math.PI * 2,
      wind: rand() - 0.45,
      fall: 0.68 + rand() * 0.65,
      release,
      life: release + 0.64 + rand() * 0.62
    });
  }
  return stars;
}

export function outlineStars(points: Point[], width: number) {
  return scatter(points, width, Math.max(2.4, width * 0.009), false);
}

type FormationCache = {
  w: number;
  h: number;
  lines: Map<string, Ember[]>;
  portraits: Map<string, Float32Array>;
};

// Carry only assets still in this scene between edits. Reordering six words
// and six photos should require no canvas readbacks or portrait decoding.
export function formations(show: Show, w: number, h: number, previous?: FormationCache) {
  const cache: FormationCache = { w, h, lines: new Map(), portraits: new Map() };
  const oldLines = previous?.w === w && previous.h === h ? previous.lines : undefined;
  const lines = (show.sequence ?? [show.text]).map((value) => {
    if (typeof value !== 'string' || !value.trim()) return;
    let stars = cache.lines.get(value) ?? oldLines?.get(value);
    if (!stars) {
      const letters = lettering(value, w < 620);
      const width = Math.min(w * 0.862, letters.w * 1.3, (h * 0.315 * letters.w) / letters.h);
      const spacing = Math.min(3.8, Math.max(1.43, (width / letters.w) * 3.12));
      stars = scatter(letters.points, width, spacing, true, letters.colors);
    }
    cache.lines.set(value, stars);
    return stars;
  });
  const outlineWidth = Math.min(w * 0.74, h * 0.48);
  const images = show.outlines.map((points) => {
    // Old links still carry simple two-dimensional contours.
    if (typeof points !== 'string') return outlineStars(points, outlineWidth);
    const data = cache.portraits.get(points) ?? previous?.portraits.get(points) ?? decodeParticles(points);
    cache.portraits.set(points, data);
    return data;
  });
  return { lines, images, cache, portraitWidth: Math.min(w * 0.975, h * 0.535) };
}

// All stars start at the same break. A drag-limited flight first fans them
// out; separate burn times and drift keep the silhouette alive as it falls.
export function drawFormation(
  c: CanvasRenderingContext2D,
  stars: Ember[],
  t: number,
  unit: number,
  text: boolean,
  sprite: HTMLCanvasElement,
  gold: HTMLCanvasElement,
  pigment: (rgb: string) => HTMLCanvasElement,
  soft: boolean,
  detail = 2
) {
  if (t < 0 || t > (text ? 7.3 : 5.5)) return;
  const size = Math.min(1.25, Math.max(0.78, unit / 650));
  const jitter = text ? 0.075 : 0.32;
  const speed = unit * (text ? 0.084 : 0.11);
  for (const s of stars) {
    const age = t - s.delay;
    if (age <= 0 || age >= s.life) continue;
    const drift = Math.max(0, age - s.release);
    const flight = 1 - (1 - clamp(age / 0.94)) ** 3;
    const spread = flight * (0.995 + 0.004 * Math.min(age, 3.4) + 0.15 * drift);
    const shimmer = soft ? 0 : Math.sin(s.phase + age * (6 + s.heat * 6));
    const bright = text ? 0.86 + 0.1 * shimmer : soft ? 0.84 : 0.71 + 0.29 * shimmer;
    const alpha = clamp(age * 4) * clamp((s.life - age) * 2.4) * bright;
    const x = spread * s.x + Math.sin(s.phase + age * 2) * jitter + s.wind * speed * drift;
    const y =
      spread * s.y +
      Math.cos(s.phase + age * 2.2) * jitter +
      unit * 0.003 * (age - 1.5) +
      speed * s.fall * drift * drift;
    const image = drift > 0.52 ? gold : s.pigment ? pigment(s.pigment) : s.heat < (text ? 0.155 : 0.17) ? gold : sprite;
    // The faster the motion, the longer the luminous trail.
    const radius = size * (text ? 3.98 * (0.64 + s.heat * 0.75) : 6.8 * (0.62 + s.heat * 0.8));
    if ((age < 0.98 || drift > 0) && (detail > 0 || s.heat > 0.6)) {
      const prev = 1 - (1 - clamp((age - 0.14) / 0.94)) ** 3;
      const dx = (flight - prev) * s.x + s.wind * speed * drift * 0.22;
      const dy = (flight - prev) * s.y + speed * s.fall * drift * 0.27;
      c.globalAlpha = alpha * (text ? 0.09 : 0.28);
      c.beginPath();
      c.moveTo(x - dx, y - dy);
      c.lineTo(x, y);
      c.stroke();
    }
    c.globalAlpha = alpha;
    c.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
    // Keep negative space clear until the silhouette dissolves. Frame
    // budget only affects decoration, never the contour or the lettering.
    if (detail > 0 && s.heat > (drift > 0 ? 0.4 : text ? 0.985 : 0.95)) {
      const spark = (s.phase * 0.73 + age * (0.94 + s.heat * 0.38)) % 1;
      const sx = s.x * 0.08 + s.wind * 15;
      const sy = s.y * 0.08;
      const gravity = unit * 0.095;
      const vx = sx * spark;
      const vy = sy * spark + spark * spark * gravity;
      const k = radius * (0.76 - 0.42 * spark);
      c.globalAlpha = alpha * (1 - spark);
      c.drawImage(gold, x + vx - k, y + vy - k, 2 * k, 2 * k);
      if (s.heat > (text ? 0.92 : 0.5)) {
        // Broken trails give the individual motes depth without outlining a stroke.
        for (let j = 1; j <= detail * 2; j++) {
          const u = spark - j * 0.033;
          if (u <= 0) break;
          const r = k * (1 - j * 0.13);
          c.globalAlpha = alpha * (1 - spark) * (1 - j * 0.19);
          c.drawImage(image, x + sx * u - r, y + sy * u + gravity * u * u - r, 2 * r, 2 * r);
        }
      }
      if (!text) {
        c.globalAlpha = alpha * (soft ? 0.38 : 0.38 + 0.29 * shimmer);
        c.drawImage(image, x - vx * 0.52 - k, y + vy * 0.61 - k, 2 * k, 2 * k);
      }
    }
  }
  c.globalAlpha = 1;
}
