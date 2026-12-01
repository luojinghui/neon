const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function engine(name) {
  const file = path.join(__dirname, '../src/app/games/drives', name + '-engine.ts');
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports }, { filename: file });
  return exports;
}
const sling = engine('sling'), rally = engine('rally'), rover = engine('rover'), bus = engine('bus');

test('all five exit gates can be reached on their tangent, and missing the rope costs a rescue', () => {
  for (const hook of [false, true]) {
    const s = sling.newSling();
    for (let i = 0; i < 10000 && !['won', 'lost'].includes(s.phase); i++) {
      if (hook && s.phase === 'approach') sling.slingInput(s, true);
      if (s.phase === 'arc' && s.angle >= sling.bends[s.index].angle) sling.slingInput(s, false);
      sling.tickSling(s, 1 / 60);
    }
    assert.equal(s.phase, hook ? 'won' : 'lost');
    assert.equal(s.clean, hook ? 5 : 0);
    assert.equal(s.rescues, hook ? 3 : 0);
  }
});

function deliver(cargo, road, pedal) {
  const s = rally.newRally(cargo, road);
  for (let i = 0; i < 9000 && s.phase === 'driving'; i++) {
    s.throttle = pedal(s);
    rally.tickRally(s, 1/60);
  }
  return s;
}
test('cargo and route materially change the result, including both photo failure and delivery', () => {
  assert.equal(deliver('cake', 'ridge', () => true).phase, 'lost');
  assert.equal(deliver('cake', 'ridge', () => false).phase, 'won');
  assert.equal(deliver('camera', 'valley', () => false).phase, 'lost');
  for (const road of ['ridge', 'valley']) {
    for (const cargo of ['pizza', 'cake', 'camera']) {
      const run = deliver(cargo, road, s => {
        const nextMarker = rally.photoRatios[s.marker] * rally.roads[road].length;
        if (cargo === 'camera' && nextMarker - s.position < 110 && nextMarker >= s.position) return s.speed < 76;
        return s.speed < 57;
      });
      assert.equal(run.phase, 'won', cargo + '/' + road);
      if (cargo === 'camera') assert.equal(run.photos, 3);
    }
  }
});

test('every living room is solvable with the intended bridge or vacuum', () => {
  for (let index = 0; index < rover.rooms.length; index++) {
    const initial = rover.newRoom(index);
    const queue = [{ state: initial, vacuum: false }], seen = new Set();
    let solution;
    for (let i = 0; i < queue.length && !solution; i++) {
      const { state, vacuum } = queue[i];
      for (const dir of Object.keys(rover.directions)) {
        const next = rover.moveRover(state, dir);
        if (next === state) continue;
        const used = vacuum || next.message.includes('扫地机');
        if (next.cleared) { solution = { state: next, vacuum: used }; break; }
        const key = [next.car, next.slipper, next.bridged, used].join(':');
        if (!seen.has(key)) { seen.add(key); queue.push({ state: next, vacuum: used }); }
      }
    }
    assert.ok(solution, rover.rooms[index].name);
    assert.equal(solution.state.bridged, index !== 1);
    assert.equal(solution.vacuum, index !== 0);
    assert.equal(initial.steps, 0, 'move history survives undo');
  }
});

test('night bus tickets open shortcuts only while aboard and all three deliveries fit the fuel budget', () => {
  let s = bus.board(bus.newBus(), 0);
  s = bus.board(bus.travel(s, 1), 1);
  assert.equal(s.tickets.filter(t => t === 'aboard').length, 2);
  s = bus.travel(s, 4);
  assert.equal(s.tickets[0], 'delivered');
  assert.equal(bus.travel(s, 1), s, 'jellyfish is no longer on board');
  s = bus.board(s, 2);
  s = bus.travel(bus.travel(s, 2), 3);
  assert.equal(s.tickets[1], 'delivered');
  s = bus.travel(s, 5);
  assert.equal(s.fuel, 4);
  assert.equal(bus.busOutcome(s), 'won');
  assert.equal(bus.board(s, 2), s);
});
test('remaining fuel and onboard abilities determine whether another trip is possible', () => {
  const s = { ...bus.newBus(), stop: 1, fuel: 1 };
  assert.equal(bus.busOutcome(s), 'lost');
  const atBridge = { ...s, stop: 2, tickets: ['waiting', 'aboard', 'waiting'] };
  assert.equal(bus.busOutcome(atBridge), 'playing');
  assert.equal(bus.busOutcome(bus.travel(atBridge, 3)), 'lost');
});
