import { glow, night, random, shore, surface } from './landscape';
import { formations, drawFormation, outlineStars } from './formations';
import { lakeside, type View } from './backdrop';
import { drawStoryEnding, signOff, signShade } from './finales';
import { createPortraitPainter } from './particles';
import { decodeParticles } from './particlesCodec';
import { createLive, direct, drawFigure, dressAmbient, dressShot, flatStyles, noWish, type Direction, type Wish } from './stage/live';
import { characters } from '../../../lib/fireworksText';
import { wrapText } from './stage/score';
import { finaleAge, palette, sequenceFor, waveAge, type Outline, type Show, type Shot, type Shell } from './show';

const tau = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

const golden = '255,164,68';

function spark(color: string) {
  const c = surface(32, 32);
  glow(c, 16, 16, 16, color, 0.64);
  glow(c, 16, 16, 6, color, 1);
  c.fillStyle = '#fffcf1';
  c.beginPath();
  c.arc(16, 16, 1.8, 0, tau);
  c.fill();
  return c.canvas;
}

// The falloff of glow(), painted once per color and scaled at draw time.
// Building gradients for every puff of smoke in every frame is far slower.
const halos = new Map<string, HTMLCanvasElement>();
function halo(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha < 0.003) return;
  let image = halos.get(color);
  if (!image) {
    if (halos.size > 32) halos.clear();
    const light = surface(128, 128);
    glow(light, 64, 64, 64, color, 1);
    image = light.canvas;
    halos.set(color, image);
  }
  c.globalAlpha = Math.min(1, alpha);
  c.drawImage(image, x - r, y - r, r * 2, r * 2);
}

// Canvas draws a lone straight segment on a fast path, but every curved stroke
// is tessellated and stalls the GPU in a busy sky. Follow the quadratic with a
// few short lines instead, each brighter and wider than the last, so the light
// also tapers from a faint tail to a hot head. Callers set the stroke color.
function strokeTrail(
  c: CanvasRenderingContext2D, alpha: number, width: number,
  x0: number, y0: number, qx: number, qy: number, x1: number, y1: number
) {
  const bend = Math.abs(qx - (x0 + x1) / 2) + Math.abs(qy - (y0 + y1) / 2);
  const pieces = bend < 14 ? 2 : 3;
  let ax = x0, ay = y0;
  for (let k = 1; k <= pieces; k++) {
    const t = k / pieces, s = 1 - t;
    const bx = s * s * x0 + 2 * s * t * qx + t * t * x1;
    const by = s * s * y0 + 2 * s * t * qy + t * t * y1;
    c.globalAlpha = alpha * (0.3 + 0.95 * t * t);
    c.lineWidth = width * (0.6 + 0.6 * t);
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.stroke();
    ax = bx;
    ay = by;
  }
}

const previews = new WeakMap<Element, ReturnType<typeof createPortraitPainter>>();

// Use the same spacing, motion and sprites as a paused phone-size show.
export function paintOutline(canvas: HTMLCanvasElement, points: Outline, color: string): void {
  if (canvas.width !== 640 || canvas.height !== 640) canvas.width = canvas.height = 640;
  const c = canvas.getContext('2d')!;
  c.save();
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.fillStyle = night(c, 460);
  c.fillRect(0, 0, 320, 320);
  c.globalCompositeOperation = 'lighter';
  c.translate(160, 160);
  if (typeof points === 'string') {
    // The six static previews in the share dialog need only one rasterizer.
    const owner = canvas.closest?.('[role="dialog"]') ?? canvas;
    let paint = previews.get(owner);
    if (!paint) {
      paint = createPortraitPainter();
      previews.set(owner, paint);
    }
    paint(c, decodeParticles(points), 2, 312, color);
  } else {
    drawFormation(c, outlineStars(points, 272), 1.8, 368, false, spark(rgb(color)), spark(golden), spark, true);
  }
  c.restore();
}

function opening({ color, theme }: Show): Shell[] {
  const accent = theme === 'anniversary' ? '#e0acff' : theme === 'newyear' ? '#ffc473' : '#b3b7ff';
  return [
    { x: 0.345, y: 0.292, at: -1.03, seed: 0.413, size: 1.08, style: 1, color },
    { x: 0.686, y: 0.394, at: -0.83, seed: 0.517, size: 0.78, style: 3, color: accent },
    { x: 0.221, y: 0.475, at: -0.69, seed: 0.637, size: 0.469, style: 2, color: '#ffe4bc' }
  ];
}

// Reuse each seed's 3D velocities across frames, camera moves and resizes.
function trajectories(shell: Shell) {
  const rand = random(shell.seed);
  const drift = (rand() - 0.5) * 0.105;
  const style = shell.style ?? Math.floor(rand() * 4);
  const finale = shell.formation === 'willow';
  const patterned = !!shell.formation && !finale;
  const willow = finale || style === 1;
  const span = patterned ? 1.38 : willow ? 3.85 : 2.85;
  const count = patterned ? 36 : finale ? 342 : shell.size > 0.65 ? 214 : shell.size < 0.3 ? 36 : 99;
  const stars = Array.from({ length: count }, (_, i) => {
    const theta = i * 2.39996 + rand() * 0.053;
    const z = rand() * 2 - 1;
    const ring = !finale && style === 2 && i % 3 === 0;
    const inner = !finale && style === 3 && i % 3 === 0;
    const speed = (ring ? 1.09 : Math.sqrt(1 - z * z) * (0.74 + rand() * 0.33)) * (inner ? 0.55 : 1);
    return {
      theta,
      delay: patterned ? 0 : ring ? 0.11 : inner ? 0.19 : 0.045 * (z + 1),
      sx: Math.cos(theta) * speed,
      sy: Math.sin(theta) * speed,
      sz: ring ? 0 : z,
      life: span * (0.47 + rand() * 0.53),
      twinkle: rand(),
      hot: rand(),
      core: ring || inner
    };
  });
  return { stars, drift, span, willow, finale, patterned, tint: rgb(shell.color), pale: pale(shell.color) };
}

// A lighter relative of the shell's own color for its inner ring or pistil.
function pale(hex: string) {
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.45 + 255 * 0.55).toString(16).padStart(2, '0')).join('');
}

function bloom(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  shell: Shell,
  age: number,
  sprite: HTMLCanvasElement,
  gold: HTMLCanvasElement,
  heart: HTMLCanvasElement,
  crowded: boolean,
  paths: ReturnType<typeof trajectories>,
  detail: number,
  soft: boolean,
  yaw: number,
  pitch: number
) {
  const { stars, span, willow, finale, patterned, tint } = paths;
  const x = shell.x * w,
    y = shell.y * h;
  const radius = Math.min(w * 0.377, h * (finale ? 0.293 : 0.255)) * shell.size;
  const drift = paths.drift * w;
  const intensity = shell.size < 0.3 ? 0.43 : Math.min(1, 0.55 + 0.5 * shell.size);
  if (age > span + 0.2) return;
  // A slowing ascent, curved by a little crosswind.
  if (age < 0.55) {
    const wake = random(shell.seed + 0.35);
    for (let j = 0; j < 53; j++) {
      const u = -age + j * 0.009;
      if (u < 0 || u > 0.9) continue;
      const xt = x + drift * u + Math.sin(u * 6) * 2 + wake() * j * 0.07;
      const yt = y + (h * shore - y) * (0.28 * u + 0.92 * u * u) + wake() * j * 0.11;
      c.globalAlpha = intensity * (1 - j / 53) * (wake() * 0.65 + 0.35);
      c.drawImage(gold, xt - 6, yt - 6, 12, 12);
      if (!j) halo(c, xt, yt, 21, golden, 0.9);
    }
  }
  c.globalAlpha = 1;
  if (age < 0) return;
  const fade = clamp(1 - age / span);
  halo(c, x, y, radius * (0.62 + age * 0.66), tint, intensity * fade * fade * (patterned ? 0.15 : 0.37));
  if (!soft && age < 0.27) halo(c, x, y, radius * (0.24 + age), '255,235,198', 0.43 * (1 - age / 0.27));
  // Breaks illuminate small pockets of smoke that drift with the wind.
  const haze = random(shell.seed + 0.42);
  for (let i = 0; i < detail * 4 + 2; i++) {
    const a = haze() * tau,
      r = haze() * radius * 0.72 * clamp(age * 2);
    halo(
      c,
      x + Math.cos(a) * r + radius * 0.06 * age,
      y + Math.sin(a) * r + radius * 0.045 * age,
      radius * (0.1 + 0.27 * haze()),
      tint,
      0.076 * intensity * fade * clamp(age * 6)
    );
  }
  const samples = willow ? 2 ** detail : detail;
  const count = detail ? stars.length : Math.floor(stars.length * 0.77);
  const drag = willow ? 1.48 : 1.94;
  const expansion = (v: number) => 1 - Math.exp(-drag * v);
  const gravity = (v: number) => radius * (willow ? 0.123 : 0.086) * v * v;
  let inked = '';
  const cosY = Math.cos(yaw),
    sinY = Math.sin(yaw),
    cosX = Math.cos(pitch),
    sinX = Math.sin(pitch);
  for (let i = 0; i < count; i++) {
    const { sx, sy, sz, life, theta, twinkle, hot, delay, core } = stars[i];
    const t = age - delay;
    if (t < 0 || t > life) continue;
    const length = expansion(t);
    // Rotate the spherical field, then project it onto the viewer's plane.
    const depth = sz * cosY - sx * sinY;
    const facing = depth * cosX - sy * sinX;
    const lens = radius / (1 - 0.15 * facing);
    const vx = (sx * cosY + sz * sinY) * lens,
      vy = (sy * cosX + depth * sinX) * lens;
    const image = hot < 0.21 || (willow && hot < (finale ? 0.76 : 0.5)) ? gold : core ? heart : sprite;
    // The far side of the sphere is dimmer, which gives the burst its volume.
    let alpha = intensity * clamp((life - t) * 1.48) * (soft ? 0.78 : 1) * (0.1 + 0.9 * clamp(t * 5)) * (0.84 + 0.16 * facing);
    // Some stars crackle out: they dim, then spark a few times before dying.
    const ember = !soft && twinkle > 0.62 ? clamp((t / life - 0.58) * 5) : 0;
    const glint = ember ? Math.max(0, Math.sin(t * (17 + 9 * hot) + twinkle * 91)) ** 6 : 0;
    alpha *= 1 - ember * 0.62 * (1 - glint);
    if (alpha < 0.015) continue;
    const dx = x + vx * length + t * t * radius * 0.026,
      dy = y + vy * length + gravity(t);
    const tail = Math.max(0, t - (finale ? 1.14 : willow ? 0.88 : 0.55) * (0.65 + hot * 0.5));
    const tx = x + vx * expansion(tail) + tail * tail * radius * 0.026,
      ty = y + vy * expansion(tail) + gravity(tail);
    // During ignition many tails overlap at the core. Start a trail only
    // once the head has visibly cleared its origin.
    if ((dx - tx) ** 2 + (dy - ty) ** 2 > 4) {
      const strength = alpha * (0.36 + hot * 0.3);
      const warm = hot < (willow ? 0.45 : 0.2);
      const mid = (t + tail) / 2;
      const bend = expansion(mid);
      // The curve passes through the actual half-time position. Gravity
      // bends a long willow trail much more than a short spherical burst.
      const mx = x + vx * bend + mid * mid * radius * 0.026,
        my = y + vy * bend + gravity(mid);
      const qx = 2 * mx - (tx + dx) * 0.5,
        qy = 2 * my - (ty + dy) * 0.5;
      if (strength > 0.02) {
        const ink = warm ? '#ffd3a0' : shell.color;
        if (ink !== inked) c.strokeStyle = inked = ink;
        strokeTrail(c, strength, 0.45 + hot * 0.6, tx, ty, qx, qy, dx, dy);
      }
      // Small fragments hang behind the hot tips, shimmering as they cool.
      // With many bursts in the air, half of them already fill the sky.
      for (let j = crowded ? i % 2 : 0; j < samples; j += crowded ? 2 : 1) {
        const u = (j + twinkle) / samples;
        const v = tail * u + t * (1 - u);
        const glow = alpha * (1 - u) * (soft ? 0.52 : 0.52 + 0.43 * Math.sin(8 * t + i + j * 17));
        if (glow < 0.03) continue;
        c.globalAlpha = glow;
        const px = x + vx * expansion(v) + v * v * radius * 0.026;
        const py = y + vy * expansion(v) + gravity(v) + (t - v) * 8 * twinkle;
        c.drawImage(image, px - 4, py - 4, 8, 8);
      }
    }
    if (finale && hot > 0.85 - detail * 0.1 && t > 1 + twinkle && t < 2 + twinkle) {
      const elapsed = t - 1 - twinkle;
      const distance = radius * 0.096 * (1 - Math.exp(-3 * elapsed));
      for (let k = 0; k < 6; k++) {
        const a = theta + (k * tau) / 6;
        c.globalAlpha = alpha * clamp(1 - elapsed) * (soft ? 0.56 : 0.56 + 0.42 * Math.cos(k + elapsed * 9));
        c.drawImage(gold, dx + distance * Math.cos(a) - 4, dy + distance * Math.sin(a) - 4, 8, 8);
      }
    }
    const r = (4.2 + hot * 5.65) * (0.6 + 0.4 * alpha) * (0.93 + 0.13 * facing) * (1 + 0.45 * ember * glint);
    c.globalAlpha = alpha * (soft ? 0.83 : 0.83 + 0.17 * Math.sin(t * 6 + twinkle * 67));
    c.drawImage(image, dx - r, dy - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
}

function starlight(c: CanvasRenderingContext2D, time: number, w: number, h: number, sprite: HTMLCanvasElement) {
  const rng = random(0.489);
  for (let i = 0; i < 65; i++) {
    const x = rng() * w, y = rng() * h * 0.56, r = 1.8 + rng() * 4;
    c.globalAlpha = (0.14 + 0.13 * Math.sin(time * (1.05 + rng()) + i * 4.5)) * (1 - y / h);
    c.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
  const t = (time + 0.22) % 14;
  if (t > 1.2) return;
  const x = w * (0.68 - t * 0.32), y = h * (0.04 + 0.12 * t);
  const dx = w * 0.12, dy = -h * 0.045;
  const light = c.createLinearGradient(x, y, x + dx, y + dy);
  light.addColorStop(0, '#fff1d2');
  light.addColorStop(1, 'rgba(152,197,255,0)');
  c.globalAlpha = 0.6 * Math.sin((t * Math.PI) / 1.2);
  c.strokeStyle = light;
  c.lineWidth = 0.9;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + dx, y + dy);
  c.stroke();
  c.drawImage(sprite, x - 9, y - 9, 18, 18);
  c.globalAlpha = 1;
}

export function createScene(canvas: HTMLCanvasElement) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const c = canvas.getContext('2d', { alpha: false })!;
  let w = 0,
    h = 0,
    scale = 1,
    scaleY = 1;
  let recording = false;
  let paintPortrait: ReturnType<typeof createPortraitPainter> | undefined;
  let painter = lakeside,
    ghost: { image: HTMLCanvasElement; start?: number } | undefined;
  let scenery: View, sky: CanvasRenderingContext2D, mirror: CanvasRenderingContext2D;
  let targetX = 0,
    targetY = 0,
    viewX = 0,
    viewY = 0;
  const inks = new Map<string, HTMLCanvasElement>();
  function pigment(color: string) {
    if (!inks.has(color)) inks.set(color, spark(color));
    return inks.get(color)!;
  }
  const sprites = new Map<string, HTMLCanvasElement>();
  function particle(color: string) {
    if (sprites.size > 32) sprites.clear();
    if (!sprites.has(color)) sprites.set(color, spark(rgb(color)));
    return sprites.get(color)!;
  }
  const gold = spark(golden);
  let bursting = 0,
    crowded = false;
  let current: Show,
    patterns: ReturnType<typeof formations>,
    plan: ReturnType<typeof sequenceFor>,
    lead: Shell[] = [];
  const paths = new WeakMap<Shell, ReturnType<typeof trajectories>>();
  // The second score draws its sparks with WebGL into a layer of its own.
  let live: ReturnType<typeof createLive> | undefined,
    idle: Shell[] = [],
    drawn: boolean | undefined;
  let last = 0,
    detail = 2,
    frames = 0,
    slow = 0,
    steady = 0;
  let frozen: { time: number | null; soft: boolean; charge: number } | undefined;
  // Drop decoration after sustained misses, restore it more gradually.
  // Exclude first frame, paused frames, background gaps and resize work.
  function adapt(dt: number) {
    if (dt <= 0 || dt > 0.25) return;
    if (dt > 0.028) slow++;
    if (++frames < 24) return;
    steady = slow <= 1 ? steady + 1 : 0;
    if (slow >= 5) detail = Math.max(0, detail - 1);
    if (steady >= 3) {
      detail = Math.min(2, detail + 1);
      steady = 0;
    }
    frames = slow = 0;
  }
  const free: Shell[] = [];
  const twins = new WeakMap<Shell, Shell>();
  let previousFrame: { time: number | null; clock: number; soft: boolean; paused: boolean; wish: Wish } | undefined;
  function resize() {
    if (recording) return;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio, 2, 1800 / Math.max(width, height));
    if (width === w && height === h && ratio === scale) return;
    last = frames = slow = steady = 0;
    frozen = undefined;
    w = width;
    h = height;
    scale = ratio;
    // Video encoders commonly require even dimensions. Use the actual
    // scale on each axis to avoid a second resampling of the fine sparks.
    canvas.width = Math.max(2, 2 * Math.round(w * scale / 2));
    canvas.height = Math.max(2, 2 * Math.round(h * scale / 2));
    const scaleX = canvas.width / w;
    scaleY = canvas.height / h;
    c.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    scenery = painter(w, h, scale);
    ghost = undefined;
    sky = surface(canvas.width, canvas.height);
    sky.scale(scaleX, scaleY);
    mirror = surface(canvas.width / 2, canvas.height / 2);
    mirror.globalCompositeOperation = 'copy';
    if (current) patterns = formations(subjects(current), w, h, patterns.cache);
    // Setting either canvas dimension clears it. Repaint before the next
    // browser composite, even if the editor is throttling its still frame.
    if (current && previousFrame) {
      const { time, clock, soft, paused, wish } = previousFrame;
      render(current, time, clock, soft, paused, wish);
    }
  }
  // Captions are drawn from their own glyph meshes unless WebGL is missing.
  const subjects = (show: Show): Show =>
    show.version === 2 && drawn !== false ? { ...show, text: '', sequence: show.sequence?.map((item) => (typeof item === 'string' ? '' : item)) } : show;
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const ambientPeriod = 8.55;
  const ambient: Shell[] = [
    [0.345, 0.292, 1.08, 0],
    [0.686, 0.394, 0.78, 0.2],
    [0.221, 0.475, 0.47, 0.36],
    [0.74, 0.314, 0.87, 2.2],
    [0.38, 0.395, 1.03, 3.12],
    [0.18, 0.493, 0.46, 4.03],
    [0.538, 0.292, 1.1, 5.44],
    [0.783, 0.471, 0.54, 6.2],
    [0.235, 0.38, 0.77, 7.28]
  ].map(([x, y, size, at], i) => ({
    x,
    y,
    size,
    at,
    seed: (i + 1) * 0.137,
    style: ([1, 3, 2] as const)[i],
    color: [palette[0], palette[2], palette[5], palette[1]][i % 4]
  }));
  function signed(target: CanvasRenderingContext2D, age: number, sign = '') {
    // Leave room above the bridge in wide, shallow viewports.
    const room = w > h ? h * 0.94 : h;
    signShade(target, w, room, age, sign, scenery.shade);
    signOff(target, w, room, age, sign);
  }
  function render(show: Show, time: number | null, clock: number, soft: boolean, paused = false, wish = noWish) {
    // Reuse the paused or covered frame until the camera or content changes.
    if (paused && frozen?.time === time && frozen.soft === soft && frozen.charge === wish.charge && current === show && viewX === targetX && viewY === targetY)
      return;
    frozen = paused ? { time, soft, charge: wish.charge } : undefined;
    previousFrame = { time, clock, soft, paused, wish };
    if (show !== current) {
      if (show.text !== current?.text || show.sequence !== current?.sequence || show.outlines !== current?.outlines) {
        patterns = formations(subjects(show), w, h, patterns?.cache);
      }
      current = show;
      plan = sequenceFor(show);
      if (plan.stage) {
        live ??= createLive();
        live.prepare(plan, show.sequence, w > h);
        idle = dressAmbient(ambient, plan.stage.set);
      }
      lead = show.sequence && !plan.stage ? opening(show) : [];
      for (let i = 0; i < ambient.length; i += 4) {
        ambient[i].color = show.color;
        paths.delete(ambient[i]);
      }
    }
    if (last && !paused) adapt(clock - last);
    const ease = paused || clock <= last ? 1 : 1 - Math.exp(-18 * (clock - last));
    viewX += (targetX - viewX) * ease;
    viewY += (targetY - viewY) * ease;
    if (Math.abs(viewX - targetX) * canvas.width < 0.01) viewX = targetX;
    if (Math.abs(viewY - targetY) * canvas.height < 0.01) viewY = targetY;
    const { duration, track, slots, finale, stage } = plan;
    const resting = time === null || time > duration + 1.95;
    // A new ambient ascent starts at the waterline only after the finale has faded.
    const idleTime = time === null ? clock % ambientPeriod : ((time - duration - 1.95) % ambientPeriod) - 0.9;
    let scene: Direction | undefined;
    if (stage) {
      const extra: [Shell, number][] = free.map((s) => [s, clock - s.at]);
      if (resting && time !== -2)
        for (const s of idle) {
          extra.push([s, idleTime - s.at]);
          if (time === null || time > duration + 1.95 + ambientPeriod) extra.push([s, idleTime - s.at + (idleTime < 4 ? ambientPeriod : -ambientPeriod)]);
        }
      scene = direct(plan, time, clock, wish, extra.filter(([s, age]) => age > -0.9 && age < 4.6), soft || calm.matches);
    }
    const offsetX = w * (viewX + (scene?.drift[0] ?? 0)) + (scene?.shake[0] ?? 0),
      offsetY = h * (viewY + (scene?.drift[1] ?? 0)) + (scene?.shake[1] ?? 0);
    last = paused ? 0 : clock;
    sky.clearRect(0, 0, w, h);
    sky.save();
    sky.translate(offsetX, offsetY);
    sky.globalCompositeOperation = 'lighter';
    crowded = bursting > 6;
    bursting = 0;
    const draw = (shell: Shell, t: number) => {
      if (t - shell.at < -0.9 || t - shell.at > 4.1) return;
      let path = paths.get(shell);
      if (!path) {
        path = trajectories(shell);
        paths.set(shell, path);
      }
      // The break must fade as quickly as its subject arrives in a short show.
      const slot = shell.index === undefined ? undefined : slots[shell.index];
      const age = slot ? waveAge(slot, t) : t - shell.at;
      if (age > 0 && age < path.span) bursting++;
      bloom(sky, w, h, shell, age, particle(shell.color), gold, particle(path.pale), crowded, path, detail, soft, viewX * 3.9, viewY * 3.9);
    };
    // Paint the sparks first: losing the context mid-show hands this very
    // frame to the 2D painter, so the sequence never stops.
    const sparks = scene && live!.paint(scene, plan, {
      w, h, scale: scale * [0.55, 0.78, 1][detail], ox: offsetX, oy: offsetY, time, clock, wish, soft,
      mirror: scenery.mirror * 0.8, pool: scenery.pool, petals: !!scenery.petals
    });
    if (scene && drawn !== !!sparks) {
      const first = drawn === undefined;
      drawn = !!sparks;
      if (!first || !drawn) patterns = formations(subjects(show), w, h, patterns.cache);
    }
    if (scene && !sparks) {
      // Only every other accompanying burst: 2D strokes are much dearer.
      for (const [i, [s, age]] of scene.shells.entries()) {
        if (s.quiet && i % 2) continue;
        const style = flatStyles[s.kind!];
        if (style === undefined) {
          drawFigure(sky, w, h, s, age, particle);
          if (age >= 0) continue;
        }
        let flat = twins.get(s);
        if (!flat) twins.set(s, (flat = { ...s, style: style ?? 0, y: s.kind === 'mine' ? 0.62 : s.y, size: s.kind === 'mine' ? 0.34 : s.size * 0.8 }));
        let path = paths.get(flat);
        if (!path) paths.set(flat, (path = trajectories(flat)));
        if (age > 0 && age < path.span) bursting++;
        bloom(sky, w, h, flat, age, particle(flat.color), gold, particle(path.pale), crowded, path, Math.min(1, detail), soft, viewX * 3.9, viewY * 3.9);
      }
      const name = stage!.name, held = name && time !== null ? time - name.at : -1;
      if (name && held > 0 && held < name.hold + 1) {
        const rows = wrapText(name.text, w > h).map((row) => row.join('')), widest = Math.max(...rows.map((row) => characters(row).length));
        const size = Math.min((w * 0.8) / widest, h * 0.2, (h * 0.34) / rows.length);
        sky.globalAlpha = clamp(held * 3) * clamp(name.hold + 1 - held);
        sky.font = `700 ${size}px "Yuanti SC","PingFang SC",sans-serif`;
        sky.textAlign = 'center';
        sky.textBaseline = 'middle';
        sky.fillStyle = '#fff3e4';
        sky.shadowColor = stage!.text[0];
        sky.shadowBlur = size * 0.35;
        rows.forEach((row, i) => sky.fillText(row, w / 2, h * 0.3 + (i - (rows.length - 1) / 2) * size * 1.15));
        sky.shadowBlur = 0;
        sky.globalAlpha = 1;
      }
      if (wish.open) {
        halo(sky, w / 2, h * 0.57, 34 + 74 * scene.charge, '255,236,224', 0.9);
        halo(sky, w / 2, h * 0.57, 90 + 200 * scene.charge, rgb(stage!.set[0]), 0.3 + 0.3 * scene.charge);
      }
    }
    if (resting) {
      const t = idleTime;
      if (!stage) ambient.forEach((shell) => {
        draw(shell, t);
        if (time === null || time > duration + 1.95 + ambientPeriod) draw(shell, t < 4 ? t + ambientPeriod : t - ambientPeriod);
      });
    } else {
      if (show.sequence && time >= 0) {
        if (!soft) starlight(sky, time, w, h, pigment('191,217,255'));
        if (time < 4) lead.forEach((s) => draw(s, time));
      }
      for (const s of track) if (!s.kind && !(sparks && s.formation === 'text')) draw(s, time);
      for (const s of track) {
        if (s.formation !== 'text' && s.formation !== 'image') continue;
        const slot = s.index === undefined ? undefined : slots[s.index];
        if (time < s.at || time >= (slot?.end ?? s.at + 7.3)) continue;
        const age = slot ? waveAge(slot, time) : time - s.at;
        const stars = s.formation === 'text' ? patterns.lines[s.index ?? 0] : patterns.images[s.photo ?? 0];
        if (!stars) continue;
        sky.save();
        sky.translate(w * s.x, h * s.y);
        if (Array.isArray(stars)) {
          sky.strokeStyle = s.color;
          sky.lineWidth = 0.68;
          drawFormation(sky, stars, age, Math.min(w, h), s.formation === 'text', particle(s.color), gold, pigment, soft, detail);
        } else {
          // In a dense show, the smoke of the last break and the next
          // launch can cross a held face. Fade only the moving light behind
          // it, leaving the landscape, body and peripheral bursts intact.
          const opacity = clamp((age - 0.4) / 1.1) * clamp((4.5 - age) / 1.2);
          if (opacity > 0) {
            sky.globalCompositeOperation = 'destination-out';
            const radius = patterns.portraitWidth * 0.68;
            const veil = sky.createRadialGradient(0, 0, radius * 0.55, 0, 0, radius);
            veil.addColorStop(0, 'black');
            veil.addColorStop(1, 'transparent');
            sky.fillStyle = veil;
            sky.globalAlpha = opacity;
            sky.fillRect(-radius, -radius, radius * 2, radius * 2);
            sky.globalCompositeOperation = 'lighter';
            sky.globalAlpha = 1;
          }
          paintPortrait ??= createPortraitPainter();
          paintPortrait(sky, stars, age, patterns.portraitWidth, s.color);
        }
        sky.restore();
      }
      if (finale && time >= finale.at && time < finale.end) {
        const age = finaleAge(show, finale, time);
        sky.save();
        drawStoryEnding(sky, w, h, age, finale.style, stage?.set[0] ?? show.color, soft, finale.emoji);
        sky.restore();
        if (!stage) signed(sky, age, finale.sign);
      }
    }
    if (!stage) for (const s of free) draw(s, clock);
    while (free.length && clock - free[0].at > (stage ? 4.6 : 4.1)) free.shift();
    sky.restore();
    const mood = { clock, color: scene ? (scene.mood.cheer > 0.45 ? stage!.set[0] : scene.hue) : show.color, detail, stage: scene?.mood };
    if (scene) {
      // The camera pushes in on the name and the wish, then falls back.
      c.save();
      c.translate(w / 2, h * 0.57);
      c.scale(scene.zoom, scene.zoom);
      c.translate(-w / 2, -h * 0.57);
    }
    scenery.back(c, offsetX, offsetY, mood);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (scene && scene.dim > 0.004) shadeAll(scene.dim);
    const line = h * shore + offsetY;
    c.save();
    c.beginPath();
    c.rect(0, 0, w, line);
    c.clip();
    c.drawImage(sky.canvas, 0, 0, w, h);
    c.restore();
    // Ripples sample compressed, mirrored strips of the actual sky.
    c.globalCompositeOperation = 'lighter';

    const t = clock;
    // Light pools under each burst, broken into horizontal glints by the surface.
    // The WebGL layer reflects and pools its own light.
    const pools = stage ? (sparks ? [] : (scene!.shells.map(([s]) => s))) : resting ? ambient : track;
    const reflect = (s: Pick<Shell, 'x' | 'size' | 'at' | 'color'>, now: number) => {
      const age = now - s.at;
      if (age < 0 || age > 2.7) return;
      const fade = clamp(age * 6) * clamp(1 - age / 2.7);
      c.save();
      c.translate(w * s.x + offsetX, line);
      c.scale(1, 1.6);
      halo(c, 0, 0, Math.min(w, h) * 0.13 * s.size, rgb(s.color), fade * 0.26 * scenery.pool);
      c.restore();
      c.fillStyle = s.color;
      const glints = scenery.mirror ? 30 + detail * 20 : 0;
      for (let j = 0; j < glints; j++) {
        const v = j / glints;
        const x = w * s.x + offsetX + Math.sin(j * 74 + t * 2) * v * w * 0.07;
        c.globalAlpha = 0.35 * fade * (1 - v) * (0.5 + 0.5 * Math.sin(t * 3 + j * 14));
        c.fillRect(x - 4, line + (h - line) * v * v, 6 + 12 * v, 1);
      }
      c.globalAlpha = 1;
    };
    pools.forEach((s) => reflect(s, resting ? idleTime : time!));
    if (time !== null && time >= 0 && time < 3) lead.forEach((s) => reflect(s, time));
    if (!stage) free.forEach((s) => reflect(s, clock));
    // Dozens of full-width samples of the sky add up. The broken reflection
    // hides that they come from a copy at half the resolution.
    const { canvas: pool } = mirror;
    mirror.drawImage(sky.canvas, 0, 0, pool.width, pool.height);
    const strip = 4.5 - detail;
    for (let i = 0; scenery.mirror && i < h - line; i += strip) {
      const v = i / (h - line);
      const shift = (Math.sin(i * 43 + t * 2) + Math.sin(i * 2 - t * 3)) * (3 + v * 17);
      c.globalAlpha = (0.35 + 0.19 * Math.sin(i * 7 + t * 3)) * (1 - v * 0.85) * scenery.mirror;
      c.drawImage(
        pool,
        0,
        ((line - (i * line) / (h - line)) * pool.height) / h,
        pool.width,
        (4 * pool.height) / h,
        shift,
        line + i,
        w,
        strip + 0.1
      );
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (sparks) {
      c.globalCompositeOperation = 'screen';
      c.drawImage(sparks, 0, 0, w, h);
      c.globalCompositeOperation = 'source-over';
    }
    scenery.front?.(c, offsetX, offsetY, mood);
    if (scene) {
      if (scene.dim > 0.004 && scenery.front) shadeFront(scene.dim);
      if (scene.light > 0.02 && detail) {
        // Bursts light the ground and everyone on it: brighten what is there.
        const x = w * scene.side, y = h * 0.62;
        const wash = c.createRadialGradient(x, y, 0, x, y, Math.max(w, h * 0.6));
        const tint = rgb(scene.lit);
        wash.addColorStop(0, `rgba(${tint},${0.2 * scene.light})`);
        wash.addColorStop(1, `rgba(${tint},${0.05 * scene.light})`);
        c.globalCompositeOperation = 'color-dodge';
        c.fillStyle = wash;
        c.fillRect(-w * 0.1, line, w * 1.2, h * 1.1 - line);
        c.globalCompositeOperation = 'source-over';
      }
      // Trees and rooftops in front must not cover the closing words.
      if (finale && !resting && time >= finale.at && time < finale.end) signed(c, finaleAge(show, finale, time), finale.sign);
      if (wish.open && scene.charge > 0.01) ring(scene.charge);
      c.restore();
    }
    // A newly chosen backdrop fades in over the last frame of the previous one.
    if (paused) ghost = undefined;
    if (ghost) {
      ghost.start ??= clock;
      const left = 1 - (clock - ghost.start) / 0.38;
      if (left > 0) {
        c.globalAlpha = left;
        c.drawImage(ghost.image, 0, 0, w, h);
        c.globalAlpha = 1;
      } else ghost = undefined;
    }
  }
  const shadeAll = (dim: number) => {
    c.globalAlpha = dim;
    c.fillStyle = '#060214';
    c.fillRect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2);
    c.globalAlpha = 1;
  };
  // The front layer is painted after the shade, so darken the ground again,
  // fading out above the waterline where the sparks are.
  const shadeFront = (dim: number) => {
    const top = h * 0.6, fall = c.createLinearGradient(0, top, 0, h * 0.8);
    fall.addColorStop(0, 'rgba(6,2,20,0)');
    fall.addColorStop(1, `rgba(6,2,20,${dim * 0.8})`);
    c.fillStyle = fall;
    c.fillRect(-w * 0.1, top, w * 1.2, h * 0.5);
  };
  const ring = (charge: number) => {
    const r = Math.min(62, h * 0.1);
    c.lineCap = 'round';
    for (const [alpha, width, end] of [[0.18, 3, 1], [0.95, 3.5, charge]]) {
      c.globalAlpha = alpha;
      c.strokeStyle = '#fff';
      c.lineWidth = width;
      c.beginPath();
      c.arc(w / 2, h * 0.57, r, -Math.PI / 2, -Math.PI / 2 + end * tau);
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  return {
    render,
    /** Which part of the sky a card window should show, in canvas pixels. */
    focus: () => scenery.focus,
    size: () => [w, h] as const,
    backdrop(next: typeof painter, fade: boolean) {
      if (next === painter) return;
      if (fade && previousFrame && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const image = surface(canvas.width, canvas.height).canvas;
        image.getContext('2d')!.drawImage(canvas, 0, 0);
        ghost = { image };
      }
      painter = next;
      scenery = painter(w, h, scale);
      frozen = undefined;
      // Painting a scene stalls one frame. Don't count it as a slow device.
      last = frames = slow = steady = 0;
    },
    ambient,
    ambientPeriod,
    setRecording(active: boolean, live = false) {
      // Pin the source throughout capture, including browser-chrome changes.
      recording = active;
      if (active && !live) free.length = 0;
      if (!active) resize();
    },
    pan(dx: number, dy: number) {
      targetX = Math.max(-0.055, Math.min(0.055, targetX + dx * 0.46));
      targetY = Math.max(-0.055, Math.min(0.055, targetY + dy * 0.46));
    },
    center() {
      targetX = targetY = 0;
    },
    toWorld(x: number, y: number): [number, number] {
      return [clamp(x - viewX), Math.min(0.7, clamp(y - viewY))];
    },
    fire(s: Shot) {
      free.push(plan?.stage ? dressShot(s, plan.stage.set) : { ...s, size: 0.9 });
      if (free.length > 12) free.shift();
    },
    dispose() {
      live?.dispose();
      observer.disconnect();
    }
  };
}
