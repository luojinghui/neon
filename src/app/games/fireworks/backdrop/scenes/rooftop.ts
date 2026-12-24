import { glow } from '../../landscape';
import { duo, stageOf } from '../cast';
import { boy, figure, girl, sparkler } from '../figures';
import { clouds, disc, dot, line, mix, rgb, rgba, shape, sky, skyline, type Dot, type Scene, type Studio } from '../kit';

function cat(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, rim: string) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = color;
  c.fill(new Path2D('M-.3 0C-.4-.34-.24-.62 0-.64C.24-.62.4-.34.3 0Z'));
  disc(c, 0, -0.76, 0.235, color, 0.205);
  shape(c, [[-0.23, -0.8], [-0.2, -1.1], [-0.03, -0.92]], color);
  shape(c, [[0.23, -0.8], [0.2, -1.1], [0.03, -0.92]], color);
  c.strokeStyle = color;
  c.lineWidth = 0.1;
  c.lineCap = 'round';
  c.stroke(new Path2D('M.24-.06C.62.02.68-.22.56-.4'));
  c.strokeStyle = rim;
  c.lineWidth = 0.03;
  c.stroke(new Path2D('M-.24-.8L-.2-1.1L-.05-.95Q0-.97.05-.95L.2-1.1L.24-.8'));
  c.restore();
}

function lampString(s: Studio, from: Dot, to: Dot, sag: number, depth: number) {
  const count = 13, colors = ['#ffd38a', '#ffb0c8', '#ffe9c0'];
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
  }, { over: true });
}

function wire(c: CanvasRenderingContext2D, from: Dot, to: Dot, sag: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(...from);
  c.quadraticCurveTo((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + sag * 2, ...to);
  c.stroke();
}

// 天台：女生举着仙女棒，男生以背影站在她身边，栏杆上蹲着一只猫。
const paint: Scene = (s) => {
  const { w, h, H, k, tone, left, right, bottom } = s;
  sky(s, { moon: [0.24, 0.2], sun: 0.55, seed: 0.41 });
  clouds(s, [[0.2, 0.1, 0.15, 0.85], [0.84, 0.13, 0.17, 0.9], [0.52, 0.02, 0.13, 0.7], [0.02, 0.02, 0.12, 0.8]], 0.37);
  let c = s.plane(0.6, { top: H - k * 0.42 });
  skyline(c, s, { base: H, low: 0.06, high: 0.26, wide: 0.055, color: mix(tone.hills[0], tone.hills[1], 0.6), seed: 0.21, lights: 0.09, size: 1.1, deep: h - H });
  c = s.plane(0.85, { top: H - k * 0.42 });
  const low = H + (bottom - H) * 0.3;
  skyline(c, s, { base: low, low: 0.16, high: 0.4, wide: 0.1, color: tone.hills[3], seed: 0.63, lights: 0.17, size: 1.9, frame: 0.72, deep: h - low, edge: 0.05 });
  // 近处三块霓虹招牌，给城市一点颜色。
  ([[0.17, -0.09, '#ff5fa2'], [0.79, -0.12, '#5fd9ff'], [0.9, 0.0, '#ffd25f']] as const).forEach(([u, up, color], i) => {
    const x = w * u, y = H + up * k, sw = k * 0.022, sh = k * [0.1, 0.085, 0.06][i];
    glow(c, x + sw / 2, y + sh / 2, sh * 1.5, rgb(color), 0.42);
    c.fillStyle = mix(color, '#120a22', 0.55);
    c.fillRect(x, y, sw, sh);
    c.fillStyle = mix(color, '#ffffff', 0.55);
    for (let j = 0; j < 4; j++) c.fillRect(x + sw * 0.26, y + sh * (0.1 + j * 0.22), sw * 0.48, sh * 0.13);
  });
  const deck = bottom - Math.min(k * 0.13, (bottom - H) * 0.42);
  const rail = deck - k * 0.155;
  const ink = mix(tone.hills[4], '#05030d', 0.35), rim = rgba(tone.lit, 0.85);
  c = s.plane(1.3, { top: rail - k * 0.6, over: true });
  // 水箱、天线、灯串立杆。
  const tx = right - k * 0.1, tr = k * 0.056, ty = deck - k * 0.31;
  const barrel = c.createLinearGradient(tx - tr, 0, tx + tr, 0);
  barrel.addColorStop(0, mix(ink, tone.lit, 0.34));
  barrel.addColorStop(0.35, mix(ink, tone.lit, 0.1));
  barrel.addColorStop(1, ink);
  c.fillStyle = barrel;
  c.fillRect(tx - tr, ty, tr * 2, k * 0.12);
  shape(c, [[tx - tr * 1.12, ty], [tx, ty - k * 0.036], [tx + tr * 1.12, ty]], mix(ink, tone.lit, 0.16));
  for (const v of [0.3, 0.7]) line(c, [[tx - tr, ty + k * 0.12 * v], [tx + tr, ty + k * 0.12 * v]], ink, 1.2);
  for (const dx of [-0.85, 0.7]) c.fillRect(tx + dx * tr, ty + k * 0.12, k * 0.008, k * 0.2);
  line(c, [[tx - tr * 0.8, ty + k * 0.13], [tx + tr * 0.8, ty + k * 0.24]], ink, 1.6);
  line(c, [[tx + tr * 0.8, ty + k * 0.13], [tx - tr * 0.8, ty + k * 0.24]], ink, 1.6);
  const pole: [Dot, Dot] = [[left + k * 0.055, deck - k * 0.4], [tx - tr, deck - k * 0.3]];
  line(c, [pole[0], [pole[0][0], deck]], ink, k * 0.01);
  wire(c, pole[0], pole[1], k * 0.075, ink);
  wire(c, [0, pole[0][1] + k * 0.06], pole[0], k * 0.02, ink);
  // 栏杆与地面。
  const floor = c.createLinearGradient(0, deck, 0, bottom);
  floor.addColorStop(0, mix(ink, tone.lit, 0.16));
  floor.addColorStop(1, ink);
  c.fillStyle = floor;
  c.fillRect(0, deck, w, h - deck);
  for (let x = 0; x < w; x += k * 0.028) line(c, [[x, rail], [x, deck]], mix(ink, tone.lit, 0.09), 1.3);
  line(c, [[0, rail], [w, rail]], ink, k * 0.013);
  line(c, [[0, rail - k * 0.007], [w, rail - k * 0.007]], rgba(tone.lit, 0.6), 1);
  lampString(s, pole[0], pole[1], k * 0.075, 1.3);
  // 女生举着仙女棒，男生穿同系列校服，以背影站在她身边。
  c = s.plane(1.3, { top: rail - k * 0.6, over: true });
  const size = k * 0.37, foot = deck + k * 0.055, px = left + k * 0.15, bx = px + size * 0.46;
  const glowing = { rim: mix(tone.lit, '#ffffff', 0.35), shade: mix(tone.hills[4], '#1a0f3a', 0.4), dim: 0.2 };
  s.petals = true;
  s.pool = 0.7;
  if (s.alive) {
    duo(s, { depth: 1.3, x: px, foot, size, light: glowing, sparkler: true });
    // 栏杆上的猫：大烟花炸开时会跳一下。
    s.live(1.3, (g, t, mood) => cat(g, bx + k * 0.24, rail - stageOf(mood).jump * k * 0.05, k * 0.07, ink, rim), { over: true });
    return s.done();
  }
  disc(c, px, foot, size * 0.13, 'rgba(0,0,0,.35)', size * 0.018);
  disc(c, bx, foot, size * 0.14, 'rgba(0,0,0,.35)', size * 0.018);
  figure(c, bx, foot, size, (g) => boy(g, { pocket: -1, arms: [[[-9.2, -92], [-14.2, -78], [-7.8, -60]], [[9.2, -92], [13.6, -78], [17.4, -59]]] }), { ...glowing, light: [-1, -0.7] });
  figure(c, px, foot, size, (g) => {
    girl(g, { arms: [[[-8, -79], [-12.2, -69], [-12.4, -57]], [[8, -79], [13, -71.4], [19.4, -78.4]]] });
    line(g, [[19.4, -78], [23.4, -88]], '#c9b7c9', 0.6);
  }, glowing);
  sparkler(s, px + size * 0.236, foot - size * 0.89, k * 0.034, 1.3);
  cat(c, bx + k * 0.24, rail, k * 0.07, ink, rim);
  return s.done();
};

export default paint;
