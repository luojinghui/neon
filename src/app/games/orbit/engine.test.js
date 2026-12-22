import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLOCK_HALF, BURST_SAFE_SECONDS, ENERGY_STARS, HORIZON, LANE_RADIUS, MAX_SPEED, MIN_REACT, OrbitEngine, tierForScore
} from './engine.ts';

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 每颗生成物首次出现时的信息，外加事件流。 */
function play({ seed = 1, tier = 1, seconds = 60, dt = 1 / 60, drive, onStep }) {
  const engine = new OrbitEngine(seeded(seed));
  const events = [];
  const seen = new Map();
  engine.onEvent = event => events.push({ ...event, pos: engine.pos, speed: engine.speed });
  engine.start(tier);
  for (let t = 0; t < seconds && engine.phase === 'playing'; t += dt) {
    for (const item of engine.items) if (!seen.has(item.id)) seen.set(item.id, { ...item, bornAt: engine.pos, first: t === 0 });
    onStep?.(engine, events);
    drive?.(engine);
    engine.step(dt);
  }
  return { engine, events, seen: [...seen.values()].sort((a, b) => a.pos - b.pos) };
}

/** 只在必须换轨前 lead 秒才动手，等于反应时间有限的玩家。 */
const follow = lead => engine => {
  const next = engine.items.filter(item => item.pos > engine.pos - 0.05 && (item.kind !== 'block' || !engine.bursting))
    .sort((a, b) => a.pos - b.pos || (a.kind === 'block' ? -1 : 1))[0];
  if (!next) return;
  const want = next.kind === 'block' ? 1 - next.lane : next.lane;
  if (want !== engine.lane && next.pos - BLOCK_HALF - 0.03 - engine.pos < engine.speed * lead) engine.setLane(want);
};

test('任意速度等级都有解：只提前 0.3 秒换轨也能一直跑下去', () => {
  for (let tier = 1; tier <= 5; tier++) {
    for (let seed = 1; seed <= 12; seed++) {
      const { engine, events } = play({ seed: seed * 31, tier, seconds: 150, drive: follow(0.3) });
      assert.equal(engine.phase, 'playing', `等级 ${tier} 种子 ${seed} 在 ${engine.pos} 撞上`);
      assert.equal(events.filter(event => event.type === 'miss').length, 0, '跟着路线走不会漏星');
    }
  }
});

test('两次必须换轨之间的时间不低于下限', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const bursts = [];
    const speeds = [];
    const { events, seen } = play({
      seed: seed * 97, tier: 5, seconds: 150, drive: follow(0.3),
      onStep: engine => { speeds.push([engine.pos, engine.speed]); }
    });
    let open = null;
    for (const event of events) {
      if (event.type === 'burst-start') open = event.pos;
      if (event.type === 'burst-end') { bursts.push([open, event.pos]); open = null; }
    }
    const inBurst = pos => bursts.some(([from, to]) => pos >= from && pos <= to + 0.01) || (open !== null && pos >= open);
    const nodes = seen.filter(item => !inBurst(item.pos) && !inBurst(item.bornAt + HORIZON - 0.01));
    const reach = item => (item.kind === 'block' ? BLOCK_HALF + 0.03 : 0);
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1], b = nodes[i];
      const need = item => (item.kind === 'block' ? 1 - item.lane : item.lane);
      if (need(a) === need(b) || bursts.some(([from]) => from > a.pos && from < b.pos)) continue;
      const speed = speeds.findLast(([pos]) => pos <= b.pos)?.[1] ?? MAX_SPEED;
      const time = (b.pos - reach(b) - a.pos - reach(a)) / speed;
      assert.ok(time >= MIN_REACT - 0.005, `间隔只有 ${time.toFixed(3)} 秒`);
    }
  }
});

test('生成物都在可见范围外出现', () => {
  for (let tier = 1; tier <= 5; tier++) {
    const { seen } = play({ seed: tier, tier, seconds: 120, drive: follow(0.3) });
    // 爆发触发那一刻会补一批可撞的障碍，那时无敌；其余都从视野尽头进来
    const sudden = seen.filter(item => !item.first && item.pos - item.bornAt < HORIZON - 0.1);
    assert.ok(sudden.every(item => item.kind === 'block'));
    assert.ok(HORIZON / MAX_SPEED > 1.4);
  }
});

test('爆发可以撞碎障碍，结束前三次提示，结束后留出空档', () => {
  let bursts = 0;
  for (let seed = 1; seed <= 8; seed++) {
    let calm = null;
    const { engine, events } = play({
      seed: seed * 13, tier: (seed % 5) + 1, seconds: 90, drive: follow(0.3),
      onStep: (current, log) => {
        const last = log.at(-1);
        if (last?.type === 'burst-end' && last !== calm) {
          calm = last;
          const next = current.items.find(item => item.kind === 'block' && item.pos > current.pos - BLOCK_HALF);
          assert.ok(!next || (next.pos - current.pos) / current.speed >= BURST_SAFE_SECONDS, '刚结束就有障碍');
        }
      }
    });
    const starts = events.filter(event => event.type === 'burst-start');
    const ends = events.filter(event => event.type === 'burst-end').length;
    const warns = events.filter(event => event.type === 'burst-warn').map(event => event.left);
    bursts += ends;
    assert.deepEqual(warns.slice(0, ends * 3), Array.from({ length: ends }, () => [3, 2, 1]).flat());
    assert.ok(starts.every(event => events.filter(item => item.type === 'star' && item.pos <= event.pos).length >= ENERGY_STARS));
    assert.equal(engine.shatters, events.filter(event => event.type === 'shatter').length);
    assert.ok(engine.shatters > 0);
  }
  assert.ok(bursts > 8);
});

test('护盾只挡一次', () => {
  const engine = new OrbitEngine(seeded(3));
  const events = [];
  engine.onEvent = event => events.push(event.type);
  engine.start(1);
  engine.shielded = true;
  engine.items = [{ id: 901, kind: 'block', lane: 1, pos: 1 }, { id: 902, kind: 'block', lane: 1, pos: 4 }];
  for (let i = 0; i < 600 && engine.phase === 'playing'; i++) engine.step(1 / 60);
  assert.deepEqual(events.filter(type => type === 'shield-break' || type === 'over'), ['shield-break', 'over']);
  assert.ok(engine.pos > 3.7);
});

test('换轨立即开始，途中再次输入会从当前位置折返', () => {
  const engine = new OrbitEngine(seeded(5));
  engine.start(1);
  engine.toggleLane();
  assert.equal(engine.lane, 0);
  engine.step(1 / 60);
  assert.ok(engine.radius < LANE_RADIUS[1] - 0.1, '一帧内就离开原轨');
  const midway = engine.radius;
  engine.toggleLane();
  assert.equal(engine.lane, 1);
  assert.equal(engine.radius, midway);
  engine.step(0.1);
  assert.equal(engine.radius, LANE_RADIUS[1]);
  engine.setLane(1);
  assert.equal(engine.switchProgress, 1, '已在目标轨道时不重复换轨');
});

test('帧率不影响撞击判定', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 20, 0.1]) {
    const engine = new OrbitEngine(seeded(9));
    engine.start(5);
    for (let t = 0; t < 10 && engine.phase === 'playing'; t += dt) engine.step(dt);
    assert.equal(engine.phase, 'over', `dt=${dt}`);
    assert.ok(engine.pos < 6);
  }
});

test('暂停时完全静止，继续时缓慢起步', () => {
  const engine = new OrbitEngine(seeded(2));
  engine.start(3);
  engine.step(0.1);
  engine.pause();
  const { pos } = engine;
  engine.step(1);
  engine.toggleLane();
  assert.equal(engine.pos, pos);
  assert.equal(engine.lane, 1);
  engine.resume();
  engine.step(0.1);
  assert.ok(engine.pos - pos < engine.speed * 0.1 * 0.35);
});

test('速度等级沿用每 320 分一级，高等级起步不白送分', () => {
  assert.deepEqual([0, 319, 320, 1279, 1280, 99999].map(tierForScore), [1, 1, 2, 4, 5, 5]);
  const engine = new OrbitEngine(seeded(1));
  engine.start(4);
  assert.equal(engine.score, 0);
  assert.equal(engine.tier, 4);
  const { events } = play({ seed: 4, tier: 1, seconds: 90, drive: follow(0.3) });
  assert.deepEqual(events.filter(event => event.type === 'tier').map(event => event.tier), [2, 3, 4, 5]);
});

test('待机演示自己会躲，不计分也不结束', () => {
  const engine = new OrbitEngine(seeded(6));
  for (let i = 0; i < 60 * 120; i++) engine.step(1 / 60);
  assert.equal(engine.phase, 'idle');
  assert.equal(engine.score, 0);
  assert.ok(engine.items.length < 40);
});
