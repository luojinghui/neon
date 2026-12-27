import { createInitialState, stepGame, pressAction, releaseAction, cancelGrowing } from './engine.js';

// Version pins the course, simulation step and penalty. Replay never trusts a client clock.
export const COURSE = 'ten-1';
export const HZ = 120;
export const LIMIT = 180 * HZ;
export const TTL = 7 * 86400000;

export function newRace() {
  let seed = 17;
  const rng = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  return { rng, state: createInitialState(rng), tick: 0, penalties: 0, splits: [], inputs: [], cursor: 0, down: false };
}

export function centis(run) {
  return Math.round(run.tick * 100 / HZ) + run.penalties * 300;
}

export function ended(run) {
  return run.state.bridges >= 10 || run.state.phase === 'gameover' || run.tick >= LIMIT;
}

// 1 = press, 0 = release, -1 = cancel. Tick N is the instant before simulation step N+1.
export function raceInput(run, key) {
  if (ended(run) || run.down === (key === 1)) return false;
  run.down = key === 1;
  if (key === 1) pressAction(run.state);
  else if (key === 0) releaseAction(run.state);
  else cancelGrowing(run.state);
  run.inputs.push([run.tick, key]);
  return true;
}

export function advance(run, target, replay, consume) {
  while (run.tick < target && !ended(run)) {
    while (replay && replay[run.cursor]?.[0] === run.tick) {
      if (!raceInput(run, replay[run.cursor++][1])) return false;
    }
    const events = stepGame(run.state, 1 / HZ, run.rng);
    run.tick++;
    for (const ev of events) {
      if (ev.type === 'climb' || ev.type === 'rescue') run.penalties++;
      if (ev.type === 'platform-reach') run.splits.push(centis(run));
    }
    if (events.length) consume?.(events);
  }
  return true;
}

export function verifyRace(data) {
  if (data?.course !== COURSE || !Array.isArray(data.inputs) || data.inputs.length < 20 ||
      data.inputs.length > 600 || !Number.isInteger(data.tick) || data.tick <= 0 || data.tick > LIMIT) return null;
  let last = -1;
  for (const pair of data.inputs) {
    if (!Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) ||
        pair[0] < 0 || pair[0] < last || pair[0] >= data.tick || ![1, 0, -1].includes(pair[1])) return null;
    last = pair[0];
  }
  const run = newRace();
  if (!advance(run, data.tick, data.inputs) || run.cursor !== data.inputs.length ||
      run.tick !== data.tick || run.state.bridges !== 10 || centis(run) !== data.time) return null;
  return {
    course: COURSE, inputs: run.inputs, time: centis(run), tick: run.tick, splits: run.splits,
    skin: ['wanderer', 'cat', 'mecha', 'spirit', 'fox', 'astro', 'jelly', 'phoenix', 'bun', 'panda', 'dino', 'penguin'].includes(data.skin) ? data.skin : 'wanderer',
    trail: ['sand', 'whale', 'exhaust', 'poop', 'paw', 'petal', 'bubble'].includes(data.trail) ? data.trail : 'none'
  };
}
