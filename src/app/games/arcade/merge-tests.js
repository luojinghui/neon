import { strict as assert } from 'node:assert';
import { merge, playfield, dragTarget } from './space.js';
const dimensions = [
  [320, 568],
  [375, 636],
  [390, 844],
  [844, 390],
  [1228, 720],
  [1800, 800]
];
for (const [w, h] of dimensions) {
  const f = playfield(w, h);
  assert(Math.abs(f.W * f.scale - w) < 1e-5);
  assert(Math.abs(f.H * f.scale - h) < 1e-5);
  assert(f.spawn - 32 > 60 / f.scale);
  const edge = 14 / f.W;
  const move = (x, dx, touch = true) => dragTarget(x, dx, w, edge, touch);
  for (const sign of [-1, 1]) {
    const close = (x, y) => assert(Math.abs(x - y) < 1e-8);
    close(move(0.5, 0), 0.5);
    close(move(0.5, sign * 6), 0.5 + (sign * 6) / w);
    close(move(0.5, sign * 60, false), 0.5 + (sign * 60) / w);
    const swipe = move(0.5, sign * 60);
    close(
      swipe,
      Array.from({ length: 60 }).reduce((x) => move(x, sign), 0.5)
    );
    close(move(swipe, -sign * 60), 0.5);
    const wall = move(0.5, sign * w * 0.24);
    close(wall, sign < 0 ? edge : 1 - edge);
    assert((wall - move(wall, -sign)) * sign > 0);
  }
}
const nativeRandom = Math.random;
try {
  for (let variant = 0; variant < 3; variant++) {
    let seed = 325;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    let reason = '';
    const E = {
      w: 375,
      h: 636,
      t: 0,
      keys: new Set(),
      variant,
      mode: 'run',
      tone() {},
      end(msg) {
        reason = msg;
        this.mode = 'end';
      }
    };
    const game = merge(E);
    function advance(ticks) {
      while (ticks-- && !reason) {
        E.t += 1 / 60;
        game.step(1 / 60);
      }
    }
    for (let i = 0; i < 4; i++) game.action(0);
    assert.equal(game.stats()[1][1], 0);
    for (let i = 0; i < 3; i++) game.action(1);
    assert.equal(game.stats()[2][1], 0);
    if (variant === 1)
      for (const [w, h] of dimensions) {
        E.w = w;
        E.h = h;
        advance(35);
        game.down({ x: w / 2 });
        game.up({ x: 0 });
        advance(20);
        game.down({ x: w / 2 });
        game.up({ x: w });
        advance(25);
      }
    if (variant === 2) {
      E.w = 390;
      E.h = 844;
    }
    for (let i = 0; i < 650 && !reason; i++) {
      game.down({ x: E.w * 0.13 });
      game.up({ x: E.w * 0.13 });
      advance(35);
    }
    console.log('theme', variant, E.w, E.h, game.stats(), reason);
    assert(game.stats()[0][1] > 0);
    assert.equal(reason, '满仓啦');
  }
} finally {
  Math.random = nativeRandom;
}
