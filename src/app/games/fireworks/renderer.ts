import { glow, landscape, night, random, shore, surface } from './landscape';
import { formations, drawFormation, outlineStars } from './formations';
import { createPortraitPainter } from './particles';
import { decodeParticles } from './particlesCodec';
import { duration, palette, score, type Outline, type Show, type Shot, type Shell } from './show';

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

const previews = new WeakMap<HTMLCanvasElement, ReturnType<typeof createPortraitPainter>>();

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
    let paint = previews.get(canvas);
    if (!paint) {
      paint = createPortraitPainter();
      previews.set(canvas, paint);
    }
    paint(c, decodeParticles(points), 2, 312, color);
  } else {
    drawFormation(c, outlineStars(points, 272), 1.8, 368, false, spark(rgb(color)), spark(golden), spark, true);
  }
  c.restore();
}

// Reuse each seed's 3D velocities across frames, camera moves and resizes.
function trajectories(shell: Shell) {
  const rand = random(shell.seed);
  const drift = (rand() - 0.5) * 0.14;
  const style = shell.style ?? Math.floor(rand() * 4);
  const finale = shell.formation === 'willow';
  const patterned = !!shell.formation && !finale;
  const willow = finale || style === 1;
  const span = patterned ? 1.38 : willow ? 3.55 : 2.85;
  const count = patterned ? 44 : finale ? 362 : shell.size > 0.65 ? 248 : shell.size < 0.3 ? 36 : 108;
  const stars = Array.from({ length: count }, (_, i) => {
    const theta = i * 2.39996 + rand() * 0.053;
    const z = rand() * 2 - 1;
    const ring = !finale && style === 2 && i % 3 === 0;
    const speed =
      (ring ? 1.09 : Math.sqrt(1 - z * z) * (0.74 + rand() * 0.33)) *
      (!finale && style === 3 && i % 3 === 0 ? 0.52 : 1);
    return {
      theta,
      sx: Math.cos(theta) * speed,
      sy: Math.sin(theta) * speed,
      sz: ring ? 0 : z,
      life: span * (0.47 + rand() * 0.53),
      twinkle: rand(),
      hot: rand()
    };
  });
  return { stars, drift, span, willow, finale, patterned, tint: rgb(shell.color) };
}

function bloom(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  shell: Shell,
  time: number,
  sprite: HTMLCanvasElement,
  gold: HTMLCanvasElement,
  paths: ReturnType<typeof trajectories>,
  detail: number,
  soft: boolean,
  yaw: number,
  pitch: number
) {
  const age = time - shell.at;
  const { stars, span, willow, finale, patterned, tint } = paths;
  const x = shell.x * w,
    y = shell.y * h;
  const radius = Math.min(w * 0.355, h * (finale ? 0.29 : 0.255)) * shell.size;
  const drift = paths.drift * w;
  const intensity = shell.size < 0.3 ? 0.4 : 1;
  if (age > span) return;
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
      if (!j) glow(c, xt, yt, 21, golden, 0.9);
    }
  }
  c.globalAlpha = 1;
  if (age < 0) return;
  const t = age;
  const fade = clamp(1 - t / span);
  glow(c, x, y, radius * (0.62 + t * 0.66), tint, intensity * fade * fade * (patterned ? 0.15 : 0.37));
  if (!soft && t < 0.27) glow(c, x, y, radius * (0.24 + t), '255,235,198', 0.87 * (1 - t / 0.27));
  // Breaks illuminate small pockets of smoke that drift with the wind.
  const haze = random(shell.seed + 0.42);
  for (let i = 0; i < detail * 4 + 2; i++) {
    const a = haze() * tau,
      r = haze() * radius * 0.72 * clamp(t * 2);
    glow(
      c,
      x + Math.cos(a) * r + radius * 0.06 * t,
      y + Math.sin(a) * r + radius * 0.045 * t,
      radius * (0.1 + 0.27 * haze()),
      tint,
      0.076 * intensity * fade * clamp(t * 6)
    );
  }
  const samples = willow ? 2 ** detail : detail;
  const count = detail ? stars.length : Math.floor(stars.length * 0.77);
  const drag = willow ? 1.48 : 1.94;
  const expansion = (v: number) => 1 - Math.exp(-drag * v);
  const gravity = (v: number) => radius * (willow ? 0.123 : 0.086) * v * v;
  const length = expansion(t);
  const cosY = Math.cos(yaw),
    sinY = Math.sin(yaw),
    cosX = Math.cos(pitch),
    sinX = Math.sin(pitch);
  for (let i = 0; i < count; i++) {
    const { sx, sy, sz, life, theta, twinkle, hot } = stars[i];
    if (t > life) continue;
    // Rotate the spherical field, then project it onto the viewer's plane.
    const depth = sz * cosY - sx * sinY;
    const lens = radius / (1 - 0.15 * (depth * cosX - sy * sinX));
    const vx = (sx * cosY + sz * sinY) * lens,
      vy = (sy * cosX + depth * sinX) * lens;
    const image = hot < 0.14 || (willow && hot < (finale ? 0.76 : 0.5)) ? gold : sprite;
    const alpha = intensity * clamp((life - t) * 1.48) * (soft ? 0.78 : 1) * (0.1 + 0.9 * clamp(t * 5));
    const dx = x + vx * length + t * t * radius * 0.026,
      dy = y + vy * length + gravity(t);
    const tail = Math.max(0, t - (finale ? 1.14 : willow ? 0.88 : 0.55) * (0.65 + hot * 0.5));
    const tx = x + vx * expansion(tail) + tail * tail * radius * 0.026,
      ty = y + vy * expansion(tail) + gravity(tail);
    // During ignition many tails overlap at the core. Start a trail only
    // once the head has visibly cleared its origin.
    if ((dx - tx) ** 2 + (dy - ty) ** 2 > 4) {
      c.globalAlpha = alpha * (0.36 + hot * 0.38);
      c.strokeStyle = hot < 0.14 ? '#ffd3a0' : shell.color;
      c.lineWidth = 0.42 + hot * 0.56;
      c.beginPath();
      c.moveTo(tx, ty);
      const mid = (t + tail) / 2;
      const bend = expansion(mid);
      // The curve passes through the actual half-time position. Gravity
      // bends a long willow trail much more than a short spherical burst.
      c.quadraticCurveTo(
        2 * (x + vx * bend + mid * mid * radius * 0.026) - (tx + dx) * 0.5,
        2 * (y + vy * bend + gravity(mid)) - (ty + dy) * 0.5,
        dx,
        dy
      );
      c.stroke();
      // Small fragments hang behind the hot tips, shimmering as they cool.
      for (let j = 0; j < samples; j++) {
        const u = (j + twinkle) / samples;
        const v = tail * u + t * (1 - u);
        c.globalAlpha = alpha * (1 - u) * (soft ? 0.52 : 0.52 + 0.43 * Math.sin(55 * t + i + j * 17));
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
        c.globalAlpha = alpha * clamp(1 - elapsed) * (soft ? 0.56 : 0.56 + 0.42 * Math.cos(k + elapsed * 28));
        c.drawImage(gold, dx + distance * Math.cos(a) - 4, dy + distance * Math.sin(a) - 4, 8, 8);
      }
    }
    const r = (4.4 + hot * 5.9) * (0.6 + 0.4 * alpha);
    c.globalAlpha = alpha * (soft ? 0.83 : 0.83 + 0.17 * Math.sin(t * 28 + twinkle * 67));
    c.drawImage(image, dx - r, dy - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
}

export function createScene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', { alpha: false })!;
  let w = 0,
    h = 0,
    scale = 1,
    scaleY = 1;
  let recording = false;
  let paintPortrait: ReturnType<typeof createPortraitPainter> | undefined;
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
  const paths = new WeakMap<Shell, ReturnType<typeof trajectories>>();
  let last = 0,
    detail = 2,
    frames = 0,
    slow = 0,
    steady = 0;
  let frozen: { time: number | null; soft: boolean } | undefined;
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
    scenery = landscape(w, h, scale);
    sky = surface(canvas.width, canvas.height);
    sky.scale(scaleX, scaleY);
    if (current) patterns = formations(current, w, h);
  }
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
  function render(show: Show, time: number | null, clock: number, soft: boolean, paused = false) {
    // Reuse the paused or covered frame until the camera or content changes.
    if (paused && frozen?.time === time && frozen.soft === soft && current === show && viewX === targetX && viewY === targetY)
      return;
    frozen = paused ? { time, soft } : undefined;
    if (show !== current) {
      if (show.text !== current?.text || show.outlines !== current?.outlines) patterns = formations(show, w, h);
      current = show;
      track = score(show);
      for (let i = 0; i < ambient.length; i += 4) {
        ambient[i].color = show.color;
        paths.delete(ambient[i]);
      }
    }
    if (last && !paused) adapt(clock - last);
    const ease = paused ? 1 : 1 - Math.exp(-18 * (clock - last));
    viewX += (targetX - viewX) * ease;
    viewY += (targetY - viewY) * ease;
    if (Math.abs(viewX - targetX) * canvas.width < 0.01) viewX = targetX;
    if (Math.abs(viewY - targetY) * canvas.height < 0.01) viewY = targetY;
    const offsetX = w * viewX,
      offsetY = h * viewY;
    last = paused ? 0 : clock;
    sky.clearRect(0, 0, w, h);
    sky.save();
    sky.translate(offsetX, offsetY);
    sky.globalCompositeOperation = 'lighter';
    const draw = (shell: Shell, t: number) => {
      if (t - shell.at < -0.9 || t - shell.at > 3.55) return;
      let path = paths.get(shell);
      if (!path) {
        path = trajectories(shell);
        paths.set(shell, path);
      }
      bloom(sky, w, h, shell, t, particle(shell.color), gold, path, detail, soft, viewX * 3.9, viewY * 3.9);
    };
    const resting = time === null || time > duration + 1.95;
    // A new ambient ascent starts at the waterline only after the finale has faded.
    const idleTime = time === null ? clock % ambientPeriod : ((time - duration - 1.95) % ambientPeriod) - 0.9;
    if (resting) {
      const t = idleTime;
      ambient.forEach((shell) => {
        draw(shell, t);
        if (time === null || time > duration + 1.95 + ambientPeriod) draw(shell, t < 4 ? t + ambientPeriod : t - ambientPeriod);
      });
    } else {
      track.forEach((s) => draw(s, time));
      for (const s of track) {
        if (!s.formation || s.formation === 'willow') continue;
        const age = time - s.at;
        if (age < 0 || age > 7.3) continue;
        const stars = s.formation === 'text' ? patterns.text : patterns.images[s.photo ?? 0];
        sky.save();
        sky.translate(w * s.x, h * s.y);
        if (Array.isArray(stars)) {
          sky.strokeStyle = s.color;
          sky.lineWidth = 0.72;
          drawFormation(sky, stars, age, Math.min(w, h), s.formation === 'text', particle(s.color), gold, pigment, soft, detail);
        } else {
          paintPortrait ??= createPortraitPainter();
          paintPortrait(sky, stars, age, patterns.portraitWidth, s.color);
        }
        sky.restore();
      }
    }
    for (const s of free) draw(s, clock);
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

    const t = clock;
    // Light pools under each burst, broken into horizontal glints by the surface.
    const pools = resting ? ambient : track;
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
      const glints = 30 + detail * 20;
      for (let j = 0; j < glints; j++) {
        const v = j / glints;
        const x = w * s.x + offsetX + Math.sin(j * 74 + t * 2) * v * w * 0.07;
        c.globalAlpha = 0.35 * fade * (1 - v) * (0.5 + 0.5 * Math.sin(t * 3 + j * 14));
        c.fillRect(x - 4, line + (h - line) * v * v, 6 + 12 * v, 1);
      }
      c.globalAlpha = 1;
    };
    pools.forEach((s) => reflect(s, resting ? idleTime : time));
    free.forEach((s) => reflect(s, clock));
    const strip = 4.5 - detail;
    for (let i = 0; i < h - line; i += strip) {
      const v = i / (h - line);
      const shift = (Math.sin(i * 43 + t * 2) + Math.sin(i * 2 - t * 3)) * (3 + v * 17);
      c.globalAlpha = (0.35 + 0.19 * Math.sin(i * 7 + t * 3)) * (1 - v * 0.85);
      c.drawImage(
        sky.canvas,
        0,
        (line - (i * line) / (h - line)) * scaleY,
        sky.canvas.width,
        4 * scaleY,
        shift,
        line + i,
        w,
        strip + 0.1
      );
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }
  return {
    render,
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
      free.push({ ...s, size: 0.9 });
      if (free.length > 12) free.shift();
    },
    dispose() {
      observer.disconnect();
    }
  };
}
