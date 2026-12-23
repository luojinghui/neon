import type { Look } from './model';
import { heartPath, starPath } from './stickers';

const amounts: Partial<Record<Look['air'], number>> = { petal: 20, leaf: 16, foil: 30, dust: 34, heart: 16, star: 18, bubble: 18, pixel: 26 };
type Spark = { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number; spin: number; color: string };

/** 飘落物与拆封时迸出的彩屑。colors 是当前配色的变量表。 */
export function createWeather(canvas: HTMLCanvasElement, kind: Look['air'], colors: Record<string, string>) {
  const c = canvas.getContext('2d')!;
  const shapes: Partial<Record<Look['air'], Path2D>> = { heart: new Path2D(heartPath), star: new Path2D(starPath) };
  const tone = (...names: string[]) => names.map((name) => colors['--' + name]);
  const pop = tone('accent', 'foil', 'flag2');
  const tints: Partial<Record<Look['air'], string[]>> = { petal: tone('bloom1', 'bloom2'), foil: tone('foil'), leaf: tone('foil', 'flag2', 'leaf1') };
  const flakes = Array.from({ length: kind === 'none' ? 0 : (amounts[kind] ?? 64) }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: Math.random() ** 1.6,
    p: Math.random() * 6.3
  }));
  let sparks: Spark[] = [];
  let last = performance.now();
  let frame = requestAnimationFrame(tick);

  function drawFlake(f: (typeof flakes)[number], i: number, now: number) {
    const tint = tints[kind];
    const shape = shapes[kind];
    if (tint) {
      c.rotate(now / 1500 + f.p);
      c.scale(1, 0.55 + 0.4 * Math.sin(now / 900 + f.p));
      c.fillStyle = tint[i % tint.length];
      c.globalAlpha = kind === 'foil' ? 0.45 + 0.5 * Math.abs(Math.sin(now / 700 + f.p)) : 0.85;
      c.beginPath();
      if (kind === 'petal') c.ellipse(0, 0, 3.4 + f.z * 3, 2.6 + f.z * 2, 0, 0, 7);
      else if (kind === 'foil') c.rect(-1.4 - f.z * 1.6, -1 - f.z, 2.8 + f.z * 3.2, 2 + f.z * 2);
      else {
        const l = 6 + f.z * 5;
        c.moveTo(-l, 0);
        c.quadraticCurveTo(0, -l * 0.72, l, 0);
        c.quadraticCurveTo(0, l * 0.72, -l, 0);
      }
      c.fill();
    } else if (shape) {
      const size = (kind === 'heart' ? 0.28 : 0.24) + f.z * 0.3;
      c.rotate(Math.sin(now / 1400 + f.p) * 0.5);
      c.scale(size, size);
      c.fillStyle = pop[i % 3];
      c.globalAlpha = 0.92;
      c.fill(shape);
    } else if (kind === 'pixel') {
      const size = [4, 6, 8][i % 3];
      c.fillStyle = pop[i % 3];
      c.globalAlpha = 0.9;
      c.fillRect(-size / 2, -size / 2, size, size);
    } else if (kind === 'bubble') {
      const size = 5 + f.z * 13;
      c.globalAlpha = 0.75;
      c.beginPath();
      c.arc(0, 0, size, 0, 7);
      c.strokeStyle = '#fff';
      c.lineWidth = 1.4;
      c.stroke();
      c.fillStyle = 'rgb(255 255 255 / .22)';
      c.fill();
      c.beginPath();
      c.arc(-size * 0.36, -size * 0.36, size * 0.17, 0, 7);
      c.fillStyle = '#fff';
      c.fill();
    } else {
      const dust = kind === 'dust';
      c.fillStyle = dust ? '#ffe2ae' : '#fffdf6';
      c.globalAlpha = dust ? 0.2 + 0.35 * Math.abs(Math.sin(now / 1300 + f.p)) : 0.5 + f.z * 0.45;
      c.beginPath();
      c.arc(0, 0, dust ? 0.8 + f.z * 1.4 : 0.9 + f.z * 2.8, 0, 7);
      c.fill();
    }
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    for (const [i, f] of flakes.entries()) {
      const speed = kind === 'dust' ? -0.018 : kind === 'bubble' ? -0.03 - f.z * 0.04 : 0.035 + f.z * 0.075;
      f.y = (f.y + speed * dt + 1) % 1;
      c.save();
      c.translate((f.x + Math.sin(now / 2600 + f.p) * 0.025) * w, f.y * (h + 40) - 20);
      drawFlake(f, i, now);
      c.restore();
    }
    sparks = sparks.filter((s) => (s.age += dt) < s.life);
    for (const s of sparks) {
      s.vy += 340 * dt;
      s.vx *= 1 - dt * 1.4;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.age * s.spin);
      c.scale(1, Math.cos(s.age * s.spin * 1.7));
      c.globalAlpha = Math.min(1, (s.life - s.age) * 2);
      c.fillStyle = s.color;
      c.fillRect(-s.r, -s.r * 0.6, s.r * 2, s.r * 1.2);
      c.restore();
    }
  }
  return {
    scatter() {
      const palette = tone('foil', 'accent', 'paper');
      for (let i = 0; i < 54; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2;
        const v = 150 + Math.random() * 320;
        sparks.push({
          x: canvas.clientWidth / 2,
          y: canvas.clientHeight / 2,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          r: 1.5 + Math.random() * 2.6,
          age: 0,
          life: 1.3 + Math.random() * 1.1,
          spin: 4 + Math.random() * 9,
          color: palette[i % 3]
        });
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      c.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
}
