/** 一只猫一格：每行、每列、每个色区各一只猫，猫与猫不能相邻（含斜角）。关卡由种子确定，保证唯一解。 */

const SIZES = [5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 10];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sizeForLevel(level) {
  return SIZES[Math.min(SIZES.length - 1, Math.max(0, level - 1))];
}

function shuffle(list, rand) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** 每行一只猫且上下行不相邻：返回第 r 行猫所在列。 */
function randomCats(size, rand) {
  const cols = [];
  const used = new Set();
  const place = (row) => {
    if (row === size) return true;
    for (const col of shuffle([...Array(size).keys()], rand)) {
      if (used.has(col) || (row > 0 && Math.abs(cols[row - 1] - col) < 2)) continue;
      used.add(col); cols[row] = col;
      if (place(row + 1)) return true;
      used.delete(col);
    }
    return false;
  };
  place(0);
  return cols;
}

function growRegions(size, cats, rand) {
  const regions = Array.from({ length: size }, () => Array(size).fill(-1));
  const frontier = cats.map((col, row) => { regions[row][col] = row; return [[row, col]]; });
  const sizes = Array(size).fill(1);
  let remaining = size * size - size;
  while (remaining > 0) {
    // 小色区优先生长，偶尔随机，让色区大小均衡又不呆板。
    const order = [...Array(size).keys()].filter((id) => frontier[id].length).sort((a, b) => sizes[a] - sizes[b]);
    const id = rand() < 0.6 ? order[0] : order[Math.floor(rand() * order.length)];
    const list = frontier[id];
    const index = Math.floor(rand() * list.length);
    const [r, c] = list[index];
    const options = neighbours(size, r, c).filter(([nr, nc]) => regions[nr][nc] < 0);
    if (!options.length) { list.splice(index, 1); continue; }
    const [nr, nc] = options[Math.floor(rand() * options.length)];
    regions[nr][nc] = id;
    sizes[id] += 1;
    list.push([nr, nc]);
    remaining -= 1;
  }
  return regions;
}

function neighbours(size, r, c) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dr, dc]) => [r + dr, c + dc]).filter(([nr, nc]) => nr >= 0 && nc >= 0 && nr < size && nc < size);
}

function solve(regions, limit = 2) {
  const size = regions.length;
  const usedCols = new Set();
  const usedRegions = new Set();
  const cols = [];
  const found = [];
  const walk = (row) => {
    if (found.length >= limit) return;
    if (row === size) { found.push([...cols]); return; }
    for (let col = 0; col < size; col += 1) {
      const region = regions[row][col];
      if (usedCols.has(col) || usedRegions.has(region) || (row > 0 && Math.abs(cols[row - 1] - col) < 2)) continue;
      usedCols.add(col); usedRegions.add(region); cols[row] = col;
      walk(row + 1);
      usedCols.delete(col); usedRegions.delete(region);
    }
  };
  walk(0);
  return found;
}

/** 计数解（最多 limit 个），用于保证唯一解。 */
function countSolutions(regions, limit = 2) {
  return solve(regions, limit).length;
}

function staysConnected(regions, id, without) {
  const size = regions.length;
  const cells = [];
  for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) if (regions[r][c] === id && !(r === without[0] && c === without[1])) cells.push([r, c]);
  if (!cells.length) return false;
  const seen = new Set([cells[0][0] * 64 + cells[0][1]]);
  const queue = [cells[0]];
  while (queue.length) {
    const [r, c] = queue.pop();
    for (const [nr, nc] of neighbours(size, r, c)) {
      const k = nr * 64 + nc;
      if (regions[nr][nc] !== id || seen.has(k) || (nr === without[0] && nc === without[1])) continue;
      seen.add(k); queue.push([nr, nc]);
    }
  }
  return seen.size === cells.length;
}

/** 有第二个解时，把它的一只猫所在格划给相邻色区，直到只剩唯一解。 */
function makeUnique(regions, solution, rand) {
  const size = regions.length;
  for (let step = 0; step < 120; step += 1) {
    const solutions = solve(regions, 2);
    const other = solutions.find((cols) => cols.some((col, row) => col !== solution[row]));
    if (!other) return true;
    const rows = shuffle(other.map((col, row) => row).filter((row) => other[row] !== solution[row]), rand);
    let moved = false;
    for (const row of rows) {
      const cell = [row, other[row]];
      const from = regions[row][other[row]];
      if (!staysConnected(regions, from, cell)) continue;
      const targets = shuffle(neighbours(size, row, other[row]).map(([r, c]) => regions[r][c]).filter((id) => id !== from), rand);
      if (!targets.length) continue;
      regions[row][other[row]] = targets[0];
      moved = true;
      break;
    }
    if (!moved) return false;
  }
  return false;
}

function createPuzzle(level) {
  const size = sizeForLevel(level);
  const rand = mulberry32(level * 7919 + 17);
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const cats = randomCats(size, rand);
    const regions = growRegions(size, cats, rand);
    if (makeUnique(regions, cats, rand)) return { level, size, regions, solution: cats };
  }
  throw new Error(`无法生成第 ${level} 关`);
}

function key(row, col) { return row * 64 + col; }

/** 返回互相冲突的猫所在格（行、列、色区重复或相邻）。 */
function findConflicts(puzzle, cats) {
  const bad = new Set();
  const list = [...cats].map((value) => [Math.floor(value / 64), value % 64]);
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const [r1, c1] = list[i];
      const [r2, c2] = list[j];
      if (r1 === r2 || c1 === c2 || puzzle.regions[r1][c1] === puzzle.regions[r2][c2] || (Math.abs(r1 - r2) < 2 && Math.abs(c1 - c2) < 2)) {
        bad.add(key(r1, c1)); bad.add(key(r2, c2));
      }
    }
  }
  return bad;
}

function isSolved(puzzle, cats) {
  if (cats.size !== puzzle.size) return false;
  return findConflicts(puzzle, cats).size === 0;
}

/** 提示：先指出放错的猫，否则给出一只正确的猫。 */
function nextHint(puzzle, cats) {
  for (const value of cats) {
    const row = Math.floor(value / 64);
    const col = value % 64;
    if (puzzle.solution[row] !== col) return { type: 'wrong', row, col };
  }
  for (let row = 0; row < puzzle.size; row += 1) {
    if (!cats.has(key(row, puzzle.solution[row]))) return { type: 'cat', row, col: puzzle.solution[row] };
  }
  return null;
}

/** 自动标记：被已放置的猫排除的格子。 */
function blockedCells(puzzle, cats) {
  const blocked = new Set();
  for (const value of cats) {
    const row = Math.floor(value / 64);
    const col = value % 64;
    for (let r = 0; r < puzzle.size; r += 1) {
      for (let c = 0; c < puzzle.size; c += 1) {
        if (r === row && c === col) continue;
        if (r === row || c === col || puzzle.regions[r][c] === puzzle.regions[row][col] || (Math.abs(r - row) < 2 && Math.abs(c - col) < 2)) blocked.add(key(r, c));
      }
    }
  }
  return blocked;
}

module.exports = { sizeForLevel, createPuzzle, countSolutions, findConflicts, isSolved, nextHint, blockedCells, key };
