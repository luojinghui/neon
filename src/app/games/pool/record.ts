/** 本地生涯战绩：人机胜负、双人局数与最长连杆，仅存于浏览器。 */

export interface PoolRecord {
  aiWins: number;
  aiLosses: number;
  pvpGames: number;
  bestRun: number;
  totalPots: number;
}

const KEY = 'neon:pool-record';

const EMPTY: PoolRecord = { aiWins: 0, aiLosses: 0, pvpGames: 0, bestRun: 0, totalPots: 0 };

function count(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function loadRecord(): PoolRecord {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<PoolRecord>;
    return {
      aiWins: count(raw.aiWins),
      aiLosses: count(raw.aiLosses),
      pvpGames: count(raw.pvpGames),
      bestRun: count(raw.bestRun),
      totalPots: count(raw.totalPots)
    };
  } catch {
    return { ...EMPTY };
  }
}

export function updateRecord(patch: (record: PoolRecord) => PoolRecord): PoolRecord {
  const next = patch(loadRecord());
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 忽略隐私模式写入失败
  }
  return next;
}
