import { glow, landscape, random, shore, surface } from './landscape';
import { formations, drawFormation } from './formations';
import { duration, palette, score, type Show, type Shot, type Shell } from './show';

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

function bloom(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  shell: Shell,
  time: number,
  sprite: HTMLCanvasElement,
  gold: HTMLCanvasElement,
  quality: number,
  soft: boolean,
  yaw: number,
  pitch: number
) {
  const age = time - shell.at;
  const finale = shell.formation === 'willow';
  const patterned = !!shell.formation && !finale;
  if (age < -0.9 || age > 3.55) return;
  const rand = random(shell.seed);
  const x = shell.x * w,
    y = shell.y * h;
  const radius = Math.min(w * 0.355, h * (finale ? 0.29 : 0.255)) * shell.size;
  const tint = rgb(shell.color);
  const drift = (rand() - 0.5) * w * 0.14;
  const style = Math.floor(rand() * 4);
  const willow = finale || style === 1;
  const span = willow ? 3.55 : 2.85;
  if (age > span) return;
  // A slowing ascent, curved by a little crosswind.
  if (age < 0.55) {
    const wake = random(shell.seed + 0.35);
    for (let j = 0; j < 53; j++) {
      const u = -age + j * 0.009;
      if (u < 0 || u > 0.9) continue;
      const xt = x + drift * u + Math.sin(u * 6) * 2 + wake() * j * 0.07;
      const yt = y + (h * shore - y) * (0.28 * u + 0.92 * u * u) + wake() * j * 0.11;
      c.globalAlpha = (1 - j / 53) * (wake() * 0.65 + 0.35);
      c.drawImage(gold, xt - 6, yt - 6, 12, 12);
      if (!j) glow(c, xt, yt, 21, golden, 0.9);
    }
  }
  c.globalAlpha = 1;
  if (age < 0) return;
  const t = age;
  const fade = clamp(1 - t / span);
  glow(c, x, y, radius * (0.62 + t * 0.66), tint, fade * fade * 0.44);
  if (!soft && t < 0.27) glow(c, x, y, radius * (0.24 + t), '255,235,198', 0.87 * (1 - t / 0.27));
  // Project a spherical shell: particles heading towards the viewer travel less on screen.
  // Breaks illuminate small pockets of smoke that drift with the wind.
  const haze = random(shell.seed + 0.42);
  for (let i = 0; i < 10; i++) {
    const a = haze() * tau,
      r = haze() * radius * 0.72 * clamp(t * 2);
    glow(
      c,
      x + Math.cos(a) * r + radius * 0.06 * t,
      y + Math.sin(a) * r + radius * 0.045 * t,
      radius * (0.1 + 0.27 * haze()),
      tint,
      0.076 * fade * clamp(t * 6)
    );
  }
  const count = Math.floor((patterned ? 94 : finale ? 362 : shell.size > 0.65 ? 248 : 108) * quality);
  const drag = willow ? 1.48 : 1.94;
  const expansion = (v: number) => 1 - Math.exp(-drag * v);
  const gravity = (v: number) => radius * (willow ? 0.123 : 0.086) * v * v;
  const length = expansion(t);
  const cosY = Math.cos(yaw),
    sinY = Math.sin(yaw),
    cosX = Math.cos(pitch),
    sinX = Math.sin(pitch);
  for (let i = 0; i < count; i++) {
    const theta = i * 2.39996 + rand() * 0.053;
    const z = rand() * 2 - 1;
    const ring = !finale && style === 2 && i % 3 === 0;
    const speed =
      (ring ? 1.09 : Math.sqrt(1 - z * z) * (0.74 + rand() * 0.33)) *
      (!finale && style === 3 && i % 3 === 0 ? 0.52 : 1);
    // Rotate the spherical particle field around the viewing axes, then
    // project it. The near and far sparks shift at different rates.
    const sx = Math.cos(theta) * speed,
      sy = Math.sin(theta) * speed,
      sz = ring ? 0 : z;
    const depth = sz * cosY - sx * sinY;
    const lens = radius / (1 - 0.15 * (depth * cosX - sy * sinX));
    const vx = (sx * cosY + sz * sinY) * lens,
      vy = (sy * cosX + depth * sinX) * lens;
    const life = (patterned ? 1.38 : span) * (0.47 + rand() * 0.53),
      twinkle = rand(),
      hot = rand();
    const image = hot < 0.14 || (willow && hot < (finale ? 0.76 : 0.5)) ? gold : sprite;
    if (t > life) continue;
    const alpha = clamp((life - t) * 1.48) * (soft ? 0.53 : 1) * (0.1 + 0.9 * clamp(t * 5));
    const dx = x + vx * length + t * t * radius * 0.026,
      dy = y + vy * length + gravity(t);
    const tail = Math.max(0, t - (finale ? 1.14 : willow ? 0.88 : 0.55) * (0.65 + hot * 0.5));
    const tx = x + vx * expansion(tail) + tail * tail * radius * 0.026,
      ty = y + vy * expansion(tail) + gravity(tail);
    c.globalAlpha = alpha * (0.36 + hot * 0.38);
    c.strokeStyle = hot < 0.14 ? '#ffd3a0' : shell.color;
    c.lineWidth = 0.42 + hot * 0.56;
    c.beginPath();
    c.moveTo(tx, ty);
    c.quadraticCurveTo((tx + dx) * 0.5, (ty + dy) * 0.5 - radius * 0.008, dx, dy);
    c.stroke();
    // Small fragments hang behind the hot tips, shimmering as they cool.
    for (let j = 0; j < (willow ? 11 : 6); j++) {
      const u = (j + twinkle) / (willow ? 11 : 6);
      const v = tail * u + t * (1 - u);
      c.globalAlpha = alpha * (1 - u) * (0.52 + 0.43 * Math.sin(55 * t + i + j * 17));
      const px = x + vx * expansion(v) + v * v * radius * 0.026;
      const py = y + vy * expansion(v) + gravity(v) + (t - v) * 8 * twinkle;
      c.drawImage(image, px - 4, py - 4, 8, 8);
    }
    if (finale && hot > 0.65 && t > 1 + twinkle) {
      const elapsed = t - 1 - twinkle;
      const distance = radius * 0.096 * (1 - Math.exp(-3 * elapsed));
      for (let k = 0; k < 6; k++) {
        const a = theta + (k * tau) / 6;
        c.globalAlpha = alpha * clamp(1 - elapsed) * (0.56 + 0.42 * Math.cos(k + elapsed * 28));
        c.drawImage(gold, dx + distance * Math.cos(a) - 4, dy + distance * Math.sin(a) - 4, 8, 8);
      }
    }
    const r = (4.4 + hot * 5.9) * (0.6 + 0.4 * alpha);
    c.globalAlpha = alpha * (0.83 + 0.17 * Math.sin(t * 28 + twinkle * 67));
    c.drawImage(image, dx - r, dy - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
}

export function createScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', { alpha: false })!;
  let w = 0,
    h = 0,
    scale = 1;
  let scenery: ReturnType<typeof landscape>, sky: CanvasRenderingContext2D;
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
  let current: Show,
    patterns: ReturnType<typeof formations>,
    track: Shell[] = [];
  let last = 0,
    quality = 1;
  const free: Shell[] = [];
  function resize() {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    scale = Math.min(devicePixelRatio, 2, 1800 / Math.max(w, h));
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    scenery = landscape(w, h, scale);
    sky = surface(canvas.width, canvas.height);
    sky.scale(scale, scale);
    if (current) patterns = formations(current, w, h);
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const ambient = [
    [0.32, 0.345, 1.06, 0],
    [0.677, 0.395, 0.85, 0.56],
    [0.484, 0.51, 0.51, 1.49],
    [0.74, 0.314, 0.87, 2.55],
    [0.38, 0.395, 1.03, 3.12],
    [0.18, 0.493, 0.46, 4.03],
    [0.538, 0.292, 1.1, 5.44],
    [0.783, 0.471, 0.54, 6.2],
    [0.235, 0.38, 0.77, 7.28]
  ];
  function render(show: Show, time: number | null, clock: number, still: boolean, soft: boolean) {
    if (show !== current) {
      current = show;
      patterns = formations(show, w, h);
      track = score(show);
    }
    if (!still && clock - last > 0.048 && last > 0) quality = Math.max(0.58, quality - 0.008);
    else if (clock - last < 0.028) quality = Math.min(1, quality + 0.002);
    const ease = soft || still ? 1 : 1 - Math.exp(-18 * (clock - last));
    viewX += (targetX - viewX) * ease;
    viewY += (targetY - viewY) * ease;
    const offsetX = w * viewX,
      offsetY = h * viewY;
    last = clock;
    sky.clearRect(0, 0, w, h);
    sky.save();
    sky.translate(offsetX, offsetY);
    sky.globalCompositeOperation = 'lighter';
    const draw = (shell: Shell, t: number) =>
      bloom(sky, w, h, shell, t, particle(shell.color), gold, quality, soft, viewX * 3.9, viewY * 3.9);
    const resting = time === null || time > duration + 1.95 || still;
    // A new ambient ascent starts at the waterline only after the finale has faded.
    const idleTime = still ? 1.24 : time === null ? clock % 8.55 : ((time - duration - 1.95) % 8.55) - 0.9;
    if (resting) {
      const t = idleTime;
      ambient.forEach(([x, y, size, at], i) => {
        const shell = {
          x,
          y,
          at,
          size,
          seed: (i + 1) * 0.137,
          color: [show.color, palette[1], palette[5], palette[2]][i % 4]
        };
        draw(shell, t);
        if (!still && (time === null || time > duration + 1.95 + 8.55)) draw(shell, t < 4 ? t + 8.55 : t - 8.55);
      });
    } else {
      track.forEach((s) => draw(s, time));
      for (const s of track) {
        if (!s.formation || s.formation === 'willow') continue;
        sky.save();
        sky.translate(w * s.x, h * s.y);
        sky.strokeStyle = s.color;
        sky.lineWidth = 0.72;
        drawFormation(
          sky,
          patterns[s.formation],
          time - s.at,
          Math.min(w, h),
          s.formation === 'text',
          particle(s.color),
          gold,
          pigment,
          soft
        );
        sky.restore();
      }
    }
    if (!still) for (const s of free) draw(s, clock);
    while (free.length && clock - free[0].at > 3.6) free.shift();
    sky.restore();
    scenery(c, offsetX, offsetY);
    const line = h * shore + offsetY;
    c.save();
    c.beginPath();
    c.rect(0, 0, w, line);
    c.clip();
    c.drawImage(sky.canvas, 0, 0, w, h);
    c.restore();
    // Ripples sample compressed, mirrored strips of the actual sky.
    c.globalCompositeOperation = 'lighter';

    const t = still ? 0 : clock;
    // Light pools under each burst, broken into horizontal glints by the surface.
    const pools = resting
      ? ambient.map(([x, , size, at], i) => ({
          x,
          size,
          at,
          color: [show.color, palette[1], palette[5], palette[2]][i % 4]
        }))
      : track;
    const reflect = (s: Pick<Shell, 'x' | 'size' | 'at' | 'color'>, now: number) => {
      const age = now - s.at;
      if (age < 0 || age > 2.7) return;
      const fade = clamp(age * 6) * clamp(1 - age / 2.7);
      c.save();
      c.translate(w * s.x + offsetX, line);
      c.scale(1, 1.6);
      glow(c, 0, 0, Math.min(w, h) * 0.13 * s.size, rgb(s.color), fade * 0.26);
      c.restore();
      c.fillStyle = s.color;
      for (let j = 0; j < 70; j++) {
        const v = j / 70;
        const x = w * s.x + offsetX + Math.sin(j * 74 + t * 2) * v * w * 0.07;
        c.globalAlpha = 0.35 * fade * (1 - v) * (0.5 + 0.5 * Math.sin(t * 3 + j * 14));
        c.fillRect(x - 4, line + (h - line) * v * v, 6 + 12 * v, 1);
      }
      c.globalAlpha = 1;
    };
    pools.forEach((s) => reflect(s, resting ? idleTime : time));
    if (!still) free.forEach((s) => reflect(s, clock));
    for (let i = 0; i < h - line; i += 1.5) {
      const v = i / (h - line);
      const shift = (Math.sin(i * 43 + t * 2) + Math.sin(i * 2 - t * 3)) * (3 + v * 17);
      c.globalAlpha = (0.35 + 0.19 * Math.sin(i * 7 + t * 3)) * (1 - v * 0.85);
      c.drawImage(
        sky.canvas,
        0,
        (line - (i * line) / (h - line)) * scale,
        sky.canvas.width,
        4 * scale,
        shift,
        line + i,
        w,
        1.6
      );
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  return {
    render,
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
      free.push({ ...s, size: 0.9 });
      if (free.length > 12) free.shift();
    },
    dispose() {
      observer.disconnect();
    }
  };
}
