import { readGameValue, writeGameValue, readProgress } from '../progress';
import { lightsForPerfect, type GameEvent } from './engine';

export const trails = {
  none: '无足迹',
  sand: '星砂',
  whale: '星鲸',
  exhaust: '尾焰',
  poop: '便便',
  paw: '猫爪',
  petal: '花瓣',
  bubble: '泡泡'
} as const;
export type Trail = keyof typeof trails;
export function journey() {
  const { lights, path, combo } = readProgress().stick;
  const total = Object.values(lights).reduce((sum, n) => sum + n, 0);
  return { lights, path, combo, total };
}

export type Journey = ReturnType<typeof journey>;
export function trailLock(id: Trail, data: Journey) {
  if (id === 'whale') return data.path === 2 ? '' : '完成星雨小径';
  if (id === 'bubble') return data.combo >= 2 ? '' : '达成 2 连击';
  const need = ({ sand: 3, paw: 6, petal: 18 } as Partial<Record<Trail, number>>)[id] ?? 0;
  return data.total < need ? '再点亮 ' + (need - data.total) + ' 颗星' : '';
}
export function hasTrail(id: Trail, data: Journey) {
  return Object.hasOwn(trails, id) && !trailLock(id, data);
}

export function recordJourney(ev: Extract<GameEvent, { type: 'bullseye' | 'path' }>) {
  const data = journey();
  const before = data.total;
  const previous = { ...data };
  if (ev.type === 'bullseye') {
    let id = readGameValue('neon:stick-install');
    if (!id) {
      id =
        crypto.randomUUID?.() ??
        Array.from(crypto.getRandomValues(new Uint8Array(18)), n => n.toString(16).padStart(2, '0')).join('');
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
  const unlock = (Object.keys(trails) as Trail[]).find(id => !hasTrail(id, previous) && hasTrail(id, data)) ?? null;
  return { data, before, unlock, celebrate: Math.floor(before / 3) < Math.floor(total / 3) };
}
