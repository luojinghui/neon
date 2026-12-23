import type { Look } from './model';

// 手机一般没有圆体和手写体，由本站提供。两款字体均为 SIL OFL 1.1，可商用、可内嵌：
// 寒蝉全圆体 https://github.com/Warren2060/ChillRound ，小赖字体 https://github.com/lxgw/kose-font
// 字体按 unicode-range 切片，只下载卡片上用到的字；样式表也只在选用时加载。
const round = () => import('@chinese-fonts/hcqyt/dist/ChillRoundFRegular/result.css');
const loaders: Partial<Record<Look['type'], () => Promise<unknown>>> = {
  pop: round,
  round,
  hand: () => import('@chinese-fonts/xiaolai/dist/Xiaolai/result.css')
};

/** 加载失败时沿用系统字体。 */
export const loadFont = (type: Look['type']) => loaders[type]?.().catch(() => {});
