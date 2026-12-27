import assert from 'node:assert/strict';
import { ink } from './ink.js';

function room(count, variant = 0) {
  const players = Array.from({ length: count }, (_, i) => ({ name: '小猫' + i, id: i }));
  const games = [],
    finished = [];
  for (let self = 0; self < count; self++) {
    const net = {
      players,
      seed: 4041,
      self,
      send(cmd) {
        for (let i = 0; i < games.length; i++) if (i !== self) games[i].receive(self, cmd);
      }
    };
    games.push(
      ink({
        net,
        variant,
        tone() {},
        end(msg) {
          finished[self] = msg;
        }
      })
    );
  }
  return {
    games,
    finished,
    tick(n) {
      for (let i = 0; i < n; i++) for (const g of games) g.step(1 / 60);
    }
  };
}

// First two players start opposite each other. Each can steer on their own device.
for (const count of [2, 3, 4]) {
  const { games, finished, tick } = room(count, 1);
  const [host, peer] = games;
  host.key('d');
  peer.key('a');
  tick(47);
  const first = host.snapshot();
  assert(first.p[0][0] > 7);
  assert(first.p[1][0] < 44);
  assert.equal(first.b, peer.snapshot().b);
  peer.key('w');
  peer.restore(first);
  tick(15);
  assert.equal(host.snapshot().b, peer.snapshot().b, 'unacknowledged direction survives restore');
  const dirs = ['w', 'a', 's', 'd'];
  for (let i = 0; i < 122; i++) {
    for (let j = 0; j < count; j++) games[j].key(dirs[(i + 2 * j) % 4]);
    tick(29);
    const snap = host.snapshot();
    assert(JSON.stringify(snap).length < 6000);
    for (const g of games.slice(1)) {
      assert.equal(g.snapshot().b, snap.b, 'all peers stay in sync');
      g.restore(snap);
      assert.deepEqual(host.results(), g.results());
    }
  }
  assert.equal(finished.filter(Boolean).length, count);
  assert.equal(host.stats()[2][1], '0:00');
  assert.equal(host.results().length, count);
}

// Walking across your own active trail triggers a timed respawn online.
const {
  games: [host, peer],
  tick,
  finished
} = room(2);
for (const [direction, n] of [
  ['d', 77],
  ['s', 31],
  ['a', 23],
  ['w', 31]
]) {
  host.key(direction);
  tick(n);
}
const snap = host.snapshot();
assert(snap.p[0][4] > 0);
assert.equal(snap.p[0][0], 7);
assert.equal(finished.length, 0);
assert.equal(snap.b, peer.snapshot().b);
host.key('s');
tick(90);
assert(host.snapshot().p[0][1] > 7);
console.log('Ink multiplayer: 2–4 players, input reconciliation, scoring, respawn, countdown passed.');
