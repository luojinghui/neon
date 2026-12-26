import { readGameValue, writeGameValue, readProgress } from '../progress';
import { lightsForPerfect, type GameEvent } from './engine';

export const trails = { none: '无', sand: '星砂', whale: '星鲸' } as const;
export type Trail = keyof typeof trails;
export function journey() {
  const { lights, path, combo } = readProgress().stick;
  const total = Object.values(lights).reduce((sum, n) => sum + n, 0);
  return { lights, path, combo, total };
}

export type Journey = ReturnType<typeof journey>;
export function hasTrail(id: Trail, data: Journey) {
  return id === 'none' || (id === 'sand' ? data.total >= 3 : data.path === 2);
}

export function recordJourney(ev: Extract<GameEvent, {type: 'bullseye' | 'path'}>) {
  const data = journey();
  const before = data.total;
  const earlierPath = data.path;
  if (ev.type === 'bullseye') {
    let id = readGameValue('neon:stick-install');
    if (!id) {
      id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(18)), n => n.toString(16).padStart(2, '0')).join('');
      writeGameValue('neon:stick-install', id);
    }
    const gain = lightsForPerfect(ev.combo);
    data.lights[id] = (data.lights[id] || 0) + gain;
    data.total += gain;
    data.combo = Math.max(data.combo, ev.combo);
  } else {
    data.path = Math.max(data.path, ev.step === 3 ? 2 : 1);
  }
  const { lights, path, combo, total } = data;
  writeGameValue('neon:stick-journey', JSON.stringify({ lights, path, combo }));
  const unlock: Trail | null = before < 3 && total >= 3 ? 'sand' : earlierPath < 2 && path === 2 ? 'whale' : null;
  return { data, unlock, celebrate: Math.floor(before / 3) < Math.floor(total / 3) };
}
