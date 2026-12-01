export type Ship = { cell: number; bearing: number };
export const GRID = 5;
export const BEARINGS = ['上', '右', '下', '左'];
const vectors = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function ahead(ship: Ship, cell: number) {
  const [dx, dy] = vectors[ship.bearing];
  const col = cell % GRID - ship.cell % GRID;
  const row = Math.floor(cell / GRID) - Math.floor(ship.cell / GRID);
  return dx ? row === 0 && col * dx > 0 : col === 0 && row * dy > 0;
}

export function canLaunch(ship: Ship, fleet: Ship[]) {
  return !fleet.some(other => ahead(ship, other.cell));
}

export function fleetFor(seed: number): Ship[] {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; };
  const cells = Array.from({ length: GRID * GRID }, (_, cell) => ({ cell, weight: random() }))
    .sort((first, second) => first.weight - second.weight).slice(0, 19).map(item => item.cell);
  let waiting = cells.map(cell => ({ cell, bearing: 0 }));
  const fleet: Ship[] = [];
  while (waiting.length) {
    const options: { ship: Ship; weight: number }[] = [];
    for (const { cell } of waiting) {
      for (let bearing = 0; bearing < 4; bearing++) {
        const ship = { cell, bearing };
        if (canLaunch(ship, waiting)) options.push({ ship, weight: random() + fleet.filter(other => ahead(ship, other.cell)).length * 0.8 });
      }
    }
    options.sort((first, second) => second.weight - first.weight);
    fleet.push(options[0].ship);
    waiting = waiting.filter(ship => ship.cell !== options[0].ship.cell);
  }
  return fleet;
}

export type Unit = 'pulse' | 'frost' | 'prism';
export const units: Unit[] = ['pulse', 'frost', 'prism'];
export const pads = [[84, 108], [171, 114], [240, 152], [331, 112]];
export const route = [[-8, 172], [51, 172], [100, 193], [139, 164], [148, 90], [189, 65], [228, 88], [253, 185], [291, 198], [324, 172], [344, 95], [384, 73]];
const lengths = route.slice(1).map(([left, top], index) => Math.hypot(left - route[index][0], top - route[index][1]));
export const distance = lengths.reduce((total, length) => total + length, 0);
export function location(along: number) {
  let offset = Math.max(0, along);
  for (let index = 0; index < lengths.length; index++) {
    if (offset <= lengths[index]) {
      const part = offset / lengths[index];
      return route[index].map((value, axis) => value + (route[index + 1][axis] - value) * part);
    }
    offset -= lengths[index];
  }
  return route[route.length - 1];
}

type Tower = { unit: Unit; level: number; cooldown: number };
type Mote = { id: number; along: number; hp: number; max: number; slow: number };
export interface Beacon {
  wave: number; light: number; charge: number; phase: 'build' | 'running' | 'won' | 'lost';
  towers: (Tower | null)[]; motes: Mote[]; rays: { from: number; to: number[]; life: number; unit: Unit }[];
  spawned: number; clock: number;
}

export function beaconStart(): Beacon {
  return { wave: 0, light: 5, charge: 4, phase: 'build', towers: pads.map(() => null), motes: [], rays: [], spawned: 0, clock: 0 };
}

export function build(state: Beacon, pad: number, unit: Unit): Beacon {
  const tower = state.towers[pad];
  if (state.phase !== 'build' || !pads[pad] || state.charge < 2 || (tower && tower.level >= 3)) return state;
  return { ...state, charge: state.charge - 2, towers: state.towers.map((old, index) => index === pad ? { unit: old?.unit ?? unit, level: (old?.level ?? 0) + 1, cooldown: 0 } : old) };
}

export function nextWave(state: Beacon): Beacon {
  return state.phase === 'build' && state.towers.some(Boolean)
    ? { ...state, phase: 'running', wave: state.wave + 1, spawned: 0, clock: 0 } : state;
}

export function tick(state: Beacon, delta: number): Beacon {
  if (state.phase !== 'running') return state;
  const motes = state.motes.map(mote => ({ ...mote, along: mote.along + (44 + state.wave * 2) * delta * (mote.slow > 0 ? 0.52 : 1), slow: Math.max(0, mote.slow - delta) }));
  const rays = state.rays.map(ray => ({ ...ray, life: ray.life - delta })).filter(ray => ray.life > 0);
  let { clock, spawned, light } = state;
  clock -= delta;
  const count = 4 + state.wave;
  if (clock <= 0 && spawned < count) {
    spawned++;
    const hp = 2 + state.wave * 1.8 + (spawned === count ? state.wave : 0);
    motes.push({ id: spawned, along: 0, hp, max: hp, slow: 0 });
    clock = 0.94 - 0.06 * state.wave;
  }
  const towers = state.towers.map((tower, pad) => {
    if (!tower) return null;
    if (tower.cooldown > delta) return { ...tower, cooldown: tower.cooldown - delta };
    const nearby = motes.filter(mote => {
      const [left, top] = location(mote.along);
      return mote.hp > 0 && mote.along < distance && Math.hypot(left - pads[pad][0], top - pads[pad][1]) < (tower.unit === 'frost' ? 90 : 82);
    }).sort((first, second) => second.along - first.along);
    if (!nearby.length) return { ...tower, cooldown: 0 };
    for (const target of nearby.slice(0, tower.unit === 'prism' ? 2 : 1)) {
      target.hp -= (tower.unit === 'pulse' ? 1.8 : 1) * (0.5 + tower.level * 0.5);
      if (tower.unit === 'frost') target.slow = 1.5;
      rays.push({ from: pad, to: location(target.along), life: 0.2, unit: tower.unit });
    }
    return { ...tower, cooldown: tower.unit === 'pulse' ? 0.48 : 0.58 };
  });
  const survivors = motes.filter(mote => {
    if (mote.hp > 0 && mote.along >= distance) light--;
    return mote.hp > 0 && mote.along < distance;
  });
  const clear = spawned === count && !survivors.length;
  return { ...state, towers, rays, spawned, clock, light: Math.max(0, light), motes: survivors,
    charge: state.charge + (clear ? 3 : 0), phase: light <= 0 ? 'lost' : clear ? state.wave === 5 ? 'won' : 'build' : 'running' };
}
