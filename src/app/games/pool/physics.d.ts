export interface Ball {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pocketed: boolean;
  offTable?: boolean;
}

export interface Shot {
  angle: number;
  speed: number;
  offsetX?: number;
  offsetY?: number;
  elevation?: number;
}

export interface BallSample {
  id: number;
  x: number;
  z: number;
  pocketed: boolean;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface ShotSample {
  t: number;
  balls: BallSample[];
}

export interface SoundEvent {
  t: number;
  kind: 'ball' | 'cushion' | 'pocket';
  intensity: number;
}

export interface Simulation {
  balls: Ball[];
  samples: ShotSample[];
  pocketed: number[];
  cushions: number[];
  offTable: number[];
  firstContact: number | null;
  contact: { x: number; z: number } | null;
  cutAngle: number | null;
  separation: number | null;
  frozen: boolean;
  soundEvents?: SoundEvent[];
}

export const BALL_RADIUS: number;
export const BALL_DIAMETER: number;
export const BALL_MASS: number;
export const TABLE_LENGTH: number;
export const TABLE_WIDTH: number;
export const HALF_LENGTH: number;
export const HALF_WIDTH: number;
/** 底袋袋口宽度（两侧库边鼻尖间距，米） */
export const CORNER_MOUTH: number;
/** 中袋袋口宽度（米） */
export const SIDE_MOUTH: number;
/** 球心沿库边距袋角点不超过该值越过库线即进底袋 */
export const CORNER_GAP: number;
/** 球心距中线不超过该值越过库线即进中袋 */
export const SIDE_GAP: number;

export function createBall(id: number, x: number, z: number): Ball;
export function cloneBall(ball: Ball): Ball;
export function strike(ball: Ball, shot: Shot): void;
export function powerToSpeed(power: number): number;
export function resolveBallCollision(a: Ball, b: Ball, params?: { restitution?: number; friction?: number }): boolean;
export function simulateShot(balls: Ball[], options?: {
  shot?: Shot;
  dt?: number;
  maxTime?: number;
  sampleDt?: number;
}): Simulation;
