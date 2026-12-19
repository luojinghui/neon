import { surface, random } from './landscape';

export const tau = Math.PI * 2;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function ease(x: number) {
  const v = clamp(x);
  return v * v * (3 - 2 * v);
}

// The prototype's particle seeds are integers. The shared generator uses [0,1].
export const seeded = (seed: number) => random(seed / 0x7fffffff);

// These are emitted-light colors in the artwork, independent of UIKit.
// Use a shorter falloff for contour sparks to keep adjacent details distinct.
export function sprite(color: string, radius: 24 | 32, flare = false) {
  const ctx = surface(2 * radius, 2 * radius);
  ctx.translate(radius, radius);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  const compact = radius === 24;
  if (compact) {
    gradient.addColorStop(0, '#fffdfa');
    gradient.addColorStop(0.105, color + 'ff');
    gradient.addColorStop(0.24, color + 'aa');
    gradient.addColorStop(0.49, color + '35');
  } else {
    gradient.addColorStop(0, '#fffef6');
    gradient.addColorStop(0.09, '#fff7e5');
    gradient.addColorStop(0.18, color + 'd8');
    gradient.addColorStop(0.35, color + '55');
    gradient.addColorStop(0.68, color + '11');
  }
  gradient.addColorStop(1, color + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  if (flare) {
    ctx.fillStyle = compact ? '#fffaeee6' : '#fff8e5cf';
    const base = compact ? 2.6 : 2.8;
    const width = compact ? 0.65 : 0.7;
    const height = compact ? 4 : 5;
    if (!compact) ctx.rotate(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-base, 0);
      ctx.quadraticCurveTo(-width, -height, 0, i % 2 ? -radius : compact ? -16 : -22);
      ctx.quadraticCurveTo(width, -height, base, 0);
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }
  }
  return ctx.canvas;
}
