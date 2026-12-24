import { glow, random } from '../../landscape';
import { duo, stageOf } from '../cast';
import { disc, dot, line, mix, rgba, ridge, shape, sky, TAU, type Dot, type Scene } from '../kit';

type Pen = CanvasRenderingContext2D;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
// 圣诞集市
const paint: Scene = (s) => {
  const { w, h, H, k, tone, left, right, bottom } = s;
  sky(s, { moon: [0.24, 0.2], sun: 0.5, seed: 0.25 });
  const rand = random(0.1225);
  const bright = mix('#eef1ff', tone.lit, 0.16), cool = mix('#7f8fd8', tone.hills[0], 0.35), deep = mix('#2b3577', tone.hills[1], 0.45);
  const fall = (g: Pen, top: number, a: string, z: string, end: number) => {
    const fill = g.createLinearGradient(0, top, 0, end);
    fill.addColorStop(0, a);
    fill.addColorStop(1, z);
    return fill;
  };
  let c = s.plane(0.5, { top: H - k * 0.4, bottom: H + 2 });
  ridge(c, s, { rise: 0.15, rough: 0.28, color: fall(c, H - k * 0.24, mix(cool, bright, 0.3), deep, H), seed: 0.36, valley: 0.7 });

  // 广场尽头的一排尖顶小楼，屋顶积雪，窗里亮着灯。
  c = s.plane(0.76, { top: H - k * 0.4 });
  const walls = ['#a8485c', '#4c6aa6', '#b9784a', '#76549c', '#3f7f86'];
  glow(c, w / 2, H, k * 0.42, '255,176,104', 0.4);
  for (let x = -k * 0.05, i = 0; x < w; i++) {
    const bw = k * (0.075 + rand() * 0.03), away = Math.min(1, (Math.abs(x + bw / 2 - w / 2) / k) * 1.8);
    const y = H + k * 0.02, eave = y - k * (0.07 + 0.05 * away + rand() * 0.025), tip = eave - bw * 0.72, wall = mix(walls[i % 5], deep, 0.42);
    shape(c, [[x, y], [x, eave], [x + bw / 2, tip], [x + bw, eave], [x + bw, y]], fall(c, tip, wall, mix(wall, '#160f38', 0.35), y));
    line(c, [[x - bw * 0.03, eave + 1], [x + bw / 2, tip], [x + bw * 1.03, eave + 1]], mix(bright, cool, 0.2), k * 0.008);
    disc(c, x + bw / 2, eave - bw * 0.2, bw * 0.065, '#ffe09a');
    for (let yy = eave + k * 0.012; yy < y - k * 0.04; yy += k * 0.03) for (const u of [0.18, 0.43, 0.68]) {
      if (rand() < 0.22) continue;
      glow(c, x + bw * (u + 0.07), yy + k * 0.007, k * 0.018, '255,190,100', 0.5);
      c.fillStyle = rand() > 0.3 ? '#ffd88c' : '#ffb765';
      c.fillRect(x + bw * u, yy, bw * 0.14, k * 0.014);
    }
    x += bw * 1.02;
  }

  // 雪地广场，红白和绿白棚顶的摊位。
  c = s.plane(1, { top: H - k * 0.3 });
  c.fillStyle = fall(c, H, mix(cool, bright, 0.48), mix(deep, cool, 0.35), bottom);
  c.fillRect(0, H + k * 0.015, w, h);
  const stalls: [number, string][] = [[-0.62, '#d9405a'], [-0.32, '#2f8f6b'], [-0.07, '#d9405a'], [0.17, '#2f8f6b'], [0.42, '#d9405a'], [0.68, '#2f8f6b'], [-0.9, '#2f8f6b'], [0.94, '#d9405a']];
  const base = H + k * 0.055;
  for (const [u, color] of stalls) {
    const x = w / 2 + u * k, z = k * 0.15, top = base - z * 0.64;
    c.save();
    c.translate(x, base);
    c.scale(1, 0.32);
    glow(c, 0, 0, z * 1.15, '255,186,104', 0.75);
    c.restore();
    c.fillStyle = fall(c, top, '#ffe6a8', '#ffae5c', base);
    c.fillRect(x - z * 0.42, top, z * 0.84, z * 0.64);
    for (let i = 0; i < 7; i++) disc(c, x + z * (i - 3) * 0.115, base - z * 0.29, z * 0.042, ['#d9405a', '#2f8f6b', '#fff6dc'][i % 3]);
    c.fillStyle = '#6b3b34';
    c.fillRect(x - z * 0.46, base - z * 0.25, z * 0.92, z * 0.25);
    for (const side of [-1, 1]) line(c, [[x + side * z * 0.43, base], [x + side * z * 0.43, top]], '#54302f', z * 0.04);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 - 0.5, b = (i + 1) / 8 - 0.5, stripe = i % 2 ? '#fff4ea' : color;
      shape(c, [[x + a * z * 0.8, top - z * 0.25], [x + b * z * 0.8, top - z * 0.25], [x + b * z * 1.1, top + z * 0.05], [x + a * z * 1.1, top + z * 0.05]], stripe);
      disc(c, x + ((a + b) / 2) * z * 1.1, top + z * 0.05, z * 0.069, stripe, z * 0.055);
    }
    line(c, [[x - z * 0.4, top - z * 0.26], [x + z * 0.4, top - z * 0.26]], bright, z * 0.085);
  }
  // 横跨广场的灯串。
  const bulbs: Dot[] = [];
  const posts = [left - k * 0.04, w / 2 - k * 0.2, w / 2 + k * 0.2, right + k * 0.04], high = H - k * 0.12;
  for (const x of posts) line(c, [[x, base + k * 0.02], [x, high]], '#3a2748', k * 0.006);
  for (let i = 0; i < 3; i++) {
    const [a, b] = [posts[i], posts[i + 1]], count = Math.max(6, Math.round((b - a) / (k * 0.036)));
    const wire = Array.from({ length: count + 1 }, (_, j): Dot => [a + ((b - a) * j) / count, high + k * 0.16 * (j / count) * (1 - j / count)]);
    line(c, wire, '#3a2748', 1);
    bulbs.push(...wire);
  }
  const hues = ['#ffd070', '#ff6f7f', '#7fe0a8', '#8fd0ff'];
  s.live(1, (g, t) => {
    bulbs.forEach(([x, y], i) => {
      dot(g, x, y + k * 0.005, k * 0.019, hues[i % 4], 0.7 + 0.25 * Math.sin(t * 1.6 + i * 1.3));
      dot(g, x, y + k * 0.005, k * 0.006, '#fff6dc', 0.9);
    });
  });

  // 近景：圣诞树与礼物。宽屏上树往右让，窄屏上树矮一些，都不挡中间的落款。
  c = s.plane(1.3, { top: H - k * 0.6, over: true });
  const near = H + (bottom - H) * 0.6, tx = Math.min(w / 2 + k * 0.35, right - k * 0.21), ty = near + k * 0.02, tall = w < k * 1.3 ? Math.min(k * 0.56, near - H + k * 0.16) : k * 0.56;
  const ground: Dot[] = [[0, h]];
  for (let i = 0; i <= 60; i++) ground.push([(w * i) / 60, near - k * 0.012 * Math.sin((i / 60) * 7 + 0.6) - k * 0.03 * (Math.abs(i / 30 - 1)) ** 2]);
  ground.push([w, h]);
  shape(c, ground, fall(c, near - k * 0.04, mix(cool, bright, 0.68), mix(deep, cool, 0.35), bottom));
  c.save();
  c.translate(tx, ty);
  c.scale(1, 0.26);
  glow(c, 0, 0, k * 0.36, '255,190,110', 0.75);
  c.restore();
  c.fillStyle = '#5a3432';
  c.fillRect(tx - tall * 0.03, ty - tall * 0.12, tall * 0.06, tall * 0.13);
  // 每层枝叶下沿起伏，枝梢落一点雪；层与层之间留出暗部。
  const tiers = 6, half = (v: number) => tall * (0.05 + 0.27 * v);
  for (let i = tiers - 1; i >= 0; i--) {
    const v = (i + 1) / tiers, top = ty - tall * (0.97 - i * 0.135), low = ty - tall * (0.9 - 0.82 * v), r = half(v), n = 5 + i;
    const edge = Array.from({ length: n * 2 + 1 }, (_, j): Dot => {
      const u = j / n - 1;
      return [tx + r * u, low + tall * 0.022 * (1 - u * u) + (j % 2 ? -tall * 0.018 : tall * 0.008)];
    });
    shape(c, [[tx, top], [tx + r * 0.42, top + (low - top) * 0.62], ...edge.slice().reverse(), [tx - r * 0.42, top + (low - top) * 0.62]], fall(c, top, '#12483f', '#2f9468', low));
    edge.forEach(([x, y], j) => {
      if (j % 2) return;
      line(c, [[x + (tx - x) * 0.16, y - tall * 0.022], [x, y - tall * 0.003]], rgba(bright, 0.88), tall * 0.011);
    });
  }
  const at = (v: number, u: number): Dot => [tx + half(v) * 0.82 * u, ty - tall * (0.9 - 0.82 * v) + tall * 0.03 * (1 - u * u) - tall * 0.03];
  for (let i = 1; i <= 5; i++) line(c, Array.from({ length: 21 }, (_, j) => at((i + 0.45) / 6, j / 10 - 1)), 'rgba(255,214,130,.75)', tall * 0.006);
  for (let i = 0; i < 24; i++) {
    const v = 0.24 + 0.74 * Math.sqrt((i + 0.5) / 24), u = 0.84 * (((i * 0.618 + 0.3) % 1) * 2 - 1), [x, y] = at(v, u), r = tall * 0.0165, color = ['#e8455f', '#ffc44d', '#f4f0ff', '#5fa8ff'][i % 4];
    disc(c, x, y, r, mix(color, '#2a1040', 0.22));
    disc(c, x - r * 0.12, y - r * 0.14, r * 0.8, color);
    disc(c, x - r * 0.34, y - r * 0.38, r * 0.24, 'rgba(255,255,255,.85)');
  }
  // 礼物盒：盒盖、丝带和蝴蝶结。
  const gifts: [number, number, number, number, string, string][] = [[-0.15, 0.012, 0.075, 0.062, '#e8455f', '#fff0d8'], [0.13, 0.014, 0.082, 0.056, '#4f7be0', '#ffd166'], [-0.075, 0.034, 0.066, 0.048, '#ffc44d', '#d9405a'], [0.055, 0.036, 0.06, 0.066, '#f3ecff', '#2f9468']];
  for (const [dx, dy, a, b, color, ribbon] of gifts) {
    const x = tx + dx * k, y = ty + dy * k, bw = a * k, bh = b * k;
    disc(c, x, y, bw * 0.62, 'rgba(24,26,88,.35)', bw * 0.09);
    c.fillStyle = fall(c, y - bh, color, mix(color, '#2a1040', 0.3), y);
    c.fillRect(x - bw / 2, y - bh, bw, bh);
    c.fillStyle = mix(color, '#ffffff', 0.14);
    c.fillRect(x - bw * 0.54, y - bh, bw * 1.08, bh * 0.24);
    c.fillStyle = ribbon;
    c.fillRect(x - bw * 0.075, y - bh, bw * 0.15, bh);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(x + side * bw * 0.14, y - bh * 1.08);
      c.rotate(side * -0.45);
      disc(c, 0, 0, bw * 0.15, ribbon, bw * 0.085);
      disc(c, 0, 0, bw * 0.07, mix(ribbon, '#2a1040', 0.25), bw * 0.035);
      c.restore();
    }
    disc(c, x, y - bh * 1.04, bw * 0.055, ribbon);
  }

  // 彩灯自下而上点亮，树顶的星星在齐放时最亮；没有编排时整棵树都亮着。
  const lamps = Array.from({ length: 64 }, (_, i) => {
    const v = 0.14 + 0.86 * Math.sqrt((i + 0.5) / 64);
    return [...at(v, 0.94 * (((i * 0.618) % 1) * 2 - 1)), v] as const;
  });
  const sy = ty - tall * 0.99;
  const star = (r: number) => Array.from({ length: 10 }, (_, i): Dot => {
    const a = (i / 10) * TAU - TAU / 4, q = i % 2 ? r * 0.46 : r;
    return [tx + Math.cos(a) * q, sy + Math.sin(a) * q];
  });
  s.live(1.3, (g, t, mood) => {
    const { near: come, hold, joy } = mood.stage ? stageOf(mood) : { near: 1, hold: 0.6, joy: 0 };
    g.globalCompositeOperation = 'lighter';
    dot(g, tx, ty - tall * 0.42, tall * 0.55, '#ffb860', 0.1 + 0.12 * come + 0.1 * hold);
    lamps.forEach(([x, y, v], i) => {
      const on = 0.22 + 0.78 * clamp(come * 2.2 - (1 - v) * 1.2), blink = 0.78 + 0.22 * Math.sin(t * (1.7 + 2.4 * joy) + i * 2.1);
      dot(g, x, y, k * 0.019, hues[i % 4], on * blink * 0.85);
      dot(g, x, y, k * 0.0065, '#fffaf0', on);
    });
    dot(g, tx, sy, k * (0.09 + 0.09 * hold), '#ffd070', 0.35 + 0.2 * come + 0.35 * hold);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    shape(g, star(k * 0.034), '#ffc44d');
    shape(g, star(k * 0.022), mix('#ffe08a', '#ffffff', 0.3 + 0.6 * hold));
  }, { over: true });
  duo(s, {
    depth: 1.3, x: w / 2 - k * 0.2, foot: near + k * 0.06, size: k * 0.3, sparkler: true,
    light: { rim: '#ffe0b4', shade: '#1c1c58', dim: 0.08, light: [1, -0.6] },
    her: { winter: true, hue: '#5a3648', skirt: '#a83250', plaid: '#ffe0b4' }, his: { vest: '#a83250' }
  });
  // 画窗里同时放进圣诞树和两个人。
  s.frame = { x: (w / 2 - k * 0.12 + tx) / 2, y: near + k * 0.12, tall: k * 0.78, wide: tx - w / 2 + k * 0.55 };

  const flakes = Array.from({ length: 80 }, () => [rand(), rand(), rand() ** 2, rand() * TAU]);
  s.live(1.2, (g, t, { detail }) => {
    for (let i = 0; i < flakes.length; i += 3 - detail) {
      const [x, y, z, p] = flakes[i];
      g.globalAlpha = 0.3 + z * 0.5;
      disc(g, ((x + t * 0.005) % 1) * w + 12 * Math.sin(t * 0.5 + p), ((y + t * (0.02 + z * 0.035)) % 1) * bottom, 0.8 + z * 1.9, '#fff');
    }
  }, { over: true });
  s.pool = 1.2;
  return s.done();
};

export default paint;
