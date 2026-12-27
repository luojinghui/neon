import type { GameState } from './engine';
import type { StickScene } from './themes';
import type { Trail } from './journey';

type Brush = CanvasRenderingContext2D;

// The landscape and weather never consume the game generator's random stream.
function sample(i: number) {
  const h = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  return (Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0) / 4294967296;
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
  if (active && !path && (theme.id === 'aurora' || theme.id === 'cyber')) {
    precipitation(ctx, width, s.time, theme.id === 'aurora', weather);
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
