export const FINISH = 17800;
export const SCALE = 14; // Track coordinates per metre.
export const ROOFS = [1900, 3980, 6210, 8440, 10840, 13020, 15480];
export const ROOF_LENGTH = 300;
export const STEP = 1 / 120;
export const GHOST_INTERVAL = 120;
export interface GhostSample {
  time: number;
  height: number;
}
export type Phase = 'ready' | 'running' | 'paused' | 'finished';

export function ground(x: number) {
  return x * 0.075 + 36 * Math.sin(x / 178) + 23 * Math.sin(x / 97) + 18 * Math.sin(x / 370);
}

export function slope(x: number) {
  return 0.075 + (36 / 178) * Math.cos(x / 178) + (23 / 97) * Math.cos(x / 97) + (18 / 370) * Math.cos(x / 370);
}

export function roofHeight(start: number, x: number) {
  const t = (x - start) / ROOF_LENGTH;
  return ground(start) - 55 + (ground(start + ROOF_LENGTH) - ground(start)) * t - 10 * Math.sin(t * Math.PI);
}

function deckSlope(start: number, x: number) {
  return (roofHeight(start, x + 1) - roofHeight(start, x - 1)) / 2;
}

export function section(x: number) {
  if (x < 3600) return '山顶小学';
  if (x < 7750) return '松林长坡';
  if (x < 12350) return '屋顶小巷';
  if (x < FINISH - 620) return '河畔花街';
  return '冰棍摊';
}

export function formatTime(seconds: number) {
  const hundredths = Math.floor(Math.max(0, seconds) * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  return minutes + ':' + String(Math.floor(hundredths / 100) % 60).padStart(2, '0') + '.' + String(hundredths % 100).padStart(2, '0');
}

export function makeRace() {
  return {
    phase: 'ready' as Phase,
    x: 0,
    y: ground(0),
    vx: 105,
    vy: 0,
    angle: Math.atan(slope(0)),
    grounded: true,
    roof: -1,
    routes: 0,
    landings: 0,
    airTime: 0,
    charge: 0,
    lean: 0,
    elapsed: 0,
    rivalX: -42,
    boost: 0,
    puff: 0,
    cue: '',
    cueTime: 0,
    duck: false,
    left: false,
    right: false,
    samples: [{ time: 0, height: 0 }] as GhostSample[]
  };
}

export type Race = ReturnType<typeof makeRace>;

export function clearControls(s: Race) {
  s.duck = false;
  s.left = false;
  s.right = false;
  s.charge = 0;
}

export function releaseJump(s: Race) {
  if (s.phase === 'running' && s.duck && s.grounded && s.charge > 0.035) {
    const grade = s.roof < 0 ? slope(s.x) : deckSlope(s.roof, s.x);
    s.vy = Math.min(40, s.vx * grade) - 155 - 246 * Math.sqrt(s.charge);
    s.vx += 9 + s.charge * 13;
    s.grounded = false;
    s.airTime = 0;
    s.roof = -1;
    s.puff = 1;
  }
  s.charge = 0;
  s.duck = false;
}

function land(s: Race, roof: number, height: number, grade: number) {
  const mismatch = Math.abs(s.angle - Math.atan(grade));
  const rooftop = roof >= 0;
  const clean = s.airTime > 0.36 && mismatch < 0.24;
  if (clean || rooftop) {
    if (clean) s.landings += 1;
    if (rooftop) s.routes += 1;
    s.vx = Math.min(420, s.vx + (rooftop ? 46 : 30));
    s.boost = rooftop ? 1.4 : 0.85;
    s.cue = rooftop ? '屋顶捷径' : '顺滑落地';
    s.cueTime = 1.1;
  } else if (mismatch > 0.62 && s.airTime > 0.25) {
    s.vx = Math.max(100, s.vx * 0.74);
    s.cue = '颠了一下';
    s.cueTime = 0.95;
  }
  s.puff = Math.min(1, s.airTime);
  s.roof = roof;
  s.y = height;
  s.angle = Math.atan(grade);
  s.vy = 0;
  s.grounded = true;
  s.airTime = 0;
}

export function advance(s: Race, dt: number) {
  if (s.phase !== 'running') return;
  const previousTime = s.elapsed;
  const previousY = s.y;
  s.elapsed += dt;
  s.rivalX = Math.min(FINISH, s.rivalX + (211 - 108 * Math.exp(-s.elapsed / 1.5) + 15 * Math.sin(s.elapsed * 0.7)) * dt);
  s.cueTime = Math.max(0, s.cueTime - dt);
  s.boost = Math.max(0, s.boost - dt);
  s.puff = Math.max(0, s.puff - dt * 2.6);
  const prevX = s.x;
  const grade = s.roof < 0 ? slope(s.x) : deckSlope(s.roof, s.x);
  const target = 185 + (s.duck ? 30 : 0) + (s.roof >= 0 ? 65 : 0) + (s.boost > 0 ? 62 : 0);
  if (s.grounded) {
    s.vx += ((target - s.vx) * 0.87 + grade * (s.duck ? 185 : 140)) * dt;
    s.charge = s.duck ? Math.min(1, s.charge + dt * 1.65) : 0;
  } else {
    s.vx += (191 - s.vx) * 0.19 * dt;
  }
  s.vx = Math.min(420, Math.max(100, s.vx));
  s.x += s.vx * dt;
  if (s.grounded && s.roof >= 0 && s.x > s.roof + ROOF_LENGTH) {
    s.grounded = false;
    s.roof = -1;
    s.vy = s.vx * grade;
    s.airTime = 0;
  }
  if (s.grounded) {
    s.y = s.roof < 0 ? ground(s.x) : roofHeight(s.roof, s.x);
    s.angle = Math.atan(grade);
  } else {
    s.airTime += dt;
    s.lean = Number(s.right) - Number(s.left);
    const neutral = Math.atan2(s.vy, s.vx) * 0.34;
    s.angle += ((neutral - s.angle) * 2 + s.lean * 2.65) * dt;
    s.angle = Math.max(-1.25, Math.min(1.25, s.angle));
    const previousY = s.y;
    s.vy += (645 + (s.duck ? 165 : 0)) * dt;
    s.y += s.vy * dt;
    for (const start of ROOFS) {
      if (s.x < start || s.x > start + ROOF_LENGTH) continue;
      const deck = roofHeight(start, s.x);
      if (previousY <= roofHeight(start, prevX) + 0.01 && s.y >= deck) {
        land(s, start, deck, deckSlope(start, s.x));
        break;
      }
    }
    if (!s.grounded && s.y >= ground(s.x)) land(s, -1, ground(s.x), slope(s.x));
  }
  if (s.x >= FINISH) {
    s.elapsed -= (s.x - FINISH) / s.vx;
    s.x = FINISH;
    s.phase = 'finished';
    clearControls(s);
  }
  const sampleX = Math.min(s.samples.length * GHOST_INTERVAL, FINISH);
  if (s.x >= sampleX) {
    const fraction = Math.min(1, (sampleX - prevX) / (s.x - prevX));
    s.samples.push({
      time: previousTime + (s.elapsed - previousTime) * fraction,
      height: Math.max(0, ground(sampleX) - (previousY + (s.y - previousY) * fraction))
    });
  }
}
