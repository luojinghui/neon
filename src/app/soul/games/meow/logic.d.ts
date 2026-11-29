export interface MeowPuzzle {
  level: number;
  size: number;
  regions: number[][];
  solution: number[];
}

export interface MeowHint {
  type: 'wrong' | 'cat';
  row: number;
  col: number;
}

export function sizeForLevel(level: number): number;
export function createPuzzle(level: number): MeowPuzzle;
export function countSolutions(regions: number[][], limit?: number): number;
export function findConflicts(puzzle: MeowPuzzle, cats: Set<number>): Set<number>;
export function isSolved(puzzle: MeowPuzzle, cats: Set<number>): boolean;
export function nextHint(puzzle: MeowPuzzle, cats: Set<number>): MeowHint | null;
export function blockedCells(puzzle: MeowPuzzle, cats: Set<number>): Set<number>;
export function key(row: number, col: number): number;
