import { glow, random } from '../../landscape';
import { stageOf } from '../cast';
import { clouds, disc, dot, line, mix, rgba, ridge, shape, sky, TAU, type Dot, type Scene } from '../kit';

// 游乐园
const paint: Scene = (s) => {
  const { w, h, H, k, tone, left, right, bottom } = s;
  sky(s, { moon: [0.2, 0.17], sun: 0.62, seed: 0.77 });
  clouds(s, [[0.12, 0.08, 0.14, 0.8], [0.5, 0.0, 0.12, 0.7]], 0.55);
  const rand = random(0.291);
  let c = s.plane(0.68, { top: H - k * 0.5, bottom: H + 1 });
  ridge(c, s, { rise: 0.07, color: tone.hills[1], seed: 0.18, rough: 0.2, valley: 0.3 });
  // 过山车：两座驼峰和一个回环。
  const track: Dot[] = [];
  for (let i = 0; i <= 90; i++) {
    const u = i / 90;
    track.push([left - k * 0.04 + u * k * 0.56, H - k * (0.05 + 0.15 * Math.max(0, Math.sin(u * 7.4 + 0.5)) * (1 - u * 0.62))]);
  }
  const steel = mix(tone.hills[2], tone.lit, 0.16);
  track.forEach(([x, y], i) => i % 4 === 0 && line(c, [[x, y], [x, H]], steel, 0.8));
  line(c, track, mix(tone.lit, '#ffffff', 0.2), 2);
  track.forEach(([x, y], i) => i % 3 === 0 && (glow(c, x, y, 6, '255,196,120', 0.65), disc(c, x, y, 0.9, '#fff2d0')));
  // 城堡。
  const cx = w * 0.485, stone = mix(tone.hills[2], tone.lit, 0.12);
  for (const [dx, tall, wide] of [[-0.056, 0.08, 0.027], [0.056, 0.08, 0.027], [-0.03, 0.108, 0.023], [0.03, 0.108, 0.023], [0, 0.138, 0.027]]) {
    const x = cx + dx * k;
    c.fillStyle = stone;
    c.fillRect(x - (wide * k) / 2, H - tall * k, wide * k, tall * k);
    shape(c, [[x - wide * k * 0.68, H - tall * k], [x, H - (tall + 0.05) * k], [x + wide * k * 0.68, H - tall * k]], mix('#6a4be0', tone.hills[1], 0.35));
    glow(c, x, H - tall * k * 0.68, k * 0.022, '255,205,130', 0.9);
    disc(c, x, H - tall * k * 0.68, k * 0.0045, '#fff0c8', k * 0.007);
  }
  c.fillStyle = stone;
  c.fillRect(cx - k * 0.075, H - k * 0.062, k * 0.15, k * 0.062);
  glow(c, cx, H - k * 0.018, k * 0.05, '255,180,110', 0.9);
  disc(c, cx, H, k * 0.016, '#ffe2a6', k * 0.034);
  // 摩天轮：轮圈、座舱与灯随时间转动。
  const R = k * 0.185, ox = right - R * 0.98, oy = H - R * 1.17;
  c = s.plane(0.9, { top: H - k * 0.5 });
  const frame = mix(tone.hills[3], '#000000', 0.1);
  line(c, [[ox - R * 0.42, H], [ox, oy], [ox + R * 0.42, H]], frame, k * 0.012);
  s.live(0.9, (g, t) => {
    const spin = t * 0.09, hues = ['#ff6fae', '#ffd166', '#6fe3ff', '#b58cff'];
    g.strokeStyle = rgba(mix(tone.lit, '#ffffff', 0.3), 0.55);
    g.lineWidth = 0.8;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = spin + (i * TAU) / 16;
      g.moveTo(ox, oy);
      g.lineTo(ox + Math.cos(a) * R, oy + Math.sin(a) * R);
    }
    g.stroke();
    for (const r of [R, R * 0.9]) {
      g.beginPath();
      g.arc(ox, oy, r, 0, TAU);
      g.lineWidth = 1.5;
      g.stroke();
    }
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 48; i++) {
      const a = spin + (i * TAU) / 48, wave = 0.55 + 0.45 * Math.sin(t * 1.7 - i * 0.39);
      dot(g, ox + Math.cos(a) * R * 0.95, oy + Math.sin(a) * R * 0.95, k * 0.017, hues[Math.floor(i / 12)], wave);
    }
    for (let i = 0; i < 8; i++) for (let j = 1; j < 5; j++) {
      const a = spin + (i * TAU) / 8;
      dot(g, ox + Math.cos(a) * R * j * 0.19, oy + Math.sin(a) * R * j * 0.19, k * 0.011, hues[(i + j) % 4], 0.5 + 0.45 * Math.sin(t * 1.7 - j));
    }
    dot(g, ox, oy, k * 0.05, '#ffe3a6', 0.95);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) {
      const a = spin + (i * TAU) / 12, x = ox + Math.cos(a) * R, y = oy + Math.sin(a) * R + k * 0.016;
      disc(g, x, y, k * 0.0135, hues[i % 4], k * 0.0145);
      g.fillStyle = '#fff3cf';
      g.fillRect(x - k * 0.008, y - k * 0.005, k * 0.016, k * 0.007);
    }
  });
  if (s.alive) {
    // 摩天轮中央的灯：先一颗一颗亮起，齐放后连成一颗跳动的爱心。
    const heart = Array.from({ length: 44 }, (_, i): Dot => {
      const a = (i / 44) * TAU;
      return [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))];
    });
    s.live(0.9, (g, t, mood) => {
      const { near, hold, set } = stageOf(mood), on = near * 0.45 + hold * 0.55;
      if (on < 0.01) return;
      const z = (R / 25) * (1 + 0.05 * hold * Math.sin(t * 5.2));
      g.globalCompositeOperation = 'lighter';
      dot(g, ox, oy, R * 0.95, set[0], 0.42 * hold);
      heart.forEach(([x, y], i) => {
        const lit = Math.max(0, Math.min(1, on * 52 - i));
        dot(g, ox + x * z, oy + y * z, k * 0.017, set[0], lit);
        dot(g, ox + x * z, oy + y * z, k * 0.008, '#ffffff', lit * 0.9);
      });
    });
    s.frame = { x: ox, y: H + k * 0.1, tall: k * 0.58, wide: k * 0.46 };
  }
  s.petals = true;
  // 岸边摊位、旗串与人群剪影。
  c = s.plane(1.1, { top: H - k * 0.2 });
  const bank = H + k * 0.012;
  const booths: [number, string][] = [[0.1, '#ff6b8f'], [0.2, '#ffc145'], [0.315, '#5cc9ff'], [0.62, '#ff8f5c'], [0.71, '#9d7bff'], [0.9, '#ff6b8f']];
  for (const [u, color] of booths) {
    const x = w * u, bw = k * 0.088, y = bank - k * 0.052;
    glow(c, x, bank - k * 0.02, k * 0.085, '255,190,110', 0.6);
    c.fillStyle = '#ffd994';
    c.fillRect(x - bw * 0.42, y, bw * 0.84, bank - y);
    c.fillStyle = mix(tone.hills[3], '#000000', 0.1);
    c.fillRect(x - bw * 0.46, bank - k * 0.022, bw * 0.92, k * 0.024);
    for (let i = 0; i < 6; i++) shape(c, [[x - bw / 2 + (bw * i) / 6, y + 2], [x - bw / 2 + (bw * (i + 1)) / 6, y + 2], [x - bw * 0.3 + (bw * 0.6 * (i + 1)) / 6, y - k * 0.036], [x - bw * 0.3 + (bw * 0.6 * i) / 6, y - k * 0.036]], i % 2 ? '#fff3e4' : color);
  }
  for (let i = 0; i < 64; i++) {
    const x = rand() * w, tall = k * (0.026 + rand() * 0.012);
    c.fillStyle = tone.hills[4];
    c.fillRect(x - tall * 0.13, bank - tall * 0.8, tall * 0.26, tall * 0.8);
    disc(c, x, bank - tall * 0.86, tall * 0.14, tone.hills[4]);
  }
  const water = c.createLinearGradient(0, bank, 0, bottom);
  tone.water.forEach((color, i) => water.addColorStop(i / 2, color));
  c.fillStyle = water;
  c.fillRect(0, bank, w, h - bank);
  const spill: [number, string, number][] = [...booths.map(([u, color]): [number, string, number] => [w * u, color, 0.05]), [cx, '#ffc890', 0.05], ...['#ff6fae', '#ffd166', '#6fe3ff', '#b58cff'].map((color, i): [number, string, number] => [ox + (i - 1.5) * R * 0.5, color, 0.05])];
  for (const [x, color, spread] of spill)
    for (let j = 0; j < 46; j++) {
      const v = rand() ** 1.5, y = bank + v * (bottom - bank) * 0.8;
      c.fillStyle = rgba(color, 0.42 * (1 - v) * rand());
      c.fillRect(x + (rand() - 0.5) * k * spread * (1 + v * 1.7), y, k * (0.01 + rand() * 0.035), 1.1);
    }
  // 飘起的气球。
  s.live(1.35, (g, t) => {
    const hues = ['#ff6f9f', '#ffd166', '#7fd8ff', '#c39bff', '#ff9d6b'];
    for (let i = 0; i < 5; i++) {
      const p = (t * 0.022 + i * 0.217) % 1, side = i % 2 ? right - k * (0.05 + i * 0.024) : left + k * (0.05 + i * 0.03);
      const x = side + k * 0.018 * Math.sin(t * 0.7 + i * 2), y = bottom - p * (bottom - h * 0.48), r = k * 0.024;
      // 飘到文字区之前淡出。
      g.globalAlpha = 0.92 * Math.max(0, Math.min(1, (y - h * 0.5) / (h * 0.08)));
      if (!g.globalAlpha) continue;
      line(g, [[x, y + r], [x + 2 * Math.sin(t + i), y + r * 3.2]], 'rgba(255,255,255,.4)', 0.8);
      disc(g, x, y, r, hues[i], r * 1.18);
      disc(g, x - r * 0.35, y - r * 0.42, r * 0.2, 'rgba(255,255,255,.6)', r * 0.3);
    }
  }, { over: true });
  s.mirror = 0.72;
  return s.done();
};

export default paint;
