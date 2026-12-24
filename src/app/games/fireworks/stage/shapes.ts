import { random, surface } from '../landscape';
import { characters } from '../../../../lib/fireworksText';
import { figures, wrapText, type Figure, type Kind } from './score';

// 烟花的花型。线条图案以 ±1 为范围、y 向下，由 SVG 路径等距取点。
export type Star = { dir: [number, number, number]; rnd: number[]; group: number };
const rand = random(0.618);
const four = () => [rand(), rand(), rand(), rand()];

const mirror = (d: string) => {
  // 只处理成对坐标的绝对路径命令，把 x 取反得到另一侧。
  let i = 0;
  return d.replace(/[A-Z]|-?\d*\.?\d+/g, (v) => (/[A-Z]/.test(v) ? ((i = 0), v) : (i++ % 2 ? v : String(-v)) + ' '));
};
const both = (d: string) => [d, mirror(d)];
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}`;
const polar = (r: number, deg: number) => `${(r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
const starry = (points: number, outer: number, inner: number, turn = -90) =>
  'M' + Array.from({ length: points * 2 }, (_, i) => polar(i % 2 ? inner : outer, turn + (i * 180) / points)).join('L') + 'Z';
// 像素爱心的外轮廓，一格 11 个单位。
const pixelHeart = (() => {
  const cells = [[-2.5, -3.5], [-0.5, -3.5], [-0.5, -2.5], [0.5, -2.5], [0.5, -3.5], [2.5, -3.5], [2.5, -2.5], [3.5, -2.5], [3.5, -0.5], [2.5, -0.5], [2.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5], [0.5, 2.5], [-0.5, 2.5], [-0.5, 1.5], [-1.5, 1.5], [-1.5, 0.5], [-2.5, 0.5], [-2.5, -0.5], [-3.5, -0.5], [-3.5, -2.5], [-2.5, -2.5]];
  return 'M' + cells.map(([x, y]) => `${x * 12} ${y * 12 + 5}`).join('L') + 'Z';
})();

const HEART = 'M0 40C-14 28-46 8-46-16C-46-34-32-42-20-42C-10-42-3-36 0-28C3-36 10-42 20-42C32-42 46-34 46-16C46 8 14 28 0 40Z';
const petal = (a: number) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [[0, -6], [-17, -18], [-20, -38], [-6, -46], [0, -39], [6, -46], [20, -38], [17, -18], [0, -6]].map(([x, y]) => [x * c - y * s, x * s + y * c].map((v) => v.toFixed(2)).join(' '));
};
const flower = Array.from({ length: 5 }, (_, i) => {
  const p = petal((i * Math.PI * 2) / 5);
  return `M${p[0]}C${p[1]} ${p[2]} ${p[3]}L${p[4]}L${p[5]}C${p[6]} ${p[7]} ${p[8]}`;
});
const small = (d: string, x: number, y: number, k: number) => {
  let i = 0;
  return d.replace(/[A-Z]|-?\d*\.?\d+/g, (v) => (/[A-Z]/.test(v) ? ((i = 0), v) : (i++ % 2 ? Number(v) * k + y : Number(v) * k + x).toFixed(2) + ' '));
};

/** 路径、颜色分组（主、副、亮）、取点间距。二维码卡片上的小图案也取自这里。 */
export type Stroke = [path: string, group: 0 | 1 | 2, gap: number];
export const drawings: Record<Figure, Stroke[]> = {
  heart: [[HEART, 0, 2.5]],
  bow: [
    ...both('M0 0C-10-26-46-36-46-9C-46 18-14 14 0 0').map((d): Stroke => [d, 0, 2.5]),
    ...both('M-3 6C-7 18-16 29-26 38L-13 37L-8 45C-4 32-1 18 0 8').map((d): Stroke => [d, 0, 2.7]),
    ...both('M-9-3C-18-13-30-16-36-9').map((d): Stroke => [d, 1, 3.4]),
    [ring(0, 1, 6), 2, 2.4]
  ],
  butterfly: [
    ...both('M-1-6C-10-32-44-46-46-24C-47-5-22 3-1 1').map((d): Stroke => [d, 0, 2.5]),
    ...both('M-1 2C-16 3-35 14-29 30C-23 42-6 28-1 9').map((d): Stroke => [d, 1, 2.6]),
    ...both('M-10-12C-18-26-34-32-36-22').map((d): Stroke => [d, 2, 3.6]),
    ['M0-14L0 20', 2, 2.6],
    ...both('M0-14C-3-26-10-31-15-33').map((d): Stroke => [d, 2, 3])
  ],
  sakura: [
    ...flower.map((d): Stroke => [d, 0, 2.7]),
    [ring(0, 0, 5), 2, 2.6],
    ...Array.from({ length: 5 }, (_, i): Stroke => [`M${polar(8, i * 72 - 54)}L${polar(17, i * 72 - 54)}`, 2, 3])
  ],
  cat: [
    ['M-31-16L-34-40C-34-45-30-46-27-43L-15-32C-6-35 6-35 15-32L27-43C30-46 34-45 34-40L31-16C43 2 37 31 0 31C-37 31-43 2-31-16Z', 0, 2.2],
    ...both('M-28-26L-29-36L-22-30').map((d): Stroke => [d, 1, 2.6]),
    ...[-15, 15].flatMap((x): Stroke[] => [[ring(x, 0, 4.6), 2, 1.9], [ring(x, 0, 2), 2, 1.9], [ring(x * 1.68, 12, 3.2), 1, 2.4]]),
    ...both('M-8 12C-7 17-1 17 0 12').map((d): Stroke => [d, 1, 1.7]),
    [ring(0, 8, 1.2), 1, 1.6],
    ...both('M-33 5L-48 2M-33 13L-48 15').map((d): Stroke => [d, 0, 3])
  ],
  // 扭蛋：圆润的五角星，里外两层。
  star: [[starry(5, 46, 21), 0, 2.4], [starry(5, 28, 13), 1, 2.9], ...[18, 90, 162, 234, 306].map((a): Stroke => [ring(...(polar(44, a + 36).split(' ').map(Number) as [number, number]), 2), 2, 2])],
  // 卡包：闪卡上的四角星芒。
  spark: [
    ['M0-46C3-14 14-3 46 0C14 3 3 14 0 46C-3 14-14 3-46 0C-14-3-3-14 0-46Z', 0, 2.3],
    ['M0-22C2-7 7-2 22 0C7 2 2 7 0 22C-2 7-7 2-22 0C-7-2-2-7 0-22Z', 2, 2.6],
    ...[[-31, -31], [31, -31], [31, 31], [-31, 31]].map(([x, y]): Stroke => [`M${x} ${y - 8}L${x + 3} ${y}L${x} ${y + 8}L${x - 3} ${y}Z`, 1, 2.4])
  ],
  // 掌机：像素爱心，里面再套一层小的。
  pixel: [[pixelHeart, 0, 2], [small(pixelHeart, 0, 0, 0.52), 1, 2.4], ['M-28-22L-16-22M-28-22L-28-10', 2, 2.4]],
  boba: [
    ['M-27-18L27-18L20 40C19 44 16 46 12 46L-12 46C-16 46-19 44-20 40Z', 0, 2.4],
    ['M-31-18L-31-25C-31-27-30-28-28-28L28-28C30-28 31-27 31-25L31-18', 0, 2.4],
    ['M4-28L12-47L18-47L10-28', 2, 2.4],
    ...[[-12, 36], [0, 38], [12, 36], [-6, 27], [7, 27]].map(([x, y]): Stroke => [ring(x, y, 4), 2, 2.1]),
    [small(HEART, 0, 4, 0.2), 1, 2.1]
  ],
  // 日历：弯月和两颗星。
  moon: [
    ['M14-44C-16-42-40-22-40 4C-40 30-18 46 6 46C22 46 34 39 42 28C14 32-6 18-6-8C-6-24 2-37 14-44Z', 0, 2.4],
    [small(starry(5, 46, 20), 24, -14, 0.26), 1, 2.1],
    [small(starry(5, 46, 20), 40, 10, 0.16), 2, 1.9]
  ],
  // 红包：外圆内方的金币，边上一圈小光点。
  coin: [
    [ring(0, 0, 36), 0, 2.4],
    [ring(0, 0, 29), 2, 3.4],
    ['M-10-10L10-10L10 10L-10 10Z', 1, 2.3],
    ...Array.from({ length: 8 }, (_, i): Stroke => [`M${polar(41, i * 45 + 22.5)}L${polar(47, i * 45 + 22.5)}`, 2, 2.4])
  ],
  cake: [
    ['M-38 14L38 14L38 38C38 42 36 44 32 44L-32 44C-36 44-38 42-38 38Z', 0, 2.5],
    ['M-38 14C-38 22-26 22-26 14C-26 24-12 24-12 14C-12 23 0 23 0 14C0 23 12 23 12 14C12 24 26 24 26 14C26 22 38 22 38 14', 1, 2.5],
    ['M-26 14L-26-4C-26-7-24-9-21-9L21-9C24-9 26-7 26-4L26 14', 0, 2.5],
    ['M-3-9L-3-26L3-26L3-9', 2, 2.4],
    ['M0-30C-7-36-3-41 0-47C3-41 7-36 0-30Z', 2, 1.8]
  ],
  letter: [
    ['M-42-26C-42-29-40-31-37-31L37-31C40-31 42-29 42-26L42 26C42 29 40 31 37 31L-37 31C-40 31-42 29-42 26Z', 0, 2.5],
    ['M-41-29L0 6L41-29', 0, 2.5],
    ...both('M-41 29L-15 4').map((d): Stroke => [d, 2, 3.4]),
    [small(HEART, 0, 8, 0.3), 1, 1.9]
  ],
  flame: [
    ['M2-46C6-30 30-18 30 10C30 32 16 45 0 45C-17 45-30 32-30 12C-30-2-22-10-17-20C-13-12-9-9-6-8C-10-24-6-36 2-46Z', 0, 2.3],
    ['M1-10C3 0 14 6 14 20C14 31 8 37 0 37C-9 37-14 30-14 21C-14 11-3 4 1-10Z', 1, 2.2]
  ],
  bell: [
    ['M0-38C-18-38-25-24-25-8C-25 10-30 17-38 24L38 24C30 17 25 10 25-8C25-24 18-38 0-38Z', 0, 2.4],
    ['M-9 24C-9 38 9 38 9 24', 1, 2],
    [ring(0, -43, 4.6), 2, 2],
    ['M-26 8L26 8', 2, 3],
    ...both('M-40-26C-46-18-47-8-44 0').map((d): Stroke => [d, 1, 3])
  ],
  tulip: [
    ['M0 8C-20 8-26-8-23-40C-14-36-8-30-6-24C-4-32-2-40 0-45C2-40 4-32 6-24C8-30 14-36 23-40C26-8 20 8 0 8Z', 0, 2.3],
    ['M0 8L0 46', 1, 2.5],
    ...both('M0 42C-10 40-24 32-27 12C-14 16-4 26 0 36').map((d): Stroke => [d, 1, 2.6])
  ]
};

function trace(d: string, gap: number) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  const total = path.getTotalLength(), count = Math.max(2, Math.round(total / gap));
  return Array.from({ length: count }, (_, i) => {
    const p = path.getPointAtLength((total * i) / count);
    return [p.x / 48, p.y / 48];
  });
}
function flat(name: Figure): Star[] {
  const stars: Star[] = drawings[name].flatMap(([d, group, gap]) =>
    // 多段路径分开取点，段与段之间不留连线。
    d.split(/(?=M)/).flatMap((part) => trace(part, gap)).map(([x, y]): Star => ({ dir: [x + (rand() - 0.5) * 0.02, y + (rand() - 0.5) * 0.02, (rand() - 0.5) * 0.12], rnd: four(), group }))
  );
  if (name === 'heart') for (const [x, y] of trace(HEART, 3.6)) stars.push({ dir: [x * 0.62, y * 0.62 + 0.02, 0], rnd: four(), group: 1 });
  return stars;
}
function sphere(count: number, low = 0.88, high = 1.06): Star[] {
  return Array.from({ length: count }, (_, i) => {
    const z = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - z * z), a = i * 2.39996 + rand() * 0.12, v = low + rand() * (high - low);
    return { dir: [Math.cos(a) * r * v, Math.sin(a) * r * v, z * v], rnd: four(), group: 0 };
  });
}
const orbit = (count: number, r: number): Star[] =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return { dir: [Math.cos(a) * r, Math.sin(a) * r * 0.3, Math.sin(a) * r], rnd: four(), group: 1 };
  });
const fountain = (): Star[] =>
  Array.from({ length: 26 }, () => {
    const a = -Math.PI / 2 + (rand() + rand() - 1) * 0.36, v = 0.7 + rand() * 0.75;
    return { dir: [Math.cos(a) * v, Math.sin(a) * v, 0], rnd: four(), group: 0 };
  });

export type Breed = { stars: () => Star[]; seg: number; drag: number; grav: number; life: number; trail: number; width: number; size: number; glit?: number; shape?: boolean; flap?: boolean };
export const breeds = {
  peony: { stars: () => sphere(150), seg: 7, drag: 2.3, grav: 0.055, life: 2.1, trail: 0.32, width: 1.15, size: 7.5 },
  chrys: { stars: () => sphere(190, 0.8), seg: 12, drag: 1.85, grav: 0.07, life: 2.9, trail: 0.85, width: 1.25, size: 6.5, glit: 1 },
  core: { stars: () => sphere(70, 0.7), seg: 6, drag: 2.6, grav: 0.05, life: 1.9, trail: 0.3, width: 1.2, size: 7 },
  willow: { stars: () => sphere(130, 0.55, 1.05), seg: 22, drag: 1.45, grav: 0.135, life: 4.6, trail: 1.7, width: 1.1, size: 5, glit: 1 },
  saturn: { stars: () => [...sphere(110, 0.6, 0.7), ...orbit(64, 1.22)], seg: 7, drag: 2.3, grav: 0.05, life: 2.3, trail: 0.3, width: 1.1, size: 7 },
  palm: { stars: () => sphere(20, 0.85, 1.05), seg: 18, drag: 1.7, grav: 0.13, life: 2.7, trail: 1, width: 2.7, size: 9 },
  mine: { stars: fountain, seg: 14, drag: 1.7, grav: 0.13, life: 2.3, trail: 0.7, width: 1.9, size: 7.5 },
  ...Object.fromEntries(figures.map((name) => [name, { stars: () => flat(name), seg: 6, drag: 3.3, grav: 0.014, life: 3.5, trail: 0.24, width: 1, size: 8.5, shape: true, flap: name === 'butterfly' }]))
} as Record<Kind, Breed>;

// 文字取点：笔画边缘密而亮，内部稀而暗，远看像一块被点亮的灯牌。表情保留自己的颜色。
const FONT = '"Yuanti SC","PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const EM = 168;
const pictured = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;
export type Letters = { data: number[]; homes: [number, number][]; width: number; height: number };
export function letters(text: string, broad = false): Letters {
  const rows = wrapText(text, broad);
  const c = surface(EM * 1.5, EM * 1.5);
  c.font = `800 ${EM}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const size = c.canvas.width;
  const wide = rows.map((row) => row.map((ch) => Math.min(1.3, Math.max(0.36, c.measureText(ch).width / EM)) + 0.07));
  const width = Math.max(...wide.map((row) => row.reduce((a, b) => a + b, 0)));
  // 字数多时放宽间距，总点数不随长度翻倍。
  const loose = Math.max(1, Math.sqrt(characters(text).length / 10));
  const data: number[] = [], homes: [number, number][] = [];
  rows.forEach((row, line) => {
    let x = -wide[line].reduce((a, b) => a + b, 0) / 2;
    const y = (line - (rows.length - 1) / 2) * 1.16;
    row.forEach((ch, i) => {
      const cx = x + wide[line][i] / 2, index = homes.length, colored = pictured.test(ch);
      x += wide[line][i];
      homes.push([cx, y]);
      if (!ch.trim()) return;
      c.clearRect(0, 0, size, size);
      c.fillStyle = c.strokeStyle = '#fff';
      c.lineWidth = EM * 0.022;
      c.fillText(ch, size / 2, size / 2 + EM * 0.04, size);
      if (!colored) c.strokeText(ch, size / 2, size / 2 + EM * 0.04);
      const px = c.getImageData(0, 0, size, size).data;
      const at = (a: number, b: number) => (Math.round(b) * size + Math.round(a)) * 4;
      const on = (a: number, b: number) => px[at(a, b) + 3] > 120;
      const used = new Set<string>();
      for (const [edge, base] of colored ? [[1, 5.2]] : [[1, 4.6], [0, 5.6]]) {
        const gap = base * loose;
        for (let b = 4; b < size - 4; b += 1.5)
          for (let a = 4; a < size - 4; a += 1.5) {
            if (!on(a, b)) continue;
            if (!colored && (!on(a - 3, b) || !on(a + 3, b) || !on(a, b - 3) || !on(a, b + 3)) !== !!edge) continue;
            const key = edge + ':' + Math.round(a / gap) + ':' + Math.round(b / gap);
            if (used.has(key)) continue;
            used.add(key);
            const p = at(a, b), ink = colored ? [px[p], px[p + 1], px[p + 2]].map((v) => v / 255) : [0, 0, 0];
            // 表情里的深色细节留成暗处。
            if (colored && Math.max(...ink) < 0.24) continue;
            const wobble = edge ? 1 : 3.4;
            const px1 = cx + (a + (rand() - 0.5) * wobble - size / 2) / EM, py1 = y + (b + (rand() - 0.5) * wobble - size / 2) / EM;
            data.push(px1, py1, cx, y, ...four(), index, edge, px1 / width + 0.5, ...ink, colored ? 1 : 0);
          }
      }
    });
  });
  return { data, homes, width, height: rows.length * 1.16 };
}
