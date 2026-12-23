import type { Dates } from './dates';
import * as fresh from './fresh';
import type { Look } from './model';
import * as props from './props';
import * as scenery from './scenery';
import { palettes, paint } from './palettes';

/** 随机搭配的范围：年轻款只取 fresh 与 any，经典款只取 classic 与 any。 */
type Era = 'fresh' | 'classic' | 'any';
type Part = { name: string; era: Era };
type Gift = Part & {
  draw: (card: Dates) => string;
  hint: string;
  /** 最顺手的拆开方向。 */
  axis: [number, number];
  /** 拆封动画时长与迸出彩屑的时刻，毫秒。 */
  open: number;
  spark: number;
  /** 分前后两层，卡片从中间抽出。 */
  layered?: boolean;
  /** 底边离画面中心的距离；布景没有台面时在脚下补一个圆形展台。 */
  stands?: number;
};
/** surface 是提示文字与按钮压着的颜色，用来保证对比度；floor 表示布景自带台面。 */
type Scene = Part & { surface: string; floor?: boolean; draw: () => string };

export const gifts: Record<Look['gift'], Gift> = {
  kitten: { name: '猫猫箱', era: 'fresh', draw: fresh.kitten, hint: '摸摸猫猫头', axis: [0, -1], open: 2600, spark: 900, layered: true, stands: 194 },
  gacha: { name: '扭蛋机', era: 'fresh', draw: fresh.gacha, hint: '转一下，看看运气', axis: [1, 0], open: 2900, spark: 1650, stands: 192 },
  pack: { name: '卡包', era: 'fresh', draw: fresh.pack, hint: '撕开卡包', axis: [1, 0], open: 2500, spark: 800, layered: true },
  handheld: { name: '掌机', era: 'fresh', draw: fresh.handheld, hint: '按下 A 键', axis: [0, 1], open: 2400, spark: 1100 },
  boba: { name: '奶茶', era: 'fresh', draw: fresh.boba, hint: '戳下吸管', axis: [0, 1], open: 2600, spark: 950, layered: true, stands: 190 },
  box: { name: '礼盒', era: 'any', draw: scenery.box, hint: '拉开丝带', axis: [0, 1], open: 2500, spark: 850, stands: 192 },
  calendar: { name: '日历', era: 'classic', draw: scenery.calendar, hint: '撕下这一页', axis: [0, 1], open: 2300, spark: 850 },
  packet: { name: '红包', era: 'classic', draw: scenery.packet, hint: '掀开封口', axis: [0, -1], open: 2500, spark: 850, layered: true },
  cake: { name: '蛋糕', era: 'any', draw: scenery.cake, hint: '许个愿，吹灭蜡烛', axis: [1, 0], open: 3000, spark: 1500, stands: 228 },
  envelope: { name: '信封', era: 'any', draw: scenery.envelope, hint: '揭开贴纸', axis: [0, -1], open: 2600, spark: 850, layered: true },
  matchbox: { name: '火柴盒', era: 'any', draw: props.matchbox, hint: '推开火柴盒', axis: [0, 1], open: 2400, spark: 900, layered: true },
  pouch: { name: '锦囊', era: 'classic', draw: props.pouch, hint: '解开绳结', axis: [0, 1], open: 2500, spark: 900, layered: true, stands: 170 },
  bouquet: { name: '花束', era: 'any', draw: props.bouquet, hint: '抽出卡片', axis: [0, -1], open: 2400, spark: 900, layered: true }
};
export const sets: Record<Look['set'], Scene> = {
  stickers: { name: '贴纸墙', era: 'fresh', surface: 'bg2', draw: fresh.scatterWall },
  checker: { name: '棋盘格', era: 'fresh', surface: 'ground1', floor: true, draw: fresh.checkers },
  pixel: { name: '像素天', era: 'fresh', surface: 'ground2', floor: true, draw: fresh.pixelLand },
  live: { name: '演出现场', era: 'fresh', surface: 'crowd', draw: fresh.liveStage },
  desktop: { name: '千禧桌面', era: 'fresh', surface: 'bg2', draw: fresh.desktop },
  lunar: { name: '月球', era: 'fresh', surface: 'ground1', floor: true, draw: fresh.moonland },
  snow: { name: '雪松', era: 'any', surface: 'ground1', floor: true, draw: () => `<div class="ground">${scenery.hills()}</div><div class="prop pine-a">${scenery.pine(170, 300, 4, 11, true)}</div><div class="prop pine-b">${scenery.pine(150, 240, 4, 23)}</div><div class="prop pine-c">${scenery.pine(180, 330, 5, 37, true)}</div>` },
  sill: { name: '晨窗', era: 'classic', surface: 'shelf', draw: () => `<div class="sunlight"><i></i><i></i><i></i><i></i></div><div class="shelf"></div><div class="prop fruit">${scenery.persimmon()}</div>` },
  lanterns: { name: '灯梅', era: 'classic', surface: 'wave1', draw: () => `<div class="ground waves">${scenery.waves()}</div><div class="prop plum">${scenery.plum(300, 220, 5)}</div><div class="prop lantern-a">${scenery.lantern()}</div><div class="prop lantern-b">${scenery.lantern()}</div>` },
  party: { name: '彩旗', era: 'any', surface: 'ground2', floor: true, draw: () => `<div class="ground cloth">${scenery.cloth()}</div><div class="prop bunting">${scenery.bunting()}</div>` },
  leaves: { name: '枝叶', era: 'classic', surface: 'bg2', draw: () => `<div class="prop leaf-a">${scenery.leaves(260, 240, 9, 3)}</div><div class="prop leaf-b">${scenery.leaves(260, 240, 9, 19)}</div>` },
  moon: { name: '圆月', era: 'classic', surface: 'cloud1', draw: props.moonrise },
  ridge: { name: '远山', era: 'classic', surface: 'bg3', draw: props.ridges },
  garden: { name: '花圃', era: 'any', surface: 'ground1', floor: true, draw: props.garden },
  stars: { name: '星串', era: 'any', surface: 'bg3', draw: props.starfall }
};
export const frames: Record<Look['frame'], Part & { draw: (card: Dates) => string }> = {
  booth: { name: '大头贴', era: 'fresh', draw: fresh.booth },
  heart: { name: '爱心', era: 'fresh', draw: fresh.heartTile },
  popup: { name: '弹窗', era: 'fresh', draw: fresh.popup },
  bubble: { name: '气泡', era: 'fresh', draw: fresh.bubble },
  disc: { name: '唱片', era: 'fresh', draw: fresh.disc },
  ticket: { name: '门票', era: 'fresh', draw: fresh.ticket },
  arch: { name: '窗格', era: 'classic', draw: () => scenery.arch() + `<div class="sprig">${scenery.sprig(290, 100, 9)}</div>` },
  sun: { name: '朝阳', era: 'classic', draw: scenery.rays },
  moongate: { name: '月洞', era: 'classic', draw: () => scenery.ring() + `<div class="plum-small">${scenery.plum(300, 220, 8)}</div>` },
  garland: { name: '花边', era: 'any', draw: scenery.garland },
  stamp: { name: '邮票', era: 'any', draw: (card) => scenery.stampFrame() + scenery.postmark(card) },
  polaroid: { name: '相纸', era: 'any', draw: props.polaroid },
  film: { name: '胶片', era: 'any', draw: props.film },
  lattice: { name: '花窗', era: 'classic', draw: props.lattice },
  curtain: { name: '幕布', era: 'any', draw: props.curtain },
  wreath: { name: '花环', era: 'classic', draw: props.wreath }
};
export const papers: Record<Look['paper'], Part & { draw?: () => string }> = {
  dots: { name: '波点', era: 'fresh' },
  doodle: { name: '涂鸦', era: 'fresh', draw: fresh.doodles },
  checks: { name: '棋盘边', era: 'fresh' },
  holo: { name: '镭射', era: 'fresh' },
  plain: { name: '素笺', era: 'any' },
  band: { name: '红头', era: 'classic' },
  gold: { name: '洒金', era: 'classic', draw: scenery.flecks },
  lines: { name: '信格', era: 'any' },
  grid: { name: '方格', era: 'any' },
  motif: { name: '暗纹', era: 'classic', draw: props.motifs },
  border: { name: '描边', era: 'classic', draw: props.corners },
  night: { name: '夜笺', era: 'any' }
};
const layouts: Record<Look['layout'], Part> = {
  left: { name: '书信', era: 'any' },
  center: { name: '居中', era: 'any' },
  vertical: { name: '竖排', era: 'classic' }
};
const airs: Record<Look['air'], Part> = {
  heart: { name: '爱心', era: 'fresh' },
  star: { name: '星星', era: 'fresh' },
  bubble: { name: '泡泡', era: 'fresh' },
  pixel: { name: '像素', era: 'fresh' },
  none: { name: '无', era: 'any' },
  snow: { name: '落雪', era: 'any' },
  petal: { name: '花瓣', era: 'any' },
  dust: { name: '微光', era: 'any' },
  foil: { name: '金箔', era: 'classic' },
  leaf: { name: '落叶', era: 'classic' }
};
const types: Record<Look['type'], Part> = {
  pop: { name: '贴纸字', era: 'fresh' },
  round: { name: '圆体', era: 'fresh' },
  hand: { name: '手写', era: 'fresh' },
  classic: { name: '宋楷', era: 'classic' }
};
// 灰调配色混进年轻款随机会显旧，只在经典款与全部混搭中抽取。
const vivid = new Set(['strawberry', 'dopamine', 'bubblegum', 'icy', 'klein', 'acid', 'neon', 'blueberry', 'peach', 'taro', 'soda', 'chocomint', 'tomato']);
const tones = Object.fromEntries(Object.entries(palettes).map(([key, [name]]) => [key, { name, era: vivid.has(key) ? 'fresh' : 'classic' }])) as Record<Look['palette'], Part>;

export const catalog: Record<keyof Look, { name: string; options: Record<string, Part> }> = {
  gift: { name: '礼物', options: gifts },
  set: { name: '布景', options: sets },
  frame: { name: '画窗', options: frames },
  paper: { name: '信纸', options: papers },
  layout: { name: '排版', options: layouts },
  air: { name: '飘落', options: airs },
  palette: { name: '配色', options: tones },
  type: { name: '字体', options: types }
};
export const pools = { fresh: '年轻款', classic: '经典款', all: '全部混搭' };

/** 换掉所有未锁定的部件，每一项都与当前不同。 */
export function shuffle(look: Look, locked: ReadonlySet<keyof Look>, pool: keyof typeof pools) {
  const next: Record<string, string> = { ...look };
  for (const [part, { options }] of Object.entries(catalog)) {
    if (locked.has(part as keyof Look)) continue;
    const keys = Object.keys(options).filter((key) => key !== next[part] && (pool === 'all' || [pool, 'any'].includes(options[key].era)));
    if (keys.length) next[part] = keys[Math.floor(Math.random() * keys.length)];
  }
  return next as Look;
}

let serial = 0;
// 同一素材会同时出现在舞台和缩略图里，渐变与裁切的 id 必须各自独立。
function unique(html: string) {
  const mark = '-' + ++serial;
  return html.replace(/ id="([\w-]+)"/g, ` id="$1${mark}"`).replace(/url\(#([\w-]+)\)/g, `url(#$1${mark})`);
}
export const lookClass = (l: Look) => `g-${l.gift} s-${l.set} f-${l.frame} p-${l.paper} l-${l.layout} t-${l.type}`;
export const lookColors = (l: Look) => paint(l.palette, sets[l.set].surface, l.paper);
export function backdropHtml({ gift, set }: Look) {
  const { stands } = gifts[gift];
  const plinth = stands && !sets[set].floor ? `<div class="plinth" style="--stands: calc(var(--u) * ${stands})"><i></i></div>` : '';
  return unique(sets[set].draw() + plinth);
}
export const setHtml = (key: Look['set']) => unique(sets[key].draw());
export function giftHtml(key: Look['gift'], dates: Dates) {
  const { draw, layered } = gifts[key];
  if (!layered) return unique(draw(dates));
  const layer = (attributes: string) => unique(draw(dates)).replace('class="gift ', attributes);
  return layer('aria-hidden="true" class="gift under ') + layer('class="gift layered ');
}
export const frameHtml = (key: Look['frame'], dates: Dates) => unique(frames[key].draw(dates));
export const paperHtml = (key: Look['paper']) => unique(papers[key].draw?.() ?? '');
