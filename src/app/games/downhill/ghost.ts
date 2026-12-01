import { FINISH, GHOST_INTERVAL, ground, slope, type GhostSample } from './race';

const SEGMENTS = Math.ceil(FINISH / GHOST_INTERVAL);
const ENCODED_LENGTH = Math.ceil((SEGMENTS * 2 * 4) / 3);
const PREFIX = '#race=1.';

export function encodeRun(samples: GhostSample[]) {
  if (samples.length !== SEGMENTS + 1) return null;
  let bytes = '';
  let previous = 0;
  for (const sample of samples.slice(1)) {
    const centiseconds = Math.floor(sample.time * 100 + 1e-6);
    const delta = centiseconds - previous;
    if (delta <= 0 || delta > 255 || !Number.isFinite(sample.height)) return null;
    bytes += String.fromCharCode(delta, Math.min(255, Math.round(sample.height)));
    previous = centiseconds;
  }
  return PREFIX + btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function readChallenge(fragment: string): GhostSample[] | null {
  if (!fragment.startsWith(PREFIX) || fragment.length !== PREFIX.length + ENCODED_LENGTH) return null;
  const payload = fragment.slice(PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) return null;
  let bytes: string;
  try {
    bytes = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return null;
  }
  if (bytes.length !== SEGMENTS * 2) return null;
  const samples: GhostSample[] = [{ time: 0, height: 0 }];
  let total = 0;
  for (let i = 0; i < SEGMENTS; i++) {
    const distance = Math.min(GHOST_INTERVAL, FINISH - i * GHOST_INTERVAL);
    const delta = bytes.charCodeAt(i * 2);
    const height = bytes.charCodeAt(i * 2 + 1);
    // Quantised split times must fit the game's actual speed range, including rounding at each end.
    if (delta < Math.floor((distance * 100) / 420) || delta > Math.ceil((distance * 100) / 100)) return null;
    total += delta;
    samples.push({ time: total / 100, height });
  }
  return samples;
}

export function ghostAt(samples: GhostSample[], elapsed: number) {
  let low = 0,
    high = samples.length - 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (samples[mid].time <= elapsed) low = mid;
    else high = mid;
  }
  const a = samples[low],
    b = samples[high];
  const t = Math.min(1, Math.max(0, (elapsed - a.time) / (b.time - a.time)));
  const x0 = low * GHOST_INTERVAL;
  const distance = Math.min(GHOST_INTERVAL, FINISH - x0);
  const x = x0 + distance * t;
  const height = a.height + (b.height - a.height) * t;
  return { x, y: ground(x) - height, angle: Math.atan(slope(x) - (b.height - a.height) / distance) };
}
