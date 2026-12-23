import { applyEffects, ZERO_ADJUSTMENTS, type Adjustments } from './effects';
import { applyBeauty, type Beauty } from './beauty';
import { applyMakeup, shades, type Face } from './makeup';
import { DOODLE_TEMPLATES, DOODLE_THEMES, renderDoodlePoster } from '../poster';
import { stamps, type StampId } from './stamps';
import { inkLayer, type Stroke } from './ink';
import { buildField, toCanvas, warpPhoto, type Nudge, type Placement } from './warp';
import { DEFAULT_PORTRAIT, type PortraitSettings } from '../portrait/settings';

export const filters = [
  ['original', '原色'],
  ['cream', '奶油'],
  ['sakura', '樱花'],
  ['cool', '晴空'],
  ['forest', '森系'],
  ['film', '胶片'],
  ['hongkong', '港风'],
  ['latte', '拿铁'],
  ['sunset', '落日'],
  ['cyber', '霓虹'],
  ['bw', '黑白'],
  ['comic', '漫画'],
  ['sketch', '素描'],
  ['watercolor', '水彩'],
  ['pop', '波普']
] as const;
export const stickers = [
  ['sparkles', '闪光'],
  ['hearts', '爱心'],
  ['cat', '猫咪'],
  ['crown', '王冠'],
  ['bear', '小熊'],
  ['planet', '星球'],
  ['rabbit', '兔兔'],
  ['alien', '外星人'],
  ['fox', '狐狸'],
  ['panda', '熊猫'],
  ['unicorn', '独角兽']
] as const;
export const palettes = ['#ffffff', '#ffdf42', '#fc834a', '#ff9fb4', '#b9ecff', '#92edbf', '#272728'];
export const ratios = { 原始: 0, '3:4': 3 / 4, '1:1': 1, '9:16': 9 / 16, '4:3': 4 / 3, '16:9': 16 / 9 };
export type Point = { x: number; y: number };
export type Crop = Point & { zoom: number; angle: number; mirror: boolean; ratio: keyof typeof ratios };
export type Photo = {
  style: (typeof filters)[number][0];
  intensity: number;
  adjustments: Adjustments;
  beauty: Beauty;
  nudges: Nudge[];
  crop: Crop;
};
export type Edit = Photo & {
  doodle: StampId | null;
  strokes: Stroke[];
  portrait?: HTMLImageElement;
  portraitSettings?: PortraitSettings;
  card?: Pick<PortraitSettings, 'signature' | 'decoration' | 'mood' | 'caption'>;
  sticker: Point & { id: string; size: number; rotation: number };
  text: Point & { value: string; size: number; color: string };
  poster: number;
  theme: number;
  title: string;
};
export const clean: Edit = {
  style: 'original',
  intensity: 100,
  adjustments: ZERO_ADJUSTMENTS,
  beauty: { smooth: 0, whiten: 0, blush: 0, glow: 0, slim: 0, lip: 0, shade: shades[0][0] },
  nudges: [],
  crop: { zoom: 100, x: 0, y: 0, angle: 0, mirror: false, ratio: '原始' },
  doodle: null,
  strokes: [],
  sticker: { id: '', size: 22, x: 0.75, y: 0.28, rotation: 0 },
  text: { value: '', size: 8, color: palettes[0], x: 0.5, y: 0.81 },
  poster: -1,
  theme: 0,
  title: '不赶时间探险家'
};
export function stickerSrc(id: string) {
  return '/portrait-stickers/' + id + '.png';
}
export function surface(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}
export function getFrame(image: HTMLImageElement, crop: Crop) {
  const rotated = crop.angle % 180 !== 0;
  const w = rotated ? image.height : image.width,
    h = rotated ? image.width : image.height;
  const ratio = ratios[crop.ratio] || w / h;
  const zoom = crop.zoom / 100;
  const scaledW = Math.max(1, w / h / ratio) * zoom,
    scaledH = Math.max(1, (h / w) * ratio) * zoom;
  const limit = (n: number, size: number) => Math.max(-(size - 1) / 2, Math.min(n, (size - 1) / 2));
  return { ratio, x: limit(crop.x, scaledW), y: limit(crop.y, scaledH), scaledW, scaledH, rotated };
}

/** Match the transform used to draw the photo on a canvas of this size. */
export function placement(image: HTMLImageElement, crop: Crop, width: number, height: number): Placement {
  const { x, y, scaledW, scaledH, rotated } = getFrame(image, crop);
  const turn = (crop.angle * Math.PI) / 180;
  const flip = crop.mirror ? -1 : 1;
  return {
    x: (0.5 + x) * width,
    y: (0.5 + y) * height,
    dw: rotated ? scaledH * height : scaledW * width,
    dh: rotated ? scaledW * width : scaledH * height,
    a: flip * Math.cos(turn),
    b: -flip * Math.sin(turn),
    c: Math.sin(turn),
    d: Math.cos(turn)
  };
}

const fields = new WeakMap<Nudge[], ReturnType<typeof buildField>>();
function fieldOf(nudges: Nudge[], aspect: number) {
  if (!fields.has(nudges)) fields.set(nudges, buildField(nudges, aspect));
  return fields.get(nudges);
}

/** `faces` are landmarks normalized to the uncropped image. */
export function photoCanvas(image: HTMLImageElement, edit: Photo, edge: number, faces?: Face[]) {
  const { ratio } = getFrame(image, edit.crop);
  const c = surface(edge * Math.min(ratio, 1), edge * Math.min(1 / ratio, 1));
  const place = placement(image, edit.crop, c.width, c.height);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.translate(place.x, place.y);
  if (edit.crop.mirror) ctx.scale(-1, 1);
  ctx.rotate((edit.crop.angle * Math.PI) / 180);
  ctx.drawImage(image, -place.dw / 2, -place.dh / 2, place.dw, place.dh);
  ctx.restore();
  applyBeauty(ctx, edit.beauty);
  if (faces?.length && (edit.beauty.slim || edit.beauty.lip)) {
    applyMakeup(
      ctx,
      faces.map((face) => face.map((p) => toCanvas(p, place))),
      edit.beauty
    );
  }
  const field = edit.nudges.length ? fieldOf(edit.nudges, image.width / image.height) : null;
  if (field) warpPhoto(ctx, field, place);
  applyEffects(ctx, edit.style, edit.intensity, edit.adjustments);
  return c;
}

// Draw overlays independently so moving a sticker never reruns the filters.
export function composite(target: HTMLCanvasElement, photo: HTMLCanvasElement, edit: Edit, asset?: HTMLImageElement, showPoster = true, qrSource?: CanvasImageSource) {
  const { width: w, height: h } = photo;
  const { sticker, text } = edit;
  target.width = w;
  target.height = h;
  const ctx = target.getContext('2d')!;
  ctx.drawImage(photo, 0, 0);
  stamps.find(({ id }) => id === edit.doodle)?.draw(ctx);
  const unit = Math.min(w, h) / 100;
  if (asset && sticker.id) {
    const size = sticker.size * unit;
    ctx.save();
    ctx.translate(w * sticker.x, h * sticker.y);
    ctx.rotate((sticker.rotation * Math.PI) / 180);
    ctx.drawImage(asset, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  if (text.value) {
    ctx.save();
    ctx.font = 'bold ' + unit * text.size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = unit * 1.1;
    ctx.shadowOffsetY = unit * 0.35;
    ctx.fillStyle = text.color;
    ctx.fillText(text.value, text.x * w, text.y * h, 0.94 * w);
    ctx.restore();
  }
  if (edit.strokes.length) {
    const ink = surface(w, h);
    inkLayer(ink, edit.strokes);
    ctx.drawImage(ink, 0, 0);
    ink.width = 0;
  }
  if (showPoster && edit.poster !== -1) {
    const poster = renderDoodlePoster(target, w, h, {
      templateId: DOODLE_TEMPLATES[edit.poster].id,
      themeId: DOODLE_THEMES[edit.theme].id,
      title: edit.title.trim() || clean.title,
      portrait: edit.card ? { ...DEFAULT_PORTRAIT, ...edit.card } : undefined,
      qrSource
    });
    target.width = poster.width;
    target.height = poster.height;
    ctx.drawImage(poster, 0, 0);
    poster.width = 0;
  }
}

export function thumbnails(image: HTMLImageElement) {
  return filters.map(([style]) => photoCanvas(image, { ...clean, style, crop: { ...clean.crop, ratio: '1:1' } }, 216).toDataURL('image/jpeg', 0.92));
}

export function templates(photo: HTMLCanvasElement) {
  const thumb = surface(141, 188),
    ctx = thumb.getContext('2d')!;
  return DOODLE_TEMPLATES.map(({ id }) => {
    const canvas = renderDoodlePoster(photo, photo.width, photo.height, { templateId: id, themeId: DOODLE_THEMES[0].id, title: clean.title });
    ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    canvas.width = 0;
    return thumb.toDataURL('image/jpeg', 0.88);
  });
}

export function frameThumbnails(image: HTMLImageElement) {
  return stamps.map(({ draw }) => {
    const photo = photoCanvas(image, { ...clean, crop: { ...clean.crop, ratio: '3:4' } }, 224);
    draw(photo.getContext('2d')!);
    return photo.toDataURL('image/jpeg', 0.92);
  });
}
