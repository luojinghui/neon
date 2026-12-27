import { STICK_THEMES, mixColor, type StickTheme } from './themes';
export function drawFourPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// 画布专用调色板。场景以 760 为逻辑高度，地平线与碰撞坐标分离。
export function drawVista(
  c: CanvasRenderingContext2D,
  s: StickTheme,
  w: number,
  time: number,
  weather: number,
  camera = 0
) {
  const id = s.id,
    pi = Math.PI,
    t = weather ? time * 0.54 : 0,
    light = s.hudInk === 'dark';
  const circle = (x: number, y: number, r: number, f: string | CanvasGradient) => {
    c.fillStyle = f;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * pi);
    c.fill();
  };
  const line = (x: number, y: number, r: number, f: string | CanvasGradient, weight = 1, k = 1, a = 0, b = 2 * pi) => {
    c.beginPath();
    c.ellipse(x, y, r, r * k, 0, a, b);
    c.strokeStyle = f;
    c.lineWidth = weight;
    c.stroke();
  };
  const grad = (y: number, h: number, colors: string[]) => {
    const g = c.createLinearGradient(0, y, 0, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  };
  c.save();
  c.fillStyle = grad(0, 760, s.sky);
  c.fillRect(-20, -20, w + 40, 800);
  const x = w * s.celestial.xRatio,
    y = 760 * s.celestial.yRatio,
    r = s.celestial.radius;
  const glow = c.createRadialGradient(x, y, r * 0.52, x, y, r * 2.55);
  glow.addColorStop(0, s.celestial.glow);
  glow.addColorStop(1, mixColor(s.celestial.glow, undefined, 1));
  c.globalAlpha = 0.45;
  circle(x, y, r * 2.55, glow);
  // 稀疏的星点与四芒星，不侵入落点区域。
  for (let i = 1; i < Math.min(76, w * 0.086); i++) {
    const xx = (w * ((i * 0.61803 + Math.sin(i * 123) * 0.083) % 1) + w - ((camera * 0.013) % w)) % w,
      yy = 22 + ((i * i * 47.7 + i * 18.2) % 413);
    if (Math.hypot(xx - x, yy - y) < r + 7) continue;
    c.globalAlpha = (0.26 + 0.09 * Math.sin(i * 17 + t * 0.62)) * (light ? 0.86 : 1);
    const f = i % 4 ? '#fffaf0' : s.celestial.color;
    if (i % 11 === 0) {
      c.fillStyle = f;
      drawFourPointStar(c, xx, yy, 2.6 + (i % 2));
    } else circle(xx, yy, 0.46 + (i % 5) * 0.21, f);
  }
  c.globalAlpha = 1;
  if (id === 'aurora') {
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      const curve = (u: number) =>
        238 + j * 23 + 58 * Math.sin(u * 0.006 + 1.2 + j * 0.62 + t * 0.17) + 25 * Math.sin(u * 0.002 + t * 0.29);
      for (let u = -20; u < w + 40; u += 8) c.lineTo(u, curve(u));
      for (let u = w + 40; u >= -20; u -= 8) c.lineTo(u, curve(u) + 48 + 37 * Math.cos(u * 0.012 + j + t * 0.23));
      c.fillStyle = ['#67d5be34', '#919be234'][j];
      c.fill();
    }
  }

  if (id === 'lotus') {
    line(x, y, 87, '#ffffff24', 1);
  }
  if (id === 'orbit') {
    c.save();
    c.translate(x, y);
    c.rotate(-0.37);
    line(0, 0, r * 1.82, '#ceb9d982', 3.5, 0.245, pi, 2 * pi);
    c.restore();
  }
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, pi * 2);
  c.clip();
  if (id === 'cyber') {
    c.fillStyle = grad(y - r, 2 * r, ['#df9997', '#c9658c', '#955090']);
    c.fillRect(x - r, y - r, r * 2, 1.06 * r);
    for (let j = 0; j < 5; j++) c.fillRect(x - r, y + r * (0.09 + j * 0.19), r * 2, r * (0.16 - 0.024 * j));
  } else if (id === 'orbit') {
    circle(x, y, r, grad(y - r, r * 2, ['#e5c29f', '#d79796', '#ad73a2']));
    c.translate(x, y);
    c.rotate(-0.37);
    for (const [a, b] of [
      [-16, 5],
      [6, 8]
    ]) {
      c.fillStyle = '#ffefc028';
      c.fillRect(-r, a, 2 * r, b);
    }
  } else circle(x, y, r, s.celestial.color);
  c.restore();
  if (id === 'orbit') {
    c.save();
    c.translate(x, y);
    c.rotate(-0.37);
    line(0, 0, r * 1.82, '#e2c1a8', 3.5, 0.245, 0, pi);
    circle(-r * 1.82, 0, 4, '#ddc6da');
    c.restore();
  }
  if (id === 'lantern') {
    for (let j = 0; j < Math.min(13, Math.floor(w / 64)); j++) {
      const a = w * ((0.095 + j * 0.586) % 1),
        b = 406 - ((j * 97.3 + 22 + t * 5) % 328);
      if (Math.hypot(a - x, b - y) < r + 24 || (Math.abs(a - w / 2) < 75 && b < 220)) continue;
      c.save();
      c.globalAlpha = 0.58 * Math.min(1, (406 - b) / 45, (b - 78) / 45);
      c.translate(a, b);
      c.scale(0.32 + (j % 4) * 0.11, 0.32 + (j % 4) * 0.11);
      c.rotate(0.12 * Math.sin(j + t * 0.43));
      c.fillStyle = grad(-12, 23, ['#ff8250', '#ffe189']);
      c.fill(new Path2D('M-10 -10L0 -13L10 -10L7 9L0 11L-7 9Z'));
      c.fillStyle = '#fff2ab';
      c.fillRect(-5, 6, 10, 3);
      c.restore();
    }
  }
  // 两条宽弧。变化的远景不会制造额外的落脚点。
  for (let j = 0; j < 2; j++) {
    c.beginPath();
    c.moveTo(-20, 790);
    for (let a = -20; a < w + 42; a += 18) {
      const u = (a + camera * (0.06 + j * 0.07)) * (j ? 0.006 : 0.005);
      c.lineTo(a, 453 + j * 56 + Math.sin(u + (j ? 4.35 : 1.2)) * (j ? 22 : 32) + 10 * Math.cos(u * 0.48 - j));
    }
    c.lineTo(w + 40, 790);
    c.closePath();
    c.fillStyle = s.hills[j];
    c.fill();
  }
  if (id === 'lotus') {
    for (let i = 0; i < 3; i++) {
      const phase = i + 0.7 + 0.11 * Math.sin(t + i);
      line(x, 448, 18 + phase * 44, '#e9fff94a', 1, 0.123);
    }
  }
  if (id === 'cyber') {
    c.strokeStyle = '#9cace724';
    c.lineWidth = 1;
    c.beginPath();
    for (let j = 0; j < 7; j++) {
      let a = 497 + 7 * j * j;
      c.moveTo(0, a);
      c.lineTo(w, a);
    }
    for (let a = -2 * w; a < 3 * w + 60; a += 105) {
      let offset = a - ((camera * 0.12) % 105) - w / 2;
      c.moveTo(w / 2 + offset * 0.15, 497);
      c.lineTo(w / 2 + offset, 780);
    }
    c.stroke();
  }
  c.fillStyle = grad(515, 245, ['#0d0b2400', '#0d0b24b8']);
  c.fillRect(-20, 515, w + 40, 270);
  c.restore();
}
// 过桥判定仍由引擎负责。所有轮廓都保持平顶，宽度严格等于落脚区间。
export const columns = ['随场景', '经典', '电脉冲', '暖拱门', '冰晶', '悬浮台', '青玉', '风铃'] as const;

export function drawColumn(
  c: CanvasRenderingContext2D,
  s: StickTheme,
  choice: number,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number
) {
  const n = choice || STICK_THEMES.findIndex(theme => theme.id === s.id) + 1;
  const rect = (a: number, b: number, r: number, d: number, f: string | CanvasGradient) => {
    c.fillStyle = f;
    c.fillRect(a, b, r, d);
  };
  const poly = (p: number[], f: string | CanvasGradient) => {
    c.fillStyle = f;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fill();
  };
  const grad = (a: number, b: number, ...colors: string[]) => {
    let g = c.createLinearGradient(0, a, 0, b);
    colors.forEach((f, i) => g.addColorStop(i / (colors.length - 1), f));
    return g;
  };
  const bar = (a: number, b: number, r: number, d: number, rad: number | number[], f: string | CanvasGradient) => {
    c.fillStyle = f;
    c.beginPath();
    c.roundRect(a, b, r, d, rad);
    c.fill();
  };
  const m = w / 2,
    tick = time * 0.76 + x * 0.04;
  c.save();
  c.translate(x, y);
  if (n === 1) {
    bar(0, 0, w, h, [5, 5, 0, 0], grad(0, 245, '#1f1326', '#110a16'));
    bar(1, 0, w - 2, 3, 1.5, 'rgba(255,172,126,.45)');
  } else if (n === 2) {
    poly([0, 0, w, 0, w, 24, w - 5, 30, w - 5, h, 5, h, 5, 30, 0, 24], grad(0, 170, '#232040', '#0c0a27'));
    for (const j of [-1, 1]) {
      c.save();
      c.translate(j < 0 ? w : 0, 0);
      c.scale(j, 1);
      poly([0, 0, 1.4, 0, 1.4, 22, 6.4, 28, 6.4, h, 5, h, 5, 29, 0, 23], grad(0, 112, '#577b9a', '#252447'));
      c.restore();
    }
    rect(0, 0, w, 2.5, '#7ec8c9');
    poly([m - 8, 7, m + 8, 7, m + 4, 11, m - 4, 11], '#3a6e89');
  } else if (n === 3) {
    const d = w * 0.21;
    c.beginPath();
    c.moveTo(2, 6);
    c.lineTo(2, h);
    c.lineTo(d, h);
    c.lineTo(d, w * 0.64);
    c.arc(m, w * 0.64, m - d, Math.PI, Math.PI * 2);
    c.lineTo(w - d, h);
    c.lineTo(w - 2, h);
    c.lineTo(w - 2, 6);
    c.closePath();
    c.fillStyle = grad(0, 168, '#904e46', '#552739', '#322136');
    c.fill();
    c.beginPath();
    c.moveTo(d - 4, h);
    c.lineTo(d - 4, w * 0.64);
    c.arc(m, w * 0.64, m - d + 4, Math.PI, Math.PI * 2);
    c.lineTo(w - d + 4, h);
    c.strokeStyle = '#b57964';
    c.lineWidth = 1.4;
    c.stroke();
    bar(0, 0, w, 9, 2, '#803a3c');
    rect(0, 0, w, 3, '#d1a17e');
    rect(4, 12, w - 8, 1, '#ad7060');
  } else if (n === 4) {
    const d = Math.min(124, 50 + w * 0.7);
    poly([0, 0, w, 0, w, 0.39 * d, 0.53 * w, d, 0, d * 0.51], grad(0, d, '#437c90', '#2c5173', '#272450'));
    poly([0, 0, 0.3 * w, d * 0.28, 0.53 * w, d, 0, d * 0.51], '#12346288');
    poly([w, 0, 0.3 * w, d * 0.28, 0.53 * w, d, 0.83 * w, 0.45 * d], '#423fa166');
    poly([w, 0, w, d * 0.39, 0.53 * w, d, 0.83 * w, 0.45 * d], '#9ad7dd5c');
    poly([0, 0, w, 0, 0.3 * w, 0.28 * d], '#c3efec44');
    rect(0, 0, w, 2.5, '#98cbd0');
  } else if (n === 5) {
    const d = 5 + Math.sin(tick) * 0.9;
    bar(0, 0, w, 15, 4, '#24123f');
    rect(1, 0, w - 2, 3, '#d7b594');
    bar(3, 15 + d, w - 6, 8, 3, '#975e94');
    bar(w * 0.13, 24 + 2 * d, w * 0.74, 9, 3, '#462962');
  } else if (n === 6) {
    bar(0, 0, w, h, [5, 5, 0, 0], grad(0, 160, '#103c48', '#16454a', '#101e3b'));
    c.save();
    c.clip();
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      let a = 21 + j * 12;
      c.moveTo(-1, a);
      c.bezierCurveTo(0.48 * w, a + 28, 0.68 * w, a - 19, w + 1, a + 4);
      c.strokeStyle = '#6fb7ae55';
      c.lineWidth = 1.6;
      c.stroke();
    }
    c.restore();
    bar(0, 0, w, 3, 1, '#8fc4af');
  } else {
    bar(0, 0, w, 12, 3, '#541639');
    rect(0, 0, w, 2.5, '#d4a47e');
    for (let i = w < 55 ? 1 : 0; i < (w < 55 ? 2 : 3); i++) {
      const a = m + (i - 1) * w * 0.31,
        b = (i === 1 ? 65 : 39) + Math.sin(tick + i) * 1.25;
      rect(a - 0.65, 12, 1.3, b - 12, '#b16b60');
      c.save();
      c.translate(a, b);
      c.scale(Math.min(0.73, w / 80), 0.78);
      poly([0, -14, 9, 0, 0, 15, -9, 0], '#b46655');
      poly([0, -14, 9, 0, 0, 15], '#cd9264');
      rect(-1, 15, 2, 10, '#ae7960');
      c.restore();
    }
  }
  c.restore();
}
