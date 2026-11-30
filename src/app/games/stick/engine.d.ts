export interface Platform {
  id: number;
  x: number;
  baseX: number;
  w: number;
  moveRange: number;
  moveSpeed: number;
  movePhase: number;
  bullseyeHit: boolean;
}

export interface StarCoin {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  bobPhase: number;
}

export type GamePhase =
  | 'idle'
  | 'growing'
  | 'falling'
  | 'walking'
  | 'sliding'
  | 'dying'
  | 'gameover';

export type GameEvent =
  | { type: 'grow-start' }
  | { type: 'grow-end'; length: number }
  | { type: 'stick-land'; x: number; y: number; landedOnPlatform: boolean; isBullseye: boolean }
  | { type: 'bullseye'; x: number; y: number; combo: number; points: number }
  | { type: 'score'; x: number; y: number; points: number }
  | { type: 'flip'; inverted: boolean; x: number; y: number }
  | { type: 'coin'; x: number; y: number; runCoins: number }
  | { type: 'bonk'; x: number; y: number }
  | { type: 'platform-reach'; x: number; y: number }
  | { type: 'fall'; x: number; y: number }
  | { type: 'ready' }
  | { type: 'gameover'; score: number; runCoins: number; maxCombo: number };

export interface StickState {
  originX: number;
  length: number;
  angle: number;
  angularVel: number;
  landed: boolean;
  willSucceed: boolean;
  willBullseye: boolean;
}

export interface HeroState {
  x: number;
  y: number;
  vy: number;
  inverted: boolean;
  walkCycle: number;
  targetX: number;
  flipAnim: number;
  squash: number;
  bonked: boolean;
  rotation: number;
}

export interface GameState {
  phase: GamePhase;
  score: number;
  runCoins: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  nextPlatformId: number;
  cameraX: number;
  targetCameraX: number;
  time: number;
  shake: number;
  platforms: Platform[];
  currentIndex: number;
  coins: StarCoin[];
  stick: StickState;
  hero: HeroState;
  events: GameEvent[];
}

export declare const WORLD: {
  height: number;
  platformTop: number;
  anchorLeft: number;
  initialPlatformWidth: number;
  stickGrowSpeed: number;
  maxStickLength: number;
  stickFallGravity: number;
  walkSpeed: number;
  slideSpeed: number;
  heroFallGravity: number;
  bullseyeHalfWidth: number;
  heroHalfWidth: number;
  heroHeight: number;
  coinPickupRadius: number;
  invertBonkGrace: number;
};

export declare function createPlatform(
  x: number,
  w: number,
  opts?: { id?: number; moveRange?: number; moveSpeed?: number; movePhase?: number }
): Platform;

export declare function generateNextStage(
  currentPlatform: Platform,
  score: number,
  nextId: number,
  rng?: () => number
): { platform: Platform; coins: StarCoin[] };

export declare function createInitialState(rng?: () => number): GameState;

export declare function evaluateStickLanding(state: GameState): {
  tipX: number;
  landedOnPlatform: boolean;
  isBullseye: boolean;
};

export declare function startGrowing(state: GameState): boolean;
export declare function releaseStick(state: GameState): boolean;
export declare function toggleInvert(state: GameState): boolean;
export declare function stepGame(state: GameState, dt: number, rng?: () => number): GameEvent[];
