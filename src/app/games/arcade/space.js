import { sprites, backdrop, showcase, glint } from './merge-art.js';
import { pop } from './base.js';
import M from 'matter-js';
import { clamp, pick, circle, tau, text } from './base.js';
const palette = [
  '#92cffa',
  '#fd9378',
  '#6fe0bc',
  '#ffbf4c',
  '#a794fc',
  '#ff78a1',
  '#41d4fc',
  '#ff944a',
  '#ffffab',
  '#7365da'
];
function planet(c, x, y, r, i, t = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(i * 46) * 0.38);
  if (i === 4 || i === 7 || i === 9) {
    c.beginPath();
    c.ellipse(0, 0, r * 1.4, r * 0.36, 0, 0, tau);
    c.strokeStyle = palette[i];
    c.lineWidth = r * 0.13;
    c.stroke();
  }
  circle(c, 0, 0, r, palette[i]);
  c.save();
  c.clip();
  c.fillStyle = '#ffffff3b';
  for (let j = -2; j < 3; j++) {
    let a = r * Math.sin(i * 19 + j * 58 + t * 0.12);
    c.beginPath();
    c.roundRect(a - r * 0.82, j * r * 0.32, r * 1.66, r * 0.14, r * 0.07);
    c.fill();
  }
  let g = c.createRadialGradient(-r * 0.38, -r * 0.46, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#ffffff61');
  g.addColorStop(0.55, '#ffffff00');
  g.addColorStop(0.95, '#180a523e');
  g.addColorStop(1, '#faffff7f');
  circle(c, 0, 0, r, g);
  c.restore();
  if (i === 4 || i === 7 || i === 9) {
    c.beginPath();
    c.ellipse(0, 0, r * 1.4, r * 0.36, 0, 0, Math.PI);
    c.stroke();
  }
  for (let d of [-1, 1]) circle(c, r * 0.28 * d, r * 0.04, r * 0.08, '#302549');
  c.beginPath();
  c.arc(0, r * 0.13, r * 0.134, 0.2, 2.94);
  c.strokeStyle = '#302549';
  c.lineWidth = Math.max(1, r * 0.05);
  c.stroke();
  c.restore();
}
// The camera and the collision surfaces share the same viewport. Keeping the
// total area stable also keeps the approximate number of pieces per game
// comparable between a phone and a desktop.
export function playfield(width, height) {
  const w = Math.max(1, width),
    h = Math.max(1, height);
  const scale = Math.min(Math.sqrt((w * h) / 210000), w / 288, h / 280);
  const W = w / scale,
    H = h / scale;
  const spawn = Math.min(H * 0.32, 64 / scale + 35);
  return { W, H, scale, spawn, w, h };
}
const radii = [14, 19, 25, 32, 40, 50, 61, 73, 86, 102];
const drops = [0, 0, 1, 1, 2, 2, 3];
const FLOOR = 64;
// Map the current offset back to thumb travel before applying the delta.
// Keep fine control near the centre and make long swipes independent of event rate.
export function dragTarget(target, dx, width, edge, touch) {
  const gain = touch ? 2.25 : 1;
  const map = (x, k) => x + (k - 1) * (x - clamp(x, -8, 8));
  const travel = map((target - 0.5) * width, 1 / gain) + dx;
  return clamp(0.5 + map(travel, gain) / width, edge, 1 - edge);
}
const themes = [
  ['#ffc732', '#ff7364', '#faf8d3'],
  ['#b698ff', '#a3ecff', '#fff684'],
  ['#ff8dae', '#e2acff', '#ffe5a3']
];

export function merge(E) {
  const mode = E.variant ?? 0,
    paint = sprites(mode, planet);
  const engine = M.Engine.create({ positionIterations: 8, velocityIterations: 6 });
  const world = engine.world;
  let field = playfield(E.w, E.h),
    walls = [],
    balls = [],
    queue = [],
    fx = [];
  let target = 0.5,
    next = 0,
    now = 0,
    delay = 0,
    score = 0,
    swaps = 3,
    shakes = 2,
    over = 0,
    acc = 0;
  let combo = 0,
    chain = 0,
    queued = null,
    shake = 0,
    ended = false,
    dragX = null;
  function boundaries() {
    const { W, H } = field;
    M.Composite.remove(world, walls);
    walls = [
      [-FLOOR / 2, H / 2, FLOOR, H * 3],
      [W + FLOOR / 2, H / 2, FLOOR, H * 3],
      [W / 2, H + FLOOR / 2, W + FLOOR * 2, FLOOR],
      [W / 2, -FLOOR / 2, W + FLOOR * 2, FLOOR]
    ].map((args) => M.Bodies.rectangle(...args, { isStatic: true, friction: 0.22 }));
    M.Composite.add(world, walls);
    engine.gravity.y = Math.min(1.65, Math.max(0.82, field.H / 485));
  }
  function resize() {
    if (E.w < 1 || E.h < 1 || (field.w === E.w && field.h === E.h)) return;
    const old = field;
    field = playfield(E.w, E.h);
    boundaries();
    if (Math.abs(old.W - field.W) < 0.2 && Math.abs(old.H - field.H) < 0.2) return;
    // Anchor pieces to the floor when the URL bar expands. Never scale the
    // radii, which would otherwise change the tier of an existing piece.
    for (const b of balls) {
      const r = radii[b.level];
      const x = clamp((b.position.x * field.W) / old.W, r, field.W - r);
      const depth = Math.max(0, old.H - b.position.y - r);
      const y = clamp(field.H - r - (depth * (field.H - r)) / (old.H - r), r, field.H - r);
      M.Body.setPosition(b, { x, y });
    }
    over = 0;
    fx = [];
  }
  function add(x, y, i, spawned = false) {
    const r = radii[i];
    const b = M.Bodies.circle(
      clamp(x, r, field.W - r),
      clamp(y, r, field.H - r),
      r,
      { friction: 0.24, restitution: 0.18, frictionAir: 0.004 },
      38
    );
    b.level = i;
    b.born = E.t;
    b.bump = spawned ? 1 : 0;
    b.squish = 0;
    balls.push(b);
    M.Composite.add(world, b);
    return b;
  }
  boundaries();
  const seed = [4, 2, 1, 3, 4, 0],
    gap = (field.W - 2 * seed.reduce((s, i) => s + radii[i], 0)) / (seed.length + 1);
  let px = gap;
  for (let i of seed) {
    const r = radii[i];
    add(px + r, field.H - r - 0.4, i);
    px += r * 2 + gap;
  }
  M.Events.on(engine, 'collisionStart', (e) => {
    for (const { bodyA: a, bodyB: b } of e.pairs) {
      if (a.used || b.used) continue;
      if (!a.isStatic && !b.isStatic && a.level === b.level) {
        a.used = b.used = true;
        queue.push([a, b]);
      } else {
        const impact = clamp(Math.abs(a.velocity.y - b.velocity.y) / 12, 0, 1);
        if (!a.isStatic) a.squish = Math.max(a.squish, impact);
        if (!b.isStatic) b.squish = Math.max(b.squish, impact);
      }
    }
  });
  function combine(a, b) {
    const i = a.level + 1,
      X = (a.position.x + b.position.x) / 2,
      Y = (a.position.y + b.position.y) / 2;
    M.Composite.remove(world, [a, b]);
    balls = balls.filter((o) => o !== a && o !== b);
    combo = chain > 0 ? combo + 1 : 1;
    chain = 1.2;
    const n = 2 ** i * Math.min(4, combo);
    score += n;
    E.tone(295 + i * 55 + Math.min(5, combo) * 27, 0.13);
    fx.push({ x: X, y: Y, r: radii[i - 1], n, age: 0, tier: i });
    if (i < radii.length) {
      const child = add(X, Y, i, true);
      M.Body.setVelocity(child, { x: clamp((a.velocity.x + b.velocity.x) * 0.3, -3, 3), y: -1.75 });
    }
  }
  function launch(u) {
    const b = add(u * field.W, field.spawn, now);
    M.Body.setVelocity(b, { x: 0, y: 2.6 });
    now = next;
    next = pick(drops);
    delay = 0.25;
    queued = null;
    E.tone(208, 0.072);
  }
  function step(dt) {
    if (ended) return;
    resize();
    const l = E.keys.has('ArrowLeft') || E.keys.has('a'),
      r = E.keys.has('ArrowRight') || E.keys.has('d');
    target = clamp(target + (Number(r) - Number(l)) * dt * 0.78, 0, 1);
    chain -= dt;
    delay -= dt;
    acc += dt;
    shake = Math.max(0, shake - dt);
    if (queued !== null && delay <= 0) launch(queued);
    while (acc >= 0.01) {
      M.Engine.update(engine, 10);
      acc -= 0.01;
      for (let [a, b] of queue) combine(a, b);
      queue.length = 0;
    }
    for (let b of balls) {
      b.bump = Math.max(0, b.bump - dt * 3.7);
      b.squish = Math.max(0, b.squish - dt * 6.75);
    }
    fx = fx.filter((f) => (f.age += dt) < 0.72);
    const crowded = balls.some((b) => E.t - b.born > 0.92 && b.position.y - radii[b.level] < field.spawn + 25);
    over = crowded ? over + dt : 0;
    if (over > 1.72) {
      ended = true;
      E.end('满仓啦');
    }
  }
  // Only horizontal travel moves the piece. Clamp on each event so reversing
  // direction at the wall responds immediately, even after a long swipe.
  function move(p) {
    if (dragX === null) return;
    const edge = radii[now] / field.W;
    target = dragTarget(target, p.x - dragX, Math.max(1, E.w), edge, p.touch);
    dragX = p.x;
  }
  function drop() {
    if (ended) return;
    if (delay <= 0) launch(target);
    else if (delay < 0.145) queued = target;
    target = 0.5;
  }
  function action(i) {
    if (ended) return;
    if (i === 0 && swaps) {
      if (next === now) next = pick([0, 1, 2, 3].filter((k) => k !== now));
      const previous = now;
      now = next;
      next = previous;
      swaps--;
      E.tone(445);
    }
    if (i === 1 && shakes) {
      shakes--;
      shake = 0.39;
      for (let b of balls)
        M.Body.setVelocity(b, { x: clamp((field.W / 2 - b.position.x) * 0.042, -8, 8), y: -6 - Math.random() * 4 });
      E.tone(170, 0.29);
    }
  }
  function burst(c, f) {
    const a = f.age / 0.72;
    c.save();
    c.globalAlpha = Math.min(1, (1 - a) * 2.2);
    for (let j = 0; j < 10; j++) {
      const angle = (j * tau) / 10 + f.tier;
      const distance = f.r + Math.sin(a * 1.5) * (42 + 13 * (j % 3));
      const x = f.x + Math.cos(angle) * distance,
        y = f.y + Math.sin(angle) * distance + 48 * a * a;
      glint(c, x, y, (1 - a) * (4 + (j % 4)), themes[mode][j % 3], angle + 4 * a);
    }
    const size = clamp(19 / field.scale, 13, 24);
    pop(c, '+' + f.n, clamp(f.x, size * 1.7, field.W - size * 1.7), f.y - f.r - 48 * a, size, '#fff7bd');
    c.restore();
  }
  function draw(t) {
    resize();
    const { w, h, c } = E,
      { W, H, scale, spawn } = field;
    if (w < 1 || h < 1) return;
    backdrop(c, w, h, t, mode);
    if (E.mode === 'ready') {
      showcase(E, paint, t);
      return;
    }
    c.save();
    c.scale(scale, scale);
    if (shake > 0) c.translate(shake * Math.sin(shake * 62) * 6, 0);
    for (let b of balls) {
      const r = radii[b.level];
      const swell = 1 + 0.14 * Math.sin(b.bump * Math.PI);
      const squash = 0.155 * Math.sin(b.squish * Math.PI);
      c.save();
      c.translate(b.position.x, b.position.y + r * squash);
      c.rotate(clamp(b.angle * 0.32, -0.37, 0.37));
      c.scale(1 + squash, 1 - squash);
      paint(c, 0, 0, r * swell, b.level, t);
      c.restore();
    }
    for (let f of fx) burst(c, f);
    if (delay < 0.115) {
      const rr = radii[now],
        x = clamp(target * W, rr, W - rr),
        y = spawn;
      const s = 1 - Math.max(0, delay) / 0.115;
      if (dragX !== null) {
        glint(c, x - rr - 5, y - 6, 4, '#ffffff', t);
        glint(c, x + rr + 5, y + 2, 4, '#ffffff', t);
      }
      paint(c, x, y, rr * s, now, t);
    }
    c.restore();
    // A single small preview replaces the former trajectory, placement and tier guides.
    const small = w < 380,
      r = small ? 13 : 16,
      tint = mode === 1 ? '#e8ebff' : '#324161';
    const cx = w / 2,
      y = 32;
    c.save();
    c.fillStyle = mode === 1 ? '#ffffff1f' : '#ffffffb0';
    c.beginPath();
    c.roundRect(cx - (small ? 22 : 40), y - 20, small ? 44 : 80, 40, 20);
    c.fill();
    if (!small) text(c, '下个', cx - 16, y, 12, tint);
    paint(c, cx + (small ? 0 : 17), y, r, next, t);
    c.restore();
    if (over) {
      const pulse = 0.38 + 0.13 * Math.sin(15 * t);
      c.save();
      c.globalAlpha = pulse;
      const g = c.createLinearGradient(0, 0, 0, spawn * scale + 30);
      g.addColorStop(0, '#ff5772');
      g.addColorStop(1, '#ff577200');
      c.fillStyle = g;
      c.fillRect(0, 0, w, spawn * scale + 30);
      c.restore();
      pop(c, '即将满仓', cx, spawn * scale + 47, 17, '#ffccaa');
    } else if (combo > 1 && chain > 0) {
      c.save();
      c.globalAlpha = Math.min(1, chain * 4);
      pop(c, combo + ' 连击', cx, spawn * scale + 55, 21, '#fff9a8');
      c.restore();
    }
  }
  return {
    step,
    draw,
    down: (p) => {
      dragX = p.x;
    },
    move,
    up: (p) => {
      move(p);
      dragX = null;
      drop();
    },
    cancel: () => {
      dragX = null;
      target = 0.5;
      queued = null;
    },
    action,
    key: (k, repeat) => {
      if (repeat) return;
      if (k === ' ' || k === 'Enter') drop();
      if (k === 'z') action(0);
      if (k === 'x') action(1);
    },
    stats: () => [
      ['得分', score],
      ['交换', swaps],
      ['摇晃', shakes]
    ]
  };
}
