import type { GameState, GameEvent } from './engine';
import type { HeroSkinId } from './themes';
import type { Trail } from './journey';

export const HZ: number;
export const LIMIT: number;
export const COURSE: string;
export const TTL: number;
export interface Run {
  state: GameState;
  penalties: number;
  tick: number;
  inputs: number[][];
  splits: number[];
  down: boolean;
}
export interface Replay extends Pick<Run, 'tick' | 'inputs' | 'splits'> {
  time: number;
  course: string;
  skin: HeroSkinId;
  trail: Trail;
}
export function newRace(): Run;
export function advance(run: Run, target: number, replay?: number[][], consume?: (ev: GameEvent[]) => void): boolean;
export function centis(run: Run): number;
export function ended(run: Run): boolean;
export function verifyRace(data: unknown): Replay | null;
export function raceInput(run: Run, key: number): boolean;
