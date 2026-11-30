export interface BlockPiece {
  key: string;
  shape: string;
  cells: Array<[number, number]>;
  tone: number;
}

export interface BlocksState {
  board: number[][];
  pieces: Array<BlockPiece | null>;
  score: number;
  combo: number;
  moves: number;
  refreshes: number;
  over: boolean;
  rand: () => number;
  lastClear: { rows: number[]; cols: number[]; cells: number[] } | null;
}

export interface PlaceResult {
  state: BlocksState;
  gained: number;
  lines: number;
  combo: number;
  perfect: boolean;
  earnedRefresh: boolean;
  cleared: number[];
}

export const SIZE: number;
export const REFRESH_EVERY: number;
export const TONES: number;
export const SHAPES: Array<{ id: string; cells: Array<[number, number]>; weight: number }>;
export function createRandom(seed?: number): () => number;
export function emptyBoard(): number[][];
export function shapeSize(shape: { cells: Array<[number, number]> }): { rows: number; cols: number };
export function canPlace(board: number[][], piece: { cells: Array<[number, number]> }, row: number, col: number): boolean;
export function fitsAnywhere(board: number[][], piece: { cells: Array<[number, number]> }): boolean;
export function createGame(seed?: number): BlocksState;
export function place(state: BlocksState, pieceIndex: number, row: number, col: number): PlaceResult | null;
export function refreshPieces(state: BlocksState): BlocksState | null;
export function previewClear(board: number[][], piece: { cells: Array<[number, number]>; tone: number }, row: number, col: number): number[];
export function dealPieces(rand: () => number, board?: number[][]): BlockPiece[];
