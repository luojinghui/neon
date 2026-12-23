import type { Card } from './model';

export type Dates = Pick<Card, 'date' | 'calendar'>;

const dayMs = 864e5;
export const today = () => new Date(new Date().setHours(12, 0, 0, 0));
export const parseDay = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const formatDay = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
export const shiftDay = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const digits = '〇一二三四五六七八九';
export const small = (n: number) => (n < 10 ? digits[n] : (n < 20 ? '' : digits[Math.floor(n / 10)]) + '十' + (n % 10 ? digits[n % 10] : ''));
// 浏览器自带农历按近似天文算法推算，新月临近午夜时会差一天（2027 年春节会被算成 2 月 7 日），
// 因此使用农历表，已用新月时刻公式逐月核对到 2096 年：低 4 位是闰月，中间 12 位是各月大小，最高位是闰月大小。
const lunarTable = (
  '096d0 04dd5 04ad0 0a4d0 0d4d4 0d250 0d558 0b540 0b6a0 195a6 095b0 049b0 0a974 0a4b0 0b27a 06a50 06d40 0af46 0ab60 09570 ' +
  '04af5 04970 064b0 074a3 0ea50 06b58 05ac0 0ab60 096d5 092e0 0c960 0d954 0d4a0 0da50 07552 056a0 0abb7 025d0 092d0 0cab5 ' +
  '0a950 0b4a0 0baa4 0ad50 055d9 04ba0 0a5b0 15176 052b0 0a930 07954 06aa0 0ad50 05b52 04b60 0a6e6 0a4e0 0d260 0ea65 0d530 ' +
  '05aa0 076a3 096d0 04afb 04ad0 0a4d0 1d0b6 0d250 0d520 0dd45 0b5a0 056d0 055b2 049b0 0a577 0a4b0 0aa50 1b255 06d20 0ada0 ' +
  '14b63 09370 049f8 04970 064b0 168a6 0ea50 06b20 1a6c4 0aae0 092e0 0d2e3 0c960 0d557 0d4a0 0da50 05d55 056a0 0a6d0 055d4 ' +
  '052d0 0a9b8 0a950 0b4a0 0b6a6 0ad50 055a0 0aba4 0a5b0 052b0 0b273 06930 07337 06aa0 0ad50 14b55 04b60 0a570 054e4 0d160 ' +
  '0e968 0d520 0daa0 16aa6 056d0 04ae0 0a9d4 0a2d0 0d150 0f252 0d520'
).split(' ').map((v) => parseInt(v, 16));
const months = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
export function lunar(d: Date) {
  // 1970 年正月初一是公历 2 月 6 日。
  let offset = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1970, 1, 6)) / dayMs);
  if (offset < 0) return null;
  for (let i = 0; i < lunarTable.length; i++) {
    const info = lunarTable[i];
    const leap = info & 15;
    for (let m = 1; m <= 12; m++)
      for (const extra of m === leap ? [false, true] : [false]) {
        const size = (extra ? info & 0x10000 : info & (0x10000 >> m)) ? 30 : 29;
        if (offset < size) {
          const n = offset + 1;
          const day = n === 10 ? '初十' : n === 20 ? '二十' : n === 30 ? '三十' : ['初', '十', '廿'][Math.floor(n / 10)] + digits[n % 10];
          const year = 1970 + i;
          return { year: '甲乙丙丁戊己庚辛壬癸'[(year - 4) % 10] + '子丑寅卯辰巳午未申酉戌亥'[(year - 4) % 12], m, n, leap: extra, day, text: (extra ? '闰' : '') + months[m - 1] + '月' + day };
        }
        offset -= size;
      }
  }
  return null;
}
export const week = (d: Date) => '星期' + '日一二三四五六'[d.getDay()];
export function festival(d: Date) {
  const solar = ({ '1-1': '元旦', '2-14': '情人节', '3-8': '妇女节', '5-1': '劳动节', '6-1': '儿童节', '9-10': '教师节', '10-1': '国庆节', '12-24': '平安夜', '12-25': '圣诞节' } as Record<string, string>)[d.getMonth() + 1 + '-' + d.getDate()];
  const l = lunar(d);
  const next = lunar(shiftDay(d, 1));
  const old = l && ({ 正月初一: '春节', 正月十五: '元宵节', 五月初五: '端午节', 七月初七: '七夕', 八月十五: '中秋节', 九月初九: '重阳节' } as Record<string, string>)[l.text];
  return old || (next?.text === '正月初一' ? '除夕' : solar) || '';
}
export function upcoming(test: (d: Date) => boolean) {
  let d = today();
  for (let i = 0; i < 400; i++, d = shiftDay(d, 1)) if (test(d)) return d;
  return today();
}
// 落款日期。竖排时数字全部写成汉字，和信纸的读法一致。
export function stampText({ date, time, dateStyle, look }: Pick<Card, 'date' | 'time' | 'dateStyle' | 'look'>) {
  if (dateStyle === 'none') return [];
  const d = parseDay(date);
  const l = lunar(d);
  const vertical = look.layout === 'vertical';
  const solar = vertical
    ? [...String(d.getFullYear())].map((c) => digits[+c]).join('') + '年' + small(d.getMonth() + 1) + '月' + small(d.getDate()) + '日'
    : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
  const old = l ? l.year + '年' + l.text : solar;
  const [h, m] = (time || '').split(':').map(Number);
  const clock = !time ? '' : vertical ? small(h) + '时' + (m ? small(m) + '分' : '') : ' ' + time;
  if (dateStyle === 'lunar') return [old + clock];
  if (dateStyle === 'both') return [solar + clock, old];
  return [solar + clock];
}
