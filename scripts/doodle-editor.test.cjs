const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

function load(name, dependencies = {}, document) {
  const source = readFileSync(path.join(__dirname, '../src/app/doodle/editor', name + '.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  new Function('exports', 'require', 'document', 'Path2D', outputText)(exports, id => dependencies[id] ?? {}, document, class Path2D {});
  return exports;
}

const effects = load('effects');
const beauty = load('beauty');
const { getFrame, photoCanvas, clean, ratios, filters } = load('image', { './effects': effects, './beauty': beauty }, {
  createElement: () => {
    const calls = [];
    const context = { calls, getContext: () => context, fillRect() {}, save() {}, restore() {} };
    for (const op of ['translate', 'scale', 'rotate', 'drawImage']) context[op] = (...args) => calls.push([op, ...args]);
    context.canvas = context;
    return context;
  }
});

test('the static file server cannot redirect the editor route to a directory', () => {
  assert.equal(existsSync(path.join(__dirname, '../public/doodle')), false);
});

const photo = { width: 800, height: 400 };
test('new photos keep their full frame without a default filter, poster or decoration', () => {
  const canvas = photoCanvas(photo, clean, 800);
  assert.deepEqual([canvas.width, canvas.height], [photo.width, photo.height]);
  assert.deepEqual(canvas.calls.at(-1), ['drawImage', photo, -400, -200, 800, 400]);
  assert.equal(clean.style, 'original');
  assert.equal(clean.poster, -1);
  assert.equal(clean.doodle, null);
  assert.equal(clean.sticker.id, '');
  assert.equal(clean.text.value, '');
  assert.deepEqual(clean.strokes, []);
});

test('dragging to the limit keeps every crop covered and preserves the photo aspect ratio', () => {
  for (const angle of [0, 90, 180, 270]) for (const ratio of Object.keys(ratios)) {
    const frame = getFrame(photo, { ...clean.crop, ratio, angle, zoom: 150, x: 99, y: -99 });
    const aspect = angle % 180 ? 0.5 : 2;
    assert.equal(frame.ratio, ratios[ratio] || aspect);
    assert.ok(Math.abs(frame.ratio * frame.scaledW / frame.scaledH - aspect) < 1e-10);
    assert.equal(Math.min(frame.scaledW, frame.scaledH), 1.5);
    assert.equal(frame.x, (frame.scaledW - 1) / 2);
    assert.equal(frame.y, (1 - frame.scaledH) / 2);
  }
});

test('a rotated and mirrored crop uses the same normalized framing at preview and export sizes', () => {
  const crop = { ...clean.crop, angle: 90, mirror: true, zoom: 150, x: 1, y: -1 };
  for (const edge of [360, 1440]) {
    const canvas = photoCanvas(photo, { ...clean, crop }, edge);
    assert.deepEqual([canvas.width, canvas.height], [edge / 2, edge]);
    assert.deepEqual(canvas.calls, [
      ['translate', edge * 3 / 8, edge / 4],
      ['scale', -1, 1],
      ['rotate', Math.PI / 2],
      ['drawImage', photo, -edge * 0.75, -edge * 0.375, edge * 1.5, edge * 0.75]
    ]);
  }
});

// Simulate the copy boundary of getImageData / putImageData.
const pixels = new Uint8ClampedArray([
  200, 150, 110, 255, 210, 160, 120, 192, 200, 150, 110, 255,
  30, 80, 180, 255, 120, 120, 120, 99, 200, 150, 110, 0
]);
const alpha = data => data.filter((_, i) => i % 4 === 3);
function render(apply, source = pixels) {
  const result = source.slice();
  const canvas = { width: 3, height: source.length / 12 };
  apply({ canvas, getImageData: () => ({ ...canvas, data: source.slice() }), putImageData: image => result.set(image.data) });
  return result;
}

test('every preset respects intensity, preserves alpha and produces a repeatable image', () => {
  for (const [style] of filters) {
    const preset = level => render(ctx => effects.applyEffects(ctx, style, level));
    assert.deepEqual(preset(0), pixels);
    const full = preset(100);
    assert.deepEqual(full, preset(100));
    assert.deepEqual(alpha(full), alpha(pixels));
    if (style === 'original') {
      assert.deepEqual(full, pixels);
    } else {
      assert.notDeepEqual(full, pixels, style);
      const half = preset(50);
      assert.notDeepEqual(half, full, style);
      assert.notDeepEqual(half, pixels, style);
      assert.ok(half.every((v, i) => v >= Math.min(full[i], pixels[i]) && v <= Math.max(full[i], pixels[i])), style);
    }
  }
});

test('manual adjustments still work with the filter intensity at zero', () => {
  const adjust = values => render(ctx => effects.applyEffects(ctx, 'comic', 0, { ...effects.ZERO_ADJUSTMENTS, ...values }));
  const mono = adjust({ saturation: -100 });
  for (let i = 0; i < mono.length; i += 4) assert.ok(mono[i] === mono[i + 1] && mono[i + 1] === mono[i + 2]);
  const warm = adjust({ warmth: 80, grain: 10 });
  assert.ok(warm[0] > pixels[0] && warm[2] < pixels[2]);
  assert.deepEqual(warm, adjust({ warmth: 80, grain: 10 }));
  assert.deepEqual(alpha(warm), alpha(pixels));
});

test('retouching targets warm tones, while glow also reaches the background', () => {
  const retouch = values => render(ctx => beauty.applyBeauty(ctx, { ...clean.beauty, ...values }));
  assert.deepEqual(retouch({}), pixels);
  const mid = retouch({ whiten: 50 });
  assert.ok(pixels[0] < mid[0] && mid[0] < retouch({ whiten: 100 })[0]);
  const blush = retouch({ blush: 100 });
  assert.ok(blush[0] > pixels[0] && blush[1] < pixels[1]);
  const smooth = render(ctx => beauty.applyBeauty(ctx, { ...clean.beauty, smooth: 100 }), pixels.slice(0, 12));
  assert.ok(Math.abs(smooth[4] - smooth[0]) < pixels[4] - pixels[0]);
  const skin = retouch({ blush: 75, smooth: 80 });
  assert.notDeepEqual(skin.slice(0, 12), pixels.slice(0, 12));
  assert.deepEqual(skin.slice(12), pixels.slice(12));
  const glow = retouch({ glow: 100 });
  assert.notDeepEqual(glow.slice(12, 20), pixels.slice(12, 20));
  assert.deepEqual(glow.slice(20), pixels.slice(20));
  assert.deepEqual(alpha(glow), alpha(pixels));
  assert.deepEqual(glow, retouch({ glow: 100 }));
});

test('a tap leaves a stamp and a drag fills gaps consistently at export resolution', () => {
  const { drawStroke, defaultPen } = load('ink');
  function positions(width, points) {
    const output = [];
    const ctx = {
      canvas: { width, height: width / 2 },
      save() {}, restore() {}, rotate() {}, scale() {}, fill() {},
      translate(x, y) { output.push([x / width, y / width]); }
    };
    drawStroke(ctx, { ...defaultPen, points });
    return output;
  }
  const start = { x: 0.25, y: 0.5 };
  assert.deepEqual(positions(480, [start]), [[0.25, 0.25]]);
  const path = [start, { x: 0.75, y: 0.5 }];
  const preview = positions(480, path);
  assert.ok(preview.length > 2);
  assert.deepEqual(positions(1920, path), preview);
});
