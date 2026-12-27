// Canvas art uses its own content palette, separate from the surrounding UIKit controls.
export const tau = Math.PI * 2,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  rand = (a, b) => a + Math.random() * (b - a),
  pick = (a) => a[Math.floor(Math.random() * a.length)],
  dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export function circle(c, x, y, r, color, stroke, w = 1) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke();
  }
}
export function text(c, s, x, y, size = 14, color = 'white', align = 'center') {
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.font = '600 ' + size + 'px "Segoe UI","Microsoft YaHei",sans-serif';
  c.fillText(s, x, y);
}
export function path(c, points, color, width = 0) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = c.lineCap = 'round';
    c.stroke();
  } else {
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
}
export function stars(c, w, h, t) {
  let g = c.createRadialGradient(w * 0.4, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#272955');
  g.addColorStop(0.62, '#151932');
  g.addColorStop(1, '#080d21');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 280; i++) {
    let x = (((i * 573.47) % 997) / 997) * w,
      y = (((i * 341.87) % 607) / 607) * h;
    c.globalAlpha = 0.52 + 0.32 * Math.sin(i * 34 + t);
    circle(c, x, y, i % 17 ? 0.9 : 1.8, '#cadfff');
    if (i % 17 === 0) {
      c.fillRect(x - 4, y - 0.45, 8, 0.9);
      c.fillRect(x - 0.45, y - 4, 0.9, 8);
    }
  }
  c.globalAlpha = 1;
}
export const directions = {
  ArrowUp: [0, -1],
  w: [0, -1],
  ArrowDown: [0, 1],
  s: [0, 1],
  ArrowLeft: [-1, 0],
  a: [-1, 0],
  ArrowRight: [1, 0],
  d: [1, 0]
};
export const timer = (t) => Math.floor(Math.ceil(t) / 60) + ':' + String(Math.ceil(t) % 60).padStart(2, '0');

export function pop(c, s, x, y, size = 20, color = '#fff') {
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '900 ' + size + 'px "Microsoft YaHei",sans-serif';
  c.lineJoin = 'round';
  c.lineWidth = 4;
  c.strokeStyle = '#182343bd';
  c.strokeText(s, x, y);
  c.fillStyle = color;
  c.fillText(s, x, y);
  c.restore();
}
