import { characters } from '@/lib/fireworksText';
import type { Ending } from './show';
import { surface } from './landscape';
import { drawSky } from './finaleSky';
import { drawShapes } from './finaleShapes';
import { clamp, ease, seeded } from './finaleSparks';

// Age is a normalized 0..7.8 second clock shared by all show lengths and previews.
export function drawStoryEnding(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  age: number,
  style: Ending,
  color: string,
  soft: boolean,
  emoji = '💖'
) {
  if (style === 'none' || !(w > 0 && h > 0 && age > 0 && age < 7.8)) return;
  if (style === 'emoji') return burst(ctx, w, h, age, emoji || '💖', soft);
  const tint = /^#[0-9a-f]{6}$/i.test(color) ? color : '#ff91aa';
  if (style === 'butterfly' || style === 'flower' || style === 'rings') drawShapes(ctx, w, h, age, style, tint, soft);
  else drawSky(ctx, w, h, age, style, tint, soft);
}

export function signOff(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, sign?: string) {
  if (!sign || time < 2.0) return;
  const rise = clamp((time - 2) / 1.05);
  const opacity = rise * rise * (3 - 2 * rise) * clamp((7.74 - time) / 1.08);
  if (opacity <= 0) return;
  const fontSize = Math.max(15, Math.min(32, w * 0.054, h * 0.043));
  ctx.save();
  ctx.translate(w / 2, h * 0.586 + (1 - rise) * 8);
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = '500 ' + fontSize + 'px "Songti SC", "STSong", "Noto Serif CJK SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.letterSpacing = fontSize * 0.14 + 'px';
  ctx.globalAlpha = opacity * 0.97;
  ctx.shadowColor = '#ffc5989e';
  ctx.shadowBlur = 13;
  ctx.fillStyle = '#fff1d9';
  ctx.fillText(sign, 0, 0, w * 0.82);
  ctx.translate(0, fontSize * 1.42);
  const half = fontSize * 2.48;
  const tint = ctx.createLinearGradient(-half, 0, half, 0);
  tint.addColorStop(0, '#ffc79400');
  tint.addColorStop(0.5, '#ffd8acbd');
  tint.addColorStop(1, '#ffc79400');
  ctx.fillStyle = tint;
  ctx.fillRect(-half, 0, half - 9, 0.85);
  ctx.fillRect(9, 0, half - 9, 0.85);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#ffdfb6';
  ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
  ctx.restore();
}

// Rasterizing a single grapheme preserves native emoji colors and ZWJ combinations.
// Keep only the current glyph, including the small quantized palette of its sparks.
type Texture = {
  canvas: HTMLCanvasElement;
  side: number;
  soft: boolean;
  scaleX: number;
  scaleY: number;
  x: number;
  y: number;
};
type Dots = ReturnType<typeof sample>;
type Glyph = { emoji: string; points: Dots; staticDots: Dots; glints: Dots; held?: Texture };
let glyph: Glyph | undefined;

function spark(red: number, green: number, blue: number) {
  const c = surface(18, 18);
  const g = c.createRadialGradient(9, 9, 0, 9, 9, 9);
  const tint = [red, green, blue].join(',');
  g.addColorStop(0, 'rgb(' + [red, green, blue].map((v) => Math.round(45 + 0.82 * v)).join(',') + ')');
  g.addColorStop(0.22, 'rgba(' + tint + ',.92)');
  g.addColorStop(0.47, 'rgba(' + tint + ',.27)');
  g.addColorStop(1, 'rgba(' + tint + ',0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 18, 18);
  return c.canvas;
}

function sample(value: string) {
  const c = surface(192, 192);
  const colors = new Map<number, HTMLCanvasElement>(),
    dots = [];
  c.font = '137px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#ffbb94';
  c.fillText(value, 96, 96, 174);
  const pixels = c.getImageData(0, 0, 192, 192).data;
  let left = 192,
    right = 0,
    top = 192,
    bottom = 0;
  const rand = seeded(448);
  const q = (v: number) => Math.round(v / 42.5) * 42.5;
  for (let y = 0; y < 192; y += 2)
    for (let x = 0; x < 192; x += 2) {
      const i = (y * 192 + x) * 4;
      if (pixels[i + 3] < 110) continue;
      const r = q(pixels[i]),
        g = q(pixels[i + 1]),
        b = q(pixels[i + 2]);
      const shine = Math.max(r, g, b) / 255;
      if (shine < 0.24) continue;
      const key = r * 65536 + g * 256 + b;
      let ink = colors.get(key);
      if (!ink) {
        ink = spark(r, g, b);
        colors.set(key, ink);
      }
      const dot = {
        x: x + rand() - 0.5,
        y: y + rand() - 0.5,
        ink,
        energy: shine * (0.54 + 0.45 * rand()),
        scale: 0.75 + rand() * 0.5,
        delay: rand() * 0.34,
        wind: rand() - 0.48,
        spin: rand() * 2 - 1,
        fade: rand()
      };
      dots.push({ ...dot, glint: dot.fade > 0.979 && dot.energy > 0.72 });
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  const side = Math.max(2, right - left, bottom - top);
  for (const p of dots) {
    p.x = (p.x - (left + right) / 2) / side;
    p.y = (p.y - (top + bottom) / 2) / side;
  }
  return dots;
}

function burst(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, emoji: string, soft: boolean) {
  if (glyph?.emoji !== emoji) {
    const points = sample(emoji);
    const glints: Dots = [],
      staticDots: Dots = [];
    for (const p of points) (p.glint ? glints : staticDots).push(p);
    glyph = { emoji, points, glints, staticDots };
  }
  const side = Math.min(0.72 * w, 0.39 * h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  if (t >= 1.46 && t <= 5.14 && side > 90) {
    drawHeld(ctx, glyph, side, soft);
    drawDots(ctx, glyph.glints, side, t, soft);
  } else {
    drawDots(ctx, glyph.points, side, t, soft);
  }
  ctx.restore();
}

// From the last arrival through the first release, only glints move. Bake
// the remaining thousands of sparks once at the display's pixel density.
function drawHeld(ctx: CanvasRenderingContext2D, glyph: Glyph, side: number, soft: boolean) {
  const { a: scaleX, d: scaleY, e, f } = ctx.getTransform();
  let frame = glyph.held;
  if (!frame || frame.side !== side || frame.soft !== soft || frame.scaleX !== scaleX || frame.scaleY !== scaleY) {
    const width = Math.ceil(side * scaleX * 0.53) + 2,
      height = Math.ceil(side * scaleY * 0.53) + 2;
    const layer = surface(width * 2, height * 2);
    const x = width + (e % 1),
      y = height + (f % 1);
    layer.setTransform(scaleX, 0, 0, scaleY, x, y);
    layer.globalCompositeOperation = 'lighter';
    drawDots(layer, glyph.staticDots, side, 2, soft);
    frame = glyph.held = { canvas: layer.canvas, side, soft, scaleX, scaleY, x, y };
  }
  ctx.drawImage(
    frame.canvas,
    -frame.x / scaleX,
    -frame.y / scaleY,
    frame.canvas.width / scaleX,
    frame.canvas.height / scaleY
  );
}

function drawDots(ctx: CanvasRenderingContext2D, dots: Dots, side: number, t: number, soft: boolean) {
  const size = side * 0.013;
  for (const p of dots) {
    const flight = clamp((t - p.delay) / 1.12);
    if (flight <= 0) continue;
    const spread = 1 - (1 - flight) ** 3;
    const curl = 0.9 * p.spin * flight * (1 - flight) ** 2;
    const age = Math.max(0, t - 5.14 - p.fade * 1.1);
    const weight = age * age;
    const life = 1 - ease(age / 1.42);
    if (!life) continue;
    const x = side * (p.x * spread - p.y * curl + p.wind * 0.18 * weight);
    const y = side * (p.y * spread + p.x * curl + (0.07 + p.delay * 0.23) * weight);
    const k = p.scale * size;
    ctx.globalAlpha = life * p.energy * spread * spread * (soft ? 0.9 : 1);
    ctx.drawImage(p.ink, x - k, y - k, 2 * k, 2 * k);
    if (p.glint) {
      const d = k * (soft ? 1.5 : 2 + 0.52 * Math.sin(2.6 * t + p.spin * 8));
      ctx.drawImage(p.ink, x - d, y - d, d * 2, d * 2);
    }
  }
}

// 前景较亮的场景在落款背后垫一小片柔和暗色，随落款一起淡入淡出。
export function signShade(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, sign: string, strength: number) {
  if (!sign || !strength || time < 2) return;
  const size = Math.max(15, Math.min(32, w * 0.054, h * 0.043));
  const half = Math.min(w * 0.5, size * (1.9 + characters(sign).length * 0.62));
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = strength * clamp((time - 2) / 1.05) * clamp((7.74 - time) / 1.08);
  ctx.translate(w / 2, h * 0.586 + size * 0.35);
  ctx.scale(half * 1.35, size * 3.6);
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fill.addColorStop(0, 'rgba(7,5,24,1)');
  fill.addColorStop(0.4, 'rgba(7,5,24,.8)');
  fill.addColorStop(0.72, 'rgba(7,5,24,.26)');
  fill.addColorStop(1, 'rgba(7,5,24,0)');
  ctx.fillStyle = fill;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
