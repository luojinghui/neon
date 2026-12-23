import { readGameValue, readProgress } from './progress';

export type GameId = 'pool' | 'meow' | 'blocks' | 'stick' | 'orbit' | 'arena';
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
    tagline: '一点换轨，攒星爆发',
    href: '/games/orbit',
    tone: 'accent',
    layout: 'compact',
    ranked: true
  },
  {
    id: 'arena',
    title: '霓虹特工',
    tagline: '自动开火，冲刺破阵',
    href: '/games/arena',
    tone: 'primary',
    layout: 'wide',
    ranked: true
  }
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
  arenaWave?: number;
  orbitTier?: number;
}

const POOL_MODE_LABELS: Record<string, string> = {
  ai: '人机',
  pvp: '双人',
  practice: '练习'
};

export function readLocalGameSummary(): LocalGameSummary {
  const mode = readGameValue('neon:pool-mode') || '';
  const { meow, blocks, stick, orbit, arena } = readProgress();
  return {
    poolMode: POOL_MODE_LABELS[mode],
    meowUnlocked: meow.unlocked > 1 ? meow.unlocked : undefined,
    meowCleared: Object.keys(meow.best).length || undefined,
    blocksBest: blocks.best || undefined,
    stickBest: stick.best || undefined,
    orbitBest: orbit.best || undefined,
    arenaBest: arena.best || undefined,
    arenaWave: arena.bestWave > 1 ? arena.bestWave : undefined,
    orbitTier: orbit.tier > 1 ? orbit.tier : undefined
  };
}

export function getGameBadge(id: GameId, summary: LocalGameSummary): string {
  if (id === 'pool') return summary.poolMode ? `上次 · ${summary.poolMode}` : '人机 / 双人';
  if (id === 'meow') return summary.meowUnlocked ? `第 ${summary.meowUnlocked} 关` : '益智闯关';
  if (id === 'stick') return summary.stickBest ? `最高 ${summary.stickBest}` : '精准搭桥';
  if (id === 'arena' && summary.arenaWave) return `第 ${summary.arenaWave} 关`;
  if (id === 'orbit' && summary.orbitTier) return `等级 ${summary.orbitTier}`;
  if (id === 'orbit') return summary.orbitBest ? `最高 ${summary.orbitBest}` : '极速反应';
  if (id === 'arena') return summary.arenaBest ? `最高 ${summary.arenaBest}` : '动作闯关';
  return summary.blocksBest ? `最高 ${summary.blocksBest}` : '休闲消除';
}
