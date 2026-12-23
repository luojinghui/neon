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
const warp = load('warp');
const makeup = load('makeup', { './warp': warp });
const { getFrame, photoCanvas, placement, clean, ratios, filters } = load('image', { './effects': effects, './beauty': beauty, './makeup': makeup, './warp': warp }, {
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

test('lipstick recolours only the masked lips and keeps their shading', () => {
  const lips = new Uint8ClampedArray([150, 90, 90, 255, 190, 120, 120, 255, 150, 90, 90, 255]);
  const mask = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 0]);
  for (const [color, name] of makeup.shades) {
    const painted = lips.slice();
    makeup.tint(painted, mask, color, 0.9);
    assert.deepEqual(painted.slice(8), lips.slice(8), name);
    assert.ok(painted[0] - painted[1] > lips[0] - lips[1], name);
    assert.ok(painted[4] > painted[0], name);
    assert.deepEqual(alpha(painted), alpha(lips));
    const light = lips.slice();
    makeup.tint(light, mask, color, 0.3);
    assert.ok(Math.abs(light[1] - lips[1]) < Math.abs(painted[1] - lips[1]), name);
  }
});

// A white face on black: 100 px between the cheeks, eyes at y 60, chin at y 140.
function slimmed(amount, turn = p => p) {
  const size = 200;
  const face = Array.from({ length: 478 }, () => turn({ x: 100, y: 100 }));
  for (const [i, x, y] of [[168, 100, 60], [152, 100, 140], [58, 50, 100], [288, 150, 100]]) face[i] = turn({ x, y });
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = turn({ x, y });
    if (x < 50 || x > 150) data.fill(0, (p.y * size + p.x) * 4, (p.y * size + p.x) * 4 + 3);
  }
  const before = data.slice();
  makeup.slimFace({
    canvas: { width: size, height: size },
    getImageData(x, y, w, h) {
      const part = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) part.set(data.subarray(((y + row) * size + x) * 4, ((y + row) * size + x + w) * 4), row * w * 4);
      return { data: part, width: w, height: h };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) data.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), ((y + row) * size + x) * 4);
    }
  }, face, amount);
  const at = (x, y) => { const p = turn({ x, y }); return data[(p.y * size + p.x) * 4]; };
  const width = y => Array.from({ length: size }, (_, x) => at(x, y)).filter(v => v > 127).length;
  return { data, before, width, at };
}

test('face slimming narrows both cheeks evenly and leaves the eyes and background alone', () => {
  assert.deepEqual(slimmed(0).data, slimmed(0).before);
  const half = slimmed(0.5);
  const full = slimmed(1);
  assert.ok(full.width(104) < half.width(104) && half.width(104) < 101);
  assert.ok(full.width(104) > 78, 'the strongest setting stays believable');
  assert.equal(full.width(60), 101);
  assert.equal(full.width(195), 101);
  for (let x = 1; x < 200; x++) assert.ok(Math.abs(full.at(x, 104) - full.at(200 - x, 104)) <= 1);
  const sideways = slimmed(1, p => ({ x: 199 - p.y, y: p.x }));
  assert.equal(sideways.width(104), full.width(104));
});

// Pixels encode their own position, so a warped canvas reveals where each one came from.
function nudged(nudges, crop = clean.crop, [width, height] = [200, 200], source = { width: 200, height: 200 }) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([x, y], (y * width + x) * 4);
  const before = data.slice();
  const place = placement(source, crop, width, height);
  const field = warp.buildField(nudges, source.width / source.height);
  if (field) warp.warpPhoto({
    canvas: { width, height },
    getImageData(x, y, w, h) {
      const part = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) part.set(data.subarray(((y + row) * width + x) * 4, ((y + row) * width + x + w) * 4), row * w * 4);
      return { data: part, width: w, height: h };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) data.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4), ((y + row) * width + x) * 4);
    }
  }, field, place);
  return { data, before, place, at: (x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 2)] };
}

test('dragging carries the photo with the finger and never touches pixels outside the brush', () => {
  const drag = { size: 10, points: [{ x: 0.4, y: 0.5 }, { x: 0.45, y: 0.5 }] };
  const { data, before, at } = nudged([drag]);
  assert.ok(at(90, 100)[0] < 87 && at(90, 100)[0] >= 82, 'content under the finger trails it');
  assert.ok(Math.abs(at(90, 100)[1] - 100) <= 1);
  for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++)
    if (y < 78 || y > 122 || x < 60 || x > 112) assert.equal(data[(y * 200 + x) * 4], before[(y * 200 + x) * 4]);
  for (let x = 1; x < 200; x++) assert.ok(at(x, 100)[0] >= at(x - 1, 100)[0], 'the photo never folds');
  assert.equal(warp.buildField([{ size: 10, points: [{ x: 0.4, y: 0.5 }] }], 1), null, 'a tap changes nothing');
});

test('many fast drags stay fold-free and an opposite drag brings the photo back', () => {
  const there = { size: 8, points: [{ x: 0.3, y: 0.5 }, { x: 0.6, y: 0.5 }] };
  const wild = nudged([there, there, there]);
  for (let x = 1; x < 200; x++) assert.ok(wild.at(x, 100)[0] >= wild.at(x - 1, 100)[0]);
  const small = { size: 15, points: [{ x: 0.5, y: 0.5 }, { x: 0.52, y: 0.5 }] };
  const back = nudged([small, { ...small, points: [...small.points].reverse() }]);
  for (let x = 0; x < 200; x++) assert.ok(Math.abs(back.at(x, 100)[0] - x) <= 1);
});

test('a drag stays on the same part of the photo after cropping, rotating and mirroring', () => {
  const source = { width: 200, height: 100 };
  const crop = { ...clean.crop, angle: 90, mirror: true, zoom: 150, x: 0.1, y: -0.1 };
  const place = placement(source, crop, 100, 200);
  for (const p of [{ x: 0.2, y: 0.7 }, { x: 0.9, y: 0.1 }]) {
    const back = warp.toPhoto(warp.toCanvas(p, place), place);
    assert.ok(Math.hypot(back.x - p.x, back.y - p.y) < 1e-9);
  }
  const tip = warp.toCanvas({ x: 0.55, y: 0.5 }, place);
  const start = warp.toCanvas({ x: 0.5, y: 0.5 }, place);
  const { at } = nudged([{ size: 12, points: [{ x: 0.5, y: 0.5 }, { x: 0.55, y: 0.5 }] }], crop, [100, 200], source);
  const [x, y] = [Math.round(tip.x), Math.round(tip.y)];
  const [fx, fy] = at(x, y);
  assert.ok(Math.abs(fx - x) <= 1);
  assert.ok((y - fy) / (tip.y - start.y) > 0.35 && (y - fy) / (tip.y - start.y) <= 0.9);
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
