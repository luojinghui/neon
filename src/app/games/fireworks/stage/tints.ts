// 夜空里的颜色：从一个主色或一套卡片配色推出四色组。属于内容配色，与界面主题无关。
import type { Show } from '../show';

type Hsl = [h: number, s: number, l: number];
export function toHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const high = Math.max(r, g, b), low = Math.min(r, g, b), d = high - low, l = (high + low) / 2;
  if (!d) return [0, 0, l];
  const h = high === r ? ((g - b) / d + 6) % 6 : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
export function toHex([h, s, l]: Hsl) {
  const a = s * Math.min(l, 1 - l);
  const at = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
  };
  return '#' + at(0) + at(8) + at(4);
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const blend = (a: string, b: string, t: number) =>
  '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/** 纸上的颜色搬到夜空要发光：太暗的提亮，灰调的加饱和，接近黑白的换成暖白。 */
export function luminous(hex: string) {
  const [h, s, l] = toHsl(hex);
  if (s < 0.14 || l > 0.95 || l < 0.06) return '#ffe9c4';
  return toHex([h, clamp(s, 0.78, 1), clamp(l, 0.63, 0.74)]);
}
const apart = (a: string, b: string) => Math.abs(((toHsl(a)[0] - toHsl(b)[0] + 540) % 360) - 180);
const partner = (hex: string) => {
  const [h, s] = toHsl(hex);
  return toHex([h > 290 || h < 70 ? h - 58 : h + 45, Math.max(0.85, s), 0.74]);
};

/** 主色、伴色、浅色、亮色。伴色与主色太接近时另取一个。 */
export function mingle(main: string, second?: string, bright?: string): string[] {
  const a = luminous(main);
  const b = second && apart(luminous(second), a) > 28 ? luminous(second) : partner(a);
  const [h] = toHsl(a);
  const light = bright && toHsl(bright)[1] > 0.2 ? toHex([toHsl(bright)[0], 0.95, 0.78]) : apart(a, '#ffd58a') < 22 ? '#fff0c4' : '#ffd58a';
  return [a, b, toHex([h, 0.95, 0.88]), light];
}
export function tints(show: Pick<Show, 'color' | 'match' | 'cast'>) {
  const set = (show.match && show.cast?.set) || mingle(show.color);
  return { set, text: [blend(set[0], '#ffffff', 0.18), blend(set[1], '#ffffff', 0.12), blend(set[3], '#ffffff', 0.15)] };
}
