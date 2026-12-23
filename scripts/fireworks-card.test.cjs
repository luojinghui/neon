const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const shared = require('../src/lib/fireworksCard');

const folder = path.join(__dirname, '../src/app/games/fireworks/card');
const loaded = new Map();
function load(name) {
  // 照片压缩依赖浏览器画布，这里只测取景计算。
  if (name === '../backdrop/photo') return {};
  if (name.startsWith('@/lib/')) return require('../src/lib/' + name.slice(6));
  const file = path.join(folder, path.basename(name) + '.ts');
  if (!loaded.has(file)) {
    const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }
    });
    const entry = { exports: {} };
    loaded.set(file, entry);
    new Function('module', 'exports', 'require', outputText)(entry, entry.exports, load);
  }
  return loaded.get(file).exports;
}
const catalog = load('./catalog');
const model = load('./model');
const { lunar, festival, parseDay, stampText } = load('./dates');
const { suiteLook, suites, suiteName, recommended, occasions, wording } = model;

test('every shared key has artwork and every option has a shared key', () => {
  for (const [part, keys] of Object.entries(shared.parts)) assert.deepEqual(Object.keys(catalog.catalog[part].options).sort(), [...keys].sort(), part);
});

test('suites use published keys and their words fit the limits', () => {
  for (const [key, suite] of Object.entries(suites)) {
    const look = suiteLook(key);
    for (const [part, value] of Object.entries(look)) assert.ok(shared.parts[part].includes(value), key + ' ' + part);
    assert.ok(occasions[suite[2]], key);
    assert.equal(suiteName(look), suite[1]);
  }
  assert.equal(suiteName({ ...suiteLook('lucky'), air: 'none' }), '自由搭配');
  for (const key of Object.keys(occasions)) {
    const { title, body, date } = wording(key);
    assert.ok(shared.validCardText(title, shared.limits.title) && shared.validCardText(body, shared.limits.body) && shared.validDay(date), key);
  }
  for (const key of Object.values(recommended)) assert.ok(suites[key]);
});

test('artwork is drawn for every key without missing values or ids shared between pieces', () => {
  const dates = { date: '2027-02-06' };
  const drawn = [
    ...shared.parts.gift.map((key) => catalog.giftHtml(key, dates)),
    ...shared.parts.set.flatMap((set) => shared.parts.gift.map((gift) => catalog.backdropHtml({ gift, set }))),
    ...shared.parts.frame.map((key) => catalog.frameHtml(key, dates)),
    ...shared.parts.paper.map((key) => catalog.paperHtml(key))
  ];
  for (const html of drawn) assert.doesNotMatch(html, /undefined|NaN/);
  const ids = drawn.flatMap((html) => [...new Set([...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]))]);
  assert.equal(new Set(ids).size, ids.length);
});

test('the lunar calendar holds at new year, leap months and both ends of the range', () => {
  const read = (day) => lunar(parseDay(day))?.text;
  assert.equal(read('2027-02-05'), '腊月廿九');
  assert.equal(read('2027-02-06'), '正月初一');
  assert.equal(festival(parseDay('2027-02-05')), '除夕');
  assert.equal(festival(parseDay('2027-02-06')), '春节');
  assert.equal(read('2025-07-25'), '闰六月初一');
  assert.equal(lunar(parseDay('1970-01-01')), null);
  assert.equal(read('1970-02-06'), '正月初一');
  assert.ok(read(shared.days.max));
});

test('dates follow the chosen style and the vertical layout', () => {
  const card = { date: '2027-02-06', time: '20:30', look: { layout: 'left' } };
  assert.deepEqual(stampText({ ...card, dateStyle: 'solar' }), ['2027年2月6日 20:30']);
  assert.deepEqual(stampText({ ...card, dateStyle: 'both' }), ['2027年2月6日 20:30', '丁未年正月初一']);
  assert.deepEqual(stampText({ ...card, dateStyle: 'lunar' }), ['丁未年正月初一 20:30']);
  assert.deepEqual(stampText({ ...card, dateStyle: 'none' }), []);
  assert.deepEqual(stampText({ ...card, dateStyle: 'solar', look: { layout: 'vertical' } }), ['二〇二七年二月六日二十时三十分']);
});

test('shuffling changes every unlocked part and stays inside the chosen range', () => {
  const look = suiteLook('lucky');
  for (let i = 0; i < 60; i++) {
    const next = catalog.shuffle(look, new Set(['gift', 'palette']), 'fresh');
    for (const [part, value] of Object.entries(next)) {
      const locked = part === 'gift' || part === 'palette';
      assert.equal(value === look[part], locked, part);
      if (!locked) assert.notEqual(catalog.catalog[part].options[value].era, 'classic');
    }
  }
});

test('a reply keeps the look, swaps the names and leaves the words, day and photo behind', () => {
  const received = { look: suiteLook('buddy'), to: '小婷', from: '小初', title: '最佳搭子', body: '正文', date: '2020-01-01', time: '20:30', dateStyle: 'lunar', calendar: '2020-01-02', photo: { x: 0, y: 1 } };
  assert.deepEqual(model.replyTo(received), { look: received.look, edits: { to: '小初', from: '小婷', dateStyle: 'lunar' } });
});

test('dragging the window photo follows the finger and stops at the edges', () => {
  const { moveFocus } = load('./photo');
  const box = { width: 200, height: 200 };
  // 竖幅照片铺满后高 400，只能上下移动 200。
  const tall = { width: 300, height: 600 };
  assert.deepEqual(moveFocus({ x: 0.5, y: 0.5 }, 40, 50, tall, box), { x: 0.5, y: 0.25 });
  assert.deepEqual(moveFocus({ x: 0.5, y: 0.1 }, 0, 999, tall, box), { x: 0.5, y: 0 });
  assert.deepEqual(moveFocus({ x: 0.5, y: 0.5 }, 9, 9, { width: 50, height: 50 }, box), { x: 0.5, y: 0.5 });
});
