import { glow, random } from '../../landscape';
import { stageOf } from '../cast';
import { disc, dot, line, mix, rgba, shape, sky, type Dot, type Scene } from '../kit';

// 演唱会：荧光棒跟随烟花配色。
// 台上的背影，按年轻人的日常穿搭画：丸子头、卫衣帽、长发。
type Hair = 'short' | 'bun' | 'long' | 'hood';
function person(c: CanvasRenderingContext2D, x: number, y: number, size: number, hair: Hair, arm: 1 | -1) {
  const color = '#140720';
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const skirt = hair === 'bun' || hair === 'long';
  const body = new Path2D(
    skirt
      ? 'M-.09 0L-.1-.3L-.25-.34C-.19-.56-.15-.66-.16-.8C-.17-.96-.12-1.02-.05-1.04L.05-1.04C.12-1.02.17-.96.16-.8C.15-.66.19-.56.25-.34L.1-.3L.09 0L.02 0L.015-.3L-.015-.3L-.02 0Z'
      : 'M-.15 0L-.17-.56C-.23-.74-.23-.98-.09-1.04L.09-1.04C.23-.98.23-.74.17-.56L.15 0L.03 0L.01-.44L-.01-.44L-.03 0Z'
  );
  const top = -1.04;
  c.fillStyle = color;
  c.fill(body);
  line(c, [[arm * 0.14, top + 0.12], [arm * 0.36, top - 0.02], [arm * 0.44, top - 0.34]], color, 0.1);
  c.fillStyle = color;
  c.fillRect(-0.045, top - 0.1, 0.09, 0.14);
  disc(c, 0, top - 0.17, 0.125, color, 0.14);
  if (hair === 'bun') disc(c, 0.02, top - 0.345, 0.07, color);
  if (hair === 'long') c.fill(new Path2D(`M-.14 ${top - 0.19}C-.17 ${top + 0.06}-.16 ${top + 0.18}-.11 ${top + 0.25}L.11 ${top + 0.25}C.16 ${top + 0.18}.17 ${top + 0.06}.14 ${top - 0.19}Z`));
  if (hair === 'hood') disc(c, 0, top - 0.13, 0.155, color, 0.175);
  c.strokeStyle = '#fff0fa';
  c.lineWidth = 0.022;
  c.lineCap = 'round';
  c.beginPath();
  c.ellipse(0, top - (hair === 'hood' ? 0.13 : 0.17), hair === 'hood' ? 0.16 : 0.13, hair === 'hood' ? 0.18 : 0.145, 0, -2.7, -0.44);
  c.stroke();
  c.beginPath();
  c.moveTo(-0.19, top + 0.2);
  c.quadraticCurveTo(-0.19, top + 0.04, -0.08, top + 0.01);
  c.moveTo(0.19, top + 0.2);
  c.quadraticCurveTo(0.19, top + 0.04, 0.08, top + 0.01);
  c.stroke();
  c.restore();
}

const paint: Scene = (s) => {
  const { w, h, H, k, tone, bottom } = s;
  sky(s, { moon: null, sun: 0.5, seed: 0.13, stars: 0.6 });
  const rand = random(0.457);
  let c = s.plane(0.7, { top: H - k * 0.42 });
  // 环形看台与灯海。
  const bowl = (u: number) => H - k * (0.045 + 0.2 * Math.abs(u - 0.5) ** 1.35 * 2);
  const stand: Dot[] = [[0, h]];
  for (let i = 0; i <= 60; i++) stand.push([(w * i) / 60, bowl(i / 60)]);
  stand.push([w, h]);
  const seats = c.createLinearGradient(0, H - k * 0.24, 0, H + k * 0.05);
  seats.addColorStop(0, tone.hills[1]);
  seats.addColorStop(1, tone.hills[4]);
  shape(c, stand, seats);
  line(c, stand.slice(1, -1), rgba(tone.lit, 0.7), 1.4);
  const sea: number[][] = [];
  for (let i = 0; i < 1500; i++) {
    const u = rand(), top = bowl(u), v = rand();
    const x = u * w, y = top + k * 0.012 + v * (H + k * 0.05 - top);
    if (i % 5 === 0) sea.push([x, y, rand() * 9]);
    else disc(c, x, y, 0.5 + rand() * 0.5, rgba(['#ffffff', '#ffd6ea', '#bfe6ff'][i % 3], 0.2 + rand() * 0.5));
  }
  s.live(0.7, (g, t, mood) => {
    const { detail } = mood, { hold, set } = stageOf(mood), color = hold > 0.5 ? set[0] : mood.color;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sea.length; i += 3 - detail) {
      const [x, y, p] = sea[i];
      dot(g, x, y, k * 0.0085, color, 0.32 + 0.38 * Math.sin(t * 1.6 - x * 0.012 + p * 0.2));
    }
  });
  // 舞台：桁架、三块大屏与追光。
  c = s.plane(0.9, { top: H - k * 0.34 });
  const cx = w / 2, wide = k * 0.23, roof = H - k * 0.15, floor = H + k * 0.052;
  const metal = mix(tone.hills[4], '#000000', 0.25);
  const back = c.createLinearGradient(0, roof, 0, floor);
  back.addColorStop(0, mix('#ff4f9a', tone.hills[3], 0.7));
  back.addColorStop(1, mix('#ff7ab8', tone.hills[2], 0.35));
  c.fillStyle = back;
  c.fillRect(cx - wide, roof, wide * 2, floor - roof);
  glow(c, cx, floor - k * 0.04, k * 0.26, '255,120,190', 0.75);
  for (const [dx, sw, sh, up] of [[-0.152, 0.092, 0.088, 0.078], [0.152, 0.092, 0.088, 0.078], [0, 0.17, 0.1, 0.078]]) {
    const x = cx + dx * k - (sw * k) / 2, y = floor - (up + sh) * k;
    const screen = c.createLinearGradient(x, y, x + sw * k, y + sh * k);
    ['#7b5cff', '#ff5fa8', '#ffc36b'].forEach((color, i) => screen.addColorStop([0, 0.55, 1][i], color));
    c.fillStyle = metal;
    c.fillRect(x - 2.5, y - 2.5, sw * k + 5, sh * k + 5);
    c.fillStyle = screen;
    c.fillRect(x, y, sw * k, sh * k);
    c.fillStyle = 'rgba(20,6,40,.16)';
    for (let yy = y; yy < y + sh * k; yy += 2.4) c.fillRect(x, yy, sw * k, 0.8);
  }
  // 大屏里的爱心手势。
  c.save();
  c.translate(cx, floor - k * 0.127);
  c.scale(k * 0.0021, k * 0.0021);
  c.fillStyle = 'rgba(255,255,255,.94)';
  c.fill(new Path2D('M0 14C-24-3-17-18-8-18-3-18 0-14 0-11 0-14 3-18 8-18 17-18 24-3 0 14Z'));
  c.restore();
  if (s.alive) {
    // 齐放时大屏的爱心跟着节拍放大，整片场馆都被它照亮。
    const heart = new Path2D('M0 14C-24-3-17-18-8-18-3-18 0-14 0-11 0-14 3-18 8-18 17-18 24-3 0 14Z');
    s.live(0.9, (g, t, mood) => {
      const { cheer, hold, set } = stageOf(mood), on = Math.max(cheer * 0.7, hold);
      if (on < 0.02) return;
      const y = floor - k * 0.127, z = k * 0.0021 * (1 + 0.35 * on * (0.75 + 0.25 * Math.sin(t * 10.4)));
      g.globalCompositeOperation = 'lighter';
      dot(g, cx, y, k * 0.2, set[0], 0.55 * on);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = on;
      g.translate(cx, y);
      g.scale(z, z);
      g.fillStyle = '#ffffff';
      g.fill(heart);
    });
    s.frame = { x: cx, y: H + k * 0.27, tall: k * 0.56, wide: k * 0.52 };
  }
  for (const y of [roof, roof - k * 0.02]) line(c, [[cx - wide * 1.08, y], [cx + wide * 1.08, y]], metal, 2.4);
  for (let i = 0; i <= 26; i++) line(c, [[cx - wide * 1.08 + (wide * 2.16 * i) / 26, roof - (i % 2) * k * 0.02], [cx - wide * 1.08 + (wide * 2.16 * Math.min(26, i + 1)) / 26, roof - ((i + 1) % 2) * k * 0.02]], metal, 1.2);
  for (const side of [-1, 1]) {
    c.fillStyle = metal;
    c.fillRect(cx + side * wide * 1.04 - k * 0.009, roof - k * 0.03, k * 0.018, floor - roof + k * 0.03);
    c.fillRect(cx + side * wide * 1.2 - k * 0.013, roof + k * 0.02, k * 0.026, k * 0.12);
  }
  (['long', 'bun', 'short', 'hood'] as const).forEach((hair, i) => person(c, cx + [-0.055, -0.02, 0.02, 0.055][i] * k, floor, k * 0.036, hair, i % 2 ? 1 : -1));
  s.live(0.9, (g, t) => {
    g.globalCompositeOperation = 'lighter';
    const hues = ['#ff6fb4', '#7fb8ff', '#b78cff', '#ffd48a', '#7fe8ff', '#ff8fc8'];
    for (let i = 0; i < 6; i++) {
      const x = cx + wide * (-1 + (i * 2) / 5), a = -Math.PI / 2 + (i - 2.5) * 0.19 + 0.26 * Math.sin(t * 0.5 + i * 1.3);
      const L = k * 0.72, far: Dot = [x + Math.cos(a) * L, roof + Math.sin(a) * L], nx = -Math.sin(a), ny = Math.cos(a);
      const beam = g.createLinearGradient(x, roof, ...far);
      beam.addColorStop(0, rgba(hues[i], 0.36));
      beam.addColorStop(0.4, rgba(hues[i], 0.075));
      beam.addColorStop(1, rgba(hues[i], 0));
      shape(g, [[x - 1.5, roof], [x + 1.5, roof], [far[0] - nx * k * 0.05, far[1] - ny * k * 0.05], [far[0] + nx * k * 0.05, far[1] + ny * k * 0.05]], beam);
      dot(g, x, roof, k * 0.026, hues[i], 0.95);
    }
  });
  // 前排观众：剪影不动，荧光棒跟着节拍摆。
  for (let r = 0; r < 4; r++) {
    const y = H + k * 0.05 + (bottom - H - k * 0.05) * [0.05, 0.27, 0.56, 0.95][r], size = k * [0.034, 0.05, 0.075, 0.108][r];
    const layer = s.plane(1 + r * 0.16, { top: y - size * 2.4, over: true });
    const ink = mix(mix(tone.hills[4], '#04030a', 0.4), '#c04a90', 0.16 - r * 0.045);
    layer.fillStyle = ink;
    layer.fillRect(0, y + size * 0.4, w, h - y);
    const sticks: number[][] = [];
    for (let x = -rand() * size; x < w + size; x += size * (0.98 + rand() * 0.3)) {
      const yy = y + rand() * size * 0.28;
      disc(layer, x, yy, size * 0.35, ink, size * 0.4);
      disc(layer, x, yy + size * 0.85, size * 0.62, ink, size * 0.56);
      const hair = rand();
      if (hair > 0.72) disc(layer, x, yy - size * 0.47, size * 0.18, ink);
      else if (hair < 0.2) for (const e of [-1, 1]) disc(layer, x + e * size * 0.3, yy - size * 0.36, size * 0.17, ink);
      layer.strokeStyle = rgba('#ff9fd0', 0.34 - r * 0.05);
      layer.lineWidth = 1;
      layer.beginPath();
      layer.arc(x, yy, size * 0.38, -2.5, -0.64);
      layer.stroke();
      if (rand() > 0.47) sticks.push([x + size * 0.52, yy + size * 0.2, rand()]);
    }
    s.live(1 + r * 0.16, (g, t, mood) => {
      // 荧光棒原来各有颜色，齐放时换成同一种，并且举得更高。
      const { cheer, hold, set } = stageOf(mood), high = 1 + 0.4 * cheer;
      for (let i = 0; i < sticks.length; i += 3 - mood.detail) {
        const [x, yy, p] = sticks[i];
        const a = (0.3 + 0.12 * cheer) * Math.sin(t * 2.6 + x * 0.006 + p * 0.9) + (p - 0.5) * 0.24;
        const hand: Dot = [x + Math.sin(a) * size * 0.7, yy - Math.cos(a) * size * 0.7 * high], tip: Dot = [x + Math.sin(a) * size * 1.5, yy - Math.cos(a) * size * 1.32 * high];
        g.globalAlpha = 1;
        line(g, [[x, yy + size * 0.3], hand], ink, size * 0.16);
        const color = hold * 1.05 > p ? set[0] : p > 0.8 ? '#8fdcff' : p > 0.62 ? '#ffffff' : mood.color;
        g.globalCompositeOperation = 'lighter';
        dot(g, (hand[0] + tip[0]) / 2, (hand[1] + tip[1]) / 2, size * 0.66, color, 0.38);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        line(g, [hand, tip], rgba(mix(color, '#ffffff', 0.28), 0.78), Math.max(1.2, size * 0.068));
      }
    }, { over: true });
  }
  s.pool = 0.8;
  return s.done();
};

export default paint;
