import { random, shore, terrain } from '../../landscape';
import type { BaseKey, Framing } from '../choice';
import { mix, rgba, ridge, shape, skyline, studio, tones, type Scene, type Tone } from '../kit';
import type { BackdropPhoto } from '../photo';
import type { View } from '..';

/** 照片铺在远景的位置，压成夜色；下面接一层低矮的轮廓和水面。 */
export const photoScene = (photo: BackdropPhoto, { x, y, zoom, light, base }: Framing): Scene => (s, width, height, scale) => {
  const { w, h, H } = s, { image, level } = photo;
  const c = s.plane(0.5);
  // 有轮廓时照片铺到地平线，下面交给山影、灯火和水面；没有轮廓时铺满全屏。
  const top = base === 'none' ? h : H + 2;
  const fit = Math.max(w / image.width, top / image.height) * zoom;
  const iw = image.width * fit, ih = image.height * fit;
  c.fillStyle = '#04060f';
  c.fillRect(0, 0, w, h);
  c.save();
  c.beginPath();
  c.rect(0, 0, w, top);
  c.clip();
  c.drawImage(image, (w - iw) * x, (top - ih) * y, iw, ih);
  // 染成夜色：文字区压到固定亮度以下，靠近地平线逐渐放亮，保留照片的层次。
  c.globalCompositeOperation = 'multiply';
  const night = (target: number) => {
    const v = Math.min(1, target / Math.max(0.05, level));
    return `rgb(${[0.56, 0.62, 1].map((n) => Math.round(255 * Math.min(1, v * n))).join(',')})`;
  };
  const dim = 0.2 + light * 0.185, shade = c.createLinearGradient(0, 0, 0, H);
  [[0, 0.72], [0.35, 0.9], [0.66, 1], [0.84, 1.7], [1, 2.3]].forEach(([at, gain]) => shade.addColorStop(at, night(dim * gain)));
  c.fillStyle = shade;
  c.fillRect(0, 0, w, top);
  c.restore();
  s.petals = true;
  // 画窗对准照片本身，下沿只带一点水面。
  const focus = { x: width / 2, y: height * (base === 'none' ? 0.8 : shore + 0.03), tall: height * 0.6, wide: width };
  const front = { ...s.done(), focus };
  if (base === 'none') return { ...front, pool: 0.5 };
  const below = ground(photo, base, width, height, scale);
  return {
    ...front,
    back(c, x, y, mood) {
      front.back(c, x, y, mood);
      below.back(c, x, y, mood);
    },
    mirror: 0.95
  };
};

// 轮廓只跟照片颜色和画布尺寸有关，拖动取景、调亮度时直接复用。
const grounds = new WeakMap<BackdropPhoto, { key: string; view: View }>();
function ground(photo: BackdropPhoto, base: Exclude<BaseKey, 'none'>, width: number, height: number, scale: number) {
  const key = [base, width, height, scale].join();
  let entry = grounds.get(photo);
  if (entry?.key !== key) {
    entry = { key, view: paintGround(photo.mean, base, width, height, scale) };
    grounds.set(photo, entry);
  }
  return entry.view;
}
function paintGround(mean: string, base: Exclude<BaseKey, 'none'>, width: number, height: number, scale: number) {
  // 轮廓的颜色取自照片的平均色，和画面融在一起。
  const hue = mix(mix(mean, '#4a5ca8', 0.45), '#0a0e24', 0.42);
  const tone: Tone = {
    ...tones.night,
    hills: [0.12, 0.34, 0.54, 0.72, 0.85].map((v) => mix(hue, '#050816', v)),
    water: [mix(hue, '#0a1024', 0.35), mix(hue, '#080c1e', 0.68), '#050816'],
    lit: mix(hue, '#ffffff', 0.35)
  };
  const s = studio(width, height, scale, tone);
  const { w, h, H, k, bottom } = s;
  const c = s.plane(0.5, { top: H - k * 0.2, bottom: H + 2 });
  const haze = c.createLinearGradient(0, H - k * 0.2, 0, H);
  haze.addColorStop(0, rgba(tone.hills[0], 0));
  haze.addColorStop(1, rgba(tone.hills[0], 0.72));
  c.fillStyle = haze;
  c.fillRect(0, H - k * 0.2, w, k * 0.2 + 2);
  if (base === 'lake') {
    // 直接借用湖畔的山影、岸灯、长桥和水面，山影压低，不挡照片主体。
    const [, hills, shoreline] = terrain(width, height, scale, tone);
    s.image(hills, 0.62);
    s.image(shoreline);
  } else {
    const far = s.plane(0.68, { top: H - k * 0.3, bottom: H + 2 });
    const water = s.plane(1.1, { top: H - k * 0.3 });
    const rand = random(0.271);
    if (base === 'city') {
      skyline(far, s, { base: H, low: 0.03, high: 0.13, wide: 0.05, color: tone.hills[1], seed: 0.21, lights: 0.2, size: 1.2, frame: 0.4 });
      skyline(water, s, { base: H + 2, low: 0.02, high: 0.11, wide: 0.075, color: tone.hills[3], seed: 0.52, lights: 0.42, size: 1.6, frame: 0.55, edge: 0.04 });
    } else {
      ridge(far, s, { rise: 0.07, color: tone.hills[1], seed: 0.33, valley: 0.4 });
      for (let i = 0; i < 130; i++) {
        const x0 = (i / 130) * w + (rand() - 0.5) * 9, tall = k * (0.028 + 0.075 * rand() * (0.5 + Math.abs(i / 130 - 0.5)));
        for (let j = 0; j < 4; j++) shape(water, [[x0, H + 2 - tall * (1 - j * 0.2)], [x0 + tall * (0.1 + j * 0.05), H + 2 - tall * (0.62 - j * 0.2)], [x0 - tall * (0.1 + j * 0.05), H + 2 - tall * (0.62 - j * 0.2)]], tone.hills[4]);
      }
      water.fillStyle = tone.hills[4];
      water.fillRect(0, H - k * 0.008, w, k * 0.012);
    }
    const pond = water.createLinearGradient(0, H, 0, bottom);
    tone.water.forEach((color, i) => pond.addColorStop(i / 2, color));
    water.fillStyle = pond;
    water.fillRect(0, H + 1, w, h - H);
    for (let i = 0; i < w * 5; i++) {
      const v = rand() ** 1.8;
      water.fillStyle = base === 'city' && i % 3 === 0 ? `rgba(255,190,110,${rand() * 0.4 * (1 - v) ** 3})` : `rgba(180,190,240,${rand() * 0.13})`;
      water.fillRect(rand() * w, H + 1 + (h - H) * v, rand() * (3 + v * 28), 0.6 + v * 0.6);
    }
  }
  return s.done();
}
