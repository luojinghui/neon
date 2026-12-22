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
const { prepareSampling, locatePeople } = load('sampling', { './particlesCodec': load('particlesCodec') });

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

test('a bright outfit keeps some texture without crowding out the silhouette or facial features', () => {
  // A broad uniform subject fills the old 24,576-point budget. The outer
  // column on each side maps to |u| > 0.46 after the subject is centred.
  const source = photo((x, y) => [180, 255, +(x >= 15 && x < 105 && y >= 15 && y < 105)]);
  const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.35 }));
  face[234] = { x: 0.36, y: 0.35 };
  face[454] = { x: 0.64, y: 0.35 };
  face[10] = { x: 0.5, y: 0.2 };
  face[152] = { x: 0.5, y: 0.5 };
  const { sample } = prepareSampling({ ...source, faces: [face] });
  // Baseline counts for the same seeded field before thinning.
  for (const [detail, features, edges, fill] of [
    [0, 199, 116, 3309],
    [45, 488, 415, 10520],
    [100, 636, 587, 14779]
  ]) {
    const points = sample(detail);
    let landmarks = 0, outline = 0, interior = 0;
    for (let i = 0; i < points.length; i += 5) {
      const emphasis = points[i + 4];
      if (emphasis > 0.82) landmarks++;
      if (emphasis > 0.1) continue;
      if (Math.abs(points[i]) > 0.46) outline++;
      else interior++;
    }
    assert.ok(landmarks >= features * 0.95 && outline >= edges * 0.95);
    assert.ok(interior > fill * 0.3 && interior < fill * 0.65);
  }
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

function faceAt(x, y, rx, ry) {
  const face = Array.from({ length: 478 }, () => ({ x, y }));
  face[234] = { x: x - rx, y };
  face[454] = { x: x + rx, y };
  face[10] = { x, y: y - ry };
  face[152] = { x, y: y + ry };
  return face;
}

test('furniture joined to the body by a sliver of the mask is cut away without eroding the person', () => {
  const body = (x, y) => Math.hypot(x - 70, y - 60) < 32;
  const scene = (bridge) => {
    const source = photo((x, y) => [2 * y, 255, body(x, y) || (bridge && ((x < 22 && y > 50 && y < 74) || (x < 45 && y === 62))) ? 0.97 : 0]);
    return prepareSampling({ ...source, faces: [faceAt(70 / 120, 0.42, 0.1, 0.13)] }).sample(100);
  };
  const alone = scene(false), joined = scene(true);
  assert.ok(alone.length);
  // A stub of the bridge may survive, but the furniture must not widen the frame.
  assert.ok(Math.abs(joined.length - alone.length) < alone.length * 0.1);
  const width = (points) => {
    let left = 1, right = -1;
    for (let i = 0; i < points.length; i += 5) {
      left = Math.min(left, points[i]);
      right = Math.max(right, points[i]);
    }
    return right - left;
  };
  assert.ok(width(joined) > 0.85 && width(alone) > 0.85);
});

test('the close-up frames the main subject with room to spare and ignores a distant passer-by', () => {
  const source = photo((x, y) => {
    const main = Math.hypot(x - 78, y - 66) < 22, stranger = Math.hypot(x - 14, y - 30) < 7;
    return [150, 255, main || stranger ? 0.97 : 0];
  });
  const faces = [faceAt(0.65, 0.5, 0.08, 0.11), faceAt(14 / 120, 0.25, 0.02, 0.03)];
  const frame = locatePeople({ ...source, faces });
  assert.ok(frame.x > 40 && frame.x < 56 && frame.x + frame.w > 100 && frame.x + frame.w <= 120);
  assert.ok(frame.y > 30 && frame.y < 44 && frame.y + frame.h > 88 && frame.y + frame.h <= 120);
  assert.equal(locatePeople(photo(() => [100])), undefined);
});

test('a body cut off by the photo ends in a rounded bust with clear corners', () => {
  const source = photo((x, y) => [190, 255, x > 8 && x < 112 && y > 20 ? 0.97 : 0]);
  const points = prepareSampling({ ...source, faces: [faceAt(0.5, 0.35, 0.1, 0.13)] }).sample(100);
  let corner = 0, middle = 0;
  for (let i = 0; i < points.length; i += 5) {
    if (points[i + 1] < 0.31) continue;
    if (Math.abs(points[i]) > 0.36) corner++;
    else if (Math.abs(points[i]) < 0.14) middle++;
  }
  assert.ok(middle > 100 && corner < middle * 0.2);
});
