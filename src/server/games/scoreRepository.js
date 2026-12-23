const fs = require('fs');
const path = require('path');
const { runFileExclusive, writeFileAtomic } = require('../storage/filePersistence');

const { mergeProgress } = require('../../lib/gameProgress');
const SCORE_DATA_VERSION = 2;
const emptyProgress = mergeProgress();

function playerKey(user) {
  return user.publicKey || 'id:' + user.userId;
}
const RANKED_GAMES = ['meow', 'blocks', 'stick', 'orbit', 'arena'];
const DEFAULT_DATA_FILE = path.join(process.cwd(), 'data', 'game-scores.json');

class GameScoreError extends Error {
  constructor(message, code = 'GAME_SCORE_INVALID', status = 400) {
    super(message);
    this.name = 'GameScoreError';
    this.code = code;
    this.status = status;
  }
}

function requireInt(value, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new GameScoreError('成绩数据无效', 'GAME_SCORE_INVALID', 400);
  }
  return value;
}

function normalizeScoreEntry(gameId, input) {
  if (!RANKED_GAMES.includes(gameId)) {
    throw new GameScoreError('该游戏不支持排行榜', 'GAME_NOT_RANKED', 400);
  }
  if (gameId === 'meow') {
    return {
      level: requireInt(input?.level, 1, 9999),
      seconds: requireInt(input?.seconds, 1, 86400)
    };
  }
  return {
    score: requireInt(input?.score, 0, 9999999)
  };
}

/**
 * Returns positive if `a` ranks better than `b`, negative if worse, 0 if equal.
 */
function compareScore(gameId, a, b) {
  if (gameId === 'meow') {
    if (a.level !== b.level) return a.level - b.level;
    return b.seconds - a.seconds;
  }
  return a.score - b.score;
}

// Per-game facts for the admin console. The full save (every meow level, arena build) stays out of the list.
function summarizeProgress(gameId, progress) {
  const data = progress?.[gameId];
  if (!data) return null;
  if (gameId === 'meow') return { unlocked: data.unlocked, cleared: Object.keys(data.best).length };
  if (gameId === 'arena') {
    const stars = Object.values(data.stars).reduce((sum, value) => sum + value, 0);
    return { best: data.best, games: data.games, bestWave: data.bestWave, stars };
  }
  return { ...data };
}

function hasPlayed(gameId, progress) {
  if (gameId === 'meow') return Object.keys(progress.meow.best).length > 0;
  if (gameId === 'pool') return Object.values(progress.pool).some(Boolean);
  return progress[gameId].best > 0;
}

function compareEntriesForLeaderboard(gameId, a, b) {
  const diff = compareScore(gameId, b, a);
  if (diff !== 0) return diff;
  return (a.updatedAt || 0) - (b.updatedAt || 0);
}

class GameScoreRepository {
  constructor({ dataFile = process.env.GAME_SCORES_DATA_FILE || DEFAULT_DATA_FILE, resolveProfile } = {}) {
    this.dataFile = dataFile;
    this.resolveProfile = resolveProfile || null;
    /** @type {Map<string, Map<string, any>>} */
    this.scores = new Map();
    this.progress = new Map();
    /** Results an admin took off the board, by game and player. @type {Map<string, Map<string, any[]>>} */
    this.removed = new Map();
    this.loaded = false;
    this.writeQueue = Promise.resolve();
    this.loadSync();
  }

  loadSync() {
    this.scores.clear();
    this.progress.clear();
    this.removed.clear();
    for (const id of RANKED_GAMES) {
      this.scores.set(id, new Map());
      this.removed.set(id, new Map());
    }
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
        for (const [key, data] of Object.entries(raw?.progress || {})) {
          this.progress.set(key, mergeProgress(data));
        }
        for (const id of RANKED_GAMES) {
          for (const [key, list] of Object.entries(raw?.removed?.[id] || {})) {
            if (Array.isArray(list)) this.removed.get(id).set(key, list);
          }
        }
        const games = raw?.games && typeof raw.games === 'object' ? raw.games : {};
        for (const id of RANKED_GAMES) {
          const list = Array.isArray(games[id]) ? games[id] : [];
          const bucket = this.scores.get(id);
          for (const item of list) {
            if (!item || typeof item.userId !== 'string' || !item.userId) continue;
            const key = playerKey(item);
            if (!bucket.has(key) || compareScore(id, item, bucket.get(key)) > 0) bucket.set(key, item);
          }
        }
      }
    } catch (error) {
      console.error('Game scores data could not be loaded:', error.message);
    }
    this.loaded = true;
  }

  persist() {
    const games = {};
    const removed = {};
    for (const id of RANKED_GAMES) {
      games[id] = [...(this.scores.get(id)?.values() || [])];
      removed[id] = Object.fromEntries(this.removed.get(id));
    }
    const payload = JSON.stringify({ version: SCORE_DATA_VERSION, games, removed, progress: Object.fromEntries(this.progress) }, null, 2);
    this.writeQueue = this.writeQueue
      .then(() => runFileExclusive(this.dataFile, () => writeFileAtomic(this.dataFile, payload)))
      .then(() => { this.saveFailed = false; })
      .catch(error => {
        this.saveFailed = true;
        console.error('Game scores data could not be saved:', error.message);
      });
    return this.writeQueue;
  }

  syncProgress(user, input) {
    if (!user?.publicKey) throw new GameScoreError('用户身份无效', 'USER_INVALID', 401);
    const key = playerKey(user);
    const previous = this.progress.get(key) || emptyProgress;
    const records = {};
    for (const game of RANKED_GAMES) {
      const entry = this.scores.get(game).get(key);
      if (entry) records[game] = game === 'meow'
        ? { best: { [entry.level]: entry.seconds } }
        : { best: entry.score };
    }
    const progress = mergeProgress(mergeProgress(previous, records), input);
    let changed = JSON.stringify(previous) !== JSON.stringify(progress);
    if (changed) this.progress.set(key, progress);
    // Recover scores missed while offline, without changing timestamps for ties.
    const level = Math.max(0, ...Object.keys(progress.meow.best).map(Number));
    const ranks = {};
    for (const game of RANKED_GAMES) {
      const entry = this.scores.get(game).get(key);
      const score = game === 'meow'
        ? level && { level, seconds: progress.meow.best[level] }
        : progress[game].best && { score: progress[game].best };
      if (score && !this.isRemoved(game, key, score) && (!entry || compareScore(game, score, entry) > 0)) {
        this.storeScore(user, game, score);
        changed = true;
      }
      if (!entry && !score) continue;
      const index = this.getSorted(game).findIndex(item => playerKey(item) === key);
      if (index >= 0) ranks[game] = index + 1;
    }
    if (changed || this.saveFailed) this.persist();
    return { progress, ranks };
  }

  getSorted(gameId) {
    if (!RANKED_GAMES.includes(gameId)) {
      throw new GameScoreError('该游戏不支持排行榜', 'GAME_NOT_RANKED', 400);
    }
    const bucket = this.scores.get(gameId) || new Map();
    return [...bucket.values()].sort((a, b) => compareEntriesForLeaderboard(gameId, a, b));
  }

  presentEntry(entry, rank) {
    const liveProfile = this.resolveProfile?.({ userId: entry.userId, publicKey: entry.publicKey });
    const base = {
      rank,
      userId: liveProfile?.userId || entry.userId,
      publicKey: liveProfile?.publicKey || entry.publicKey || '',
      name: liveProfile?.name || entry.name || '星友',
      avatarUrl: liveProfile?.avatarUrl ?? entry.avatarUrl ?? '',
      updatedAt: entry.updatedAt
    };
    if (typeof entry.level === 'number') {
      return { ...base, level: entry.level, seconds: entry.seconds };
    }
    return { ...base, score: entry.score };
  }

  submitScore(user, gameId, input) {
    if (!user?.userId) {
      throw new GameScoreError('用户身份无效', 'USER_INVALID', 401);
    }
    const normalized = normalizeScoreEntry(gameId, input);
    const current = this.scores.get(gameId).get(playerKey(user));
    if (this.isRemoved(gameId, playerKey(user), normalized) && (!current || compareScore(gameId, normalized, current) > 0)) {
      throw new GameScoreError('该成绩已被管理员移出排行榜', 'SCORE_REMOVED', 409);
    }
    const { stored, isNewBest, changed } = this.storeScore(user, gameId, normalized);
    if (changed || this.saveFailed) this.persist();
    const sorted = this.getSorted(gameId);
    const index = sorted.findIndex((item) => playerKey(item) === playerKey(user));
    const rank = index >= 0 ? index + 1 : sorted.length;

    return {
      gameId,
      best: this.presentEntry(stored, rank),
      rank,
      totalPlayers: sorted.length,
      isNewBest
    };
  }

  storeScore(user, gameId, normalized) {
    const bucket = this.scores.get(gameId);
    const existing = bucket.get(playerKey(user));
    const now = Date.now();
    let isNewBest = false;
    let stored = existing;

    if (!existing || compareScore(gameId, normalized, existing) > 0) {
      stored = {
        userId: user.userId,
        publicKey: user.publicKey || existing?.publicKey || '',
        name: user.name || existing?.name || '星友',
        avatarUrl: user.avatarUrl ?? existing?.avatarUrl ?? '',
        ...normalized,
        updatedAt: now
      };
      bucket.set(playerKey(user), stored);
      isNewBest = true;
    } else if (
      existing.name !== user.name ||
      existing.avatarUrl !== (user.avatarUrl || '')
    ) {
      stored = {
        ...existing,
        name: user.name || existing.name,
        avatarUrl: user.avatarUrl ?? existing.avatarUrl ?? ''
      };
      bucket.set(playerKey(user), stored);
    }

    return { stored, isNewBest, changed: stored !== existing };
  }

  getLeaderboard(gameId, { userId = '', publicKey = '', limit = 20 } = {}) {
    const safeLimit = Math.max(1, Math.min(50, Number.isInteger(limit) ? limit : 20));
    const sorted = this.getSorted(gameId);
    const entries = sorted.slice(0, safeLimit).map((entry, idx) => this.presentEntry(entry, idx + 1));
    let me = null;
    if (userId || publicKey) {
      const myIndex = sorted.findIndex(item => publicKey ? item.publicKey === publicKey : item.userId === userId);
      if (myIndex >= 0) {
        me = this.presentEntry(sorted[myIndex], myIndex + 1);
      }
    }
    return {
      gameId,
      totalPlayers: sorted.length,
      entries,
      me
    };
  }

  // Saves replay their best result on every sync, so a removed one must be recognised. Any other result still counts.
  isRemoved(gameId, key, score) {
    return (this.removed.get(gameId).get(key) || []).some((item) => compareScore(gameId, item, score) === 0);
  }

  async removeScore(gameId, key) {
    const bucket = this.scores.get(gameId);
    const entry = bucket?.get(key);
    if (!entry) throw new GameScoreError('这条成绩不存在或已被移除', 'SCORE_NOT_FOUND', 404);
    const score = gameId === 'meow' ? { level: entry.level, seconds: entry.seconds } : { score: entry.score };
    const removed = this.removed.get(gameId);
    removed.set(key, [...(removed.get(key) || []), score]);
    bucket.delete(key);
    await this.persist();
    if (this.saveFailed) throw new GameScoreError('保存失败，请重试', 'SAVE_FAILED', 503);
    return entry;
  }

  /** Every player of every game: ranked entries first, then saves without a ranked score. */
  listAdmin() {
    const players = new Set(this.progress.keys());
    const games = ['pool', ...RANKED_GAMES].map((id) => {
      const ranked = RANKED_GAMES.includes(id) ? this.getSorted(id) : [];
      const listed = new Set(ranked.map(playerKey));
      for (const key of listed) players.add(key);
      const row = (key, entry, rank) => ({
        ...this.presentEntry(entry, rank),
        key,
        removed: rank === null && Boolean(this.removed.get(id)?.has(key)),
        progress: summarizeProgress(id, this.progress.get(key))
      });
      const saves = [...this.progress].filter(([key, progress]) => !listed.has(key) && hasPlayed(id, progress));
      return {
        id,
        items: [
          ...ranked.map((entry, index) => row(playerKey(entry), entry, index + 1)),
          ...saves.map(([key]) => row(key, { userId: '', publicKey: key, updatedAt: null }, null))
        ]
      };
    });
    return { games, totalPlayers: players.size };
  }

  getUserRank(gameId, userId) {
    if (!RANKED_GAMES.includes(gameId) || !userId) return null;
    const sorted = this.getSorted(gameId);
    const idx = sorted.findIndex((item) => item.userId === userId);
    if (idx < 0) return null;
    return { rank: idx + 1, totalPlayers: sorted.length };
  }
}

module.exports = {
  RANKED_GAMES,
  GameScoreError,
  GameScoreRepository
};
