// 人物：身高 100 为单位，脚底在原点，先画在独立画布上再统一打轮廓光。
import { random, surface } from '../landscape';
import { disc, dot, line, mix, rgba, shape, TAU, type Dot, type Studio } from './kit';

type Pen = CanvasRenderingContext2D;
type Light = { rim: string; shade: string; dim: number; flip?: number; light?: Dot; edge?: number };
export function figure(
  c: Pen,
  x: number,
  y: number,
  size: number,
  draw: (g: Pen) => void,
  { flip = 1, rim, shade, dim, light = [1, -0.7], edge = 0.9 }: Light
) {
  const r = Math.max(1.5, (size / 100) * 3), W = 170, T = 140, B = 14;
  const g = surface(W * r, (T + B) * r);
  g.scale(r, r);
  g.translate(W / 2, T);
  g.scale(flip, 1);
  g.lineCap = g.lineJoin = 'round';
  draw(g);
  const { width, height } = g.canvas;
  const e = surface(width, height);
  e.drawImage(g.canvas, 0, 0);
  e.globalCompositeOperation = 'destination-out';
  e.drawImage(g.canvas, -light[0] * edge * r, -light[1] * edge * r);
  e.globalCompositeOperation = 'source-in';
  e.fillStyle = rim;
  e.fillRect(0, 0, width, height);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const fall = g.createLinearGradient(0, height * 0.15, 0, height);
  fall.addColorStop(0, rgba(shade, dim));
  fall.addColorStop(1, rgba(shade, Math.min(0.9, dim + 0.16)));
  g.fillStyle = fall;
  g.fillRect(0, 0, width, height);
  g.globalAlpha = 0.85;
  g.drawImage(e.canvas, 0, 0);
  c.save();
  c.imageSmoothingQuality = 'high';
  c.drawImage(g.canvas, x - (W / 2) * (size / 100), y - T * (size / 100), W * (size / 100), (T + B) * (size / 100));
  c.restore();
}
const fillPath = (g: Pen, d: string, color: string | CanvasGradient) => {
  g.fillStyle = color;
  g.fill(new Path2D(d));
};
const strokePath = (g: Pen, d: string, color: string, width: number) => {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(new Path2D(d));
};
// 手臂：袖子到手肘，前臂和手露出来；winter 时整条都是袖子。
type Arm = [Dot, Dot, Dot];
function limb(g: Pen, [a, b, hand]: Arm, sleeve: string, skin: string, wide: number, long = false) {
  if (long) line(g, [a, b, hand], sleeve, wide);
  else {
    line(g, [b, hand], skin, wide * 0.6);
    line(g, [a, b], sleeve, wide);
  }
  disc(g, hand[0], hand[1], wide * 0.38, skin);
}

type Girl = {
  arms: [Arm, Arm];
  hair?: 'long' | 'pony';
  hue?: string;
  skirt?: string;
  plaid?: string;
  bow?: string;
  winter?: boolean;
  bare?: boolean;
  wind?: number;
};
export function girl(
  g: Pen,
  { hair = 'long', hue = '#4a2b45', skirt = '#33407f', plaid = '#ff8fb0', bow = '#ff5f86', arms, winter = false, bare = false, wind = 1 }: Girl
) {
  const skin = '#ffdcc9', deep = '#f0b6a4', white = '#fbf7ff', navy = mix(skirt, '#101430', 0.35);
  const gloss = mix(hue, '#ffc2d2', 0.4), dark = mix(hue, '#120818', 0.45);
  const top = winter ? '#e9bd8c' : white;
  // 腿、袜子和乐福鞋。
  const legs = ['M-7.2-48C-7.4-39-6.4-32-6-27.5C-6.7-21-5.6-11-5-3.6L-2.5-3.6C-1.9-11-1.2-20-1.5-27.5C-.9-33-.5-40-.5-48Z', 'M.7-48C.7-40 1.3-33 2.1-27.5C1.9-20 3-11 4-3.6L6.4-3.6C6.8-11 7.1-20 6.4-27.5C6.9-32 7.6-39 7.4-48Z'];
  legs.forEach((d, i) => {
    fillPath(g, d, i ? skin : mix(skin, deep, 0.35));
    g.save();
    g.beginPath();
    g.rect(-20, winter ? -34 : -17, 40, 40);
    g.clip();
    if (!bare) fillPath(g, d, winter ? '#2b2448' : '#fdfaff');
    g.restore();
  });
  if (bare) {
    disc(g, -4.2, -1.6, 2.9, mix(skin, deep, 0.35), 1.5);
    disc(g, 5.6, -1.6, 3, skin, 1.5);
  } else {
    fillPath(g, 'M-6.3-4.4L-1.7-4.4C-1.4-2.6-1.1-1.4-1.3-.3Q-4.4.9-7.4-.2C-7.2-1.8-6.8-3-6.3-4.4Z', '#5a2f3a');
    fillPath(g, 'M3.1-4.4L7.3-4.4C7.8-2.9 9.2-1.7 9.4-.3Q6 .9 2.9-.2C2.8-1.8 2.9-3 3.1-4.4Z', '#6d3946');
  }
  // 百褶裙：八道褶，一明一暗，下摆两道格纹随风摆。
  const waist = (u: number): Dot => [-6.6 + 13.2 * u, -63];
  const hem = (u: number, up = 0): Dot => {
    const x = -13.5 - 3.2 * wind + (26 + 2.4 * wind) * u, y = -44.6 - 1.5 * wind * Math.sin(u * 5.2 + 0.7) - 1.6 * (1 - u) * wind;
    const [wx, wy] = waist(u);
    const bulge = Math.sin(up * Math.PI) * (u - 0.5) * 3;
    return [x + (wx - x) * up + bulge, y + (wy - y) * up];
  };
  const base: Dot[] = [];
  for (let i = 0; i <= 16; i++) base.push(hem(i / 16));
  for (let i = 0; i <= 8; i++) base.push(hem(1, i / 8));
  for (let i = 0; i <= 8; i++) base.push(hem(0, 1 - i / 8));
  shape(g, base, skirt);
  for (let i = 0; i < 9; i++) {
    const a = i / 9, b = (i + 0.42) / 9, z = (i + 1) / 9;
    shape(g, [waist(a), waist(b), hem(b, 0.5), hem(b), hem(a), hem(a, 0.5)], mix(skirt, '#0c1030', 0.42));
    line(g, [waist(z), hem(z, 0.5), hem(z)], mix(skirt, '#c9d4ff', 0.28), 0.35);
  }
  for (const [up, color, width] of [[0.17, plaid, 0.75], [0.27, '#fff2f7', 0.4]] as const) line(g, Array.from({ length: 25 }, (_, i) => hem(i / 24, up)), rgba(color, 0.85), width);
  // 上衣与水手领。
  limb(g, arms[0], mix(top, '#9a86c8', 0.26), mix(skin, deep, 0.3), 5.2, winter);
  if (winter) fillPath(g, 'M-3.4-83C-6.6-82-9-81-9.6-78.4C-9.4-70-10.4-60-11.4-51.6Q0-49.6 11-51.6C10.4-60 9.4-70 9.6-78.4C9-81 6.6-82 3.4-83Z', top);
  else fillPath(g, 'M-3-83.4C-6-82.4-8.2-81.4-8.8-78.8C-8.8-73-6.9-68-6.8-61.6Q0-60.4 6.8-61.6C6.9-68 8.8-73 8.8-78.8C8.2-81.4 6-82.4 3-83.4Z', top);
  if (winter) {
    strokePath(g, 'M.6-79C1-70 .9-60 .8-51', mix(top, '#6a3f3a', 0.4), 0.5);
    for (const y of [-74, -67, -60]) line(g, [[-1.6, y], [3, y]], '#6a3f3a', 0.9);
  } else {
    strokePath(g, 'M-4.8-74C-3.4-69-3.6-66-4.4-62.6M4.4-73C3.2-69 3.6-66 4.6-62.8', '#cbbfe8', 0.5);
    fillPath(g, 'M-3.6-84L-8.4-80.6L-7.4-72.4Q0-70.8 7.4-72.4L8.4-80.6L3.6-84Z', navy);
    strokePath(g, 'M-7.5-80L-6.6-73.4Q0-72 6.6-73.4L7.5-80', '#fff', 0.5);
    fillPath(g, 'M-6.8-63.4L6.8-63.4L6.9-61.4L-6.9-61.4Z', navy);
  }
  limb(g, arms[1], top, skin, 5.2, winter);
  // 脖子、侧脸。
  fillPath(g, 'M-2.2-88L2.8-88L3-82.6Q.2-80.8-2.6-82.6Z', deep);
  fillPath(g, 'M-2-99C3.6-101 7-97.4 6.9-93.6C6.9-92.6 7.2-92 7.9-90.9C8.1-90.4 7.5-90.1 7.1-90C7.3-89.4 7.2-89 6.9-88.7C7.1-88 6.8-87.6 6.5-87.2C5.8-84.9 3-84.8.8-86L-2-89Z', skin);
  disc(g, 4.7, -89.3, 1.35, 'rgba(255,120,140,.5)', 0.8);
  strokePath(g, 'M4.7-92.5Q5.7-91.4 6.6-92.4', '#3a1c30', 0.62);
  strokePath(g, 'M4.6-94.9Q5.6-95.6 6.5-95.1', mix(hue, '#3a1c30', 0.4), 0.4);
  strokePath(g, 'M6.3-88.5L7-88.6', '#d9566a', 0.5);
  if (winter) {
    fillPath(g, 'M-7-86.4C-3-89 4-88.6 7-86C8.4-83.6 7.6-81 5.4-79.8C1-78-4-78.4-6.8-80.4C-8.4-82.4-8.4-85-7-86.4Z', '#f0526e');
    fillPath(g, 'M-6.4-82C-9.6-77-13-73-16.4-70.6L-13.4-66.6C-9.4-70-5.6-75-3.4-80Z', '#e04464');
    strokePath(g, 'M-5-84Q1-81.6 6.4-84', '#ff8f9f', 0.6);
  }
  // 头发：长发或高马尾，发尾随风。
  const w = wind * 3;
  if (hair === 'long') {
    fillPath(g, `M6.6-95.6C6.8-101.4 1.6-104-3-102.8C-8.4-101.4-10-96-9.6-90.6C-9.8-84-12-77.6${-16 - w}-72C-14-72.4-12.8-73-12-73.8C-12.8-69.6${-14.6 - w}-66${-18.6 - w}-63.4C-12.6-63.6-9-66-7.2-69.4C-7-66.4-7.8-64-9.4-61.6C-3.6-64.6-.4-70.4.4-77C1-82.4.6-86.6 1.8-90.6C2.4-92.6 4-94 6.6-95.6Z`, hue);
    fillPath(g, `M-9.4-88C-9.6-82-12-76${-15 - w}-72.2C-11-74-8-78-6.6-83C-7.4-76-9-71-12-67C-6-71-3.6-78-3.4-86Z`, dark);
    strokePath(g, 'M-1-86C-1.4-78-3-71-6.4-65.6M-4.4-90C-5-82-7.4-74-11.6-68.6', gloss, 0.45);
    fillPath(g, 'M2-91.4C1.6-88 1.8-84.6 3-81.6C1-83.4 0-87 .4-91Z', hue);
  } else {
    fillPath(g, `M-7-99C-13-101-18-95-18-88C-18.4-81${-22 - w}-76${-27 - w}-73.6C-21.6-73-18.6-74.6-17-76.6C-17.4-73${-20 - w}-69.6${-22.6 - w}-67.6C-13.6-69.6-11-79-10.6-86C-10.4-91-9-95-6-96.4Z`, hue);
    strokePath(g, 'M-10-97.4C-15-95-15.4-89-15.6-84C-16-79-18.4-75-21-72.6', gloss, 0.5);
    fillPath(g, 'M6.6-95.6C6.8-101.4 1.6-104-3-102.8C-8.4-101.4-10-97-9.2-92.4C-8.6-88.6-6-86.6-3.4-86.4C-1-86.8 0-88.6 1-90.6C2-92.6 4-94 6.6-95.6Z', hue);
    fillPath(g, 'M1.4-91.4C.8-88 1-85 2-82.8C.4-84.4-.6-87.6 0-91Z', hue);
  }
  fillPath(g, 'M6.8-95.2C5.4-93.4 4.2-93-2.8-90.6C-1.6-94.4 1-97.4 4.6-98.6Z', mix(hue, gloss, 0.12));
  strokePath(g, 'M-7.6-95.2Q-3.6-99.4 2.4-98.4', gloss, 1.15);
  if (winter) {
    fillPath(g, 'M-10.6-97C-11-105-4-109 2-107.6C7.6-106.4 9-101 7-98.4C2-101.4-5-101-10.6-97Z', '#d8435f');
    disc(g, -1.6, -108.4, 1.1, '#d8435f');
  } else {
    const [bx, by] = hair === 'long' ? [-7.4, -96.6] : [-8.4, -98.6];
    g.save();
    g.translate(bx, by);
    g.rotate(-0.5);
    fillPath(g, 'M0 0C-3-4.6-7-4.8-6.8-1.6C-6.8 1.6-3 1.4 0 0C3-4.6 7-4.8 6.8-1.6C6.8 1.6 3 1.4 0 0Z', bow);
    fillPath(g, 'M-.6 0L-4.4 6.4L-1.9 5.8L0 .8L1.9 5.8L4 6L.6 0Z', mix(bow, '#5a1030', 0.22));
    disc(g, 0, -0.5, 1.15, mix(bow, '#ffffff', 0.25));
    g.restore();
  }
}

// 男生为完整背影，不画脸。发丝高光、衣褶和校服与女生同一套画法，头微微偏向身边的人。
type Boy = { arms: [Arm, Arm]; vest?: string | null; bare?: boolean; pocket?: 1 | -1 };
export function boy(g: Pen, { vest = '#33407f', bare = false, arms, pocket = 1 }: Boy) {
  const hue = '#3b2a3c', trim = '#fff2f7', tilt = -0.08;
  const skin = '#ffdcc9', deep = '#f0b6a4', white = '#fbf7ff', fold = '#cbbfe8', cloth = '#39406e', crease = '#5d669c';
  const gloss = mix(hue, '#ffc2d2', 0.4), dark = mix(hue, '#120818', 0.4);
  // 鞋、修身长裤。
  if (bare) {
    fillPath(g, 'M-6-14L-2.8-14L-2.6-2.4L-5.6-2.4Z', mix(skin, deep, 0.35));
    fillPath(g, 'M2.8-14L6-14L5.8-2.4L3-2.4Z', skin);
    disc(g, -4.4, -1.6, 3, mix(skin, deep, 0.35), 1.5);
    disc(g, 4.8, -1.6, 3.1, skin, 1.5);
  } else {
    fillPath(g, 'M-6.6-5L-2-5C-1.7-3-1.3-1.6-1.4-.3Q-4.8 1-8.2-.2C-8.1-2-7.5-3.4-6.6-5Z', '#5a2f3a');
    fillPath(g, 'M2.2-5L6.8-5C7.6-3.4 8.5-2 8.7-.3Q5.2 1 1.7-.2C1.7-1.8 1.9-3.2 2.2-5Z', '#6d3946');
  }
  const cut = bare ? -11 : -3.8;
  fillPath(g, `M-7.4-64C-8-53-7.8-43-7.1-31C-6.8-22-6.5-13-6.4${cut}L-2${cut}C-1.7-16-1.2-30-.2-49C.8-30 1.5-16 2.1${cut}L6.5${cut}C6.8-14 7.2-26 7.4-40C7.7-50 7.8-57 7.4-64Z`, cloth);
  fillPath(g, `M-7.4-64C-8-53-7.8-43-7.1-31C-6.8-22-6.5-13-6.4${cut}L-4.4${cut}C-4.8-22-5.2-42-4.4-62Z`, mix(cloth, '#0c1030', 0.3));
  strokePath(g, `M4.5-56C4.7-40 4.5-24 4.3${cut - 1}`, crease, 0.45);
  if (bare) for (const [a, b] of [[-6.5, -1.9], [2, 6.6]]) line(g, [[a, cut], [b, cut]], crease, 1.4);

  limb(g, arms[0], mix(white, '#9a86c8', 0.26), mix(skin, deep, 0.3), 5.6);
  // 衬衫收进裤腰，肩线平直，腰身收窄。
  fillPath(g, 'M-3.4-97.6C-6.8-96.8-10-95.8-11-92.8C-11-84.6-8.6-77-8-63.4Q0-61.8 8-63.4C8.6-77 11-84.6 11-92.8C10-95.8 6.8-96.8 3.4-97.6Z', white);
  if (vest) {
    fillPath(g, 'M-3.6-97.4C-5.8-96.8-7.4-96.2-8.4-95.2C-9-86-7.8-77-8.2-62.2Q0-60.4 8.2-62.2C7.8-77 9-86 8.4-95.2C7.4-96.2 5.8-96.8 3.6-97.4Q0-94.6-3.6-97.4Z', vest);
    fillPath(g, 'M-8.4-95.2C-9-86-7.8-77-8.2-62.2L-5.2-61.4C-5.4-74-6.6-84-6-96.4Z', mix(vest, '#0c1030', 0.3));
    strokePath(g, 'M-8.1-65.4Q0-63.6 8.1-65.4', trim, 0.65);
    strokePath(g, 'M-8.1-67Q0-65.2 8.1-67', '#ff8fb0', 0.4);
    strokePath(g, 'M-7.9-94.6C-8.4-88-7.8-83-7.7-78M7.9-94.6C8.4-88 7.8-83 7.7-78', rgba(trim, 0.8), 0.4);
  } else {
    strokePath(g, 'M-5.6-88C-4.4-79-4.8-71-5.6-64.4M5.4-87C4.2-79 4.6-71 5.6-64.6', fold, 0.55);
    strokePath(g, 'M-6-94.4Q0-92.6 6-94.4', fold, 0.5);
    fillPath(g, 'M-8-65L8-65L7.8-62.6L-7.8-62.6Z', '#4a2c3c');
    disc(g, 0, -63.8, 0.9, '#e9c9a0');
  }
  limb(g, arms[1], white, skin, 5.6);
  // 插在裤袋里的手由裤料盖住。
  g.save();
  g.scale(pocket, 1);
  fillPath(g, 'M4.4-61.6L9-62.4C10.4-58 9.8-53.6 7.4-49L4.4-50Z', pocket > 0 ? cloth : mix(cloth, '#0c1030', 0.3));
  strokePath(g, 'M5.4-61.6L9.1-62.3', crease, 0.55);
  g.restore();

  fillPath(g, 'M-3.7-106L3.7-106L3.5-96.4Q0-94.4-3.5-96.4Z', deep);
  fillPath(g, 'M-4.6-96.6L-3.9-99.6Q0-97 3.9-99.6L4.6-96.6Q0-93.6-4.6-96.6Z', white);
  strokePath(g, 'M-4.2-96.7Q0-94.2 4.2-96.7', fold, 0.5);

  g.save();
  g.translate(0, -98);
  g.rotate(tilt);
  g.translate(0, 98);
  for (const x of [-1, 1]) {
    disc(g, x * 8.5, -107, 1.5, x < 0 ? skin : mix(skin, deep, 0.4), 2.2);
    disc(g, x * 8.7, -106.8, 0.7, deep, 1.3);
  }
  // 后脑圆润，头顶一小撮碎发，发尾分层收到后颈。
  fillPath(g, 'M1.6-120.9C.4-121.8-1.2-122.3-2.8-122.1C-2.3-121.7-2-121.3-1.9-120.9C-6.4-120.6-9.4-117.4-9.5-112.6C-9.6-110-9-107.8-8-106C-7.2-104.4-6.2-103-5.1-102C-5-101.1-5.2-100.3-5.7-99.6C-4.4-99.6-3.3-100-2.5-100.7C-1.8-100-1-99.4-.1-99.1C.1-99.8.4-100.4.8-100.9C1.8-100.2 3-99.8 4.5-99.9C4.3-100.8 4.5-101.5 5-102.1C6.2-103 7.3-104.4 8-106C9-107.8 9.6-110 9.5-112.8C9.3-117.6 6.2-120.8 1.6-120.9Z', hue);
  fillPath(g, 'M-8.6-107.2C-7.4-106.4-6.4-106.2-5.4-106.6C-4.6-105.6-3.6-105-2.4-104.8C-1.8-105.4-1.2-106-.8-106.6C.2-105.6 1.6-105 3-105C3.6-105.6 4-106.2 4.4-107C5.6-106.4 7-106.4 8.6-107.2C7.8-105.2 6.4-103.2 5-102.1C4.5-101.5 4.3-100.8 4.5-99.9C3-99.8 1.8-100.2.8-100.9C.4-100.4.1-99.8-.1-99.1C-1-99.4-1.8-100-2.5-100.7C-3.3-100-4.4-99.6-5.7-99.6C-5.2-100.3-5-101.1-5.1-102C-6.6-103.2-7.8-105-8.6-107.2Z', dark);
  strokePath(g, 'M.8-118.6C-2.6-117.6-5-114.4-5.6-109.4M1-118.4C-.6-115.6-1.4-112-1.2-108.2M1.4-118.4C4-116.8 5.6-113.8 5.8-109.6', dark, 0.45);
  strokePath(g, 'M-7.2-112.6Q-5.6-117-.8-117.6M2.6-117.2Q5.2-116.4 6.6-113.8', gloss, 1.1);
  strokePath(g, 'M-3.6-111.6C-3.8-109.8-3.6-108.2-3-106.8M2.2-112C2.2-110.2 2.6-108.6 3.2-107.4', gloss, 0.4);
  g.restore();
}

// 仙女棒：光束每秒换十二次方向，暖光同时落在人物身上。
export function sparkler(s: Studio, x: number, y: number, size: number, depth: number) {
  s.live(depth, (g, t) => {
    const roll = random(((Math.floor(t * 12) * 0.137) % 1) + 0.01);
    g.globalCompositeOperation = 'lighter';
    dot(g, x, y, size * 6, '#ff9a4a', 0.2 + 0.03 * Math.sin(t * 9));
    dot(g, x, y, size * 1.5, '#ffd088', 0.9);
    g.globalAlpha = 0.9;
    for (let i = 0; i < 17; i++) {
      const a = roll() * TAU, r = size * (0.35 + roll() * 0.95), ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
      g.globalAlpha = 0.85;
      line(g, [[x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2], [ex, ey]], i % 3 ? '#ffe0a0' : '#fff6dc', 0.8);
      dot(g, ex, ey, size * 0.17, '#ffdf9a', 0.9);
    }
    disc(g, x, y, size * 0.12, '#fffaf0');
  }, { over: true });
}

export function snowman(g: Pen) {
  const ball = (x: number, y: number, r: number) => {
    const f = g.createRadialGradient(x + r * 0.3, y - r * 0.5, r * 0.1, x, y, r * 1.08);
    f.addColorStop(0, '#ffffff');
    f.addColorStop(0.55, '#e4ecff');
    f.addColorStop(1, '#a3b5ea');
    disc(g, x, y, r, f);
  };
  strokePath(g, 'M-24-42L-43-57M-37-52.4L-44-50.6M-37-52.4L-38-60', '#6b4538', 2);
  strokePath(g, 'M24-42L44-60M38-54.6L46-54M38-54.6L38-63', '#6b4538', 2);
  ball(0, -24, 28);
  ball(0, -68, 21);
  for (const y of [-38, -27, -16]) disc(g, 1, y, 1.9, '#3a3158');
  // 围巾、帽子和表情。
  fillPath(g, 'M-17-55C-8-49 9-49 18-55C20-52 20-48.6 17-46.6C7-41.6-7-41.6-17-46.6C-20-49-19.6-52.6-17-55Z', '#f0526e');
  fillPath(g, 'M9-46L17-48L20-27L10.6-25Z', '#dd3f5f');
  strokePath(g, 'M10.4-31L19.4-33M10.2-35.4L18.8-37.4', '#ffd3da', 1.3);
  strokePath(g, 'M12-25L11.6-21.6M15-25.6L14.9-22M18-26.4L18.4-22.8', '#dd3f5f', 1);
  fillPath(g, 'M-20-75C-20-94-9-99 0-99C9-99 20-94 20-75C8-80.6-8-80.6-20-75Z', '#5b6cf0');
  strokePath(g, 'M-12-92.4L-11-80M-4-97L-4-81M4-97L4-81M12-92.4L11-80', '#8492ff', 1.2);
  strokePath(g, 'M-19-76.4Q0-84.6 19-76.4', '#f6f2ff', 5.4);
  disc(g, 0, -101.6, 5.6, '#f6f2ff');
  for (const x of [-7.4, 7.4]) {
    disc(g, x, -69.6, 2.1, '#2a2140', 2.6);
    disc(g, x + 0.7, -70.6, 0.7, '#fff');
    disc(g, x * 1.62, -64.4, 3, 'rgba(255,130,150,.5)', 1.9);
  }
  fillPath(g, 'M-1.6-67.4C2-68.4 9-66.6 14-63.4C8-62.6 1-62.8-1.8-64Z', '#ff9448');
  strokePath(g, 'M-5-60.6Q-.6-57 4.4-60', '#2a2140', 1);
}

// Q 版宇航员：大头盔、短手脚，面罩映着夜空。
export function astronaut(g: Pen, { accent, ears = false, wave = false }: { accent: string; ears?: boolean; wave?: boolean }) {
  const suit = '#f3f3ff', mid = '#c5c6ea', low = '#9698c8';
  g.fillStyle = low;
  g.beginPath();
  g.roundRect(-21, -48, 42, 36, 9);
  g.fill();
  line(g, [[-8, -13], [-15, -3]], mid, 14);
  line(g, [[8, -13], [15, -3]], suit, 14);
  g.fillStyle = accent;
  for (const x of [-26, 7]) {
    g.beginPath();
    g.roundRect(x, -9, 19, 12, 5.6);
    g.fill();
  }
  const body = g.createLinearGradient(-18, 0, 18, 0);
  body.addColorStop(0, mid);
  body.addColorStop(0.6, suit);
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-17, -46, 34, 38, 12);
  g.fill();
  line(g, [[-15, -38], [-23, -26], [-15, -17]], mid, 10);
  line(g, wave ? [[15, -38], [26, -42], [31, -54]] : [[15, -38], [23, -26], [15, -17]], suit, 10);
  disc(g, wave ? 31 : 14, wave ? -56 : -16, 5.6, accent);
  disc(g, -14, -16, 5.6, accent);
  g.fillStyle = '#e0e0fa';
  g.beginPath();
  g.roundRect(-9, -36, 18, 13, 3.4);
  g.fill();
  disc(g, -4.4, -31.6, 1.7, '#ff6f9f');
  disc(g, 0.6, -31.6, 1.7, '#ffd166');
  line(g, [[-5.4, -26.6], [5, -26.6]], accent, 1.5);
  if (ears) for (const [x, a] of [[-12, -0.24], [12, 0.24]]) {
    g.save();
    g.translate(x, -92);
    g.rotate(a);
    disc(g, 0, -11, 5.6, suit, 15);
    disc(g, 0, -10, 2.8, '#ffb3cf', 10.4);
    g.restore();
  }
  for (const x of [-29, 29]) disc(g, x, -72, 5, accent, 7.6);
  const shell = g.createRadialGradient(8, -86, 4, 0, -72, 32);
  shell.addColorStop(0, '#ffffff');
  shell.addColorStop(0.7, '#e6e6fb');
  shell.addColorStop(1, mid);
  disc(g, 0, -72, 29, shell, 27);
  disc(g, 0, -70, 23.4, mix(accent, '#ffffff', 0.35), 19.4);
  const glass = g.createLinearGradient(-14, -90, 12, -50);
  ['#171043', '#3f2b96', '#c65cc0', '#ffb27a'].forEach((color, i) => glass.addColorStop([0, 0.5, 0.82, 1][i], color));
  disc(g, 0, -70, 21.6, glass, 17.8);
  strokePath(g, 'M-16-74C-15-80-11-84-5.6-85.4', 'rgba(255,255,255,.85)', 2.2);
  disc(g, -16, -68.6, 1.2, 'rgba(255,255,255,.8)');
}

// 玉兔：泡泡头盔装得下两只耳朵。
export function rabbit(g: Pen) {
  const fur = '#fbf8ff', pink = '#ffb3cf';
  disc(g, 25, -11, 7, '#e4e2f8');
  fillPath(g, 'M-20 0C-27-20-16-41 0-41C17-41 28-20 21 0Z', fur);
  disc(g, -11, -2, 9, '#ebe8fb', 4.4);
  disc(g, 11, -2, 9, '#ebe8fb', 4.4);
  g.save();
  g.translate(-8, -72);
  g.rotate(-0.16);
  disc(g, 0, -13, 5.8, fur, 17);
  disc(g, 0, -12, 2.7, pink, 12);
  g.restore();
  fillPath(g, 'M4-72C6-88 12-96 19-93C25-90 23-82 16-83C14-78 13-74 13-70Z', fur);
  disc(g, 0, -56, 20, fur, 17.4);
  for (const x of [-7.6, 7.6]) {
    disc(g, x, -57, 2.3, '#3b2550', 2.9);
    disc(g, x + 0.8, -58.2, 0.8, '#fff');
    disc(g, x * 1.6, -51, 3.3, 'rgba(255,130,165,.55)', 2);
  }
  disc(g, 0, -53, 1.4, '#ff8fb0', 1);
  strokePath(g, 'M-3-50.4Q-1.4-48.6 0-50.4Q1.4-48.6 3-50.4', '#3b2550', 0.8);
  fillPath(g, 'M-12-39Q0-32 12-39L12-35Q0-28-12-35Z', '#7fb4ff');
  disc(g, 0, -65, 36, 'rgba(190,215,255,.13)', 38);
  g.strokeStyle = 'rgba(226,240,255,.85)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(0, -65, 36, 38, 0, 0, TAU);
  g.stroke();
  strokePath(g, 'M-28-76C-26-86-20-92-13-95', 'rgba(255,255,255,.9)', 2.4);
}

export function rocket(g: Pen) {
  fillPath(g, 'M-15-34C-30-26-33-10-31 0L-14-13Z', '#ff6f8f');
  fillPath(g, 'M15-34C30-26 33-10 31 0L14-13Z', '#e4537a');
  const hull = g.createLinearGradient(-20, 0, 20, 0);
  ['#c9c9ee', '#ffffff', '#a5a6d6'].forEach((color, i) => hull.addColorStop([0, 0.45, 1][i], color));
  fillPath(g, 'M0-112C20-92 25-62 21-34C20-24 17-14 14-9L-14-9C-17-14-20-24-21-34C-25-62-20-92 0-112Z', hull);
  fillPath(g, 'M0-112C9-103 15.4-93 18.6-82Q0-75-18.6-82C-15.4-93-9-103 0-112Z', '#ff6f8f');
  fillPath(g, 'M-20.4-30Q0-23 20.4-30L18.6-22Q0-15-18.6-22Z', '#ffc86b');
  fillPath(g, 'M-2.6-27L2.6-27L4 1L-4 1Z', '#d14a72');
  disc(g, 0, -56, 11.4, '#ff8fa8');
  const pane = g.createRadialGradient(-3, -60, 1, 0, -56, 9);
  pane.addColorStop(0, '#fff6d8');
  pane.addColorStop(1, '#ffb85c');
  disc(g, 0, -56, 8.4, pane);
}
