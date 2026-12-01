// Coordinates are measured in track units. Each bend is an approach, a circular arc
// and a straight exit. Once released, the car keeps its actual tangent velocity.
export const bends = [
  { name: '灯塔湾', angle: 0.72, speed: 66 }, { name: '西风岬', angle: 0.96, speed: 72 },
  { name: '砂岩坡', angle: 0.62, speed: 77 }, { name: '飞鸟崖', angle: 1.08, speed: 82 },
  { name: '落日港', angle: 0.87, speed: 88 }
];
export const pivot = { x: 188, y: 65 };
export const radius = 86;
export const exitLength = 113;
export function orbitPoint(angle: number) {
  return { x: pivot.x + radius * Math.sin(angle), y: pivot.y + radius * Math.cos(angle) };
}
export function exitGate(index: number) {
  const a = bends[index].angle;
  const origin = orbitPoint(a);
  return { x: origin.x + Math.cos(a) * exitLength, y: origin.y - Math.sin(a) * exitLength };
}
export type SlingState = ReturnType<typeof newSling>;
export function newSling(index = 0, rescues = 3, clean = 0) {
  return {
    index, rescues, clean, phase: 'approach' as 'approach' | 'arc' | 'flight' | 'verdict' | 'won' | 'lost',
    x: 16, y: pivot.y + radius, angle: 0, held: false, verdict: '', passed: false, delay: 0, time: 0
  };
}
export function slingInput(state: SlingState, down: boolean) {
  state.held = down;
  if (!down && state.phase === 'arc') state.phase = 'flight';
}
function land(s: SlingState, passed: boolean, perfect: boolean) {
  s.passed = passed;
  s.verdict = passed ? (perfect ? '贴线出弯' : '通过旗门') : s.angle < bends[s.index].angle ? '松手偏早' : '松手偏晚';
  if (passed && perfect) s.clean++;
  if (!passed) s.rescues--;
  s.phase = 'verdict';
  s.delay = 1.15;
  s.held = false;
}
export function tickSling(s: SlingState, dt: number) {
  if (s.phase === 'won' || s.phase === 'lost') return;
  s.time += dt;
  const { angle: target, speed } = bends[s.index];
  if (s.phase === 'verdict') {
    s.delay -= dt;
    if (s.delay > 0) return;
    if (!s.rescues) { s.phase = 'lost'; return; }
    if (s.passed && s.index === bends.length - 1) { s.phase = 'won'; return; }
    Object.assign(s, newSling(s.index + Number(s.passed), s.rescues, s.clean), { time: s.time });
  } else if (s.phase === 'approach') {
    s.x += speed * dt;
    if (s.x >= pivot.x) {
      s.x = pivot.x;
      s.phase = s.held ? 'arc' : 'flight';
    }
  } else if (s.phase === 'arc') {
    s.angle += speed * dt / radius;
    Object.assign(s, orbitPoint(s.angle));
    if (s.angle > target + 0.46) land(s, false, false);
  } else {
    s.x += speed * dt * Math.cos(s.angle);
    s.y -= speed * dt * Math.sin(s.angle);
    const gate = exitGate(s.index);
    const dx = s.x - gate.x;
    const dy = s.y - gate.y;
    if (dx * Math.cos(target) - dy * Math.sin(target) >= 0) {
      const miss = Math.abs(dx * Math.sin(target) + dy * Math.cos(target));
      land(s, miss <= 24, miss <= 10);
    }
  }
}
