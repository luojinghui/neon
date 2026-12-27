import { arenaArt } from './ink-art.js';
import { directions, clamp, timer } from './base.js';

const W = 52,
  H = 40,
  N = W * H;
const index = (x, y) => y * W + x;
const inside = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
// Up, right, down and left share one compact input alphabet on every peer.
const DX = [0, 0, 1, 0, -1],
  DY = [0, -1, 0, 1, 0];
const direction = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 4) : dy > 0 ? 3 : 1);
const slots = [
  [26, 20],
  [7, 7],
  [44, 32],
  [44, 7],
  [7, 32]
];
const hues = ['#ff7146', '#9470f9', '#21bd9b', '#479bf4', '#ed579f'];
const names = ['你', '阿紫', '薄荷', '小蓝', '桃桃'];
const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';

export function ink(E) {
  const net = E.net,
    local = net?.self ?? 0,
    humans = net?.players.length ?? 1;
  const duration = E.variant ? 3600 : 6000;
  let seed = (net?.seed || Math.floor(Math.random() * 0x7fffffff) || 1) >>> 0;
  function rand() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }
  const map = new Uint8Array(N),
    trail = new Uint8Array(N),
    gems = new Set();
  let frame = 0,
    drag = null,
    banner = '',
    life = 0,
    finished = false,
    dirty = true,
    silent = false;
  let lastSync = -1,
    sequence = 0,
    pending = [];
  // In a duel, the two human players occupy opposite corners.
  const people = slots.map((_, i) => {
    const [sx, sy] = slots[net ? (i + 1) % 5 : i];
    const bot = i >= humans;
    return {
      id: i + 1,
      slot: i,
      sx,
      sy,
      color: hues[i],
      bot,
      name: String(net?.players[i]?.name || names[i]).slice(0, 10),
      period: bot ? (E.variant ? 8 : 11) : E.variant ? 5 : 7.5,
      total: 0,
      ack: 0,
      stun: 0,
      dir: 0,
      track: [],
      turns: [],
      moves: []
    };
  });
  const me = people[local];
  function spawn(p, stun = 0) {
    Object.assign(p, { x: p.sx, y: p.sy, from: null, dir: 0, cool: 0, stun });
    p.turns = [];
    p.track = [];
    p.moves = [];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) map[index(p.x + a, p.y + b)] = p.id;
    dirty = true;
  }
  function totals() {
    if (!dirty) return;
    for (const p of people) p.total = 0;
    for (const id of map) if (id) people[id - 1].total++;
    dirty = false;
  }
  for (const p of people) spawn(p);
  totals();
  for (let x = 5; x < W; x += 7)
    for (let y = 3; y < H; y += 7) {
      const i = index(x, y);
      if (!map[i]) gems.add(i);
    }
  const art = arenaArt(E, people, W, H, map, trail, gems, me);
  const rank = () => 1 + people.filter((p) => p.total > me.total).length;
  const score = (p) => Math.round((p.total * 1000) / N) / 10;
  function finish(reason) {
    if (finished || silent) return;
    finished = true;
    E.end(reason);
  }
  function say(msg, hz) {
    if (silent) return;
    banner = msg;
    life = 78;
    E.tone(hz, 0.13);
  }
  function cut(p, killer) {
    if (!net && p === me) {
      finish(killer === p ? '撞到自己的尾迹' : '尾迹被截断');
      return;
    }
    if (!silent) art.hit(p);
    for (let i = 0; i < N; i++) if (map[i] === p.id) map[i] = 0;
    for (const i of p.track) trail[i] = 0;
    spawn(p, p.bot ? 100 : 78);
    if (p === me) say('重新出发', 180);
    else if (killer === me) say('截断 ' + p.name, 730);
  }

  // Mark outside tiles from every edge, excluding this player's completed boundary.
  const seen = new Uint8Array(N),
    queue = new Uint16Array(N);
  function seal(p) {
    const gained = [];
    function paint(i) {
      if (map[i] !== p.id) {
        map[i] = p.id;
        gained.push(i);
      }
    }
    for (const i of p.track) {
      paint(i);
      trail[i] = 0;
    }
    p.track = [];
    seen.fill(0);
    let tail = 0;
    function push(i) {
      if (map[i] !== p.id && !seen[i]) {
        seen[i] = 1;
        queue[tail++] = i;
      }
    }
    for (let i = 0; i < W; i++) {
      push(i);
      push(N - W + i);
    }
    for (let i = 0; i < H; i++) {
      push(i * W);
      push(i * W + W - 1);
    }
    for (let j = 0; j < tail; j++) {
      const i = queue[j];
      if (i % W) push(i - 1);
      if (i % W < W - 1) push(i + 1);
      if (i >= W) push(i - W);
      if (i < N - W) push(i + W);
    }
    for (let i = 0; i < N; i++) if (!seen[i]) paint(i);
    let bonus = 0;
    for (const i of gems)
      if (map[i] === p.id) {
        gems.delete(i);
        bonus++;
        for (let x = (i % W) - 2; x <= (i % W) + 2; x++)
          for (let y = Math.floor(i / W) - 2; y <= Math.floor(i / W) + 2; y++) {
            if (inside(x, y)) paint(index(x, y));
          }
      }
    dirty = true;
    if (!silent) art.capture(p, gained);
    if (p === me) say((bonus ? '宝石扩张  ' : '') + '+' + gained.length + ' 格', bonus ? 895 : 604);
  }

  // A bot chooses a loop with a preference for clear space, gems, or an enemy trail.
  function plan(p) {
    let best = -Infinity,
      route = [];
    for (let j = 0; j < 4; j++) {
      const sx = rand() > 0.5 ? 1 : -1,
        sy = rand() > 0.5 ? 1 : -1;
      let ax = clamp(p.x + sx * (5 + Math.floor(rand() * 8)), 1, W - 2);
      let ay = clamp(p.y + sy * (5 + Math.floor(rand() * 8)), 1, H - 2);
      if (Math.abs(ax - p.x) < 3) ax = p.x < 12 ? p.x + 7 : p.x - 7;
      if (Math.abs(ay - p.y) < 3) ay = p.y < 12 ? p.y + 7 : p.y - 7;
      let x = p.x,
        y = p.y,
        weight = rand() * 8;
      const next = [];
      const corners =
        rand() > 0.5
          ? [
              [ax, y],
              [ax, ay],
              [x, ay],
              [x, y]
            ]
          : [
              [x, ay],
              [ax, ay],
              [ax, y],
              [x, y]
            ];
      for (const [X, Y] of corners) {
        while (x !== X || y !== Y) {
          const d = direction(X - x, Y - y);
          next.push(d);
          x += DX[d];
          y += DY[d];
          const i = index(x, y);
          weight += trail[i] === p.id ? -30 : trail[i] ? 4 : gems.has(i) ? 3 : map[i] === p.id ? -0.4 : 0.3;
        }
      }
      if (weight > best) {
        best = weight;
        route = next;
      }
    }
    p.moves = route;
  }

  function enqueue(p, d) {
    const last = p.turns.at(-1) || p.dir;
    if (last === d || p.turns.length >= 2) return false;
    if (last && Math.abs(last - d) === 2 && (p.track.length || p.turns.length)) return false;
    p.turns.push(d);
    return true;
  }
  function steer(d) {
    if (!d || finished || !enqueue(me, d)) return;
    if (net) {
      const cmd = { d, q: ++sequence };
      pending.push(cmd);
      if (pending.length > 12) pending.shift();
      net.send(cmd);
    }
  }
  function receive(slot, cmd) {
    const p = people[slot];
    if (
      !p ||
      p.bot ||
      slot === local ||
      !Number.isSafeInteger(cmd?.q) ||
      cmd.q <= p.ack ||
      !Number.isInteger(cmd.d) ||
      cmd.d < 1 ||
      cmd.d > 4
    )
      return;
    p.ack = cmd.q;
    enqueue(p, cmd.d);
  }

  function movePlayer(p) {
    if (p.stun > 0) {
      p.stun--;
      return;
    }
    if (p.cool > 0 && --p.cool > 0) return;
    p.from = null;
    if (p.bot) {
      if (!p.moves.length) plan(p);
      p.dir = p.moves.shift();
    } else if (p.turns.length) p.dir = p.turns.shift();
    if (!p.dir) {
      p.cool = 0;
      return;
    }
    const x = p.x + DX[p.dir],
      y = p.y + DY[p.dir];
    if (!inside(x, y)) {
      p.dir = 0;
      p.cool = 0;
      return;
    }
    const i = index(x, y);
    if (trail[i]) {
      const victim = people[trail[i] - 1];
      cut(victim, p);
      if (victim === p || finished) return;
    }
    p.cool += p.period;
    p.from = [p.x, p.y];
    p.x = x;
    p.y = y;
    if (map[i] !== p.id) {
      p.track.push(i);
      trail[i] = p.id;
    } else if (p.track.length) seal(p);
  }
  function advance() {
    if (finished || frame >= duration) return;
    frame++;
    life--;
    for (let i = 0; i < people.length; i++) {
      movePlayer(people[(i + frame) % people.length]);
      if (finished) return;
    }
    totals();
    for (const p of people)
      if (!p.total) {
        if (!net && p === me) return finish('领地已失守');
        cut(p, null);
      }
    totals();
    if (frame >= duration || (!net && me.total >= N * 0.65)) finish('圈地第 ' + rank() + ' 名');
  }
  let carry = 0;
  function step(dt) {
    carry += dt * 60;
    while (carry >= 1 - 1e-8 && !finished) {
      advance();
      carry--;
    }
  }

  // One printable byte per cell: team + 6 × trail owner. No duplicate track arrays.
  function snapshot() {
    let cells = '';
    for (let i = 0; i < N; i++) cells += alphabet[map[i] + 6 * trail[i]];
    return {
      f: frame,
      s: seed,
      b: cells,
      g: [...gems],
      p: people.map((p) => [p.x, p.y, p.dir, p.cool, p.stun, p.ack, p.turns.join(''), p.moves.join(''), p.from])
    };
  }
  function restore(s) {
    if (
      !net ||
      local === 0 ||
      !s ||
      !Number.isInteger(s.f) ||
      s.f <= lastSync ||
      s.f > duration ||
      typeof s.b !== 'string' ||
      s.b.length !== N ||
      !Array.isArray(s.g) ||
      s.g.length > N ||
      !Array.isArray(s.p) ||
      s.p.length !== people.length
    )
      return;
    if (
      !s.p.every(
        (a) =>
          Array.isArray(a) &&
          a.length === 9 &&
          a.slice(0, 6).every(Number.isFinite) &&
          inside(a[0], a[1]) &&
          Number.isInteger(a[0]) &&
          Number.isInteger(a[1]) &&
          /^[1-4]{0,2}$/.test(a[6]) &&
          /^[1-4]{0,64}$/.test(a[7])
      )
    )
      return;
    lastSync = s.f;
    const now = frame;
    frame = s.f;
    seed = s.s;
    gems.clear();
    for (const i of s.g) gems.add(i);
    people.forEach((p, i) => {
      let [x, y, dir, cool, stun, ack, turns, moves, from] = s.p[i];
      Object.assign(p, {
        x,
        y,
        dir,
        cool,
        stun,
        ack,
        from,
        track: [],
        turns: [...turns].map(Number),
        moves: [...moves].map(Number)
      });
    });
    for (let i = 0; i < N; i++) {
      const v = Math.max(0, alphabet.indexOf(s.b[i]));
      map[i] = v % 6;
      trail[i] = Math.floor(v / 6);
      if (trail[i]) people[trail[i] - 1].track.push(i);
    }
    dirty = true;
    totals();
    pending = pending.filter((cmd) => cmd.q > me.ack);
    for (const cmd of pending) enqueue(me, cmd.d);
    // Predict across the transport delay, while suppressing repeated sounds and confetti.
    silent = true;
    const target = Math.min(now, frame + 24, duration - 1);
    while (!finished && frame < target) advance();
    silent = false;
    if (frame === duration) finish('圈地第 ' + rank() + ' 名');
  }

  function swipe(p) {
    if (!drag) return;
    let x = p.x - drag.x,
      y = p.y - drag.y;
    if (Math.max(Math.abs(x), Math.abs(y)) < 10) return;
    steer(direction(x, y));
    drag = { ...p, moved: true };
  }
  function up(p) {
    if (!drag) return;
    swipe(p);
    if (!drag.moved) steer(direction(p.x - E.w / 2, p.y - E.h / 2));
    drag = null;
  }
  return {
    step,
    receive,
    snapshot,
    restore,
    draw: (t) => art.draw(t, life > 0 ? banner : ''),
    down: (p) => (drag = p),
    move: (p, held) => {
      if (held) swipe(p);
    },
    up,
    cancel: () => (drag = null),
    key: (k, repeat) => {
      if (directions[k] && !repeat) steer(direction(...directions[k]));
    },
    stats: () => [
      ['领地', score(me).toFixed(1) + '%'],
      ['排名', rank() + '/' + people.length],
      ['剩余', timer(Math.max(0, duration - frame) / 60)]
    ],
    results: () => people.slice(0, humans).map((p) => ({ slot: p.slot, score: score(p) }))
  };
}
