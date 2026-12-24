import { glow, random } from '../../landscape';
import { duo } from '../cast';
import { boy, figure, girl } from '../figures';
import { clouds, disc, dot, line, mix, rgba, shape, sky, type Dot, type Scene } from '../kit';

// 荧光海
const paint: Scene = (s) => {
  const { w, h, H, k, tone, left, right, bottom } = s;
  sky(s, { moon: [0.72, 0.17], sun: 0.3, seed: 0.52, stars: 1.7 });
  let c = s.plane(0.24, { top: 0, bottom: H, sky: true });
  const rand = random(0.713);
  for (let i = 0; i < 420; i++) {
    const u = rand(), spread = (rand() + rand() + rand() - 1.5) * 0.12;
    const x = w * (0.02 + u * 0.8), y = H * (0.98 - u * 0.95 + spread);
    glow(c, x, y, k * (0.01 + rand() * 0.07), i % 3 ? tone.mist : '190,170,255', 0.035);
    disc(c, x, y, rand() ** 3 * 1.1 + 0.2, `rgba(255,255,255,${rand() * 0.6})`);
  }
  clouds(s, [[0.12, 0.0, 0.12, 0.7], [0.9, 0.02, 0.13, 0.75]], 0.15);
  c = s.plane(0.68, { top: H - k * 0.4 });
  const cape: Dot[] = [[w * 0.52, H + 1]];
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    cape.push([w * (0.52 + u * 0.5), H - k * (0.006 + 0.1 * u ** 0.8 + 0.012 * Math.sin(u * 19) * u)]);
  }
  cape.push([w * 1.02, H + 1]);
  shape(c, cape, tone.hills[2]);
  const lx = w * 0.695, ly = H - k * 0.03, tall = k * 0.115;
  shape(c, [[lx - k * 0.012, ly], [lx + k * 0.012, ly], [lx + k * 0.008, ly - tall], [lx - k * 0.008, ly - tall]], mix(tone.lit, '#ffffff', 0.35));
  for (const v of [0.18, 0.5, 0.82]) {
    c.fillStyle = '#d8506e';
    c.fillRect(lx - k * 0.0105, ly - tall * v - k * 0.006, k * 0.021, k * 0.013);
  }
  c.fillStyle = tone.hills[4];
  c.fillRect(lx - k * 0.012, ly - tall - 2, k * 0.024, 2.5);
  disc(c, lx, ly - tall - k * 0.009, k * 0.008, '#fff0c0');
  shape(c, [[lx - k * 0.012, ly - tall - k * 0.017], [lx, ly - tall - k * 0.031], [lx + k * 0.012, ly - tall - k * 0.017]], tone.hills[4]);
  s.live(0.68, (g, t) => {
    g.globalCompositeOperation = 'lighter';
    const a = Math.sin(t * 0.55), y = ly - tall - k * 0.009;
    const far = k * 0.62 * Math.abs(a) + 1, dir = Math.sign(a) || 1;
    const beam = g.createLinearGradient(lx, y, lx + dir * far, y);
    beam.addColorStop(0, 'rgba(255,240,195,.5)');
    beam.addColorStop(1, 'rgba(255,240,195,0)');
    shape(g, [[lx, y - 1], [lx + dir * far, y - k * 0.045], [lx + dir * far, y + k * 0.018], [lx, y + 1]], beam);
    dot(g, lx, y, k * (0.035 + 0.03 * (1 - Math.abs(a))), '#ffe7ae', 0.95);
  });
  const shoreline = H + (bottom - H) * 0.62;
  c = s.plane(1.05, { top: H });
  const sea = c.createLinearGradient(0, H, 0, shoreline + k * 0.05);
  sea.addColorStop(0, tone.water[0]);
  sea.addColorStop(0.45, mix(tone.water[1], '#0c4a78', 0.35));
  sea.addColorStop(1, '#0d6f9a');
  c.fillStyle = sea;
  c.fillRect(0, H, w, h - H);
  for (let i = 0; i < w * 5; i++) {
    const v = rand() ** 1.6, y = H + (shoreline - H) * v;
    c.fillStyle = `rgba(150,205,255,${rand() * 0.14})`;
    c.fillRect(rand() * w, y, rand() * (4 + v * 26), 0.5 + v * 0.6);
  }
  // 荧光浪：三道浪依次靠岸，浪头最亮。
  const crest = (u: number, n: number, t: number) => k * (0.012 * Math.sin(u * 9 + n * 2.1 + t * 0.4) + 0.006 * Math.sin(u * 23 - t * 0.6 + n));
  s.live(1.05, (g, t) => {
    g.globalCompositeOperation = 'lighter';
    for (let n = 0; n < 3; n++) {
      const p = (t * 0.075 + n / 3) % 1;
      const base = H + (shoreline - H) * (0.36 + 0.68 * p);
      const power = Math.sin(p * Math.PI) ** 0.7;
      for (let i = 0; i <= 54; i++) {
        const u = i / 54, y = base + crest(u, n, t);
        const a = power * (0.35 + 0.35 * Math.sin(u * 17 + n * 5 + t * 0.5));
        if (a <= 0.02) continue;
        g.save();
        g.translate(u * w, y);
        g.scale(1, 0.3);
        dot(g, 0, 0, k * (0.03 + 0.03 * p), '#2fd2ff', a * 0.8);
        g.restore();
      }
      g.strokeStyle = '#b8f6ff';
      g.lineWidth = 0.8 + p * 1.3;
      g.globalAlpha = power * 0.6;
      g.beginPath();
      for (let i = 0; i <= 54; i++) g.lineTo((i / 54) * w, base + crest(i / 54, n, t));
      g.stroke();
    }
  });
  c = s.plane(1.4, { top: H - k * 0.55, over: true });
  const edge = (u: number) => shoreline + k * (0.03 * Math.sin(u * 4.2 + 0.6) + 0.02);
  const sand: Dot[] = [[0, h]];
  for (let i = 0; i <= 60; i++) sand.push([(w * i) / 60, edge(i / 60)]);
  sand.push([w, h]);
  const dry = c.createLinearGradient(0, shoreline, 0, bottom);
  dry.addColorStop(0, '#1b4a68');
  dry.addColorStop(0.14, mix(tone.hills[1], '#5a4a5e', 0.45));
  dry.addColorStop(1, mix(tone.hills[4], '#1a1420', 0.5));
  shape(c, sand, dry);
  c.save();
  c.shadowColor = '#46dcff';
  c.shadowBlur = 14;
  line(c, sand.slice(1, -1), 'rgba(190,248,255,.85)', 1.7);
  c.restore();
  for (let i = 0; i < 120; i++) {
    const u = rand(), y = edge(u) + rand() ** 2 * k * 0.07;
    glow(c, u * w, y, 1.5 + rand() * 3, '90,222,255', 0.7 * rand());
  }
  const ink = mix(tone.hills[4], '#02040c', 0.4);
  // 牵手站在浪边：女生拎着鞋，裙摆和马尾被海风吹起。
  const size = k * 0.37, foot = shoreline + (bottom - shoreline) * 0.5, px = left + k * 0.17, bx = px + size * 0.285;
  const sealight = { rim: '#8fe9ff', shade: '#081a3c', dim: 0.2, light: [1, -0.4] as Dot };
  const look = { hair: 'pony', hue: '#5a3340', skirt: '#5f8fd6', plaid: '#ffffff', bow: '#fff3f8', bare: true, wind: 1.7 } as const;
  const shoes = (g: CanvasRenderingContext2D) => {
    line(g, [[-14, -57], [-15.4, -52]], '#7a4650', 0.7);
    disc(g, -16.6, -50.4, 3.4, '#7a4650', 1.9);
    disc(g, -13.4, -49.6, 3.4, '#935560', 1.9);
  };
  for (const x of [px, bx]) {
    glow(c, x, foot, size * 0.24, '70,215,255', 0.45);
    if (!s.alive) disc(c, x, foot, size * 0.13, 'rgba(2,8,24,.4)', size * 0.018);
  }
  s.petals = true;
  if (s.alive) duo(s, { depth: 1.4, x: px, foot, size, light: sealight, her: look, his: { vest: null, bare: true }, carry: shoes });
  else {
    figure(c, bx, foot, size, (g) => boy(g, { vest: null, bare: true, arms: [[[-9.2, -92], [-12.8, -77], [-14.4, -60]], [[9.2, -92], [14.2, -78], [7.8, -60]]] }), sealight);
    figure(c, px, foot, size, (g) => {
      girl(g, { ...look, arms: [[[-8, -79], [-12.6, -69], [-14, -58]], [[8, -79], [12, -69.6], [14.2, -60]]] });
      shoes(g);
    }, sealight);
  }
  // 椰树从右侧探进来。
  const root = [right + k * 0.02, bottom], crown = [right - k * 0.07, H - k * 0.24];
  c.strokeStyle = ink;
  c.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const at = (u: number): Dot => [root[0] + (crown[0] - root[0]) * u ** 1.6 + k * 0.035 * Math.sin(u * Math.PI), root[1] + (crown[1] - root[1]) * u];
    c.lineWidth = k * (0.026 - 0.012 * (i / 20));
    c.beginPath();
    c.moveTo(...at(i / 20));
    c.lineTo(...at((i + 1) / 20));
    c.stroke();
  }
  for (const [angle, len] of [[-2.95, 0.23], [-2.5, 0.2], [-1.95, 0.16], [-1.2, 0.17], [-0.6, 0.2], [-0.1, 0.22], [2.75, 0.17], [0.4, 0.17]]) {
    const L = len * k, tip = [crown[0] + Math.cos(angle) * L, crown[1] + Math.sin(angle) * L * 0.7 + L * 0.34];
    const bend = [crown[0] + Math.cos(angle) * L * 0.55, crown[1] + Math.sin(angle) * L * 0.75 - L * 0.12];
    // 叶脉两侧各铺一排细叶，叶尖收窄。
    const spine = (u: number): Dot => {
      const v = 1 - u;
      return [v * v * crown[0] + 2 * u * v * bend[0] + u * u * tip[0], v * v * crown[1] + 2 * u * v * bend[1] + u * u * tip[1]];
    };
    const under: Dot[] = [], over: Dot[] = [];
    for (let i = 0; i <= 72; i++) {
      const u = i / 72, [x, y] = spine(u), notch = i % 3 ? 0.62 : 1;
      const leaf = L * 0.24 * Math.sin(Math.min(1, u * 0.92 + 0.1) * Math.PI) ** 0.8 * notch;
      under.push([x + Math.cos(angle) * leaf * 0.5, y + leaf]);
      over.push([x + Math.cos(angle) * leaf * 0.3, y - leaf * 0.2]);
    }
    shape(c, [...over, ...under.reverse()], ink);
    line(c, Array.from({ length: 24 }, (_, i) => spine(i / 23)), rgba('#4f86b8', 0.4), 1);
  }
  s.mirror = 0.8;
  return s.done();
};

export default paint;
