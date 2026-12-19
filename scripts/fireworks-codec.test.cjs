const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const file = require.resolve('../src/app/games/fireworks/particlesCodec.ts');
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
});
const codec = {};
runInNewContext(outputText, { exports: codec, btoa, atob, Float32Array }, { filename: file });
const { encodeParticles, decodeParticles } = codec;

test('compact particle positions, light and facial detail round-trip with deterministic launch phases', () => {
  const points = new Float32Array([-0.5, -0.5, 0, 0.1, 0, 0.5, 0.5, 1.3, 0.2, 1, -0.19, 0.34, 0.58, 0.8, 0.73]);
  const packed = encodeParticles(points);
  assert.equal(packed.slice(0, 11), 'p1:AAAA////');
  const decoded = decodeParticles(packed);
  assert.equal(decoded.length, points.length);
  assert.equal(encodeParticles(decoded), packed);
  assert.deepEqual(decoded, decodeParticles(packed));
  for (let i = 0; i < points.length; i += 5) {
    assert.ok(Math.abs(decoded[i] - points[i]) < 0.001);
    assert.ok(Math.abs(decoded[i + 1] - points[i + 1]) < 0.001);
    assert.ok(Math.abs(decoded[i + 2] - points[i + 2]) < 0.021);
    assert.ok(decoded[i + 3] >= 0 && decoded[i + 3] <= 1);
    assert.equal(decoded[i + 4], Number(points[i + 4] >= 0.5));
  }
  assert.equal(decoded[13], decodeParticles(encodeParticles(points.slice(10)))[3]);
});

test('the codec respects the per-photo payload budget and skips unsupported data', () => {
  const points = new Float32Array(24576 * 5);
  assert.equal(encodeParticles(points).length, 3 + 24576 * 4);
  assert.equal(decodeParticles(encodeParticles(points)).length, points.length);
  assert.equal(encodeParticles(new Float32Array(0)), '');
  assert.throws(() => encodeParticles(new Float32Array(4)));
  assert.throws(() => encodeParticles(new Float32Array(24577 * 5)));
  for (const input of ['', 'p2:AAAA', 'p1:AAA', 'p1:aa==', 'p1:????', 'p1:' + 'AAAA'.repeat(24577)]) {
    assert.equal(decodeParticles(input).length, 0);
  }
});
