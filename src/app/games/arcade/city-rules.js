import { clamp, directions, dist, tau } from './base.js';

// The playfield, decision clock and AI are independent of rendering and view size.
const starts = [
  [0, 0],
  [-40, -40],
  [40, 40],
  [-40, 40],
  [40, -40]
];
const walls = ['#ff936e', '#fff0ad', '#53c4e9', '#ac9ded', '#ff728a', '#49d1b4', '#ffbd47'];
const cars = ['#ff5237', '#ffd02a', '#fefbfa', '#1ec5f1', '#926bff'];
const names = ['你', '夏橘', '蓝莓', '桃桃', '云朵'];
const yaw = -0.39;
const cos = Math.cos(yaw),
  sin = Math.sin(yaw);
const round = (n) => Math.round(n * 100) / 100;
const growth = (mass) => Math.min(8.1, 1.79 + Math.sqrt(mass) * 0.113);
const power = (p) => p.r * (p.boost > 0 ? 1.29 : 1);
const unit = (p) => Math.hypot(p.x, p.y) || 1;

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function layout(seed, gold) {
  const random = rng(seed);
  const rand = (a, b) => a + random() * (b - a);
  const pick = (a) => a[Math.floor(random() * a.length)];
  const items = [];
  function add(type, x, y, r, col, h = 0) {
    items.push({
      id: items.length,
      type,
      x,
      y,
      r,
      col,
      h,
      need: type === 3 ? r + (h - 3) * 0.38 : r,
      style: Math.floor(rand(0, 9)),
      spin: rand(0, tau),
      cut: 0
    });
  }
  for (let i = -4; i < 4; i++)
    for (let j = -4; j < 4; j++) {
      const x = i * 20 + 10,
        y = j * 20 + 10;
      for (let u of [-3, 3])
        for (let q of [-3, 3]) {
          const X = x + u,
            Y = y + q;
          const center = Math.abs(X) < 10 && Math.abs(Y) < 10;
          if (!center && random() < 0.16) {
            add(1, X, Y, 0.96);
            add(1, X + 1.5, Y + 0.8, 0.55);
            add(4, X - 1.2, Y - 0.8, 0.4);
          } else {
            const h = center ? (Y > 0 ? 3.1 : 5.5) : rand(2.6, 8.7);
            const color = center
              ? ['#76cfec', '#ff8567', '#ffbb35', '#72d3b0'][(X > 0 ? 1 : 0) + (Y > 0 ? 2 : 0)]
              : pick(walls);
            add(3, X, Y, rand(2.12, 2.85), color, h);
          }
        }
      for (let d of [-1, 1]) {
        for (let s of [-5, -1.85, 1.85, 5]) {
          add(1, x + 6.42 * d, y + s, rand(0.53, 0.84));
          add(random() < (gold ? 0.41 : 0.11) ? 4 : 0, x + s, y + 6.38 * d, 0.39, pick(cars));
        }
        add(2, x + rand(-6, 6), y + d * 8.44, 1.14, pick(cars));
        add(0, x + 8.47 * d, y + rand(-6, 6), 0.36, pick(cars));
      }
    }
  // Symmetric opening pickups keep all five starting positions competitive.
  for (const [x, y] of starts)
    for (let i = 0; i < 8; i++) {
      add(i % 2 ? 0 : 4, x + Math.cos((i * tau) / 8) * 3.48, y + Math.sin((i * tau) / 8) * 3.48, 0.35, pick(cars));
    }
  return items;
}

function emptyPlayer([x, y], idx, players) {
  return {
    x,
    y,
    idx,
    name: String(players[idx]?.name || names[idx]).slice(0, 14),
    bot: idx >= players.length,
    vx: 0,
    vy: 0,
    dx: 0,
    dy: 0,
    r: growth(0),
    score: 0,
    mass: 0,
    charge: 100,
    boost: 0,
    chain: 0,
    combo: 0,
    kills: 0,
    cool: 0,
    stun: 0,
    guard: 0,
    target: null,
    think: 0,
    seq: 0,
    press: 0,
    errX: 0,
    errY: 0
  };
}

export function battle(E, hit) {
  const net = E.net,
    players = net?.players || [{ name: '你' }];
  const seed = net?.seed ?? Math.floor(Math.random() * 4294967296);
  const bonus = E.variant === 1,
    duration = bonus ? 60 : 120;
  const holes = starts.map((p, i) => emptyPlayer(p, i, players)),
    me = holes[net?.self || 0];
  const items = layout(seed, bonus),
    claimed = new Uint8Array(items.length);
  const points = [2, 4, 9, 22, bonus ? 38 : 12],
    mass = [2, 4, 8, 16, 5];
  const game = {
    holes,
    me,
    items,
    claimed,
    seconds: duration,
    limit: 116,
    yaw,
    drag: null,
    aim: null,
    stick: false,
    frenzy: false
  };
  let tick = 0,
    boostRequest = false,
    contact = 0,
    latest = -1,
    sendAt = 0,
    pingAt = 0,
    wasMoving = false;
  let sentX = 0,
    sentY = 0,
    command = 0;

  function move(p) {
    const d = game.drag;
    if (!d) return;
    game.aim = p;
    const len = dist(p, d);
    if (len > 4) game.stick = true;
    // Re-anchor the pad under the thumb, so short reversals immediately register.
    const max = 40;
    if (len > max) {
      d.x = p.x - ((p.x - d.x) * max) / len;
      d.y = p.y - ((p.y - d.y) * max) / len;
    }
  }
  function cancel() {
    game.drag = game.aim = null;
    game.stick = false;
    boostRequest = false;
  }
  function local() {
    let dx = 0,
      dy = 0,
      strength = 1;
    for (const k of E.keys) {
      const d = directions[k];
      if (d) {
        dx += d[0];
        dy += d[1];
      }
    }
    const { drag, aim, stick } = game;
    if (!dx && !dy && drag && aim && (stick || !drag.touch || tick - contact > 9)) {
      dx = aim.x - (stick ? drag.x : E.w / 2);
      dy = aim.y - (stick ? drag.y : E.h / 2);
      strength = clamp((Math.hypot(dx, dy) - 2) / (stick ? 29 : 48), 0, 1);
    }
    const len = Math.hypot(dx, dy) || 1;
    const x = Math.round((((dx * cos + dy * sin) * strength) / len) * 100);
    const y = Math.round((((dy * cos - dx * sin) * strength) / len) * 100);
    me.dx = x / 100;
    me.dy = y / 100;
    if (boostRequest && tryBoost(me)) me.press++;
    boostRequest = false;
    const moving = !!(x || y);
    if (
      net &&
      tick >= sendAt &&
      (x !== sentX || y !== sentY || command !== me.press || (tick >= pingAt && (wasMoving || moving || command)))
    ) {
      net.send([x, y, ++me.seq, me.press]);
      sentX = x;
      sentY = y;
      command = me.press;
      sendAt = tick + 3;
      pingAt = tick + 18;
      wasMoving = moving;
    }
  }
  function tryBoost(p) {
    if (p.charge < 100 || p.boost > 0 || p.stun > 0) return false;
    p.boost = game.frenzy ? 1.5 : 2.25;
    p.charge = 0;
    if (p === me) hit('boost', p);
    return true;
  }
  function receive(slot, cmd) {
    const p = holes[slot];
    if (!p || p.bot || p === me || !Array.isArray(cmd) || cmd.length !== 4 || !cmd.every(Number.isSafeInteger)) return;
    const [x, y, seq, press] = cmd;
    if (seq <= p.seq || Math.abs(x) > 100 || Math.abs(y) > 100 || press < 0 || press > seq) return;
    p.seq = seq;
    const len = Math.max(100, Math.hypot(x, y));
    p.dx = x / len;
    p.dy = y / len;
    if (press > p.press) {
      p.press = press;
      tryBoost(p);
    }
  }
  function steerAI(p) {
    if (game.frenzy) {
      let target = null,
        best = Infinity;
      for (const q of holes)
        if (q !== p && !q.stun && !q.guard) {
          const d = dist(p, q) + (power(q) > power(p) ? 16 : 0);
          if (d < best) {
            best = d;
            target = q;
          }
        }
      p.target = target;
      if (best < 22) tryBoost(p);
    } else if (!p.target || claimed[p.target.id]) {
      let best = Infinity;
      p.target = null;
      for (const a of items) {
        if (claimed[a.id] || a.need > p.r * 0.81) continue;
        const distance = dist(p, a) + ((a.style * 3 + p.idx * 5) % 11) * 0.38;
        if (distance < best) {
          best = distance;
          p.target = a;
        }
      }
    }
    const dx = (p.target?.x ?? 0) - p.x,
      dy = (p.target?.y ?? 0) - p.y,
      len = Math.max(0.15, Math.hypot(dx, dy));
    p.dx = dx / len;
    p.dy = dy / len;
  }
  function drive(p, dt) {
    p.cool = Math.max(0, p.cool - dt);
    p.guard = Math.max(0, p.guard - dt);
    p.chain = Math.max(0, p.chain - dt);
    if (!p.chain) p.combo = 0;
    if (p.stun > 0) {
      p.stun = Math.max(0, p.stun - dt);
      if (!p.stun) {
        // Short protected comeback, so a loss never disconnects a player.
        const a = (p.idx * 0.2 + p.kills * 0.08 + tick / 120) * tau;
        p.x = Math.cos(a) * game.limit * 0.7;
        p.y = Math.sin(a) * game.limit * 0.7;
        p.vx = p.vy = 0;
        p.guard = 1.1;
        p.charge = 100;
        hit('return', p);
      }
      return;
    }
    p.boost = Math.max(0, p.boost - dt);
    if (!p.boost) p.charge = Math.min(100, p.charge + dt * (game.frenzy ? 53 : 8));
    if (p.bot && --p.think <= 0) {
      p.think = game.frenzy ? 5 : 10;
      steerAI(p);
    }
    const speed = p.bot ? (game.frenzy ? (p.boost ? 18 : 11) : 5.2 + 0.39 * p.idx) : p.boost ? 23 : 13.8;
    const a = 1 - Math.exp(-dt * (p.dx || p.dy ? 19 : 30));
    p.vx += (p.dx * speed - p.vx) * a;
    p.vy += (p.dy * speed - p.vy) * a;
    const blend = 1 - Math.exp(-dt * 11);
    p.x = clamp(p.x + p.vx * dt + p.errX * blend, -79, 79);
    p.y = clamp(p.y + p.vy * dt + p.errY * blend, -79, 79);
    p.errX *= 1 - blend;
    p.errY *= 1 - blend;
    if (game.frenzy) {
      const d = unit(p);
      if (d > game.limit) {
        p.x *= game.limit / d;
        p.y *= game.limit / d;
      }
    }
  }
  function consume(p) {
    const reach = p.r * (p.boost ? 1.56 : 1.07);
    for (const o of items) {
      if (claimed[o.id] || o.need > p.r * 0.81 || Math.abs(p.x - o.x) > reach || dist(o, p) > reach - o.r * 0.14) continue;
      claimed[o.id] = p.idx + 1;
      p.combo++;
      p.chain = 1.38;
      const n = points[o.type] * (p.combo >= 15 ? 3 : p.combo >= 6 ? 2 : 1);
      if (!p.boost) p.charge = Math.min(100, p.charge + 0.9);
      p.score += n;
      p.mass += mass[o.type];
      p.r = growth(p.mass);
      hit('eat', p, o, n);
    }
  }
  function duel(a, b) {
    if (a.stun || b.stun || a.guard || b.guard || a.cool || b.cool) return;
    const delta = power(a) - power(b);
    if (Math.abs(delta) < 0.04 || dist(a, b) > Math.max(power(a), power(b)) * 0.92) return;
    const [winner, loser] = delta > 0 ? [a, b] : [b, a];
    const steal = Math.floor(loser.score * 0.22);
    winner.kills++;
    winner.score += steal + 180;
    winner.cool = 0.46;
    loser.stun = 0.87;
    loser.boost = 0;
    loser.score -= steal;
    loser.combo = loser.chain = 0;
    hit('duel', winner, loser, steal + 180);
  }
  function rank() {
    return 1 + holes.filter((p) => p.score > me.score).length;
  }
  function step(dt) {
    if (!game.seconds) return;
    tick++;
    game.seconds = Math.max(0, game.seconds - dt);
    if (game.seconds < 1e-7) game.seconds = 0;
    if (game.seconds <= 10.000001) {
      game.seconds = Math.min(10, game.seconds);
      if (!game.frenzy) {
        game.frenzy = true;
        for (const p of holes) {
          p.charge = 100;
          p.boost = 0;
          p.think = 0;
        }
        hit('frenzy', me);
      }
      game.limit = 12 + 104 * (game.seconds / 10) ** 3;
    }
    local();
    for (const p of holes) {
      drive(p, dt);
      if (!p.stun) consume(p);
    }
    if (game.frenzy) for (let i = 0; i < holes.length; i++) for (let j = 0; j < i; j++) duel(holes[i], holes[j]);
    if (!game.seconds) E.end('全城第 ' + rank() + ' 名');
  }
  // Two base-six owners per ASCII character. Full state fits in ~1.3 KB.
  function snapshot() {
    let owners = '';
    for (let i = 0; i < claimed.length; i += 2) owners += (6 * claimed[i] + (claimed[i + 1] || 0)).toString(36);
    return {
      t: tick,
      b: owners,
      p: holes.map((p) => [
        round(p.x),
        round(p.y),
        round(p.vx),
        round(p.vy),
        round(p.dx),
        round(p.dy),
        p.seq,
        p.press,
        p.score,
        p.mass,
        round(p.boost),
        round(p.charge),
        round(p.stun),
        round(p.guard),
        p.kills,
        p.combo,
        round(p.chain),
        round(p.cool)
      ])
    };
  }
  function restore(s) {
    if (
      !s ||
      !Number.isInteger(s.t) ||
      s.t < latest ||
      typeof s.b !== 'string' ||
      s.b.length !== Math.ceil(items.length / 2) ||
      !Array.isArray(s.p) ||
      s.p.length !== 5 ||
      s.p.some((a) => !Array.isArray(a) || a.length !== 18 || !a.every(Number.isFinite))
    )
      return;
    latest = s.t;
    const dt = clamp((tick - s.t) / 60, 0, 0.35);
    for (let i = 0; i < s.b.length; i++) {
      const n = parseInt(s.b[i], 36);
      if (!Number.isFinite(n)) return;
      for (let k = 0; k < 2; k++) {
        const j = 2 * i + k,
          owner = k ? n % 6 : Math.floor(n / 6);
        if (owner && !claimed[j] && j < items.length) hit('eat', holes[owner - 1], items[j], 0);
        claimed[j] = owner;
      }
    }
    for (const p of holes) {
      const [x, y, vx, vy, dx, dy, seq, press, score, mass, boost, charge, stun, guard, kills, combo, chain, cool] =
        s.p[p.idx];
      const final = s.t >= duration * 60;
      const pending = p.seq > seq && !final;
      if (!pending && p !== me) {
        Object.assign(p, { dx, dy, seq, press });
      }
      p.score = score;
      p.mass = mass;
      p.r = growth(mass);
      p.kills = kills;
      p.combo = combo;
      p.guard = Math.max(0, guard - dt);
      p.stun = Math.max(0, stun - dt);
      p.cool = Math.max(0, cool - dt);
      p.chain = Math.max(0, chain - dt);
      if (press >= p.press || final) {
        p.boost = Math.max(0, boost - dt);
        p.charge = charge;
      }
      if (pending && p === me && Math.hypot(x - p.x, y - p.y) < 6) continue;
      p.errX = x + vx * dt - p.x;
      p.errY = y + vy * dt - p.y;
      if (final || Math.hypot(p.errX, p.errY) > 12) {
        Object.assign(p, { x, y, vx, vy, errX: 0, errY: 0 });
      }
    }
  }
  Object.assign(game, {
    step,
    rank,
    receive,
    snapshot,
    restore,
    results: () => players.map((_, slot) => ({ slot, score: holes[slot].score })),
    down: (p) => {
      game.drag = { ...p };
      game.aim = p;
      game.stick = false;
      contact = tick;
    },
    move: (p, d) => {
      if (d) move(p);
    },
    up: () => {
      game.drag = game.aim = null;
      game.stick = false;
    },
    cancel,
    action: () => {
      boostRequest = true;
    },
    key: (k, repeat) => {
      if (k === ' ' && !repeat) boostRequest = true;
    }
  });
  return game;
}
