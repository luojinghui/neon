import { glow, random } from '../../landscape';
import { actor, lerp, shadow, stageOf } from '../cast';
import { astronaut, figure, rabbit, rocket } from '../figures';
import { aurora, disc, dot, line, mix, rgba, shape, TAU, tones, type Dot, type Scene } from '../kit';

type Pen = CanvasRenderingContext2D;
// 月球
const paint: Scene = (s) => {
  const { w, h, H, k, tone, left, right, bottom } = s;
  const c0 = s.plane(0.24, { sky: true });
  const rand = random(0.873);
  const deep = c0.createLinearGradient(0, 0, 0, H);
  deep.addColorStop(0, '#020208');
  deep.addColorStop(0.6, mix(tone.sky[1], '#020208', 0.35));
  deep.addColorStop(1, tone.sky[2]);
  c0.fillStyle = deep;
  c0.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const u = rand(), spread = (rand() + rand() + rand() - 1.5) * 0.3;
    glow(c0, u * w, h * (0.12 + u * 0.42 + spread), k * (0.03 + rand() * 0.16), i % 3 ? tone.mist : tone.glow, 0.028);
  }
  for (let i = 0; i < (w * h) / 420; i++) {
    const r = rand() ** 7 * 1.3 + 0.3;
    disc(c0, rand() * w, rand() * H, r, `rgba(255,255,255,${0.15 + rand() * 0.7})`);
  }
  if (tone === tones.aurora) aurora(s);
  // 地球从地平线后升起。
  let c = s.plane(0.5, { top: H - k * 0.6 });
  const R = k * 0.42, ex = w * 0.5, ey = H + R * 0.5;
  glow(c, ex, ey, R * 1.65, '80,160,255', 0.5);
  c.save();
  c.beginPath();
  c.arc(ex, ey, R, 0, TAU);
  c.clip();
  const ocean = c.createLinearGradient(ex - R, ey - R, ex + R, ey + R * 0.4);
  ocean.addColorStop(0, '#3f9be8');
  ocean.addColorStop(0.5, '#1c559f');
  ocean.addColorStop(1, '#0a1d44');
  c.fillStyle = ocean;
  c.fillRect(ex - R, ey - R, R * 2, R * 2);
  const blob = (x: number, y: number, rx: number, ry: number, color: string, seedling: number) => {
    const jag = random(seedling);
    const points = Array.from({ length: 40 }, (_, i): Dot => {
      const a = (i * TAU) / 40, d = 0.86 + 0.16 * Math.sin(a * 3 + seedling * 9) + 0.1 * Math.sin(a * 7 + seedling * 30) + jag() * 0.07;
      return [ex + R * (x + Math.cos(a) * rx * d), ey + R * (y + Math.sin(a) * ry * d)];
    });
    shape(c, points, color);
  };
  blob(-0.3, -0.52, 0.32, 0.2, '#3f9f72', 0.12);
  blob(-0.1, -0.24, 0.2, 0.17, '#4aa873', 0.34);
  blob(0.42, -0.46, 0.26, 0.15, '#2f7f66', 0.56);
  blob(0.56, -0.12, 0.17, 0.16, '#296a5c', 0.78);
  blob(-0.66, -0.2, 0.15, 0.12, '#55b07c', 0.9);
  for (let i = 0; i < 26; i++) {
    const y = -0.86 + rand() * 0.95, x = (rand() - 0.5) * 1.8;
    c.save();
    c.translate(ex + R * x, ey + R * y);
    c.rotate(-0.12);
    disc(c, 0, 0, R * (0.08 + rand() * 0.2), `rgba(255,255,255,${0.16 + rand() * 0.28})`, R * (0.012 + rand() * 0.022));
    c.restore();
  }
  const dark = c.createRadialGradient(ex - R * 0.45, ey - R * 0.6, R * 0.5, ex - R * 0.2, ey - R * 0.3, R * 1.3);
  dark.addColorStop(0, 'rgba(3,6,20,0)');
  dark.addColorStop(1, 'rgba(3,6,20,.9)');
  c.fillStyle = dark;
  c.fillRect(ex - R, ey - R, R * 2, R * 2);
  c.restore();
  c.strokeStyle = 'rgba(160,214,255,.85)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(ex, ey, R, -2.9, -0.7);
  c.stroke();
  const dust = mix('#a3a2e0', tone.lit, 0.3);
  const ground = (g: Pen, y: number, amp: number, seed: number, a: string, b: string) => {
    const r = random(seed), phase = r() * 9, points: Dot[] = [[0, h]];
    for (let i = 0; i <= 80; i++) {
      const u = i / 80;
      points.push([w * u, y - amp * (0.5 * Math.sin(u * 6 + phase) + 0.3 * Math.sin(u * 15 + phase * 2) + 0.16 * Math.sin(u * 37)) - amp * 1.6 * Math.abs(u - 0.5)]);
    }
    points.push([w, h]);
    const fill = g.createLinearGradient(0, y - amp * 1.4, 0, bottom);
    fill.addColorStop(0, a);
    fill.addColorStop(1, b);
    shape(g, points, fill);
    line(g, points.slice(1, -1), rgba('#dff0ff', 0.45), 1);
  };
  const crater = (g: Pen, x: number, y: number, r: number, base: string) => {
    disc(g, x, y, r, mix(base, '#ffffff', 0.24), r * 0.3);
    disc(g, x, y + r * 0.035, r * 0.92, mix(base, '#05060f', 0.62), r * 0.25);
    disc(g, x + r * 0.05, y + r * 0.09, r * 0.74, mix(base, '#05060f', 0.38), r * 0.16);
  };
  c = s.plane(0.8, { top: H - k * 0.14 });
  ground(c, H + k * 0.012, k * 0.032, 0.23, mix(dust, '#0a0c1c', 0.42), mix(dust, '#0a0c1c', 0.78));
  for (const [u, v, r] of [[0.2, 0.05, 0.05], [0.44, 0.035, 0.03], [0.68, 0.055, 0.06], [0.88, 0.04, 0.035]]) crater(c, w * u, H + k * v, k * r, mix(dust, '#0a0c1c', 0.52));
  c = s.plane(1.25, { top: H - k * 0.35, over: true });
  const near = H + (bottom - H) * 0.5;
  ground(c, near, k * 0.03, 0.47, mix(dust, '#0a0c1c', 0.22), mix(dust, '#06070f', 0.86));
  for (const [u, v, r] of [[0.5, 0.3, 0.085], [0.76, 0.62, 0.11], [0.17, 0.7, 0.07], [0.9, 0.2, 0.05]]) crater(c, w * u, near + (bottom - near) * v, k * r, mix(dust, '#0a0c1c', 0.45));
  // 两位宇航员并肩坐着，旁边是玉兔和小火箭。
  const size = k * 0.215, ay = near + k * 0.085, ax = left + k * 0.135, pal = ax + size * 0.72;
  const starlit = { rim: '#cfe4ff', shade: '#1b1650', dim: 0.05, light: [0.9, -0.9] as Dot, edge: 1.2 };
  if (!s.alive) for (const [x, wide] of [[ax, 0.36], [pal, 0.36], [pal + size * 0.72, 0.24]]) disc(c, x, ay + size * 0.02, size * wide, 'rgba(8,8,34,.45)', size * 0.06);
  const rx = right - k * 0.125, ry = near + k * 0.06;
  disc(c, rx, ry, k * 0.09, 'rgba(8,8,34,.45)', k * 0.013);
  figure(c, rx, ry, k * 0.235, rocket, starlit);
  const blue = (g: Pen) => astronaut(g, { accent: '#7fb4ff', wave: false }), pink = (g: Pen) => astronaut(g, { accent: '#ff9ac4', ears: true, wave: true });
  // 靠近之后两人的头盔碰在一起。
  const palAt = (near: number, hold: number) => ax + size * lerp(lerp(s.alive ? 0.84 : 0.72, 0.68, near), 0.55, hold);
  if (s.alive) {
    const one = actor(s, size, starlit, blue), two = actor(s, size * 0.94, starlit, pink), bunny = actor(s, size * 0.52, starlit, rabbit);
    s.live(1.25, (g, t, mood) => {
      const { near, hold, joy, jump } = stageOf(mood), x = palAt(near, hold), rx = pal + size * 0.86;
      shadow(g, ax, ay, size * 0.3);
      shadow(g, x, ay, size * 0.3);
      shadow(g, rx, ay, size * 0.2);
      bunny(g, mood, { x: rx, y: ay - size * (0.14 * Math.abs(Math.sin(t * 2.6)) * joy + 0.2 * jump) });
      two(g, mood, { x, y: ay, lean: -0.1 * hold });
      one(g, mood, { x: ax, y: ay, lean: 0.07 * hold });
    }, { over: true });
    s.frame = { x: ax + size * 0.5, y: ay + size * 0.14, tall: size * 1.9, wide: size * 1.9 };
  } else {
    figure(c, ax, ay, size, blue, starlit);
    figure(c, pal, ay, size * 0.94, pink, starlit);
    figure(c, pal + size * 0.74, ay, size * 0.52, rabbit, starlit);
  }
  // 面罩里映出远处的烟花，舷窗透出暖光。
  s.live(1.25, (g, t, mood) => {
    const { color } = mood, { near, hold } = stageOf(mood);
    g.globalCompositeOperation = 'lighter';
    [[ax + size * 0.05 * hold, 1], [s.alive ? palAt(near, hold) - size * 0.07 * hold : pal, 0.94]].forEach(([x, z], n) => {
      for (let j = 0; j < 2; j++) {
        const p = (t * 0.32 + j * 0.5 + n * 0.23) % 1, u = size * z;
        const cx = x + u * (j ? 0.07 : -0.05), cy = ay - u * (j ? 0.68 : 0.74), reach = u * 0.075 * Math.sqrt(p);
        for (let i = 0; i < 9; i++) dot(g, cx + Math.cos((i * TAU) / 9) * reach, cy + Math.sin((i * TAU) / 9) * reach, u * 0.022, j ? '#ffd9a0' : color, (1 - p) * 0.95);
      }
    });
    dot(g, rx, ry - k * 0.132, k * 0.05, '#ffb85c', 0.5 + 0.12 * Math.sin(t * 1.6));
  }, { over: true });
  s.pool = 1.4;
  return s.done();
};

export default paint;
