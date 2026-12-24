import { landscape } from '../landscape';
import type { Backdrop, PlaceKey } from './choice';
import type { BackdropPhoto } from './photo';
import type { StageMood } from '../stage/live';

type Pen = CanvasRenderingContext2D;
/** 每帧传给背景的状态：时钟、烟花配色，以及引擎当前的画质档位 0–2。 */
export type Mood = { clock: number; color: string; detail: number; stage?: StageMood };
type Layers = (c: Pen, x: number, y: number, mood: Mood) => void;
/** back 画在烟花后面，front 盖在前面；mirror、pool 控制倒影和地面光，shade 是落款背后的暗底。 */
export type View = {
  back: Layers; front?: Layers; mirror: number; pool: number; shade: number;
  /** 卡片画窗对准的地方：中心 x、主体下沿 y，以及取景的高和宽，单位为画布像素。before 是看烟花之前的取景，两边都要入画。 */
  focus?: { x: number; y: number; tall: number; wide?: number; before?: { x: number; tall: number; wide: number } };
  petals?: boolean;
};
export type Painter = (width: number, height: number, scale: number) => View;

/** 湖畔 · 余晖：上线前的作品和默认画面，随引擎一起加载。 */
export const lakeside: Painter = (width, height, scale) => ({ back: landscape(width, height, scale), mirror: 1, pool: 1, shade: 0 });

const scenes: Record<PlaceKey, () => Promise<{ default: import('./kit').Scene }>> = {
  lake: () => import('./scenes/lake'),
  rooftop: () => import('./scenes/rooftop'),
  beach: () => import('./scenes/beach'),
  park: () => import('./scenes/park'),
  stage: () => import('./scenes/stage'),
  snow: () => import('./scenes/snow'),
  moon: () => import('./scenes/moon'),
  pixel: () => import('./scenes/pixel'),
  christmas: () => import('./scenes/christmas')
};

/** alive 为 true 时加载会动的版本，只用于新编排的作品。 */
export async function loadBackdrop(backdrop?: Backdrop, photo?: BackdropPhoto, alive = false): Promise<Painter> {
  if (alive) backdrop ??= { scene: 'lake', tone: 'dusk' };
  if (!backdrop || (!alive && backdrop.scene === 'lake' && backdrop.tone === 'dusk')) return lakeside;
  if (backdrop.scene === 'photo') {
    if (!photo) return lakeside;
    const [{ studio, tones }, { photoScene }] = await Promise.all([import('./kit'), import('./scenes/photo')]);
    const paint = photoScene(photo, backdrop.photo);
    return (width, height, scale) => paint(studio(width, height, scale, tones.night, alive), width, height, scale);
  }
  const [{ studio, tones }, { default: paint }] = await Promise.all([import('./kit'), scenes[backdrop.scene]()]);
  const tone = tones[backdrop.tone];
  return (width, height, scale) => paint(studio(width, height, scale, tone, alive), width, height, scale);
}
