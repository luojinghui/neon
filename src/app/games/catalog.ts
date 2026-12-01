import type { VoyageId } from './voyage/Art';
import { driveIds, drives, isDriveId, type DriveId } from './drives/collection';

export type GameId = 'pool' | 'meow' | 'blocks' | 'stick' | 'orbit' | 'arena' | VoyageId | DriveId | 'downhill' | 'toy-club';
export type GameTone = 'success' | 'warning' | 'info' | 'primary' | 'accent';
export type GameLayout = 'compact' | 'wide';

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  href: string;
  tone: GameTone;
  layout: GameLayout;
  ranked: boolean;
}

export const GAMES_CATALOG: GameMeta[] = [
  {
    id: 'downhill',
    title: '山顶放学啦',
    tagline: '压低身子，沿山坡飞向冰棍摊',
    href: '/games/downhill',
    tone: 'warning',
    layout: 'wide',
    ranked: false
  },
  {
    id: 'toy-club',
    title: '玩具车俱乐部',
    tagline: '在书桌上搭赛道，开着遥控车去试圈',
    href: '/games/toy-club',
    tone: 'info',
    layout: 'wide',
    ranked: false
  },
  { id: 'harbor', title: '星港挪挪船', tagline: '每日航图，依次放行', href: '/games/harbor', tone: 'info', layout: 'wide', ranked: false },
  { id: 'radio', title: '默契电台', tagline: '盲选三次，一起揭晓', href: '/games/radio', tone: 'accent', layout: 'wide', ranked: false },
  { id: 'repair', title: '月背维修局', tagline: '对照信号，接通月背', href: '/games/repair', tone: 'success', layout: 'wide', ranked: false },
  { id: 'beacon', title: '守住最后一盏灯', tagline: '点亮光阵，驱散五波雾灵', href: '/games/beacon', tone: 'warning', layout: 'wide', ranked: false },
  {
    id: 'pool',
    title: '中式八球',
    tagline: '精准瞄准，一杆清台',
    href: '/games/pool',
    tone: 'success',
    layout: 'wide',
    ranked: false
  },
  {
    id: 'meow',
    title: '一只猫一格',
    tagline: '每行每列，各放一只猫',
    href: '/games/meow',
    tone: 'warning',
    layout: 'compact',
    ranked: true
  },
  {
    id: 'blocks',
    title: '落一块',
    tagline: '拼满整行，连击消除',
    href: '/games/blocks',
    tone: 'info',
    layout: 'compact',
    ranked: true
  },
  {
    id: 'stick',
    title: '星桥',
    tagline: '红心连击，倒挂摘星',
    href: '/games/stick',
    tone: 'primary',
    layout: 'compact',
    ranked: true
  },
  {
    id: 'orbit',
    title: '双轨跃迁',
    tagline: '瞬息切轨，冲刺破障',
    href: '/games/orbit',
    tone: 'accent',
    layout: 'compact',
    ranked: true
  },
  {
    id: 'arena',
    title: '霓虹特工',
    tagline: '走位瞄准，道具破局',
    href: '/games/arena',
    tone: 'primary',
    layout: 'wide',
    ranked: true
  },
  ...driveIds.map((id): GameMeta => ({
    id, title: drives[id].title, tagline: drives[id].tagline, href: `/games/${id}`,
    tone: drives[id].tone, layout: 'wide', ranked: false
  }))
];

export interface PartyGameMeta {
  id: 'imposter' | 'draw' | 'rps' | 'dice';
  title: string;
  emoji: string;
  tone: GameTone;
}

export const PARTY_GAMES_CATALOG: PartyGameMeta[] = [
  { id: 'imposter', title: '卧底词', emoji: '🕵️', tone: 'accent' },
  { id: 'draw', title: '你画我猜', emoji: '🎨', tone: 'primary' },
  { id: 'rps', title: '猜拳', emoji: '✊', tone: 'warning' },
  { id: 'dice', title: '掷骰子', emoji: '🎲', tone: 'info' }
];

export function getGameMeta(id: GameId): GameMeta {
  return GAMES_CATALOG.find((item) => item.id === id) || GAMES_CATALOG[0];
}

export interface LocalGameSummary {
  poolMode?: string;
  meowUnlocked?: number;
  meowCleared?: number;
  blocksBest?: number;
  stickBest?: number;
  orbitBest?: number;
  arenaBest?: number;
}

const POOL_MODE_LABELS: Record<string, string> = {
  ai: '人机',
  pvp: '双人',
  practice: '练习'
};

export function readLocalGameSummary(): LocalGameSummary {
  const summary: LocalGameSummary = {};
  try {
    const mode = localStorage.getItem('neon:pool-mode') || '';
    if (POOL_MODE_LABELS[mode]) summary.poolMode = POOL_MODE_LABELS[mode];
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem('soul-game-meow');
    if (raw) {
      const parsed = JSON.parse(raw) as { unlocked?: unknown; best?: Record<string, unknown> };
      if (typeof parsed.unlocked === 'number' && parsed.unlocked > 1) {
        summary.meowUnlocked = parsed.unlocked;
      }
      if (parsed.best && typeof parsed.best === 'object') {
        const cleared = Object.keys(parsed.best).length;
        if (cleared > 0) summary.meowCleared = cleared;
      }
    }
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem('soul-game-blocks');
    if (raw) {
      const parsed = JSON.parse(raw) as { best?: unknown };
      if (typeof parsed.best === 'number' && parsed.best > 0) {
        summary.blocksBest = parsed.best;
      }
    }
  } catch { /* ignore */ }
  try {
    const best = parseInt(localStorage.getItem('neon:stick-best') || '', 10);
    if (Number.isFinite(best) && best > 0) {
      summary.stickBest = best;
    }
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem('soul-game-orbit');
    if (raw) {
      const parsed = JSON.parse(raw) as { best?: unknown };
      if (typeof parsed.best === 'number' && parsed.best > 0) {
        summary.orbitBest = parsed.best;
      }
    }
  } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem('soul-game-arena');
    if (raw) {
      const parsed = JSON.parse(raw) as { best?: unknown };
      if (typeof parsed.best === 'number' && parsed.best > 0) {
        summary.arenaBest = parsed.best;
      }
    }
  } catch { /* ignore */ }
  return summary;
}

export function getGameBadge(id: GameId, summary: LocalGameSummary): string {
  if (id === 'downhill') return '下坡竞速';
  if (id === 'toy-club') return '自搭赛道';
  if (id === 'harbor') return '每日益智';
  if (id === 'radio') return '双人盲选';
  if (id === 'repair') return '双人协作';
  if (id === 'beacon') return '策略塔防';
  if (id === 'pool') return summary.poolMode ? `上次 · ${summary.poolMode}` : '人机 / 双人';
  if (id === 'meow') return summary.meowUnlocked ? `第 ${summary.meowUnlocked} 关` : '益智闯关';
  if (id === 'stick') return summary.stickBest ? `最高 ${summary.stickBest}` : '精准搭桥';
  if (id === 'orbit') return summary.orbitBest ? `最高 ${summary.orbitBest}` : '极速反应';
  if (id === 'arena') return summary.arenaBest ? `最高 ${summary.arenaBest}` : '动作肉鸽';
  if (isDriveId(id)) return drives[id].genre;
  return summary.blocksBest ? `最高 ${summary.blocksBest}` : '休闲消除';
}
