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
const sling = engine('sling');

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
