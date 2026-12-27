import { circle, clamp, tau, path, text } from './base.js';
import { pop } from './stage.js';

// The art palette is part of the arena, not an override for shared controls.
export const colors = ['#ff7433', '#854dff', '#13cfb5', '#fa4090', '#39b9ff'];
export function pointer(c, x, y, angle, col, size = 12) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  path(
    c,
    [
      [size, 0],
      [-size * 0.7, -size * 0.72],
      [-size * 0.39, 0],
      [-size * 0.7, size * 0.72]
    ],
    col
  );
  c.strokeStyle = '#172444';
  c.lineWidth = 2;
  c.lineJoin = 'round';
  c.stroke();
  c.restore();
}

export function compass(E, g, t) {
  const { c, w, h } = E;
  const side = Math.min(w * 0.227, h * 0.224, 112),
    r = side * 0.5;
  const unit = side / (Math.min(118, g.limit) * 2.1);
  c.save();
  c.translate(14 + r, h - 18 - r);
  circle(c, 0, 0, r + 1.7, '#102341cf', '#ffffffe8', 2.4);
  circle(c, 0, 0, r * 0.85, null, '#b4eff755');
  circle(c, 0, 0, r * 0.49, null, '#b4eff733');
  for (let i = -1; i <= 1; i += 2) {
    path(
      c,
      [
        [i * r * 0.86, 0],
        [i * r * 0.96, 0]
      ],
      '#c4ffed',
      1.9
    );
    path(
      c,
      [
        [0, i * r * 0.86],
        [0, i * r * 0.96]
      ],
      '#c4ffed',
      1.9
    );
  }
  c.rotate(g.yaw);
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.clip();
  if (g.frenzy) circle(c, 0, 0, r * 0.96, null, '#ff5f42', 3);
  else {
    c.strokeStyle = '#bcddf197';
    c.lineWidth = 1.2;
    c.strokeRect(-80 * unit, -80 * unit, 160 * unit, 160 * unit);
  }
  for (const a of g.items)
    if (!g.claimed[a.id] && a.type === 3) {
      c.fillStyle = '#e1f8ff75';
      c.fillRect(a.x * unit, a.y * unit, 1.65, 1.65);
    }
  for (const p of g.holes)
    if (!p.stun && p !== g.me) {
      circle(c, p.x * unit, p.y * unit, 3.35, colors[p.idx], '#202844', 0.9);
    }
  const p = g.me;
  if (!p.stun) {
    circle(c, p.x * unit, p.y * unit, 7 + 3 * Math.sin(4 * t), null, '#ffffff83', 1.2);
    circle(c, p.x * unit, p.y * unit, 4.1, colors[p.idx], 'white', 1.4);
  }
  c.restore();
}

export function frenzy(E, g, t) {
  const { c, w, h } = E;
  const phase = Math.max(0, 10 - g.seconds);
  const intensity = 0.16 + 0.07 * Math.sin(t * 9);
  const gradient = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  gradient.addColorStop(0, '#e3032900');
  gradient.addColorStop(0.62, '#f7061611');
  gradient.addColorStop(1, '#ff1624');
  c.save();
  c.globalAlpha = intensity + 0.1;
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  c.globalAlpha = 1;
  if (phase < 1.5) {
    c.save();
    const scale = clamp(phase * 8, 0, 1) + 0.05 * Math.sin(phase * 12);
    c.translate(w / 2, h < 440 ? h * 0.32 : h * 0.26);
    c.scale(scale, scale);
    c.rotate(-0.08);
    const width = Math.min(w * 0.35, 138);
    path(
      c,
      [
        [-width, -22],
        [width + 15, -22],
        [width - 4, 23],
        [-width - 12, 23]
      ],
      '#ff493a'
    );
    path(
      c,
      [
        [-width, 23],
        [width - 4, 23],
        [width - 13, 27],
        [-width - 14, 30]
      ],
      '#ffda42'
    );
    pop(c, '疯狂吞噬', 0, 0, 28, '#fff5ae');
    c.restore();
  } else {
    const y = h < 450 ? h - 35 : 108;
    const n = Math.max(1, Math.ceil(g.seconds));
    c.translate(w / 2, y);
    circle(c, 0, 0, 22, '#3a143ae5', '#ffae47', 3);
    c.beginPath();
    c.arc(0, 0, 22, -Math.PI * 0.5, -Math.PI * 0.5 + (g.seconds / 10) * tau);
    c.strokeStyle = '#ff3951';
    c.lineWidth = 5;
    c.stroke();
    pop(c, n, 0, 0, 20 + 4 * (g.seconds % 1) ** 6, '#fff4ae');
  }
  c.restore();
}

export function comboBar(E, p) {
  if (p.combo < 3) return;
  const { c, w, h } = E;
  const factor = p.combo >= 15 ? 3 : p.combo >= 6 ? 2 : 1;
  c.save();
  c.translate(w / 2, h < 430 ? h * 0.215 : Math.min(h * 0.216, 107));
  c.rotate(-0.058);
  const popSize = h < 430 ? 16 : 21;
  pop(c, p.combo + ' 连吞' + (factor > 1 ? '  ×' + factor : ''), 0, 0, popSize, '#ffe369');
  const y = popSize * 0.8;
  path(
    c,
    [
      [-41, y],
      [41, y]
    ],
    '#13203b8a',
    6
  );
  path(
    c,
    [
      [-41, y],
      [-41 + (82 * p.chain) / 1.38, y]
    ],
    '#ffce29',
    4
  );
  c.restore();
}

export function pad(c, g) {
  if (!g.stick || !g.drag || !g.aim) return;
  const { drag: d, aim: a } = g;
  circle(c, d.x, d.y, 43, '#15234159', '#ffffffbd', 2);
  circle(c, d.x, d.y, 33, null, '#ffffff77', 1.5);
  path(
    c,
    [
      [d.x, d.y],
      [a.x, a.y]
    ],
    '#fffeff54',
    15
  );
  circle(c, a.x, a.y, 17, '#ffffffba', '#fff', 2);
}
