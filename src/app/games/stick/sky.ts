import type { GameState } from './engine';
import type { StickThemeId } from './themes';
import type { Trail } from './journey';

type Brush = CanvasRenderingContext2D;

// Decorative coordinates are functions of time only. Never consume map randomness.
function meteor(ctx: Brush, x: number, y: number, length: number) {
  const glow = ctx.createLinearGradient(x, y, x + length, y - length * .48);
  glow.addColorStop(0, '#fffde0');
  glow.addColorStop(1, 'rgba(140,230,255,0)');
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + length, y - length * .48);
  ctx.stroke();
}

function whale(ctx: Brush, x: number, y: number, size: number, alpha: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.rotate(-.18);
  ctx.globalAlpha = alpha;
  const body = ctx.createLinearGradient(0, -32, 0, 32);
  body.addColorStop(0, '#75bfff');
  body.addColorStop(1, '#f3ffff');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-75, 0);
  ctx.bezierCurveTo(-12, -12, 26, -53, 74, -21);
  ctx.bezierCurveTo(111, 14, 29, 62, -75, 7);
  ctx.quadraticCurveTo(-88, 18, -112, 11);
  ctx.quadraticCurveTo(-98, -1, -84, 1);
  ctx.quadraticCurveTo(-101, -9, -100, -27);
  ctx.quadraticCurveTo(-76, -18, -75, 0);
  ctx.fill();
  ctx.fillStyle = '#579dec';
  ctx.beginPath();
  ctx.moveTo(20, 12);
  ctx.quadraticCurveTo(7, 39, -26, 43);
  ctx.quadraticCurveTo(-20, 22, 6, 8);
  ctx.fill();
  ctx.fillStyle = '#24395f';
  ctx.beginPath();
  ctx.arc(53, 5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSky(ctx: Brush, s: GameState, width: number, theme: StickThemeId,
  weather: boolean, reduced: boolean, finish: number, celebration: number) {
  const t = s.time;
  const inPath = s.pathStep >= 0 || finish > 0;
  const gate = s.coins.some(c => c.gate);
  ctx.save();
  if (inPath || gate) {
    const center = width * .5;
    if (inPath) {
      const haze = ctx.createLinearGradient(0, 160, 0, 472);
      haze.addColorStop(0, 'rgba(32,61,115,0)');
      haze.addColorStop(.56, 'rgba(35,42,105,.54)');
      haze.addColorStop(1, 'rgba(76,175,221,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 160, width, 312);
    }
    if (s.pathStep >= 1 || finish > 0) {
      whale(ctx, center, 310 - (reduced ? 0 : finish > 0 ? 38 * Math.sin(finish * Math.PI / 2) : 5 * Math.sin(t)),
        Math.min(1, width / 310), finish > 0 ? .97 : .5);
    }
    ctx.strokeStyle = '#bdeafa';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    ctx.moveTo(center - 58, 373);
    ctx.lineTo(center, 359);
    ctx.lineTo(center + 58, 373);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = finish > 0 || i < s.pathStep ? '#ffdb7f' : '#374771';
      ctx.beginPath();
      ctx.arc(center + (i - 1) * 58, i === 1 ? 359 : 373, 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (weather && !reduced) {
    ctx.globalAlpha = s.hazards.length || s.rescue || s.teachWait ? .18 : .56;
    if (inPath) {
      for (let i = 0; i < 7; i++) {
        const f = (t * .53 + i * .37) % 1;
        meteor(ctx, width * ((i * .43) % 1) + 165 - f * 380, 105 + f * 210, 98);
      }
    } else if (theme === 'aurora' || theme === 'cyber') {
      const snow = theme === 'aurora';
      ctx.fillStyle = ctx.strokeStyle = '#d2f2ff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 55; i++) {
        const x = (i * .618 % 1) * width + (snow ? Math.sin(i + t) * 9 : 0);
        const y = (i * 73 + t * (snow ? 26 + i % 16 : 235)) % 445;
        if (snow) {
          ctx.moveTo(x, y);
          ctx.arc(x, y, .8 + i % 3 * .45, 0, 2 * Math.PI);
        } else {
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 12);
        }
      }
      if (snow) ctx.fill(); else ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,245,230,.23)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(((t * (4 + i) + i * 137) % (width + 210)) - 105, 142 + i * 36, 50 + i * 9, 4 + i, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (celebration > 0 && !reduced && !inPath) {
    ctx.globalAlpha = Math.min(1, celebration * 3);
    meteor(ctx, (width + 220) * (celebration / 1.25) - 80, 350 - celebration * 182, 210);
  }
  ctx.restore();
}

export function drawTrail(ctx: Brush, id: Trail, x: number, y: number, flip: number, t: number) {
  if (id === 'none') return;
  ctx.save();
  ctx.translate(x - 7, y - flip * 4);
  ctx.scale(1, flip);
  if (id === 'sand') {
    ctx.fillStyle = '#ffe79c';
    for (let i = 0; i < 10; i++) {
      const f = (i * .1 + t * 2) % 1;
      ctx.globalAlpha *= 1 - f;
      ctx.fillRect(-50 * f, -f * (7 + Math.sin(i * 32) * 6), 3, 3);
      ctx.globalAlpha = 1;
    }
  } else {
    ctx.strokeStyle = '#9eeeff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-24, -10, -36, 5, -48, -5 + side * 6 + Math.sin(t * 9) * 3);
    }
    ctx.stroke();
  }
  ctx.restore();
}
