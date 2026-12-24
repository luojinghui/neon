const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const jsqr = require('jsqr').default ?? require('jsqr');
const shared = require('../src/lib/fireworksCard');

const root = path.join(__dirname, '../src');
const loaded = new Map();
function load(file, edit = (code) => code) {
  if (!loaded.has(file)) {
    const { outputText } = ts.transpileModule(edit(readFileSync(file + '.ts', 'utf8')), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true }
    });
    const entry = { exports: {} };
    loaded.set(file, entry);
    new Function('module', 'exports', 'require', outputText)(entry, entry.exports, (key) => {
      if (key.startsWith('@/lib/')) return require(path.join(root, key.slice(2)));
      if (!key.startsWith('.')) return require(key);
      const next = path.resolve(path.dirname(file), key);
      return next.includes(path.join('src', 'lib')) ? require(next) : load(next);
    });
  }
  return loaded.get(file).exports;
}
const folder = path.join(root, 'app/games/fireworks/');
const timeline = load(folder + 'show');
const { endingAge, pairedTime, wrapText } = load(folder + 'stage/score');
const { castShow, mainColor, motifs, cardTints } = load(folder + 'stage/match');
const { codeModules, inkFor, quiet } = load(folder + 'code');
const { palettes } = load(folder + 'card/palettes');

const card = (gift = 'kitten', palette = 'strawberry', to = '小婷') => ({ look: { gift, palette }, to });
const words = ['遇见你以后', 0, '所有平凡的夜晚', 1, '都亮了起来 ✨', 2];
const works = [];
for (const duration of timeline.showLengths)
  for (const ending of Object.keys(timeline.endings))
    for (let count = 0; count <= 12; count++)
      works.push({ ...timeline.initial, duration, ending, outlines: Array(3).fill('p1:AAAA'), sequence: Array.from({ length: count }, (_, i) => words[i % 6]) });

test('works without a version keep the original score, with or without a card', () => {
  for (const work of works) {
    const { version, light, match, ...original } = work;
    const plan = timeline.sequenceFor(original);
    assert.equal(plan.stage, undefined);
    assert.ok(plan.track.every((s) => s.kind === undefined && s.rise === undefined));
    assert.equal(castShow(original, card()), original);
    if (plan.finale) assert.ok(Math.abs(timeline.finaleAge(original, plan.finale, plan.finale.end) - 7.8) < 1e-9);
  }
  assert.equal(timeline.clipRange({ ...works[0], version: undefined }, 'wish'), undefined);
});

test('the second score keeps every item, waits once for a wish and gives the ending its own time', () => {
  for (const work of works) {
    const plan = timeline.sequenceFor(castShow(work, card()));
    const { slots, track, finale, stage, duration } = plan;
    const label = [duration, work.ending, slots.length].join(' ');
    assert.equal(slots.length, work.sequence.length, label);
    for (const [i, s] of slots.entries()) {
      assert.ok(0 <= s.start && s.start < s.at && s.at + s.fly < s.still && s.still < s.fall && s.fall < s.end, label);
      assert.ok(s.end <= (slots[i + 1]?.at ?? stage.build), label);
      assert.equal(track.find((r) => r.index === s.index).formation, s.photo ? 'image' : 'text');
    }
    assert.ok(track.every((s, i) => s.at >= 0 && s.at < duration && (!i || s.at >= track[i - 1].at)), label);
    if (stage.name) assert.ok(stage.name.at + stage.name.hold < stage.build + 1 && stage.name.at > (slots.at(-1)?.end ?? 0), label);
    assert.ok(stage.build < stage.wish && stage.wish < stage.blast && stage.blast < stage.over && stage.over < duration, label);
    // 许愿前后天空是空的，齐放不会提前开始。
    assert.ok(!track.some((s) => s.at > stage.wish - 0.4 && s.at < stage.blast), label);
    assert.equal(!!finale, work.ending !== 'none');
    if (finale) {
      assert.equal(finale.end, duration);
      assert.equal(finale.style, work.ending);
      assert.equal(finale.sign, '与你 · 岁岁年年');
      assert.ok(stage.over < finale.at && finale.end - finale.at >= 4.8, label);
      assert.ok(!track.some((s) => s.kind && s.at > stage.over + 0.5), label);
    }
    const range = timeline.clipRange(work, 'wish');
    assert.ok(range.start < range.end);
  }
});

test('the closing words stay formed for a while and the ending always plays out', () => {
  for (const total of [4.9, 6, 7.8, 9.2]) {
    const finale = { at: 50, end: 50 + total };
    let previous = -1, held = 0;
    for (let t = 0; t <= total + 1e-9; t += 0.05) {
      const age = endingAge(finale, 50 + t);
      assert.ok(age >= previous);
      if (age > 3.05 && age < 6.6) held += 0.05;
      previous = age;
    }
    assert.ok(Math.abs(endingAge(finale, finale.end) - 7.8) < 1e-6);
    if (total === 9.2) assert.ok(held > 4.5, String(held));
  }
});

test('the middle is a little lighter while the opening, the name and the salvo stay as they are', () => {
  loaded.delete(folder + 'show');
  loaded.delete(folder + 'stage/score');
  load(folder + 'stage/score', (code) => {
    assert.match(code, /const SPARE = 8;/);
    return code.replace('const SPARE = 8;', 'const SPARE = 1e9;');
  });
  const dense = load(folder + 'show');
  for (const duration of [60, 90, 120]) for (const count of [3, 6, 12]) {
    const work = castShow({ ...timeline.initial, duration, outlines: Array(3).fill('p1:AAAA'), sequence: Array.from({ length: count }, (_, i) => words[i % 6]) }, card());
    const [before, after] = [dense, timeline].map((m) => m.sequenceFor(work));
    const split = ({ track, stage, slots }) => {
      const kinds = track.filter((s) => s.kind), name = ({ at }) => stage.name && at >= stage.name.at && at <= stage.name.at + 3.5;
      const middle = kinds.filter((s) => s.at >= slots[0].at && s.at < stage.wish && !name(s));
      return { middle: middle.length, rest: kinds.filter((s) => !middle.includes(s)).map(({ at, kind, x }) => [at, kind, x].join()) };
    };
    const [a, b] = [split(before), split(after)];
    const cut = 1 - b.middle / a.middle;
    assert.ok(cut >= 0.1 && cut <= 0.15, `${duration}s ${count} 段 ${a.middle} → ${b.middle}`);
    assert.deepEqual(b.rest, a.rest);
    // 一发散去到下一发升空之间，天空空着的时间不超过两秒。
    let dark = 0, lit = 0;
    for (const s of after.track.filter((s) => s.at < after.stage.wish)) {
      dark = Math.max(dark, s.at - (s.rise ?? 0.9) - lit);
      lit = Math.max(lit, s.index === undefined ? s.at + 1.8 : after.slots[s.index].end);
    }
    assert.ok(dark < 2, `${duration}s ${count} 段 ${dark}`);
  }
});

test('every gift has a figure of its own that opens the middle and returns in the salvo', () => {
  assert.deepEqual(Object.keys(motifs).sort(), [...shared.parts.gift].sort());
  assert.equal(new Set(Object.values(motifs)).size, shared.parts.gift.length);
  for (const gift of shared.parts.gift) for (const duration of timeline.showLengths) {
    const { track, stage } = timeline.sequenceFor(castShow({ ...timeline.initial, duration }, card(gift)));
    const seen = track.filter((s) => s.kind === motifs[gift] && s.size > 1).map((s) => s.at);
    assert.ok(seen.some((at) => at < stage.wish) && seen.some((at) => at >= stage.blast && at < stage.over), gift + duration);
  }
});

test('colours follow the card until one is picked by hand', () => {
  for (const palette of shared.parts.palette) {
    const followed = castShow({ ...timeline.initial, color: '#79ceff' }, card('kitten', palette));
    const { stage } = timeline.sequenceFor(followed);
    assert.deepEqual(stage.set.slice(0, 1), [mainColor(followed)]);
    assert.ok([...stage.set, ...stage.text, ...cardTints(palette)].every((c) => /^#[0-9a-f]{6}$/i.test(c)), palette);
    const picked = castShow({ ...timeline.initial, match: false, color: '#79ceff' }, card('kitten', palette));
    assert.equal(mainColor(picked), '#79ceff');
    assert.deepEqual(timeline.sequenceFor(picked).stage.set, timeline.sequenceFor({ ...timeline.initial, match: false, color: '#79ceff' }).stage.set);
  }
});

test('two viewers wait at the same moment and go on from the same release', () => {
  const start = 1_000_000, wish = 40;
  assert.equal(pairedTime(start + 12_000, start, wish), 12);
  assert.equal(pairedTime(start + 47_000, start, wish), wish);
  assert.equal(pairedTime(start + 47_000, start, wish, start + 45_000), wish + 2);
  // 提前到的消息不会跳过许愿点，没有许愿的旧作品照常前进。
  assert.equal(pairedTime(start + 41_000, start, wish, start + 10_000), wish + 1);
  assert.equal(pairedTime(start + 47_000, start), 47);
});

test('captions break into short, even rows without losing characters', () => {
  const family = '👨‍👩‍👧‍👦';
  for (const value of ['生', '遇见你以后', '所有平凡的夜晚', '都亮了起来 ✨', '春'.repeat(24), family.repeat(9)]) {
    const rows = [wrapText(value), wrapText(value, true)];
    for (const list of rows) assert.equal([list].flat().flat().join('').replace(/\s/g, ''), value.replace(/\s/g, ''));
  }
});

// 与 code.ts 的画法一致：四格静区、中心留白，码点实心。
function raster(url, ink, cell = 6) {
  const { size, dark } = codeModules(url), side = (size + quiet * 2) * cell;
  const data = new Uint8ClampedArray(side * side * 4).fill(255), color = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const i = Math.floor(x / cell) - quiet, j = Math.floor(y / cell) - quiet;
    if (i >= 0 && j >= 0 && i < size && j < size && dark(i, j)) data.set(color, (y * side + x) * 4);
  }
  return jsqr(data, side, side)?.data;
}
test('the code decodes in every palette with its centre covered and enough contrast', () => {
  const url = 'https://example.com/games/fireworks?invite=' + '0123456789abcdef'.repeat(2);
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const [key, [, , , , accent, , , ink]] of Object.entries(palettes))
    for (const color of [inkFor(ink), inkFor(accent)]) {
      assert.ok(1.05 / (light(color) + 0.05) >= 9, key);
      assert.equal(raster(url, color), url, key);
    }
});
