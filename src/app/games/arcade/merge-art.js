import { tau, path, circle, stars } from './base.js';
const fruit = ['#a388fd', '#ff6688', '#ffac3e', '#ff5863', '#8bd76e', '#ff9cbd', '#ffdd57', '#b193f9', '#83debb', '#5dce78'];
const pets = ['#f4c391', '#fff0dc', '#ff9467', '#ffe584', '#f6b0ca', '#b6d4ed', '#f5eeea', '#b5e597', '#ffba6e', '#eeeeff'];
function oval(c, x, y, a, b, rot, col) {
  c.beginPath();
  c.ellipse(x, y, a, b, rot, 0, tau);
  c.fillStyle = col;
  c.fill();
}
function bean(c, x, y, r, i, t, animal) {
  let color = (animal ? pets : fruit)[i];
  c.save();
  c.translate(x, y);
  c.rotate(0.126 * Math.sin(i * 75 + t * 0.55));
  c.scale(r, r);
  let dark = '#4a2941',
    ear = i === 1 ? '#ffabbd' : '#ffccb0';
  if (animal) {
    for (let d of [-1, 1]) {
      if (i % 3 === 1) {
        oval(c, 0.48 * d, -0.92, 0.224, 0.48, d * 0.23, color);
        oval(c, 0.48 * d, -0.94, 0.123, 0.34, d * 0.23, ear);
      } else if (i % 3 === 2) {
        path(
          c,
          [
            [0.22 * d, -0.75],
            [0.91 * d, -1.04],
            [0.85 * d, -0.26]
          ],
          color
        );
        path(
          c,
          [
            [0.42 * d, -0.66],
            [0.8 * d, -0.89],
            [0.77 * d, -0.5]
          ],
          ear
        );
      } else {
        circle(c, 0.67 * d, -0.63, 0.37, i === 9 ? dark : color);
        circle(c, 0.67 * d, -0.63, 0.226, i === 9 ? dark : ear);
      }
    }
  }
  circle(c, 0, 0, 1, color);
  c.save();
  c.clip();
  if (!animal) {
    if (i === 9)
      for (let d of [-1, 1])
        for (let a of [0.22, 0.64]) {
          c.beginPath();
          c.moveTo(0, -1.2);
          c.quadraticCurveTo(d * a * 2, 0, 0, 1.2);
          c.lineWidth = 0.102;
          c.strokeStyle = '#1ba563';
          c.stroke();
        }
    if (i === 1 || i === 2 || i === 6)
      for (let k = 0; k < 16; k++) {
        let a = (k * tau) / 16;
        oval(c, 0.81 * Math.cos(a), 0.8 * Math.sin(a), 0.043, 0.069, a, '#fff3addd');
      }
    if (i === 4 || i === 7)
      for (let k = 0; k < 7; k++)
        path(
          c,
          [
            [-1, k * 0.33 - 1],
            [1, k * 0.33 - 1.8]
          ],
          '#ffffff39',
          0.05
        );
  }
  const g = c.createRadialGradient(-0.38, -0.45, 0.06, -0.1, -0.12, 1.12);
  g.addColorStop(0, '#ffffff50');
  g.addColorStop(0.67, '#ffffff00');
  g.addColorStop(0.94, '#8d304025');
  g.addColorStop(1, '#62264144');
  circle(c, 0, 0, 1, g);
  c.restore();
  circle(c, 0, 0, 0.988, null, '#8c444e22', 0.028);
  if (!animal) {
    path(
      c,
      [
        [-0.03, -0.82],
        [0.015, -1.14]
      ],
      '#80522e',
      0.092
    );
    oval(c, 0.245, -1, 0.32, 0.14, -0.38, '#46ad56');
    if (i % 2) oval(c, -0.19, -1, 0.23, 0.12, 0.52, '#70d467');
  }
  oval(c, -0.46, -0.54, 0.18, 0.084, -0.66, '#ffffff89');
  if (animal && i % 2 === 0) oval(c, 0, 0.33, 0.48, 0.35, 0, '#fff5dd');
  for (let d of [-1, 1]) {
    if (animal && i === 9) oval(c, 0.39 * d, 0.026, 0.25, 0.3, 0.34 * d, dark);
    oval(c, 0.55 * d, 0.26, 0.156, 0.097, 0, '#fa648766');
    if (Math.sin(t * 2.2 + i) > 0.997) {
      path(
        c,
        [
          [0.36 * d - 0.063, 0.05],
          [0.36 * d + 0.063, 0.05]
        ],
        dark,
        0.055
      );
    } else {
      oval(c, 0.36 * d, 0.038, 0.082, 0.114, 0, animal && i === 9 ? 'white' : dark);
      circle(c, 0.36 * d - 0.018, -0.006, 0.025, 'white');
    }
  }
  if (animal) oval(c, 0, 0.175, 0.115, 0.071, 0, dark);
  c.beginPath();
  c.arc(0, 0.2, 0.139, 0.17, 2.97);
  c.strokeStyle = dark;
  c.lineWidth = 0.05;
  c.stroke();
  c.restore();
}
export function sprites(variant, planet) {
  return (c, x, y, r, i, t) => (variant === 1 ? planet(c, x, y, r, i, t) : bean(c, x, y, r, i, t, variant === 2));
}
export function glint(c, x, y, r, col, a) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  path(
    c,
    [
      [-r, 0],
      [-r * 0.28, -r * 0.28],
      [0, -r * 1.35],
      [r * 0.28, -r * 0.28],
      [r, 0],
      [r * 0.28, r * 0.28],
      [0, r * 1.35],
      [-r * 0.28, r * 0.28]
    ],
    col
  );
  c.restore();
}
function cloud(c, x, y, s, alpha) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.globalAlpha = alpha;
  c.beginPath();
  c.moveTo(-1, 0);
  c.bezierCurveTo(-1.1, -0.26, -0.98, -0.45, -0.68, -0.42);
  c.bezierCurveTo(-0.54, -1.05, 0.28, -1.04, 0.42, -0.55);
  c.bezierCurveTo(0.76, -0.64, 0.82, -0.38, 0.82, -0.31);
  c.bezierCurveTo(1.12, -0.31, 1.17, 0.035, 0.9, 0.06);
  c.bezierCurveTo(0.13, 0.14, -0.77, 0.14, -1, 0);
  c.fillStyle = '#fffef9';
  c.fill();
  c.restore();
}
function hills(c, w, h, s, pets) {
  for (let j = 0; j < 3; j++) {
    const y = h - [1.05, 0.6, 0.16][j] * s;
    const color = (pets ? ['#c9b8e6', '#a7a1da', '#797fc0'] : ['#b5e985', '#7ddb96', '#45bd95'])[j];
    for (let i = -1; i < w / s + 2; i++) {
      const x = i * s * 1.37 + j * s * 0.62;
      const k = y + Math.cos(i * 7 + j * 3) * s * 0.2;
      oval(c, x, k + s * 0.92, s * 1.43, s * 1.07, 0, color);
      for (let d = 0; d < 6; d++) {
        const dx = x + Math.sin(i * 43 + d * 7) * s * 0.66;
        const dy = k + (0.26 + Math.cos(d * 5 + i * 3) * 0.16) * s;
        oval(c, dx, dy, s * 0.018, s * 0.034, 0.6, '#ffffff54');
      }
    }
  }
  for (let i = 0; i < w / s + 1; i++) {
    let x = i * s * 1.13,
      y = h - s * (0.14 + 0.06 * Math.sin(i * 10));
    for (let j = 0; j < 5; j++) {
      let a = (j * tau) / 5;
      circle(c, x + Math.sin(a) * s * 0.05, y + Math.cos(a) * s * 0.05, s * 0.04, '#ffffffcf');
    }
    circle(c, x, y, s * 0.038, '#ffd543');
  }
}
export function backdrop(c, w, h, t, mode) {
  const s = Math.min(w, h) * 0.19;
  if (mode === 1) {
    stars(c, w, h, t);
    for (let i = 0; i < 3; i++) {
      const x = (0.13 + 0.35 * i) * w,
        y = (0.69 - 0.24 * i) * h;
      const g = c.createRadialGradient(x, y, 0, x, y, s * 2.2);
      g.addColorStop(0, ['#548eff32', '#8c7dff29', '#ff7dcb2e'][i]);
      g.addColorStop(1, '#7c66e400');
      c.fillStyle = g;
      c.fillRect(x - s * 2.2, y - s * 2.2, s * 4.4, s * 4.4);
    }
    for (let i = 0; i < 18; i++)
      glint(c, (i * 193.6) % w, (100 + i * 617.9) % h, s * 0.031 * (1 + 0.52 * Math.sin(t * 2 + i)), '#fffaded6', 0);
    return;
  }
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, mode ? '#909fe9' : '#66cbfa');
  g.addColorStop(0.5, mode ? '#e0c6f4' : '#ccf4fc');
  g.addColorStop(0.78, mode ? '#ffded6' : '#fff6c4');
  g.addColorStop(1, '#ffecd3');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const px = w * 0.81,
    py = h * 0.27;
  const glow = c.createRadialGradient(px, py, 0, px, py, s * 1.26);
  glow.addColorStop(0, '#fff9b9ba');
  glow.addColorStop(1, '#fff8b300');
  c.fillStyle = glow;
  c.fillRect(px - s * 1.26, py - s * 1.26, 2.52 * s, 2.52 * s);
  circle(c, px, py, s * 0.44, mode ? '#fffbea' : '#fff2a2');
  if (mode) {
    for (let i = 0; i < 18; i++)
      glint(
        c,
        (i * 193.6) % w,
        (103 + i * 611.9) % (0.69 * h),
        s * 0.036 * (1 + 0.32 * Math.sin(t * 2 + i)),
        '#fffbe0b8',
        0
      );
    for (let i = 0; i < 3; i++)
      circle(c, px + s * (i - 1) * 0.16, py + s * Math.sin(7 + i) * 0.14, s * (0.04 + 0.016 * i), '#ebdac6');
  } else {
    for (let i = 0; i < 12; i++) {
      let a = t * 0.08 + (tau * i) / 12;
      path(
        c,
        [
          [px + Math.cos(a) * s * 0.55, py + Math.sin(a) * s * 0.55],
          [px + Math.cos(a) * s * 0.66, py + Math.sin(a) * s * 0.66]
        ],
        '#fff3afb8',
        s * 0.046
      );
    }
  }
  const n = Math.max(5, Math.ceil(w / s));
  for (let i = 0; i < n; i++) {
    let x = (w + 2.4 * s) * ((i * 0.618 + t * 0.003) % 1) - s * 1.2;
    let y = h * (0.31 + 0.34 * ((i * 0.31 + 0.2) % 1));
    cloud(c, x, y, s * (0.48 + 0.48 * (i % 3) * 0.4), i % 2 ? 0.45 : 0.69);
  }
  hills(c, w, h, s, mode === 2);
}
export function showcase(E, paint, t) {
  const { w, h, c } = E;
  const size = Math.min(w * 0.164, h * 0.143),
    mid = h * 0.5;
  const blobs = [
    [-2.39, 0.16, 0.56, 3],
    [2.43, 0.21, 0.58, 5],
    [-1.19, 0.18, 0.8, 7],
    [1.21, 0.15, 0.81, 8],
    [0, -0.11, 1.03, 9],
    [-2, -0.88, 0.32, 2],
    [1.98, -0.94, 0.4, 4],
    [-0.71, 0.79, 0.46, 1],
    [0.56, 0.83, 0.39, 0]
  ];
  for (let [x, y, r, i] of blobs) {
    const X = w / 2 + x * size,
      Y = mid + (y + 0.063 * Math.sin(t * 1.7 + i)) * size;
    c.save();
    c.shadowColor = '#37246146';
    c.shadowBlur = 18;
    c.shadowOffsetY = 10;
    circle(c, X, Y, size * r * 0.95, '#ffffff');
    c.restore();
    paint(c, X, Y, size * r, i, t);
  }
  for (let i = 0; i < 12; i++) {
    const a = t * 0.06 + (i * tau) / 12,
      X = w / 2 + Math.cos(a) * size * 3.22,
      Y = mid + Math.sin(a) * size * 1.47;
    glint(c, X, Y, size * (0.07 + 0.022 * Math.sin(t * 3 + i)), '#fff7a8', a);
  }
}
