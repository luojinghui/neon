export const orders = {
  pizza: { name: '热披萨', need: '趁热送达，38 秒内有加分', fragility: 0.46 },
  cake: { name: '樱桃蛋糕', need: '保住至少 65% 的完整度', fragility: 1.25 },
  camera: { name: '摄影奶奶', need: '在标出的山脊高速拍到两张照片', fragility: 0.62 }
} as const;
export type Cargo = keyof typeof orders;
export type Road = 'ridge' | 'valley';
export const roads = {
  ridge: { name: '山脊近道', length: 1400, amplitude: 1.18 },
  valley: { name: '河谷长路', length: 1840, amplitude: 0.56 }
};
export const photoRatios = [0.24, 0.51, 0.78];
export function elevation(x: number, road: Road) {
  return (Math.sin(x / 65) * 23 + Math.sin(x / 36 + 0.55) * 9 + Math.sin(x / 132) * 14) * roads[road].amplitude;
}
export function safeSpeed(x: number, road: Road) {
  const curvature = Math.abs(elevation(x - 5, road) + elevation(x + 5, road) - 2 * elevation(x, road));
  return Math.max(38, 102 - curvature * 180);
}
export function newRally(cargo: Cargo, road: Road) {
  return { cargo, road, speed: 29, position: 0, integrity: 100, time: 0, photos: 0, marker: 0, throttle: false,
    phase: 'driving' as 'driving' | 'won' | 'lost', feedback: '', feedbackTime: 0 };
}
export type RallyState = ReturnType<typeof newRally>;
export function tickRally(s: RallyState, dt: number) {
  if (s.phase !== 'driving') return;
  s.time += dt;
  s.feedbackTime = Math.max(0, s.feedbackTime - dt);
  // Releasing the pedal applies engine braking, but keeps the car rolling.
  s.speed = Math.max(22, Math.min(98, s.speed + (s.throttle ? 32 : -57) * dt));
  s.position = Math.min(roads[s.road].length, s.position + s.speed * dt);
  const excess = Math.max(0, s.speed - safeSpeed(s.position, s.road));
  s.integrity = Math.max(0, s.integrity - excess * 0.25 * orders[s.cargo].fragility * dt);
  if (s.cargo === 'camera' && s.marker < photoRatios.length && s.position >= photoRatios[s.marker] * roads[s.road].length) {
    const shot = s.speed >= 66;
    if (shot) s.photos++;
    s.marker++;
    s.feedback = shot ? '快门咔嚓！' : '错过取景点';
    s.feedbackTime = 1.1;
  }
  if (!s.integrity) s.phase = 'lost';
  else if (s.position >= roads[s.road].length) {
    const ok = s.integrity >= (s.cargo === 'cake' ? 65 : 1) && (s.cargo !== 'camera' || s.photos >= 2);
    s.phase = ok ? 'won' : 'lost';
  }
}
export function rallyScore(s: RallyState) {
  const bonus = s.cargo === 'pizza' && s.time <= 38 ? 240 : s.photos * 95;
  return Math.round(s.integrity * 10 + bonus + Math.max(0, 90 - s.time) * 4);
}
