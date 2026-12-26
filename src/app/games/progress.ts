import { getOrCreateIdentity } from '@/app/profile/client';
import { mergeProgress } from '@/lib/gameProgress';
import type { RankedGameId } from './types';

type Progress = ReturnType<typeof mergeProgress>;
export type Ranks = Partial<Record<RankedGameId, number>>;
const memory = new Map<string, string>();

function player() {
  try { return getOrCreateIdentity().uuid; } catch { return 'session'; }
}

// Claim pre-profile saves only once on this browser, including legacy unfinished games.
function scopedKey(key: string, uuid: string) {
  return `neon:games:${uuid}:${key}`;
}

export function readGameValue(key: string, uuid = player()) {
  const scoped = scopedKey(key, uuid);
  try {
    const saved = localStorage.getItem(scoped);
    if (saved !== null) return saved;
    const owner = 'neon:games:legacy-owner';
    if (!localStorage.getItem(owner)) localStorage.setItem(owner, uuid);
    if (localStorage.getItem(owner) === uuid) {
      const legacy = localStorage.getItem(key);
      if (legacy !== null) {
        localStorage.setItem(scoped, legacy);
        localStorage.removeItem(key);
        return legacy;
      }
    }
    return null;
  } catch { return memory.get(scoped) ?? null; }
}

export function writeGameValue(key: string, value: string | null, uuid = player()) {
  const scoped = scopedKey(key, uuid);
  try {
    if (value === null) localStorage.removeItem(scoped);
    else localStorage.setItem(scoped, value);
  } catch {
    if (value === null) memory.delete(scoped);
    else memory.set(scoped, value);
  }
}

export function readProgress(uuid = player()): Progress {
  function read(key: string) {
    try { return JSON.parse(readGameValue(key, uuid) || '{}'); } catch { return {}; }
  }
  return mergeProgress({
    meow: read('soul-game-meow'),
    arena: read('soul-game-arena'),
    orbit: read('soul-game-orbit'),
    blocks: read('soul-game-blocks'),
    pool: read('neon:pool-record'),
    stick: { ...read('neon:stick-journey'), best: Number(readGameValue('neon:stick-best', uuid)), coins: Number(readGameValue('neon:stick-coins', uuid)) }
  }, {});
}

function cacheProgress(uuid: string, progress: Progress) {
  for (const game of ['meow', 'arena', 'orbit', 'blocks'] as const) {
    writeGameValue('soul-game-' + game, JSON.stringify(progress[game]), uuid);
  }
  writeGameValue('neon:pool-record', JSON.stringify(progress.pool), uuid);
  const { lights, path, combo } = progress.stick;
  writeGameValue('neon:stick-journey', JSON.stringify({ lights, path, combo }), uuid);
  writeGameValue('neon:stick-best', String(progress.stick.best), uuid);
  writeGameValue('neon:stick-coins', String(progress.stick.coins), uuid);
}

// Retry unsent personal bests on the next visit. Merge again after the request
// so a slower response cannot overwrite a checkpoint reached in the meantime.
export async function syncProgress(): Promise<Ranks> {
  const uuid = player();
  const local = readProgress(uuid);
  cacheProgress(uuid, local);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const body = JSON.stringify(local);
    const response = await fetch('/api/games/progress', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-neon-user-uuid': uuid },
      body, keepalive: body.length < 60000, signal: controller.signal
    });
    if (!response.ok || player() !== uuid) return {};
    const result = await response.json() as { progress: Progress; ranks: Ranks };
    cacheProgress(uuid, mergeProgress(readProgress(uuid), result.progress));
    return result.ranks;
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}
