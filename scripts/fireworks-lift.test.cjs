const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const file = require.resolve('../src/app/games/fireworks/lift.ts');
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
});
const lift = {};
runInNewContext(outputText, { exports: lift, Float32Array, Math }, { filename: file });

const rate = 32000;
const level = (samples, from, to) => {
  let sum = 0;
  for (let i = Math.floor(from * rate); i < to * rate; i++) sum += samples[i] ** 2;
  return Math.sqrt(sum / ((to - from) * rate));
};

test('every ascent is bounded, starts and ends silently and fades as the shell slows down', () => {
  for (let variant = 0; variant < lift.LIFT_VARIANTS; variant++) {
    const samples = lift.synthesizeLift(rate, variant);
    assert.ok(samples.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.4001));
    assert.ok(Math.abs(samples[0]) < 0.01 && Math.abs(samples.at(-1)) < 0.001);
    const phases = [[0, 0.15], [0.3, 0.45], [0.6, 0.75], [0.88, 1], [1.08, 1.13]].map(([a, b]) => level(samples, a, b));
    assert.ok(phases.every((v, i) => !i || v < phases[i - 1]), 'variant ' + variant + ' swells: ' + phases);
    // Still audible at the break, so the two sounds overlap instead of cutting.
    assert.ok(phases[3] > phases[0] * 0.005);
  }
});

test('variants are repeatable but never the same recording twice', () => {
  const all = Array.from({ length: lift.LIFT_VARIANTS }, (_, i) => lift.synthesizeLift(rate, i));
  all.forEach((samples, i) => {
    assert.deepEqual(samples, lift.synthesizeLift(rate, i));
    for (const other of all.slice(i + 1)) assert.ok(samples.some((v, k) => Math.abs(v - other[k]) > 0.02));
  });
});
