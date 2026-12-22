const assert = require('node:assert/strict');
const test = require('node:test');
const meow = require('./meow/logic');
const blocks = require('./blocks/logic');

test('meow puzzles are deterministic, grow in size and always have exactly one solution', () => {
  for (let level = 1; level <= 180; level += 1) {
    const puzzle = meow.createPuzzle(level);
    assert.equal(puzzle.size, meow.sizeForLevel(level));
    assert.equal(meow.countSolutions(puzzle.regions, 3), 1, `level ${level}`);
    assert.equal(new Set(puzzle.regions.flat().filter((id) => id >= 0)).size, puzzle.size);
    assert.equal(puzzle.solution.every((col, row) => puzzle.regions[row][col] >= 0), true);
    const cats = new Set(puzzle.solution.map((col, row) => meow.key(row, col)));
    assert.equal(meow.isSolved(puzzle, cats), true);
  }
  assert.deepEqual(meow.createPuzzle(9), meow.createPuzzle(9));
  assert.equal(meow.sizeForLevel(1), 5);
  assert.equal(meow.sizeForLevel(16), 9);
  assert.equal(meow.sizeForLevel(120), 10);
  assert.equal(meow.sizeForLevel(500), 10);
});

test('meow keeps the first 24 boards stable so stored best times stay comparable', () => {
  const digest = require('node:crypto').createHash('sha1');
  for (let level = 1; level <= 24; level += 1) {
    const { regions, solution, sleepers } = meow.createPuzzle(level);
    digest.update(JSON.stringify([regions, solution]));
    assert.deepEqual(sleepers, []);
  }
  assert.equal(digest.digest('hex'), '48db81dbe92a84b991a58a68806eda496df29689');
});

test('meow chapters add water and sleeping cats and unlock by chapter', () => {
  const water = (level) => meow.createPuzzle(level).regions.flat().filter((id) => id < 0).length;
  assert.equal(water(25), 3);
  assert.equal(water(36), 7);
  const sleepy = meow.createPuzzle(37);
  assert.equal(sleepy.sleepers.length, 1);
  assert.equal(sleepy.sleepers.every((cell) => sleepy.solution[Math.floor(cell / 64)] === cell % 64), true);
  assert.deepEqual(meow.getChapter(meow.chapterOf(13)), { index: 1, name: '屋檐', first: 13, last: 24 });
  assert.equal(meow.chapterCount(1), 10);
  assert.equal(meow.chapterCount(121), 11);
  assert.equal(meow.getChapter(10).name, '漫游 1');
  assert.equal(meow.starsFor(1), 0);
  assert.equal(meow.starsFor(1, 30), 3);
  assert.equal(meow.starsFor(1, 60), 2);
  assert.equal(meow.starsFor(1, 600), 1);
});

test('meow flags touching or duplicated cats and hints fix mistakes before revealing cats', () => {
  const puzzle = meow.createPuzzle(3);
  const [c0, c1] = puzzle.solution;
  const touching = new Set([meow.key(0, c0), meow.key(1, c0 + 1 < puzzle.size ? c0 + 1 : c0 - 1)]);
  assert.equal(meow.findConflicts(puzzle, touching).size, 2);
  const sameRow = new Set([meow.key(2, 0), meow.key(2, 3)]);
  assert.equal(meow.findConflicts(puzzle, sameRow).size, 2);
  assert.equal(meow.isSolved(puzzle, new Set([meow.key(0, c0), meow.key(1, c1)])), false);

  const wrongCol = (c0 + 2) % puzzle.size;
  assert.deepEqual(meow.nextHint(puzzle, new Set([meow.key(0, wrongCol)])), { type: 'wrong', row: 0, col: wrongCol });
  assert.deepEqual(meow.nextHint(puzzle, new Set([meow.key(0, c0)])), { type: 'cat', row: 1, col: c1 });
  const blocked = meow.blockedCells(puzzle, new Set([meow.key(0, c0)]));
  assert.equal(blocked.has(meow.key(0, (c0 + 1) % puzzle.size)), true);
  assert.equal(blocked.has(meow.key(0, c0)), false);
});

function fill(board, cells, tone = 1) {
  cells.forEach(([r, c]) => { board[r][c] = tone; });
  return board;
}

test('blocks clears full rows and columns together and scores combos', () => {
  const state = blocks.createGame(42);
  const board = blocks.emptyBoard();
  for (let c = 0; c < 7; c += 1) board[0][c] = 2;
  for (let r = 1; r < 8; r += 1) board[r][7] = 3;
  const dot = { key: 'k', shape: 'dot', cells: [[0, 0]], tone: 1 };
  const start = { ...state, board, pieces: [dot, dot, dot], combo: 0, score: 0 };
  const result = blocks.place(start, 0, 0, 7);
  assert.ok(result);
  assert.equal(result.lines, 2);
  assert.equal(result.cleared.length, 15);
  assert.equal(result.state.board.flat().every((cell) => cell === 0), true);
  assert.equal(result.perfect, true);
  assert.equal(result.gained, 1 + 10 * 4 * 1 + 300);
  assert.equal(result.state.combo, 1);
  assert.equal(result.state.pieces[0], null);

  const next = { ...result.state, board: fill(fill(blocks.emptyBoard(), Array.from({ length: 7 }, (_, c) => [5, c])), [[7, 0]], 5) };
  const second = blocks.place(next, 1, 5, 7);
  assert.equal(second.combo, 2);
  assert.equal(second.gained, 1 + 10 * 1 * 2);
  const third = blocks.place(second.state, 2, 0, 0);
  assert.equal(third.combo, 0);
  assert.equal(third.state.pieces.filter(Boolean).length, 3);
});

test('blocks rejects overlaps and out-of-bounds drops and ends when nothing fits', () => {
  const state = blocks.createGame(7);
  const line = { key: 'l', shape: 'i5h', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], tone: 4 };
  const board = blocks.emptyBoard();
  board[3][3] = 1;
  assert.equal(blocks.canPlace(board, line, 3, 0), false);
  assert.equal(blocks.canPlace(board, line, 0, 4), false);
  assert.equal(blocks.canPlace(board, line, 0, 3), true);
  assert.equal(blocks.place({ ...state, board, pieces: [line, null, null] }, 0, 3, 0), null);

  // 棋盘格子交错占满，只留一个孤立空位：五连条放不下，游戏结束。
  const crowded = blocks.emptyBoard().map((row, r) => row.map((_, c) => ((r + c) % 2 === 0 ? 1 : 0)));
  const dot = { key: 'd', shape: 'dot', cells: [[0, 0]], tone: 2 };
  const played = blocks.place({ ...state, board: crowded, pieces: [dot, line, line] }, 0, 0, 1);
  assert.ok(played);
  assert.equal(played.state.over, true);
  assert.equal(blocks.previewClear(blocks.emptyBoard(), dot, 0, 0).length, 0);
  const almost = fill(blocks.emptyBoard(), Array.from({ length: 7 }, (_, c) => [2, c]));
  assert.equal(blocks.previewClear(almost, dot, 2, 7).length, 8);
});

test('blocks always deals three pieces and the first one fits when possible', () => {
  const rand = blocks.createRandom(5);
  const board = blocks.emptyBoard().map((row) => row.map(() => 1));
  board[0][0] = 0;
  const dealt = blocks.dealPieces(rand, board);
  assert.equal(dealt.length, 3);
  assert.equal(blocks.fitsAnywhere(board, dealt[0]), true);
  for (const piece of dealt) assert.ok(piece.tone >= 1 && piece.tone <= blocks.TONES);
});

test('blocks grants a tray refresh every 6 moves and avoids game over while refresh is available', () => {
  const dot = { key: 'd', shape: 'dot', cells: [[0, 0]], tone: 1 };
  const big = { key: 'b', shape: 'i5h', cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], tone: 2 };
  let state = blocks.createGame(9);
  assert.equal(state.refreshes, 0);

  // Place 6 single-cell pieces to earn 1 refresh
  for (let i = 0; i < blocks.REFRESH_EVERY; i += 1) {
    const res = blocks.place({ ...state, pieces: [dot, dot, dot] }, 0, 0, i);
    assert.ok(res);
    state = res.state;
    assert.equal(res.earnedRefresh, i === blocks.REFRESH_EVERY - 1);
  }
  assert.equal(state.moves, blocks.REFRESH_EVERY);
  assert.equal(state.refreshes, 1);

  // On a board with only 1 free cell left, an unplaceable remaining piece shouldn't end the game while a refresh exists
  const crowded = blocks.emptyBoard().map((row) => row.map(() => 1));
  crowded[0][0] = 0;
  crowded[0][1] = 0;
  const stuck = blocks.place({ ...state, board: crowded, pieces: [dot, big, big] }, 0, 0, 1);
  assert.ok(stuck);
  assert.equal(stuck.state.over, false);
  assert.equal(stuck.state.refreshes, 1);

  // Consuming the refresh replaces the tray with a fitting first piece
  const refreshed = blocks.refreshPieces(stuck.state);
  assert.ok(refreshed);
  assert.equal(refreshed.refreshes, 0);
  assert.equal(refreshed.over, false);
  assert.equal(blocks.fitsAnywhere(refreshed.board, refreshed.pieces[0]), true);
  assert.equal(blocks.refreshPieces(refreshed), null);
});
