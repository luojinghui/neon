const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { EventEmitter } = require('node:events');
require('fake-indexeddb/auto');
global.window = global;

function load(relative, dependencies = {}) {
  const file = path.resolve(__dirname, '..', relative);
  const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name => dependencies[name] || require(name));
  return exports;
}
const cache = load('src/app/soul/core/roomListCache.ts');
const { useSoulStore: store } = load('src/app/soul/store.ts');
const room = id => ({ id, name: id, description: 'test', tags: [], isPrivate: false, hasPassword: false, owner: { userId: 'test' }, membership: 'public' });
const message = (roomId, id) => ({ id, roomId, senderName: 'user', type: 'text', content: id, timestamp: 100 });
const tick = () => new Promise(resolve => setImmediate(resolve));

function session(owner, overrides = {}) {
  store.setState(store.getInitialState());
  const socket = new EventEmitter();
  const counts = { opens: 0, closes: 0, leaves: 0 };
  const joins = [];
  const lists = [];
  socket.connect = () => {
    counts.opens++;
    socket.connected = true;
    socket.emit('connect');
  };
  socket.disconnect = () => {
    counts.closes++;
    socket.connected = false;
    socket.emit('disconnect');
  };
  socket.on('rooms:list', ack => lists.push(ack));
  socket.on('room:leave', ack => { counts.leaves++; ack({ ok: true }); });
  socket.on('room:open', ({ roomId }, ack) => joins.push({
    resolve: id => ack({ ok: true, data: { room: room(roomId), messages: [message(roomId, id)], hasMore: false, before: null } }),
    reject: code => ack({ ok: false, code, error: code })
  }));
  const transport = load('src/app/soul/core/socketTransport.ts', {
    'socket.io-client': { io: ({ auth }) => Object.assign(socket, { auth }) },
    '../../admin/sessionEvents': { subscribeAdminSessionChanges: () => () => {} }
  });
  const { SoulChat } = load('src/app/soul/core/index.ts', {
    '@/components/ui/message': { message: { warning() {} } },
    '../store': { useSoulStore: store },
    '../../profile/client': { getOrCreateIdentity: () => ({ uuid: owner }), ensureCurrentProfile: async () => ({ uuid: owner }) },
    './roomListCache': { ...cache, ...overrides },
    './socketTransport': transport
  });
  const core = new SoulChat();
  async function list(rooms) {
    const init = core.initList();
    await tick();
    lists.shift()({ ok: true, data: rooms });
    await init;
  }
  return { core, transport: transport.chatTransport, socket, counts, lists, joins, list, switchUser: uuid => { owner = uuid; } };
}

test('IndexedDB isolates identities, filters restricted data and bounds history', async () => {
  const restricted = [{ ...room('hidden'), hidden: true }, { ...room('p'), isPrivate: true }, { ...room('locked'), hasPassword: true }, { ...room('dm'), kind: 'direct' }];
  await cache.writeRoomListCache('a', [room('first'), ...restricted]);
  assert.deepEqual(await cache.readRoomListCache('a'), [room('first')]);
  assert.equal(await cache.readRoomListCache('b'), null);
  await cache.writeRoomListCache('b', []);
  assert.deepEqual(await cache.readRoomListCache('b'), []);
  for (const item of restricted) {
    await cache.writeRoomHistory('a', item, [message(item.id, 'hidden')]);
    assert.equal(await cache.readRoomHistory('a', item.id), null);
  }
  await cache.writeRoomHistory('a', room('r'), Array.from({ length: 60 }, (_, i) => message('r', String(i))));
  assert.equal((await cache.readRoomHistory('a', 'r'))[0].id, '10');
  assert.equal(await cache.readRoomHistory('b', 'r'), null);
  await cache.writeRoomHistory('a', room('r'), [message('wrong', 'bad')]);
  assert.equal((await cache.readRoomHistory('a', 'r')).length, 50);
  const now = Date.now;
  try {
    Date.now = () => now() + 30 * 86400000;
    assert.equal(await cache.readRoomHistory('a', 'r'), null);
    assert.equal((await cache.readRoomListCache('a'))[0].id, 'first');
    Date.now = () => now() + 60 * 86400000 + 100;
    assert.equal(await cache.readRoomListCache('a'), null);
  } finally { Date.now = now; }
  await cache.writeRoomListCache('a', [{}]);
  assert.deepEqual(await cache.readRoomListCache('a'), []);
  const disabled = load('src/app/soul/core/roomListCache.ts');
  const db = global.indexedDB;
  try {
    global.indexedDB = undefined;
    await disabled.writeRoomListCache('a', []);
    assert.equal(await disabled.readRoomListCache('a'), null);
  } finally { global.indexedDB = db; }
});

test('list restores before network, survives errors and ignores late sessions/responses', async () => {
  const { core, transport, lists, switchUser } = session('cached-user');
  await cache.writeRoomListCache('cached-user', [room('cached')]);
  const init = core.initList();
  await cache.readRoomListCache('cached-user');
  assert.equal(store.getState().rooms[0].id, 'cached');
  lists.shift()({ ok: true, data: [room('fresh')] });
  await init;
  const refresh = core.loadRooms();
  lists.shift()({ ok: false, error: 'offline' });
  await refresh;
  assert.equal(store.getState().rooms[0].id, 'fresh');
  assert.equal(store.getState().roomsState, 'ready');
  const first = core.loadRooms(true), second = core.loadRooms(true);
  const older = lists.shift(), newer = lists.shift();
  newer({ ok: true, data: [room('newest')] }); await second;
  older({ ok: true, data: [room('old')] }); await first;
  const late = core.loadRooms(true);
  core.destroy();
  lists.shift()({ ok: true, data: [room('after-unmount')] }); await late;
  assert.equal(store.getState().rooms[0].id, 'newest');
  transport.disconnect();
  switchUser('another-user');
  const switched = core.initList();
  assert.deepEqual(store.getState().rooms, []);
  await tick(); lists.shift()({ ok: true, data: [] }); await switched;
  assert.equal(store.getState().roomsState, 'ready');
  core.destroy();
});

test('list → A → B → A → list shares one connection and rejects stale joins', async () => {
  const { core, transport, socket, counts, joins, list } = session('switch');
  const globalConnection = transport.connect({ uuid: 'switch' });
  await list([room('a'), room('b')]);
  await globalConnection;
  await cache.writeRoomHistory('switch', room('a'), [message('a', 'preview')]);
  core.deactivate();
  const first = core.initRoom('a');
  await cache.readRoomHistory('switch', 'a');
  assert.equal(store.getState().accessState, 'joining');
  assert.equal(store.getState().messages[0].id, 'preview');
  core.deactivate();
  const second = core.initRoom('b'); await tick();
  assert.deepEqual(store.getState().messages, []);
  const last = core.initRoom('a'); await tick();
  joins[2].resolve('current'); await last;
  joins[0].resolve('stale'); joins[1].reject('ROOM_PASSWORD_REQUIRED');
  await Promise.all([first, second]);
  assert.equal(socket.listenerCount('chat:message'), 1);
  assert.equal(store.getState().accessState, 'granted');
  assert.deepEqual(store.getState().messages.map(m => m.id), ['current']);
  socket.emit('chat:message', message('b', 'foreign'));
  socket.emit('chat:message', message('a', 'next'));
  socket.emit('chat:recalled', { roomId: 'a', messageId: 'current' });
  assert.deepEqual((await cache.readRoomHistory('switch', 'a')).map(m => m.id), ['next']);
  await list([]);
  assert.equal(socket.listenerCount('chat:message'), 0);
  assert.deepEqual(counts, { opens: 1, closes: 0, leaves: 3 });
  core.destroy();
  assert.equal(counts.closes, 0);
  assert.equal(transport.connected, true);
  transport.disconnect();
  assert.equal(counts.closes, 1);
  assert.equal(socket.listenerCount('rooms:changed'), 0);
});

test('late reads cannot overwrite live data, reconnect rejoins once, loss of access evicts history', async () => {
  let restore, preview;
  const { core, socket, lists, joins, list } = session('race', {
    readRoomListCache: () => new Promise(resolve => { restore = resolve; }),
    readRoomHistory: () => new Promise(resolve => { preview = resolve; })
  });
  await list([room('a')]);
  restore([room('late')]); await tick();
  assert.equal(store.getState().rooms[0].id, 'a');
  const init = core.initRoom('a'); await tick();
  joins.shift().resolve('live'); await init;
  preview([message('a', 'late')]); await tick();
  assert.equal(store.getState().messages[0].id, 'live');
  socket.disconnect(); socket.connect();
  assert.equal(joins.length, 1);
  lists.shift()({ ok: true, data: [{ ...room('a'), isPrivate: true }] });
  joins.shift().reject('ROOM_ACCESS_REQUIRED'); await tick();
  assert.deepEqual(store.getState().messages, []);
  assert.equal(await cache.readRoomHistory('race', 'a'), null);
  core.destroy();
});

test('concurrent social and chat startup share the pending handshake and check identity', async () => {
  const { core, transport, socket, lists } = session('pending');
  let attempts = 0;
  socket.connect = () => { attempts++; };
  const social = transport.connect({ uuid: 'pending' });
  const init = core.initList();
  await tick();
  assert.equal(attempts, 1);
  await assert.rejects(transport.connect({ uuid: 'different' }), /身份已变更/);
  socket.connected = true;
  socket.emit('connect');
  await tick();
  lists.shift()({ ok: true, data: [] });
  await Promise.all([init, social]);
  core.destroy();
  transport.disconnect();
});

test('a public room becoming private hides the preview before the join response', async () => {
  const { core, lists, joins, list } = session('restricted');
  await list([room('a')]);
  await cache.writeRoomHistory('restricted', room('a'), [message('a', 'old')]);
  const init = core.initRoom('a');
  await cache.readRoomHistory('restricted', 'a');
  assert.equal(store.getState().messages.length, 1);
  const refresh = core.loadRooms(true);
  lists.shift()({ ok: true, data: [{ ...room('a'), isPrivate: true }] });
  await refresh;
  assert.deepEqual(store.getState().messages, []);
  assert.equal(await cache.readRoomHistory('restricted', 'a'), null);
  joins.shift().reject('ROOM_ACCESS_REQUIRED');
  await init;
  assert.equal(store.getState().accessState, 'application-required');
  core.destroy();
});

test('late success after connect_error joins once, an interrupted chat retains its draft and history', async () => {
  const { core, socket, lists, joins } = session('retry');
  socket.connect = () => {};
  const init = core.initRoom('r');
  await tick();
  socket.emit('connect_error', new Error('offline'));
  await init;
  socket.connected = true;
  socket.emit('connect');
  assert.equal(joins.length, 1);
  lists.shift()({ ok: true, data: [room('r')] });
  joins.shift().resolve('first');
  await tick();
  store.getState().setInputText('keep draft');
  socket.disconnect();
  assert.equal(store.getState().accessState, 'granted');
  assert.equal(store.getState().messages[0].id, 'first');
  assert.equal(store.getState().connectionState, 'disconnected');
  socket.connected = true;
  socket.emit('connect');
  assert.equal(joins.length, 1);
  lists.shift()({ ok: true, data: [room('r')] });
  joins.shift().resolve('updated');
  await tick();
  assert.equal(store.getState().inputText, 'keep draft');
  assert.equal(store.getState().messages[0].id, 'updated');
  core.destroy();
});
