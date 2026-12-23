/* ---------- 画具：天色、图层与各场景共用的画法 ---------- */
const { random, surface, glow, shore } = Engine.land;
const TAU = Math.PI * 2;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const rgb = (color) => hex(color).join(',');
const rgba = (color, a) => `rgba(${rgb(color)},${a})`;
const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');

// 每种天色给出：天空五阶、地平线余光、远近山色、水色、云的受光与背光。
const tones = {
  dusk: {
    name: '余晖', chip: ['#1f254e', '#bb7387'],
    sky: ['#050619', '#0d1433', '#1f254e', '#4e416b', '#bb7387'], glow: '255,142,88', glowAlpha: 0.68, mist: '255,178,186',
    hills: ['#57415d', '#352e50', '#1d203e', '#10152d', '#080e20'], water: ['#302640', '#151832', '#050819'],
    lit: '#e89a96', shade: '#3a3158', stars: 1
  },
  night: {
    name: '深夜', chip: ['#050a1e', '#2f5688'],
    sky: ['#02030d', '#060b22', '#0d1a40', '#17305f', '#33598c'], glow: '96,150,240', glowAlpha: 0.42, mist: '132,170,236',
    hills: ['#2b4470', '#1b2f57', '#11203f', '#0a142b', '#060c1c'], water: ['#1a3158', '#0c1a38', '#040a1a'],
    lit: '#6d92c8', shade: '#152648', stars: 1.7
  },
  aurora: {
    name: '极光', chip: ['#062a35', '#4fd6a4'],
    sky: ['#02060f', '#041019', '#07202b', '#0f4147', '#2a7268'], glow: '88,220,170', glowAlpha: 0.34, mist: '130,232,205',
    hills: ['#24545a', '#173b45', '#0e2733', '#081824', '#050f18'], water: ['#174b4e', '#0a2531', '#040d17'],
    lit: '#76c4b4', shade: '#103440', stars: 1.5
  },
  candy: {
    name: '粉紫', chip: ['#3a1766', '#ff8fb4'],
    sky: ['#0b0422', '#1c0b42', '#381562', '#7d2f80', '#f585a8'], glow: '255,150,176', glowAlpha: 0.6, mist: '255,176,214',
    hills: ['#8a4290', '#5a2a74', '#371856', '#210f3c', '#140929'], water: ['#5a2a74', '#2a1250', '#0f0626'],
    lit: '#ffa6c4', shade: '#552a78', stars: 0.9
  }
};
let lakeTone = tones.dusk;

// 图层宽高各留 24% 余量，环视时不露边。over 为 true 的图层画在烟花前面。
function studio(width, height, scale, tone) {
  const w = width * 1.24, h = height * 1.24;
  const items = [];
  const s = {
    w, h, H: h * shore, tone, unit: Math.min(w, h), k: Math.min(w, h * 0.75), mirror: 0, pool: 1, shade: 0.44,
    // 画面实际可见的左右与下沿。
    left: w * 0.0968, right: w * 0.9032, bottom: h * shore + height * (1 - shore),
    plane(depth, { top = 0, bottom = h, over = false, sky = false } = {}) {
      top = Math.max(0, top);
      const layer = surface(w * scale, (bottom - top) * scale);
      layer.scale(scale, scale);
      layer.translate(0, -top);
      items.push({ image: layer.canvas, depth, top, size: bottom - top, over, sky });
      return layer;
    },
    // 借用现成图层，squash 小于 1 时从地平线往下压低。
    image({ canvas, depth, top, height: size }, squash = 1) {
      items.push({ image: canvas, depth, top: s.H - (s.H - top) * squash, size: size * squash, over: false });
    },
    live(depth, draw, { over = false, sky = false } = {}) {
      items.push({ draw, depth, over, sky });
    },
    done() {
      const paint = (over) => (c, x, y, clock) => {
        const time = still.matches ? 4 : clock;
        for (const item of items) {
          if (item.over !== over) continue;
          const ox = (width - w) / 2 + x * item.depth;
          const oy = (height - h) * shore + (item.sky ? y * item.depth : y);
          if (item.image) c.drawImage(item.image, ox, oy + item.top, w, item.size);
          else {
            c.save();
            c.translate(ox, oy);
            item.draw(c, time);
            c.restore();
          }
        }
      };
      return { back: paint(false), front: paint(true), mirror: s.mirror, pool: s.pool, shade: s.shade };
    }
  };
  return s;
}

const dots = new Map();
// 灯光、荧光棒等动态光点共用的贴图。
function dot(c, x, y, r, color, alpha = 1) {
  if (!dots.has(color)) {
    const g = surface(64, 64);
    glow(g, 32, 32, 32, rgb(color), 1);
    dots.set(color, g.canvas);
  }
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.drawImage(dots.get(color), x - r, y - r, r * 2, r * 2);
}

function shape(c, points, fill) {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}
function disc(c, x, y, r, fill, ry = r) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, TAU);
  c.fill();
}
function line(c, points, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}

function sky(s, { moon = [0.76, 0.26], sun = 0.4, seed = 0.31, stars = 1, haze = 1 } = {}) {
  const { w, h, H, unit, tone } = s;
  const c = s.plane(0.24, { sky: true });
  const rand = random(seed);
  const fill = c.createLinearGradient(0, 0, 0, H);
  tone.sky.forEach((color, i) => fill.addColorStop([0, 0.34, 0.68, 0.89, 1][i], color));
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w * sun, H);
  c.scale(3, 0.55);
  glow(c, 0, 0, h * 0.4, tone.glow, tone.glowAlpha * haze);
  c.restore();
  for (let i = 0; i < 190; i++) {
    const x = rand() * w;
    glow(c, x, (0.5 - (0.4 * x) / w + (rand() + rand() - 1) * 0.2) * h, rand() * unit * 0.13 + 1, tone.mist, rand() * 0.03);
  }
  for (let i = 0; i < ((w * h) / 620) * stars * tone.stars; i++) {
    const x = rand() * w, y = rand() * H, r = rand() ** 6 + 0.32;
    c.fillStyle = `rgba(238,240,255,${(rand() * 0.7 + 0.12) * (1 - y / H)})`;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    if (r > 1.22) glow(c, x, y, 7, '200,218,255', 0.4 * (1 - y / H));
  }
  if (moon) {
    const [mx, my] = [w * moon[0], h * moon[1]], r = Math.max(9, unit * 0.019);
    glow(c, mx, my, r * 7, tone.mist, 0.26);
    const m = surface(r * 12, r * 12);
    m.scale(3, 3);
    disc(m, r * 2, r * 2, r, '#fff4dc');
    m.globalCompositeOperation = 'destination-out';
    disc(m, r * 2.42, r * 1.69, r, '#000');
    c.drawImage(m.canvas, mx - r * 2, my - r * 2, r * 4, r * 4);
  }
  if (tone === tones.aurora) aurora(s);
  return c;
}

let ray;
// 极光：光带先画在 96×72 的小图上，再平滑放大，边缘柔和且每帧开销很小。
function aurora(s) {
  if (!ray) {
    const c = surface(1, 64);
    const fill = c.createLinearGradient(0, 0, 0, 64);
    [[0, 'rgba(150,110,255,0)'], [0.4, 'rgba(120,130,255,.26)'], [0.7, 'rgba(70,235,170,.8)'], [0.82, 'rgba(120,255,200,.75)'], [1, 'rgba(90,240,180,0)']].forEach(([at, color]) => fill.addColorStop(at, color));
    c.fillStyle = fill;
    c.fillRect(0, 0, 1, 64);
    ray = c.canvas;
  }
  const { w, h } = s, N = 96, M = 72, small = surface(N, M);
  s.live(0.24, (c, t) => {
    small.globalCompositeOperation = 'source-over';
    small.globalAlpha = 1;
    small.clearRect(0, 0, N, M);
    small.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++)
      for (let i = 0; i < N; i++) {
        const u = i / N;
        const y = M * (0.52 + band * 0.17 + 0.09 * Math.sin(u * 5 + band * 2 + t * 0.12) + 0.035 * Math.sin(u * 11 - t * 0.2 + band));
        const tall = M * (0.36 + 0.1 * Math.sin(u * 8 + band * 4 + t * 0.17));
        small.globalAlpha = Math.max(0, 0.095 + 0.072 * Math.sin(u * 6 - t * 0.22 + band * 3) + 0.03 * Math.sin(u * 34 + t * 0.5)) * (1 - band * 0.22);
        small.drawImage(ray, i, y - tall, 1, tall);
      }
    c.globalCompositeOperation = 'lighter';
    c.imageSmoothingQuality = 'high';
    c.drawImage(small.canvas, 0, h * 0.04, w, h * 0.56);
  }, { sky: true });
}

// 积云：由远到近叠放圆团，上缘受光，底部融进暮色。
function clouds(s, list, seed = 0.2) {
  const { w, H, k, tone } = s;
  const c = s.plane(0.42, { top: H - k * 0.62, bottom: H + 2 });
  const rand = random(seed);
  for (const [u, up, size, alpha = 0.9] of list) {
    const r = size * k, W = r * 3.4, T = r * 1.9;
    const m = surface(W * 2, T * 2);
    m.scale(2, 2);
    // 先拼出整朵云的轮廓，再整体上色，团块之间不留描边。
    for (let i = 0; i < 40; i++) {
      const a = (i + rand()) / 40, dome = Math.sin(a * Math.PI) ** 1.2;
      const pr = r * (0.13 + 0.3 * dome * (0.5 + rand() * 0.5));
      disc(m, W * (0.12 + a * 0.76), T * (0.86 - 0.5 * dome * rand()), pr, '#fff');
    }
    m.globalCompositeOperation = 'source-atop';
    const body = m.createLinearGradient(0, T * 0.08, 0, T * 0.95);
    body.addColorStop(0, mix(tone.shade, tone.lit, 0.92));
    body.addColorStop(0.45, mix(tone.shade, tone.lit, 0.5));
    body.addColorStop(1, mix(tone.shade, tone.lit, 0.24));
    m.fillStyle = body;
    m.fillRect(0, 0, W, T);
    for (let i = 0; i < 34; i++) {
      const a = (rand() + rand()) / 2, y = 0.3 + rand() * 0.6;
      glow(m, W * (0.12 + a * 0.76), T * y, r * (0.16 + rand() * 0.24), rgb(i % 3 ? mix(tone.shade, tone.lit, 0.3) : tone.lit), 0.34);
    }
    m.globalCompositeOperation = 'destination-out';
    const fade = m.createLinearGradient(0, T * 0.5, 0, T);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(1, '#000');
    m.fillStyle = fade;
    m.fillRect(0, 0, W, T);
    c.globalAlpha = alpha;
    c.drawImage(m.canvas, w * u - W / 2, H - up * k - T, W, T);
  }
  c.globalAlpha = 1;
}

function ridge(c, s, { base = s.H, rise, rough = 0.4, color, seed, valley = 0.5 }) {
  const { w, k } = s;
  const rand = random(seed);
  const phase = rand() * 40;
  let jitter = 0;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, base + 4);
  for (let x = 0; x <= w + 2; x += 1.5) {
    const u = x / w;
    jitter = jitter * 0.95 + rand() - 0.5;
    const wave = [1, 2.3, 5.1, 11, 23].reduce((sum, n) => sum + Math.sin(n * (u * 7 + phase)) / n, 0);
    const away = (1 - valley) + valley * Math.min(1, Math.abs(u - 0.5) * 2.2) ** 1.5;
    c.lineTo(x, base - k * rise * away * (0.62 + rough * wave) - jitter * rough);
  }
  c.lineTo(w, base + 4);
  c.fill();
}

const warm = ['#ffd089', '#ffbe70', '#ffe4b0', '#ffd089', '#9fd4ff', '#ff9ec4'];
function skyline(c, s, { base, low, high, wide, color, seed, lights = 0.3, size = 1.6, frame = 0.55, colors = warm, deep = 0, edge = 0 }) {
  const { w, k } = s;
  const rand = random(seed);
  for (let x = -20; x < w; ) {
    const bw = k * wide * (0.5 + rand());
    const u = (x + bw / 2) / w;
    const lift = 1 - frame + frame * Math.min(1, Math.abs(u - 0.5) * 2.3);
    const bh = k * (low + (high - low) * rand() ** 1.3) * lift;
    const top = base - bh;
    const body = c.createLinearGradient(0, top, 0, base + deep);
    body.addColorStop(0, mix(color, s.tone.lit, 0.05 + edge));
    body.addColorStop(1, color);
    c.fillStyle = body;
    c.fillRect(x, top, bw, bh + deep);
    const kind = rand();
    if (kind > 0.72) c.fillRect(x + bw * 0.25, top - k * 0.012, bw * 0.5, k * 0.013);
    if (kind < 0.16) {
      c.fillRect(x + bw * 0.5, top - k * 0.05, Math.max(1, size * 0.5), k * 0.05);
      glow(c, x + bw * 0.5, top - k * 0.05, size * 5, '255,96,96', 0.9);
    }
    if (edge) {
      c.fillStyle = rgba(s.tone.lit, 0.32);
      c.fillRect(x, top, bw, 0.8);
    }
    const gapX = size * 2.5, gapY = size * 3.1;
    const busy = lights * (0.4 + rand() * 1.2);
    for (let yy = top + gapY; yy < base + deep - size; yy += gapY)
      for (let xx = x + gapX * 0.7; xx < x + bw - gapX * 0.6; xx += gapX) {
        if (rand() > busy) continue;
        c.globalAlpha = 0.35 + rand() * 0.6;
        c.fillStyle = colors[Math.floor(rand() * colors.length)];
        c.fillRect(xx, yy, size, size * 1.25);
      }
    c.globalAlpha = 1;
    x += bw * (0.86 + rand() * 0.2);
  }
}

// 坐着或站着的背影，按年轻人的日常穿搭画：丸子头、卫衣帽、长发。
function person(c, x, y, size, { hair = 'short', color = '#0c0a1c', rim, lean = 0, sit = false, arm = 0 }) {
  c.save();
  c.translate(x, y);
  c.rotate(lean);
  c.scale(size, size);
  const skirt = hair === 'bun' || hair === 'long';
  const body = new Path2D(sit
    ? 'M-.3 0C-.36-.3-.27-.5-.15-.56L.15-.56C.27-.5.36-.3.3 0Z'
    : skirt
      ? 'M-.09 0L-.1-.3L-.25-.34C-.19-.56-.15-.66-.16-.8C-.17-.96-.12-1.02-.05-1.04L.05-1.04C.12-1.02.17-.96.16-.8C.15-.66.19-.56.25-.34L.1-.3L.09 0L.02 0L.015-.3L-.015-.3L-.02 0Z'
      : 'M-.15 0L-.17-.56C-.23-.74-.23-.98-.09-1.04L.09-1.04C.23-.98.23-.74.17-.56L.15 0L.03 0L.01-.44L-.01-.44L-.03 0Z');
  const top = sit ? -0.56 : -1.04;
  c.fillStyle = color;
  c.fill(body);
  if (arm) line(c, [[arm * 0.14, top + 0.12], [arm * 0.36, top - 0.02], [arm * 0.44, top - 0.34]], color, 0.1);
  c.fillStyle = color;
  c.fillRect(-0.045, top - 0.1, 0.09, 0.14);
  disc(c, 0, top - 0.17, 0.125, color, 0.14);
  if (hair === 'bun') disc(c, 0.02, top - 0.345, 0.07, color);
  if (hair === 'long') c.fill(new Path2D(`M-.14 ${top - 0.19}C-.17 ${top + 0.06}-.16 ${top + 0.18}-.11 ${top + 0.25}L.11 ${top + 0.25}C.16 ${top + 0.18}.17 ${top + 0.06}.14 ${top - 0.19}Z`));
  if (hair === 'hood') disc(c, 0, top - 0.13, 0.155, color, 0.175);
  if (rim) {
    c.strokeStyle = rim;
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
  }
  c.restore();
}

function cat(c, x, y, size, color, rim, flip = 1) {
  c.save();
  c.translate(x, y);
  c.scale(size * flip, size);
  c.fillStyle = color;
  c.fill(new Path2D('M-.3 0C-.4-.34-.24-.62 0-.64C.24-.62.4-.34.3 0Z'));
  disc(c, 0, -0.76, 0.235, color, 0.205);
  shape(c, [[-0.23, -0.8], [-0.2, -1.1], [-0.03, -0.92]], color);
  shape(c, [[0.23, -0.8], [0.2, -1.1], [0.03, -0.92]], color);
  c.strokeStyle = color;
  c.lineWidth = 0.1;
  c.lineCap = 'round';
  c.stroke(new Path2D('M.24-.06C.62.02.68-.22.56-.4'));
  if (rim) {
    c.strokeStyle = rim;
    c.lineWidth = 0.03;
    c.stroke(new Path2D('M-.24-.8L-.2-1.1L-.05-.95Q0-.97.05-.95L.2-1.1L.24-.8'));
  }
  c.restore();
}

function lampString(s, from, to, sag, count, colors, depth, over = true) {
  s.live(depth, (c, t) => {
    for (let i = 1; i < count; i++) {
      const u = i / count;
      const x = from[0] + (to[0] - from[0]) * u;
      const y = from[1] + (to[1] - from[1]) * u + sag * 4 * u * (1 - u) + 3;
      const color = colors[i % colors.length];
      dot(c, x, y, s.k * 0.026, color, 0.6 + 0.3 * Math.sin(t * 1.3 + i * 1.9));
      c.globalAlpha = 1;
      disc(c, x, y, Math.max(1.3, s.k * 0.0042), '#fff6e2');
    }
  }, { over });
}
function wire(c, from, to, sag, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + sag * 2, ...to);
  c.stroke();
}

// 落款出现时在它身后压一小片柔和的暗色，随落款一起淡入淡出。湖畔保持原样，不加。
function signShade(c, w, h, age, sign, strength) {
  if (!sign || !strength || age < 2) return;
  const alpha = strength * Math.min(1, (age - 2) / 1.05) * Math.max(0, Math.min(1, (7.74 - age) / 1.08));
  const size = Math.max(15, Math.min(32, w * 0.054, h * 0.043));
  const half = Math.min(w * 0.5, size * (1.9 + [...sign].length * 0.62));
  c.save();
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = alpha;
  c.translate(w / 2, h * 0.586 + size * 0.35);
  c.scale(half * 1.35, size * 3.6);
  const fill = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  fill.addColorStop(0, 'rgba(7,5,24,1)');
  fill.addColorStop(0.4, 'rgba(7,5,24,.8)');
  fill.addColorStop(0.72, 'rgba(7,5,24,.26)');
  fill.addColorStop(1, 'rgba(7,5,24,0)');
  c.fillStyle = fill;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
