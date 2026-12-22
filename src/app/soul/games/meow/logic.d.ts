export interface MeowPuzzle {
  level: number;
  size: number;
  /** 色区编号；-1 为水洼，不能放猫。 */
  regions: number[][];
  solution: number[];
  /** 开局就在盘上、不能移动的猫。 */
  sleepers: number[];
}

export interface MeowChapter {
  index: number;
  name: string;
  first: number;
  last: number;
}

export interface MeowHint {
  type: 'wrong' | 'cat';
  row: number;
  col: number;
}

export const CHAPTER_SIZE: number;
export function chapterOf(level: number): number;
export function chapterCount(unlocked: number): number;
export function getChapter(index: number): MeowChapter;
/** 0 未通关，1–3 按用时评星。 */
export function starsFor(level: number, seconds?: number): 0 | 1 | 2 | 3;
/** 三星目标用时（秒）。 */
export function starTime(level: number): number;
export function sizeForLevel(level: number): number;
export function createPuzzle(level: number): MeowPuzzle;
export function countSolutions(regions: number[][], limit?: number): number;
export function findConflicts(puzzle: MeowPuzzle, cats: Set<number>): Set<number>;
export function isSolved(puzzle: MeowPuzzle, cats: Set<number>): boolean;
export function nextHint(puzzle: MeowPuzzle, cats: Set<number>): MeowHint | null;
export function blockedCells(puzzle: MeowPuzzle, cats: Set<number>): Set<number>;
export function key(row: number, col: number): number;
