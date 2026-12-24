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

const score = load('stage/score', { '../../../../lib/fireworksText': text, './tints': load('stage/tints') });
const timeline = load('show', { '../../../lib/fireworksText': text, './stage/score': score });
// Works shared before the second score carry no version. These tests guard them.
const { version: _version, light: _light, match: _match, ...original } = timeline.initial;
test('short previews use the snapped photo and text times, including the optional voice lead-in', () => {
  const show = { text: '生日快乐', color: '#ffccaa', outlines: [[[0, 0]], [[0.1, 0.2]]], beats: [8.9, 21.9, 46.1], voice: true };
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
  const beats = Array.from({ length: 120 }, (_, i) => i);
  assert.deepEqual(detect(silent, signal), beats);
  assert.deepEqual(detect(signal, signal.map((x) => -x)), beats);
  assert.deepEqual(detect(silent, silent), []);
});

const band = load('stage/band');
const sound = load('sound', { './show': timeline, './stage/band': band });
test('the new soundtrack leaves the wish silent and reserves the string swell for the last salvo', () => {
  for (const duration of timeline.showLengths) {
    for (const ending of ['butterfly', 'none']) {
      for (const count of [1, 12]) {
        const show = { ...timeline.initial, duration, ending, sequence: Array(count).fill('✨') };
        const plan = timeline.sequenceFor(show);
        assert.equal(sound.arrange(show, plan).length, 0);
        const { stage } = plan;
        const intro = band.musicWindow(stage, duration, 0);
        assert.equal(intro.end, stage.wish);
        assert.ok(intro.end * intro.rate < 102);
        const close = band.musicWindow(stage, duration, stage.wish);
        assert.ok(close.start >= stage.wish && close.start < stage.blast);
        assert.ok(close.from >= 102);
        assert.ok(Math.abs(close.from + duration - close.start - 120) < 2);
        assert.deepEqual(band.musicWindow(stage, duration, stage.over), close);
      }
    }
  }
});

test('a late soundtrack follows the current playhead and never overlaps a seek, local song or pause', async () => {
  const audio = new sound.Sound();
  const plan = timeline.sequenceFor(timeline.initial);
  const starts = [];
  const noop = () => {};
  audio.context = {
    currentTime: 0,
    createGain: () => ({ gain: { setValueAtTime: noop, linearRampToValueAtTime: noop }, connect: noop }),
    createBufferSource: () => ({
      playbackRate: {}, connect: gain => gain, stop: noop,
      start(at, offset) { starts.push([this.buffer, this.loop, at, offset]); }
    })
  };
  const studio = { duration: 120 }, local = { duration: 5 };
  let decode;
  audio.samples.set('starlight', new Promise(resolve => { decode = resolve; }));
  const stale = audio.track(undefined, 0, plan);
  const current = audio.track(undefined, 8, plan);
  audio.context.currentTime = 0.5;
  decode(studio);
  await Promise.all([stale, current]);
  assert.deepEqual(starts.splice(0), [[studio, false, 0.5, 8.5]]);
  const queued = audio.track(undefined, 10, plan);
  await audio.track(local, 13, plan);
  await queued;
  assert.deepEqual(starts.splice(0), [[local, true, 0.5, 3]]);
  const paused = audio.track(undefined, 15, plan);
  await audio.track();
  await paused;
  assert.equal(starts.length, 0);
  await audio.track(undefined, -0.75, plan);
  assert.deepEqual(starts, [[studio, false, 1.25, 0]]);
});

test('the score follows all four show lengths, the shared rhythm and the closing shell', () => {
  const sequence = ['遇见', 0, '你', 1, '以后', 2, '每个', 3, '夜晚', 4, '✨', 5];
  const outlines = Array(6).fill('p1:AAAA');
  for (const duration of [30, 60, 90, 120]) {
    for (const ending of ['butterfly', 'none']) {
      const show = { ...original, sequence, outlines, duration, ending, beats: [0.91] };
      const plan = timeline.sequenceFor(show);
      const notes = sound.arrange(show, plan);
      assert.equal(notes[1].at, 0.91);
      assert.ok(notes.every(({ at }, i) => at >= 0 && at < duration && (!i || at > notes[i - 1].at)));
      assert.ok(notes.every(({ at }, i) => !i || at - notes[i - 1].at < 2.3));
      assert.ok(notes.at(-1).at > duration - 3);
      const cadence = plan.finale?.at ?? duration - 4.2;
      assert.deepEqual(Array.from(notes.find(n => n.at === cadence).pitches), [50, 57, 64, 66]);
    }
  }
  const legacy = { text: '旧版', color: '#ffccaa', outlines: [], beats: [1.45, 1.67] };
  const notes = sound.arrange(legacy, timeline.sequenceFor(legacy));
  assert.deepEqual(Array.from(notes[0].pitches), [50, 57, 64]);
  assert.equal(notes[0].at, 1.45);
  assert.ok(notes[1].at > 2);
});

test('silent editor stills, seeks, capture and replay use the current show duration', () => {
  let now = 0, frame, schedule, rendered;
  const progress = [], notes = [], tracks = [];
  const audio = {
    context: { get currentTime() { return now; }, state: 'running' },
    preload() {}, effect() {}, finishMusic() {}, dispose() {}, hushMusic() {}, heartbeat() {},
    track: (...args) => tracks.push(args),
    note: (note, when, duration) => notes.push({ note, when, duration })
  };
  const scene = { render: (_, time) => { rendered = time; }, setRecording() {}, dispose() {} };
  const { player } = load('player', {
    './show': timeline, './sound': sound, './renderer': { createScene: () => scene },
    './stage/score': score, './stage/live': { noWish: { held: 0, charge: 0, open: false } }
  }, {
    performance: { now: () => now * 1000 },
    window: { setInterval(fn) { schedule = fn; }, clearInterval() { schedule = null; } },
    requestAnimationFrame(fn) { frame = fn; }, cancelAnimationFrame() {}
  });
  const engine = player({}, audio, t => progress.push(t));
  const advance = seconds => { now += seconds; schedule?.(); frame(); };
  for (const duration of [30, 60, 90, 120]) {
    const show = { ...original, sequence: ['✨'], duration, ending: 'heart' };
    engine.set(show, false);
    const count = progress.length;
    engine.still(8);
    advance(0.4);
    assert.equal(rendered, 8);
    assert.equal(progress.length, count);
    engine.play(0);
    advance(0.2);
    assert.equal(notes.at(-1).duration, duration);
    assert.equal(notes.at(-1).note.at, 0.26);
    engine.toggle();
    const paused = progress.at(-1);
    advance(1);
    assert.equal(progress.at(-1), paused);
    engine.toggle();
    const song = {};
    engine.seek(duration - 0.5, song);
    const [buffer, offset, plan] = tracks.at(-1);
    assert.equal(buffer, song);
    assert.equal(offset, duration - 0.5);
    assert.equal(plan.duration, duration);
    const restore = engine.capture(false, song);
    assert.equal(rendered, 0);
    advance(duration + 0.1);
    assert.equal(progress.at(-1), duration);
    assert.ok(restore());
    assert.ok(Math.abs(progress.at(-1) - (duration - 0.5)) < 0.001);
    engine.toggle();
    advance(0.6);
    assert.equal(progress.at(-1), duration);
    engine.stop();
  }
  engine.dispose();
});

test('the show waits at the wish, moves on once and never keeps a recording or a silent viewer waiting', () => {
  let now = 0, frame, rendered, wish;
  const told = [], shared = [];
  const silent = () => {};
  const audio = {
    context: { get currentTime() { return now; }, state: 'running' },
    preload: silent, effect: silent, finishMusic: silent, dispose: silent, track: silent, note: silent, hushMusic: silent, heartbeat: silent
  };
  const scene = { render: (_, time, _clock, _soft, _paused, state) => { rendered = time; wish = state; }, setRecording: silent, dispose: silent };
  const { player } = load('player', {
    './show': timeline, './sound': sound, './renderer': { createScene: () => scene },
    './stage/score': score, './stage/live': { noWish: { held: 0, charge: 0, open: false } }
  }, {
    performance: { now: () => now * 1000 }, navigator: {},
    window: { setInterval: () => 1, clearInterval: silent },
    requestAnimationFrame(fn) { frame = fn; }, cancelAnimationFrame: silent
  });
  const show = { ...timeline.initial, duration: 60, ending: 'heart' };
  const at = timeline.sequenceFor(show).stage.wish;
  const advance = (seconds) => { for (let i = 0; i < Math.round(seconds * 50); i++) { now += 0.02; frame(); } };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.12, a + ' / ' + b);
  const start = (hooks = {}) => {
    const engine = player({}, audio, silent, { wish: (state) => told.push(state), ...hooks });
    engine.set(show, false);
    told.length = 0;
    engine.play(at - 0.5);
    advance(0.4);
    assert.equal(engine.press(), false, 'nothing to hold yet');
    advance(2);
    near(rendered, at);
    return engine;
  };

  let engine = start();
  // 太早松手会退回去，可以重新来。
  assert.ok(engine.press());
  advance(0.2);
  engine.release();
  advance(3);
  near(rendered, at);
  assert.equal(told.at(-1), 'short');
  assert.ok(engine.press());
  advance(1.8);
  assert.equal(told.at(-1), 'full');
  assert.equal(wish.charge, 1);
  engine.release();
  advance(1);
  near(rendered, at + 1);
  assert.equal(engine.press(), false);
  engine.release();
  advance(1);
  near(rendered, at + 2);
  // 拖回许愿点之前可以再许一次，拖过去则直接继续。
  engine.seek(at - 0.2);
  advance(1);
  near(rendered, at);
  engine.seek(at + 5);
  advance(1);
  near(rendered, at + 6);

  // 一直没有动作时自己完成；暂停期间不计时。
  engine = start();
  engine.toggle();
  advance(20);
  near(rendered, at);
  engine.toggle();
  advance(6);
  near(rendered, at);
  advance(3.5);
  assert.equal(told.at(-1), null);
  assert.ok(rendered > at);

  // 录制和分段预览不等人。
  engine = start();
  engine.capture(false);
  engine.seek(at - 0.2);
  advance(3.5);
  assert.ok(rendered > at + 0.5, String(rendered));

  // 双人：松手后等服务器确认；断线时不会一直停住。
  engine = start({ send: () => shared.push(1) > 0 });
  engine.press();
  advance(1.8);
  engine.release();
  engine.release();
  advance(0.4);
  near(rendered, at);
  assert.equal(shared.length, 1);
  engine.grant(at + 0.2);
  advance(1);
  near(rendered, at + 1.2);
  engine.grant(at + 9);
  advance(0.1);
  near(rendered, at + 1.3);
  engine = start({ send: () => shared.push(1) > 0 });
  engine.press();
  advance(1.8);
  engine.release();
  advance(3.5);
  assert.ok(rendered > at + 0.5);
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

test('cue windows, gallery references and clip jumps agree on short and sparse shows', () => {
  const order = ['✨', 4, '春'.repeat(24), 2, 0, '🧑🏽‍🚀', 3, '夏', '秋', 5, 1, '冬'];
  for (const duration of timeline.showLengths) {
    for (const ending of Object.keys(timeline.endings)) {
      for (let count = 0; count <= 12; count++) {
        const sequence = order.slice(0, count);
        const show = {
          ...original, duration, ending, sequence,
          outlines: Array(6).fill('p1:AAAA'),
          beats: Array.from({ length: duration * 2 }, (_, i) => 0.17 + i * 0.5)
        };
        const { track, slots, finale } = timeline.sequenceFor(show);
        assert.equal(slots.length, count);
        assert.equal(finale?.end ?? null, ending === 'none' ? null : duration);
        assert.equal(timeline.clipRange(show, 'end')?.start, finale?.start);
        assert.ok(track.every((s,i) => s.at >= 0 && s.at < duration && (!i || s.at >= track[i-1].at)));
        for (const s of slots) {
          const item = sequence[s.index];
          const shell = track.find(r => r.index === s.index);
          assert.equal(shell.at,s.at);
          assert.equal(shell.formation,typeof item === 'number'?'image':'text');
          assert.equal(shell.photo,typeof item==='number'?item:undefined);
          assert.ok(0 <= s.start && s.start < s.at && s.at+s.fly < s.still && s.still < s.fall && s.fall < s.end);
          assert.ok(s.end <= (slots[s.index+1]?.at ?? finale?.at ?? duration));
          assert.ok(s.fall - s.at - s.fly > 0.96);
          const phase = timeline.waveAge(s,s.still);
          assert.ok(s.photo?phase >= 1.5 && phase <= 3.3:phase >= 1.14 && phase <= 5.36);
          const clip = timeline.clipRange(show, typeof item === 'number'? item : { index:s.index });
          assert.equal(clip.start,s.start);
          assert.equal(clip.end,s.end);
        }
      }
    }
  }
});
