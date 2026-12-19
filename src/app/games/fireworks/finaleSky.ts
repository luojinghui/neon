import { tau, clamp, ease, seeded, sprite } from './finaleSparks';

function appear(age: number, life: number, rise: number, fall: number) {
  return ease(age / rise) * ease((life - age) / fall);
}

// Generate paths and glints once, always sampling them by show time.
// Scrubbing, playback and recording therefore share the exact same particles.
function buildSky() {
  const rand = seeded(81291);
  const spread = () => rand() + rand() + rand() - 1.5;

  // Arc length rather than angular spacing prevents the two cusps from
  // collecting dense white knots of light.
  const arc: { x: number; y: number; distance: number }[] = [];
  let distance = 0;
  for (let i = 0; i <= 1024; i++) {
    const a = (i * Math.PI) / 1024;
    const x = Math.sin(a) ** 3;
    const y = (-13 * Math.cos(a) + 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a)) / 16 - 0.16;
    if (i) distance += Math.hypot(x - arc[i - 1].x, y - arc[i - 1].y);
    arc.push({ x, y, distance });
  }
  let idx = 0;
  const heart = Array.from({ length: 860 }, (_, i) => {
    const u = (i + rand()) / 860;
    while (arc[idx].distance < u * distance) idx++;
    const point = arc[idx];
    const band = rand(),
      width = band < 0.55 ? 0.024 : band < 0.81 ? 0.078 : 0.2;
    const scale = i % 2 ? -1 : 1,
      r = band > 0.84 ? 0.87 + 0.21 * rand() : 1;
    return {
      u,
      x: scale * (point.x * r + width * spread()),
      y: point.y * r + width * spread(),
      heat: rand(),
      phase: tau * rand(),
      start: rand() * 0.26,
      flight: 0.78 + rand() * 0.52,
      release: 5.05 + u * 0.94 + rand() * 0.69,
      wind: spread(),
      size: 0.66 + rand() ** 2 * 0.89,
      faint: band > 0.81
    };
  });
  const orbit = Array.from({ length: 134 }, (_, i) => ({
    angle: rand() * tau,
    phase: rand() * tau,
    reach: 0.98 + spread() * 0.17,
    width: 0.44 + spread() * 0.11,
    speed: 0.34 + 0.28 * rand(),
    hot: i % 11 === 0
  }));
  const drops = Array.from({ length: 100 }, (_, i) => ({
    side: (i % 2 ? 1 : -1) * (0.06 + 0.98 * rand()),
    height: 0.35 + 0.79 * rand(),
    burn: 4.8 + 2.25 * rand(),
    start: 0.03 + rand() * 0.75,
    depth: rand(),
    wind: spread(),
    phase: rand() * tau,
    heat: rand()
  }));
  const field = Array.from({ length: 286 }, (_, i) => ({
    x: rand() * 2 - 1,
    y: rand() * 2 - 1,
    depth: rand(),
    phase: rand() * tau,
    open: rand() * 0.48,
    rate: 0.89 + 1.7 * rand(),
    flare: i % 7 === 0
  }));
  const showers = Array.from({ length: 17 }, (_, i) => ({
    start: 0.05 + 0.337 * i + 0.23 * rand(),
    x: 0.13 + 0.84 * rand(),
    y: 0.02 + 0.248 * rand(),
    life: 1.02 + rand() * 0.8,
    slope: 0.32 + rand() * 0.33,
    depth: i % 5 === 0 ? 1 : 0.25 + 0.68 * rand()
  }));

  return {
    heart,
    orbit,
    drops,
    field,
    showers,
    gold: sprite('#ffb852', 32),
    ice: sprite('#a6d4ff', 32),
    glint: sprite('#ffe9b7', 32, true)
  };
}
let sky: ReturnType<typeof buildSky> | undefined;
let pigment: { color: string; canvas: HTMLCanvasElement } | undefined;
export function drawSky(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  style: 'heart' | 'stars' | 'rain',
  color: string,
  soft: boolean
) {
  const { heart, orbit, drops, field, showers, gold, ice, glint } = (sky ??= buildSky());
  if (pigment?.color !== color) pigment = { color, canvas: sprite(color, 32) };
  const tint = pigment.canvas;
  const x0 = w * 0.5,
    y0 = h * 0.3;
  const r = Math.min(w * 0.38, h * 0.195),
    size = Math.min(1.68, Math.max(0.66, r / 150));
  const gain = c.globalAlpha * appear(t, 7.8, 0.23, 0.94) * (soft ? 0.89 : 1);
  const point = (image: HTMLCanvasElement, x: number, y: number, radius: number, strength: number) => {
    const a = gain * strength;
    if (a <= 0.009) return;
    c.globalAlpha = Math.min(1, a);
    const d = radius * size;
    c.drawImage(image, x - d, y - d, 2 * d, 2 * d);
  };
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  if (style === 'heart') {
    const swell = soft ? 1 : 1 + 0.017 * Math.sin(t * 2.14 - 1.8);
    const sweep = (t - 0.71) / 2.66;
    const halo = appear(t, 6.7, 1.36, 1.37);
    // A faint, tilted ribbon of embers moves behind the outline.
    for (const s of orbit) {
      const a = s.angle + s.speed * t,
        z = Math.sin(a);
      const x = Math.cos(a) * s.reach * 1.218;
      const y = z * s.width - x * 0.28 + 0.1;
      const light = halo * (0.43 + 0.21 * z) * (s.hot ? 1.22 : 0.7);
      point(s.hot ? glint : gold, x0 + x * r, y0 + y * r, s.hot ? 7.6 : 2.9, light);
    }
    c.strokeStyle = color;
    c.lineWidth = size * 0.65;
    for (const p of heart) {
      const age = t - p.start;
      if (age <= 0) continue;
      const f = clamp(age / p.flight);
      const lift = 1 - (1 - f) ** 3;
      const drop = Math.max(0, t - p.release);
      const life = ease(age / 0.44) * ease(1 - drop / 1.26);
      const tracer = Math.max(0, 1 - Math.abs(sweep - p.u) / 0.084) ** 2;
      const k = lift * (swell + 0.08 * drop);
      const x = x0 + r * (p.x * k + drop * (0.086 * p.wind + 0.045 * drop));
      const y = y0 + r * (p.y * k + drop * drop * (0.22 + p.heat * 0.31));
      const bright = life * (p.faint ? 0.52 : 0.81) * (soft ? 1 : 0.92 + 0.08 * Math.cos(p.phase + t * 3.3));
      if (f < 0.91 && p.heat > 0.66) {
        const back = 1 - (1 - clamp((age - 0.112) / p.flight)) ** 3;
        c.globalAlpha = gain * bright * 0.27;
        c.beginPath();
        c.moveTo(x0 + p.x * r * back, y0 + p.y * r * back);
        c.lineTo(x, y);
        c.stroke();
      }
      point(p.heat > 0.84 || drop > 0.45 ? gold : tint, x, y, 3.41 * p.size, bright);
      if (p.heat > 0.88) {
        const pulse = soft ? 0.28 : Math.max(0, Math.sin(t * 2.3 + p.phase)) ** 7;
        point(glint, x, y, 5.2 + 6 * pulse, bright * (0.75 * pulse + tracer));
      }
      if (tracer > 0) point(gold, x, y, 6.4, bright * tracer * 0.49);
    }
  } else if (style === 'rain') {
    // The burst decelerates sideways; gravity peels fragments from each
    // willow branch. Fade the centre earlier so the sign-off stays legible.
    const reach = Math.min(0.478 * w, 0.58 * h);
    c.strokeStyle = '#ffbd61';
    for (const p of drops) {
      const age = t - p.start;
      if (age <= 0 || age >= p.burn) continue;
      const speed = 0.99 + p.depth * 0.87;
      const vx = reach * p.side,
        vy = -r * p.height * (1 - 0.41 * p.side ** 2);
      const bottom = h * (0.51 + 0.16 * ease((Math.abs(p.side) - 0.49) / 0.32));
      const gravity = (bottom - y0 - vy) / (p.burn * p.burn);
      const wind = r * (0.031 + p.wind * 0.022);
      const a = appear(age, p.burn, 0.64, 1.35) * (0.46 + p.depth * 0.5);
      const tail = 0.63 + 0.65 * p.heat;
      const x = (v: number) => x0 + vx * (1 - Math.exp(-speed * v)) + wind * v;
      const y = (v: number) => y0 + vy * (1 - Math.exp(-speed * v)) + gravity * v * v;
      const back = Math.max(0, age - tail);
      c.lineWidth = size * (0.35 + 0.44 * p.depth);
      c.globalAlpha = gain * a * 0.42;
      c.beginPath();
      c.moveTo(x(back), y(back));
      for (let j = 1; j <= 5; j++) {
        const v = back + ((age - back) * j) / 5;
        c.lineTo(x(v), y(v));
      }
      c.stroke();
      const image = p.heat < 0.16 ? tint : gold;
      point(image, x(age), y(age), 3.55 + 2.88 * p.depth, a);
      // Fixed emission times give every detached grain its own trajectory.
      const interval = 0.126;
      for (let v = age - ((age + p.depth) % interval); v > back; v -= interval) {
        const elapsed = age - v,
          u = elapsed / tail;
        const dx = Math.sin(v * 47 + p.phase) * r * elapsed * 0.047;
        const dy = r * elapsed * elapsed * (0.12 + 0.08 * p.heat);
        const opacity = a * (1 - u * u) * (soft ? 0.51 : 0.56 + 0.36 * Math.sin(v * 18 + t * 5 + p.phase));
        point(image, x(v) + dx, y(v) + dy, 2.55 + 1.59 * p.heat, opacity);
      }
      if (p.heat > 0.78) {
        const pulse = soft ? 0.23 : Math.max(0, Math.sin(t * 2.78 + p.phase)) ** 4;
        point(glint, x(age), y(age), 6 + 6 * pulse, a * pulse);
      }
    }
  } else {
    // The initial break opens into a deep, slow field. Faster, nearby
    // meteors leave a tapered warm wake with a few loose fragments.
    for (const p of field) {
      const age = t - p.open;
      if (age < 0) continue;
      const travel = 1 - Math.exp(-2.13 * age);
      const x = x0 + w * 0.51 * p.x * travel - r * 0.016 * age * p.depth;
      const y = y0 + h * 0.232 * p.y * travel + r * 0.009 * age;
      const pulse = soft ? 0.5 : (0.5 + 0.5 * Math.sin(p.phase + p.rate * age)) ** 3;
      const a = ease(age / 1.46) * (0.23 + p.depth * 0.52);
      point(p.depth > 0.62 ? tint : ice, x, y, 2.23 + 2.84 * p.depth, a * (0.52 + pulse * 0.48));
      if (p.flare) point(glint, x, y, 5.5 + 8 * pulse, a * (0.23 + 0.77 * pulse));
    }
    for (const s of showers) {
      const age = t - s.start;
      const a = appear(age, s.life, 0.34, 0.48);
      if (a <= 0) continue;
      const travel = age / s.life;
      const run = Math.min(w * 0.64, h * 0.376) * (0.67 + s.depth * 0.6);
      const x = w * s.x + (0.41 - travel) * run,
        y = h * s.y + travel * s.slope * run;
      const len = Math.min(0.4, travel) * run;
      const trail = c.createLinearGradient(x, y, x + len, y - len * s.slope);
      trail.addColorStop(0, '#fffcec');
      trail.addColorStop(0.31, s.depth > 0.58 ? '#ffe0a399' : '#a4cfff99');
      trail.addColorStop(1, color + '00');
      c.strokeStyle = trail;
      c.lineWidth = (0.4 + 1.21 * s.depth) * size;
      c.globalAlpha = gain * a * (0.52 + s.depth * 0.48);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + len, y - len * s.slope);
      c.stroke();
      for (let i = 1; i < 16; i++) {
        const u = i / 16,
          d = u * len * 0.83;
        const dy = Math.sin(i * 57 + s.start) * u * 8 * size;
        point(i % 3 ? gold : tint, x + d, y - d * s.slope + dy, 2.25, a * (1 - u) * s.depth);
      }
      point(s.depth > 0.58 ? glint : ice, x, y, 5 + 9 * s.depth, a);
    }
  }

  c.restore();
}
