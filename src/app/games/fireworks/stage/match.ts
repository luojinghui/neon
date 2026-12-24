import { palettes } from '../card/palettes';
import type { Card, Look } from '../card/model';
import type { Show } from '../show';
import type { Figure } from './score';
import { mingle } from './tints';

/** 每种礼物对应一个主角花型：中段最先出现，齐放时再来一次。 */
export const motifs: Record<Look['gift'], Figure> = {
  kitten: 'cat',
  gacha: 'star',
  pack: 'spark',
  handheld: 'pixel',
  boba: 'boba',
  box: 'bow',
  calendar: 'moon',
  packet: 'coin',
  cake: 'cake',
  envelope: 'letter',
  matchbox: 'flame',
  pouch: 'bell',
  bouquet: 'tulip'
};
export function cardTints(key: Look['palette']) {
  const [, , , bg3, accent, foil, , , , extra] = palettes[key];
  return mingle(accent, extra.flag2 ?? bg3, foil);
}

/** 播放时把卡片带进夜空：主角花型、收件人名字和配色。这些都在同一条链接里，不重复保存。 */
export function castShow(show: Show, card?: Pick<Card, 'look' | 'to'>): Show {
  if (show.version !== 2 || !card) return show;
  return { ...show, cast: { motif: motifs[card.look.gift], name: card.to.trim(), set: cardTints(card.look.palette) } };
}
/** 没有动过颜色时烟花跟随卡片，否则用选定的颜色。 */
export const mainColor = (show: Show) => (show.match && show.cast ? show.cast.set[0] : show.color);
