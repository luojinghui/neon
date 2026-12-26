import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bullseyePoints,
  lightsForPerfect,
  cancelGrowing,
  createInitialState,
  createPlatform,
  crossingSpeed,
  ENERGY_MAX,
  evaluateStickLanding,
  generateNextStage,
  pressAction,
  releaseAction,
  releaseStick,
  startGrowing,
  STATION_LENGTH,
  stepGame,
  toggleInvert,
  WORLD
} from './engine.js';
import { newRace, raceInput, advance, ended, centis, verifyRace, COURSE } from './race.js';

function makeRng(values) {
  let i = 0;
  return () => {
    const val = values[i % values.length];
    i += 1;
    return val;
  };
}

function advanceUntil(state, predicate, maxSteps = 400, dt = 0.016, rng = makeRng([0.5])) {
  const allEvents = [];
  for (let i = 0; i < maxSteps; i++) {
    if (predicate(state)) break;
    allEvents.push(...stepGame(state, dt, rng));
  }
  return allEvents;
}

test('normal stick landing awards +1, resets combo, and advances camera to next platform', () => {
  const state = createInitialState(makeRng([0.5]));
  state.combo = 3;
  const current = state.platforms[0];
  const next = state.platforms[1];

  assert.equal(startGrowing(state), true);
  // Aim near the left edge of the next platform (outside bullseye center)
  const targetLen = next.x + 6 - (current.x + current.w);
  state.stick.length = targetLen;
  assert.equal(releaseStick(state), true);

  const landEvents = advanceUntil(state, s => s.phase === 'walking');
  assert.ok(landEvents.some(e => e.type === 'score' && e.points === 1));
  assert.equal(state.score, 1);
  assert.equal(state.combo, 0);

  advanceUntil(state, s => s.phase === 'idle');
  assert.equal(state.phase, 'idle');
  assert.equal(state.currentIndex, 1);
});

test('red heart bullseye awards double points (+2) and increments combo streak', () => {
  const state = createInitialState(makeRng([0.5]));
  const current = state.platforms[0];
  const next = state.platforms[1];

  startGrowing(state);
  // Exact center of next platform
  state.stick.length = next.x + next.w / 2 - (current.x + current.w);
  releaseStick(state);

  const events = advanceUntil(state, s => s.phase === 'walking');
  const bullseye = events.find(e => e.type === 'bullseye');
  assert.ok(bullseye, 'should emit bullseye event');
  assert.equal(bullseye.points, 2);
  assert.equal(bullseye.combo, 1);
  assert.equal(state.score, 2);
  assert.equal(state.combo, 1);
  assert.equal(state.maxCombo, 1);
  assert.equal(next.bullseyeHit, true);

  // Land a second consecutive bullseye
  advanceUntil(state, s => s.phase === 'idle');
  const p1 = state.platforms[state.currentIndex];
  const p2 = state.platforms[state.currentIndex + 1];
  startGrowing(state);
  state.stick.length = p2.x + p2.w / 2 - (p1.x + p1.w);
  releaseStick(state);

  const secondEvents = advanceUntil(state, s => s.phase === 'walking');
  const secondBull = secondEvents.find(e => e.type === 'bullseye');
  assert.ok(secondBull);
  assert.equal(secondBull.combo, 2);
  assert.equal(state.score, 4);
  assert.equal(state.maxCombo, 2);
});

test('walking upside-down collects hanging star coins and survives when flipped back in time', () => {
  const state = createInitialState(makeRng([0.5]));
  const current = state.platforms[0];
  const next = state.platforms[1];
  // Guarantee a coin in the middle of the gap
  const coinX = Math.round((current.x + current.w + next.x) / 2);
  state.coins = [
    { id: 'test-coin', x: coinX, y: WORLD.platformTop + 26, collected: false, bobPhase: 0 }
  ];

  startGrowing(state);
  state.stick.length = next.x + next.w / 2 - (current.x + current.w);
  releaseStick(state);
  advanceUntil(state, s => s.phase === 'walking');

  // Walk past the current platform edge into the gap
  advanceUntil(state, s => s.hero.x > current.x + current.w + 8);
  assert.equal(toggleInvert(state), true);
  assert.equal(state.hero.inverted, true);

  // Walk past the coin and verify pickup
  const walkEvents = advanceUntil(state, s => s.hero.x > coinX + 16);
  assert.ok(walkEvents.some(e => e.type === 'coin'), 'should collect star coin while inverted');
  assert.equal(state.runCoins, 1);
  assert.equal(state.coins[0].collected, true);

  // Flip upright before hitting the next platform edge
  assert.equal(toggleInvert(state), true);
  assert.equal(state.hero.inverted, false);

  advanceUntil(state, s => s.phase === 'idle');
  assert.equal(state.phase, 'idle');
});

test('the first wall bonk climbs up and only costs the combo, the second ends the run', () => {
  const state = createInitialState(makeRng([0.5]));
  state.combo = 3;
  const bonk = () => {
    build(state);
    state.coins = [];
    state.hazards = [];
    state.hero.inverted = true;
  };

  bonk();
  const climbed = advanceUntil(state, s => s.phase === 'idle');
  assert.ok(climbed.some(e => e.type === 'bonk'));
  assert.ok(climbed.some(e => e.type === 'climb'));
  assert.equal(state.phase, 'idle');
  assert.equal(state.bridges, 1);
  assert.equal(state.combo, 0);
  assert.equal(state.hero.inverted, false);
  assert.equal(state.hero.y, WORLD.platformTop);
  assert.equal(state.failure, null);

  bonk();
  advanceUntil(state, s => s.phase === 'gameover');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.hero.bonked, true);
  assert.equal(state.failure.cause, 'bonk');
});

test('climbing keeps the shield, which then covers the second bonk', () => {
  const state = createInitialState(makeRng([0.5]));
  state.shield = true;
  state.energy = ENERGY_MAX;
  build(state);
  state.hero.inverted = true;
  advanceUntil(state, s => s.phase === 'idle');
  assert.equal(state.shield, true);

  build(state);
  state.hero.inverted = true;
  const events = advanceUntil(state, s => s.phase === 'idle');
  assert.ok(events.some(e => e.type === 'rescue'));
  assert.equal(state.shield, false);
  assert.equal(state.bridges, 2);
});

test('failures record why and by how much the bridge missed', () => {
  const run = offsetFrom => {
    const state = createInitialState(makeRng([0.5]));
    const half = state.platforms[1].w / 2;
    build(state, offsetFrom(half));
    advanceUntil(state, s => s.phase === 'gameover');
    return state.failure;
  };
  const short = run(half => -half - 12);
  assert.equal(short.cause, 'short');
  assert.ok(Math.abs(short.miss - 12) < 0.01);
  const long = run(half => half + 9);
  assert.equal(long.cause, 'long');
  assert.ok(Math.abs(long.miss - 9) < 0.01);
});

test('stick too short or too long misses platform and ends run', () => {
  const state = createInitialState(makeRng([0.5]));
  const current = state.platforms[0];
  const next = state.platforms[1];

  startGrowing(state);
  // Too short
  state.stick.length = (next.x - (current.x + current.w)) * 0.4;
  releaseStick(state);

  const { landedOnPlatform } = evaluateStickLanding(state);
  assert.equal(landedOnPlatform, false);

  advanceUntil(state, s => s.phase === 'gameover');
  assert.equal(state.phase, 'gameover');
  assert.equal(state.score, 0);
});

test('moving platform oscillates during idle/growing and locks once stick falls', () => {
  const state = createInitialState(makeRng([0.5]));
  const moving = createPlatform(320, 70, { id: 9, moveRange: 25, moveSpeed: 2, movePhase: 0 });
  state.platforms[1] = moving;

  stepGame(state, 0.04);
  stepGame(state, 0.04);
  const movedX = state.platforms[1].x;
  assert.notEqual(movedX, 320);

  startGrowing(state);
  releaseStick(state);
  const lockedX = state.platforms[1].x;
  stepGame(state, 0.04);
  assert.equal(state.platforms[1].x, lockedX);
});

/** 把桥搭到目标平台中心偏移 offset 处，返回走桥前的事件。 */
function build(state, offset = 0) {
  const current = state.platforms[state.currentIndex];
  const next = state.platforms[state.currentIndex + 1];
  startGrowing(state);
  state.stick.length = next.x + next.w / 2 + offset - (current.x + current.w);
  releaseStick(state);
  return advanceUntil(state, s => s.phase === 'walking');
}

function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('combo streaks pay more from the third bullseye and stay capped', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 7, 9, 30].map(bullseyePoints), [2, 2, 3, 3, 4, 5, 6, 6]);
  const state = createInitialState(makeRng([0.5]));
  state.combo = 2;
  const bullseye = build(state).find(e => e.type === 'bullseye');
  assert.equal(bullseye.points, 3);
  assert.equal(state.score, 3);
});

test('coins and bullseyes fill the starlight meter into a single shield', () => {
  const state = createInitialState(makeRng([0.5]));
  build(state);
  assert.equal(state.energy, 2);

  state.energy = ENERGY_MAX - 1;
  state.coins = [{ id: 'c', x: state.hero.x + 60, y: WORLD.platformTop + 26, collected: false, bobPhase: 0 }];
  state.hero.inverted = true;
  const events = advanceUntil(state, s => s.runCoins === 1);
  assert.ok(events.some(e => e.type === 'shield-ready'));
  assert.equal(state.shield, true);
  assert.equal(state.energy, ENERGY_MAX);
});

test('a shield rescues a missed bridge once, without points', () => {
  const state = createInitialState(makeRng([0.5]));
  state.shield = true;
  state.energy = ENERGY_MAX;
  state.combo = 4;
  build(state, -140);
  const events = advanceUntil(state, s => s.phase === 'idle');
  assert.ok(events.some(e => e.type === 'rescue'));
  assert.equal(state.phase, 'idle');
  assert.equal(state.bridges, 1);
  assert.equal(state.score, 0);
  assert.equal(state.combo, 0);
  assert.equal(state.shield, false);
  assert.equal(state.energy, 0);
  assert.equal(state.hero.y, WORLD.platformTop);

  build(state, -200);
  advanceUntil(state, s => s.phase === 'gameover');
  assert.equal(state.phase, 'gameover');
});

test('holding during the slide starts growing as soon as the platform is ready', () => {
  const state = createInitialState(makeRng([0.5]));
  build(state);
  advanceUntil(state, s => s.phase === 'sliding');
  assert.equal(pressAction(state), 'queue');
  const events = advanceUntil(state, s => s.phase === 'growing');
  assert.equal(state.phase, 'growing');
  events.push(...stepGame(state, 0.016));
  assert.ok(events.some(e => e.type === 'grow-start'));
  assert.ok(state.stick.length > 0);

  // 过渡期间就松开则作废，不会搭出一根过短的桥
  const released = createInitialState(makeRng([0.5]));
  build(released);
  advanceUntil(released, s => s.phase === 'sliding');
  pressAction(released);
  releaseAction(released);
  advanceUntil(released, s => s.phase === 'idle');
  stepGame(released, 0.016);
  assert.equal(released.phase, 'idle');
});

test('a flip tapped before stepping onto the bridge runs at the edge', () => {
  const state = createInitialState(makeRng([0.5]));
  build(state);
  state.coins = [{ id: 'c', x: state.platforms[1].x - 60, y: WORLD.platformTop + 26, collected: false, bobPhase: 0 }];
  assert.equal(pressAction(state), 'flip');
  assert.equal(state.hero.inverted, false);
  const events = advanceUntil(state, s => s.hero.inverted);
  assert.ok(events.some(e => e.type === 'flip' && e.inverted));
});

test('heroes can flip for show on a plain bridge, walking slower while underneath', () => {
  const state = createInitialState(makeRng([0.5]));
  build(state);
  assert.equal(state.coins.length, 0);
  const pace = () => {
    const { x } = state.hero;
    stepGame(state, 0.01);
    return (state.hero.x - x) / 0.01;
  };
  advanceUntil(state, s => s.hero.x > s.platforms[0].x + s.platforms[0].w + 4);
  assert.ok(Math.abs(pace() - WORLD.walkSpeed) < 0.01);
  assert.equal(pressAction(state), 'flip');
  assert.equal(state.hero.inverted, true);
  assert.ok(Math.abs(pace() - WORLD.coinWalkSpeed) < 0.01);
  assert.equal(pressAction(state), 'flip');
  assert.equal(state.hero.inverted, false);
  advanceUntil(state, s => s.phase === 'idle');
  assert.equal(state.bridges, 1);
  assert.equal(state.climbUsed, false);
});

test('tapping right before the next platform holds early instead of diving into the wall', () => {
  const state = createInitialState(makeRng([0.5]));
  build(state);
  advanceUntil(state, s => s.platforms[1].x - s.hero.x < WORLD.lateDive - 5);
  assert.equal(toggleInvert(state), false);
  assert.equal(pressAction(state), 'queue');
  assert.equal(state.hero.inverted, false);
  advanceUntil(state, s => s.phase === 'growing');
  assert.equal(state.phase, 'growing');
  assert.equal(state.bridges, 1);
});

test('the flip lesson waits for both taps on the second bridge and then never again', () => {
  const state = createInitialState(makeRng([0.5]), { teachFlip: true });
  assert.equal(state.coins.length, 0);
  build(state);
  advanceUntil(state, s => s.phase === 'idle');
  assert.equal(state.coins.length, 1);

  build(state);
  advanceUntil(state, s => s.teachWait);
  assert.equal(state.teachWait, 'down');
  const { x } = state.hero;
  advanceUntil(state, () => false, 200);
  assert.equal(state.hero.x, x);

  assert.equal(pressAction(state), 'flip');
  advanceUntil(state, s => s.teachWait);
  assert.equal(state.teachWait, 'up');
  assert.equal(state.runCoins, 1);
  advanceUntil(state, () => false, 200);
  assert.equal(state.phase, 'walking');

  assert.equal(pressAction(state), 'flip');
  const events = advanceUntil(state, s => s.phase === 'idle');
  assert.ok(events.some(e => e.type === 'flip-learned'));
  assert.equal(state.teachFlip, false);
  assert.equal(state.climbUsed, false);
  assert.equal(state.bridges, 2);
});

test('pausing while growing takes the bridge back instead of failing the run', () => {
  const state = createInitialState(makeRng([0.5]));
  startGrowing(state);
  stepGame(state, 0.04);
  assert.equal(cancelGrowing(state), true);
  assert.equal(state.phase, 'idle');
  assert.equal(state.stick.length, 0);
});

test('an accidental tap takes the bridge back instead of dropping a hopeless one', () => {
  const state = createInitialState(makeRng([0.5]));
  pressAction(state);
  stepGame(state, 0.05);
  releaseAction(state);
  assert.equal(state.phase, 'idle');

  pressAction(state);
  for (let i = 0; i < 4; i++) stepGame(state, 0.05);
  releaseAction(state);
  assert.equal(state.phase, 'falling');
});

test('reaching ten bridges arrives at a wide resting station', () => {
  const state = createInitialState(makeRng([0.5]));
  const events = [];
  for (let i = 0; i < STATION_LENGTH; i++) {
    build(state);
    events.push(...advanceUntil(state, s => s.phase === 'idle'));
  }
  const arrivals = events.filter(e => e.type === 'station');
  assert.equal(arrivals.length, 1);
  assert.equal(arrivals[0].station, 2);
  assert.equal(state.station, 2);
  assert.equal(state.platforms[state.currentIndex].station, 2);
});

test('hazards hit upright heroes and are cleared underneath the bridge', () => {
  const setup = () => {
    const state = createInitialState(makeRng([0.5]));
    const edge = state.platforms[0].x + state.platforms[0].w;
    state.platforms[1] = createPlatform(edge + 200, 80, { id: 2 });
    state.coins = [];
    state.hazards = [{ id: 'h', x: edge + 100, phase: 0, cleared: false }];
    build(state);
    return state;
  };

  const upright = setup();
  const hit = advanceUntil(upright, s => s.phase === 'dying');
  assert.ok(hit.some(e => e.type === 'hazard-hit'));

  const saved = setup();
  saved.shield = true;
  advanceUntil(saved, s => s.phase === 'idle');
  assert.equal(saved.bridges, 1);

  const under = setup();
  pressAction(under);
  const passed = advanceUntil(under, s => s.hazards[0].cleared);
  assert.ok(passed.some(e => e.type === 'hazard-pass'));
  pressAction(under);
  advanceUntil(under, s => s.phase === 'idle');
  assert.equal(under.phase, 'idle');
});

test('every generated stage is reachable and hazards always leave time to flip both ways', () => {
  let hazards = 0;
  const wall = WORLD.heroHalfWidth - WORLD.invertBonkGrace;
  for (let seed = 1; seed <= 400; seed++) {
    const rng = seeded(seed);
    let current = createPlatform(WORLD.anchorLeft, WORLD.initialPlatformWidth);
    for (let bridges = 0; bridges < 120; bridges++) {
      const stage = generateNextStage(current, bridges, bridges + 2, rng);
      const { platform } = stage;
      const edge = current.x + current.w;
      const gap = platform.x - edge;
      const step = bridges % STATION_LENGTH;
      assert.ok(gap - platform.moveRange > WORLD.minStickLength && gap + platform.moveRange + platform.w < WORLD.maxStickLength);
      assert.ok(platform.w > WORLD.bullseyeHalfWidth * 2);
      assert.equal(platform.station > 0, step === STATION_LENGTH - 1);

      if (bridges < STATION_LENGTH) assert.equal(stage.hazards.length, 0);
      if (bridges > STATION_LENGTH && step === 3) assert.equal(stage.hazards.length, 1);
      for (const hazard of stage.hazards) {
        hazards += 1;
        assert.equal(platform.moveRange, 0);
        assert.ok(hazard.x - WORLD.hazardReach - edge >= WORLD.hazardMargin - 1);
        const back = platform.x - wall - hazard.x - WORLD.hazardReach;
        assert.ok(back / crossingSpeed(bridges, true, true) >= 0.39);
        // 只要为躲障碍翻下去，就一定经过金币的拾取范围
        for (const coin of stage.coins) assert.ok(Math.abs(coin.x - hazard.x) <= WORLD.hazardReach);
      }
      if (bridges === 0) assert.equal(stage.coins.length, 0);
      if (bridges === 1) assert.equal(stage.coins.length, 1);
      if (stage.coins.length > 0 && stage.hazards.length === 0) {
        // 移动平台停在最近处时也要来得及翻回来
        const last = stage.coins[stage.coins.length - 1];
        const back = platform.x - platform.moveRange - wall - (last.x - WORLD.coinPickupRadius);
        assert.ok(back / crossingSpeed(bridges, true, false) >= 0.44);
        assert.ok(stage.coins[0].x - edge >= WORLD.coinLead - 1);
      }
      current = platform;
    }
  }
  assert.ok(hazards > 1000);
});


test('ordinary landings and new runs reset the pair bonus, never the light balance', () => {
  const gains = [1, 2, 3, 4, 1, 2].map(lightsForPerfect);
  assert.deepEqual(gains, [1, 2, 1, 1, 1, 2]);
  assert.equal((1 + gains[0] + gains[1]) % 3, 1);
  assert.equal([1, 1, 1].map(lightsForPerfect).reduce((a, b) => a + b), 3);
});

test('one optional path reuses existing coins and returns after three bridges without changing scoring', () => {
  function walk(explore, take) {
    const rng = () => .5;
    const s = createInitialState(rng, { explore });
    const steps = [], gates = [];
    for (let i = 1; i <= 10; i++) {
      const p = s.platforms[s.currentIndex + 1];
      if (s.coins.some(c => c.gate)) gates.push(i);
      startGrowing(s);
      s.stick.length = p.x + p.w / 2 - s.stick.originX;
      releaseStick(s);
      const events = advanceUntil(s, s => s.phase === 'walking', 300, .016, rng);
      if (take && i === 3) {
        toggleInvert(s);
        events.push(...advanceUntil(s, s => s.coins[0].collected, 300, .016, rng));
        toggleInvert(s);
      }
      events.push(...advanceUntil(s, s => s.phase === 'idle', 400, .016, rng));
      for (const ev of events) if (ev.type === 'path') steps.push(ev.step);
    }
    return { steps, gates, missed: s.missedGate, path: s.pathStep, results: [s.score, s.runCoins, s.bridges, s.time, s.platforms] };
  }
  const hit = walk(true, true);
  assert.deepEqual(hit.gates, [3]);
  assert.deepEqual(hit.steps, [0, 1, 2, 3]);
  assert.equal(hit.path, -1);
  assert.deepEqual(hit.results, walk(false, true).results);
  assert.equal(walk(true, false).missed, true);
});

test('ten-bridge replay agrees across 30/60/120 Hz, includes rescues and rejects changed results', () => {
  const run = newRace();
  while (!ended(run)) {
    const s = run.state;
    if (s.phase === 'idle') {
      raceInput(run, 1);
      const next = s.platforms[s.currentIndex + 1];
      const length = s.bridges === 5 ? 51 : next.x + next.w / 2 - s.stick.originX;
      advance(run, run.tick + Math.round(length * 120 / WORLD.stickGrowSpeed));
      raceInput(run, 0);
    }
    advance(run, run.tick + 1);
  }
  assert.equal(run.splits.length, 10);
  assert.equal(run.penalties, 1);
  assert.equal(centis(run), Math.round(run.tick * 100 / 120) + 300);
  const payload = { course: COURSE, inputs: run.inputs, tick: run.tick, time: centis(run) };
  assert.deepEqual(verifyRace(payload).splits, run.splits);
  for (const hz of [30, 60, 120]) {
    const replay = newRace();
    while (!ended(replay)) advance(replay, replay.tick + 120 / hz, payload.inputs);
    assert.deepEqual(replay.splits, run.splits);
    assert.equal(replay.state.score, run.state.score);
  }
  for (const patch of [{time: 1}, {tick: run.tick - 1}, {course: 'old'}, {inputs: []},
    {inputs: [[0,1], ...run.inputs]}, {inputs: [...run.inputs, [run.tick,1]]}]) {
    assert.equal(verifyRace({ ...payload, ...patch }), null);
  }
});
