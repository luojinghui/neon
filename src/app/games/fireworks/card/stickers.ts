/* 插画的公共绘图函数与模切贴纸。 */
export function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
export const svg = (w: number, h: number, body: string, cls = '', extra = '') => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true" ${extra}>${body}</svg>`;
export const f1 = (n: number) => n.toFixed(1);

export const smooth = 'stroke-linecap="round" stroke-linejoin="round"';
// 模切贴纸：先铺一圈白边，再画图案。不依赖滤镜，手机浏览器表现一致。
export const die = (outline: string, body: string) => `<path d="${outline}" fill="#fff" stroke="#fff" stroke-width="9" ${smooth} class="lift"/>${body}`;
export const heartPath = 'M0 22C-34 0 -26 -24 -11 -23C-4 -22 0 -16 0 -12C0 -16 4 -22 11 -23C26 -24 34 0 0 22Z';
export const starPath = (() => {
  let d = '';
  for (let i = 0; i < 10; i++) d += (i ? 'L' : 'M') + f1(Math.cos(i * 0.6283 - 1.5708) * (i % 2 ? 12 : 25)) + ' ' + f1(Math.sin(i * 0.6283 - 1.5708) * (i % 2 ? 12 : 25));
  return d + 'Z';
})();
export const sparkPath = 'M0 -26Q3 -3 26 0Q3 3 0 26Q-3 3 -26 0Q-3 -3 0 -26Z';
const boltPath = 'M6 -28L-17 5H-2L-8 28L17 -7H2Z';
const petalPath = 'M0 -6C-13 -30 13 -30 0 -6C18 -26 30 -4 6 0C30 6 16 28 2 7C0 32 -22 20 -5 4C-30 10 -30 -14 -6 -2C-24 -20 -4 -32 0 -6Z';
const cloudPath = 'M-24 14C-36 14 -36 -4 -22 -4C-22 -20 0 -24 5 -10C14 -18 28 -10 24 0C36 0 36 14 24 14Z';
const bowPath = 'M0 0C-14 -20 -34 -18 -32 0C-34 18 -14 20 0 0C14 20 34 18 32 0C34 -18 14 -20 0 0Z';
export const stickers = {
  heart: die(heartPath, `<path d="${heartPath}" fill="var(--accent)"/><path d="M-15 -13Q-19 -7 -16 -1" fill="none" stroke="#fff" stroke-width="3.4" ${smooth} opacity=".85"/>`),
  star: die(starPath, `<path d="${starPath}" fill="var(--foil)" stroke="var(--foil)" stroke-width="4" ${smooth}/><circle cx="-6" cy="0" r="2.2" fill="var(--ink)"/><circle cx="6" cy="0" r="2.2" fill="var(--ink)"/><path d="M-4 6Q0 10 4 6" fill="none" stroke="var(--ink)" stroke-width="2" ${smooth}/>`),
  spark: die(sparkPath, `<path d="${sparkPath}" fill="var(--flag2)"/>`),
  bolt: die(boltPath, `<path d="${boltPath}" fill="var(--foil)" stroke="var(--ink)" stroke-width="2" ${smooth}/>`),
  smile: die('M-25 0A25 25 0 1 1 25 0A25 25 0 1 1 -25 0Z', `<circle r="25" fill="var(--foil)"/><ellipse cx="-8" cy="-6" rx="2.8" ry="5" fill="var(--ink)"/><ellipse cx="8" cy="-6" rx="2.8" ry="5" fill="var(--ink)"/><path d="M-14 4Q0 22 14 4" fill="none" stroke="var(--ink)" stroke-width="3" ${smooth}/>`),
  daisy: die('M-27 0A27 27 0 1 1 27 0A27 27 0 1 1 -27 0Z', [0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${f1(Math.cos(i * 1.047) * 15)}" cy="${f1(Math.sin(i * 1.047) * 15)}" r="11" fill="var(--flag2)"/>`).join('') + '<circle r="9.5" fill="var(--foil)"/>'),
  cloud: die(cloudPath, `<path d="${cloudPath}" fill="var(--sticker)"/><circle cx="-8" cy="3" r="2" fill="var(--ink)"/><circle cx="8" cy="3" r="2" fill="var(--ink)"/><path d="M-3 7Q0 10 3 7" fill="none" stroke="var(--ink)" stroke-width="1.8" ${smooth}/>`),
  bow: die(bowPath, `<path d="M-3 4L-15 30L-5 26L0 34L5 26L15 30L3 4Z" fill="#fff" stroke="#fff" stroke-width="8" ${smooth}/><path d="M-3 4L-15 30L-5 26L0 34L5 26L15 30L3 4Z" fill="var(--accent-d)"/><path d="${bowPath}" fill="var(--accent)"/><path d="M-9 0Q-20 -8 -25 -4M9 0Q20 -8 25 -4" fill="none" stroke="var(--accent-d)" stroke-width="2.4" ${smooth}/><rect x="-6" y="-7" width="12" height="14" rx="5" fill="var(--accent-d)"/>`),
  cherry: die('M-23 13A12 12 0 1 1 1 13A12 12 0 1 1 25 15A12 12 0 0 1 1 15A12 12 0 0 1 -23 13ZM-10 6L8 -24L14 8Z', `<path d="M-11 4Q-6 -14 8 -25Q8 -8 13 5" fill="none" stroke="var(--leaf2)" stroke-width="3" ${smooth}/><path d="M8 -25Q24 -30 27 -17Q15 -13 8 -25Z" fill="var(--leaf1)"/><circle cx="-11" cy="13" r="11.5" fill="var(--accent)"/><circle cx="13" cy="15" r="11.5" fill="var(--accent)"/><circle cx="-15" cy="9" r="2.6" fill="#fff" opacity=".8"/><circle cx="9" cy="11" r="2.6" fill="#fff" opacity=".8"/>`)
};
export const stick = (name: keyof typeof stickers, x: number, y: number, scale = 1, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${stickers[name]}</g>`;
