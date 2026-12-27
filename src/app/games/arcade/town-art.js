import { clamp, circle, path, text, tau, timer } from './base.js';
import { tree, vehicle, coin, pop } from './stage.js';

// Diorama materials, runner liveries and race artwork.
export const runnerColors = ['#ff782e', '#29b9ff', '#b179ff', '#fe669d'];
const scarves = ['#12bafa', '#ff593e', '#ffcf27', '#37d7c8'];
const grass = [
  ['#8fd65f', '#a4df6a'],
  ['#f8b45b', '#ffce73'],
  ['#bbdef4', '#dceaef']
];
const roofs = ['#ff6950', '#258fa3', '#e88832', '#4e81dc'];
const ink = '#28213f',
  snow = '#fff7e8',
  gold = '#ffd23c';

function fox(v, p, slot, x, z, s, t, season, air, squash, hit) {
  const { box, round, shadow, bright, ring } = v;
  const y = air * 0.66 + 0.12,
    lean = (p.x - p.oldX) * air * 0.11 + hit * 0.075;
  const height = 1 + air * 0.055 - squash * 0.16,
    width = 1 + squash * 0.13;
  const blink = (t + slot * 2.03) % 4.3 > 0.115 ? 1 : 0.16;
  const b = (u, h, q, w, f, d, c, k = box) =>
    k(x + (u * width + h * lean) * s, z + q * s, y + h * height * s, w * s * width, d * s, f * height * s, c, 0, 0, -lean);
  const fur = !slot && season === 2 ? '#eff5ff' : runnerColors[slot];
  const scarf = !slot && season === 2 ? '#fa445e' : scarves[slot];
  shadow(x, z, (1.53 - air * 0.55) * s, s, 0.204);
  b(0, 0.4, 0, 0.72, 0.61, 0.61, fur, round);
  b(0, 0.81, 0, 0.91, 0.69, 0.72, fur, round);
  b(0, 0.28, 0.28, 0.52, 0.33, 0.16, snow);
  b(0, 0.65, 0.353, 0.79, 0.3, 0.12, snow, round);
  b(0, 0.57, 0.41, 0.36, 0.14, 0.15, snow);
  b(0, 0.671, 0.49, 0.135, 0.1, 0.075, ink);
  for (let d of [-1, 1]) {
    b(d * 0.282, 0.854, 0.369, 0.104, 0.159 * blink, 0.05, ink);
    if (blink === 1) b(d * 0.268, 0.898, 0.399, 0.04, 0.043, 0.014, '#ffffff', bright);
    b(d * 0.308, 0.725, 0.417, 0.126, 0.055, 0.013, '#ff9c86');
    b(d * 0.293, 1.2, 0, 0.236, 0.26, 0.246, fur);
    b(d * 0.293, 1.35, 0, 0.236, 0.083, 0.246, ink);
    b(d * 0.293, 1.207, 0.127, 0.13, 0.135, 0.023, '#ffae9c');
    b(d * (0.21 + 0.04 * air), 0.08 + 0.052 * air * d, 0.08 + 0.135 * air * d, 0.23, 0.24, 0.37, ink, round);
  }
  const wag = 0.07 * Math.sin(t * 5 + slot) + air * 0.14;
  b(-0.446, 0.41 + wag, -0.23, 0.4, 0.29, 0.27, fur);
  b(-0.682, 0.52 + wag * 1.45, -0.23, 0.19, 0.26, 0.26, snow);
  b(0, 0.432, 0.056, 0.79, 0.15, 0.692, scarf);
  b(0.435, 0.403 + air * 0.05, 0.156, 0.32, 0.158, 0.195, scarf);
  b(0.576, 0.386 + air * 0.11, 0.164, 0.08, 0.157, 0.2, snow);
  if (p.shield || p.grace > 0) {
    ring(x, z, y + 0.14, 1.46 * s, 1.46 * s, 0.64 * s, p.shield ? '#fff04c' : '#b3faff');
    for (let j = 0; j < 4; j++) {
      const a = t * 3.4 + (j * tau) / 4;
      bright(
        x + s * 0.66 * Math.sin(a),
        z + s * 0.66 * Math.cos(a),
        y + s * (0.6 + 0.35 * Math.sin(a * 2 + t)),
        0.08,
        0.08,
        0.09,
        '#fff8ba',
        a
      );
    }
  }
}

function house(v, x, z, index, season) {
  const { box, bright, shadow } = v;
  const roof = roofs[Math.abs(index) % roofs.length];
  shadow(x, z, 5.1, 4.1, 0.21);
  box(x, z, 1.01, 2.67, 2.08, 1.84, '#ffe9bd');
  for (let i = 0; i < 4; i++) {
    box(x, z, 2.03 + i * 0.24, 3.07 - 0.64 * i, 2.45, 0.27, i === 3 && season === 2 ? '#f5fdff' : roof);
  }
  for (let d of [-1, 1]) {
    box(x + d * 0.83, z + 1.053, 1.11, 0.56, 0.09, 0.76, '#497d9b');
    box(x + d * 0.83, z + 1.112, 1.14, 0.055, 0.04, 0.8, '#fff5de');
    box(x + d * 0.83, z + 1.112, 1.13, 0.59, 0.04, 0.052, '#fff5de');
    box(x + d * 1.35, z, 1.24, 0.08, 0.64, 0.61, '#49859f');
  }
  box(x, z + 1.08, 0.74, 0.65, 0.09, 1.17, '#42768a');
  for (let i = -4; i <= 4; i++) box(x + i * 0.32, z + 1.33, 1.76, 0.32, 0.55, 0.14, i % 2 ? roof : snow);
  bright(x + 0.17, z + 1.14, 0.66, 0.1, 0.07, 0.1, '#fff7b4');
  box(x + 0.84, z - 0.52, 2.58, 0.38, 0.48, 1.05, '#96503c');
  box(x + 0.84, z - 0.52, 3.09, 0.52, 0.61, 0.14, '#efc6ac');
}
function checkpoint(v, Y, t) {
  for (let i = -11; i <= 11; i++) {
    for (let j = 0; j <= 1; j++) v.box(i * 0.47, Y + 0.37 - j * 0.225, 0.055, 0.47, 0.226, 0.02, (i + j) % 2 ? ink : snow);
  }
  for (let d of [-1, 1]) {
    const x = d * 4.92;
    v.box(x, Y, 0.99, 0.095, 0.095, 1.95, ink);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        v.box(
          x + d * (0.12 + i * 0.18),
          Y + 0.037 * Math.sin(t * 5 + i),
          1.87 - j * 0.18,
          0.18,
          0.06,
          0.18,
          (i + j) % 2 ? ink : snow
        );
      }
    v.gem(x, Y, 2.05, 0.22, 0.22, 0.22, gold);
  }
}
function grassStrip(v, r, Y, t, season) {
  for (let u = -5; u <= 5; u++) {
    let q = Math.sin(u * 92 - Y * 31);
    if (q > 0.15 && Y % 10) {
      v.box(u + 0.31, Y + 0.31, 0.131, 0.067, 0.067, 0.17, '#4ca05b');
      if (q > 0.5) v.gem(u + 0.31, Y + 0.31, 0.254, 0.153, 0.153, 0.158, q > 0.83 ? snow : '#ff7897', t);
      else v.box(u + 0.405, Y + 0.31, 0.095, 0.056, 0.062, 0.1, '#61ab50');
    }
  }
  if (Y % 4 === 0)
    for (let d of [-1, 1]) {
      const x = d * 5.54;
      v.box(x, Y, 0.58, 0.081, 0.081, 1.16, ink);
      v.box(x, Y, 1.186, 0.35, 0.35, 0.14, ink);
      v.bright(x, Y, 1.016, 0.255, 0.255, 0.24, '#fff482');
    }
  if (!(-Y % 10)) checkpoint(v, Y, t);
  for (let u of r.trees) if (v.visible(u, Y, 58)) tree(v, u, Y, 0.39 + 0.064 * Math.sin(u * 33), season, 0.04);
}
function log(v, x, z, speed, t) {
  for (let k = -2; k <= 2; k++) v.box(x + k * 0.59, z, 0.015, 0.57, 0.84, 0.26, k % 2 ? '#fbac59' : '#d78044');
  for (let d of [-1, 1]) v.box(x + d, z, 0.149, 0.083, 0.86, 0.045, '#955336');
  const wake = x - 1.53 * Math.sign(speed);
  for (let k = 0; k < 3; k++)
    v.bright(
      wake - 0.11 * k * Math.sign(speed),
      z + 0.25 * (k - 1),
      -0.059,
      0.22 + 0.17 * Math.sin(t * 4 + k),
      0.069,
      0.015,
      '#e6ffff'
    );
}
function streetMarks(v, Y, r) {
  const sign = Math.sign(r.speed);
  for (let i = -5; i <= 5; i += 2) {
    v.bright(i, Y + 0.47, 0.013, 1.04, 0.052, 0.01, '#fff3bc');
  }
  for (let i of [-4.85, 4.85])
    for (let k of [-1, 1]) {
      v.box(i, Y + k * 0.103, 0.017, 0.37, 0.071, 0.018, '#8392a3', k * sign * 0.67);
    }
}
function scenery(v, row, center, camera, span, t, sim, season) {
  const base = Math.floor(camera),
    far = Math.ceil(span * 1.23) + 3,
    near = Math.ceil(span * 0.53) + 3;
  for (let i = base + far; i >= base - near; i--) {
    const r = row(i),
      Y = -i,
      g = r.type === 'grass',
      water = r.type === 'river';
    const ground = g
      ? grass[season][Math.abs(i % 2)]
      : water
        ? i % 2
          ? '#36c8dc'
          : '#2eb9d4'
        : i % 2
          ? '#4e617a'
          : '#556880';
    v.box(0, Y, water ? -0.24 : g ? -0.06 : -0.105, 12, 1.005, 0.2, ground);
    for (let d of [-1, 1]) {
      v.box(d * 25.5, Y, -0.068, 39, 1.01, 0.39, grass[season][Math.abs(i % 2)]);
      if (i % 4 === 0 && v.visible(d * 7.6, Y, 156)) house(v, d * 7.69, Y, i / 4 + d, season);
      for (let j of [6.4, 9.8, 11.1, 12.6, 14.6]) {
        const x = d * j;
        if ((j !== 6.4 || i % 4 === 2 || i % 4 === -2) && v.visible(x, Y, 56))
          tree(v, x, Y, 0.36 + 0.215 * Math.sin(i * 7 + x) ** 2, season, 0.136);
      }
      if (!g && v.visible(d * 6.04, Y, 64)) {
        v.box(d * 6.04, Y, 0.164, 0.15, 0.78, 0.13, i % 2 ? '#fffbd8' : '#fb6f53');
      }
    }
    if (g) grassStrip(v, r, Y, t, season);
    if (r.type === 'street') streetMarks(v, Y, r);
    if (water)
      for (let u = -5; u <= 5; u++) {
        v.bright(u + 0.22 * Math.sin(t * 2 + i), Y + 0.37, -0.11, 0.31 + 0.13 * Math.sin(t + u), 0.048, 0.02, '#96edff');
      }
    if (r.coin != null) coin(v, r.coin, Y, 0.51 + 0.063 * Math.sin(t * 4), 0.227, t * 2);
    if (!g) {
      const index = Math.round(-center(r, 0, sim) / r.gap);
      for (let j = index - 2; j <= index + 2; j++) {
        const a = center(r, j, sim);
        if (Math.abs(a) > 7.5 || !v.visible(a, Y, 125)) continue;
        if (water) log(v, a, Y, r.speed, t);
        else vehicle(v, a, Y, 0.82, r.col, r.speed > 0 ? 0 : Math.PI, 0, r.truck);
      }
    }
  }
}

// The road and checkered flag share the same scale. Fox tokens make it
// possible to identify an opponent even when they've gone off screen.
function roadGauge(E, me, racers, limit) {
  const { c, w, h, net } = E;
  const length = Math.min(w * (net ? 0.58 : 0.4), net ? 305 : 202);
  const x = (w - length) / 2 - (net ? 20 : 0),
    y = h - (h < 420 ? 22 : 36);
  const high = net
    ? Math.max(10, Math.ceil((Math.max(...racers.map((p) => p.best)) + 1) / 10) * 10)
    : Math.floor(me.best / 10) * 10 + 10;
  const low = net ? 0 : high - 10;
  c.save();
  c.fillStyle = '#1d2344cf';
  c.beginPath();
  c.roundRect(x - 21, y - 15, length + (net ? 106 : 69), 30, 16);
  c.fill();
  path(
    c,
    [
      [x, y],
      [x + length, y]
    ],
    '#aaaeca',
    5
  );
  path(
    c,
    [
      [x, y],
      [x + (length * (me.best - low)) / (high - low), y]
    ],
    gold,
    5
  );
  for (let i = 1; i < 10; i++) circle(c, x + (length * i) / 10, y, 1.9, '#fffbda');
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      c.fillStyle = (i + j) % 2 ? snow : '#1c2243';
      c.fillRect(x + length + 6 + i * 3.7, y - 8 + j * 3.7, 3.9, 3.9);
    }
  path(
    c,
    [
      [x + length + 5, y + 8],
      [x + length + 5, y - 8]
    ],
    snow,
    2
  );
  if (net) text(c, timer(Math.max(0, limit - E.t)), x + length + 54, y, 15, limit - E.t < 10 ? '#ff987d' : snow);
  else text(c, high, x + length + 33, y, 12, snow);
  // Use staggered markers for tied runners, with the player's marker on top.
  const ordered = racers.filter((p) => p !== me).concat(me);
  for (const p of ordered) {
    const same = racers.filter((q) => q.best === p.best);
    const u = x + (length * (p.best - low)) / (high - low) + (same.indexOf(p) - (same.length - 1) / 2) * 7;
    const z = y + (p === me ? 0 : p.slot % 2 ? -6 : 6);
    const r = p === me ? 9 : 6;
    circle(c, u, z, r, p.color, p === me ? snow : ink, 2);
    path(
      c,
      [
        [u - r * 0.9, z - r * 0.2],
        [u - r, z - r * 1.14],
        [u - r * 0.23, z - r * 0.65]
      ],
      p.color
    );
    path(
      c,
      [
        [u + r * 0.9, z - r * 0.2],
        [u + r, z - r * 1.14],
        [u + r * 0.23, z - r * 0.65]
      ],
      p.color
    );
    circle(c, u - r * 0.34, z, r * 0.14, ink);
    circle(c, u + r * 0.34, z, r * 0.14, ink);
    circle(c, u, z + r * 0.46, r * 0.29, snow);
  }
  c.restore();
}

function weather(c, w, h, t, season) {
  const count = Math.min(80, Math.floor((w * h) / 9500));
  c.save();
  for (let i = 0; i < count; i++) {
    const x = (w * ((i * 0.618) % 1) + Math.sin(t * 0.7 + i) * 27 + w) % w;
    const y = (h * ((i * 0.367) % 1) + t * (16 + (i % 4) * 7)) % h;
    c.globalAlpha = 0.25 + 0.28 * (1 + Math.sin(i * 32 + t * 0.9));
    if (season === 2) circle(c, x, y, 1.25 + (i % 3) * 0.7, '#ffffff');
    else {
      c.beginPath();
      c.ellipse(x, y, season ? 5 : 3.7, 1.9, t + i, 0, tau);
      c.fillStyle = season ? '#ffb330' : '#ffe0e9';
      c.fill();
    }
  }
  c.restore();
}

export function paintTown(E, state) {
  const { w, h, c, view: v, variant: season = 0, net } = E;
  const { me, racers, row, center, camX, camera, toast, life, land, blocked, respawn, swipe, fx, t, limit } = state;
  const ready = E.mode === 'ready',
    sim = ready ? t : E.t;
  const span = ready ? Math.max(7.2, (6.75 * h) / w) : Math.max(8.93, (8.1 * h) / w);
  const yaw = ready ? -0.265 : -0.125;
  const ahead = ready ? 0.34 : span * 0.14;
  v.begin(camX - ahead * Math.tan(yaw), -camera - ahead, span, yaw, ready ? 0.814 : 0.895, '#aaddef', 29);
  scenery(v, row, center, camera, span, t, sim, season);
  const badges = [],
    positions = [{ x: me.visualX, z: -me.visualY }];
  for (const p of racers.filter((p) => p !== me).concat(me)) {
    const local = p === me;
    let x = p.visualX,
      z = -p.visualY;
    if (!local && !v.visible(x, z, 64)) continue;
    if (!local) {
      // Offset only the projected models when runners stack, leaving the
      // authoritative lane coordinates and item collisions untouched.
      let offset = 0;
      for (const dx of [0, -1.13, 1.13, -2.26, 2.26, -3.39, 3.39]) {
        if (Math.abs(x + dx) > 5.65) continue;
        if (!positions.some((q) => Math.hypot(q.x - x - dx, q.z - z) < 1.04)) {
          offset = dx;
          break;
        }
      }
      x += offset;
      positions.push({ x, z });
    }
    const air = Math.sin(Math.PI * p.progress);
    const squash = local ? Math.max(land / 0.105, swipe && !swipe.fired ? 0.68 : 0) : 0;
    const collapse = local ? Math.min(respawn * 2, 1) * 0.33 : 0;
    const scale = (ready ? 1.55 : local ? 1 : 0.82) * (1 - collapse);
    const height = row(Math.round(-z)).type === 'river' ? 0.08 : -0.06;
    fox(v, p, p.slot, x, z, scale, t, season, air + height, squash, local ? Math.sin(blocked * 38) : 0);
    if (local && !ready) {
      const pulse = Math.sin(t * 3) * 0.05;
      v.ring(x, z, 0.213, 1.32 + pulse, 1.32 + pulse, 0.69, '#fffed9');
      if (land > 0)
        for (let j = 0; j < 6; j++) {
          const a = (j * tau) / 6,
            k = land / 0.105;
          v.gem(
            x + (0.89 - 0.55 * k) * Math.sin(a),
            z + (0.89 - 0.55 * k) * Math.cos(a),
            0.21 + 0.11 * Math.sin(k * Math.PI),
            k * 0.13,
            k * 0.12,
            k * 0.12,
            '#fff7cf'
          );
        }
    }
    if (net && !ready) {
      const q = v.project(x, z, 1.53 * scale + air * 0.6 + 0.16);
      if (q.x > 4 && q.x < w - 4 && q.y > 22 && q.y < h - 54) badges.push({ q, p, local });
    }
  }
  v.show();
  weather(c, w, h, t, season);
  fx.draw();
  const labels = [];
  for (const { q, p, local } of badges.reverse()) {
    c.save();
    let x = q.x,
      y = q.y - 10;
    const chars = Array.from(net.players[p.slot]?.name || p.name);
    const msg = local
        ? '你'
        : w < 600 && chars.length > 3
          ? chars.slice(0, 2).join('') + chars.at(-1)
          : chars.slice(0, w < 600 ? 3 : 6).join(''),
      a = Math.min(48, Math.max(15, Array.from(msg).length * 6.3 + 8));
    x = clamp(x, a + 4, w - a - 4);
    for (const prev of labels) if (Math.abs(x - prev.x) < a + prev.a + 4 && Math.abs(y - prev.y) < 24) y = prev.y - 24;
    labels.push({ x, y, a });
    c.fillStyle = '#202340dd';
    c.beginPath();
    c.roundRect(x - a, y - 9, a * 2, 18, 9);
    c.fill();
    path(
      c,
      [
        [x - 4, y + 10],
        [x + 4, y + 10],
        [x, y + 15]
      ],
      p.color
    );
    text(c, msg, x, y, 12, 'white');
    c.restore();
  }
  if (life > 0) pop(c, toast, w / 2, h * 0.3, 21, '#ffed98');
  if (!ready) roadGauge(E, me, racers, limit);
}
