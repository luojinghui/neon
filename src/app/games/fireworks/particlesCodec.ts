// One point is exactly three bytes: 9 bits per axis, 5 for radiance and
// 1 for facial detail. Only these points leave the device when sharing.
export const PARTICLE_LIMIT = 24576;
const prefix = 'p1:';
const maxLight = 1.3;
const quantize = (n: number, steps: number) => Math.round(Math.min(1, Math.max(0, n)) * steps);

// The in-memory stride is [centered x, centered y, radiance, phase, facial detail].
export function encodeParticles(points: Float32Array): string {
  if (!points.length) return '';
  if (points.length % 5 || points.length > PARTICLE_LIMIT * 5) throw new RangeError('粒子数量异常');
  let bytes = '';
  for (let i = 0; i < points.length; i += 5) {
    const x = quantize(points[i] + 0.5, 511);
    const y = quantize(points[i + 1] + 0.5, 511);
    const light = quantize(points[i + 2] / maxLight, 31);
    const packed = (x << 15) | (y << 6) | (light << 1) | Number(points[i + 4] >= 0.5);
    bytes += String.fromCharCode(packed >>> 16, (packed >>> 8) & 255, packed & 255);
  }
  return prefix + btoa(bytes);
}

export function decodeParticles(value: string): Float32Array {
  const count = (value.length - prefix.length) / 4;
  if (!Number.isInteger(count) || count < 1 || count > PARTICLE_LIMIT || !/^p1:[A-Za-z0-9+/]+$/.test(value)) {
    return new Float32Array(0);
  }
  const bytes = atob(value.slice(prefix.length));
  const points = new Float32Array(count * 5);
  for (let i = 0, j = 0; i < bytes.length; i += 3, j += 5) {
    const packed = (bytes.charCodeAt(i) << 16) | (bytes.charCodeAt(i + 1) << 8) | bytes.charCodeAt(i + 2);
    points[j] = (packed >>> 15) / 511 - 0.5;
    points[j + 1] = ((packed >>> 6) & 511) / 511 - 0.5;
    points[j + 2] = (((packed >>> 1) & 31) * maxLight) / 31;
    // Stable per-position launch phase, even if nearby points are removed.
    const seed = Math.imul((packed >>> 6) + 1, 0x9e3779b1);
    points[j + 3] = (Math.imul(seed ^ (seed >>> 16), 0x85ebca77) >>> 0) / 4294967296;
    points[j + 4] = packed & 1;
  }
  return points;
}
