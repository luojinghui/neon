import { clamp, path, circle } from './base.js';
import { bubbles, pop, label } from './stage.js';

// Palette for the confectionery board, raised jelly tiles and toy racers.
const tiles = ['#ff9973', '#b799fd', '#57d6bb', '#83bfff', '#fc91bf'];
const edges = ['#ffefbb', '#f0d5ff', '#b9fff4', '#bcecff', '#ffdeee'];

function racer(v, x, z, s, p, t, king, ready) {
  const { round, gem, cone, bright, shadow, box } = v;
  const co = p.color,
    foot = '#fff5e2',
    eye = '#20213d';
  const beat = t * (p.dir ? 15 : 4.2) + p.id;
  const bob = Math.sin(beat) * 0.048;
  const pitch = ready ? 0.235 : 0.495,
    cs = Math.cos(pitch),
    sn = Math.sin(pitch);
  // Tilt faces toward the high camera, leaving the paws planted.
  function part(u, h, q, w, d, k, color, brush = round, roll = 0) {
    const dz = q * cs - (h - 0.76) * sn;
    const dy = q * sn + (h - 0.76) * cs + 0.76 + bob;
    brush(x + u * s, z + dz * s, 0.28 + dy * s, w * s, d * s, k * s, color, 0, -pitch, roll);
  }
  shadow(x, z, 2.54 * s, 2.13 * s, 0.368);
  const tail = Math.sin(t * 4 + p.id);
  for (let i = 0; i < 3; i++)
    round(
      x - (0.82 + i * 0.125) * s,
      z - s * (0.26 + 0.15 * i),
      0.26 + s * (0.36 + i * 0.18 + tail * 0.065 * i),
      0.28 * s,
      0.31 * s,
      0.33 * s,
      i === 2 ? foot : co
    );
  part(0, 0.74, 0, 1.63, 1.24, 1.36, co);
  part(0, 0.76, 0.59, 1.45, 0.26, 1.052, foot);
  const blink = Math.sin(t * 2.44 + p.id * 3.8) > 0.988;
  for (let d of [-1, 1]) {
    part(d * 0.347, 0.82, 0.719, 0.182, 0.094, blink ? 0.036 : 0.265, eye);
    if (!blink) part(d * 0.347 - 0.021, 0.877, 0.764, 0.06, 0.023, 0.083, '#ffffff', bright);
    part(d * 0.526, 0.634, 0.726, 0.216, 0.036, 0.107, '#ff92a2');
    part(d * 0.65, 0.728, 0.691, 0.14, 0.027, 0.034, co, box, 0.08 * d);
    part(d * 0.65, 0.546, 0.684, 0.127, 0.027, 0.03, co, box, -0.16 * d);
    round(
      x + d * 0.422 * s,
      z + 0.19 * s,
      0.306 + (0.135 + Math.max(0, d * bob) * 2.1) * s,
      0.398 * s,
      0.57 * s,
      0.271 * s,
      foot
    );
    part(d * 0.51, 1.511, -0.009, 0.606, 0.59, 0.652, co, cone, -d * 0.24);
    part(d * 0.531, 1.504, 0.119, 0.32, 0.34, 0.36, '#ffb1b4', cone, -d * 0.24);
  }
  part(0, 0.71, 0.729, 0.153, 0.082, 0.093, '#603647');
  for (const d of [-1, 1]) part(0.056 * d, 0.626, 0.73, 0.135, 0.03, 0.035, '#603647', round, 0.56 * d);
  if (king) {
    const wave = 0.046 * Math.sin(3 * t);
    part(0, 1.571 + wave, 0.01, 0.73, 0.51, 0.225, '#ffab1f');
    part(0, 1.48 + wave, 0.016, 0.74, 0.535, 0.077, '#ffde59');
    for (let i = -1; i <= 1; i++) {
      let y = 1.719 + wave + (i === 0 ? 0.064 : 0);
      part(i * 0.242, y, 0, 0.345, 0.459, 0.298, '#ffcd24', cone, -i * 0.153);
      part(i * 0.263, y + 0.144, 0, 0.126, 0.139, 0.128, '#fff3a4', gem);
    }
    part(0, 1.588 + wave, 0.265, 0.151, 0.076, 0.15, '#ff5066', gem);
  }
}
function treasure(v, x, z, t, scale) {
  const y = 0.77 + 0.122 * Math.sin(2.9 * t + x + z);
  v.shadow(x, z, scale, scale * 0.72, 0.16);
  v.cone(x, z, y + 0.119 * scale, 0.678 * scale, 0.678 * scale, 0.31 * scale, '#ffe456', t);
  v.cone(x, z, y - 0.183 * scale, 0.678 * scale, 0.678 * scale, 0.42 * scale, '#ffad14', t, Math.PI);
  v.gem(x - 0.073 * scale, z + 0.03, y + 0.216 * scale, 0.166 * scale, 0.195 * scale, 0.131 * scale, '#fff5af', t);
}
function sparkle(c, x, y, size, a) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  const k = size * 0.22;
  path(
    c,
    [
      [-size, 0],
      [-k, -k],
      [0, -size * 1.3],
      [k, -k],
      [size, 0],
      [k, k],
      [0, size * 1.3],
      [-k, k]
    ],
    '#fffef2'
  );
  c.restore();
}
export function arenaArt(E, people, W, H, map, trail, gems, me) {
  const v = E.view,
    fx = bubbles(E);
  let cx = me.x,
    cy = me.y;
  const poses = people.map((p) => ({ x: p.x, z: p.y }));
  const preview = [
    [0, 0],
    [-5.6, -1.8],
    [5.65, -2],
    [-6.45, 3.94],
    [6.7, 4.43]
  ];
  const startMap = new Uint8Array(W * H);
  const raised = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    let x = (i % W) - 26,
      z = Math.floor(i / W) - 20;
    preview.forEach(([u, d], k) => {
      if (Math.hypot(x - u, (z - d) * 1.16) < (k ? 3.76 : 3.05) + 0.385 * Math.sin(x * 2 + z)) startMap[i] = k + 1;
    });
  }
  function burst(p, n) {
    if (!v || !v.visible(p.x, p.y, 10)) return;
    const a = v.project(p.x, p.y, 1);
    fx.burst(a.x, a.y, p.color, n, 129);
  }
  function hit(p) {
    burst(p, 27);
  }
  function capture(p, gained) {
    burst(p, p === me ? 23 : 9);
    for (const i of gained) raised[i] = E.t + 0.03 * Math.hypot((i % W) - p.x, Math.floor(i / W) - p.y) + 0.001;
  }
  function radar(c, w, h) {
    const s = Math.min(2.21, w / 212, h / 175),
      width = W * s,
      height = H * s;
    const l = w - width - 17,
      u = h - height - 19;
    c.save();
    c.translate(l, u);
    c.fillStyle = '#162342d9';
    c.beginPath();
    c.roundRect(-6, -6, width + 12, height + 12, 11);
    c.fill();
    c.strokeStyle = '#ffffffbc';
    c.lineWidth = 1.6;
    c.stroke();
    for (let i = 0; i < map.length; i++) {
      if (!map[i] && !trail[i]) continue;
      c.fillStyle = trail[i] ? '#ffffff' : people[map[i] - 1].color;
      c.fillRect((i % W) * s, Math.floor(i / W) * s, s + 0.34, s + 0.34);
    }
    for (const p of people) if (p !== me) circle(c, (p.x + 0.5) * s, (p.y + 0.5) * s, 2.3, p.color, '#172343', 1);
    circle(c, (me.x + 0.5) * s, (me.y + 0.5) * s, 3.4, 'white', '#192545', 1.5);
    c.restore();
  }
  function draw(t, msg) {
    const { w, h, c } = E,
      ready = E.mode === 'ready',
      board = ready ? startMap : map;
    const dt = E.dt || 0;
    for (const p of people) {
      let x = p.x,
        z = p.y;
      if (p.from) {
        const k = clamp(p.cool / p.period, 0, 1);
        x += (p.from[0] - x) * k;
        z += (p.from[1] - z) * k;
      }
      const pose = poses[p.slot];
      const a = Math.hypot(pose.x - x, pose.z - z) > 3 ? 1 : 1 - Math.exp(-dt * 50);
      pose.x += (x - pose.x) * a;
      pose.z += (z - pose.z) * a;
    }
    const blend = Math.hypot(poses[me.slot].x - cx, poses[me.slot].z - cy) > 4 ? 1 : 1 - Math.exp(-dt * 12);
    cx += (poses[me.slot].x - cx) * blend;
    cy += (poses[me.slot].z - cy) * blend;
    const span = ready ? Math.max(12.7, (14.4 * h) / w) : Math.max(21.5, (18 * h) / w);
    const X = ready ? 26 : cx,
      Z = ready ? 19.04 : cy;
    v.begin(X, Z, span, ready ? 0.112 * Math.sin(t * 0.52) : 0, ready ? 0.896 : 1.093, '#8dcbe3', 30);
    const { box, bright, project } = v;
    box(W / 2 - 0.5, H / 2 - 0.5, -0.746, W + 1, H + 1, 1.4, '#5273a8');
    box(W / 2 - 0.5, H / 2 - 0.5, -0.104, W + 0.54, H + 0.54, 0.204, '#95adce');
    const leader = people.reduce((a, b) => (a.total >= b.total ? a : b));
    const sparks = [];
    for (let i = 0; i < board.length; i++) {
      const x = i % W,
        z = Math.floor(i / W);
      if (!v.visible(x, z, 60)) continue;
      const id = board[i],
        co = id ? tiles[id - 1] : (x + z) % 2 ? '#cbdaf2' : '#d8e8f8';
      let y = id ? 0.313 : 0.095;
      if (!ready && raised[i] > 0) {
        let u = (t - raised[i]) / 0.38;
        if (u >= 0 && u < 1) y += 0.28 * Math.sin(u * Math.PI);
      }
      box(x, z, y * 0.5, 0.987, 0.987, y, co);
      if (id) {
        const k = people[id - 1].color;
        if (x === 0 || board[i - 1] !== id) box(x - 0.46, z, y, 0.078, 1, 0.07, k);
        if (x === W - 1 || board[i + 1] !== id) box(x + 0.46, z, y, 0.078, 1, 0.07, k);
        if (board[i - W] !== id) box(x, z - 0.46, y, 1, 0.078, 0.07, k);
        if (board[i + W] !== id) box(x, z + 0.46, y, 1, 0.078, 0.07, k);
      }
      if (!ready && trail[i]) {
        const k = people[trail[i] - 1],
          S = k.color;
        // Continuous ribbons along the actual path so risky turns read on small screens.
        const right = x < W - 1 && trail[i + 1] === k.id,
          down = trail[i + W] === k.id;
        if (right) box(x + 0.5, z, 0.527, 0.95, 0.643, 0.207, S);
        if (down) box(x, z + 0.5, 0.527, 0.643, 0.95, 0.207, S);
        box(x, z, 0.527, 0.668, 0.668, 0.214, S);
        bright(x, z, 0.647, 0.24, 0.24, 0.025, edges[k.slot], 0.785);
      }
      if (ready ? !id && Math.sin(i * 8) > 0.94 : gems.has(i)) {
        treasure(v, x, z, t, ready ? 1.18 : 1);
        if (Math.sin(t * 3 + x * 5 + z) > 0.76) sparks.push(project(x + 0.14, z, 0.962));
      }
    }
    const names = [];
    for (const p of people) {
      let x = ready ? X + preview[p.slot][0] : poses[p.slot].x;
      let z = ready ? 20 + preview[p.slot][1] : poses[p.slot].z;
      if (!v.visible(x, z, 120)) continue;
      const mine = p === me;
      const size = ready ? (mine ? Math.min(3.28, span * 0.164) : 1.43) : mine ? 1 : 0.91;
      if (!ready && mine) {
        const q = p.turns[0] || p.dir;
        for (let k = 1; k <= 4; k++) {
          if (q && q !== k) continue;
          const dx = [0, 0, 1, 0, -1][k],
            dz = [0, -1, 0, 1, 0][k];
          const a = 1.36 + 0.092 * Math.sin(6 * t);
          for (const d of [-1, 1]) {
            const u = a - 0.112;
            const xx = x + dx * u + d * dz * 0.116,
              zz = z + dz * u - d * dx * 0.116;
            const rot = Math.atan2(dx, dz) - (d * Math.PI) / 4;
            box(xx, zz, 0.739, 0.207, 0.548, 0.058, '#3b325b', rot);
            bright(xx, zz, 0.78, 0.118, 0.428, 0.036, '#fffdf5', rot);
          }
        }
      }
      if (!p.stun || Math.floor(t * 9) % 3 !== 0) racer(v, x, z, size, p, t, ready ? mine : p === leader, ready);
      if (!ready) {
        const q = project(x, z, 2.24);
        names.push({ p, q });
      } else if (mine) {
        for (let d of [-1, 1]) sparks.push(project(x + d * size * 1.07, z, 1.3 * size));
      }
    }
    v.show();
    for (const q of sparks) sparkle(c, q.x, q.y, (ready ? 7 : 3.9) + 1.55 * Math.sin(t * 6 + q.x), t * 0.3);
    if (ready) return;
    fx.draw();
    for (const { p, q } of names) {
      if (q.x < 0 || q.x > w || q.y < 34 || q.y > h) continue;
      label(c, p === me ? '你' : p.name, q.x, q.y - 24, p.color);
    }
    radar(c, w, h);
    if (msg) pop(c, msg, w / 2, Math.min(h * 0.27, 120), 18, '#fffae3');
  }
  return { draw, capture, hit };
}
