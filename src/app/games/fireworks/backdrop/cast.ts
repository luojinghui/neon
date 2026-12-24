// 会动的角色：只在新编排的作品里使用。人物沿用 figures.ts 的画法，这里负责靠近、牵手、雀跃和受光。
import { random, surface } from '../landscape';
import type { Mood } from '.';
import { boy, girl } from './figures';
import { disc, dot, line, mix, rgba, TAU, type Dot, type Studio } from './kit';

type Pen = CanvasRenderingContext2D;
type Light = { rim: string; shade: string; dim: number; light?: Dot; edge?: number };
const W = 170, T = 140, B = 14;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rest = { near: 0, hold: 0, joy: 0, cheer: 0, light: 0, lit: '#ffffff', jump: 0, set: ['#ffffff'] };
export const stageOf = (mood: Mood) => mood.stage ?? rest;

function sprite(size: number, scale: number, draw: (g: Pen) => void, { rim, shade, dim, light = [1, -0.7], edge = 0.9 }: Light) {
  const r = (size / 100) * scale, g = surface(W * r, (T + B) * r), { width, height } = g.canvas;
  g.scale(r, r);
  g.translate(W / 2, T);
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const contour = (dx: number, dy: number, color: string) => {
    const e = surface(width, height);
    e.drawImage(g.canvas, 0, 0);
    e.globalCompositeOperation = 'destination-out';
    e.drawImage(g.canvas, -dx * r, -dy * r);
    e.globalCompositeOperation = 'source-in';
    e.fillStyle = color;
    e.fillRect(0, 0, width, height);
    return e.canvas;
  };
  // 烟花从头顶照下来时用的亮边，平时不显示。
  const lit = contour(0.5, -1.7, '#fff'), base = contour(light[0] * edge, light[1] * edge, rim);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const fall = g.createLinearGradient(0, height * 0.15, 0, height);
  fall.addColorStop(0, rgba(shade, dim));
  fall.addColorStop(1, rgba(shade, Math.min(0.9, dim + 0.16)));
  g.fillStyle = fall;
  g.fillRect(0, 0, width, height);
  g.globalAlpha = 0.85;
  g.drawImage(base, 0, 0);
  return { body: g.canvas, lit };
}

type Pose = { x: number; y: number; lean?: number; t?: number; flip?: number };
/** 一个角色。poses 大于 1 时按 t（0–1）在几个姿势之间切换，用到哪个才画哪个。 */
export function actor(s: Studio, size: number, light: Light, draw: (g: Pen, t: number) => void, poses = 1) {
  const frames: ReturnType<typeof sprite>[] = [], k = size / 100;
  let tinted: Pen | undefined;
  return (c: Pen, mood: Mood, { x, y, lean = 0, t = 0, flip = 1 }: Pose) => {
    const i = Math.round(t * (poses - 1)), { body, lit } = (frames[i] ??= sprite(size, s.scale, (g) => draw(g, poses > 1 ? i / (poses - 1) : 0), light));
    const { light: glow, lit: color } = stageOf(mood);
    const box = [-(W / 2) * k, -T * k, W * k, (T + B) * k] as const;
    c.save();
    c.translate(x, y);
    c.rotate(lean);
    c.scale(flip, 1);
    c.imageSmoothingQuality = 'high';
    c.drawImage(body, ...box);
    if (glow > 0.02) {
      tinted ??= surface(lit.width, lit.height);
      tinted.globalCompositeOperation = 'copy';
      tinted.drawImage(lit, 0, 0);
      tinted.globalCompositeOperation = 'source-in';
      tinted.fillStyle = mix(color, '#ffffff', 0.45);
      tinted.fillRect(0, 0, lit.width, lit.height);
      c.globalAlpha = Math.min(1, glow * 1.15);
      c.drawImage(tinted.canvas, ...box);
    }
    c.restore();
  };
}
export function shadow(c: Pen, x: number, y: number, r: number) {
  c.globalAlpha = 1;
  disc(c, x, y, r, 'rgba(0,0,0,.34)', r * 0.13);
}

/** 仙女棒的火花，跟着人物移动。 */
export function sparks(g: Pen, t: number, x: number, y: number, size: number) {
  const roll = random(((Math.floor(t * 12) * 0.137) % 1) + 0.01);
  g.save();
  g.globalCompositeOperation = 'lighter';
  dot(g, x, y, size * 6, '#ff9a4a', 0.2 + 0.03 * Math.sin(t * 9));
  dot(g, x, y, size * 1.5, '#ffd088', 0.9);
  for (let i = 0; i < 17; i++) {
    const a = roll() * TAU, r = size * (0.35 + roll() * 0.95), ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
    g.globalAlpha = 0.85;
    line(g, [[x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2], [ex, ey]], i % 3 ? '#ffe0a0' : '#fff6dc', 0.8);
    dot(g, ex, ey, size * 0.17, '#ffdf9a', 0.9);
  }
  g.globalAlpha = 1;
  disc(g, x, y, size * 0.12, '#fffaf0');
  g.restore();
}

const pose = (a: Dot[], b: Dot[], t: number) => a.map((p, i) => [lerp(p[0], b[i][0], t), lerp(p[1], b[i][1], t)]) as [Dot, Dot, Dot];
type Duo = {
  depth: number; x: number; foot: number; size: number; light: Light; sparkler?: boolean;
  her?: Omit<Parameters<typeof girl>[1], 'arms'>; his?: Omit<Parameters<typeof boy>[1], 'arms' | 'pocket'>;
  /** 手里拎着的东西，坐标与人物一致。 */
  carry?: (g: Pen) => void;
};
/** 两个人：看之前隔着一点距离，名字亮起后走近，齐放时牵手靠在一起。 */
export function duo(s: Studio, { depth, x, foot, size, light, sparkler, her = {}, his = {}, carry }: Duo) {
  const him = actor(s, size, light, (g, t) => boy(g, {
    ...his, pocket: 1,
    arms: [pose([[-9.2, -92], [-12.4, -77], [-12.8, -60]], [[-9.2, -92], [-13, -77], [-13.4, -61.5]], t), [[9.2, -92], [14.2, -78], [7.8, -60]]]
  }), 8);
  const she = actor(s, size, light, (g, t) => {
    girl(g, {
      ...her,
      arms: [sparkler ? [[-8, -79], [-13.4, -71], [-19.6, -80]] : [[-8, -79], [-12.6, -69], [-14, -58]], pose([[8, -79], [11.8, -69], [12, -57]], [[8, -79], [11.4, -69.6], [12, -61.5]], t)]
    });
    if (sparkler) line(g, [[-19.6, -79.6], [-24, -90]], '#c9b7c9', 0.6);
    carry?.(g);
  }, 8);
  s.live(depth, (c, t, mood) => {
    const { near, hold, joy } = stageOf(mood);
    const bx = x + size * lerp(lerp(0.47, 0.37, near), 0.29, hold), step = near > 0 && near < 1 ? 0.35 : 0;
    shadow(c, bx, foot, size * 0.14);
    him(c, mood, { x: bx, y: foot - size * 0.008 * Math.abs(Math.sin(t * 5.2)) * Math.max(joy, step), lean: -0.026 * hold, t: hold });
    const lean = 0.05 * hold, hop = size * 0.02 * Math.abs(Math.sin(t * 5.2 + 0.5)) * joy;
    shadow(c, x, foot, size * 0.13);
    she(c, mood, { x, y: foot - hop, lean, t: hold });
    if (sparkler) sparks(c, t, x - size * 0.243 + size * 0.9 * Math.sin(lean), foot - hop - size * 0.905, size * 0.092 * (1 + 0.35 * joy));
  }, { over: true });
  s.frame = { x: x + size * 0.17, y: foot + size * 0.13, tall: size * 1.62, wide: size * 1.2 };
}
