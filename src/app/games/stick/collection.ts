import { readGameValue, writeGameValue } from '../progress';
import { HERO_SKINS, STICK_THEMES, type StickThemeChoice, type HeroSkinId } from './themes';
import { trailLock, trails, type Journey, type Trail } from './journey';
import { columns } from './scenery';
import { places } from './challenge';
export type Outfit = { skin: HeroSkinId; trail: Trail; place: StickThemeChoice; column: number };
export const tabs = ['角色', '足迹', '场景', '柱子'];
export const traceIds = Object.keys(trails) as Trail[];
export const labels = [
  HERO_SKINS.map(h => h.name),
  Object.values(trails),
  ['旅途', ...STICK_THEMES.map(s => s.name)],
  columns
];
export function selection(o: Outfit) {
  return [HERO_SKINS.findIndex(h => h.id === o.skin), traceIds.indexOf(o.trail), places.indexOf(o.place), o.column];
}
export function pick(o: Outfit, tab: number, i: number): Outfit {
  if (!labels[tab]?.[i]) return o;
  switch (tab) {
    case 0:
      return { ...o, skin: HERO_SKINS[i].id };
    case 1:
      return { ...o, trail: traceIds[i] };
    case 2:
      return { ...o, place: places[i] };
    default:
      return { ...o, column: i };
  }
}
const sceneCosts: Partial<Record<StickThemeChoice, number>> = { lotus: 12, lantern: 30 };
export function sceneReward(before: number, total: number) {
  return STICK_THEMES.find(s => {
    const cost = sceneCosts[s.id];
    return cost !== undefined && before < cost && total >= cost;
  });
}
export function lock(tab: number, i: number, coins: number, progress: Journey) {
  if (tab === 0) {
    const need = (HERO_SKINS[i].unlockAt ?? 0) - coins;
    return need > 0 ? '还差 ' + need + ' 星币' : '';
  }
  if (tab === 1) return trailLock(traceIds[i], progress);
  // 旅途可沿途体验所有场景，固定场景与同款柱子一起解锁。
  const need = sceneCosts[places[i]] ?? 0;
  return progress.total < need ? '再点亮 ' + (need - progress.total) + ' 颗星' : '';
}
export function readOutfit(coins: number, progress: Journey) {
  const theme = readGameValue('neon:stick-theme');
  const skin = readGameValue('neon:stick-skin'),
    trail = readGameValue('neon:stick-trail');
  const chosen = [
    HERO_SKINS.findIndex(h => h.id === skin),
    traceIds.findIndex(id => id === trail),
    theme === 'sunset' && !Number(readGameValue('neon:stick-theme-picked')) ? 0 : places.findIndex(id => id === theme),
    Number(readGameValue('neon:stick-column'))
  ];
  let o: Outfit = { skin: 'wanderer', trail: 'none', place: 'journey', column: 0 };
  chosen.forEach((i, tab) => {
    if (labels[tab][i] && !lock(tab, i, coins, progress)) o = pick(o, tab, i);
  });
  return o;
}
export function saveOutfit(o: Outfit) {
  writeGameValue('neon:stick-skin', o.skin);
  writeGameValue('neon:stick-trail', o.trail);
  writeGameValue('neon:stick-theme', o.place);
  writeGameValue('neon:stick-theme-picked', '1');
  writeGameValue('neon:stick-column', String(o.column));
}
