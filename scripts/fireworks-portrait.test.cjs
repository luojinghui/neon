const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const filename = require.resolve('../src/app/games/fireworks/particles.ts');
const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
});

test('formed portrait stays pixel-stable through dropped frames, replay and cold seeks', () => {
  // Capture the real particle raster before canvas glow compositing. Copy the
  // bytes because subsequent calls reuse the same ImageData backing store.
  let uploads = 0;
  function surface() {
    return {
      canvas: {},
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData({ data }) {
        uploads++;
        this.canvas.pixels = Buffer.from(data);
      },
      clearRect() {},
      drawImage() {},
      save() {},
      restore() {}
    };
  }
  const api = {};
  runInNewContext(outputText, { exports: api, require: () => ({ surface }), Math }, { filename });
  const paint = api.createPortraitPainter();
  // Pixels at different depths and phases, including hair, clothing and eyes.
  const points = Float32Array.of(
    -0.31, -0.28, 0.73, 0.042, 0,
    -0.07, -0.16, 0.94, 0.205, 1,
    0.08, -0.16, 0.78, 0.954, 1,
    0.17, 0.37, 0.43, 0.923, 0
  );
  function frame(time, painter = paint, color = '#ffc270', source = points) {
    let result;
    const ctx = {
      globalAlpha: 1,
      drawImage(canvas, ...rect) {
        result = { pixels: canvas.pixels, rect, alpha: this.globalAlpha };
      }
    };
    painter(ctx, source, time, 380, color);
    return result;
  }
  const first = frame(1.5);
  assert.ok(first.pixels.some(Boolean), 'portrait must be visible');
  function samePose(current) {
    assert.ok(current.pixels.equals(first.pixels), 'settled particle pixels changed');
    assert.deepEqual(current.rect, first.rect);
    assert.equal(current.alpha, first.alpha);
  }
  for (const t of [1.517, 1.9, 2.54, 3.3]) samePose(frame(t));
  assert.equal(uploads, 1, 'the settled texture should be reused');
  samePose(frame(3.2, api.createPortraitPainter()));
  assert.ok(!frame(0.7).pixels.equals(first.pixels), 'sparks must travel on arrival');
  assert.ok(!frame(4.1).pixels.equals(first.pixels), 'sparks must disperse on release');
  samePose(frame(2.2));
  assert.ok(!frame(2.2, paint, '#71ceff').pixels.equals(first.pixels));
  samePose(frame(2.2));
  assert.ok(!frame(2.2, paint, '#ffc270', points.subarray(0, 10)).pixels.equals(first.pixels));
  assert.equal(frame(5.2), undefined);
});
