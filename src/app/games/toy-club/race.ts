export const TABLE_WIDTH = 1000;
export const TABLE_HEIGHT = 580;
/** Half width of the printed asphalt; cars can ride the kerb up to LANE_LIMIT. */
export const ROAD_HALF = 56;
export const OFF_ROAD = 46;
export const LANE_LIMIT = 54;
/** Barrier offset from the centre line (3D walls). */
export const WALL = ROAD_HALF + 8;
/** Offset of the two slot-car grooves printed on the kit. */
export const GROOVE = 20;

export const ITEMS = {
  R: { name: '木尺跳台', effect: '对准木尺腾空，落地加速' },
  T: { name: '闪电胶带', effect: '压过胶带，获得一段冲刺' },
  B: { name: '橡皮弯道', effect: '绕过橡皮，在内线贴弯' },
  S: { name: '回形针弹射器', effect: '勾住弹簧，弹向另一侧车道并冲刺' }
} as const;

export type Item = keyof typeof ITEMS;
export type Point = { x: number; y: number };
export type Sample = Point & { angle: number; distance: number };
export type HazardKind = 'puddle' | 'block';
type Spot = { k: number; lane: number };

export type MapId = 'desk' | 'kitchen' | 'playroom';
export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  laps: number;
  /** Rival pace multiplier. */
  pace: number;
  accent: string;
  knots: [number, number][];
  slotKnots: [number, number, number];
  slotLanes: [number, number, number];
  slotNames: [string, string, string];
  /** Knot displacement when the slot holds an eraser bend. */
  bendOffsets: [number, number][];
  batteries: Spot[];
  hazards: (Spot & { kind: HazardKind })[];
  defaultBuild: string;
}

export const MAPS: MapDef[] = [
  {
    id: 'desk',
    name: '书桌巡回赛',
    subtitle: '切割垫上的入门赛道',
    laps: 3,
    pace: 0.9,
    accent: '#ec6048',
    knots: [
      [386, 458],
      [568, 458],
      [765, 462],
      [866, 365],
      [874, 209],
      [768, 112],
      [648, 132],
      [520, 205],
      [400, 146],
      [286, 122],
      [150, 168],
      [118, 318],
      [222, 432]
    ],
    slotKnots: [3, 6, 9],
    slotLanes: [18, -16, 16],
    slotNames: ['右直道', '上弯道', '左弯道'],
    bendOffsets: [
      [-29, -20],
      [-4, 44],
      [24, 38]
    ],
    batteries: [
      { k: 1.1, lane: -24 },
      { k: 4.5, lane: 22 },
      { k: 7.6, lane: 0 },
      { k: 10.5, lane: -22 }
    ],
    hazards: [],
    defaultBuild: 'RTB'
  },
  {
    id: 'kitchen',
    name: '厨房餐台',
    subtitle: '长直道冲刺，小心洒出的果汁',
    laps: 3,
    pace: 0.96,
    accent: '#e0873a',
    knots: [
      [300, 472],
      [520, 482],
      [740, 470],
      [880, 400],
      [902, 270],
      [830, 150],
      [700, 108],
      [590, 170],
      [520, 280],
      [410, 325],
      [300, 280],
      [236, 160],
      [140, 118],
      [76, 240],
      [130, 400]
    ],
    slotKnots: [1, 6, 10],
    slotLanes: [-18, 16, 18],
    slotNames: ['长直道', '冰箱弯', '砧板弯'],
    bendOffsets: [
      [0, -40],
      [0, 40],
      [30, -30]
    ],
    batteries: [
      { k: 2.3, lane: -24 },
      { k: 5.5, lane: 0 },
      { k: 8.2, lane: 24 },
      { k: 11.5, lane: 0 },
      { k: 14.2, lane: 22 }
    ],
    hazards: [
      { k: 4.5, lane: 20, kind: 'puddle' },
      { k: 12.5, lane: -18, kind: 'puddle' }
    ],
    defaultBuild: 'TRB'
  },
  {
    id: 'playroom',
    name: '游戏房地毯',
    subtitle: '急弯连环，积木挡道',
    laps: 4,
    pace: 1.03,
    accent: '#8f6ff0',
    knots: [
      [200, 486],
      [420, 494],
      [590, 452],
      [712, 372],
      [830, 462],
      [924, 352],
      [870, 170],
      [740, 108],
      [600, 160],
      [470, 108],
      [330, 150],
      [318, 252],
      [196, 300],
      [96, 394]
    ],
    slotKnots: [1, 6, 10],
    slotLanes: [16, -18, 16],
    slotNames: ['积木直道', '皮球弯', '蜡笔弯'],
    bendOffsets: [
      [0, -40],
      [-35, 25],
      [20, 40]
    ],
    batteries: [
      { k: 2.0, lane: -26 },
      { k: 4.5, lane: 0 },
      { k: 7.5, lane: 24 },
      { k: 11.0, lane: -24 },
      { k: 13.2, lane: 0 }
    ],
    hazards: [
      { k: 3.0, lane: 22, kind: 'block' },
      { k: 8.5, lane: -22, kind: 'block' },
      { k: 12.3, lane: 16, kind: 'puddle' }
    ],
    defaultBuild: 'TBR'
  }
];

export const mapIndex = (id: MapId) => MAPS.findIndex((m) => m.id === id);

export type Track = {
  samples: Sample[];
  length: number;
  slots: { distance: number; lane: number; item: Item }[];
  batteries: { id: number; distance: number; lane: number }[];
  hazards: { distance: number; lane: number; kind: HazardKind }[];
};
export type Controls = { gas: boolean; brake: boolean; left: boolean; right: boolean; drift: boolean; nitro: boolean };
export type Phase = 'ready' | 'countdown' | 'racing' | 'paused' | 'finished';
export const emptyControls = (): Controls => ({ gas: false, brake: false, left: false, right: false, drift: false, nitro: false });

export const codeFor = (map: MapDef, layout: string) => 'RC-' + (mapIndex(map.id) + 1) + layout;
export function decodeLayout(code: string): { map: number; layout: string } | null {
  const match = /^(?:RC-?)?([1-9])?([RTBS]{3})$/.exec(code.trim().toUpperCase());
  if (!match) return null;
  const map = match[1] ? Number(match[1]) - 1 : 0;
  return map < MAPS.length ? { map, layout: match[2] } : null;
}

export function timeLabel(seconds: number) {
  const hundredths = Math.floor(seconds * 100);
  return Math.floor(hundredths / 6000) + ':' + String(Math.floor(hundredths / 100) % 60).padStart(2, '0') + '.' + String(hundredths % 100).padStart(2, '0');
}

const SPAN = 36;
const SMOOTHING = 220;

// A closed Catmull–Rom spline is sampled by arc length, so a given speed covers
// the same physical distance on tight bends and long straights.
export function buildTrack(map: MapDef, layout: string): Track {
  const knots = map.knots.map(([x, y]) => [x, y]);
  map.slotKnots.forEach((index, slot) => {
    if (layout[slot] === 'B') {
      knots[index][0] += map.bendOffsets[slot][0];
      knots[index][1] += map.bendOffsets[slot][1];
    }
  });
  const raw: Point[] = [];
  for (let index = 0; index < knots.length; index++) {
    const knot = (delta: number) => knots[(index + delta + knots.length) % knots.length];
    const a = knot(-1),
      b = knot(0),
      c = knot(1),
      d = knot(2);
    for (let step = 0; step < SPAN; step++) {
      const t = step / SPAN;
      const value = (axis: number) =>
        0.5 * (2 * b[axis] + (-a[axis] + c[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (-a[axis] + 3 * b[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      raw.push({ x: value(0), y: value(1) });
    }
  }
  // Relax the polyline so no hairpin is tighter than the widened road.
  let points = raw;
  for (let pass = 0; pass < SMOOTHING; pass++) {
    points = points.map((p, i) => {
      const prev = points[(i - 1 + points.length) % points.length],
        next = points[(i + 1) % points.length];
      return { x: (prev.x + 2 * p.x + next.x) / 4, y: (prev.y + 2 * p.y + next.y) / 4 };
    });
  }
  const samples: Sample[] = [];
  const knotDistances: number[] = [];
  let length = 0;
  points.forEach((p, i) => {
    if (i) length += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    if (i % SPAN === 0) knotDistances.push(length);
    samples.push({ ...p, angle: 0, distance: length });
  });
  samples.forEach((s, index) => {
    const next = samples[(index + 1) % samples.length];
    s.angle = Math.atan2(next.y - s.y, next.x - s.x);
  });
  const last = samples[samples.length - 1],
    first = samples[0];
  length += Math.hypot(first.x - last.x, first.y - last.y);
  samples.push({ ...first, distance: length });
  knotDistances.push(length);
  const at = (k: number) => {
    const i = Math.floor(k) % knots.length;
    return knotDistances[i] + (knotDistances[i + 1] - knotDistances[i]) * (k - Math.floor(k));
  };
  return {
    samples,
    length,
    slots: map.slotKnots.map((knot, slot) => ({ distance: knotDistances[knot], lane: map.slotLanes[slot], item: layout[slot] as Item })),
    batteries: map.batteries.flatMap((spot, row) => [0, 1, 2].map((i) => ({ id: row * 3 + i, distance: at(spot.k) + i * 24, lane: spot.lane }))),
    hazards: map.hazards.map((h) => ({ distance: at(h.k), lane: h.lane, kind: h.kind }))
  };
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const turn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function positionAt(track: Track, distance: number, lane = 0) {
  const local = ((distance % track.length) + track.length) % track.length;
  let low = 0,
    high = track.samples.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (track.samples[mid].distance <= local) low = mid;
    else high = mid;
  }
  const a = track.samples[low],
    b = track.samples[high];
  const t = (local - a.distance) / (b.distance - a.distance);
  const angle = a.angle + turn(b.angle - a.angle) * t;
  return {
    x: a.x + (b.x - a.x) * t - Math.sin(angle) * lane,
    y: a.y + (b.y - a.y) * t + Math.cos(angle) * lane,
    angle
  };
}

const curvature = (track: Track, distance: number, reach: number) => turn(positionAt(track, distance + reach).angle - positionAt(track, distance).angle) / reach;

export const RIVALS = [
  { name: '闪电豆', color: '#5fc9e0', number: '8', skill: 1 },
  { name: '橡皮鸭', color: '#f5bf51', number: '3', skill: 0.975 },
  { name: '夜行者', color: '#8f7bd8', number: '5', skill: 0.95 }
] as const;
// Two-by-two grid behind the line; the player starts last.
const GRID = [
  { distance: -10, lane: -22 },
  { distance: -10, lane: 22 },
  { distance: -50, lane: -22 }
];
export const PLAYER = { name: '你', color: '#ec6048', number: '7' };

function freshRival(index: number) {
  return {
    ...RIVALS[index],
    distance: GRID[index].distance,
    lane: GRID[index].lane,
    home: GRID[index].lane,
    speed: 0,
    yaw: 0,
    wander: 1 + index * 0.6,
    offset: 0,
    finish: null as number | null
  };
}
export type Rival = ReturnType<typeof freshRival>;
export type Result = { name: string; color: string; number: string; time: number; player: boolean };

export function freshRace(map: MapDef) {
  return {
    phase: 'ready' as Phase,
    laps: map.laps,
    pace: map.pace,
    countdown: 0,
    gasHeld: 0,
    stall: 0,
    distance: -50,
    lane: 22,
    lateralSpeed: 0,
    speed: 0,
    elapsed: 0,
    lap: 1,
    lapTimes: [] as number[],
    lastSplit: 0,
    rivals: RIVALS.map((_, i) => freshRival(i)),
    boost: 0,
    nitro: 0.25,
    nitroOn: false,
    jump: 0,
    drift: 0,
    driftDir: 0,
    spin: 0,
    yaw: 0,
    picked: new Set<number>(),
    event: '',
    eventTime: 0,
    eventTone: 'info' as 'info' | 'good' | 'bad',
    /** Bumped on every negative event so the UI can trigger haptics. */
    jolts: 0,
    shake: 0,
    place: 4,
    results: [] as Result[]
  };
}
export type Race = ReturnType<typeof freshRace>;

/** Drift charge needed for the blue and orange mini-turbo. */
export const DRIFT_TIERS = [0.45, 1.1] as const;
export const driftTier = (drift: number) => (drift >= DRIFT_TIERS[1] ? 2 : drift >= DRIFT_TIERS[0] ? 1 : 0);

function signal(race: Race, event: string, tone: Race['eventTone'] = 'info') {
  race.event = event;
  race.eventTone = tone;
  race.eventTime = 1.25;
  if (tone === 'bad') race.jolts++;
}

export function startCountdown(race: Race) {
  race.phase = 'countdown';
  race.countdown = 3;
  race.gasHeld = 0;
}

export function livePlace(race: Race) {
  return 1 + race.rivals.filter((r) => r.distance > race.distance).length;
}

function moveRivals(track: Track, race: Race, dt: number) {
  const total = race.laps * track.length;
  for (const rv of race.rivals) {
    const curve = curvature(track, rv.distance + 10, 45);
    const bend = Math.min(1, Math.abs(curve) * 70);
    const gap = race.distance - rv.distance;
    const rubber = clamp(gap / 650, -0.14, 0.12);
    const cruise = rv.finish === null ? race.pace * rv.skill * (246 - 80 * bend) * (1 + rubber) : 120;
    rv.speed += clamp(cruise - rv.speed, -280 * dt, 120 * dt);
    rv.wander -= dt;
    if (rv.wander <= 0) {
      rv.wander = 1.4 + Math.random() * 2;
      rv.offset = (Math.random() - 0.5) * 36;
    }
    const want = clamp(rv.home * 0.4 + rv.offset + Math.sign(curve) * bend * 30, -42, 42);
    const before = rv.lane;
    rv.lane += (want - rv.lane) * (1 - Math.exp(-1.8 * dt));
    rv.yaw += (clamp(((rv.lane - before) / Math.max(dt, 1e-4)) * 0.012, -0.32, 0.32) - rv.yaw) * (1 - Math.exp(-6 * dt));
    const step = rv.speed * clamp(1 / (1 - curve * rv.lane), 0.85, 1.2) * dt;
    if (rv.finish === null && rv.distance + step >= total) rv.finish = race.elapsed + ((total - rv.distance) / step) * dt;
    rv.distance += step;
  }
  // Keep the pack from stacking on top of each other.
  for (const a of race.rivals)
    for (const b of race.rivals) {
      if (a === b || Math.abs(a.distance - b.distance) > 30 || Math.abs(a.lane - b.lane) > 20) continue;
      const side = a.lane >= b.lane ? 1 : -1;
      a.lane = clamp(a.lane + side * 0.5, -LANE_LIMIT + 8, LANE_LIMIT - 8);
      if (a.distance < b.distance) a.speed = Math.min(a.speed, b.speed);
    }
}

function collide(race: Race) {
  for (const rv of race.rivals) {
    const along = rv.distance - race.distance;
    const across = rv.lane - race.lane;
    if (Math.abs(along) > 30 || Math.abs(across) > 19 || race.jump > 0) continue;
    const push = (19 - Math.abs(across)) / 2;
    const side = across >= 0 ? 1 : -1;
    race.lane -= side * push;
    rv.lane += side * push;
    race.lateralSpeed = -side * 40;
    if (along > 0 && race.speed > rv.speed) {
      race.speed = rv.speed * 0.92;
      rv.speed += 18;
    } else if (along <= 0 && rv.speed > race.speed) {
      rv.speed = race.speed * 0.92;
      race.speed += 18;
    }
    if (race.eventTime < 0.6) signal(race, '碰撞 · ' + rv.name, 'bad');
    race.shake = 0.25;
  }
}

export function tick(track: Track, race: Race, input: Controls, dt: number) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    race.gasHeld = input.gas ? race.gasHeld + dt : 0;
    if (race.countdown <= 0) {
      race.countdown = 0;
      race.phase = 'racing';
      if (race.gasHeld > 0 && race.gasHeld < 0.8) {
        race.boost = 1.1;
        race.speed = 140;
        signal(race, '完美起步！', 'good');
      } else if (race.gasHeld >= 0.8) {
        race.stall = 0.8;
        signal(race, '油门太早 · 车轮打滑', 'bad');
      } else signal(race, 'GO!', 'good');
    }
    return;
  }
  if (race.phase !== 'racing') return;
  const curve = curvature(track, race.distance, 20);
  const steering = Number(input.right) - Number(input.left);
  const offRoad = Math.abs(race.lane) > OFF_ROAD;
  race.nitroOn = input.nitro && race.nitro > 0 && race.stall === 0 && race.spin === 0;
  if (race.nitroOn) race.nitro = Math.max(0, race.nitro - dt * 0.42);
  const boosted = race.boost > 0 || race.nitroOn;
  const sliding = input.drift && !!steering && race.speed > 70 && race.jump === 0 && race.spin === 0;
  const maxSpeed = race.nitroOn ? 300 : race.boost > 0 ? 275 : 210;
  const accel = race.stall > 0 || race.spin > 0 ? 0 : input.gas || race.nitroOn ? (race.nitroOn ? 260 : 160) : -45;
  race.speed = clamp(race.speed + accel * dt - (input.brake ? 260 : 0) * dt - (offRoad && race.speed > 95 && race.jump === 0 ? 230 : 0) * dt - (race.spin > 0 ? 160 : 0) * dt, 0, Math.max(maxSpeed, race.speed - 120 * dt));
  if (boosted && !input.brake && race.stall === 0) race.speed = Math.max(race.nitroOn ? 250 : 238, race.speed);
  if (sliding) {
    if (!race.driftDir) race.driftDir = steering;
    race.drift = Math.min(1.5, race.drift + dt * (Math.abs(curve) > 0.002 ? 1.6 : 0.5));
  } else if (race.drift > 0) {
    const tier = offRoad ? 0 : driftTier(race.drift);
    if (tier) {
      race.boost = Math.max(race.boost, tier === 2 ? 1.25 : 0.65);
      race.nitro = Math.min(1, race.nitro + (tier === 2 ? 0.12 : 0.05));
      signal(race, tier === 2 ? '超级漂移冲刺！' : '漂移冲刺', 'good');
    }
    race.drift = 0;
    race.driftDir = 0;
  }
  // The slot guides the heading; the driver can cross either groove and cut the
  // inside of each bend. Centrifugal force and a soft verge reward anticipation.
  const outward = -curve * race.speed * race.speed * 0.12;
  const grip = race.spin > 0 ? 1.2 : sliding ? 5 : 9;
  const target = steering * (sliding ? 112 : 92) * Math.min(1, race.speed / 35) + outward;
  race.lateralSpeed += (target - race.lateralSpeed) * (1 - Math.exp(-grip * dt));
  race.lane += race.lateralSpeed * dt;
  if (Math.abs(race.lane) > LANE_LIMIT) {
    race.lane = Math.sign(race.lane) * LANE_LIMIT;
    if (Math.abs(race.lateralSpeed) > 60 && race.speed > 120) {
      race.speed *= 0.86;
      race.shake = 0.2;
      if (race.eventTime < 0.6) signal(race, '擦到护栏', 'bad');
    }
    race.lateralSpeed *= -0.3;
  }
  const yawTarget = race.spin > 0 ? Math.sin(race.spin * 18) * 0.9 : steering * (sliding ? 0.5 : 0.16);
  race.yaw += (yawTarget - race.yaw) * (1 - Math.exp(-8 * dt));
  const old = race.distance;
  const total = race.laps * track.length;
  const lineFactor = clamp(1 / (1 - curve * race.lane), 0.8, 1.25);
  const increment = race.speed * lineFactor * dt;
  const remaining = total - old;
  const finishFraction = increment > remaining ? remaining / increment : 1;
  race.distance += increment * finishFraction;
  race.elapsed += dt * finishFraction;
  race.jump = Math.max(0, race.jump - dt);
  race.boost = Math.max(0, race.boost - dt);
  race.stall = Math.max(0, race.stall - dt);
  race.spin = Math.max(0, race.spin - dt);
  race.shake = Math.max(0, race.shake - dt);
  race.eventTime = Math.max(0, race.eventTime - dt);
  moveRivals(track, race, dt * finishFraction);
  collide(race);

  const lapBase = Math.floor(old / track.length) * track.length;
  const crossed = (distance: number) => old < lapBase + distance && race.distance >= lapBase + distance;
  for (const slot of track.slots) {
    if (!crossed(slot.distance) || Math.abs(race.lane - slot.lane) >= 24) continue;
    if (slot.item === 'B') {
      race.speed *= 0.52;
      race.lateralSpeed += race.lane < slot.lane ? -60 : 60;
      race.shake = 0.25;
      signal(race, '擦到橡皮', 'bad');
    } else if (slot.item === 'S') {
      race.lateralSpeed = slot.lane > 0 ? -250 : 250;
      race.boost = 1.65;
      signal(race, '弹簧抛射', 'good');
    } else {
      if (slot.item === 'R') race.jump = 0.7;
      race.boost = slot.item === 'R' ? 1 : 1.4;
      signal(race, slot.item === 'R' ? '木尺飞跃' : '胶带冲刺', 'good');
    }
  }
  if (race.jump === 0) {
    for (const hazard of track.hazards) {
      if (!crossed(hazard.distance) || Math.abs(race.lane - hazard.lane) >= 22) continue;
      if (hazard.kind === 'puddle') {
        race.spin = 0.75;
        race.drift = 0;
        race.lateralSpeed += (Math.random() - 0.5) * 120;
        signal(race, '踩到水渍 · 打滑', 'bad');
      } else {
        race.speed *= 0.4;
        race.lateralSpeed += race.lane < hazard.lane ? -90 : 90;
        race.shake = 0.35;
        signal(race, '撞上积木', 'bad');
      }
    }
  }
  for (const cell of track.batteries) {
    if (race.picked.has(cell.id) || !crossed(cell.distance) || Math.abs(race.lane - cell.lane) >= 18 || race.jump > 0.15) continue;
    race.picked.add(cell.id);
    race.nitro = Math.min(1, race.nitro + 0.1);
    if (race.eventTime < 0.4) signal(race, '电池 +10%', 'good');
  }
  race.place = livePlace(race);
  if (race.distance >= race.lap * track.length - 0.00001) {
    race.lapTimes.push(race.elapsed - race.lastSplit);
    race.lastSplit = race.elapsed;
    race.picked.clear();
    if (race.lap === race.laps) finish(track, race);
    else {
      race.lap++;
      signal(race, race.lap === race.laps ? '最后一圈！' : '第 ' + race.lap + ' 圈', 'info');
    }
  }
}

function finish(track: Track, race: Race) {
  const total = race.laps * track.length;
  race.phase = 'finished';
  race.nitroOn = false;
  const results: Result[] = [{ ...PLAYER, time: race.elapsed, player: true }];
  for (const rv of race.rivals) {
    const time = rv.finish ?? Math.max(race.elapsed + 0.01, race.elapsed + (total - rv.distance) / Math.max(150, rv.speed));
    results.push({ name: rv.name, color: rv.color, number: rv.number, time, player: false });
  }
  results.sort((a, b) => a.time - b.time);
  race.results = results;
  race.place = results.findIndex((r) => r.player) + 1;
  signal(race, race.place === 1 ? '冠军冲线！' : '完赛', 'good');
}

/** 1 star for finishing, 2 for the podium, 3 for the win. */
export const starsFor = (place: number) => (place === 1 ? 3 : place <= 3 ? 2 : 1);
