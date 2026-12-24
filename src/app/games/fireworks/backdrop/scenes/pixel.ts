import { random, surface } from '../../landscape';
import { stageOf } from '../cast';
import { aurora, dot, mix, rgba, tones, type Dot, type Scene } from '../kit';

// 像素城
const paint: Scene = (s) => {
  const { w, h, H, k, tone } = s;
  const P = Math.max(2, Math.round(k / 150)), rand = random(0.337);
  const cols = Math.ceil(w / P), rows = Math.ceil(h / P), hz = Math.round(H / P);
  // 先画在一格一像素的小图上，再不平滑地放大。
  type Px = (x: number, y: number, a: number, b: number, color: string) => void;
  const sprite = (depth: number, draw: (px: Px) => void, options?: Parameters<typeof s.plane>[1]) => {
    const small = surface(cols, rows);
    draw((x, y, a, b, color) => {
      small.fillStyle = color;
      small.fillRect(Math.round(x), Math.round(y), Math.round(a), Math.round(b));
    });
    const layer = s.plane(depth, options);
    layer.imageSmoothingEnabled = false;
    layer.drawImage(small.canvas, 0, 0, cols * P, rows * P);
  };
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  sprite(0.24, (px) => {
    const ramp = [tone.sky[0], mix(tone.sky[0], tone.sky[1], 0.7), tone.sky[1], mix(tone.sky[1], tone.sky[2], 0.6), tone.sky[2], mix(tone.sky[2], tone.sky[3], 0.55), tone.sky[3], mix(tone.sky[3], tone.sky[4], 0.55), tone.sky[4]];
    for (let y = 0; y <= hz; y++) {
      const v = (y / hz) ** 1.25 * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(v));
      px(0, y, cols, 1, ramp[i]);
      for (let x = 0; x < cols; x++) if (v - i > (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16) px(x, y, 1, 1, ramp[i + 1]);
    }
    for (let i = 0; i < 90; i++) {
      const x = rand() * cols, y = rand() ** 1.3 * hz * 0.72;
      px(x, y, 1, 1, i % 4 ? 'rgba(255,255,255,.55)' : '#fff');
      if (i % 15 === 0) [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([a, b]) => px(Math.round(x) + a, Math.round(y) + b, 1, 1, 'rgba(255,255,255,.45)'));
    }
    const mx = Math.round(cols * 0.77), my = Math.round(rows * 0.19), r = 7;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
      if (x * x + y * y <= r * r + 2 && (x + 4) ** 2 + (y + 3) ** 2 > r * r) px(mx - x, my + y, 1, 1, x > 3 ? '#fff6dc' : '#ffe3a8');
  }, { sky: true });
  if (s.tone === tones.aurora) aurora(s);
  // 像素云缓慢平移。
  const puff = ['...####.......', '..######.###..', '.############.', '##############', '.############.'];
  s.live(0.42, (g, t) => {
    [[0.1, 0.51, 2], [0.62, 0.57, 1], [0.9, 0.49, 1], [0.4, 0.61, 1]].forEach(([u, v, size], n) => {
      const x0 = Math.round((((u + t * 0.004 * (n % 2 ? 1 : 0.6)) % 1.2) - 0.1) * cols), y0 = Math.round(v * rows);
      puff.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch !== '#') return;
        g.fillStyle = y < 2 ? tone.lit : mix(tone.lit, tone.shade, 0.4 + y * 0.1);
        g.globalAlpha = 0.72;
        g.fillRect((x0 + x * size) * P, (y0 + y * size) * P, size * P, size * P);
      }));
    });
  });
  const blinks: Dot[] = [];
  const city = (px: Px, low: number, high: number, wide: number, color: string, lit: string[], density: number, frame: number) => {
    for (let x = -3; x < cols; ) {
      const bw = Math.round(wide * (0.6 + rand() * 0.8)), u = (x + bw / 2) / cols;
      const bh = Math.round(((low + rand() * (high - low)) * (1 - frame + frame * Math.min(1, Math.abs(u - 0.5) * 2.3)) * k) / P);
      px(x, hz - bh, bw, bh + 1, color);
      px(x, hz - bh, bw, 1, mix(color, tone.lit, 0.35));
      px(x + bw - 1, hz - bh, 1, bh, mix(color, '#000000', 0.25));
      if (rand() > 0.6) px(x + 2, hz - bh - 2, 3, 2, color);
      if (rand() > 0.72) {
        px(x + bw / 2, hz - bh - 6, 1, 6, color);
        blinks.push([Math.round(x + bw / 2), hz - bh - 7]);
      }
      for (let yy = hz - bh + 3; yy < hz - 1; yy += 3) for (let xx = x + 2; xx < x + bw - 2; xx += 3) if (rand() < density) px(xx, yy, 1, 2, lit[Math.floor(rand() * lit.length)]);
      x += bw + (rand() > 0.7 ? 1 : 0);
    }
  };
  sprite(0.6, (px) => city(px, 0.08, 0.27, 11, mix(tone.hills[0], tone.hills[1], 0.7), [mix(tone.lit, '#ffffff', 0.2)], 0.12, 0.45), { top: H - k * 0.4 });
  sprite(0.95, (px) => city(px, 0.06, 0.32, 16, tone.hills[3], ['#ffd166', '#ffd166', '#ff7eb6', '#74e0ff'], 0.42, 0.8), { top: H - k * 0.44 });
  s.live(0.95, (g, t) => {
    if (Math.sin(t * 2.4) > 0) for (const [x, y] of blinks) {
      g.fillStyle = '#ff5f7f';
      g.fillRect(x * P, y * P, P, P);
    }
  });
  sprite(1.05, (px) => {
    px(0, hz, cols, rows - hz, tone.water[1]);
    for (let y = hz; y < rows; y++) {
      const v = (y - hz) / (rows - hz);
      px(0, y, cols, 1, mix(tone.water[0], tone.water[2], Math.floor(v * 6) / 6));
      for (let i = 0; i < 9; i++) px(rand() * cols, y, 2 + rand() * (3 + v * 9), 1, rgba(tone.lit, 0.06 + rand() * 0.18 * (1 - v)));
    }
    for (let i = 0; i < 150; i++) px(rand() * cols, hz + rand() ** 2 * (rows - hz) * 0.4, 2 + rand() * 3, 1, rgba(['#ffd166', '#ff7eb6', '#74e0ff'][i % 3], 0.4 * rand()));
    px(0, hz, cols, 2, tone.hills[4]);
    for (let x = 0; x < cols; x += 6) px(x, hz - 2, 1, 2, tone.hills[4]);
    px(0, hz - 3, cols, 1, mix(tone.hills[4], tone.lit, 0.25));
  }, { top: H - P * 4 });
  // 前景木码头：两个小人、一只会甩尾巴的猫。
  const art = {
    a: ['..hhhh..', '.hhhhhh.', '.hhhhhh.', '.hhhhhh.', '..pppp..', '.pppppp.', 'pppppppp', 'p.pppp.p', 'p.pppp.p', '..bbbb..', '..bbbb..', '..b..b..', '..b..b..', '..w..w..'],
    b: ['..kkkk..', '.kkkkkk.', '.kkkkkk.', '..ssss..', '.tttttt.', 'tttttttt', 'tttttttt', 't.tttt.t', 't.tttt.t', '..nnnn..', '..nnnn..', '..n..n..', '..n..n..', '..w..w..'],
    c: ['o...o.', 'ooooo.', 'ooooo.', '.oooo.', '.ooooo', 'oooooo', 'oooooo']
  };
  const inks: Record<string, string> = { h: '#7a3b52', p: '#ff7eb6', b: '#ffd9ec', w: '#f8f4ff', k: '#1d1736', s: '#f2b48c', t: '#6fd6ff', n: '#3c4a9a', o: '#ffb45e' };
  const end = Math.round(s.bottom / P), dock = hz + Math.round((end - hz) * 0.6), x0 = Math.round(s.left / P) + 14;
  sprite(1.35, (px) => {
    const wood = mix(tone.hills[4], '#8a5a4a', 0.42), span = Math.round(cols * 0.52);
    px(0, dock, span, 5, wood);
    px(0, dock, span, 1, mix(wood, tone.lit, 0.45));
    for (let x = 0; x < span; x += 9) px(x, dock + 1, 1, 4, mix(wood, '#000000', 0.35));
    for (let x = 6; x < span; x += 22) px(x, dock + 5, 3, rows, mix(wood, '#000000', 0.4));
    const put = (rowsOf: string[], x: number, y: number) => rowsOf.forEach((row, j) => [...row].forEach((ch, i) => inks[ch] && px(x + i, y + j, 1, 1, inks[ch])));
    if (!s.alive) {
      put(art.a, x0, dock - art.a.length);
      put(art.b, x0 + 10, dock - art.b.length);
    }
    put(art.c, x0 + 25, dock - art.c.length);
    const lamp = span - 6;
    px(lamp, dock - 26, 1, 26, mix(tone.hills[4], tone.lit, 0.2));
    px(lamp - 2, dock - 28, 5, 3, '#ffe39a');
  }, { top: H - k * 0.3, over: true });
  if (s.alive) {
    // 男生一格一格走过来，牵上手以后头顶冒出一颗像素爱心。
    const people = (['a', 'b'] as const).map((key) => {
      const small = surface(8, 14);
      art[key].forEach((row, j) => [...row].forEach((ch, i) => {
        if (!inks[ch]) return;
        small.fillStyle = inks[ch];
        small.fillRect(i, j, 1, 1);
      }));
      return small.canvas;
    });
    const heart = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
    s.live(1.35, (g, t, mood) => {
      const { near, hold, joy, light, lit, set } = stageOf(mood), beat = Math.floor(t * 4) % 2;
      const gap = Math.round(15 - 4 * near - 3 * hold), up = joy > 0.4 ? beat : 0;
      g.imageSmoothingEnabled = false;
      [[x0, up], [x0 + gap, near > 0 && near < 1 ? beat : joy > 0.4 ? 1 - beat : 0]].forEach(([x, y], i) => g.drawImage(people[i], x * P, (dock - 14 - y) * P, 8 * P, 14 * P));
      if (light > 0.05) {
        g.globalAlpha = Math.min(1, light);
        g.fillStyle = mix(lit, '#ffffff', 0.5);
        g.fillRect((x0 + 2) * P, (dock - 14 - up) * P, 4 * P, P);
        g.fillRect((x0 + gap + 2) * P, (dock - 14) * P, 4 * P, P);
        g.globalAlpha = 1;
      }
      if (hold < 0.6) return;
      const cx = x0 + Math.round((gap + 8) / 2) - 3, cy = dock - 24 - (Math.floor(t * 1.6) % 2);
      g.globalCompositeOperation = 'lighter';
      dot(g, (cx + 3.5) * P, (cy + 3) * P, 11 * P, set[0], 0.5);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = mix(set[0], '#ffffff', 0.12);
      heart.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && g.fillRect((cx + i) * P, (cy + j) * P, P, P)));
      g.fillStyle = '#ffffff';
      g.fillRect((cx + 1) * P, (cy + 1) * P, P, P);
    }, { over: true });
    s.frame = { x: (x0 + 14) * P, y: (dock + 5) * P, tall: 46 * P, wide: 42 * P };
  }
  s.live(1.35, (g, t) => {
    g.fillStyle = inks.o;
    const up = Math.floor(t * 2) % 2;
    g.fillRect((x0 + 31) * P, (dock - 3 - up) * P, P, 2 * P);
    g.fillRect((x0 + 32) * P, (dock - 4 - up * 2) * P, P, 2 * P);
    g.globalCompositeOperation = 'lighter';
    dot(g, (Math.round(cols * 0.52) - 5.5) * P, (dock - 26.5) * P, k * 0.12, '#ffcf70', 0.6 + 0.06 * Math.sin(t * 5));
  }, { over: true });
  s.mirror = 0.7;
  return s.done();
};

export default paint;
