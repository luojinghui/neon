import type { GameId } from './catalog';

export type RankedGameId = 'meow' | 'blocks' | 'stick' | 'orbit' | 'arena';
export type PartyGameId = 'imposter' | 'draw' | 'rps' | 'dice';

export type GameScorePayload =
  | { kind: 'score'; game: 'meow'; level: number; seconds: number; rank?: number }
  | { kind: 'score'; game: 'blocks'; score: number; rank?: number }
  | { kind: 'score'; game: 'stick'; score: number; race?: import('./stick/race').Replay; rank?: number }
  | { kind: 'score'; game: 'orbit'; score: number; rank?: number }
  | { kind: 'score'; game: 'arena'; score: number; rank?: number }
  | {
      kind: 'score';
      game: 'pool';
      mode: 'ai' | 'pvp';
      outcome: 'win' | 'loss';
      winnerName?: string;
      scoreText?: string;
    };

export interface EmbeddedGameProps {
  /** 'standalone' renders full page chrome; 'embedded' omits TopBar/page wrapper for Mini-App window. */
  mode?: 'standalone' | 'embedded';
  /** True when the Mini-App window is minimized/suspended. */
  paused?: boolean;
  /** Optional current roomId when launched inside a chat room. */
  roomId?: string;
  /** Called by the game to open the share-to-room dialog. */
  onShareScore?: (payload: GameScorePayload) => void;
  /** Called by the game to open the global leaderboard. */
  onOpenLeaderboard?: () => void;
  /** Optional live status summary for the minimized restore pill (e.g. "18 分" / "第 3 关"). */
  onStatusChange?: (status: string) => void;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  publicKey: string;
  name: string;
  avatarUrl: string;
  score?: number;
  level?: number;
  seconds?: number;
  updatedAt: number;
}

export interface LeaderboardResponse {
  gameId: GameId;
  totalPlayers: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

export interface SubmitScoreResponse {
  gameId: GameId;
  best: LeaderboardEntry;
  rank: number;
  totalPlayers: number;
  isNewBest: boolean;
}

export interface ShareableRoom {
  id: string;
  kind: 'planet' | 'direct';
  self?: boolean;
  name: string;
  avatarUrl: string;
  onlineCount: number;
  lastMessageAt: string;
  isFixed: boolean;
}

export interface ShareGameResponse {
  shared: Array<{ roomId: string; messageId: string }>;
  rank?: number;
}
