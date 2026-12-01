const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const engine = {};
const source = readFileSync(path.join(__dirname, '../src/app/games/voyage/solo-engine.ts'), 'utf8');
new Function('exports', ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)(engine);

test('daily fleets are repeatable, nontrivial and solvable without hints', () => {
  for (let seed = 20261201; seed < 20261566; seed++) {
    let ships = engine.fleetFor(seed);
    assert.deepEqual(ships, engine.fleetFor(seed));
    assert.equal(ships.length, 19);
    assert.equal(new Set(ships.map(ship => ship.cell)).size, ships.length);
    assert.ok(ships.some(ship => !engine.canLaunch(ship, ships)));
    while (ships.length) {
      const free = ships.find(ship => engine.canLaunch(ship, ships));
      assert.ok(free);
      ships = ships.filter(ship => ship !== free);
    }
  }
});

test('the lighthouse can survive five waves; placement and charging obey build phase', () => {
  let state = engine.beaconStart();
  assert.equal(engine.nextWave(state), state);
  const plan = [[2, 'prism'], [1, 'pulse'], [3, 'frost'], [0, 'pulse'], [2, 'prism'], [1, 'pulse'], [3, 'frost'], [1, 'pulse']];
  let placed = 0;
  for (let wave = 1; wave <= 5; wave++) {
    while (state.charge >= 2 && placed < plan.length) state = engine.build(state, ...plan[placed++]);
    state = engine.nextWave(state);
    assert.equal(state.wave, wave);
    assert.equal(engine.build(state, 0, 'prism'), state);
    for (let frame = 0; state.phase === 'running' && frame < 1500; frame++) state = engine.tick(state, .05);
    assert.equal(state.phase, wave === 5 ? 'won' : 'build');
  }
  assert.ok(state.light > 0);
  assert.equal(engine.tick(state, .05), state);
});

test('unprotected arrivals extinguish the lighthouse', () => {
  let state = engine.beaconStart();
  state = { ...state, phase: 'running', wave: 1, spawned: 5, light: 1, motes: [{ id: 5, hp: 1, max: 1, along: engine.distance, slow: 0 }] };
  state = engine.tick(state, .05);
  assert.equal(state.phase, 'lost');
  assert.equal(state.light, 0);
});
