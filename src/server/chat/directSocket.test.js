const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { once } = require('node:events');
const test = require('node:test');
const express = require('express');
const { Server } = require('socket.io');
const { io: client } = require('socket.io-client');
const { RoomRepository, RoomRepositoryError } = require('./roomRepository');
const { MomentRepository } = require('../moment/momentRepository');
const { DoodleShareRepository } = require('../doodle/shareRepository');

function loadModule(file, dependencies) {
  const loaded = { exports: {} };
  const requireFromFile = createRequire(file);
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    module: loaded, exports: loaded.exports, require: (name) => dependencies[name] || requireFromFile(name),
    Error, setInterval, clearInterval, setTimeout, clearTimeout, console, URL
  }, { filename: file });
  return loaded.exports;
}

async function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-direct-'));
  const profiles = [1, 2, 3, 4].map((value) => ({
    uuid: `${`${value}`.repeat(8)}-${`${value}`.repeat(4)}-4${`${value}`.repeat(3)}-8${`${value}`.repeat(3)}-${`${value}`.repeat(12)}`,
    publicKey: `person-${value}`, userId: `Person${value}`, name: `用户${value}`, avatarUrl: '', isSystem: false
  }));
  const profileRepository = {
    getByUuid: (uuid) => profiles.find((profile) => profile.uuid === uuid),
    getByPublicKey: (publicKey) => profiles.find((profile) => profile.publicKey === publicKey),
    getByUserId: (userId) => profiles.find((profile) => profile.userId === userId),
    toPublic: (profile) => ({ publicKey: profile.publicKey, userId: profile.userId, name: profile.name, avatarUrl: '', isSystem: false })
  };
  let repository;
  const controller = loadModule(path.resolve(__dirname, '../controller/chatController.js'), {
    '../chat/roomRepository': { RoomRepositoryError, RoomRepository: class extends RoomRepository {
      constructor(options) { super({ ...options, dataFile: path.join(directory, 'chat.json'), uploadDirectory: path.join(directory, 'chat-uploads') }); repository = this; }
    } },
    '../user/profileRepository': { profileRepository }
  });
  const moments = new MomentRepository({ dataFile: path.join(directory, 'moments.json'), uploadDirectory: path.join(directory, 'moments') });
  const shares = new DoodleShareRepository({ dataFile: path.join(directory, 'shares.json'), uploadDirectory: path.join(directory, 'shares') });
  const presenter = loadModule(path.resolve(__dirname, '../moment/presenter.js'), { '../user/profileRepository': { profileRepository } });
  const audits = [];
  const reviews = [];
  const adminController = loadModule(path.resolve(__dirname, '../controller/adminController.js'), {
    './chatController': controller,
    '../models': { connectDB: async () => undefined },
    '../models/adminAudit': { AdminAudit: { create: async (entry) => audits.push(entry) } },
    '../user/profileRepository': { profileRepository },
    '../moment/momentRepository': { momentRepository: moments },
    '../moment/presenter': presenter,
    '../doodle/shareRepository': { doodleShareRepository: shares },
    '../doodle/reviewRepository': { doodleReviewRepository: { listAdminReviews: async () => reviews } },
    '../admin/auth': { authenticateCookieHeader: async (cookie) => cookie === 'test-admin=trusted' ? { id: 'test-admin', role: 'super_admin' } : null }
  });
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { transports: ['websocket'] });
  adminController.mountAdminController(app, io);
  io.use((socket, next) => { if (socket.handshake.auth?.testAdmin === 'trusted') socket.data.admin = { role: 'super_admin' }; next(); });
  io.on('connection', (socket) => controller.onSocket(socket, io));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];
  t.after(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await new Promise((resolve) => io.close(resolve));
    await Promise.all([repository.writeQueue, repository.cleanupQueue, moments.writeQueue, shares.writeQueue, shares.cleanupQueue]);
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const connect = async (index, admin = false) => {
    const socket = client(url, { transports: ['websocket'], auth: { user: profiles[index], ...(admin ? { testAdmin: 'trusted' } : {}) }, forceNew: true });
    sockets.push(socket); await once(socket, 'connect'); return socket;
  };
  const api = (route, { admin = true, ...init } = {}) => fetch(`${url}/api/admin${route}`, {
    ...init, headers: { ...(admin ? { cookie: 'test-admin=trusted' } : {}), 'x-admin-request': '1', ...init.headers }
  });
  return { connect, profiles, repository, controller, moments, shares, reviews, audits, api };
}

async function request(socket, event, payload) {
  return payload === undefined ? socket.timeout(2000).emitWithAck(event) : socket.timeout(2000).emitWithAck(event, payload);
}
async function accepted(socket, event, payload) {
  const result = await request(socket, event, payload);
  assert.equal(result.ok, true, `${event}: ${result.error}`);
  return result.data;
}
async function rejected(socket, event, payload) {
  const result = await request(socket, event, payload);
  assert.equal(result.ok, false, `${event} must reject`);
  return result;
}

test('private conversations reuse chat while excluding third parties, invitations, discovery and spoofed participants', async (t) => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1), outsider = await f.connect(2), admin = await f.connect(3, true);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey, participantKeys: f.profiles.map((p) => p.publicKey) });
  assert.equal((await accepted(b, 'direct:open', { publicKey: f.profiles[0].publicKey })).roomId, roomId);
  await rejected(a, 'favorite:set', { publicKey: f.profiles[0].publicKey, favorite: true });
  await rejected(a, 'direct:open', { publicKey: 'missing' });
  for (const socket of [a, b, outsider, admin]) {
    assert.ok(!(await accepted(socket, 'rooms:list')).some((room) => room.id === roomId));
    assert.equal(await accepted(socket, 'rooms:search', { query: roomId }), null);
    for (const event of ['room:access:request', 'room:access:list', 'room:access:decide', 'room:access:revoke', 'room:invite:rotate', 'rooms:update', 'rooms:delete']) {
      await rejected(socket, event, { roomId, name: '改成群聊', isPrivate: false, requesterId: `guest-${f.profiles[2].uuid}`, decision: 'approved' });
    }
  }
  const room = (await accepted(a, 'room:join', { roomId })).room;
  assert.equal(room.kind, 'direct'); assert.equal(room.isOwner, false); assert.equal(room.peer.userId, f.profiles[1].userId);
  assert.equal(JSON.stringify(room).includes(f.profiles[1].uuid), false);
  await accepted(b, 'room:join', { roomId });
  for (const socket of [outsider, admin]) {
    await rejected(socket, 'room:join', { roomId, inviteToken: 'fake', isAdmin: true });
    await rejected(socket, 'chat:history', { roomId });
    await rejected(socket, 'chat:send', { roomId, content: 'intrusion' });
    await rejected(socket, 'direct:read', { roomId });
    assert.equal((await accepted(socket, 'social:list')).conversations.length, 0);
  }
  await accepted(a, 'poll:create', { roomId, question: 'poll', options: ['a', 'b'] });
  await accepted(a, 'game:create', { roomId, kind: 'dice' });
  assert.equal(f.repository.getRoom(roomId).participantKeys.length, 2);
  assert.equal(f.repository.getRoom(roomId).inviteToken, undefined);
});

test('unread messages, replies and favorites survive reload, remain owner-scoped and clear across tabs only through read cursors', async (t) => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1), bOtherTab = await f.connect(1);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey });
  await accepted(a, 'room:join', { roomId });
  const pushed = once(b, 'social:changed');
  const first = await accepted(a, 'chat:send', { roomId, type: 'text', content: '第一条私信' });
  await pushed;
  assert.equal((await accepted(b, 'social:list')).conversations[0].unreadCount, 1);
  assert.equal((await accepted(a, 'social:list')).conversations[0].unreadCount, 0);
  await accepted(b, 'room:join', { roomId });
  assert.equal((await accepted(b, 'social:list')).conversations[0].unreadCount, 1, 'joining alone must not mark background tabs read');
  const second = await accepted(a, 'chat:send', { roomId, content: '第二条私信' });
  const crossTab = once(bOtherTab, 'social:changed');
  await accepted(b, 'direct:read', { roomId, messageId: first.id });
  await crossTab;
  assert.equal((await accepted(bOtherTab, 'social:list')).conversations[0].unreadCount, 1, 'a late message stays unread');
  await accepted(b, 'direct:read', { roomId, messageId: second.id });
  await accepted(b, 'direct:read', { roomId, messageId: first.id });
  assert.equal((await accepted(bOtherTab, 'social:list')).conversations[0].unreadCount, 0);
  const reply = await accepted(b, 'chat:send', { roomId, content: '收到', replyToId: first.id });
  assert.equal(reply.replyTo.content, '第一条私信');
  await accepted(a, 'favorite:set', { publicKey: f.profiles[1].publicKey, favorite: true });
  await accepted(a, 'favorite:set', { publicKey: f.profiles[1].publicKey, favorite: true });
  assert.equal((await accepted(a, 'social:list')).favorites.length, 1);
  assert.equal((await accepted(b, 'social:list')).favorites.length, 0);
  f.profiles[1].userId = 'RenamedPerson';
  f.profiles[1].name = '改名后';
  await f.repository.writeQueue;
  const reloadFile = path.join(path.dirname(f.repository.dataFile), 'reload.json');
  fs.copyFileSync(f.repository.dataFile, reloadFile);
  const reloaded = new RoomRepository({ dataFile: reloadFile, resolveProfile: f.repository.resolveProfile });
  const userA = { id: `guest-${f.profiles[0].uuid}`, ...f.profiles[0] };
  assert.equal(reloaded.listFavorites(userA)[0].userId, 'RenamedPerson');
  assert.equal(reloaded.listDirects(userA)[0].unreadCount, 1);
  assert.equal(reloaded.listDirects(f.profiles[1])[0].unreadCount, 0);
  assert.equal(reloaded.getHistory(roomId).messages.length, 3);
  assert.equal(reloaded.openDirect(userA, f.profiles[1].publicKey).id, roomId);
  await reloaded.writeQueue;
  await accepted(a, 'favorite:set', { publicKey: f.profiles[1].publicKey, favorite: false });
  assert.equal((await accepted(a, 'social:list')).conversations.length, 1, 'unfavorite preserves conversation');
  await rejected(a, 'chat:recall', { roomId, messageId: reply.id });
  await accepted(b, 'chat:recall', { roomId, messageId: reply.id });
  assert.equal((await accepted(a, 'social:list')).conversations[0].unreadCount, 0);
  f.controller.adminDeleteUserData(f.profiles[1], { sockets: { sockets: new Map() }, to: () => ({ emit() {} }), emit() {} });
  assert.equal(f.repository.getRoom(roomId), null);
});

test('admin APIs authenticate, expose all direct history with lossless pagination, manage moments and show actual camera links', async (t) => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1), c = await f.connect(2);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey });
  await accepted(b, 'direct:open', { publicKey: f.profiles[2].publicKey });
  await accepted(a, 'room:join', { roomId });
  for (let index = 0; index < 55; index++) await accepted(a, 'chat:send', { roomId, content: `message ${index}` });
  for (const route of ['/directs', `/directs/${roomId}/messages`, '/moments', '/doodle-shares', '/push']) assert.equal((await f.api(route, { admin: false })).status, 401);
  assert.equal((await f.api('/push/messages', { admin: false, method: 'POST' })).status, 401);
  assert.equal((await f.api('/push/messages', { method: 'POST', headers: { 'x-admin-request': '' } })).status, 403);
  assert.equal((await (await f.api('/directs')).json()).items.length, 2);
  const response = await f.api(`/directs/${roomId}/messages`);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const recent = await response.json();
  assert.equal(recent.messages.length, 50); assert.equal(recent.hasMore, true);
  const older = await (await f.api(`/directs/${roomId}/messages?before=${recent.before}`)).json();
  assert.equal(older.messages.length, 5); assert.equal(older.hasMore, false);
  assert.equal(new Set([...older.messages, ...recent.messages].map((message) => message.id)).size, 55);
  assert.equal((await accepted(b, 'social:list')).conversations.find((item) => item.id === roomId).unreadCount, 55, 'admin viewing never consumes recipient unread state');
  assert.equal((await f.api('/directs/soul-harbor/messages')).status, 404);
  const moment = await f.moments.createMoment({ ownerUuid: f.profiles[0].uuid, text: '后台管理星语' });
  const comment = await f.moments.createComment(moment.id, f.profiles[1].uuid, { text: '管理评论' });
  assert.equal((await f.api(`/moments/${moment.id}`, { admin: false, method: 'DELETE' })).status, 401);
  const feed = await (await f.api('/moments')).json();
  assert.equal(feed.items[0].text, '后台管理星语'); assert.equal(feed.items[0].comments.length, 1);
  assert.equal((await f.api(`/moments/${moment.id}/comments/${comment.id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await f.api(`/moments/${moment.id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await (await f.api('/moments')).json()).total, 0);
  const share = await f.shares.createShare({ ownerUuid: f.profiles[0].uuid, title: '相机分享', style: 'comic', template: 'comic-cover', mimeType: 'image/png' }, Buffer.from('image'));
  f.reviews.push({ id: 'review-test', ownerUuid: f.profiles[0].uuid, shareId: share.id });
  const links = await (await f.api('/doodle-shares')).json();
  assert.equal(links.items[0].shareUrl, `/doodle/s/${share.id}`);
  const reviews = await (await f.api('/doodles')).json();
  assert.equal(reviews.items[0].shares[0].url, `/doodle/s/${share.id}`);
  assert.ok(f.audits.some((audit) => audit.action === 'direct.view'));
  assert.ok(f.audits.some((audit) => audit.action === 'moment.delete'));
  assert.equal((await accepted(c, 'social:list')).conversations.length, 0, 'empty conversations are not shown');
});

test('一起 limits consent, signaling, controls and annotations to the intended pair inside a direct room', async (t) => {
  const f = await fixture(t);
  const a = await f.connect(0),
    b = await f.connect(1),
    other = await f.connect(2);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey });
  await accepted(a, 'room:join', { roomId });
  await accepted(b, 'room:join', { roomId });
  const act = (s, op, data = {}) => accepted(s, 'together', { roomId, op, ...data });
  const people = await act(a, 'people');
  assert.deepEqual(people, [{ key: f.profiles[1].publicKey, name: f.profiles[1].name }]);
  const incoming = once(b, 'together:event');
  await act(a, 'invite', {
    target: people[0].key,
    mode: 'album',
    files: ['a', 'b'].map((name) => ({ name, size: 300, type: 'image/jpeg' }))
  });
  const [invite] = await incoming;
  const { id } = invite;
  assert.equal(invite.host, false);
  assert.equal(JSON.stringify(invite).includes(f.profiles[0].uuid), false);
  await rejected(other, 'together', { roomId, id, op: 'accept' });
  await rejected(a, 'together', { roomId, id, op: 'accept' });
  await rejected(a, 'together', { roomId, id, op: 'signal', signal: { type: 'offer', sdp: 'premature' } });
  const started = once(a, 'together:event');
  await act(b, 'accept', { id });
  assert.equal((await started)[0].kind, 'start');
  await act(b, 'ready', { id, epoch: 0 });
  await rejected(b, 'together', { roomId, id, op: 'change', index: 1, epoch: 0 });
  await act(a, 'ready', { id, epoch: 0 });
  await act(b, 'change', { id, epoch: 0, index: 1 });
  await rejected(a, 'together', { roomId, id, op: 'stroke', epoch: 0, points: [0, 0], at: 0 });
  await rejected(a, 'together', { roomId, id, op: 'stroke', epoch: 1, points: [-1, 2], at: 0 });
  const drawing = once(b, 'together:event');
  await act(a, 'stroke', { id, epoch: 1, points: [0, 0.5, 1, 1], at: 0, author: 1 });
  const [line] = await drawing;
  assert.equal(line.author, 0);
  assert.equal(line.index, 1);
  const ended = once(a, 'together:event');
  await accepted(b, 'room:leave');
  assert.equal((await ended)[0].kind, 'end');
  await rejected(a, 'together', { roomId, id, op: 'mark', epoch: 1, at: 2 });
});

test('一起 selects server catalog IDs and waits for both peers again after switching songs', async (t) => {
  const f = await fixture(t),
    a = await f.connect(0),
    b = await f.connect(1);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey });
  for (const socket of [a, b]) await accepted(socket, 'room:join', { roomId });
  const action = (socket, op, data = {}) => accepted(socket, 'together', { roomId, op, ...data });
  const { tracks } = await action(a, 'browse', { query: '莫扎特' });
  const invitation = once(b, 'together:event');
  await action(a, 'invite', { mode: 'online', target: f.profiles[1].publicKey, track: tracks[0].id });
  const [{ id }] = await invitation;
  await action(b, 'accept', { id });
  await rejected(b, 'together', { roomId, op: 'enqueue', id, track: 'https://example.net/untrusted' });
  await action(b, 'enqueue', { id, track: tracks[1].id });
  await rejected(a, 'together', { roomId, op: 'enqueue', id, track: tracks[1].id });
  await action(a, 'change', { id, epoch: 0, index: 1, autoplay: true });
  const events = [];
  a.on('together:event', (e) => events.push(e));
  await action(a, 'ready', { id, epoch: 1 });
  await rejected(b, 'together', { roomId, op: 'playback', id, epoch: 1, at: 1, playing: true });
  assert.deepEqual(
    events.map((e) => e.kind),
    ['ready']
  );
  await action(b, 'ready', { id, epoch: 1 });
  await action(a, 'clock', { id });
  assert.equal(events.at(-1).kind, 'playback');
  assert.equal(events.at(-1).playing, true);
  await action(a, 'leave', { id });
});

test('bottles remain anonymous until consent, reuse a direct and count acceptance once', async t => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1), c = await f.connect(2);
  const action = (socket, action, values) => accepted(socket, 'bottle:action', { action, ...values });
  const fresh = await action(a, 'cast', { body: '见字如面', token: 'request-1' });
  const id = fresh.item.id;
  assert.equal(fresh.left.cast, 19);
  assert.equal((await action(a, 'cast', { body: '见字如面', token: 'request-1' })).item.id, id);
  const empty = await rejected(a, 'bottle:action', { action: 'pick', token: 'request-2' });
  assert.equal(empty.code, 'BOTTLE_EMPTY');
  assert.equal(empty.error, '暂时没有新瓶子');
  assert.equal((await action(a, 'quota')).left.pick, 20);
  const picked = await action(b, 'pick', { token: 'request-3' });
  assert.equal(picked.left.pick, 19);
  assert.equal(picked.item.body, fresh.item.body);
  assert.doesNotMatch(JSON.stringify(picked), /Person1|person-1|用户1|11111111/);
  assert.equal((await action(a, 'list')).items[0].state, 'sea');
  assert.equal((await action(c, 'list')).items.length, 0);
  await rejected(c, 'bottle:action', { action: 'pick', token: 'request-4' });
  await rejected(c, 'bottle:action', { action: 'reply', body: 'wrong', id });
  await action(b, 'reply', { id, body: '收到了' });
  await rejected(b, 'bottle:action', { action: 'reply', body: 'again', id });
  await rejected(b, 'bottle:action', { action: 'accept', id });
  const inbox = await accepted(a, 'social:list');
  assert.equal(inbox.conversations.length, 0);
  assert.equal(inbox.notifications[0].unread, true);
  assert.doesNotMatch(JSON.stringify(inbox), /Person2|person-2|用户2|22222222/);
  await action(a, 'read', { id });
  assert.equal((await accepted(a, 'social:list')).notifications[0].unread, false);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey });
  await accepted(b, 'room:join', { roomId });
  const incoming = once(b, 'chat:message');
  assert.equal((await action(a, 'accept', { id })).item.roomId, roomId);
  assert.equal((await incoming)[0].bottle.reply, '收到了');
  assert.equal((await action(a, 'accept', { id })).item.roomId, roomId);
  assert.equal((await accepted(a, 'social:list')).notifications.length, 0);
  assert.equal((await accepted(b, 'social:list')).conversations[0].unreadCount, 1);
  assert.equal((await accepted(a, 'social:list')).conversations[0].unreadCount, 0);
  await rejected(c, 'bottle:action', { action: 'accept', id });
  await f.repository.writeQueue;
  const reloaded = new RoomRepository({ dataFile: f.repository.dataFile, resolveProfile: f.repository.resolveProfile });
  assert.equal(reloaded.getHistory(roomId).messages.length, 1);
  assert.equal(reloaded.getHistory(roomId).messages[0].bottle.body, '见字如面');
  assert.equal(reloaded.bottles.act(f.profiles[1], { action: 'list' }).data.items[0].roomId, roomId);
});

test('released bottles hide content, blocked contacts cannot match and moderation requires sign-in', async t => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1), c = await f.connect(2);
  const { item: { id } } = await accepted(a, 'bottle:action', { action: 'cast', token: 'request-1', body: 'sample' });
  await accepted(b, 'bottle:action', { action: 'pick', token: 'request-2' });
  await accepted(b, 'bottle:action', { action: 'release', id });
  await rejected(b, 'bottle:action', { action: 'pick', token: 'request-3' });
  await accepted(c, 'bottle:action', { action: 'pick', token: 'request-4' });
  await accepted(c, 'bottle:action', { action: 'report', id, reason: '广告' });
  assert.equal((await accepted(b, 'bottle:action', { action: 'list' })).items[0].body, '');
  await accepted(a, 'bottle:action', { action: 'cast', token: 'request-5', body: 'another' });
  await rejected(c, 'bottle:action', { action: 'pick', token: 'request-6' });
  assert.equal((await f.api('/bottle-reports', { admin: false })).status, 401);
  const { items } = await (await f.api('/bottle-reports')).json();
  assert.equal(items[0].body, 'sample');
  assert.equal((await f.api('/bottle-reports/' + items[0].id + '/remove', { method: 'POST' })).status, 204);
  assert.equal((await accepted(a, 'bottle:action', { action: 'list' })).items.find(item => item.id === id).state, 'removed');
});

test('20 casts and picks, UTC+8 reset, lease, cancellation and expiry', () => {
  const { Bottles } = require('./bottles');
  const bottles = new Bottles({ persist() {}, blocked: () => false });
  const a = { publicKey: 'a' }, b = { publicKey: 'b' }, c = { publicKey: 'c' };
  let now = Date.parse('2026-12-12T15:59:00Z');
  const run = (actor, action, values) => bottles.act(actor, { action, ...values }, now).data;
  const day = 86400000;
  for (let i = 0; i < 20; i++) {
    const token = 'request-' + i;
    assert.equal(run(a, 'cast', { token, body: 'test ' + i }).left.cast, 19 - i);
    assert.equal(run(b, 'pick', { token }).left.pick, 19 - i);
  }
  assert.throws(() => run(a, 'cast', { token: 'request-21', body: 'extra' }), /用完/);
  assert.throws(() => run(b, 'pick', { token: 'request-21' }), /用完/);
  // Existing daily usage can exceed the new limit on rollout.
  bottles.data.usage.find(u => u.key === 'a').cast.push({ token: 'legacy-cast' });
  bottles.data.usage.find(u => u.key === 'b').pick.push({ token: 'legacy-pick' });
  assert.deepEqual(run(a, 'quota').left, { cast: 0, pick: 20 });
  assert.deepEqual(run(b, 'quota').left, { cast: 20, pick: 0 });
  now += 60000;
  assert.equal(run(a, 'quota').left.cast, 20);
  assert.equal(run(b, 'quota').left.pick, 20);
  now += day;
  const { id } = run(c, 'pick', { token: 'request-22' }).item;
  assert.throws(() => run(b, 'reply', { id, body: 'late' }));
  run(c, 'reply', { id, body: 'hello' });
  run(c, 'cancel', { id });
  assert.throws(() => run(a, 'accept', { id }));
  now += 7 * day;
  assert.ok(run(a, 'list').items.every(item => !item.body));
  now += 30 * day;
  assert.equal(run(a, 'list').items.length, 0);
});

test('deletion is directional, enforces read-only history across devices and needs independent consent to restore', async t => {
  const f = await fixture(t);
  const [a, b, second, outsider] = await Promise.all([0, 1, 1, 2].map(i => f.connect(i)));
  const publicKey = f.profiles[1].publicKey;
  const { roomId } = await accepted(a, 'direct:open', { publicKey });
  for (const s of [a, b, second]) await accepted(s, 'room:open', { roomId });
  await accepted(a, 'favorite:set', { publicKey, favorite: true });
  await accepted(a, 'chat:send', { roomId, content: '保留历史' });
  await accepted(b, 'conversation:preferences', { roomId, muted:true, pinned:true });
  const [item] = (await accepted(second, 'social:list')).conversations;
  assert.ok(item.muted && item.pinned && item.unreadCount === 1);
  await rejected(outsider, 'conversation:contact', { roomId, remove:true });
  await accepted(a, 'conversation:contact', { roomId, remove:true });
  const mine = await accepted(a, 'social:list');
  assert.equal(mine.conversations.length + mine.favorites.length, 0);
  assert.equal(mine.relationships[0].removedByMe, true);
  await rejected(a, 'room:open', { roomId });
  await rejected(b, 'direct:open', { publicKey: f.profiles[0].publicKey });
  await rejected(b, 'together', { roomId, op:'people' });
  await rejected(second, 'chat:send', { roomId, content:'禁止发送' });
  assert.equal((await accepted(second, 'chat:history', { roomId })).messages.length, 1);
  assert.ok((await accepted(b, 'room:open', { roomId })).room.readOnly);
  await accepted(b, 'conversation:contact', { roomId, remove:true });
  assert.ok((await accepted(a, 'conversation:contact', { roomId, remove:false })).blocked);
  assert.equal((await accepted(b, 'conversation:contact', { roomId, remove:false })).blocked, false);
  assert.equal((await accepted(a, 'room:open', { roomId })).messages.length, 1);
  await accepted(a, 'chat:send', { roomId, content:'重新联系' });
});

test('discovery, membership, approval, group unread and leaving are separate', async t => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1);
  for (const hidden of [true,false]) for (const isPrivate of [true,false]) {
    const { id:roomId } = await accepted(a, 'rooms:create', { name:'新群', hidden, isPrivate });
    const list = await accepted(b, 'rooms:discover', {query:'新群'});
    assert.equal(list.some(g=>g.id===roomId), !hidden);
    assert.equal((await accepted(b, 'rooms:discover', { query:roomId }))[0].id, roomId);
    await accepted(a,'room:open',{roomId});
    await accepted(a,'chat:send',{roomId,content:'入群前'});
    await rejected(b, 'room:open', {roomId});
    assert.equal((await accepted(b,'social:list')).conversations.length,0);
    if (isPrivate) {
      await rejected(b, 'room:join', { roomId, inviteToken:f.repository.getRoom(roomId).inviteToken });
      await accepted(b,'room:access:request',{roomId});
      await accepted(b,'room:exit',{roomId,withdraw:true});
      await accepted(b,'room:access:request',{roomId,note:'入群说明'});
      const [app] = (await accepted(a,'social:list')).applications;
      assert.ok(app.unread && app.note === '入群说明');
      await accepted(a,'room:access:read',{roomId,id:app.id});
      assert.equal((await accepted(a,'social:list')).applications[0].unread,false);
      await accepted(a,'room:access:decide',{roomId,requesterId:app.id,decision:'approved'});
      assert.ok((await accepted(b,'social:list')).applications[0].unread);
    }
    await accepted(b,'room:join',{roomId});
    await rejected(b,'together',{roomId,op:'people'});
    const msg=await accepted(a,'chat:send',{roomId,content:'入群后'});
    assert.equal((await accepted(b,'social:list')).conversations[0].unreadCount,1);
    await accepted(b,'direct:read',{roomId,messageId:msg.id});
    assert.equal((await accepted(b,'social:list')).conversations[0].unreadCount,0);
    await accepted(b,'room:exit',{roomId});
    await rejected(b,'conversation:search',{roomId});
    await rejected(b,'chat:send',{roomId,content:'不可发送'});
  }
});

test('dismissing an application is local to each inbox and never hides the next decision or attempt', async t => {
  const f = await fixture(t);
  const owner = await f.connect(0), applicant = await f.connect(1), other = await f.connect(2);
  const secondDevice = await f.connect(0);
  const { id: roomId } = await accepted(owner, 'rooms:create', { name: '新星球', isPrivate: true });
  const inbox = async socket => (await accepted(socket, 'social:list')).applications;
  await accepted(applicant, 'room:access:request', { roomId });
  const [pending] = await inbox(owner);
  const dismiss = 'room:access:dismiss';
  await rejected(other, dismiss, pending);
  await accepted(applicant, dismiss, pending);
  assert.deepEqual(await inbox(applicant), []);
  assert.ok((await inbox(owner))[0].unread);
  const changed = once(secondDevice, 'social:changed');
  await accepted(owner, dismiss, pending);
  await changed;
  assert.deepEqual(await inbox(secondDevice), []);
  await f.repository.writeQueue;
  const restored = new RoomRepository({ dataFile: f.repository.dataFile });
  assert.equal(restored.getRoomAccessRecords(roomId)[0].status, 'pending');
  for (const profile of f.profiles.slice(0, 2)) {
    assert.deepEqual(restored.accessInbox({ id: 'guest-' + profile.uuid }), []);
  }
  await restored.writeQueue;
  await accepted(owner, 'room:access:decide', { roomId, requesterId: pending.id, decision: 'rejected' });
  await rejected(applicant, dismiss, pending);
  const [result] = await inbox(applicant);
  assert.ok(result.unread && result.status === 'rejected');
  assert.deepEqual(await inbox(owner), []);
  await accepted(applicant, dismiss, result);
  await accepted(applicant, 'room:access:request', { roomId });
  assert.ok((await inbox(owner))[0].unread);
  assert.equal((await inbox(applicant))[0].status, 'pending');
});

test('only the bottle owner can dismiss a reply and the original stays in history', async t => {
  const f = await fixture(t);
  const owner = await f.connect(0), reader = await f.connect(1);
  const { item: { id } } = await accepted(owner, 'bottle:action', { action: 'cast', body: '你好', token: 'request-1' });
  await accepted(reader, 'bottle:action', { action: 'pick', token: 'request-2' });
  await accepted(reader, 'bottle:action', { action: 'reply', id, body: '回信' });
  await rejected(reader, 'bottle:action', { action: 'dismiss', id });
  await accepted(owner, 'bottle:action', { action: 'dismiss', id });
  assert.deepEqual((await accepted(owner, 'social:list')).notifications, []);
  const [letter] = (await accepted(owner, 'bottle:action', { action: 'list' })).items;
  assert.equal(letter.reply, '回信');
  assert.equal(letter.unread, false);
  await accepted(owner, 'bottle:action', { action: 'accept', id });
});

test('self chat is unique, private, persistent and never unread or a removable relationship', async (t) => {
  const f = await fixture(t);
  const a = await f.connect(0), tab = await f.connect(0), b = await f.connect(1), admin = await f.connect(2, true);
  const [me, other] = f.profiles;
  const target = { publicKey: me.publicKey };
  const { roomId } = await accepted(a, 'direct:open', { ...target, participantKeys: [other.publicKey] });
  assert.equal((await accepted(tab, 'direct:open', target)).roomId, roomId);
  assert.deepEqual(f.repository.getRoom(roomId).participantKeys, [me.publicKey]);
  const pair = await accepted(a, 'direct:open', { publicKey: other.publicKey });
  assert.notEqual(pair.roomId, roomId);
  assert.equal((await accepted(b, 'direct:open', target)).roomId, pair.roomId);
  assert.equal((await accepted(a, 'social:list')).conversations.length, 0);
  const { room } = await accepted(a, 'room:join', { roomId });
  assert.equal(room.self, true);
  assert.equal(room.peer.publicKey, me.publicKey);
  assert.equal(room.name, '给自己');
  const payload = { roomId, content: '明天带相机', clientMessageId: 'same-attempt' };
  const first = await accepted(a, 'chat:send', payload);
  assert.equal((await accepted(a, 'chat:send', payload)).id, first.id);
  assert.equal(f.repository.getHistory(roomId).messages.length, 1);
  await rejected(a, 'conversation:contact', { roomId, remove: true });
  await rejected(a, 'favorite:set', { ...target, favorite: true });
  const { conversations, relationships } = await accepted(tab, 'social:list');
  assert.equal(relationships.length, 0);
  assert.equal(conversations.length, 1);
  assert.equal(conversations[0].preview, '明天带相机');
  assert.equal(conversations[0].self, true);
  assert.equal(conversations[0].unreadCount, 0);
  for (const socket of [b, admin]) {
    assert.equal((await accepted(socket, 'social:list')).conversations.length, 0);
    assert.equal(await accepted(socket, 'rooms:search', { query: roomId }), null);
    for (const event of ['room:join', 'chat:history', 'conversation:search', 'chat:send', 'direct:read']) {
      await rejected(socket, event, { roomId, content: '第三方' });
    }
  }
  await f.repository.writeQueue;
  const reload = new RoomRepository({ dataFile: f.repository.dataFile, resolveProfile: f.repository.resolveProfile });
  assert.equal(reload.openDirect(me, me.publicKey).id, roomId);
  assert.equal(reload.getHistory(roomId).messages[0].content, '明天带相机');
  assert.equal(reload.openDirect(me, other.publicKey).id, pair.roomId);
  await reload.writeQueue;
});

test('temporary loss recovers the same call, whiteboard and together session only for the confirmed page', async t => {
  const f = await fixture(t);
  const a = await f.connect(0), b = await f.connect(1);
  const { roomId } = await accepted(a, 'direct:open', { publicKey: f.profiles[1].publicKey });
  const open = async (s, resume, extra) => {
    const result = await accepted(s, 'room:open', { roomId, recovery: true, resume, ...extra });
    s.emit('room:confirmed', result.resume);
    return result;
  };
  const first = await open(a);
  await open(b);
  const join = { roomId, mode: 'audio', attemptId: 'attempt-one', cameraEnabled: false, microphoneEnabled: true };
  const call = await accepted(a, 'call:join', join);
  const { call: { id: callId }, selfId } = call;
  await accepted(b, 'call:join', join);
  await accepted(a, 'share:start', { roomId, callId, kind: 'whiteboard' });
  const invite = once(b, 'together:event');
  await accepted(a, 'together', { roomId, op: 'invite', target: f.profiles[1].publicKey, mode: 'album',
    files: [{ name: 'photo.jpg', size: 300, type: 'image/jpeg' }] });
  const [{ id }] = await invite;
  await accepted(b, 'together', { roomId, id, op: 'accept' });
  for (const s of [a,b]) await accepted(s, 'together', { roomId, id, op: 'ready', epoch: 0 });
  await accepted(a, 'together', { roomId, id, op: 'mark', epoch: 0, at: 0 });
  await accepted(b, 'together', { roomId, id, op: 'clock' });
  const waiting = once(b, 'together:event');
  a.io.reconnection(false);
  a.io.engine.close();
  assert.equal((await waiting)[0].kind, 'waiting');
  const state = await accepted(b, 'call:state', { roomId });
  assert.equal(state.call.participants.find(p => p.peerId === selfId).recovering, true);
  const other = await f.connect(0);
  await open(other, 'wrong-token');
  await rejected(other, 'call:join', join);
  await rejected(other, 'together', { roomId, id, op: 'clock' });
  const current = await f.connect(0);
  const resumed = once(current, 'together:event');
  const second = await open(current, first.resume);
  assert.notEqual(first.resume, second.resume);
  assert.equal(second.activity, id);
  const [event] = await resumed;
  assert.equal(event.kind, 'resumed');
  assert.equal(event.marks.length, 1);
  assert.equal(event.ready, 2);
  assert.equal((await accepted(current, 'share:state', { roomId, callId })).presentation.ownerId, selfId);
  const signal = once(current, 'call:signal');
  await accepted(b, 'call:signal', { roomId, callId, to: selfId, description: { type: 'offer', sdp: 'v=0' } });
  assert.equal((await signal)[0].callId, callId);
  await open(other, first.resume);
  await rejected(other, 'call:media', { ...join, callId });
  await accepted(current, 'call:media', { ...join, callId });
  const takeover = await f.connect(0);
  const third = await open(takeover, second.resume);
  assert.equal(third.activity, id);
  await rejected(current, 'call:media', { ...join, callId });
  await accepted(takeover, 'call:media', { ...join, callId });
  await accepted(takeover, 'room:leave');
  assert.equal((await accepted(b, 'call:state', { roomId })).call.participants.length, 1);
  await rejected(b, 'together', { roomId, id, op: 'clock' });
});
