// 画具：天色、图层与各场景共用的画法。场景配色属于插画内容，独立于界面主题。
import { glow, random, shore, surface, type LakeTone, type Layer } from '../landscape';
import type { Mood, View } from '.';
import type { ToneKey } from './choice';

type Pen = CanvasRenderingContext2D;
export type Dot = [number, number];
export type Tone = LakeTone & { lit: string; shade: string; stars: number };
export const TAU = Math.PI * 2;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const hex = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
export const rgb = (color: string) => hex(color).join(',');
export const rgba = (color: string, a: number) => `rgba(${rgb(color)},${a})`;
export const mix = (a: string, b: string, t: number) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

// 每种天色给出：天空五阶、地平线余光、远近山色、水色、云的受光与背光。
export const tones: Record<ToneKey, Tone> = {
  dusk: {
    sky: ['#050619', '#0d1433', '#1f254e', '#4e416b', '#bb7387'], glow: '255,142,88', glowAlpha: 0.68, mist: '255,178,186',
    hills: ['#57415d', '#352e50', '#1d203e', '#10152d', '#080e20'], water: ['#302640', '#151832', '#050819'],
    lit: '#e89a96', shade: '#3a3158', stars: 1
  },
  night: {
    sky: ['#02030d', '#060b22', '#0d1a40', '#17305f', '#33598c'], glow: '96,150,240', glowAlpha: 0.42, mist: '132,170,236',
    hills: ['#2b4470', '#1b2f57', '#11203f', '#0a142b', '#060c1c'], water: ['#1a3158', '#0c1a38', '#040a1a'],
    lit: '#6d92c8', shade: '#152648', stars: 1.7
  },
  aurora: {
    sky: ['#02060f', '#041019', '#07202b', '#0f4147', '#2a7268'], glow: '88,220,170', glowAlpha: 0.34, mist: '130,232,205',
    hills: ['#24545a', '#173b45', '#0e2733', '#081824', '#050f18'], water: ['#174b4e', '#0a2531', '#040d17'],
    lit: '#76c4b4', shade: '#103440', stars: 1.5
  },
  candy: {
    sky: ['#0b0422', '#1c0b42', '#381562', '#7d2f80', '#f585a8'], glow: '255,150,176', glowAlpha: 0.6, mist: '255,176,214',
    hills: ['#8a4290', '#5a2a74', '#371856', '#210f3c', '#140929'], water: ['#5a2a74', '#2a1250', '#0f0626'],
    lit: '#ffa6c4', shade: '#552a78', stars: 0.9
  }
};

// 图层宽高各留 24% 余量，环视时不露边。over 为 true 的图层画在烟花前面。
type Options = { top?: number; bottom?: number; over?: boolean; sky?: boolean };
type Live = (c: Pen, time: number, mood: Mood) => void;
type Item = { depth: number; over: boolean; sky: boolean } & ({ image: HTMLCanvasElement; top: number; size: number } | { draw: Live });
export type Studio = ReturnType<typeof studio>;
/** 一个场景：在画室里铺好远景、动态与前景，地平线都在 73.5% 处。 */
export type Scene = (s: Studio, width: number, height: number, scale: number) => View;

/** alive：新编排的作品里人物会动，画面有前后变化；其余情况保持原来的画面。 */
export function studio(width: number, height: number, scale: number, tone: Tone, alive = false) {
  const w = width * 1.24, h = height * 1.24;
  const items: Item[] = [];
  const s = {
    w, h, H: h * shore, tone, unit: Math.min(w, h), k: Math.min(w, h * 0.75), mirror: 0, pool: 1, shade: 0.44, scale, alive, petals: false,
    // 卡片画窗对准的主体：中心 x、下沿 y、取景高宽，画室坐标。
    frame: undefined as View['focus'],
    // 画面实际可见的左右与下沿。
    left: w * 0.0968, right: w * 0.9032, bottom: h * shore + height * (1 - shore),
    plane(depth: number, { top = 0, bottom = h, over = false, sky = false }: Options = {}) {
      top = Math.max(0, top);
      const layer = surface(w * scale, (bottom - top) * scale);
      layer.scale(scale, scale);
      layer.translate(0, -top);
      items.push({ image: layer.canvas, depth, top, size: bottom - top, over, sky });
      return layer;
    },
    // 借用现成图层，squash 小于 1 时从地平线往下压低。
    image({ canvas, depth, top, height: size }: Layer, squash = 1) {
      items.push({ image: canvas, depth, top: s.H - (s.H - top) * squash, size: size * squash, over: false, sky: false });
    },
    live(depth: number, draw: Live, { over = false, sky = false }: Options = {}) {
      items.push({ draw, depth, over, sky });
    },
    done(): View {
      const paint = (over: boolean) => (c: Pen, x: number, y: number, mood: Mood) => {
        // 系统开启「减少动态效果」时，场景装饰停在同一刻，烟花照常。
        const time = still.matches ? 4 : mood.clock;
        for (const item of items) {
          if (item.over !== over) continue;
          const ox = (width - w) / 2 + x * item.depth;
          const oy = (height - h) * shore + (item.sky ? y * item.depth : y);
          if ('image' in item) c.drawImage(item.image, ox, oy + item.top, w, item.size);
          else {
            c.save();
            c.translate(ox, oy);
            item.draw(c, time, mood);
            c.restore();
          }
        }
      };
      const { frame } = s;
      return {
        back: paint(false), front: paint(true), mirror: s.mirror, pool: s.pool, shade: s.shade, petals: s.petals,
        focus: frame && {
          ...frame, x: frame.x + (width - w) / 2, y: frame.y + (height - h) * shore,
          before: frame.before && { ...frame.before, x: frame.before.x + (width - w) / 2 }
        }
      };
    }
  };
  return s;
}

const dots = new Map<string, HTMLCanvasElement>();
// 灯光、荧光棒等动态光点共用的贴图。
export function dot(c: Pen, x: number, y: number, r: number, color: string, alpha = 1) {
  let image = dots.get(color);
  if (!image) {
    const g = surface(64, 64);
    glow(g, 32, 32, 32, rgb(color), 1);
    image = g.canvas;
    dots.set(color, image);
  }
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.drawImage(image, x - r, y - r, r * 2, r * 2);
}

type Fill = string | CanvasGradient;
export function shape(c: Pen, points: Dot[], fill: Fill) {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}
export function disc(c: Pen, x: number, y: number, r: number, fill: Fill, ry = r) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, TAU);
  c.fill();
}
export function line(c: Pen, points: Dot[], color: string, width: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

type Sky = { moon?: Dot | null; sun?: number; seed?: number; stars?: number };
export function sky(s: Studio, { moon = [0.76, 0.26], sun = 0.4, seed = 0.31, stars = 1 }: Sky = {}) {
  const { w, h, H, unit, tone } = s;
  const c = s.plane(0.24, { sky: true });
  const rand = random(seed);
  const fill = c.createLinearGradient(0, 0, 0, H);
  tone.sky.forEach((color, i) => fill.addColorStop([0, 0.34, 0.68, 0.89, 1][i], color));
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * sun, H);
  c.scale(3, 0.55);
  glow(c, 0, 0, h * 0.4, tone.glow, tone.glowAlpha);
  c.restore();
  for (let i = 0; i < 190; i++) {
    const x = rand() * w;
    glow(c, x, (0.5 - (0.4 * x) / w + (rand() + rand() - 1) * 0.2) * h, rand() * unit * 0.13 + 1, tone.mist, rand() * 0.03);
  }
  for (let i = 0; i < ((w * h) / 620) * stars * tone.stars; i++) {
    const x = rand() * w, y = rand() * H, r = rand() ** 6 + 0.32;
    c.fillStyle = `rgba(238,240,255,${(rand() * 0.7 + 0.12) * (1 - y / H)})`;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    if (r > 1.22) glow(c, x, y, 7, '200,218,255', 0.4 * (1 - y / H));
  }
  if (moon) {
    const [mx, my] = [w * moon[0], h * moon[1]], r = Math.max(9, unit * 0.019);
    glow(c, mx, my, r * 7, tone.mist, 0.26);
    const m = surface(r * 12, r * 12);
    m.scale(3, 3);
    disc(m, r * 2, r * 2, r, '#fff4dc');
    m.globalCompositeOperation = 'destination-out';
    disc(m, r * 2.42, r * 1.69, r, '#000');
    c.drawImage(m.canvas, mx - r * 2, my - r * 2, r * 4, r * 4);
  }
  if (tone === tones.aurora) aurora(s);
  return c;
}

let ray: HTMLCanvasElement | undefined;
// 极光：光带先画在 96×72 的小图上，再平滑放大，边缘柔和且每帧开销很小。
export function aurora(s: Studio) {
  if (!ray) {
    const c = surface(1, 64);
    const fill = c.createLinearGradient(0, 0, 0, 64);
    fill.addColorStop(0, 'rgba(150,110,255,0)');
    fill.addColorStop(0.4, 'rgba(120,130,255,.26)');
    fill.addColorStop(0.7, 'rgba(70,235,170,.8)');
    fill.addColorStop(0.82, 'rgba(120,255,200,.75)');
    fill.addColorStop(1, 'rgba(90,240,180,0)');
    c.fillStyle = fill;
    c.fillRect(0, 0, 1, 64);
    ray = c.canvas;
  }
  const beam = ray;
  const { w, h } = s, N = 96, M = 72, small = surface(N, M);
  const paint = (t: number) => {
    small.globalCompositeOperation = 'source-over';
    small.globalAlpha = 1;
    small.clearRect(0, 0, N, M);
    small.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++)
      for (let i = 0; i < N; i++) {
        const u = i / N;
        const y = M * (0.52 + band * 0.17 + 0.09 * Math.sin(u * 5 + band * 2 + t * 0.12) + 0.035 * Math.sin(u * 11 - t * 0.2 + band));
        const tall = M * (0.36 + 0.1 * Math.sin(u * 8 + band * 4 + t * 0.17));
        small.globalAlpha = Math.max(0, 0.095 + 0.072 * Math.sin(u * 6 - t * 0.22 + band * 3) + 0.03 * Math.sin(u * 34 + t * 0.5)) * (1 - band * 0.22);
        small.drawImage(beam, i, y - tall, 1, tall);
      }
  };
  let drawn = false;
  s.live(0.24, (c, t, { detail }) => {
    // 掉帧到最低档时极光停在最后一刻，不再逐条重画。
    if (detail || !drawn) paint(t);
    drawn = true;
    c.globalCompositeOperation = 'lighter';
    c.imageSmoothingQuality = 'high';
    c.drawImage(small.canvas, 0, h * 0.04, w, h * 0.56);
  }, { sky: true });
}

// 积云：由远到近叠放圆团，上缘受光，底部融进暮色。
export function clouds(s: Studio, list: number[][], seed = 0.2) {
  const { w, H, k, tone } = s;
  const c = s.plane(0.42, { top: H - k * 0.62, bottom: H + 2 });
  const rand = random(seed);
  for (const [u, up, size, alpha = 0.9] of list) {
    const r = size * k, W = r * 3.4, T = r * 1.9;
    const m = surface(W * 2, T * 2);
    m.scale(2, 2);
    // 先拼出整朵云的轮廓，再整体上色，团块之间不留描边。
    for (let i = 0; i < 40; i++) {
      const a = (i + rand()) / 40, dome = Math.sin(a * Math.PI) ** 1.2;
      const pr = r * (0.13 + 0.3 * dome * (0.5 + rand() * 0.5));
      disc(m, W * (0.12 + a * 0.76), T * (0.86 - 0.5 * dome * rand()), pr, '#fff');
    }
    m.globalCompositeOperation = 'source-atop';
    const body = m.createLinearGradient(0, T * 0.08, 0, T * 0.95);
    body.addColorStop(0, mix(tone.shade, tone.lit, 0.92));
    body.addColorStop(0.45, mix(tone.shade, tone.lit, 0.5));
    body.addColorStop(1, mix(tone.shade, tone.lit, 0.24));
    m.fillStyle = body;
    m.fillRect(0, 0, W, T);
    for (let i = 0; i < 34; i++) {
      const a = (rand() + rand()) / 2, y = 0.3 + rand() * 0.6;
      glow(m, W * (0.12 + a * 0.76), T * y, r * (0.16 + rand() * 0.24), rgb(i % 3 ? mix(tone.shade, tone.lit, 0.3) : tone.lit), 0.34);
    }
    m.globalCompositeOperation = 'destination-out';
    const fade = m.createLinearGradient(0, T * 0.5, 0, T);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(1, '#000');
    m.fillStyle = fade;
    m.fillRect(0, 0, W, T);
    c.globalAlpha = alpha;
    c.drawImage(m.canvas, w * u - W / 2, H - up * k - T, W, T);
  }
  c.globalAlpha = 1;
}

type Ridge = { rise: number; rough?: number; color: Fill; seed: number; valley?: number };
export function ridge(c: Pen, s: Studio, { rise, rough = 0.4, color, seed, valley = 0.5 }: Ridge) {
  const { w, k, H: base } = s;
  const rand = random(seed);
  const phase = rand() * 40;
  let jitter = 0;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, base + 4);
  for (let x = 0; x <= w + 2; x += 1.5) {
    const u = x / w;
    jitter = jitter * 0.95 + rand() - 0.5;
    const wave = [1, 2.3, 5.1, 11, 23].reduce((sum, n) => sum + Math.sin(n * (u * 7 + phase)) / n, 0);
    const away = (1 - valley) + valley * Math.min(1, Math.abs(u - 0.5) * 2.2) ** 1.5;
    c.lineTo(x, base - k * rise * away * (0.62 + rough * wave) - jitter * rough);
  }
  c.lineTo(w, base + 4);
  c.fill();
}

const warm = ['#ffd089', '#ffbe70', '#ffe4b0', '#ffd089', '#9fd4ff', '#ff9ec4'];
type Skyline = {
  base: number;
  low: number;
  high: number;
  wide: number;
  color: string;
  seed: number;
  lights: number;
  size: number;
  frame?: number;
  deep?: number;
  edge?: number;
};
export function skyline(c: Pen, s: Studio, { base, low, high, wide, color, seed, lights, size, frame = 0.55, deep = 0, edge = 0 }: Skyline) {
  const { w, k } = s;
  const rand = random(seed);
  for (let x = -20; x < w; ) {
    const bw = k * wide * (0.5 + rand());
    const u = (x + bw / 2) / w;
    const lift = 1 - frame + frame * Math.min(1, Math.abs(u - 0.5) * 2.3);
    const bh = k * (low + (high - low) * rand() ** 1.3) * lift;
    const top = base - bh;
    const body = c.createLinearGradient(0, top, 0, base + deep);
    body.addColorStop(0, mix(color, s.tone.lit, 0.05 + edge));
    body.addColorStop(1, color);
    c.fillStyle = body;
    c.fillRect(x, top, bw, bh + deep);
    const kind = rand();
    if (kind > 0.72) c.fillRect(x + bw * 0.25, top - k * 0.012, bw * 0.5, k * 0.013);
    if (kind < 0.16) {
      c.fillRect(x + bw * 0.5, top - k * 0.05, Math.max(1, size * 0.5), k * 0.05);
      glow(c, x + bw * 0.5, top - k * 0.05, size * 5, '255,96,96', 0.9);
    }
    if (edge) {
      c.fillStyle = rgba(s.tone.lit, 0.32);
      c.fillRect(x, top, bw, 0.8);
    }
    const gapX = size * 2.5, gapY = size * 3.1;
    const busy = lights * (0.4 + rand() * 1.2);
    for (let yy = top + gapY; yy < base + deep - size; yy += gapY)
      for (let xx = x + gapX * 0.7; xx < x + bw - gapX * 0.6; xx += gapX) {
        if (rand() > busy) continue;
        c.globalAlpha = 0.35 + rand() * 0.6;
        c.fillStyle = warm[Math.floor(rand() * warm.length)];
        c.fillRect(xx, yy, size, size * 1.25);
      }
    c.globalAlpha = 1;
    x += bw * (0.86 + rand() * 0.2);
  }
}
