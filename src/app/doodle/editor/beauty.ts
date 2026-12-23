/** `slim`, `lip` and `shade` need face landmarks and are handled in makeup.ts. */
export type Beauty = { smooth: number; whiten: number; blush: number; glow: number; slim: number; lip: number; shade: string };

// One luminance plane per blur. Symmetric exponential sweeps keep the work per
// pixel constant even when the blur radius increases for a full-size export.
function diffuse({ data, width, height }: ImageData, radius: number) {
  const light = new Uint8ClampedArray(width * height);
  const decay = Math.exp(-1 / radius);
  for (let i = 0; i < light.length; i++) {
    const p = i * 4;
    light[i] = (77 * data[p] + 150 * data[p + 1] + 29 * data[p + 2] + 128) >> 8;
  }
  for (let row = 0; row < light.length; row += width) {
    const end = row + width - 1;
    let value = light[row];
    for (let i = row + 1; i <= end; i++) light[i] = value = light[i] + decay * (value - light[i]);
    value = light[end];
    for (let i = end - 1; i >= row; i--) light[i] = value = light[i] + decay * (value - light[i]);
  }
  const columns = new Float32Array(width);
  columns.set(light.subarray(0, width));
  for (let i = width; i < light.length;) {
    for (let x = 0; x < width; x++, i++) light[i] = columns[x] = light[i] + decay * (columns[x] - light[i]);
  }
  columns.set(light.subarray(light.length - width));
  for (let i = light.length - width - 1; i >= 0;) {
    for (let x = width - 1; x >= 0; x--, i--) light[i] = columns[x] = light[i] + decay * (columns[x] - light[i]);
  }
  return light;
}

// Soft colour mask, not face detection. Fade out near neutrals, highly
// saturated colours and deep shadows to keep the eyes, lips and hair intact.
function skinWeight(r: number, g: number, b: number) {
  if (r <= g || r <= b || r < 35) return 0;
  const warmth = r - b;
  return Math.max(
    0,
    Math.min(1, (r - 35) / 34, (r - g) / 12, warmth / 18, (g - b + 18) / 19, (r - g - (g - b) * 0.55 + 8) / 16, (0.74 * r - warmth) / 32)
  );
}

/** Sliders use 0–100. Apply to the clean photo before artistic colour grading. */
export function applyBeauty(ctx: CanvasRenderingContext2D, settings: Beauty): void {
  const { width, height } = ctx.canvas;
  const { smooth, whiten, blush, glow } = settings;
  const retouch = smooth || whiten || blush;
  if (!width || !height || (!retouch && !glow)) return;
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  const scale = Math.max(0.3, Math.max(width, height) / 800);
  const detail = smooth ? diffuse(image, 2.6 * scale) : null;
  const bloom = glow ? diffuse(image, 14 * scale) : null;
  for (let p = 0, i = 0; p < data.length; p += 4, i++) {
    if (!data[p + 3]) continue;
    let r = data[p],
      g = data[p + 1],
      b = data[p + 2];
    const skin = retouch ? skinWeight(r, g, b) : 0;
    if (!skin && !bloom) continue;
    const luma = (77 * r + 150 * g + 29 * b + 128) >> 8;
    if (skin) {
      // Suppress small texture variations while preserving strong contours.
      const delta = detail ? detail[i] - luma : 0;
      const lift = (delta * skin * smooth * 0.009) / (1 + (delta * delta) / 400);
      const light = skin * whiten * 0.0026 * (1 - Math.abs(luma - 150) / 170);
      const pink = skin * blush * 0.01;
      r += lift + light * (255 - r) + pink * (255 - r) * 0.19;
      g += lift + light * (255 - g) - pink * g * 0.05;
      b += lift + light * (255 - b) + pink * (255 - b) * 0.05;
    }
    if (bloom) {
      const haze = glow * 0.0016 * (bloom[i] - luma);
      const shine = glow * 0.0028 * (bloom[i] / 255);
      r += haze + shine * (255 - r);
      g += haze + shine * (255 - g);
      b += haze + shine * (255 - b);
    }
    data[p] = r;
    data[p + 1] = g;
    data[p + 2] = b;
  }
  ctx.putImageData(image, 0, 0);
}
