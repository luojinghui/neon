/** 落一块：把候选方块放进 8×8 棋盘，填满整行或整列即消除。连续消除叠加连击。 */

const SIZE = 8;
const REFRESH_EVERY = 6;

/** 方块形状用相对坐标 [行, 列] 表示，tone 是方块配色序号（内容数据）。 */
const SHAPES = [
  { id: 'dot', cells: [[0, 0]], weight: 2 },
  { id: 'i2h', cells: [[0, 0], [0, 1]], weight: 3 },
  { id: 'i2v', cells: [[0, 0], [1, 0]], weight: 3 },
  { id: 'i3h', cells: [[0, 0], [0, 1], [0, 2]], weight: 3 },
  { id: 'i3v', cells: [[0, 0], [1, 0], [2, 0]], weight: 3 },
  { id: 'i4h', cells: [[0, 0], [0, 1], [0, 2], [0, 3]], weight: 2 },
  { id: 'i4v', cells: [[0, 0], [1, 0], [2, 0], [3, 0]], weight: 2 },
  { id: 'i5h', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], weight: 1 },
  { id: 'i5v', cells: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], weight: 1 },
  { id: 'o2', cells: [[0, 0], [0, 1], [1, 0], [1, 1]], weight: 3 },
  { id: 'o3', cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]], weight: 1 },
  { id: 'r23', cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], weight: 1 },
  { id: 'r32', cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], weight: 1 },
  { id: 'l1', cells: [[0, 0], [1, 0], [2, 0], [2, 1]], weight: 2 },
  { id: 'l2', cells: [[0, 1], [1, 1], [2, 1], [2, 0]], weight: 2 },
  { id: 'l3', cells: [[0, 0], [0, 1], [0, 2], [1, 0]], weight: 2 },
  { id: 'l4', cells: [[0, 0], [0, 1], [0, 2], [1, 2]], weight: 2 },
  { id: 'c1', cells: [[0, 0], [0, 1], [1, 0]], weight: 2 },
  { id: 'c2', cells: [[0, 0], [0, 1], [1, 1]], weight: 2 },
  { id: 'c3', cells: [[0, 0], [1, 0], [1, 1]], weight: 2 },
  { id: 'c4', cells: [[0, 1], [1, 0], [1, 1]], weight: 2 },
  { id: 't1', cells: [[0, 0], [0, 1], [0, 2], [1, 1]], weight: 2 },
  { id: 't2', cells: [[0, 1], [1, 0], [1, 1], [1, 2]], weight: 2 },
  { id: 's1', cells: [[0, 1], [0, 2], [1, 0], [1, 1]], weight: 1 },
  { id: 'z1', cells: [[0, 0], [0, 1], [1, 1], [1, 2]], weight: 1 },
  { id: 'big', cells: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], weight: 1 }
];

const TONES = 6;

function createRandom(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function shapeSize(shape) {
  return {
    rows: Math.max(...shape.cells.map(([r]) => r)) + 1,
    cols: Math.max(...shape.cells.map(([, c]) => c)) + 1
  };
}

function canPlace(board, piece, row, col) {
  return piece.cells.every(([dr, dc]) => {
    const r = row + dr;
    const c = col + dc;
    return r >= 0 && c >= 0 && r < SIZE && c < SIZE && board[r][c] === 0;
  });
}

function fitsAnywhere(board, piece) {
  for (let r = 0; r < SIZE; r += 1) for (let c = 0; c < SIZE; c += 1) if (canPlace(board, piece, r, c)) return true;
  return false;
}

let pieceCounter = 0;
function pickPiece(rand, board) {
  const total = SHAPES.reduce((sum, shape) => sum + shape.weight, 0);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let roll = rand() * total;
    const shape = SHAPES.find((item) => (roll -= item.weight) < 0) || SHAPES[0];
    const piece = { key: `p${(pieceCounter += 1)}`, shape: shape.id, cells: shape.cells, tone: 1 + Math.floor(rand() * TONES) };
    if (!board || fitsAnywhere(board, piece)) return piece;
  }
  return { key: `p${(pieceCounter += 1)}`, shape: 'dot', cells: [[0, 0]], tone: 1 + Math.floor(rand() * TONES) };
}

/** 一组三个候选，尽量保证至少第一块放得下，避免开局即结束。 */
function dealPieces(rand, board) {
  const first = pickPiece(rand, board);
  return [first, pickPiece(rand), pickPiece(rand)];
}

function createGame(seed) {
  const rand = createRandom(seed);
  const board = emptyBoard();
  return { board, pieces: dealPieces(rand, board), score: 0, combo: 0, moves: 0, refreshes: 0, over: false, rand, lastClear: null };
}

/**
 * 放下一块，返回新状态与这一步的反馈；不能放时返回 null。
 * 得分：每格 1 分；消除 n 条线得 10·n·n，再乘以 (1 + 连击)。
 * 每成功落子 REFRESH_EVERY 次获得 1 次刷新底部方块的机会。
 */
function place(state, pieceIndex, row, col) {
  const piece = state.pieces[pieceIndex];
  if (!piece || state.over || !canPlace(state.board, piece, row, col)) return null;
  const board = state.board.map((line) => [...line]);
  piece.cells.forEach(([dr, dc]) => { board[row + dr][col + dc] = piece.tone; });
  const rows = [];
  const cols = [];
  for (let r = 0; r < SIZE; r += 1) if (board[r].every(Boolean)) rows.push(r);
  for (let c = 0; c < SIZE; c += 1) if (board.every((line) => line[c])) cols.push(c);
  const cleared = new Set();
  rows.forEach((r) => { for (let c = 0; c < SIZE; c += 1) cleared.add(r * SIZE + c); });
  cols.forEach((c) => { for (let r = 0; r < SIZE; r += 1) cleared.add(r * SIZE + c); });
  cleared.forEach((value) => { board[Math.floor(value / SIZE)][value % SIZE] = 0; });
  const lines = rows.length + cols.length;
  const combo = lines ? state.combo + 1 : 0;
  const gained = piece.cells.length + (lines ? 10 * lines * lines * combo : 0);
  let pieces = state.pieces.map((item, index) => (index === pieceIndex ? null : item));
  if (pieces.every((item) => !item)) pieces = dealPieces(state.rand, board);
  const nextMoves = state.moves + 1;
  const earnedRefresh = nextMoves % REFRESH_EVERY === 0;
  const refreshes = (state.refreshes || 0) + (earnedRefresh ? 1 : 0);
  const hasFit = pieces.some((item) => item && fitsAnywhere(board, item));
  const over = !hasFit && refreshes <= 0;
  const perfect = lines > 0 && board.every((line) => line.every((cell) => !cell));
  const bonus = perfect ? 300 : 0;
  return {
    state: { ...state, board, pieces, score: state.score + gained + bonus, combo, moves: nextMoves, refreshes, over, lastClear: lines ? { rows, cols, cells: [...cleared] } : null },
    gained: gained + bonus,
    lines,
    combo,
    perfect,
    earnedRefresh,
    cleared: [...cleared]
  };
}

/** 消耗 1 次刷新机会，重新生成底部候选方块。 */
function refreshPieces(state) {
  if (state.over || (state.refreshes || 0) <= 0) return null;
  const refreshes = state.refreshes - 1;
  const pieces = dealPieces(state.rand, state.board);
  const hasFit = pieces.some((item) => item && fitsAnywhere(state.board, item));
  const over = !hasFit && refreshes <= 0;
  return { ...state, pieces, refreshes, over };
}

/** 预览：如果放在这里，会消除哪些格子。 */
function previewClear(board, piece, row, col) {
  if (!canPlace(board, piece, row, col)) return [];
  const next = board.map((line) => [...line]);
  piece.cells.forEach(([dr, dc]) => { next[row + dr][col + dc] = piece.tone; });
  const cells = new Set();
  for (let r = 0; r < SIZE; r += 1) if (next[r].every(Boolean)) for (let c = 0; c < SIZE; c += 1) cells.add(r * SIZE + c);
  for (let c = 0; c < SIZE; c += 1) if (next.every((line) => line[c])) for (let r = 0; r < SIZE; r += 1) cells.add(r * SIZE + c);
  return [...cells];
}

module.exports = { SIZE, REFRESH_EVERY, SHAPES, TONES, createRandom, emptyBoard, shapeSize, canPlace, fitsAnywhere, createGame, place, refreshPieces, previewClear, dealPieces };
