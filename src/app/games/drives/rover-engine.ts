export const rooms = [
  { name: '沙发底的来球', map: ['..#.#..##', '....#...B', '...SG....', '.H..#....', '.##.#..##'] },
  { name: '扫地机的便车', map: ['....#...B', '.##.#.##.', '..V.#....', '....#..V.', 'H...#....'] },
  { name: '地毯另一头', map: ['...#..#..', '..SG..#.B', '...#V.#..', 'H..#..#V.', '.###..#..'] }
];
export const directions = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] } as const;
export type Direction = keyof typeof directions;
export const roomWidth = rooms[0].map[0].length;
export function newRoom(index = 0, previousSteps = 0) {
  const cells = rooms[index].map.join('');
  return { index, previousSteps, car: cells.indexOf('H'), slipper: cells.indexOf('S'), bridged: false,
    steps: 0, heading: 'right' as Direction, message: '', cleared: false };
}
export type RoverState = ReturnType<typeof newRoom>;
export function moveRover(s: RoverState, dir: Direction): RoverState {
  if (s.cleared) return s;
  const board = rooms[s.index].map;
  const [dx, dy] = directions[dir];
  const x = s.car % roomWidth + dx, y = Math.floor(s.car / roomWidth) + dy;
  const tile = board[y]?.[x];
  if (!tile || tile === '#' || (tile === 'G' && !s.bridged)) return s;
  let car = y * roomWidth + x, slipper = s.slipper, bridged = s.bridged, message = '';
  if (car === slipper) {
    const beyond = board[y + dy]?.[x + dx];
    if (!beyond || !['.', 'H', 'G'].includes(beyond)) return s;
    bridged = beyond === 'G';
    slipper = bridged ? -1 : (y + dy) * roomWidth + x + dx;
    message = bridged ? '拖鞋架成了桥' : '拖鞋向前滑了一格';
  }
  if (tile === 'V') {
    car = board.join('').indexOf('V') === car ? board.join('').lastIndexOf('V') : board.join('').indexOf('V');
    message = '搭上扫地机，抵达另一座充电台';
  }
  return { ...s, car, slipper, bridged, steps: s.steps + 1, heading: dir, message, cleared: tile === 'B' };
}
