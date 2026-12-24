import type { bases, places, tones } from '@/lib/fireworksBackdrop';
import type { Show } from '../show';

export type PlaceKey = (typeof places)[number];
export type ToneKey = (typeof tones)[number];
export type BaseKey = (typeof bases)[number];
export type SceneKey = PlaceKey | 'photo';
/** 照片的取景：x、y 是可移动范围内的位置，zoom 从 1 到 2.5，light 是亮度，base 是底部轮廓。 */
export type Framing = { x: number; y: number; zoom: number; light: number; base: BaseKey };
export type Backdrop = { scene: PlaceKey; tone: ToneKey } | { scene: 'photo'; photo: Framing };

export const sceneNames: Record<SceneKey, string> = {
  lake: '湖畔',
  rooftop: '天台',
  beach: '荧光海',
  park: '游乐园',
  stage: '演唱会',
  snow: '雪镇',
  moon: '月球',
  pixel: '像素城',
  christmas: '圣诞集市',
  photo: '我的照片'
};
export const toneNames: Record<ToneKey, string> = { dusk: '余晖', night: '深夜', aurora: '极光', candy: '粉紫' };
export const baseNames: Record<BaseKey, string> = { lake: '湖岸', city: '城市', woods: '树影', none: '无' };
export const defaultTones: Record<PlaceKey, ToneKey> = {
  lake: 'dusk',
  rooftop: 'candy',
  beach: 'night',
  park: 'candy',
  stage: 'night',
  snow: 'night',
  moon: 'night',
  pixel: 'candy',
  christmas: 'night'
};
export const newFraming: Framing = { x: 0.5, y: 0.5, zoom: 1, light: 0.45, base: 'lake' };
const themed = { birthday: 'park', anniversary: 'lake', newyear: 'snow' } as const;

/** 手动选过背景后保持不变，否则跟着烟花主题走。 */
export function followTheme(theme: NonNullable<Show['theme']>, current: Backdrop | undefined, picked: boolean): Backdrop | undefined {
  if (picked) return current;
  const scene = themed[theme];
  return { scene, tone: defaultTones[scene] };
}

/** 上线前的作品没有这个字段，显示湖畔 · 余晖。 */
export function describe(backdrop?: Backdrop) {
  if (backdrop?.scene === 'photo') return sceneNames.photo;
  return sceneNames[backdrop?.scene ?? 'lake'] + ' · ' + toneNames[backdrop?.tone ?? 'dusk'];
}
