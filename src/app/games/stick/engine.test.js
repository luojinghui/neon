import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialState,
  createPlatform,
  evaluateStickLanding,
  releaseStick,
  startGrowing,
  stepGame,
  toggleInvert,
  WORLD
} from './engine.js';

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

test('staying upside-down into the next platform wall triggers bonk and gameover', () => {
  const state = createInitialState(makeRng([0.5]));
  const current = state.platforms[0];
  const next = state.platforms[1];

  startGrowing(state);
  state.stick.length = next.x + next.w / 2 - (current.x + current.w);
  releaseStick(state);
  advanceUntil(state, s => s.phase === 'walking');

  advanceUntil(state, s => s.hero.x > current.x + current.w + 8);
  assert.equal(toggleInvert(state), true);

  // Do NOT flip back upright -> bonks into next platform wall
  const events = advanceUntil(state, s => s.phase === 'dying');
  assert.ok(events.some(e => e.type === 'bonk'));
  assert.equal(state.hero.bonked, true);

  advanceUntil(state, s => s.phase === 'gameover');
  assert.equal(state.phase, 'gameover');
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
