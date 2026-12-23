import { dateStyles, parts } from '@/lib/fireworksCard';
import { formatDay, lunar, today, upcoming } from './dates';
import type { Focus } from './photo';

export type Look = { [Part in keyof typeof parts]: (typeof parts)[Part][number] };
export type Card = {
  look: Look;
  to: string;
  title: string;
  body: string;
  from: string;
  date: string;
  time?: string;
  dateStyle: (typeof dateStyles)[number];
  /** Only for the calendar gift; follows the card date when absent. */
  calendar?: string;
  /** 画窗照片的取景；照片本身单独存放。 */
  photo?: Focus;
};
export type Occasion = keyof typeof occasions;
export const partKeys = Object.keys(parts) as (keyof Look)[];

/* 场合：默认文案说人话，不端着 */
const onDay = (m: number, d: number) => () => upcoming((day) => day.getMonth() + 1 === m && day.getDate() === d);
export const occasions = {
  christmas: { name: '圣诞', title: '圣诞快乐', body: '今年的愿望清单我偷看了，能实现的都在努力。奶茶我请，记得穿厚一点，老地方见。', day: onDay(12, 25) },
  newyear: { name: '元旦', title: '新年快乐', body: '旧的一年辛苦啦，没做完的先放一放。明年继续一起吃好吃的，做一些离谱但开心的事。', day: onDay(1, 1) },
  spring: { name: '春节', title: '好运到账', body: '祝你新的一年吃不胖、睡得饱，想去的地方都抢得到票，想见的人都有空。', day: () => upcoming((d) => lunar(d)?.text === '正月初一') },
  birthday: { name: '生日', title: '生日快乐', body: '恭喜解锁新的一岁！今天你说了算，蛋糕第一口归你，许的愿望全部有效。', day: today },
  friend: { name: '好朋友', title: '最佳搭子', body: '谢谢你接住我所有的废话，还有半夜发来的消息。说好了，以后也要一直一起玩。', day: today },
  crush: { name: '表白', title: '我喜欢你', body: '这句话在草稿箱里躺了很久。其实每次说顺路，都是特地绕过去找你的。', day: today },
  exam: { name: '考试', title: '逢考必过', body: '熬过的夜都算数，会的全对，蒙的也对。放心去考，我们在外面等你吃火锅。', day: today },
  graduate: { name: '毕业', title: '毕业快乐', body: '教室会换一批人，群不会散。以后各自去闯，累了就回来报个到，座位给你留着。', day: today },
  cheer: { name: '打气', title: '抱抱你', body: '今天已经很棒了。先喝口水，把肩膀放下来，剩下的事明天再说。我一直都在。', day: today },
  love: { name: '纪念日', title: '又一年啦', body: '和你在一起以后，平常的日子也有了可以纪念的理由。往后的四季，还想和你一起过。', day: today },
  thanks: { name: '感谢', title: '谢谢你', body: '那段有点难的日子，是你陪我撑过来的。一直没好意思说，今天认真讲一次。', day: today },
  moon: { name: '中秋', title: '中秋快乐', body: '今晚的月亮很圆，记得抬头看看。流心的那块月饼给你留着，等你回来吃。', day: () => upcoming((d) => lunar(d)?.text === '八月十五') },
  letter: { name: '日常', title: '在干嘛呢', body: '没什么大事，就是刚刚看到好看的晚霞，第一反应是想发给你。', day: today },
  reply: { name: '回赠', title: '收到啦', body: '你的烟花我看到了，卡片也好好收着。这一份换我送你，记得亲手拆开。', day: today }
};
export const moods = { cute: '可爱', cool: '潮酷', play: '游戏', classic: '经典' };
// 顺序：风格、名称、场合、礼物、布景、画窗、信纸、排版、飘落物、配色、字体。
type Suite = [
  mood: keyof typeof moods,
  name: string,
  occasion: Occasion,
  gift: Look['gift'],
  set: Look['set'],
  frame: Look['frame'],
  paper: Look['paper'],
  layout: Look['layout'],
  air: Look['air'],
  palette: Look['palette'],
  type: Look['type']
];
export const suites: Record<string, Suite> = {
  catmas: ['cute', '猫猫圣诞', 'christmas', 'kitten', 'snow', 'booth', 'checks', 'left', 'snow', 'strawberry', 'pop'],
  lucky: ['play', '好运扭蛋', 'birthday', 'gacha', 'checker', 'heart', 'dots', 'center', 'star', 'dopamine', 'pop'],
  save: ['play', '像素存档', 'exam', 'handheld', 'pixel', 'popup', 'grid', 'left', 'pixel', 'icy', 'pop'],
  encore: ['cool', '今晚现场', 'cheer', 'pack', 'live', 'ticket', 'night', 'center', 'star', 'neon', 'pop'],
  y2k: ['cool', '千禧弹窗', 'newyear', 'handheld', 'desktop', 'popup', 'holo', 'left', 'bubble', 'bubblegum', 'round'],
  draft: ['cute', '草稿箱', 'crush', 'envelope', 'stickers', 'bubble', 'dots', 'left', 'heart', 'peach', 'hand'],
  buddy: ['cute', '最佳搭子', 'friend', 'kitten', 'stickers', 'booth', 'doodle', 'left', 'heart', 'soda', 'hand'],
  rip: ['cool', '开卡时刻', 'friend', 'pack', 'desktop', 'heart', 'checks', 'center', 'star', 'klein', 'pop'],
  rich: ['play', '好运到账', 'spring', 'gacha', 'checker', 'ticket', 'checks', 'center', 'star', 'tomato', 'pop'],
  loop: ['cool', '单曲循环', 'love', 'matchbox', 'live', 'disc', 'plain', 'left', 'dust', 'taro', 'round'],
  acid: ['cool', '酸性派对', 'birthday', 'cake', 'desktop', 'disc', 'dots', 'center', 'bubble', 'acid', 'pop'],
  grad: ['cute', '散场合影', 'graduate', 'bouquet', 'garden', 'film', 'lines', 'left', 'petal', 'soda', 'hand'],
  tea: ['cute', '奶茶自由', 'letter', 'boba', 'checker', 'bubble', 'dots', 'left', 'bubble', 'taro', 'round'],
  landing: ['play', '猫猫登月', 'moon', 'kitten', 'lunar', 'polaroid', 'doodle', 'center', 'star', 'blueberry', 'pop'],
  minty: ['cute', '薄荷巧克力', 'cheer', 'box', 'stickers', 'heart', 'plain', 'center', 'bubble', 'chocomint', 'round'],
  radio: ['cool', '深夜电台', 'letter', 'envelope', 'stars', 'disc', 'night', 'left', 'star', 'neon', 'hand'],
  bloom: ['cute', '春日花束', 'love', 'bouquet', 'garden', 'polaroid', 'plain', 'center', 'petal', 'sakura', 'hand'],
  christmas: ['classic', '雪夜来信', 'christmas', 'box', 'snow', 'arch', 'plain', 'left', 'snow', 'pine', 'classic'],
  newyear: ['classic', '晨光日历', 'newyear', 'calendar', 'sill', 'sun', 'band', 'left', 'none', 'dawn', 'classic'],
  spring: ['classic', '朱门迎春', 'spring', 'packet', 'lanterns', 'moongate', 'gold', 'left', 'petal', 'cinnabar', 'classic'],
  moon: ['classic', '月下锦囊', 'moon', 'pouch', 'moon', 'moongate', 'night', 'vertical', 'foil', 'indigo', 'classic'],
  match: ['classic', '火柴与山', 'thanks', 'matchbox', 'ridge', 'polaroid', 'lines', 'left', 'none', 'persimmon', 'classic'],
  theatre: ['classic', '午夜剧场', 'birthday', 'box', 'stars', 'curtain', 'night', 'center', 'foil', 'ink', 'classic'],
  porcelain: ['classic', '青花小笺', 'spring', 'packet', 'lanterns', 'lattice', 'border', 'vertical', 'petal', 'porcelain', 'classic']
};

/** The first suggestion for each fireworks theme, until the sender picks a look. */
export const recommended = { birthday: 'lucky', newyear: 'y2k', anniversary: 'loop' };

export function suiteLook(key: string) {
  const [, , , gift, set, frame, paper, layout, air, palette, type] = suites[key];
  return { gift, set, frame, paper, layout, air, palette, type };
}
export const sameLook = (a: Look, b: Look) => partKeys.every((key) => a[key] === b[key]);
export function suiteName(look: Look) {
  const key = Object.keys(suites).find((name) => sameLook(suiteLook(name), look));
  return key ? suites[key][1] : '自由搭配';
}
/** 回赠：沿用收到的外观，收件人与落款对调，文字和日期换成自己的。 */
export function replyTo({ look, to, from, dateStyle }: Card) {
  return { look, edits: { to: from, from: to, dateStyle } };
}
/** Default words and day of an occasion. */
export function wording(key: Occasion) {
  const { title, body, day } = occasions[key];
  return { title, body, date: formatDay(day()) };
}
