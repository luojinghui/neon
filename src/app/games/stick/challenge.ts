import { HERO_SKINS, STICK_THEMES, type StickThemeChoice, type HeroSkinId } from './themes';
import { columns } from './scenery';

import { readGameValue } from '../progress';
export type ScoreCard = {
  seed: number;
  score: number;
  bridges: number;
  perfect: number;
  coins: number;
  skin: HeroSkinId;
  place: StickThemeChoice;
  column: number;
  record: boolean;
};
export type Duel = { kind: 'local' | 'send' | 'reply'; other?: HeroSkinId; target?: ScoreCard };
export const places: StickThemeChoice[] = ['journey', ...STICK_THEMES.map(s => s.id)];
export function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
export function sequence(seed: number) {
  let v = seed;
  return () => (v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export const lastRoundKey = 'neon:stick-last-round';
function valid(d: ScoreCard) {
  return (
    !!d &&
    HERO_SKINS.some(h => h.id === d.skin) &&
    places.includes(d.place) &&
    [d.seed, d.score, d.bridges, d.perfect, d.coins, d.column].every(v => Number.isSafeInteger(v) && v >= 0) &&
    d.seed <= 4294967295 &&
    d.bridges <= 1000000 &&
    d.perfect <= d.bridges + 1 &&
    d.score <= (d.bridges + 1) * 6 &&
    d.column < columns.length
  );
}
export function lastRound(): ScoreCard | null {
  try {
    const saved = JSON.parse(readGameValue(lastRoundKey) || 'null');
    return valid(saved) ? saved : null;
  } catch {
    return null;
  }
}
// 链接中的成绩仅作本地追分目标，绝不写入个人存档或榜单。
export function invitation(search: string): ScoreCard | null {
  const code = new URLSearchParams(search).get('bridge') || '';
  if (!/^\d{1,10}(?:\.\d{1,7}){5}$/.test(code)) return null;
  const [seed, score, bridges, perfect, skin, place] = code.split('.').map(Number);
  const card = {
    seed,
    score,
    bridges,
    perfect,
    skin: HERO_SKINS[skin]?.id,
    place: places[place],
    coins: 0,
    column: 0,
    record: false
  };
  return valid(card) ? card : null;
}
export function challengeLink(d: ScoreCard) {
  const code = [
    d.seed,
    d.score,
    d.bridges,
    d.perfect,
    HERO_SKINS.findIndex(h => h.id === d.skin),
    places.indexOf(d.place)
  ].join('.');
  return new URL('/games/stick?bridge=' + code, location.origin).href;
}
