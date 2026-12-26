export interface Platform {
  id: number;
  x: number;
  baseX: number;
  w: number;
  moveRange: number;
  moveSpeed: number;
  movePhase: number;
  /** 站台所属的站点序号，0 表示普通平台。 */
  station: number;
  bullseyeHit: boolean;
}

export interface StarCoin {
  id: string;
  x: number;
  y: number;
  collected: boolean;
  gate?: boolean;
  bobPhase: number;
}

export interface Hazard {
  id: string;
  x: number;
  phase: number;
  cleared: boolean;
}

export type GamePhase =
  | 'idle'
  | 'growing'
  | 'falling'
  | 'walking'
  | 'sliding'
  | 'rescuing'
  | 'climbing'
  | 'dying'
  | 'gameover';

export type GameEvent =
  | { type: 'path'; step: number }
  | { type: 'grow-start' }
  | { type: 'grow-end'; length: number }
  | { type: 'stick-land'; x: number; y: number; landedOnPlatform: boolean; isBullseye: boolean }
  | { type: 'bullseye'; x: number; y: number; combo: number; points: number }
  | { type: 'score'; x: number; y: number; points: number }
  | { type: 'flip'; inverted: boolean; x: number; y: number }
  | { type: 'flip-learned' }
  | { type: 'climb'; x: number; y: number }
  | { type: 'coin'; x: number; y: number; runCoins: number }
  | { type: 'bonk'; x: number; y: number }
  | { type: 'platform-reach'; x: number; y: number }
  | { type: 'fall'; x: number; y: number }
  | { type: 'hazard-hit'; x: number; y: number }
  | { type: 'hazard-pass'; x: number; y: number }
  | { type: 'shield-ready'; x: number; y: number }
  | { type: 'rescue'; x: number; y: number }
  | { type: 'station'; station: number; x: number; y: number }
  | { type: 'ready' }
  | { type: 'gameover'; score: number; runCoins: number; maxCombo: number; bridges: number; station: number };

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

export type FailureCause = 'short' | 'long' | 'bonk' | 'hazard';

export interface Failure {
  cause: FailureCause;
  /** 失误时人物的位置；桥短或桥长时就是桥尖。 */
  x: number;
  /** 桥尖离平台边缘的距离，只对 short / long 有意义。 */
  miss: number;
}

export interface GameState {
  phase: GamePhase;
  score: number;
  runCoins: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  explore: boolean;
  gateStation: number;
  pathStep: number;
  missedGate: boolean;
  bridges: number;
  station: number;
  energy: number;
  shield: boolean;
  holdQueued: boolean;
  flipQueued: boolean;
  rescue: { t: number; fromX: number; toX: number } | null;
  teachFlip: boolean;
  teachWait: 'down' | 'up' | null;
  climbUsed: boolean;
  climb: { t: number; fromX: number } | null;
  failure: Failure | null;
  nextPlatformId: number;
  cameraX: number;
  targetCameraX: number;
  time: number;
  shake: number;
  platforms: Platform[];
  currentIndex: number;
  coins: StarCoin[];
  hazards: Hazard[];
  stick: StickState;
  hero: HeroState;
  events: GameEvent[];
  pending: GameEvent[];
}

export declare const WORLD: {
  height: number;
  platformTop: number;
  anchorLeft: number;
  initialPlatformWidth: number;
  stickGrowSpeed: number;
  maxStickLength: number;
  minStickLength: number;
  stickFallGravity: number;
  walkSpeed: number;
  coinWalkSpeed: number;
  coinWalkSpeedMax: number;
  slideSpeed: number;
  heroFallGravity: number;
  bullseyeHalfWidth: number;
  heroHalfWidth: number;
  heroHeight: number;
  coinPickupRadius: number;
  invertBonkGrace: number;
  hazardReach: number;
  hazardMargin: number;
  hazardExitMargin: number;
  hazardWalkSpeed: number;
  hazardWalkSpeedMax: number;
  coinReturnTime: number;
  coinLead: number;
  lateDive: number;
  rescueDuration: number;
  climbDuration: number;
};

export declare const STATION_LENGTH: number;
export declare const ENERGY_MAX: number;
export declare function bullseyePoints(combo: number): number;
export declare function stationOf(bridges: number): number;

export declare function crossingSpeed(bridges: number, hasCoin: boolean, hasHazard: boolean): number;
export declare function diveTargetAhead(state: GameState): boolean;

export declare function createPlatform(
  x: number,
  w: number,
  opts?: { id?: number; moveRange?: number; moveSpeed?: number; movePhase?: number; station?: number }
): Platform;

export declare function generateNextStage(
  currentPlatform: Platform,
  bridges: number,
  nextId: number,
  rng?: () => number
): { platform: Platform; coins: StarCoin[]; hazards: Hazard[] };

export declare function createInitialState(rng?: () => number, opts?: { teachFlip?: boolean; explore?: boolean }): GameState;

export declare function evaluateStickLanding(state: GameState): {
  tipX: number;
  landedOnPlatform: boolean;
  isBullseye: boolean;
};

export declare function startGrowing(state: GameState): boolean;
export declare function releaseStick(state: GameState): boolean;
export declare function cancelGrowing(state: GameState): boolean;
export declare function toggleInvert(state: GameState): boolean;
export declare function pressAction(state: GameState): 'grow' | 'flip' | 'queue' | null;
export declare function releaseAction(state: GameState): boolean;
export declare function stepGame(state: GameState, dt: number, rng?: () => number): GameEvent[];

export declare function lightsForPerfect(combo: number): number;
