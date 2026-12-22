/** 一只猫一格：每行、每列、每个色区各一只猫，猫与猫不能相邻（含斜角）。关卡由种子确定，保证唯一解。 */

/** 前 24 关的题面与历史最佳用时绑定，尺寸和随机序列都不能改。 */
const CLASSIC_LEVELS = 24;
const SIZES = [5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8, 8, 9];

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

const CHAPTER_SIZE = 12;
/** sizes 逐关给出棋盘边长；water 为水洼格数，sleepers 为开局就睡在盘上的猫，winding 为狭长色块。 */
const CHAPTERS = [
  { name: '窗台' },
  { name: '屋檐' },
  { name: '鱼塘', sizes: [6, 6, 7, 7, 7, 8, 8, 8, 8, 9, 9, 9], water: [3, 7] },
  { name: '懒猫巷', sizes: [8, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 10], sleepers: [1, 1] },
  { name: '藤架', sizes: [7, 7, 8, 8, 8, 8, 9, 9, 9, 9, 10, 10], winding: true },
  { name: '雨巷', sizes: [8, 8, 8, 9, 9, 9, 9, 9, 10, 10, 10, 10], water: [5, 10], sleepers: [1, 1] },
  { name: '灯塔', sizes: [8, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10] },
  { name: '温泉', sizes: [8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 10, 10], water: [7, 14], winding: true },
  { name: '屋顶夜市', sizes: [9, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 10], winding: true, sleepers: [1, 1] },
  { name: '云海', sizes: Array(12).fill(10), water: [4, 8] }
];
const MAIN_LEVELS = CHAPTERS.length * CHAPTER_SIZE;

function chapterOf(level) {
  return Math.floor((Math.max(1, level) - 1) / CHAPTER_SIZE);
}

function getChapter(index) {
  const spec = CHAPTERS[index];
  return { index, name: spec ? spec.name : `漫游 ${index - CHAPTERS.length + 1}`,
    first: index * CHAPTER_SIZE + 1, last: (index + 1) * CHAPTER_SIZE };
}

/** 主线章节全部展示；主线之后是无尽漫游，解锁到哪章就展示到哪章。 */
function chapterCount(unlocked) {
  return Math.max(CHAPTERS.length, chapterOf(unlocked) + 1);
}

function levelSpec(level) {
  if (level <= CLASSIC_LEVELS) return { size: SIZES[Math.min(SIZES.length - 1, Math.max(0, level - 1))], water: 0, sleepers: 0, winding: false };
  if (level > MAIN_LEVELS) return { size: 10, water: 0, sleepers: 0, winding: false };
  const spec = CHAPTERS[chapterOf(level)];
  const step = (level - 1) % CHAPTER_SIZE;
  const ramp = (range) => range ? Math.round(range[0] + ((range[1] - range[0]) * step) / (CHAPTER_SIZE - 1)) : 0;
  return { size: spec.sizes[step], water: ramp(spec.water), sleepers: ramp(spec.sleepers), winding: !!spec.winding };
}

function sizeForLevel(level) {
  return levelSpec(level).size;
}

/** 三星用时（秒），按棋盘大小放宽；两倍以内两星，通关即一星。 */
const STAR_TIMES = { 5: 30, 6: 60, 7: 100, 8: 160, 9: 240, 10: 330 };

function starsFor(level, seconds) {
  if (!seconds) return 0;
  const target = STAR_TIMES[sizeForLevel(level)];
  return seconds <= target ? 3 : seconds <= target * 2 ? 2 : 1;
}

function starTime(level) {
  return STAR_TIMES[sizeForLevel(level)];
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

function growRegions(size, cats, rand, winding = false) {
  const regions = Array.from({ length: size }, () => Array(size).fill(-1));
  const frontier = cats.map((col, row) => { regions[row][col] = row; return [[row, col]]; });
  const sizes = Array(size).fill(1);
  let remaining = size * size - size;
  while (remaining > 0) {
    // 小色区优先生长，偶尔随机，让色区大小均衡又不呆板。
    const order = [...Array(size).keys()].filter((id) => frontier[id].length).sort((a, b) => sizes[a] - sizes[b]);
    const id = rand() < 0.6 ? order[0] : order[Math.floor(rand() * order.length)];
    const list = frontier[id];
    // 狭长色块沿最新一格继续蔓延；短路求值保证经典关卡的随机序列不变。
    const index = winding && rand() < 0.82 ? list.length - 1 : Math.floor(rand() * list.length);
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

/** 逐行回溯，按列序产出解。色块若在其最后一行仍没有猫就提前剪枝，不改变解的顺序。 */
function solve(regions, limit = 2) {
  const size = regions.length;
  const lastRow = Array(size).fill(0);
  regions.forEach((line, row) => line.forEach((id) => { if (id >= 0) lastRow[id] = row; }));
  const due = Array(size).fill(0);
  lastRow.forEach((last, id) => { for (let row = last; row < size; row += 1) due[row] |= 1 << id; });
  const cols = [];
  const found = [];
  const walk = (row, usedCols, usedRegions) => {
    if (row === size) { found.push([...cols]); return; }
    const line = regions[row];
    for (let col = 0; col < size && found.length < limit; col += 1) {
      const region = line[col];
      if (region < 0 || usedCols & (1 << col) || usedRegions & (1 << region) || (row > 0 && Math.abs(cols[row - 1] - col) < 2)) continue;
      const nextRegions = usedRegions | (1 << region);
      if (due[row] & ~nextRegions) continue;
      cols[row] = col;
      walk(row + 1, usedCols | (1 << col), nextRegions);
    }
  };
  walk(0, 0, 0);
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

/** 把不放猫的格子改成水洼（-1）。只会减少可选位置，因此唯一解不变；色块仍保持相连。 */
function floodCells(regions, cats, count, rand) {
  const size = regions.length;
  const cells = shuffle([...Array(size * size).keys()], rand);
  let left = count;
  for (const cell of cells) {
    if (!left) break;
    const row = Math.floor(cell / size);
    const col = cell % size;
    const id = regions[row][col];
    if (cats[row] === col || !staysConnected(regions, id, [row, col])) continue;
    if (regions.flat().filter((value) => value === id).length < 3) continue;
    if (neighbours(size, row, col).some(([r, c]) => regions[r][c] < 0)) continue;
    regions[row][col] = -1;
    left -= 1;
  }
}

/** 第 25–120 关离线选好的种子序号，保证一次生成成功；调整 CHAPTERS 参数后需重新搜索。 */
const SEEDS = [
  4, 6, 9, 4, 27, 27, 26, 52, 48, 76, 39, 23,
  46, 44, 35, 122, 35, 5, 114, 96, 282, 126, 37, 180,
  22, 8, 58, 34, 56, 15, 126, 30, 34, 61, 213, 85,
  38, 3, 28, 61, 170, 162, 165, 146, 74, 116, 65, 62,
  75, 8, 45, 101, 40, 99, 213, 48, 20, 153, 159, 12,
  51, 42, 69, 31, 103, 39, 98, 34, 243, 118, 163, 28,
  143, 28, 61, 67, 19, 144, 73, 109, 110, 76, 108, 198,
  149, 193, 57, 31, 176, 97, 2, 81, 11, 206, 76, 101
];

function attempt(level, spec, rand) {
  const { size, water, sleepers, winding } = spec;
  const cats = randomCats(size, rand);
  const regions = growRegions(size, cats, rand, winding);
  if (!makeUnique(regions, cats, rand)) return null;
  if (water) floodCells(regions, cats, water, rand);
  const rows = sleepers ? shuffle([...Array(size).keys()], rand).slice(0, sleepers) : [];
  return { level, size, regions, solution: cats, sleepers: rows.map((row) => key(row, cats[row])) };
}

function seededPuzzle(level, seed) {
  return attempt(level, levelSpec(level), mulberry32(level * 7919 + 17 + seed * 104729));
}

/** 漫游关由主线 10×10 棋盘旋转、镜像并重排色块得到，沿用原题的唯一解。 */
function roamingPuzzle(level) {
  const rand = mulberry32(level * 7919 + 17);
  const pool = [];
  for (let id = CLASSIC_LEVELS + 1; id <= MAIN_LEVELS; id += 1) if (sizeForLevel(id) === 10) pool.push(id);
  const base = createPuzzle(pool[Math.floor(rand() * pool.length)]);
  const size = base.size;
  const symmetry = Math.floor(rand() * 8);
  const map = (row, col) => {
    const [r, c] = symmetry & 4 ? [col, row] : [row, col];
    return [symmetry & 1 ? size - 1 - r : r, symmetry & 2 ? size - 1 - c : c];
  };
  const names = shuffle([...Array(size).keys()], rand);
  const regions = Array.from({ length: size }, () => Array(size).fill(-1));
  const solution = Array(size).fill(0);
  base.regions.forEach((line, row) => line.forEach((id, col) => {
    const [r, c] = map(row, col);
    regions[r][c] = id < 0 ? -1 : names[id];
    if (base.solution[row] === col) solution[r] = c;
  }));
  const sleepers = base.sleepers.map((cell) => key(...map(Math.floor(cell / 64), cell % 64)));
  return { level, size, regions, solution, sleepers };
}

function createPuzzle(level) {
  if (level > MAIN_LEVELS) return roamingPuzzle(level);
  if (level > CLASSIC_LEVELS) {
    const puzzle = seededPuzzle(level, SEEDS[level - CLASSIC_LEVELS - 1]);
    if (!puzzle) throw new Error(`无法生成第 ${level} 关`);
    return puzzle;
  }
  const rand = mulberry32(level * 7919 + 17);
  for (let count = 0; count < 200; count += 1) {
    const puzzle = attempt(level, levelSpec(level), rand);
    if (puzzle) return puzzle;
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
        if ((r === row && c === col) || puzzle.regions[r][c] < 0) continue;
        if (r === row || c === col || puzzle.regions[r][c] === puzzle.regions[row][col] || (Math.abs(r - row) < 2 && Math.abs(c - col) < 2)) blocked.add(key(r, c));
      }
    }
  }
  return blocked;
}

module.exports = { CHAPTER_SIZE, chapterOf, chapterCount, getChapter, starsFor, starTime, sizeForLevel, createPuzzle, countSolutions, findConflicts, isSolved, nextHint, blockedCells, key };
