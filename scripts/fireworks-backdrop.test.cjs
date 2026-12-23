const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const shared = require('../src/lib/fireworksBackdrop');

const folder = path.join(__dirname, '../src/app/games/fireworks/backdrop');
const { outputText } = ts.transpileModule(readFileSync(path.join(folder, 'choice.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
});
const choice = {};
new Function('exports', outputText)(choice);
const { sceneNames, toneNames, baseNames, defaultTones, newFraming, followTheme, describe } = choice;

test('every shared key has a name, a default tone and a scene', () => {
  assert.deepEqual(Object.keys(sceneNames), [...shared.places, 'photo']);
  assert.deepEqual(Object.keys(toneNames), [...shared.tones]);
  assert.deepEqual(Object.keys(baseNames), [...shared.bases]);
  assert.deepEqual(Object.keys(defaultTones), [...shared.places]);
  for (const tone of Object.values(defaultTones)) assert.ok(shared.tones.includes(tone));
  for (const place of shared.places) assert.ok(existsSync(path.join(folder, 'scenes', place + '.ts')), place);
  assert.ok(shared.bases.includes(newFraming.base));
});

test('the backdrop follows the theme until one is picked by hand', () => {
  const birthday = followTheme('birthday', undefined, false);
  assert.deepEqual(birthday, { scene: 'park', tone: 'candy' });
  assert.deepEqual(followTheme('newyear', birthday, false), { scene: 'snow', tone: 'night' });
  assert.deepEqual(followTheme('anniversary', birthday, false), { scene: 'lake', tone: 'dusk' });
  const moon = { scene: 'moon', tone: 'aurora' };
  assert.equal(followTheme('newyear', moon, true), moon);
  const photo = { scene: 'photo', photo: newFraming };
  assert.equal(followTheme('birthday', photo, true), photo);
});

test('works without a backdrop are shown and described as the original lake', () => {
  assert.equal(describe(), '湖畔 · 余晖');
  assert.equal(describe({ scene: 'stage', tone: 'candy' }), '演唱会 · 粉紫');
  assert.equal(describe({ scene: 'photo', photo: newFraming }), '我的照片');
});
