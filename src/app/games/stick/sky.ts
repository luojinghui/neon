import type { GameState } from './engine';
import type { StickScene } from './themes';
import type { Trail } from './journey';

type Brush = CanvasRenderingContext2D;

// The landscape and weather never consume the game generator's random stream.
function sample(i: number) {
  const h = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  return (Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// A seamless, low-resolution veil of cirrus. Generate once, then move the
// whole layer at a uniform speed. Fine structure fades towards both edges.
let veil: HTMLCanvasElement | undefined;
function clouds() {
  if (veil) return veil;
  const tile = document.createElement('canvas');
  tile.width = 512;
  tile.height = 128;
  const ctx = tile.getContext('2d')!;
  const pixels = ctx.createImageData(tile.width, tile.height);
  function field(x: number, y: number, period: number) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = smooth(x - i);
    const v = smooth(y - j);
    const a = i % period;
    const b = (i + 1) % period;
    return mix(
      mix(sample(a + j * 137), sample(b + j * 137), u),
      mix(sample(a + (j + 1) * 137), sample(b + (j + 1) * 137), u), v);
  }
  for (let y = 0; y < tile.height; y++) {
    const edge = Math.sin(y * Math.PI / tile.height);
    for (let x = 0; x < tile.width; x++) {
      const u = x / tile.width;
      const v = y / tile.height + .1 * field(u * 6, y / 35, 6);
      let density = 0;
      for (let k = 1; k <= 16; k *= 2) {
        density += field(u * 4 * k, v * 6 * k, 4 * k) / k;
      }
      const p = (x + y * tile.width) * 4;
      pixels.data[p] = 255;
      pixels.data[p + 1] = 237;
      pixels.data[p + 2] = 218;
      pixels.data[p + 3] = Math.max(0, density - .94) * 380 * edge * edge;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  veil = tile;
  return tile;
}

function precipitation(ctx: Brush, width: number, t: number, snow: boolean, strength: number) {
  // Layer the drops by distance. Start and fade them inside the sky,
  // leaving the HUD, bridge, coins and foreground free of moving textures.
  const count = Math.min(32, Math.ceil(width / (snow ? 30 : 24)));
  ctx.fillStyle = ctx.strokeStyle = '#e2f4ff';
  for (let i = 0; i < count; i++) {
    const depth = sample(i + 37);
    const speed = snow ? 12 + depth * 16 : 155 + depth * 85;
    const f = (sample(i + 108) + t * speed / 325) % 1;
    const x = width * sample(i + 213) + (snow ? Math.sin(i + t * .55) * 7 : -f * 31);
    const y = 102 + f * 325;
    ctx.globalAlpha = strength * (.08 + depth * .26) * Math.sin(Math.PI * f);
    ctx.beginPath();
    if (snow) {
      ctx.arc(x, y, .55 + depth * .95, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineWidth = .55 + depth * .45;
      ctx.moveTo(x, y);
      ctx.lineTo(x - .8, y + 5 + depth * 5);
      ctx.stroke();
    }
  }
}

function meteor(ctx: Brush, x: number, y: number, f: number) {
  const head = x - f * 120;
  const top = y + f * 51;
  const glow = ctx.createLinearGradient(head, top, head + 50, top - 21);
  glow.addColorStop(0, '#fff6da');
  glow.addColorStop(1, 'rgba(255,237,210,0)');
  ctx.globalAlpha = Math.sin(f * Math.PI) * .85;
  ctx.strokeStyle = glow;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(head, top);
  ctx.lineTo(head + 50, top - 21);
  ctx.stroke();
}

// Three stars take the place of the large illustration. The light follows
// the same three checkpoints and remains readable without motion or weather.
function pathStars(ctx: Brush, width: number, lit: number, fade: number, lightSky: boolean) {
  ctx.save();
  ctx.translate(width * .30, 284);
  ctx.scale(Math.min(1, width / 360), 1);
  const points = [[-47, 12], [-2, -8], [40, -1]];
  const ink = lightSky ? '#754440' : '#fff2c9';
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.globalAlpha = .32 * fade;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
  points.forEach(([x, y], i) => {
    ctx.globalAlpha = (i < lit ? 1 : .5) * fade;
    ctx.beginPath();
    if (i < lit) {
      ctx.shadowColor = ink;
      ctx.shadowBlur = 6;
      ctx.moveTo(x, y - 6);
      ctx.quadraticCurveTo(x + .6, y - .7, x + 5, y);
      ctx.quadraticCurveTo(x + .6, y + .7, x, y + 6);
      ctx.quadraticCurveTo(x - .6, y + .7, x - 5, y);
      ctx.quadraticCurveTo(x - .6, y - .7, x, y - 6);
    } else {
      ctx.arc(x, y, 1.9, 0, Math.PI * 2);
    }
    ctx.fill();
  });
  ctx.restore();
}

export function drawSky(ctx: Brush, s: GameState, width: number, theme: StickScene,
  weather: number, reduced: boolean, finish: number, celebration: number) {
  const path = s.pathStep >= 0 || finish > 0;
  const active = weather > 0 && !s.hazards.length && !s.teachWait && !s.rescue;
  ctx.save();
  if (active && !path) {
    if (theme.id === 'aurora' || theme.id === 'cyber') {
      precipitation(ctx, width, s.time, theme.id === 'aurora', weather);
    } else {
      const tile = clouds();
      ctx.globalAlpha = .22 * weather;
      const shift = (s.time * 3.6) % 700;
      for (let x = -shift; x < width; x += 700) ctx.drawImage(tile, x, 228, 700, 167);
    }
  }
  if (path) {
    pathStars(ctx, width, finish > 0 ? 3 : s.pathStep, finish > 0 && !reduced ? Math.min(1, finish * 2) : 1, theme.hudInk === 'dark');
    if (active && finish > 1) meteor(ctx, width * .49, 235, 2 - finish);
  } else if (celebration > 0 && !reduced) {
    meteor(ctx, width * .52, 244, 1 - celebration / 1.25);
  }
  ctx.restore();
}

export function drawTrail(ctx: Brush, id: Trail, x: number, y: number, flip: number, t: number) {
  if (id === 'none') return;
  ctx.save();
  ctx.translate(x - 7, y - flip * 4);
  ctx.scale(1, flip);
  const alpha = ctx.globalAlpha;
  if (id === 'sand') {
    ctx.fillStyle = '#ffe79c';
    for (let i = 0; i < 5; i++) {
      const f = (i / 5 + t * 1.4) % 1;
      ctx.globalAlpha = alpha * (1 - f);
      ctx.beginPath();
      ctx.arc(-36 * f, -f * (6 + Math.sin(i * 32) * 4), 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const glint = ctx.createLinearGradient(0, 0, -42, 0);
    glint.addColorStop(0, '#a2ecff');
    glint.addColorStop(1, 'rgba(142,218,255,0)');
    ctx.fillStyle = glint;
    const end = -5 + Math.sin(t * 6) * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-12, -6, -22, 2, -42, end - 3);
    ctx.bezierCurveTo(-25, 5, -10, -2, 0, 0);
    ctx.fill();
  }
  ctx.restore();
}
