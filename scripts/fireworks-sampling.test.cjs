const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

function load(name, imports = {}) {
  const file = require.resolve('../src/app/games/fireworks/' + name + '.ts');
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: (key) => imports[key], Math }, { filename: file });
  return exports;
}
const { prepareSampling } = load('sampling', { './particlesCodec': load('particlesCodec') });

function photo(pixel) {
  const width = 120, height = 120;
  const data = new Uint8ClampedArray(width * height * 4);
  const confidence = new Float32Array(width * height);
  for (let i = 0; i < confidence.length; i++) {
    const [luma, alpha = 255, person = 0] = pixel(i % width, Math.floor(i / width));
    data.set([luma, luma, luma, alpha], i * 4);
    confidence[i] = person;
  }
  return { width, height, data, confidence };
}

test('the density slider reveals more of the same stars, with the sparse end well below the default', () => {
  const input = photo((x, y) => [x + y, 255, +(Math.hypot(x - 60, y - 60) < 52)]);
  const { sample, detected } = prepareSampling(input);
  assert.ok(detected);
  const sparse = sample(0), normal = sample(45), dense = sample(100);
  assert.ok(sparse.length > 0 && sparse.length < normal.length / 2);
  assert.ok(normal.length < dense.length && dense.length <= 5 * 24576);
  assert.deepEqual(sparse, dense.subarray(0, sparse.length));
  assert.deepEqual(normal, dense.subarray(0, normal.length));
  assert.deepEqual(normal, prepareSampling(input).sample(45));
});

test('a disconnected false positive and a change in background colour cannot alter a person’s lights', () => {
  const subject = (background, leak) => photo((x, y) => {
    if (Math.hypot(x - 60, y - 58) < 35) return [x + y, 255, 0.97];
    return [background, 255, leak && x < 22 && y < 30 ? 0.95 : 0.05];
  });
  const original = prepareSampling(subject(0, false));
  const variant = prepareSampling(subject(255, true));
  assert.ok(original.detected && variant.detected);
  assert.deepEqual(original.sample(100), variant.sample(100));
});

test('the fallback rejects crop edges and uniform frames while retaining transparent artwork', () => {
  const empty = prepareSampling(photo(() => [100]));
  assert.equal(empty.sample(100).length, 0);
  const busy = prepareSampling(photo((x, y) => [(7 * x + 13 * y) % 256]));
  const points = busy.sample(100);
  assert.ok(!busy.detected && points.length);
  for (let i = 0; i < points.length; i += 5) {
    assert.ok(Math.abs(points[i]) < 0.49 && Math.abs(points[i + 1]) < 0.49);
  }
  const sticker = prepareSampling(photo((x, y) => [0, Math.abs(Math.hypot(x - 60, y - 60) - 31) < 7 ? 255 : 0]));
  const stars = sticker.sample(100);
  assert.ok(stars.length);
  for (let i = 0; i < stars.length; i += 5) {
    const radius = Math.hypot(stars[i], stars[i + 1]);
    assert.ok(radius > 0.18 && radius < 0.34);
  }
});

test('facial landmarks keep a smaller person ahead of a larger background patch', () => {
  const face = Array.from({ length: 478 }, () => ({ x: 0.74, y: 0.4 }));
  face[234] = { x: 0.65, y: 0.4 };
  face[454] = { x: 0.83, y: 0.4 };
  face[10] = { x: 0.74, y: 0.28 };
  face[152] = { x: 0.74, y: 0.54 };
  function subject(leak) {
    const source = photo((x, y) => {
      if (Math.hypot(x - 89, y - 48) < 21) return [2 * y, 255, 0.94];
      return [220, 255, leak && x < 57 ? 0.99 : 0.05];
    });
    return prepareSampling({ ...source, faces: [face] }).sample(45);
  }
  const baseline = subject(false);
  assert.ok(baseline.length && baseline.some((v, i) => i % 5 === 4 && v > 0.5));
  assert.deepEqual(baseline, subject(true));
});
