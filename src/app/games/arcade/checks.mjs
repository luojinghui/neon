import { strict as assert } from 'node:assert';
import { city } from './city.js';
import { road } from './town.js';
import { merge } from './space.js';
import { ink } from './ink.js';
let seed = 325;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
function test(make, script) {
  seed = 325;
  const E = {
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
  const g = make(E);
  const wait = (t) => {
    for (let i = 0; i < Math.round(t * 60) && E.mode === 'run'; i++) {
      E.t += 1 / 60;
      g.step(1 / 60);
    }
  };
  script(g, E, wait);
  console.log(make.name, g.stats(), E.msg);
}
test(city, (g, e, w) => {
  e.keys.add('ArrowRight');
  w(2);
  assert(g.stats()[0][1] > 0);
  w(120);
  assert(e.msg);
});
test(ink, (g, e, w) => {
  for (let [k, t] of [
    ['d', 1.25],
    ['s', 0.82],
    ['a', 1.05],
    ['w', 0.7]
  ]) {
    g.key(k);
    w(t);
  }
  assert(parseFloat(g.stats()[0][1]) > 3);
  w(101);
  assert(e.msg);
});
test(merge, (g, e, w) => {
  for (let i = 0; i < 650 && e.mode === 'run'; i++) {
    g.up({ x: 188 });
    w(0.59);
  }
  assert(g.stats()[0][1] > 0);
  assert(e.msg);
});

test(road, (g, e, w) => {
  g.key('ArrowUp');
  w(10);
  assert(e.msg);
});
