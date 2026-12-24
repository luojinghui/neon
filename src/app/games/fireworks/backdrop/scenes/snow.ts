import { glow, random } from '../../landscape';
import { actor, lerp, shadow, sparks, stageOf } from '../cast';
import { figure, girl, snowman, sparkler } from '../figures';
import { disc, dot, line, mix, rgba, ridge, shape, sky, TAU, type Dot, type Scene } from '../kit';

type Pen = CanvasRenderingContext2D;
// 雪镇
const paint: Scene = (s) => {
  const { w, h, H, k, tone, left, right, bottom } = s;
  sky(s, { moon: [0.24, 0.2], sun: 0.5, seed: 0.66 });
  const rand = random(0.619);
  // 雪始终偏蓝紫，窗光始终偏暖，天色只改变受光面。
  const bright = mix('#e3eaff', tone.lit, 0.2), cool = mix('#7287d6', tone.hills[0], 0.38), deep = mix('#2c3a80', tone.hills[1], 0.45);
  const slope = (g: Pen, top: number, a: string, z: string, end: number) => {
    const fill = g.createLinearGradient(0, top, 0, end);
    fill.addColorStop(0, a);
    fill.addColorStop(1, z);
    return fill;
  };
  let c = s.plane(0.5, { top: H - k * 0.5, bottom: H + 2 });
  ridge(c, s, { rise: 0.2, rough: 0.28, color: slope(c, H - k * 0.3, mix(cool, bright, 0.42), mix(deep, cool, 0.6), H), seed: 0.42, valley: 0.72 });
  ridge(c, s, { rise: 0.11, rough: 0.24, color: slope(c, H - k * 0.17, mix(cool, bright, 0.16), deep, H), seed: 0.17, valley: 0.6 });

  // 压着雪的松树：每层先画深色枝叶，再盖上略小的积雪。
  const pine = (g: Pen, x: number, y: number, tall: number, haze = 0) => {
    const leaf = mix('#1d4a5c', deep, haze), snow = mix(bright, cool, 0.04 + haze * 0.7), dim = mix(cool, deep, haze * 0.5);
    g.fillStyle = mix('#3a2a3e', deep, haze);
    g.fillRect(x - tall * 0.022, y - tall * 0.1, tall * 0.044, tall * 0.11);
    for (let i = 5; i >= 0; i--) {
      const top = y - tall * (1 - i * 0.142), low = top + tall * 0.235, half = tall * (0.085 + i * 0.045);
      const bough = (up: number, scale: number, color: string | CanvasGradient) => {
        const H2 = half * scale;
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x, top - up);
        g.quadraticCurveTo(x + H2 * 0.34, low - tall * 0.075 - up, x + H2, low - up);
        for (let j = 1; j <= 4; j++) {
          const from = x + H2 * (1 - (j - 1) / 2), to = x + H2 * (1 - j / 2);
          g.quadraticCurveTo((from + to) / 2, low + tall * 0.03 - up, to, low - tall * (j % 2 ? 0.004 : 0.012) - up);
        }
        g.quadraticCurveTo(x - H2 * 0.34, low - tall * 0.075 - up, x, top - up);
        g.fill();
      };
      bough(0, 1, leaf);
      bough(tall * (haze ? 0.026 : 0.04), haze ? 0.9 : 0.74, slope(g, top, snow, dim, low));
    }
  };
  // 带侧面的小屋：厚雪屋顶、阁楼圆窗、檐下冰凌。
  const chimneys: number[][] = [];
  const house = (g: Pen, x: number, y: number, z: number, dir: number, wall: string) => {
    const a = z * 0.27, wallH = z * 0.36, peak = z * 0.42, b = z * 0.66 * dir, eave = y - wallH, tip = eave - peak;
    const side = mix(wall, '#160f38', 0.42), front = mix(wall, '#160f38', 0.14), snow = slope(g, tip, bright, mix(cool, bright, 0.25), eave);
    const edge = x + a * dir;
    glow(g, x + b * 0.3, y, z * 0.95, '255,176,96', 0.42);
    shape(g, [[edge, eave], [edge + b, eave], [edge + b, y - z * 0.02], [edge, y]], side);
    shape(g, [[x - a, y], [x - a, eave], [x, tip], [x + a, eave], [x + a, y]], front);
    g.fillStyle = side;
    g.fillRect(x + b * 0.62 - z * 0.045, tip - z * 0.1, z * 0.09, z * 0.22);
    disc(g, x + b * 0.62, tip - z * 0.1, z * 0.066, bright, z * 0.032);
    chimneys.push([x + b * 0.62, tip - z * 0.12, z]);
    shape(g, [[x, tip], [x + b, tip], [edge + b + dir * z * 0.05, eave + z * 0.02], [edge + dir * z * 0.05, eave + z * 0.02]], snow);
    line(g, [[edge + dir * z * 0.05, eave + z * 0.02], [edge + b + dir * z * 0.04, eave + z * 0.02]], bright, z * 0.065);
    line(g, [[x - a * 1.2, eave + z * 0.05], [x, tip], [x + a * 1.2, eave + z * 0.05]], bright, z * 0.085);
    for (let i = 1; i < 7; i++) line(g, [[edge + (b * i) / 7, eave + z * 0.04], [edge + (b * i) / 7, eave + z * (0.07 + 0.03 * (i % 3))]], rgba(bright, 0.8), z * 0.013);
    const pane = (px: number, py: number, pw: number, ph: number) => {
      glow(g, px + pw / 2, py + ph / 2, pw * 2, '255,190,100', 0.85);
      g.fillStyle = slope(g, py, '#fff0bd', '#ffbe62', py + ph);
      g.fillRect(px, py, pw, ph);
      g.fillStyle = front;
      g.fillRect(px + pw * 0.45, py, pw * 0.1, ph);
      g.fillRect(px, py + ph * 0.45, pw, ph * 0.1);
      g.fillStyle = bright;
      g.fillRect(px - pw * 0.12, py + ph, pw * 1.24, ph * 0.16);
    };
    disc(g, x, tip + peak * 0.56, z * 0.055, '#ffe09a');
    pane(x - a * 0.72, eave + wallH * 0.2, z * 0.13, z * 0.14);
    g.fillStyle = mix(wall, '#2a1030', 0.6);
    g.beginPath();
    g.roundRect(x + a * 0.08, y - wallH * 0.72, z * 0.15, wallH * 0.72, [z * 0.075, z * 0.075, 0, 0]);
    g.fill();
    disc(g, x + a * 0.08 + z * 0.075, y - wallH * 0.44, z * 0.032, '#ffd98c');
    for (const v of [0.14, 0.42, 0.7]) {
      const px = edge + b * v + (dir < 0 ? -z * 0.12 : 0);
      pane(px, eave + wallH * 0.28, z * 0.12, z * 0.13);
    }
    disc(g, x + b * 0.3, y + z * 0.012, z * 0.72, rgba(bright, 0.9), z * 0.035);
  };
  const walls = ['#c4575f', '#5f79b8', '#d09258', '#8a62a8', '#4f8f96'];
  const drift = (g: Pen, y: number, amp: number, phase: number, a: string, z: string, end = bottom) => {
    const points: Dot[] = [[0, h]];
    for (let i = 0; i <= 70; i++) {
      const u = i / 70;
      points.push([w * u, y - amp * (0.62 * Math.sin(u * 5.2 + phase) + 0.26 * Math.sin(u * 12 + phase * 2) + 1.5 * (Math.abs(u - 0.5) * 2) ** 1.6)]);
    }
    points.push([w, h]);
    shape(g, points, slope(g, y - amp * 2, a, z, end));
  };

  // 远处山坡上的镇子和教堂。
  c = s.plane(0.72, { top: H - k * 0.42 });
  drift(c, H - k * 0.018, k * 0.034, 1.1, mix(cool, bright, 0.3), deep, H + k * 0.1);
  for (let i = 0; i < 46; i++) {
    const u = rand(), away = Math.abs(u - 0.5) * 2;
    pine(c, u * w, H - k * (0.006 + 0.04 * away ** 1.6 + rand() * 0.012), k * (0.05 + rand() * 0.045), 0.6);
  }
  const cx = w * 0.5, cy = H + k * 0.012;
  glow(c, cx, cy - k * 0.06, k * 0.12, '255,190,110', 0.4);
  c.fillStyle = slope(c, cy - k * 0.12, mix('#8a7ac8', deep, 0.3), mix('#5a4a98', deep, 0.4), cy);
  c.fillRect(cx - k * 0.017, cy - k * 0.115, k * 0.034, k * 0.115);
  shape(c, [[cx - k * 0.022, cy - k * 0.113], [cx, cy - k * 0.164], [cx + k * 0.022, cy - k * 0.113]], slope(c, cy - k * 0.164, bright, cool, cy - k * 0.11));
  line(c, [[cx, cy - k * 0.162], [cx, cy - k * 0.175]], '#ffe09a', 1.3);
  disc(c, cx, cy - k * 0.092, k * 0.0095, '#ffe9b0');
  for (const dx of [-0.007, 0.007]) disc(c, cx + dx * k, cy - k * 0.058, k * 0.0038, '#ffd07a', k * 0.01);
  const far = [[0.2, 0.0, 0.062, 1, 0], [0.31, 0.012, 0.066, 1, 1], [0.405, 0.016, 0.058, 1, 2], [0.6, 0.016, 0.06, -1, 3], [0.7, 0.01, 0.068, -1, 0], [0.81, -0.004, 0.062, -1, 4]];
  for (const [u, dy, z, dir, n] of far) house(c, w * u, H + k * dy, k * z, dir, mix(walls[n], deep, 0.3));

  // 主街两侧的房子、松树，和一条亮着路灯的雪路。
  c = s.plane(0.98, { top: H - k * 0.4 });
  drift(c, H + k * 0.03, k * 0.018, 2.4, mix(cool, bright, 0.42), mix(deep, cool, 0.4));
  for (const [x, y, tall] of [[left + k * 0.02, 0.03, 0.17], [left + k * 0.33, 0.034, 0.105], [right - k * 0.03, 0.03, 0.18], [right - k * 0.35, 0.034, 0.1]]) pine(c, x, H + k * y, k * tall, 0.18);
  house(c, left + k * 0.13, H + k * 0.05, k * 0.145, 1, walls[0]);
  house(c, right - k * 0.12, H + k * 0.052, k * 0.15, -1, walls[2]);
  const road = (v: number): Dot => [w * 0.5 + k * 0.075 * Math.sin(v * 3.6) * v, H + k * 0.03 + (bottom - H) * v];
  const wide = (v: number) => k * (0.012 + 0.17 * v ** 1.35);
  const lane: Dot[] = [];
  for (let i = 0; i <= 30; i++) lane.push([road(i / 30)[0] - wide(i / 30), road(i / 30)[1]]);
  for (let i = 30; i >= 0; i--) lane.push([road(i / 30)[0] + wide(i / 30), road(i / 30)[1]]);
  shape(c, lane, slope(c, H, rgba('#ffd9b0', 0.5), rgba(cool, 0.12), bottom));
  const lamps = [0.05, 0.16, 0.34].flatMap((v, i) => [-1, 1].map((side) => {
    const [x, y] = road(v), z = k * (0.045 + i * 0.026);
    return [x + side * (wide(v) + z * 0.32), y, z];
  }));
  for (const [x, y, z] of lamps) {
    c.save();
    c.translate(x, y);
    c.scale(1, 0.3);
    glow(c, 0, 0, z * 1.5, '255,190,110', 0.6);
    c.restore();
    line(c, [[x, y], [x, y - z]], '#2a2350', z * 0.045);
    c.fillStyle = '#ffe3a0';
    c.fillRect(x - z * 0.075, y - z * 1.14, z * 0.15, z * 0.17);
    shape(c, [[x - z * 0.13, y - z * 1.13], [x, y - z * 1.28], [x + z * 0.13, y - z * 1.13]], bright);
  }
  s.live(0.98, (g, t) => {
    g.globalCompositeOperation = 'lighter';
    lamps.forEach(([x, y, z], i) => dot(g, x, y - z * 1.06, z * 0.62, '#ffc070', 0.75 + 0.1 * Math.sin(t * 1.4 + i)));
    g.globalCompositeOperation = 'source-over';
    for (const [x, y, z] of chimneys.slice(-2)) for (let i = 0; i < 6; i++) {
      const p = (t * 0.1 + i / 6) % 1;
      dot(g, x + z * 0.4 * p * p, y - z * 0.9 * p, z * (0.06 + 0.2 * p), '#cfd8ff', 0.26 * (1 - p));
    }
  });

  // 近景：女生和雪人隔着雪路相望，左右是挂着彩灯的松树。
  c = s.plane(1.3, { top: H - k * 0.5, over: true });
  const near = H + (bottom - H) * 0.64;
  drift(c, near, k * 0.03, 0.3, mix(cool, bright, 0.6), mix(deep, cool, 0.3));
  const trees = [[left + k * 0.005, near + k * 0.02, k * 0.42], [right - k * 0.005, near + k * 0.02, k * 0.45]];
  for (const [x, y, tall] of trees) pine(c, x, y, tall);
  const lit = { rim: '#ffe2c4', shade: '#1c1c58', dim: 0.1 };
  const gx = left + k * 0.215, gy = near + k * 0.075, mx = right - k * 0.215, my = near + k * 0.085;
  if (!s.alive) disc(c, gx, gy, k * 0.055, rgba('#1c2468', 0.4), k * 0.009);
  disc(c, mx, my, k * 0.1, rgba('#1c2468', 0.4), k * 0.014);
  const her = (g: Pen) => {
    girl(g, { winter: true, hue: '#5a3648', skirt: '#3c4a94', arms: [[[-8.4, -79], [-13, -69], [-11, -59]], [[8.4, -79], [13.4, -71], [19.4, -76]]] });
    line(g, [[19.4, -76], [23.6, -86]], '#c9b7c9', 0.6);
  };
  if (!s.alive) figure(c, gx, gy, k * 0.335, her, lit);
  figure(c, mx, my, k * 0.27, snowman, { ...lit, flip: -1, light: [-1, -0.7], edge: 1.3, dim: 0.04 });
  if (s.alive) {
    // 女生穿过雪路走到雪人身边，齐放时靠上去。
    const size = k * 0.335, walker = actor(s, size, lit, her), from = Math.max(gx, mx - k * 0.72);
    s.live(1.3, (g, t, mood) => {
      const { near, hold, joy } = stageOf(mood);
      const x = lerp(lerp(from, mx - k * 0.27, near), mx - k * 0.19, hold), moving = near > 0.01 && near < 0.99;
      const hop = size * 0.02 * Math.abs(Math.sin(t * (moving ? 7 : 5.2))) * (moving ? 0.9 : joy), lean = 0.045 * hold;
      shadow(g, x, gy, size * 0.15);
      walker(g, mood, { x, y: gy - hop, lean });
      sparks(g, t, x + size * 0.238 + size * 0.86 * Math.sin(lean), gy - hop - size * 0.87, k * 0.03 * (1 + 0.35 * joy));
    }, { over: true });
    s.frame = { x: mx - k * 0.13, y: my + k * 0.05, tall: k * 0.56, wide: k * 0.5, before: { x: (from + mx) / 2, tall: k * 0.56, wide: mx - from + k * 0.3 } };
  } else sparkler(s, gx + k * 0.335 * 0.238, gy - k * 0.335 * 0.87, k * 0.03, 1.3);
  s.live(1.3, (g, t) => {
    const hues = ['#ffcf70', '#ff7f9f', '#8fd8ff'];
    for (const [x, y, tall] of trees) for (let i = 0; i < 20; i++) {
      const v = 0.16 + (i / 20) * 0.72;
      dot(g, x + tall * 0.27 * v * Math.sin(i * 2.4), y - tall * (1 - v), k * 0.02, hues[i % 3], 0.62 + 0.36 * Math.sin(t * 1.5 + i * 2));
    }
  }, { over: true });
  const flakes = Array.from({ length: 80 }, () => [rand(), rand(), rand() ** 2, rand() * TAU]);
  s.live(1.2, (g, t, { detail }) => {
    for (let i = 0; i < flakes.length; i += 3 - detail) {
      const [x, y, z, p] = flakes[i];
      const yy = ((y + t * (0.02 + z * 0.035)) % 1) * bottom;
      g.globalAlpha = 0.3 + z * 0.5;
      disc(g, ((x + t * 0.005) % 1) * w + 12 * Math.sin(t * 0.5 + p), yy, 0.8 + z * 1.9, '#fff');
    }
  }, { over: true });
  s.pool = 1.3;
  return s.done();
};

export default paint;
