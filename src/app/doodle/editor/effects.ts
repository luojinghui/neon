export type Adjustments = {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  grain: number;
  vignette: number;
  sharpen: number;
};

export const ZERO_ADJUSTMENTS: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  grain: 0,
  vignette: 0,
  sharpen: 0
};

function lightness(r: number, g: number, b: number) {
  return (77 * r + 150 * g + 29 * b + 128) >> 8;
}

function luminance(data: Uint8ClampedArray) {
  const values = new Uint8Array(data.length / 4);
  for (let p = 0, i = 0; p < data.length; p += 4, i++) values[i] = lightness(data[p], data[p + 1], data[p + 2]);
  return values;
}

// Four recursive sweeps diffuse the paint within regions. Use the original
// luminance for all four passes so strong contours stop diffusion both ways.
function wash(image: ImageData, guide: Uint8Array, watercolor: boolean) {
  const { data, width, height } = image;
  const pixels = data.slice();
  const scale = Math.max(width, height) / 800;
  const radius = Math.max(1, scale * (watercolor ? 6 : 4));
  const threshold = (watercolor ? 800 : 430) / Math.max(0.9, scale);
  const weights = Float32Array.from({ length: 256 }, (_, d) => Math.exp(-1 / radius - (d * d) / threshold));

  function sweep(dx: number, dy: number) {
    const stride = dy * width + dx;
    const step = dx || dy;
    const start = step > 0 ? stride : guide.length - 1 + stride;
    const rows = height - Math.abs(dy);
    const columns = width - Math.abs(dx);
    for (let y = 0, row = start; y < rows; y++, row += width * step) {
      for (let x = 0, i = row; x < columns; x++, i += step) {
        const k = weights[Math.abs(guide[i] - guide[i - stride])];
        const p = i * 4;
        const q = p - stride * 4;
        pixels[p] += k * (pixels[q] - pixels[p]);
        pixels[p + 1] += k * (pixels[q + 1] - pixels[p + 1]);
        pixels[p + 2] += k * (pixels[q + 2] - pixels[p + 2]);
      }
    }
  }

  sweep(1, 0);
  sweep(-1, 0);
  sweep(0, 1);
  sweep(0, -1);
  // Blend back a little of the original guide for fine strokes in hair and eyes.
  const lift = watercolor ? 0.65 : 0.4;
  for (let i = 0, p = 0; i < guide.length; i++, p += 4) {
    guide[i] = guide[i] * lift + lightness(pixels[p], pixels[p + 1], pixels[p + 2]) * (1 - lift);
  }
  return pixels;
}

// Smooth transitions between flat bands keep faces from looking posterized.
const CEL_TONES = Float32Array.from({ length: 256 }, (_, l) => l - 5.2 * Math.sin((l * Math.PI) / 18));
const POP_PALETTE = [
  [29, 31, 65],
  [196, 46, 114],
  [255, 104, 75],
  [255, 204, 56],
  [255, 247, 199]
];

function applyPreset(image: ImageData, style: string, amount: number) {
  const { data, width, height } = image;
  const scale = Math.max(width, height) / 800;
  const radius = Math.max(1, Math.round(2 * scale));
  const watercolor = style === 'watercolor';
  const painted = style === 'comic' || watercolor;
  const map = painted || style === 'sketch' || style === 'pop' ? luminance(data) : null;
  const pigment = painted && map ? wash(image, map, watercolor) : data;
  const period = Math.max(4, Math.round(scale * 8));
  // One pixel can be quite heavy on a thumbnail.
  const strokeOpacity = Math.min(1, 0.5 + scale);
  let seed = 77;

  for (let y = 0, p = 0; y < height; y++) {
    const up = y >= radius ? radius * width : 0;
    const down = y + radius < height ? radius * width : 0;
    for (let x = 0; x < width; x++, p += 4) {
      const i = p >> 2;
      const r = pigment[p];
      const g = pigment[p + 1];
      const b = pigment[p + 2];
      const l = lightness(r, g, b);
      let ink = 0;
      if (map) {
        const m = map[i];
        const left = x >= radius ? map[i - radius] : m;
        const right = x + radius < width ? map[i + radius] : m;
        const top = map[i - up];
        const bottom = map[i + down];
        // Bias the stroke towards the dark side of an edge.
        const shade = (left + right + top + bottom) * 0.25 - m;
        const slope = Math.abs(left - right) + Math.abs(top - bottom);
        ink = strokeOpacity * Math.min(1, Math.max(0, (shade + slope * 0.09 - 5) * 0.048));
      }
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const noise = seed / 2147483648;
      const mid = (l * (255 - l)) / 16256;
      const shadow = 1 - l / 255;
      let red: number;
      let green: number;
      let blue: number;
      switch (style) {
        case 'comic': {
          const tone = CEL_TONES[l] * 0.96 + 11 + 23 * mid;
          const saturation = 1.5 - Math.max(0, r - g) * 0.003;
          const color = 1 - ink * 0.94;
          red = 28 + (tone + (r - l) * saturation + 6 * mid - 28) * color;
          green = 21 + (tone + (g - l) * saturation - 21 + mid * 5) * color;
          blue = 43 + (tone + (b - l) * saturation + 15 * shadow - 43) * color;
          break;
        }
        case 'watercolor': {
          const paper = 49 + 0.8 * l + 9 * noise - ink * 65;
          red = paper + (r - l) * 1.16 + 6;
          green = paper + (g - l) * 1.12 + 2;
          blue = paper + (b - l) * 1.16 - 5 + shadow * 21;
          break;
        }
        case 'sketch': {
          const hatch = (x + y * 2) % period < period * 0.3 ? 42 : 0;
          const pencil = 249 - (90 + hatch) * shadow * shadow - ink * 142 + noise * (3 + shadow * 22);
          red = pencil + 3;
          green = pencil + 1;
          blue = pencil - 4;
          break;
        }
        case 'pop': {
          const dx = (x % period) / period - 0.5;
          const dy = (y % period) / period - 0.5;
          const dots = dx * dx + dy * dy < shadow * 0.15 ? 52 : 0;
          const color = POP_PALETTE[Math.max(0, Math.min(4, Math.floor((l - dots - 150 * ink) / 51)))];
          red = color[0];
          green = color[1];
          blue = color[2];
          break;
        }
        case 'film': {
          const base = 19 + l * 0.84 + noise * 8;
          red = base + (r - l) * 0.94 + mid * 16;
          green = base + (g - l) * 0.88 + 7;
          blue = base + (b - l) * 0.72 + 13 * shadow - 19 * mid;
          break;
        }
        case 'sunset':
          red = r * 1.06 + 32 * mid + 10;
          green = g * 0.91 + 17 * mid;
          blue = b * 0.85 + 35 * shadow - 18 * mid;
          break;
        case 'bw':
          red = green = blue = (l - 124) * 1.22 + 124;
          break;
        case 'cream': {
          const base = 24 + l * 0.86 + 8 * mid;
          red = base + (r - l) * 0.86 + 6;
          green = base + (g - l) * 0.84 + 3;
          blue = base + (b - l) * 0.78 - 4;
          break;
        }
        case 'sakura': {
          const base = 14 + l * 0.92 + 6 * mid;
          red = base + (r - l) + 10 * mid + 4;
          green = base + (g - l) * 0.9 - 6 * mid;
          blue = base + (b - l) * 0.95 + 7 * mid + 3;
          break;
        }
        case 'forest': {
          const base = 10 + l * 0.92;
          red = base + (r - l) * 0.82 - 6 * mid;
          green = base + (g - l) * 0.9 + 7 * mid + 2;
          blue = base + (b - l) * 0.78 + 10 * shadow - 2;
          break;
        }
        case 'hongkong': {
          const base = (l - 128) * 1.12 + 122;
          red = base + (r - l) * 1.22 + 10 * mid;
          green = base + (g - l) * 1.02 + 6 * shadow;
          blue = base + (b - l) * 0.9 - 10 * mid + 10 * shadow;
          break;
        }
        case 'latte': {
          const base = 12 + l * 0.9;
          red = base + (r - l) * 0.7 + 12 * mid + 2;
          green = base + (g - l) * 0.66 + 2 * mid;
          blue = base + (b - l) * 0.55 - 14 * mid;
          break;
        }
        case 'cyber': {
          const base = (l - 128) * 1.08 + 122;
          red = base + (r - l) * 1.2 + 34 * mid * (1 - shadow) - 14 * shadow;
          green = base + (g - l) - 18 * mid;
          blue = base + (b - l) * 1.25 + 34 * mid * shadow + 14 * shadow;
          break;
        }
        case 'cool':
          red = r * 0.98 + 3 + Math.max(0, r - b) * 0.1;
          green = g * 1.02 + 3 + 8 * mid;
          blue = b * 1.015 + 5 + 17 * mid;
          break;
        default:
          return;
      }
      data[p] += (red - data[p]) * amount;
      data[p + 1] += (green - data[p + 1]) * amount;
      data[p + 2] += (blue - data[p + 2]) * amount;
    }
  }
}

function adjust(image: ImageData, settings: Adjustments) {
  const { width, height, data } = image;
  const gain = 2 ** (settings.contrast / 100);
  const offset = 128 * (1 - gain) + settings.brightness * 0.86;
  const saturation = 1 + settings.saturation / 100;
  const warmth = settings.warmth * 0.48;
  const sharpen = settings.sharpen / 50;
  const map = sharpen ? luminance(data) : null;
  let seed = 1213;
  for (let y = 0, p = 0; y < height; y++) {
    const dy = (2 * y + 1) / height - 1;
    for (let x = 0; x < width; x++, p += 4) {
      const i = p >> 2;
      const l = map ? map[i] : lightness(data[p], data[p + 1], data[p + 2]);
      let tone = l;
      if (map && x > 0 && x < width - 1 && y > 0 && y < height - 1) {
        const blur = (map[i - 1] + map[i + 1] + map[i - width] + map[i + width]) * 0.25;
        tone += (l - blur) * sharpen;
      }
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const grain = (seed / 2147483648) * settings.grain * 0.4;
      const dx = (2 * x + 1) / width - 1;
      const distance = dx * dx + dy * dy;
      const light = 1 - settings.vignette * 0.0024 * distance * distance;
      const base = ((tone - l * saturation) * gain + offset) * light + grain;
      const chroma = saturation * gain * light;
      data[p] = base + data[p] * chroma + warmth * light;
      data[p + 1] = base + data[p + 1] * chroma + warmth * 0.16 * light;
      data[p + 2] = base + data[p + 2] * chroma - warmth * light;
    }
  }
}

/** Process the entire canvas. Style intensity is independent of manual adjustments. */
export function applyEffects(ctx: CanvasRenderingContext2D, style: string, intensity: number, adjustments: Adjustments = ZERO_ADJUSTMENTS) {
  const { width, height } = ctx.canvas;
  const preset = style !== 'original' && intensity > 0;
  const manual = Object.values(adjustments).some(Boolean);
  if (!width || !height || (!preset && !manual)) return;
  const image = ctx.getImageData(0, 0, width, height);
  if (preset) applyPreset(image, style, Math.min(1, intensity / 100));
  if (manual) adjust(image, adjustments);
  ctx.putImageData(image, 0, 0);
}
