const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');
const text = require('../src/lib/fireworksText');

function load(name, imports = {}, globals = {}) {
  const file = require.resolve('../src/app/games/fireworks/' + name + '.ts');
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: (key) => imports[key], ...globals }, { filename: file });
  return exports;
}

const { edges, needsPortrait } = load('outline');
function image(pixel, width = 120, height = 120) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(pixel(i % width, Math.floor(i / width)), i * 4);
  return { canvas: { width, height }, getImageData: () => ({ data, width, height }) };
}

test('transparent contours keep holes, fine strokes and disconnected shapes with the original aspect ratio', () => {
  const input = image((x, y) => {
    const radius = Math.hypot(x - 32, y - 30);
    const stroke = x > 70 && x < 114 && y === x - 62;
    return [0, 0, 0, stroke || (radius > 10 && radius < 24) ? 255 : 0];
  }, 120, 60);
  assert.equal(needsPortrait(input), false);
  const result = edges(input, 55);
  assert.ok(result.some(([x, y]) => Math.hypot(x * 120 - 32, y * 120 - 60) < 12));
  assert.ok(result.some(([x, y]) => Math.hypot(x * 120 - 32, y * 120 - 60) > 22 && x < 0.5));
  assert.ok(result.some(([x]) => x > 0.9));
  assert.ok(result.every(([x, y]) => x >= 0 && x <= 1 && y >= 0.25 && y <= 0.75));
});

test('automatic cutout ignores internal textures, lines reveal them, and a flat image gives actionable feedback', () => {
  const input = image((x, y) => {
    const tone = x < 20 || y < 20 || x >= 100 || y >= 100 ? 250 : x % 10 < 5 ? 235 : 40;
    return [tone, tone, tone, 255];
  });
  assert.equal(needsPortrait(input), false);
  const central = ([x, y]) => x > 0.3 && x < 0.7 && y > 0.3 && y < 0.7;
  assert.ok(!edges(input, 55).some(central));
  assert.ok(edges(input, 55, 'lines').some(central));
  assert.throws(() => edges(image(() => [127, 127, 127, 255]), 100), /换图/);
});

test('the portrait mask takes priority and the shared snapshot never exceeds its point budget', () => {
  const input = image((x) => [x % 4 < 2 ? 0 : 255, 0, 0, 255], 240, 240);
  assert.equal(needsPortrait(input), true);
  const mask = Uint8Array.from({ length: 240 * 240 }, (_, i) => Number(i % 240 < 120));
  const result = edges(input, 100, 'auto', mask);
  assert.ok(result.length > 100 && result.length <= 1400);
  assert.ok(result.every(([x]) => x < 0.5));
  assert.equal(edges(input, 100, 'lines').length, 1400);
});

test('mobile greetings prefer a pause, preserve combined emoji and avoid a one-character last line', () => {
  const rows = [];
  const surface = () => ({
    canvas: {},
    measureText: (s) => ({ width: text.characters(s).length * 60 }),
    fillText: (s) => rows.push(s),
    getImageData: () => ({ data: new Uint8ClampedArray(0) })
  });
  const { lettering } = load('media', {
    './landscape': { surface }, './outline': { edges }, './rhythm': {}, '@/lib/fireworksText': text
  }, { document: { body: {} }, getComputedStyle: () => ({ fontFamily: 'sans-serif' }) });
  lettering('小满，月亮分你一半', true);
  assert.deepEqual(rows.splice(0), ['小满，', '月亮分你一半']);
  const family = '👨‍👩‍👧‍👦';
  lettering(family.repeat(9), true);
  assert.equal(rows.join(''), family.repeat(9));
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => text.characters(row).length >= 2));
});

const timeline = load('show');
test('short previews use the snapped photo and text times, including the optional voice lead-in', () => {
  const show = { ...timeline.initial, outlines: [[[0, 0]], [[0.1, 0.2]]], beats: [8.9, 21.9, 46.1], voice: true };
  assert.equal(timeline.clipRange(show, 1).start, 21.9 - 1);
  assert.equal(timeline.clipRange(show, 'text').start, 46.1 - 2.8);
  assert.equal(timeline.clipRange(show, 2), undefined);
  assert.equal(timeline.clipRange({ ...show, text: ' ' }, 'text'), undefined);
  assert.equal(new Set(timeline.presets.map((p) => timeline.score({ ...show, ...p })[0].style)).size, 3);
});

test('right-only and phase-inverted stereo preserve transients and repeat to the show boundary', () => {
  const { analyse } = load('rhythm', { './show': timeline });
  const rate = 48000;
  const signal = new Float32Array(6 * rate);
  const silent = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i += rate) signal.fill(0.25, i, i + 1200);
  const detect = (left, right) => Array.from(analyse({
    sampleRate: rate, numberOfChannels: 2, duration: 6, length: signal.length,
    getChannelData: (channel) => channel ? right : left
  }));
  const beats = Array.from({ length: 60 }, (_, i) => i);
  assert.deepEqual(detect(silent, signal), beats);
  assert.deepEqual(detect(signal, signal.map((x) => -x)), beats);
  assert.deepEqual(detect(silent, silent), []);
});

test('recording retries unsupported MP4 at startup and stops only the canvas and cloned mix tracks', async () => {
  const attempts = [];
  const track = () => ({ stopped: false, stop() { this.stopped = true; } });
  const original = track(), clone = track(), video = track();
  original.clone = () => clone;
  class Canvas {
    captureStream(fps) {
      assert.equal(fps, 30);
      return {
        getVideoTracks: () => [video],
        addTrack: (added) => assert.equal(added, clone)
      };
    }
  }
  class Encoder {
    static isTypeSupported(type) {
      return type === 'video/mp4' || type === 'video/webm';
    }
    constructor(_stream, { mimeType }) {
      this.mimeType = mimeType;
      attempts.push(mimeType);
    }
    start() {
      this.state = 'recording';
      if (this.mimeType === 'video/mp4') queueMicrotask(() => this.onerror());
    }
    stop() {
      this.state = 'inactive';
      if (this.mimeType === 'video/webm') {
        this.ondataavailable({ data: new Blob(['frames'], { type: this.mimeType }) });
        this.onstop();
      }
    }
  }
  const { SkyRecorder } = load('recording', {}, {
    window: { HTMLCanvasElement: Canvas, MediaRecorder: Encoder, File, clearTimeout, setTimeout },
    MediaRecorder: Encoder, Blob, File, performance
  });
  const recorder = new SkyRecorder(new Canvas(), { getAudioTracks: () => [original] });
  const pending = recorder.start();
  assert.throws(() => recorder.start(), /结束录制/);
  await Promise.resolve();
  recorder.stop();
  recorder.stop();
  const result = await pending;
  assert.deepEqual(attempts, ['video/mp4', 'video/webm']);
  assert.equal(result.withAudio, true);
  assert.equal(result.file.type, 'video/webm');
  assert.equal(await result.file.text(), 'frames');
  assert.ok(video.stopped && clone.stopped && !original.stopped);
});
