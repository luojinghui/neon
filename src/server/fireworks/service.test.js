const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtemp, readdir, rm, utimes, writeFile } = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const express = require('express');
const { Server } = require('socket.io');
const { io } = require('socket.io-client');
const { createStore, lifetime } = require('./store');
const { mountFireworks } = require('./service');

const show = { color: '#ff2175', text: '生日快乐', beats: [1, 1.3], outline: [[0, 1]] };
const story = {
  color: show.color,
  text: '生日快乐 🎂',
  outlines: ['p1:AABB', 'p1:CCDD'],
  sequence: [1, '生日快乐 🎂', 0, '愿你自由如风'],
  duration: 120,
  ending: 'emoji',
  emoji: '👨‍👩‍👧‍👦',
  sign: '与你 · 岁岁年年',
  beats: [1, 1.3, 119.9]
};

const card = {
  look: { gift: 'gacha', set: 'checker', frame: 'heart', paper: 'dots', layout: 'center', air: 'star', palette: 'dopamine', type: 'pop' },
  to: '小婷',
  title: '生日快乐',
  body: '恭喜解锁新的一岁！',
  from: '小初',
  date: '2027-02-06',
  dateStyle: 'both'
};

// The smallest files with a real header: type and size come from the bitstream.
function webp(width = 1280, height = 800, extra = 0) {
  const data = Buffer.alloc(40 + extra);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WEBPVP8 ', 8);
  data.writeUInt32LE(data.length - 20, 16);
  data.writeUIntBE(0x9d012a, 23, 3);
  data.writeUInt16LE(width, 26);
  data.writeUInt16LE(height, 28);
  return data;
}
function jpeg(width = 640, height = 1280) {
  const size = [height >> 8, height & 255, width >> 8, width & 255];
  return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 6, 1, 2, 3, 4, 0xff, 0xc0, 0, 11, 8, ...size, 1, 1, 0x11, 0, 0xff, 0xda, 0, 2, 0, 0xff, 0xd9]);
}
const framing = { x: 0.5, y: 0.25, zoom: 1.5, light: 0.45, base: 'lake' };
const pictured = { ...story, backdrop: { scene: 'photo', photo: framing } };

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'fireworks-'));
  let now = Date.now();
  const store = createStore(directory, () => now);
  t.after(() => rm(directory, { recursive: true, force: true }));
  return {
    store,
    directory,
    advance: (ms) => {
      now += ms;
    }
  };
}

test('both kinds last exactly 30 days across reads and restarts', async (t) => {
  const { store, directory, advance } = await fixture(t);
  const items = await Promise.all(['room', 'show'].map((kind) => store.create({ kind, show })));
  assert.equal(lifetime, 30 * 86400000);
  for (const { id } of items) assert.deepEqual((await createStore(directory).read(id)).show, show);
  advance(lifetime - 1);
  for (const { id } of items) assert.ok(await store.read(id));
  advance(1);
  for (const { id } of items) assert.equal(await store.read(id), null);
});

test('a family emoji, a heart and skin tone modifiers each count as one character', async (t) => {
  const { store } = await fixture(t);
  const text = '👨‍👩‍👧‍👦❤️👍🏽'.repeat(8);
  const { id } = await store.create({ kind: 'show', show: { ...show, text } });
  assert.equal((await store.read(id)).show.text, text);
  await assert.rejects(store.create({ kind: 'show', show: { ...show, text: text + '🎂' } }));
});

test('gallery accepts three ordered outlines and a minute of beats, without mixing formats', async (t) => {
  const { store } = await fixture(t);
  const outlines = [[[0, 0]], [[0.5, 0.5]], [[1, 1]]];
  const scene = { theme: 'anniversary', voice: true, color: show.color, text: show.text, outlines, beats: Array.from({ length: 300 }, (_, i) => i / 5) };
  const created = await store.create({ kind: 'show', show: scene });
  assert.deepEqual((await store.read(created.id)).show, scene);
  for (const extra of [
    { outlines: [...outlines, [[0, 0]]] },
    { outlines: [[]] },
    { outline: [] },
    { beats: [60] },
    { outlines: [Array(1401).fill([0, 0])] }
  ]) {
    await assert.rejects(store.create({ kind: 'room', show: { ...scene, ...extra } }));
  }
});

test('ordered stories retain their duration, endings, photo references and compound emoji', async (t) => {
  const { store, directory } = await fixture(t);
  const endings = ['heart', 'rain', 'stars', 'butterfly', 'flower', 'rings', 'emoji', 'none'];
  const emojis = ['❤️', '🥰', '🇨🇳', '👋🏼', '1️⃣', '👩🏿‍🚀', '👨‍👩‍👧‍👦', '🌙'];
  for (const [i, ending] of endings.entries()) {
    const duration = [30, 60, 90, 120][i % 4];
    const scene = { ...story, duration, ending, emoji: emojis[i], sign: emojis[i].repeat(12), beats: [0, duration - 0.01] };
    const { id } = await store.create({ kind: 'show', show: scene });
    assert.deepEqual((await createStore(directory).read(id)).show, scene);
  }
  for (const extra of [
    { sequence: [], outlines: [], text: '', sign: '' },
    { sequence: [1, 0], text: '' },
    { sequence: [story.text], outlines: [] }
  ]) {
    const scene = { ...story, ...extra };
    const { id } = await store.create({ kind: 'room', show: scene });
    assert.deepEqual((await store.read(id)).show, scene);
  }
});

test('story validation rejects inconsistent versions, references, messages, endings and timing', async (t) => {
  const { store } = await fixture(t);
  for (const extra of [
    { outline: show.outline },
    { outline: [], outlines: undefined },
    { sequence: undefined },
    { sequence: [story.text, 1, 1] },
    { sequence: [story.text, 1] },
    { sequence: [story.text, 0, 2] },
    { sequence: [story.text, -1, 0] },
    { sequence: [story.text, 1, 0.5] },
    { sequence: [story.text, 1, 0, '  '] },
    { sequence: [story.text, 1, 0, '💖'.repeat(25)] },
    { sequence: [1, 0, ...Array(7).fill(story.text)] },
    { outlines: Array(7).fill('p1:AABB'), sequence: [0, 1, 2, 3, 4, 5, 6, story.text] },
    { text: '不同的文字' },
    { duration: 90, beats: [90] },
    { duration: 45, beats: [] },
    { beats: [1, 1.1] },
    { beats: Array.from({ length: 601 }, (_, i) => i * 0.195) },
    { sign: '🌙'.repeat(13) },
    { sign: '含有\n控制符' },
    { emoji: '' },
    { emoji: '🎂🎂' },
    { emoji: 'A' },
    { emoji: '1' },
    { emoji: '👩‍' },
    { ending: 'invalid' }
  ]) {
    await assert.rejects(store.create({ kind: 'room', show: { ...story, ...extra } }), { name: 'ZodError' });
  }
});

test('rejects malformed snapshots and does not persist source files', async (t) => {
  const { store } = await fixture(t);
  for (const extra of [
    { text: '长'.repeat(25) },
    { audio: 'file' },
    { theme: 'unknown' },
    { voice: 'custom text' },
    { outline: [[1.1, 0]] },
    { beats: [1, 0.4] },
    { color: 'invalid' }
  ]) {
    await assert.rejects(store.create({ kind: 'show', show: { ...show, ...extra } }));
  }
  assert.equal(await store.read('../unknown'), null);
});

test('packed portraits validate the format, particle count and snapshot shape', async (t) => {
  const { store } = await fixture(t);
  const scene = { color: show.color, text: show.text, beats: [], outlines: ['p1:AA+/', show.outline] };
  const { id } = await store.create({ kind: 'show', show: scene });
  assert.deepEqual((await store.read(id)).show, scene);
  for (const value of ['p1:', 'p2:AAAA', 'p1:AAA', 'p1:aA==', 'p1:b aa', 'p1:@@@/', 'p1:' + 'AAAA'.repeat(24577)]) {
    await assert.rejects(store.create({ kind: 'room', show: { ...scene, outlines: [value] } }));
  }
  for (const extra of [{ photo: 'file' }, { outline: [] }, { outlines: Array(4).fill('p1:AAAA') }]) {
    await assert.rejects(store.create({ kind: 'show', show: { ...scene, ...extra } }));
  }
});

async function startService(t) {
  const { store } = await fixture(t);
  const app = express();
  const server = http.createServer(app),
    ioServer = new Server(server, { path: '/im' });
  const cleanup = mountFireworks(app, ioServer, store);
  const clients = [];
  t.after(async () => {
    cleanup();
    clients.forEach((c) => c.close());
    await ioServer.close();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const root = origin + '/api/fireworks/';
  return { origin, root, store, clients };
}

test('six full portraits and six messages fit in both kinds of links, oversized requests are refused', async (t) => {
  const { root } = await startService(t);
  const greeting = '👨‍👩‍👧‍👦'.repeat(24);
  const scene = {
    ...story,
    text: greeting,
    sequence: [4, 2, 0, 1, 5, 3].flatMap((index) => [greeting, index]),
    outlines: ['Aa+/', '0123', 'Zz98', 'Qx/H', '01AB', 'iOPQ'].map((group) => 'p1:' + group.repeat(24576)),
    beats: Array.from({ length: 600 }, (_, i) => i / 5)
  };
  const post = (kind, payload) =>
    fetch(root, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, show: payload })
    });
  for (const kind of ['room', 'show']) {
    const res = await post(kind, scene);
    assert.equal(res.status, 201);
    const { id, expires } = await res.json();
    assert.deepEqual(await (await fetch(root + id)).json(), { kind, show: scene, expires });
  }
  assert.equal((await post('show', { ...scene, outlines: ['p1:AAA'] })).status, 400);
  assert.equal((await post('room', { ...scene, outlines: ['p1:' + 'AAAA'.repeat(170000)] })).status, 413);
});

test('gift cards are optional, stored as given and limited by visible characters', async (t) => {
  const { store } = await fixture(t);
  const plain = await store.create({ kind: 'show', show });
  assert.equal('card' in (await store.read(plain.id)), false);
  const family = '👨‍👩‍👧‍👦';
  for (const extra of [
    {},
    { time: '23:59', calendar: '2096-12-31' },
    { date: '2028-02-29' },
    { to: '', title: '', body: '', from: '' },
    { to: family.repeat(12), title: '一二三四五六', body: '字'.repeat(70), from: '小'.repeat(12) }
  ]) {
    const value = { ...card, ...extra };
    const { id } = await store.create({ kind: 'room', show, card: value });
    assert.deepEqual((await store.read(id)).card, value);
  }
  const { to: _to, ...unaddressed } = card;
  for (const bad of [
    null,
    unaddressed,
    { ...card, look: { ...card.look, gift: 'bomb' } },
    { ...card, look: { ...card.look, gift: undefined } },
    { ...card, look: { ...card.look, glow: 'on' } },
    { ...card, to: '小'.repeat(13) },
    { ...card, title: '一二三四五六七' },
    { ...card, body: '字'.repeat(71) },
    { ...card, from: family.repeat(13) },
    { ...card, body: '第一行\n第二行' },
    { ...card, date: '2027-02-29' },
    { ...card, date: '1969-12-31' },
    { ...card, date: '2097-01-01' },
    { ...card, date: '2027-2-6' },
    { ...card, calendar: '' },
    { ...card, time: '24:00' },
    { ...card, time: '9:30' },
    { ...card, dateStyle: 'roman' },
    { ...card, photo: 'data:image/png;base64,AAAA' },
    { ...card, html: '<b>' }
  ])
    await assert.rejects(store.create({ kind: 'show', show, card: bad }), JSON.stringify(bad));
});

test('the public API returns a card only when one was sent, and nothing after revocation', async (t) => {
  const { store, directory } = await fixture(t);
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);
  const stop = mountFireworks(app, io, store);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    stop();
    io.close();
  });
  const url = `http://127.0.0.1:${server.address().port}/api/fireworks/`;
  const post = (body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const sent = await (await post({ kind: 'show', show, card })).json();
  assert.deepEqual((await (await fetch(url + sent.id)).json()).card, card);
  const plain = await (await post({ kind: 'show', show })).json();
  assert.deepEqual(Object.keys(await (await fetch(url + plain.id)).json()).sort(), ['expires', 'kind', 'show']);
  assert.equal((await post({ kind: 'show', show, card: { ...card, time: '25:00' } })).status, 400);
  // 上线前保存的快照没有 card 字段。
  const id = 'a'.repeat(32);
  await writeFile(path.join(directory, id + '.json'), JSON.stringify({ kind: 'show', show, expires: Date.now() + 60000, hash: '' }));
  assert.deepEqual((await (await fetch(url + id)).json()).show, show);
  assert.equal((await fetch(url + sent.id, { method: 'DELETE', headers: { 'X-Fireworks-Key': sent.key } })).status, 204);
  assert.equal((await fetch(url + sent.id)).status, 404);
});

test('backdrops keep their published keys and reject anything else', async (t) => {
  const { store } = await fixture(t);
  const { places, tones, bases } = require('../../lib/fireworksBackdrop');
  for (const [i, scene] of places.entries()) {
    const scenic = { ...story, backdrop: { scene, tone: tones[i % tones.length] } };
    const { id } = await store.create({ kind: i % 2 ? 'room' : 'show', show: scenic });
    assert.deepEqual((await store.read(id)).show, scenic);
  }
  for (const backdrop of [
    null,
    'lake',
    { scene: 'lake' },
    { scene: 'desert', tone: 'dusk' },
    { scene: 'lake', tone: 'noon' },
    { scene: 'lake', tone: 'dusk', photo: framing },
    { scene: 'photo', tone: 'dusk' }
  ])
    await assert.rejects(store.create({ kind: 'show', show: { ...story, backdrop } }), { name: 'ZodError' });
  for (const extra of [{ x: -0.1 }, { y: 1.1 }, { zoom: 0.9 }, { zoom: 2.6 }, { light: 2 }, { base: 'sea' }, { src: 'https://example.com' }]) {
    const photo = await store.savePhoto(webp());
    const show = { ...story, backdrop: { scene: 'photo', photo: { ...framing, ...extra } } };
    await assert.rejects(store.create({ kind: 'show', show, photo }), { name: 'ZodError' });
  }
  for (const base of bases) {
    const show = { ...story, backdrop: { scene: 'photo', photo: { ...framing, base } } };
    await store.create({ kind: 'show', show, photo: await store.savePhoto(jpeg()) });
  }
});

test('photo uploads are judged by their content, not their name or declared type', async (t) => {
  const { store } = await fixture(t);
  const lossless = webp();
  lossless.write('VP8L', 12);
  lossless[20] = 0x2f;
  lossless.writeUInt32LE((1279 | (719 << 14)) >>> 0, 21);
  const extended = webp();
  extended.write('VP8X', 12);
  extended[20] = 0x10;
  extended.writeUIntLE(1279, 24, 3);
  extended.writeUIntLE(959, 27, 3);
  for (const data of [webp(), jpeg(), lossless, extended]) assert.match(await store.savePhoto(data), /^[a-f0-9]{32}$/);
  const animated = Buffer.from(extended);
  animated[20] |= 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(40)]);
  for (const data of [
    Buffer.alloc(0),
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'),
    png,
    animated,
    webp(1281, 10),
    webp(0, 10),
    jpeg(1281, 10),
    webp().subarray(0, 32),
    Buffer.concat([webp(), Buffer.from('<script>')]),
    jpeg().subarray(0, -2),
    webp(1280, 800, 512 * 1024),
    {}
  ])
    await assert.rejects(store.savePhoto(data), { status: 400 });
});

test('a photo expires and is revoked together with its link, and belongs to one link only', async (t) => {
  const { store, directory, advance } = await fixture(t);
  const share = async (data) => store.create({ kind: 'show', show: pictured, photo: await store.savePhoto(data) });
  const [first, second] = [await share(webp()), await share(jpeg())];
  assert.deepEqual(await store.readPhoto(first.id), { data: webp(), type: 'image/webp' });
  assert.deepEqual(await store.readPhoto(second.id), { data: jpeg(), type: 'image/jpeg' });
  assert.equal(JSON.stringify((await store.read(first.id)).show).includes('upload'), false);

  const token = await store.savePhoto(webp());
  assert.equal(await store.readPhoto(token), null, 'An unclaimed upload is not public');
  await store.create({ kind: 'room', show: pictured, photo: token });
  await assert.rejects(store.create({ kind: 'room', show: pictured, photo: token }), { status: 400 });
  await assert.rejects(store.create({ kind: 'show', show: pictured }), { name: 'ZodError' });
  await assert.rejects(store.create({ kind: 'show', show: story, photo: token }), { name: 'ZodError' });
  await assert.rejects(store.create({ kind: 'show', show: pictured, photo: '../' + token }), { name: 'ZodError' });

  assert.equal(await store.revoke(first.id, 'bad'), false);
  assert.ok(await store.readPhoto(first.id));
  assert.equal(await store.revoke(first.id, first.key), true);
  assert.equal(await store.readPhoto(first.id), null);
  assert.equal((await readdir(directory)).some((name) => name.startsWith(first.id)), false);

  advance(lifetime - 1);
  assert.ok(await store.readPhoto(second.id));
  advance(1);
  assert.equal(await store.readPhoto(second.id), null);
  assert.equal((await readdir(directory)).some((name) => name.startsWith(second.id)), false);
});

test('cleanup removes abandoned uploads, orphans and expired links, and keeps live photos', async (t) => {
  const { store, directory, advance } = await fixture(t);
  const live = await store.create({ kind: 'show', show: pictured, photo: await store.savePhoto(webp()) });
  const abandoned = await store.savePhoto(webp());
  const orphan = 'b'.repeat(32) + '.photo';
  await writeFile(path.join(directory, orphan), webp());
  await store.cleanup();
  assert.equal((await readdir(directory)).length, 4, 'Recent uploads may still be waiting for their link');
  advance(3600000 + 1000);
  const fresh = await store.savePhoto(jpeg());
  const later = new Date(Date.now() + 3600000);
  await utimes(path.join(directory, fresh + '.upload'), later, later);
  await store.cleanup();
  assert.deepEqual((await readdir(directory)).sort(), [fresh + '.upload', live.id + '.json', live.id + '.photo'].sort());
  assert.equal((await readdir(directory)).includes(abandoned + '.upload'), false);
  advance(lifetime);
  await store.cleanup();
  assert.deepEqual(await readdir(directory), []);
});

test('the photo API is same-origin, typed by content, size limited and gone after revocation', async (t) => {
  const { root } = await startService(t);
  const upload = (body, type = 'image/webp') => fetch(root + 'photo', { method: 'POST', headers: { 'Content-Type': type }, body });
  assert.equal((await upload(webp(), 'text/html')).status, 400);
  assert.equal((await upload(Buffer.from('<html></html>'))).status, 400);
  assert.equal((await upload(webp(1280, 800, 600 * 1024))).status, 413);
  const sent = await upload(jpeg(), 'image/webp');
  assert.equal(sent.status, 201);
  const { photo } = await sent.json();
  assert.equal((await fetch(root + photo + '/photo')).status, 404);
  const create = (body) => fetch(root, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const { id, key } = await (await create({ kind: 'room', show: pictured, card, photo })).json();
  assert.equal((await create({ kind: 'room', show: pictured, photo })).status, 400);
  const entry = await (await fetch(root + id)).json();
  assert.deepEqual(entry.show, pictured);
  assert.deepEqual(entry.card, card);
  const picture = await fetch(root + id + '/photo');
  assert.equal(picture.headers.get('content-type'), 'image/jpeg');
  assert.equal(picture.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(picture.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Buffer.from(await picture.arrayBuffer()), jpeg());
  const plain = await (await create({ kind: 'show', show })).json();
  assert.equal((await fetch(root + plain.id + '/photo')).status, 404);
  assert.equal((await fetch(root + id, { method: 'DELETE', headers: { 'X-Fireworks-Key': key } })).status, 204);
  assert.equal((await fetch(root + id + '/photo')).status, 404);
});

test('a card photo is stored apart from the backdrop photo and shares the life of its link', async (t) => {
  const { store, directory, advance } = await fixture(t);
  const framed = { ...card, photo: { x: 0.5, y: 0.35 } };
  const [photo, picture] = [await store.savePhoto(webp()), await store.savePhoto(jpeg())];
  const both = await store.create({ kind: 'show', show: pictured, card: framed, photo, picture });
  assert.deepEqual((await store.readPhoto(both.id)).data, webp());
  assert.deepEqual(await store.readPhoto(both.id, 'card'), { data: jpeg(), type: 'image/jpeg' });
  assert.deepEqual((await store.read(both.id)).card, framed);
  const only = await store.create({ kind: 'room', show: story, card: framed, picture: await store.savePhoto(webp()) });
  assert.equal(await store.readPhoto(only.id), null);
  assert.ok(await store.readPhoto(only.id, 'card'));

  const token = await store.savePhoto(webp());
  for (const bad of [
    { card: framed },
    { card, picture: token },
    { picture: token },
    { card: { ...framed, photo: { x: 2, y: 0 } }, picture: token },
    { card: { ...framed, photo: { x: 0, y: 0, url: 'x' } }, picture: token },
    { show: pictured, card: framed, photo: token, picture: token }
  ])
    await assert.rejects(store.create({ kind: 'show', show: story, ...bad }), { name: 'ZodError' }, JSON.stringify(bad));
  // A missing card photo must not leave the claimed backdrop behind.
  await assert.rejects(store.create({ kind: 'show', show: pictured, card: framed, photo: token, picture: 'c'.repeat(32) }), { status: 400 });
  const names = await readdir(directory);
  assert.equal(names.length, 5, names.join());

  assert.equal(await store.revoke(both.id, both.key), true);
  assert.equal(await store.readPhoto(both.id, 'card'), null);
  await writeFile(path.join(directory, 'd'.repeat(32) + '.card'), webp());
  advance(3600000 + 1000);
  await store.cleanup();
  assert.deepEqual((await readdir(directory)).sort(), [only.id + '.card', only.id + '.json'].sort());
  advance(lifetime);
  assert.equal(await store.readPhoto(only.id, 'card'), null);
  assert.deepEqual(await readdir(directory), []);
});

test('the card photo API serves only its own slot', async (t) => {
  const { root } = await startService(t);
  const sent = await fetch(root + 'photo', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: jpeg() });
  const { photo: picture } = await sent.json();
  const body = JSON.stringify({ kind: 'show', show, card: { ...card, photo: { x: 0, y: 1 } }, picture });
  const { id, key } = await (await fetch(root, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).json();
  const read = await fetch(root + id + '/card/photo');
  assert.equal(read.headers.get('content-type'), 'image/jpeg');
  assert.equal(read.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await read.arrayBuffer()), jpeg());
  assert.equal((await fetch(root + id + '/photo')).status, 404);
  assert.equal((await fetch(root + id + '/upload/photo')).status, 404);
  await fetch(root + id, { method: 'DELETE', headers: { 'X-Fireworks-Key': key } });
  assert.equal((await fetch(root + id + '/card/photo')).status, 404);
});

test('public view, paired broadcast, host permissions and revocation', { timeout: 12000 }, async (t) => {
  const { root, origin, store, clients } = await startService(t);
  const gallery = {
    text: '🎂',
    color: show.color,
    outlines: Array(3).fill(Array(1400).fill([0.1234, 0.4321])),
    beats: [1, 37, 59.9]
  };
  const post = await fetch(root, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'show', show: gallery })
  });
  assert.equal(post.status, 201);
  const galleryId = (await post.json()).id;
  assert.deepEqual((await (await fetch(root + galleryId)).json()).show, gallery);
  const res = await fetch(root, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'room', show })
  });
  assert.equal(res.status, 201);
  const { id, key, expires } = await res.json();
  assert.deepEqual(await (await fetch(root + id)).json(), { kind: 'room', show, expires });
  const remove = (token) => fetch(root + id, { method: 'DELETE', headers: { 'X-Fireworks-Key': token } });
  assert.equal((await remove('bad')).status, 403);
  const connect = (room, key) => {
    const c = io(origin + '/fireworks', { path: '/im', forceNew: true, auth: { id: room, key } });
    clients.push(c);
    return c;
  };
  const guest = connect(id);
  await once(guest, 'state');
  {
    const [reason, alone] = await once(connect(id), 'ended');
    assert.match(reason, /已有一位观众/);
    assert.equal(alone, true, 'A latecomer can still watch alone');
  }
  const host = connect(id, key);
  assert.equal((await once(host, 'state'))[0].host, host.id);
  {
    const [reason, alone] = await once(connect(id), 'ended');
    assert.match(reason, /已有一位观众/);
    assert.equal(alone, true, 'A latecomer can still watch alone');
  }
  const other = connect((await store.create({ kind: 'room', show })).id);
  await once(other, 'state');
  let leaked = false;
  other.on('shot', () => {
    leaked = true;
  });
  guest.emit('start');
  guest.emit('remove', host.id);
  const shot = { x: 0.25, y: 0.3, color: '#fffaaa' };
  const received = once(host, 'shot');
  guest.emit('shot', shot);
  const [echo] = await received;
  assert.equal(echo.x, shot.x);
  assert.equal(echo.color, shot.color);
  const started = once(guest, 'state');
  host.emit('start');
  const [status] = await started;
  assert.ok(status.start - status.now <= 3000 && status.start - status.now > 2900);
  const kicked = once(guest, 'ended');
  host.emit('remove', guest.id);
  await kicked;
  assert.equal(leaked, false);
  assert.equal((await once(connect(id), 'state'))[0].members.length, 2);
  {
    const [reason, alone] = await once(connect(id), 'ended');
    assert.match(reason, /已有一位观众/);
    assert.equal(alone, true, 'A latecomer can still watch alone');
  }
  const closed = once(host, 'ended');
  assert.equal((await remove(key)).status, 204);
  assert.equal((await remove(key)).status, 204, 'retrying a completed deletion succeeds');
  await closed;
  assert.equal((await fetch(root + id)).status, 404);
});

test('versioned works keep their light and colour choices, older works stay untouched', async (t) => {
  const { store } = await fixture(t);
  const create = (extra) => store.create({ kind: 'show', show: { ...story, ...extra } });
  for (const extra of [{}, { version: 2 }, { version: 2, light: 'soft', match: false }, { version: 2, light: 'bright', match: true }]) {
    const { id } = await create(extra);
    assert.deepEqual((await store.read(id)).show, { ...story, ...extra });
  }
  // Fields of the second score never appear on works that play the first one.
  for (const extra of [{ version: 1 }, { version: '2' }, { version: 3 }, { light: 'soft' }, { match: true }, { version: 2, light: 'dim' }, { version: 2, match: 1 }, { version: 2, cast: { motif: 'cat', name: '小婷', set: [] } }])
    await assert.rejects(create(extra), JSON.stringify(extra));
});

test('a wish is granted once for both viewers, only while a versioned show is running', { timeout: 15000 }, async (t) => {
  const { origin, store, clients } = await startService(t);
  async function pair(work) {
    const { id, key } = await store.create({ kind: 'room', show: work });
    const connect = (secret) => {
      const client = io(origin + '/fireworks', { path: '/im', forceNew: true, auth: { id, key: secret } });
      const states = [];
      client.on('state', (state) => states.push(state));
      clients.push(client);
      return { client, states };
    };
    const host = connect(key);
    await once(host.client, 'state');
    const guest = connect();
    await once(guest.client, 'state');
    return [host, guest];
  }
  const settle = (ms = 150) => new Promise((done) => setTimeout(done, ms));
  const wishes = ({ states }) => new Set(states.map((s) => s.wished).filter(Boolean));
  const [host, guest] = await pair({ ...story, version: 2 });
  const [first, second] = await pair(story);
  guest.client.emit('wish');
  await settle();
  assert.equal(wishes(host).size, 0, 'nothing to wish for before the show');
  host.client.emit('start');
  first.client.emit('start');
  await settle();
  guest.client.emit('wish');
  await settle();
  assert.equal(wishes(host).size, 0, 'nor during the countdown');
  await settle(3000);
  const seen = host.states.length;
  guest.client.emit('wish');
  host.client.emit('wish');
  guest.client.emit('wish');
  second.client.emit('wish');
  await settle(250);
  assert.equal(host.states.length, seen + 1, 'one broadcast');
  assert.equal(wishes(host).size, 1);
  assert.deepEqual([...wishes(host)], [...wishes(guest)]);
  assert.equal(wishes(first).size, 0, 'older works have no wish');
  host.client.emit('start');
  await settle();
  assert.equal(host.states.at(-1).wished, 0, 'a replay waits again');
});

test('the admin list shows what was shared, without keys or particles, and drops expired or damaged links', async (t) => {
  const { store, directory, advance } = await fixture(t);
  t.mock.method(console, 'error', () => {});
  assert.deepEqual(await store.list(), []);
  const old = await store.create({ kind: 'show', show });
  advance(1000);
  const photo = await store.savePhoto(webp());
  const recent = await store.create({ kind: 'room', show: pictured, card, photo });
  await writeFile(path.join(directory, 'f'.repeat(32) + '.json'), '{');

  const items = await store.list();
  assert.deepEqual(items.map((item) => item.id), [recent.id, old.id]);
  assert.deepEqual(items[0].messages, ['生日快乐 🎂', '愿你自由如风']);
  assert.equal(items[0].portraits, 2);
  assert.equal(items[0].created, recent.expires - lifetime);
  assert.deepEqual(items[0].card, card);
  assert.deepEqual([items[1].messages, items[1].portraits, items[1].duration], [['生日快乐'], 1, 60]);
  assert.doesNotMatch(JSON.stringify(items), /hash|p1:/);

  advance(lifetime - 1000);
  assert.deepEqual((await store.list()).map((item) => item.id), [recent.id]);
  assert.equal(await store.discard(recent.id), true);
  assert.equal(await store.discard(recent.id), false);
  assert.equal(await store.discard('../secret'), false);
  assert.deepEqual(await store.list(), []);
  assert.deepEqual((await readdir(directory)).filter((name) => name.startsWith(recent.id)), []);
});

test('removing a link as an admin ends the room for everyone watching', async (t) => {
  const { store } = await fixture(t);
  const app = express();
  const server = http.createServer(app);
  const sockets = new Server(server, { path: '/im' });
  const stop = mountFireworks(app, sockets, store);
  await new Promise((resolve) => server.listen(0, resolve));
  const { id, key } = await store.create({ kind: 'room', show });
  const client = io(`http://localhost:${server.address().port}/fireworks`, { path: '/im', auth: { id, key } });
  t.after(async () => {
    client.disconnect();
    stop();
    await sockets.close();
  });
  await once(client, 'state');
  assert.equal((await app.locals.fireworks.list())[0].online, 1);
  const ended = once(client, 'ended');
  assert.equal(await app.locals.fireworks.remove(id), true);
  assert.deepEqual(await ended, ['邀请已失效', false]);
  assert.equal(await app.locals.fireworks.remove(id), false);
});
