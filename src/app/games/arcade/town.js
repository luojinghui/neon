import { clamp, directions } from './base.js';
import { bubbles } from './stage.js';
import { paintTown, runnerColors } from './town-art.js';

const jumpDuration = 0.16;
const limit = 60;
const colors = ['#ff5f59', '#30bde6', '#ffd14c', '#fff6dc', '#aa93fc', '#ff799e'];
const stepKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', ' '];
const forward = [0, -1];

// A lane must be identical on every device even when portrait, landscape and
// low frame rates cause different rows to get drawn at different times.
function lane(seed, index) {
  let n = seed ^ Math.imul(index + 53, 0x9e3779b1);
  function roll() {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const choose = (a) => a[Math.floor(roll() * a.length)];
  const safe = index <= 0 || index % 4 === 0 || index % 10 === 0;
  let type = safe
    ? 'grass'
    : index < 4
      ? 'street'
      : index === 5 || index === 6
        ? 'river'
        : choose(['river', 'street', 'street', 'grass']);
  const direction = choose([-1, 1]);
  const speed = direction * (1.03 + roll() * 1.15) * Math.min(1.53, 1 + Math.max(index, 0) / 98);
  const gap = 4.95 + roll() * 1.82;
  const r = {
    index,
    type,
    speed,
    gap,
    offset: roll() * gap,
    col: choose(colors),
    trees: [],
    truck: index > 7 && index % 3 === 1
  };
  if (type === 'grass' && index > 0 && index % 10 !== 0) {
    for (let k = -5; k <= 5; k++) if (k && roll() < 0.15) r.trees.push(k);
  }
  if (index > 0 && type !== 'river' && (index % 2 || type === 'grass'))
    r.coin = choose([0, 0, -1, 1, 2, -2].filter((k) => !r.trees.includes(k)));
  if (index > 0 && index < 4) r.col = colors[(seed + index * 2) % colors.length];
  if (index === 1) {
    r.coin = 0;
    r.gap = 6.55;
    r.offset = 2.72;
    r.speed = 1.24;
  }
  if (index === 2) {
    r.offset = 2.25;
    r.speed = -1.48;
  }
  if (index === 3) {
    r.offset = 1.86;
    r.speed = 1.73;
  }
  return r;
}
export function road(E) {
  const net = E.net,
    slot = net?.self ?? 0,
    seed = net?.seed ?? Math.floor(Math.random() * 2147483647);
  const rows = new Map(),
    fx = bubbles(E);
  function row(i) {
    if (!rows.has(i)) rows.set(i, lane(seed, i));
    return rows.get(i);
  }
  const center = (r, j, t = E.t) => r.offset + t * r.speed + j * r.gap;
  const racers = (net?.players || [{ name: '你' }]).map((p, i) => ({
    name: Array.from(String(p.name ?? '旅客'))
      .slice(0, 6)
      .join(''),
    slot: i,
    color: runnerColors[i],
    x: 0,
    y: 0,
    oldX: 0,
    oldY: 0,
    progress: 1,
    best: 0,
    shield: false,
    grace: 0,
    visualX: 0,
    visualY: 0,
    last: -1,
    seq: -1
  }));
  const me = racers[slot];
  let camX = 0,
    camera = 0,
    coins = 0,
    jump = 0,
    queue = null,
    swipe = null,
    holdKey = '',
    repeatAt = 0;
  let lastSent = -1,
    seq = 0,
    toast = '',
    life = 0,
    land = 0,
    blocked = 0,
    respawn = 0;
  function send(force = false) {
    if (!net || (!force && E.t - lastSent < 0.196)) return;
    lastSent = E.t;
    net.send({
      n: ++seq,
      x: +me.x.toFixed(3),
      y: me.y,
      b: me.best,
      s: +me.shield,
      g: +me.grace.toFixed(2),
      p: +me.progress.toFixed(2),
      u: +me.oldX.toFixed(3),
      v: me.oldY
    });
  }
  function receive(i, m) {
    const p = racers[i];
    if (!net || !p || p === me || !m || !Number.isSafeInteger(m.n) || m.n <= p.seq) return;
    if (![m.x, m.y, m.u, m.v, m.b, m.g, m.p].every(Number.isFinite)) return;
    if (!Number.isInteger(m.b) || !Number.isInteger(m.y) || !Number.isInteger(m.v) || Math.abs(m.x) > 6 || Math.abs(m.u) > 6)
      return;
    if (
      m.b < p.best ||
      m.b > Math.ceil(Math.min(limit, E.t + 2) / jumpDuration) + 1 ||
      m.y < 0 ||
      m.y > m.b + 1 ||
      Math.abs(m.v - m.y) > 1
    )
      return;
    if (p.last === -1 || Math.abs(p.y - m.y) > 3) {
      p.visualX = m.u;
      p.visualY = m.v;
    }
    Object.assign(p, {
      x: m.x,
      y: m.y,
      oldX: m.u,
      oldY: m.v,
      best: m.b,
      progress: clamp(m.p, 0, 1),
      shield: m.s === 1,
      grace: clamp(m.g, 0, 2),
      seq: m.n,
      last: E.t
    });
  }
  function results() {
    return racers.map((p) => ({ slot: p.slot, score: p.best }));
  }
  function hop(dir) {
    if (respawn > 0.34) return;
    if (jump > 0) {
      queue = dir;
      return;
    }
    const X = Math.round(me.x) + dir[0],
      Y = me.y - dir[1];
    if (Math.abs(X) > 5 || Y < Math.max(0, me.best - 3) || row(Y).trees.includes(X)) {
      if (!blocked) E.tone(122, 0.07);
      blocked = 0.16;
      return;
    }
    me.oldX = me.x;
    me.oldY = me.y;
    me.x = X;
    me.y = Y;
    me.progress = 0;
    jump = jumpDuration;
    E.tone(300 + 16 * (Y % 5), 0.055);
    send(true);
  }
  function celebrate(message, frequency, color) {
    toast = message;
    life = 1.08;
    E.tone(frequency, 0.16);
    fx.burst(E.w / 2, E.h * 0.6, color, 16, 113);
  }
  function cancel() {
    swipe = null;
    holdKey = '';
    queue = null;
  }
  function harm(msg) {
    const saved = me.shield;
    if (!saved && !net) {
      E.end(msg);
      return;
    }
    cancel();
    me.shield = false;
    me.grace = saved ? 1.25 : 0.93;
    // Shield absorbs the hit on the current lane. A lost life in a race
    // sends this runner, never the other runners, to the closest safe bank.
    if (saved && row(me.y).type === 'river') {
      const r = row(me.y),
        index = Math.round(-center(r, 0) / r.gap);
      me.x = center(r, index);
    } else if (!saved) {
      respawn = 0.62;
      me.y = Math.max(0, me.y - 1);
      while (me.y && row(me.y).type !== 'grass') me.y--;
      me.x = 0;
    }
    me.oldX = me.x;
    me.oldY = me.y;
    me.progress = 1;
    celebrate(saved ? '护盾！' : '再冲！', saved ? 620 : 166, saved ? '#f8ed5a' : '#ddf7ff');
    send(true);
  }
  function step(dt) {
    life -= dt;
    land = Math.max(0, land - dt);
    blocked = Math.max(0, blocked - dt);
    respawn = Math.max(0, respawn - dt);
    if (net && E.t >= limit - 1e-7) {
      send(true);
      const rank = 1 + racers.filter((r) => r.best > me.best).length;
      E.end('竞速第 ' + rank + ' 名');
      return;
    }
    if (holdKey) {
      if (!E.keys?.has(holdKey)) holdKey = '';
      else if (E.t >= repeatAt) {
        hop(directions[holdKey] || forward);
        repeatAt = E.t + jumpDuration;
      }
    }
    if (swipe && E.t >= swipe.next) {
      swipe.fired = true;
      hop(swipe.dir || forward);
      swipe.next = E.t + jumpDuration;
    }
    for (const p of racers) {
      p.grace = Math.max(0, p.grace - dt);
      if (p === me) continue;
      p.progress = Math.min(1, p.progress + dt / jumpDuration);
      const u = p.progress * p.progress * (3 - 2 * p.progress),
        k = 1 - Math.exp(-dt * 22);
      p.visualX += ((1 - u) * p.oldX + u * p.x - p.visualX) * k;
      p.visualY += ((1 - u) * p.oldY + u * p.y - p.visualY) * k;
    }
    const flying = jump > 0;
    jump = Math.max(0, jump - dt);
    me.progress = 1 - jump / jumpDuration;
    const f = me.progress * me.progress * (3 - 2 * me.progress);
    me.visualX = me.oldX + (me.x - me.oldX) * f;
    me.visualY = me.oldY + (me.y - me.oldY) * f;
    camera += (me.visualY - camera) * (1 - Math.exp(-dt * 10.5));
    camX += (me.visualX * 0.84 - camX) * (1 - Math.exp(-dt * 10));
    if (jump) {
      send();
      return;
    }
    if (flying) land = 0.105;
    const r = row(me.y),
      dx = me.x - center(r, Math.round((me.x - center(r, 0)) / r.gap));
    if (r.type === 'street' && Math.abs(dx) < 0.944 && !me.grace) {
      harm('撞到车了');
      return;
    }
    if (r.type === 'river') {
      if (Math.abs(dx) > 1.485 || Math.abs(me.x) > 5.68) {
        harm('落水了');
        return;
      }
      me.x += r.speed * dt;
    }
    if (r.coin != null && Math.abs(me.x - r.coin) < 0.48) {
      r.coin = null;
      coins++;
      E.tone(890, 0.09);
      fx.burst(E.w / 2, E.h * 0.6, '#ffd435', 10, 73);
      if (coins % 5 === 0) {
        me.shield = true;
        celebrate('护盾！', 690, '#fdec73');
      }
    }
    if (me.y > me.best) {
      me.best = me.y;
      if (me.best % 10 === 0) celebrate(me.best + ' 步！', 758, '#ffeb70');
    }
    if (queue) {
      const next = queue;
      queue = null;
      hop(next);
    }
    if (rows.size > 105) for (const i of rows.keys()) if (i < me.best - 32) rows.delete(i);
    send(flying);
  }
  // Dispatch as soon as a swipe crosses the dead zone. Releasing that
  // gesture must never generate a second hop. Holding repeats by game time.
  function down(p) {
    swipe = { start: p, fired: false, next: E.t + 0.36, dir: null };
  }
  function move(p, held) {
    if (!swipe || !held) return;
    const dx = p.x - swipe.start.x,
      dy = p.y - swipe.start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < (swipe.fired ? 29 : 13)) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    swipe.dir = dir;
    swipe.start = p;
    swipe.fired = true;
    swipe.next = E.t + 0.31;
    hop(dir);
  }
  function up(p) {
    if (!swipe) return;
    move(p, true);
    if (!swipe.fired) hop(forward);
    swipe = null;
  }
  function key(k, repeating) {
    if (repeating || !stepKeys.includes(k)) return;
    holdKey = k;
    repeatAt = E.t + 0.3;
    hop(directions[k] || forward);
  }
  function draw(t) {
    paintTown(E, { me, racers, row, center, camX, camera, toast, life, land, blocked, respawn, swipe, fx, t, limit });
  }
  return {
    draw,
    step,
    cancel,
    down,
    move,
    up,
    key,
    receive,
    results,
    stats: () => [
      ['最远', me.best],
      ['金币', coins],
      ['护盾', me.shield ? '已就绪' : (coins % 5) + '/5']
    ]
  };
}
