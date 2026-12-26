// Shared by the browser cache and the server. Old tabs can only improve a checkpoint.
function count(value, max = 9999999) {
  return Number.isInteger(value) && value > 0 && value <= max ? value : 0;
}

function mergeProgress(a, b) {
  const best = {};
  let unlocked = 1;
  let arena = { bestWave: 1, upgrades: [] };
  const stars = {};
  // One monotonically increasing counter per installation. Retries merge by max,
  // independent offline devices add up without retaining every bridge forever.
  /** @type {Record<string, number>} */
  const lights = {};
  for (const data of [a, b]) {
    for (const [id, n] of Object.entries(data?.stick?.lights || {})) {
      if (/^[a-f0-9-]{36}$/i.test(id) && count(n) && (lights[id] || Object.keys(lights).length < 128)) {
        lights[id] = Math.max(lights[id] || 0, n);
      }
    }
    for (const [key, time] of Object.entries(data?.meow?.best || {})) {
      const level = count(Number(key), 9999);
      if (!level || !count(time, 86400)) continue;
      best[level] = Math.min(best[level] || time, time);
      unlocked = Math.max(unlocked, level + 1);
    }
    unlocked = Math.max(unlocked, count(data?.meow?.unlocked, 10000));
    for (const [key, value] of Object.entries(data?.arena?.stars || {})) {
      const level = count(Number(key), 1000);
      if (level && count(value, 3)) stars[level] = Math.max(stars[level] || 0, value);
    }
    const wave = count(data?.arena?.bestWave, 1000);
    const upgrades = Array.isArray(data?.arena?.upgrades)
      ? data.arena.upgrades.slice(0, wave - 1).filter(id =>
        ['fire-rate', 'damage-up', 'move-dash', 'item-cd', 'multishot', 'pierce', 'repair',
          'equip-slow', 'equip-beam', 'equip-turret'].includes(id))
      : [];
    if (wave > arena.bestWave || (wave === arena.bestWave && upgrades.length > arena.upgrades.length)) {
      arena = { bestWave: wave, upgrades };
    }
  }
  const max = (game, field, limit) => Math.max(count(a?.[game]?.[field], limit), count(b?.[game]?.[field], limit));
  const scores = game => ({ best: max(game, 'best'), games: max(game, 'games') });
  const orbit = scores('orbit');
  return {
    meow: { unlocked, best },
    arena: { ...scores('arena'), ...arena, stars },
    orbit: {
      ...orbit, best2: Math.max(orbit.best, max('orbit', 'best2')), bestShatters: max('orbit', 'bestShatters'),
      tier: Math.max(max('orbit', 'tier', 5), Math.min(5, 1 + Math.floor(orbit.best / 320)))
    },
    blocks: scores('blocks'),
    stick: { best: max('stick', 'best'), coins: max('stick', 'coins'), lights, path: max('stick', 'path', 2), combo: max('stick', 'combo') },
    pool: {
      aiWins: max('pool', 'aiWins'), aiLosses: max('pool', 'aiLosses'), pvpGames: max('pool', 'pvpGames'),
      bestRun: max('pool', 'bestRun'), totalPots: max('pool', 'totalPots')
    }
  };
}

module.exports = { mergeProgress };
