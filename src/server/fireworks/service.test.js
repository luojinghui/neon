const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtemp, rm } = require('node:fs/promises');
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
  assert.match((await once(connect(id), 'ended'))[0], /已有一位观众/);
  const host = connect(id, key);
  assert.equal((await once(host, 'state'))[0].host, host.id);
  assert.match((await once(connect(id), 'ended'))[0], /已有一位观众/);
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
  assert.match((await once(connect(id), 'ended'))[0], /已有一位观众/);
  const closed = once(host, 'ended');
  assert.equal((await remove(key)).status, 204);
  assert.equal((await remove(key)).status, 204, 'retrying a completed deletion succeeds');
  await closed;
  assert.equal((await fetch(root + id)).status, 404);
});
