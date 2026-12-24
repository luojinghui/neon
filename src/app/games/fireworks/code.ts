import QR from 'qrcode';
import type { Look } from './card/model';
import { palettes } from './card/palettes';
import { surface } from './landscape';
import { motifs } from './stage/match';
import type { Figure } from './stage/score';
import { blend } from './stage/tints';

// 二维码卡片：1080 × 1440 的图片，在本机画好，不经过任何外部服务。
// 画面只放通用文案和礼物图案，收件人、正文和照片都不出现。
export const codeSize = [1080, 1440] as const;
/** 静区四格，纠错 H；中心图案盖住的直径不超过边长的 22%。 */
export const quiet = 4;
const cover = 0.22;

const channel = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => [1, 3, 5].reduce((sum, i, n) => sum + channel(parseInt(hex.slice(i, i + 2), 16)) * [0.2126, 0.7152, 0.0722][n], 0);
/** 码点压在白底上，对比度至少 9:1；配色太浅时逐步加深。 */
export function inkFor(color: string) {
  let ink = color;
  for (let t = 0; t <= 1 && 1.05 / (luminance(ink) + 0.05) < 9; t += 0.05) ink = blend(color, '#160c1c', t);
  return ink;
}
export function codeModules(url: string) {
  const { size, get } = (({ modules }) => ({ size: modules.size, get: (x: number, y: number) => !!modules.get(y, x) }))(QR.create(url, { errorCorrectionLevel: 'H' }));
  const middle = size / 2, reach = (size * cover) / 2;
  const eye = (x: number, y: number) => (x < 7 || x >= size - 7) && (y < 7 || y >= size - 7) && !(x >= size - 7 && y >= size - 7);
  return {
    size,
    eye,
    /** 这一格要不要画：中心留给图案。 */
    dark: (x: number, y: number) => get(x, y) && Math.hypot(x + 0.5 - middle, y + 0.5 - middle) > reach + 0.2
  };
}

type Pen = CanvasRenderingContext2D;
export function paintCode(c: Pen, url: string, x: number, y: number, side: number, ink: string, accent: string) {
  const { size, dark, eye } = codeModules(url);
  // 每格取整数像素，边缘不发虚。
  const cell = Math.floor(side / (size + quiet * 2)), full = cell * (size + quiet * 2);
  const left = Math.round(x + (side - full) / 2) + quiet * cell, top = Math.round(y + (side - full) / 2) + quiet * cell;
  c.fillStyle = '#ffffff';
  c.fillRect(x, y, side, side);
  c.fillStyle = ink;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      if (!dark(i, j) || eye(i, j)) continue;
      // 相邻的码点连成一条，单独的收成圆角。
      const [l, r, u, d] = [dark(i - 1, j), dark(i + 1, j), dark(i, j - 1), dark(i, j + 1)], round = cell * 0.42;
      c.beginPath();
      c.roundRect(left + i * cell, top + j * cell, cell, cell, [l || u ? 0 : round, r || u ? 0 : round, r || d ? 0 : round, l || d ? 0 : round]);
      c.fill();
    }
  for (const [i, j] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    const ex = left + i * cell, ey = top + j * cell;
    c.fillStyle = ink;
    c.beginPath();
    c.roundRect(ex, ey, cell * 7, cell * 7, cell * 1.7);
    c.roundRect(ex + cell, ey + cell, cell * 5, cell * 5, cell * 0.9);
    c.fill('evenodd');
    c.fillStyle = accent;
    c.beginPath();
    c.roundRect(ex + cell * 2, ey + cell * 2, cell * 3, cell * 3, cell * 0.9);
    c.fill();
  }
  return { x: left + (size * cell) / 2, y: top + (size * cell) / 2, r: (size * cell * cover) / 2 };
}

/** 礼物图案的线稿，和夜空里绽放的是同一组图形。 */
async function sticker(c: Pen, motif: Figure, x: number, y: number, size: number, colors: [string, string, string], width = 5, turn = 0) {
  const { drawings } = await import('./stage/shapes');
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size / 100, size / 100);
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = width;
  for (const [d, group] of drawings[motif]) {
    c.strokeStyle = colors[group];
    c.stroke(new Path2D(d));
  }
  c.restore();
}
function burst(c: Pen, x: number, y: number, r: number, colors: string[], alpha: number) {
  c.save();
  c.translate(x, y);
  c.globalAlpha = alpha;
  c.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const long = i % 2 ? 0.74 : 1;
    c.strokeStyle = c.fillStyle = colors[i % colors.length];
    c.lineWidth = r * 0.026;
    c.beginPath();
    c.moveTo(r * 0.3 * long, 0);
    c.lineTo(r * 0.78 * long, 0);
    c.stroke();
    c.beginPath();
    c.arc(r * 0.95 * long, 0, r * 0.034, 0, Math.PI * 2);
    c.fill();
    c.rotate(Math.PI / 12);
  }
  c.restore();
}

const FONT = '"Yuanti SC","PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei",sans-serif';
export type CodeLook = Pick<Look, 'gift' | 'palette'>;
export async function paintPoster({ url, kind, expires, look }: { url: string; kind: 'show' | 'room'; expires: number; look?: CodeLook }) {
  const [W, H] = codeSize, c = surface(W, H);
  const [, bg1, bg2, bg3, accent, foil, sheet, ink, , extra] = palettes[look?.palette ?? 'strawberry'];
  const motif = look ? motifs[look.gift] : 'heart', flag = extra.flag2 ?? foil;
  const dark = inkFor(ink), strong = inkFor(accent), night = luminance(bg2) < 0.16;
  const sky = c.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.78);
  [bg1, bg2, bg3].forEach((color, i) => sky.addColorStop([0, 0.55, 1][i], color));
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  // 四角的烟花和礼物图案，压在边上，不靠近二维码。
  const light = night ? '#ffffff' : sheet;
  burst(c, 130, 150, 210, [accent, light, foil], 0.85);
  burst(c, W - 90, 330, 150, [light, foil, flag], 0.8);
  burst(c, 90, H - 260, 140, [light, flag, accent], 0.75);
  burst(c, W - 140, H - 130, 230, [foil, light, accent], 0.85);
  const tint: [string, string, string] = night ? ['#ffffff', foil, accent] : [strong, dark, strong];
  await sticker(c, motif, W - 240, 128, 150, tint, 5, 0.18);
  await sticker(c, motif, 180, H - 106, 130, tint, 5, -0.2);
  // 白色卡片，上沿一枚图案贴纸。
  const side = 760, x = (W - side) / 2, y = 268, tall = 938;
  c.save();
  c.shadowColor = 'rgba(30,10,30,.28)';
  c.shadowBlur = 60;
  c.shadowOffsetY = 22;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.roundRect(x, y, side, tall, 64);
  c.fill();
  c.restore();
  c.fillStyle = accent;
  c.beginPath();
  c.arc(W / 2, y, 78, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 12;
  c.strokeStyle = '#ffffff';
  c.stroke();
  const seal = luminance(accent) > 0.5 ? '#1a1210' : '#ffffff';
  await sticker(c, motif, W / 2, y, 96, [seal, seal, seal], 5.5);
  const middle = paintCode(c, url, x + 40, y + 88, side - 80, dark, strong);
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(middle.x, middle.y, middle.r, 0, Math.PI * 2);
  c.fill();
  await sticker(c, motif, middle.x, middle.y, middle.r * 1.5, [strong, dark, strong], 7);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = dark;
  c.font = `800 62px ${FONT}`;
  c.fillText(kind === 'room' ? '扫码一起看烟花' : '扫码拆礼物', W / 2, y + 812);
  c.globalAlpha = 0.72;
  c.font = `500 30px ${FONT}`;
  const day = new Date(expires);
  c.fillText(`${day.getMonth() + 1} 月 ${day.getDate()} 日前有效`, W / 2, y + 874);
  c.globalAlpha = 1;
  return c.canvas;
}

export function toFile(canvas: HTMLCanvasElement) {
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], '烟花二维码.png', { type: 'image/png' })) : reject(Error('生成失败'))), 'image/png')
  );
}
