const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const ts = require('typescript');

// Run the browser's physics and replay code directly in the isolated test worker.
require.extensions['.ts'] = (module, filename) => {
  const source = readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  module._compile(compiled.outputText, filename);
};

const club = require('../src/app/games/toy-club/race.ts');

test('shared workbench layouts round-trip including earned parts and change the route', () => {
  const withBend = club.buildTrack('BRR');
  const straight = club.buildTrack('RRR');
  assert.notEqual(withBend.length, straight.length);
  assert.equal(club.decodeLayout(club.codeFor('SRB')), 'SRB');
  assert.equal(club.decodeLayout('RC-RXB'), null);
  const shared = club.buildTrack(club.decodeLayout('RC-SRB'));
  assert.deepEqual(
    shared.slots.map((slot) => slot.item),
    ['S', 'R', 'B']
  );
});

test('three laps produce one split per crossing and the clock stops at the line', () => {
  const track = club.buildTrack(club.DEFAULT_BUILD);
  const car = club.freshRace();
  car.phase = 'racing';
  const controls = { ...club.emptyControls(), gas: true };
  for (let i = 0; i < 150 * 60 && car.phase === 'racing'; i++) club.tick(track, car, controls, 1 / 60);
  assert.equal(car.phase, 'finished');
  assert.equal(car.lapTimes.length, club.LAPS);
  assert.ok(car.lapTimes.every((time) => time > 0));
  assert.ok(Math.abs(car.lapTimes.reduce((a, b) => a + b, 0) - car.elapsed) < 0.001);
  const finishTime = car.elapsed;
  club.tick(track, car, controls, 1 / 60);
  assert.equal(car.elapsed, finishTime);
});
