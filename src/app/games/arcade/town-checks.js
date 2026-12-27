import { strict as assert } from 'node:assert';
import { road } from './town.js';

const players = Array.from({ length: 4 }, (_, i) => ({ id: String(i), name: '玩家' + i }));
function make(net) {
  const E = {
    net,
    t: 0,
    w: 375,
    h: 636,
    mode: 'run',
    keys: new Set(),
    tone() {},
    end(msg) {
      this.mode = 'end';
      this.msg = msg;
    }
  };
  const g = road(E);
  return {
    E,
    g,
    run(n) {
      for (let i = 0; i < n && E.mode === 'run'; i++) {
        E.t += 1 / 60;
        g.step(1 / 60);
      }
    }
  };
}
const point = { x: 90, y: 310 };
const solo = make(null);
solo.g.down(point);
solo.g.up(point);
solo.run(11);
assert.equal(solo.g.stats()[0][1], 1);
assert.equal(solo.g.stats()[1][1], 1);
solo.run(600);
assert.equal(solo.E.msg, '撞到车了');

const swipe = make(null);
swipe.g.down(point);
swipe.g.move({ x: 114, y: 308 }, true);
swipe.run(11);
swipe.g.up({ x: 114, y: 308 });
swipe.run(11);
assert.equal(swipe.g.stats()[0][1], 0, 'swipe release must not add a forward hop');
swipe.g.down(point);
swipe.g.cancel();
swipe.run(60);
assert.equal(swipe.g.stats()[0][1], 0, 'cancelled input must not repeat');

const peers = [];
const out = [];
for (let self = 0; self < 4; self++) {
  peers.push(
    make({
      players,
      self,
      seed: 20917,
      send(m) {
        out.push([self, JSON.parse(JSON.stringify(m))]);
      }
    })
  );
}
for (let f = 0; f < 3600; f++) {
  for (const [i, p] of peers.entries()) {
    if (i < 3 && f % 19 === 0) p.g.key('ArrowUp');
    p.run(1);
  }
  if (f % 8 === 0 || f === 3599) {
    // Deliver newest first to verify that duplicate and stale packets cannot rewind a racer.
    for (const [i, m] of out.reverse()) for (const p of peers) p.g.receive(i, m);
    out.length = 0;
  }
}
const board = peers[0].g.results();
assert(board[0].score >= 4);
assert.equal(board[0].score, board[1].score);
assert.equal(board[0].score, board[2].score);
assert.equal(board[3].score, 0);
for (const p of peers) {
  assert.equal(p.E.mode, 'end');
  assert.deepEqual(p.g.results(), board);
}
console.log('Town solo input, 4-player simulation and race results passed', board);
