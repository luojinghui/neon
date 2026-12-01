export const TABLE_WIDTH = 1000;
export const TABLE_HEIGHT = 580;
export const LAPS = 3;
export const DEFAULT_BUILD = 'RTB';
export const ITEMS = {
  R: { name: '木尺跳台', effect: '对准木尺腾空，落地加速' },
  T: { name: '闪电胶带', effect: '压过胶带，获得一段冲刺' },
  B: { name: '橡皮弯道', effect: '绕过橡皮，在内线贴弯' },
  S: { name: '回形针弹射器', effect: '勾住弹簧，弹向另一侧车道并冲刺' }
} as const;

export type Item = keyof typeof ITEMS;
export type Point = { x: number; y: number };
export type Sample = Point & { angle: number; distance: number };
export type Track = { samples: Sample[]; length: number; slots: { distance: number; lane: number; item: Item }[] };
export type Controls = { gas: boolean; brake: boolean; left: boolean; right: boolean; drift: boolean };
export type Phase = 'ready' | 'racing' | 'paused' | 'finished';
export const emptyControls = (): Controls => ({ gas: false, brake: false, left: false, right: false, drift: false });
export const SLOT_NAMES = ['右直道', '上弯道', '左弯道'];
export const codeFor = (layout: string) => 'RC-' + layout;
export function decodeLayout(code: string) {
  const match = /^(?:RC-)?([RTBS]{3})$/.exec(code.trim().toUpperCase());
  return match?.[1] ?? null;
}

export function timeLabel(seconds: number) {
  const hundredths = Math.floor(seconds * 100);
  return Math.floor(hundredths / 6000) + ':' + String(Math.floor(hundredths / 100) % 60).padStart(2, '0') + '.' + String(hundredths % 100).padStart(2, '0');
}

const slotIndices = [3, 6, 9];

// A closed Catmull–Rom spline is sampled by arc length, so a given speed covers
// the same physical distance on tight bends and long straights.
export function buildTrack(layout: string): Track {
  const knots = [
    [386, 455],
    [568, 455],
    [765, 461],
    [864, 365],
    [874, 209],
    [768, 116],
    [640, 143],
    [515, 218],
    [411, 157],
    [286, 127],
    [150, 182],
    [139, 325],
    [222, 430]
  ];
  const offsets = [
    [-29, -20],
    [-4, 44],
    [24, 38]
  ];
  slotIndices.forEach((index, slot) => {
    if (layout[slot] === 'B') {
      knots[index][0] += offsets[slot][0];
      knots[index][1] += offsets[slot][1];
    }
  });
  const samples: Sample[] = [];
  const knotDistances: number[] = [];
  let length = 0;
  for (let index = 0; index < knots.length; index++) {
    const knot = (delta: number) => knots[(index + delta + knots.length) % knots.length];
    const a = knot(-1),
      b = knot(0),
      c = knot(1),
      d = knot(2);
    for (let step = 0; step < 36; step++) {
      const t = step / 36;
      const value = (axis: number) =>
        0.5 * (2 * b[axis] + (-a[axis] + c[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (-a[axis] + 3 * b[axis] - 3 * c[axis] + d[axis]) * t * t * t);
      const x = value(0),
        y = value(1);
      if (samples.length) {
        const last = samples[samples.length - 1];
        length += Math.hypot(x - last.x, y - last.y);
      }
      if (!step) knotDistances[index] = length;
      samples.push({ x, y, angle: 0, distance: length });
    }
  }
  samples.forEach((s, index) => {
    const next = samples[(index + 1) % samples.length];
    s.angle = Math.atan2(next.y - s.y, next.x - s.x);
  });
  const last = samples[samples.length - 1],
    first = samples[0];
  length += Math.hypot(first.x - last.x, first.y - last.y);
  samples.push({ ...first, distance: length });
  return {
    samples,
    length,
    slots: slotIndices.map((knot, slot) => ({
      distance: knotDistances[knot],
      lane: [12, -10, 9][slot],
      item: layout[slot] as Item
    }))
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

export function freshRace() {
  return {
    phase: 'ready' as Phase,
    distance: 0,
    lane: 9,
    lateralSpeed: 0,
    speed: 0,
    elapsed: 0,
    lap: 1,
    lapTimes: [] as number[],
    lastSplit: 0,
    rival: -18,
    boost: 0,
    jump: 0,
    drift: 0,
    yaw: 0,
    event: '',
    eventTime: 0,
    won: false
  };
}
export type Race = ReturnType<typeof freshRace>;

function signal(race: Race, event: string) {
  race.event = event;
  race.eventTime = 1.25;
}

export function tick(track: Track, race: Race, input: Controls, dt: number) {
  if (race.phase !== 'racing') return;
  const location = positionAt(track, race.distance);
  const ahead = positionAt(track, race.distance + 20);
  const curve = turn(ahead.angle - location.angle) / 20;
  const steering = Number(input.right) - Number(input.left);
  const offRoad = Math.abs(race.lane) > 27;
  const sliding = input.drift && !!steering && race.speed > 60 && race.jump === 0;
  const maxSpeed = race.boost > 0 ? 275 : 205;
  race.speed = clamp(race.speed + (input.gas ? 155 : -42) * dt - (input.brake ? 250 : 0) * dt - (offRoad && race.speed > 100 && race.jump === 0 ? 215 : 0) * dt, 0, maxSpeed);
  if (race.boost > 0 && !input.brake) race.speed = Math.max(235, race.speed);
  if (sliding) {
    race.drift = Math.min(1, race.drift + dt * (Math.abs(curve) > 0.002 ? 2 : 0.55));
  } else if (race.drift > 0) {
    if (race.drift >= 0.42 && !offRoad) {
      race.boost = Math.max(race.boost, 0.5 + race.drift * 0.55);
      signal(race, '漂移出弯');
    }
    race.drift = 0;
  }
  // The slot guides the heading; the driver can cross either rail and cut the
  // inside of each bend. Centrifugal force and a soft verge reward anticipation.
  const outward = -curve * race.speed * race.speed * 0.115;
  const grip = sliding ? 5 : 9;
  const target = steering * (sliding ? 80 : 66) * Math.min(1, race.speed / 35) + outward;
  race.lateralSpeed += (target - race.lateralSpeed) * (1 - Math.exp(-grip * dt));
  race.lane = clamp(race.lane + race.lateralSpeed * dt, -36, 36);
  race.yaw += (steering * (sliding ? 0.48 : 0.16) - race.yaw) * (1 - Math.exp(-8 * dt));
  const old = race.distance;
  const lineFactor = clamp(1 / (1 - curve * race.lane), 0.8, 1.24);
  const increment = race.speed * lineFactor * dt;
  const remaining = LAPS * track.length - old;
  const finishFraction = increment > remaining ? remaining / increment : 1;
  race.distance += increment * finishFraction;
  race.elapsed += dt * finishFraction;
  race.rival += (159 + 10 * Math.sin(race.elapsed * 0.68)) * dt * finishFraction;
  race.jump = Math.max(0, race.jump - dt);
  race.boost = Math.max(0, race.boost - dt);
  race.eventTime = Math.max(0, race.eventTime - dt);
  for (const slot of track.slots) {
    const gate = Math.floor(old / track.length) * track.length + slot.distance;
    if (old < gate && race.distance >= gate && Math.abs(race.lane - slot.lane) < 19) {
      if (slot.item === 'B') {
        race.speed *= 0.52;
        race.lateralSpeed += race.lane < slot.lane ? -52 : 52;
        signal(race, '擦到橡皮');
      } else if (slot.item === 'S') {
        race.lateralSpeed = slot.lane > 0 ? -215 : 215;
        race.boost = 1.65;
        signal(race, '弹簧抛射');
      } else {
        if (slot.item === 'R') race.jump = 0.7;
        race.boost = slot.item === 'R' ? 1 : 1.4;
        signal(race, slot.item === 'R' ? '木尺飞跃' : '胶带冲刺');
      }
    }
  }
  if (race.distance >= race.lap * track.length - 0.00001) {
    race.lapTimes.push(race.elapsed - race.lastSplit);
    race.lastSplit = race.elapsed;
    if (race.lap === LAPS) {
      race.phase = 'finished';
      race.won = race.distance >= race.rival;
      signal(race, race.won ? '率先冲线' : '完赛');
    } else {
      race.lap++;
      signal(race, race.lap === LAPS ? '最后一圈' : '进入第二圈');
    }
  }
}
