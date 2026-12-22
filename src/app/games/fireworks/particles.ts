import { surface } from './landscape';

// A shared, fixed-resolution star field keeps particle sizes consistent from
// the editor thumbnail through full-screen playback and video capture.
const size = 720;
const span = 592;
const centre = size / 2;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
// Shared coordinates have 9 bits. Spread each star within its own cell, or
// the rounding shows up as a faint grid across smooth skin.
const cell = 1 / 511;
const settled = 1.5;
const release = 3.3;

function lightRamp(color: string) {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const shadow = [0.89, 0.72, 0.79];
  const white = [255, 246, 229];
  const bytes = new Uint8ClampedArray(1024 * 4);
  for (let i = 1; i < 1024; i++) {
    const light = i / 255;
    const heat = clamp((light - 0.46) * 0.47);
    for (let channel = 0; channel < 3; channel++) {
      const dark = rgb[channel] * shadow[channel];
      const body = dark + (rgb[channel] - dark) * clamp(light);
      bytes[i * 4 + channel] = body + (white[channel] - body) * heat;
    }
    bytes[i * 4 + 3] = (1 - Math.exp(-1.4 * light)) * 255;
  }
  return new Uint32Array(bytes.buffer);
}

// The portrait layer has no frame-rate-dependent LOD, shimmer or camera
// transform. Once every spark lands the exact same texture is reused until
// release, including on a pause, seek or change in background quality.
export function createPortraitPainter() {
  const plane = surface(size, size);
  const haze = surface(size / 5, size / 5);
  const image = plane.createImageData(size, size);
  const rgba = new Uint32Array(image.data.buffer);
  const energy = new Float32Array(rgba.length);
  let pigment = '';
  let ramp: Uint32Array;
  let held: Float32Array | undefined;
  // Rows touched by the previous raster, so an empty sky is never rescanned.
  let dirtyTop = 0, dirtyBottom = size;

  function raster(points: Float32Array, time: number) {
    energy.fill(0, dirtyTop * size, dirtyBottom * size);
    let top = size, bottom = 0;
    for (let j = 0; j < points.length; j += 5) {
      const light = points[j + 2], phase = points[j + 3], face = points[j + 4];
      const seed = (phase * 109.51) % 1;
      const wind = (phase * 517.19) % 1;
      const u = points[j] + (((phase * 3571.3) % 1) - 0.5) * cell;
      const v = points[j + 1] + (((phase * 7919.7) % 1) - 0.5) * cell;
      const age = time - 0.02 - 0.31 * seed - 0.06 * (v + 0.5);
      if (age <= 0) continue;
      const fly = clamp(age / (0.88 + 0.21 * phase));
      // Both the radial expansion and the curl reach zero velocity at rest.
      const burst = 1 - (1 - fly) ** 3;
      const trail = fly * (1 - fly) ** 2;
      const swirl = trail * (phase - 0.5) * 0.72;
      // Clothing and stray hairs scatter first. Face details hang a little
      // longer, then leave with the same smooth decay as the other sparks.
      const fall = Math.max(0, time - release - 0.45 * wind - 0.2 * face - 0.12 * (0.5 - v));
      const life = clamp(1 - fall / (0.68 + 0.32 * seed));
      if (life === 0) continue;
      const travel = fall * fall;
      const spread = burst + 0.12 * travel;
      const x = centre + span * (u * spread - v * swirl + trail * 0.36 * (seed - 0.5) + 0.16 * (wind - 0.39) * travel);
      const y = centre + span * (v * spread + u * swirl + trail * 0.36 * (wind - 0.5) + (0.045 + 0.11 * seed) * travel);
      if (x < 1 || y < 1 || x >= size - 2 || y >= size - 2) continue;
      const edge = clamp(Math.min(x, y, size - x, size - y) / 45);
      const power = light * burst ** 3 * life * life * (3 - 2 * life) * 575 * edge;

      // Distribute the point over four neighbouring pixels. Subpixel
      // trajectories remain continuous without individual canvas calls.
      const ix = Math.floor(x), iy = Math.floor(y);
      const dx = x - ix, dy = y - iy, k = iy * size + ix;
      if (iy < top) top = iy;
      if (iy > bottom) bottom = iy;
      const upper = power * (1 - dy), lower = power * dy;
      energy[k] += upper * (1 - dx);
      energy[k + 1] += upper * dx;
      energy[k + size] += lower * (1 - dx);
      energy[k + size + 1] += lower * dx;
      // A few fixed warm highlights give hair and clothing a glint without
      // introducing another moving layer over the features.
      if (seed > 0.989 && light > 0.175 && iy > 5 && iy < size - 6 && ix > 3 && ix < size - 4) {
        const strength = power * (0.65 + wind);
        for (let d = -5; d <= 5; d++) {
          const beam = strength * (1 - Math.abs(d) / 6) ** 2;
          energy[k + d * size] += beam;
          if (Math.abs(d) <= 3) energy[k + d] += beam * 0.72;
        }
      }
    }
    // Leave room for the glints' five-pixel beams and the soft edge.
    top = Math.max(1, top - 7);
    bottom = Math.min(size - 1, bottom + 8);
    rgba.fill(0, dirtyTop * size, dirtyBottom * size);
    dirtyTop = Math.min(top, bottom);
    dirtyBottom = bottom;
    for (let i = dirtyTop * size; i < bottom * size; i++) {
      const value = energy[i] + 0.182 * (energy[i - 1] + energy[i + 1] + energy[i - size] + energy[i + size]);
      // The first step of the ramp is transparent, and the plane is clear.
      if (value >= 1) rgba[i] = ramp[Math.min(1023, Math.floor(value))];
    }
    plane.putImageData(image, 0, 0);
    haze.clearRect(0, 0, size / 5, size / 5);
    haze.drawImage(plane.canvas, 0, 0, size / 5, size / 5);
    plane.save();
    plane.globalCompositeOperation = 'lighter';
    plane.globalAlpha = 0.31;
    plane.drawImage(haze.canvas, 0, 0, size, size);
    plane.restore();
  }

  return (ctx: CanvasRenderingContext2D, points: Float32Array, time: number, width: number, color: string) => {
    if (!points.length || time <= 0 || time >= 5.1) return;
    if (color !== pigment) {
      pigment = color;
      ramp = lightRamp(color);
      held = undefined;
    }
    const still = time >= settled && time <= release;
    if (!still || held !== points) {
      raster(points, time);
      held = still ? points : undefined;
    }
    const side = (width * size) / span;
    ctx.drawImage(plane.canvas, -side / 2, -side / 2, side, side);
  };
}
