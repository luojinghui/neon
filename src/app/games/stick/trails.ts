import { WORLD, type GameState } from './engine';
import type { StickFxLayer } from './renderer';
import type { Trail } from './journey';
import { drawFourPointStar } from './scenery';
import { drawTrail } from './sky';
// 与角色共用游戏世界坐标。所有拖尾都收在角色身后，翻身时跟随桥面翻转。
// 尾焰随角色速度伸缩，停止时立即收起。
function exhaust(c: CanvasRenderingContext2D, t: number, power = 1) {
  const pulse = Math.sin(t * 18) * 0.065 + Math.sin(t * 29) * 0.036;
  const length = 0.47 + 0.53 * power + pulse;
  c.save();
  c.scale(length, 1 + pulse * 0.52);
  // 火焰轮廓、内焰与喷口。专用画布颜色，避免大面积辉光。
  const plume = c.createLinearGradient(0, 0, -33, 0);
  plume.addColorStop(0, '#86f1fc');
  plume.addColorStop(0.36, '#49bfff');
  plume.addColorStop(0.74, '#6182ef');
  plume.addColorStop(1, '#7763de55');
  c.fillStyle = plume;
  c.beginPath();
  c.moveTo(0, -3.4);
  c.quadraticCurveTo(-6, -6, -19, -4.5);
  c.lineTo(-14, -2.8);
  c.lineTo(-34, Math.sin(t * 16) * 1.25);
  c.lineTo(-18, 2);
  c.lineTo(-24, 4.1);
  c.quadraticCurveTo(-5, 5, 0, 3);
  c.fill();
  c.fillStyle = '#d5ffff';
  c.beginPath();
  c.moveTo(0, -2.2);
  c.quadraticCurveTo(-5, -3.4, -20, 0.1);
  c.quadraticCurveTo(-6, 2.9, 0, 1.8);
  c.fill();
  c.restore();
}
export function runningFoot(c: CanvasRenderingContext2D, fx: StickFxLayer, state: GameState, dt: number) {
  const h = state.hero,
    moving = state.phase === 'walking' && !state.teachWait;
  if (fx.footprint !== 'exhaust') {
    if (state.phase === 'walking')
      drawFoot(c, fx.footprint, h.x, h.y, h.flipAnim, fx.reducedMotion ? 0 : state.time, fx.reducedMotion ? 11 : h.x);
    return;
  }
  if (fx.engineHero !== h) {
    fx.engineHero = h;
    fx.jetX = h.x;
    fx.throttle = 0;
  }
  const speed = Math.max(0, Math.min(1, (h.x - fx.jetX) / Math.max(0.01, dt * WORLD.walkSpeed)));
  fx.jetX = h.x;
  if (!moving) {
    fx.throttle = 0;
    return;
  }
  fx.throttle += (speed - fx.throttle) * Math.min(1, dt * 22);
  drawFoot(
    c,
    'exhaust',
    h.x,
    h.y,
    h.flipAnim,
    fx.reducedMotion ? 0 : state.time,
    0,
    fx.reducedMotion ? 0.8 : fx.throttle
  );
}
function printMark(c: CanvasRenderingContext2D, id: Trail) {
  const oval = (x: number, y: number, w: number, h: number, f: string | CanvasGradient, r = 0) => {
    c.fillStyle = f;
    c.beginPath();
    c.ellipse(x, y, w, h, r, 0, Math.PI * 2);
    c.fill();
  };
  const path = (d: string, f: string | CanvasGradient) => {
    c.fillStyle = f;
    c.fill(new Path2D(d));
  };
  if (id === 'poop') {
    const shape = new Path2D(
      'M-6 6C-10 6 -10 1 -6.6 .2Q-8 -3 -4 -4Q-4 -6 0 -7L-1 -10Q4 -9 4 -5Q8 -4 6.5 .1C10 1 10 6 6 6Z'
    );
    c.lineJoin = 'round';
    c.strokeStyle = '#f4bf83';
    c.lineWidth = 1.35;
    c.stroke(shape);
    c.fillStyle = '#995633';
    c.fill(shape);
    path('M-6 0Q-1 -1 4 -2Q-4 -4 -6 0M-4 -4Q0 -6 3 -5Q0 -3 -4 -4', '#d88d50');
    for (const i of [-1, 1]) oval(i * 3, 1.4, 1.08, 1.4, '#fff7dc');
    path('M-1.45 2.8Q0 5.8 1.45 2.8Z', '#fff0ce');
  } else if (id === 'paw') {
    c.fillStyle = '#ffdab3';
    path('M-5 4C-6 2 -2 -2 0 -2S6 2 5 4S2 5 0 5S-4 7 -5 4', '#ffd6b6');
    for (const i of [-1, 1]) {
      oval(i * 5, -2, 1.35, 2.1, '#ffd6b6', i * 0.45);
      oval(i * 1.9, -4.8, 1.48, 2.2, '#ffd6b6', i * 0.14);
    }
  } else if (id === 'petal') {
    path('M0 6C-3 3 -8 -4 -1 -7L0 -4L1 -7C8 -5 4 4 0 6', '#ffb0c6');
    path('M0 6Q.4 0 1 -7C8 -5 4 4 0 6', '#ffe1e0');
  } else if (id === 'bubble') {
    oval(0, 0, 5, 5, '#82d7ff35');
    c.lineWidth = 1;
    c.strokeStyle = '#b7e5fb';
    c.stroke();
    oval(-1.6, -2, 1.65, 0.95, '#ebfffa', -0.63);
    oval(2, 2.8, 1.1, 0.58, '#f5bdff', -0.6);
  }
}
export function drawFoot(
  c: CanvasRenderingContext2D,
  id: Trail,
  x: number,
  y: number,
  flip: number,
  t: number,
  distance: number,
  power = 1
) {
  if (!id || id === 'none' || Math.abs(flip) < 0.12) return;
  c.save();
  c.translate(x, y);
  c.scale(1, flip);
  if (id === 'exhaust') {
    c.translate(-8, -9);
    exhaust(c, t, power);
  } else if (id === 'poop' || id === 'paw') {
    // 间隔由实际行进距离决定，教学慢速过桥时脚印也不会滑动。
    const gap = id === 'paw' ? 18 : 27;
    const k = Math.floor(distance / gap);
    for (let j = 0; j < (id === 'paw' ? 3 : 2); j++) {
      const dx = distance - (k - j) * gap;
      const f = dx / (2 * gap),
        a = id === 'paw' ? ((k - j) % 2 === 0 ? 1 : -1) : 0;
      c.save();
      c.translate(-16 - dx, -7 + a * 1.8);
      c.globalAlpha *= Math.min(1, dx / 5) * Math.max(0, 1 - dx / (gap * (id === 'paw' ? 3 : 2))) * 0.93;
      c.rotate(a * 0.35);
      c.scale(0.85 - f * 0.21, 0.85 - f * 0.21);
      printMark(c, id);
      c.restore();
    }
  } else if (id === 'bubble' || id === 'petal') {
    for (let j = 0; j < 4; j++) {
      const f = (j * 0.25 + distance / 64) % 1;
      c.save();
      c.translate(-10 - f * 54, -5 - f * (10 + j * 2) + Math.sin(j * 3.1 + t * 3) * 2);
      c.globalAlpha *= Math.sin(Math.PI * f) * 0.92;
      c.rotate(id === 'petal' ? j + f * 3.8 : 0);
      const z = 0.52 + (j % 3) * 0.17;
      c.scale(z, z);
      printMark(c, id);
      c.restore();
    }
  } else drawTrail(c, id, 0, 0, 1, t);
  c.restore();
}
// 在小图标里固定一个易辨认的动作帧。
export function trailIcon(el: HTMLCanvasElement, id: Trail) {
  const c = el.getContext('2d');
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, el.width, el.height);
  c.setTransform(3, 0, 0, 3, 84, 48);
  if (id === 'none') {
    c.strokeStyle = '#a9a5af';
    c.lineWidth = 1.7;
    c.beginPath();
    c.arc(0, 0, 9, 0, Math.PI * 2);
    c.moveTo(-6, 6);
    c.lineTo(6, -6);
    c.stroke();
  } else if (id === 'exhaust') {
    c.translate(16, 0);
    c.scale(1.08, 1.32);
    exhaust(c, 0.18);
  } else if (id === 'sand') {
    c.fillStyle = '#ffdf92';
    drawFourPointStar(c, -10, 4, 3);
    drawFourPointStar(c, 1, -2, 8);
    drawFourPointStar(c, 10, 4, 4);
  } else if (id === 'whale') {
    c.translate(-4, 5);
    c.rotate(-0.32);
    c.scale(0.85, 1.3);
    drawTrail(c, id, 28, 2, 1, 0.44);
    c.fillStyle = '#bce9ff';
    drawFourPointStar(c, 18, -3, 3);
  } else if (id === 'poop') {
    c.translate(0, 2);
    c.scale(1.38, 1.38);
    printMark(c, id);
  } else {
    for (let j = 0; j < 2; j++) {
      c.save();
      c.translate(j ? 6 : -7, j ? -3 : 4);
      c.rotate(id === 'bubble' ? 0 : j ? 0.65 : -0.45);
      const k = j ? 1.23 : 0.82;
      c.scale(k, k);
      printMark(c, id);
      c.restore();
    }
  }
}
