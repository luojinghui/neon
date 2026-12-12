const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { Server } = require('socket.io');
const { io } = require('socket.io-client');
const { mountRelay } = require('./relay');

function event(socket, name, match = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, listener);
      reject(Error('timeout ' + name));
    }, 3000);
    const listener = (value) => {
      if (match(value)) {
        clearTimeout(timer);
        socket.off(name, listener);
        resolve(value);
      }
    };
    socket.on(name, listener);
  });
}
async function fixture(t) {
  const server = new Server({ transports: ['websocket'] });
  let time = Date.now();
  const cleanup = mountRelay(server, () => time);
  const http = require('node:http').createServer();
  server.attach(http);
  await new Promise((resolve, reject) => http.on('error', reject).listen(0, '127.0.0.1', resolve));
  const clients = [];
  t.after(() => {
    for (const c of clients) c.close();
    cleanup();
    return server.close();
  });
  async function client(name, ip = '192.0.2.1', options = {}) {
    const s = io('http://127.0.0.1:' + http.address().port + '/relay', {
      transports: ['websocket'],
      auth: { name, secret: randomUUID(), ...options },
      extraHeaders: { 'x-real-ip': ip },
      reconnection: false
    });
    clients.push(s);
    await event(s, 'ready');
    return s;
  }
  return {
    client,
    advance: (ms) => {
      time += ms;
    }
  };
}
async function command(c, action, data, response = 'room', match) {
  const next = event(c, response, action === 'leave' ? (room) => room === null : match);
  c.emit(action, data);
  return next;
}

test('nearby requires consent, same network and mutual visibility, trust is opt-in', async (t) => {
  const { client } = await fixture(t);
  const a = await client('a'),
    b = await client('b');
  await client('c', '192.0.2.2');
  await client('d', undefined, { visible: false });
  const nearby = await command(a, 'refresh', null, 'nearby');
  assert.deepEqual(
    nearby.map((m) => m.name),
    ['b']
  );
  assert.equal(nearby[0].key, undefined);
  assert.match(await command(a, 'group', [b.id], 'notice'), /信任/);
  let invite = event(b, 'invite');
  a.emit('pair', b.id);
  const denied = event(a, 'notice', (text) => text.includes('拒绝'));
  b.emit('answer', { token: (await invite).token, accept: false });
  await denied;
  invite = event(b, 'invite');
  a.emit('pair', b.id);
  const room = await command(b, 'answer', { token: (await invite).token, accept: true });
  assert.equal(room.members.length, 2);
  assert.ok(room.members.every((m) => !m.saved));
  await command(a, 'trust', [room.members.find((m) => m.name === 'b').key]);
  const mutual = await command(b, 'trust', [room.members.find((m) => m.name === 'a').key], 'room', (r) => r.members.some((m) => m.trusted));
  assert.ok(mutual.members.find((m) => m.name === 'a').trusted);
  await command(a, 'leave');
  await command(b, 'leave');
  const next = await command(a, 'group', [b.id]);
  assert.notEqual(next.id, room.id);
});

test('shared code, scoped signaling and history survive creator leaving, last departure destroys room', async (t) => {
  const { client } = await fixture(t);
  const a = await client('a'),
    b = await client('b'),
    c = await client('c', '192.0.2.2'),
    outside = await client('other');
  const { code, id } = await command(a, 'create');
  assert.match(code, /^\d{6}$/);
  await command(b, 'join', code);
  const room = await command(c, 'join', code);
  assert.equal(room.members.length, 3);
  const received = [];
  b.on('signal', (data) => received.push(data));
  outside.emit('signal', { room: id, to: b.id, signal: { retry: true } });
  await command(outside, 'refresh', null, 'nearby');
  const signal = event(b, 'signal', (data) => data.from === a.id);
  a.emit('signal', { room: id, to: b.id, signal: { retry: true } });
  await signal;
  assert.equal(received.length, 1);
  const key = randomUUID();
  const text = 'private contents';
  const updated = await command(a, 'publish', { room: id, id: key, digest: createHash('sha256').update(text).digest('hex'), text });
  assert.equal(JSON.stringify(updated).includes(text), false);
  const left = event(b, 'room', (room) => room.members.length === 2);
  a.close();
  assert.equal((await left).items.length, 1);
  assert.equal((await command(b, 'edit', { room: id, id: key, pin: true }, 'room', (r) => r.items[0]?.pin)).items[0].pin, true);
  assert.equal((await command(c, 'edit', { room: id, id: key, remove: true }, 'room', (r) => !r.items.length)).items.length, 0);
  await command(b, 'leave');
  await command(c, 'leave');
  assert.match(await command(outside, 'join', code, 'notice'), /过期/);
});

test('expired codes cannot be used, losing discovery does not kick established members', async (t) => {
  const { client, advance } = await fixture(t);
  const a = await client('a'),
    b = await client('b'),
    c = await client('c');
  const room = await command(a, 'create');
  await command(b, 'join', room.code);
  assert.deepEqual(await command(a, 'visible', false, 'nearby'), []);
  advance(601000);
  assert.match(await command(c, 'join', room.code, 'notice'), /过期/);
  assert.equal((await command(b, 'trust', [])).members.length, 2);
});

test('pairing consent is bound to the original group and a room accepts at most six devices', async (t) => {
  const { client } = await fixture(t);
  const a = await client('a'),
    b = await client('b'),
    c = await client('c');
  const { code } = await command(a, 'create');
  const invite = event(b, 'invite');
  a.emit('pair', b.id);
  const { token } = await invite;
  await command(c, 'join', code);
  assert.match(await command(b, 'answer', { token, accept: true }, 'notice'), /失效/);
  for (const name of ['d', 'e', 'f', 'g']) await command(await client(name), 'join', code);
  assert.match(await command(b, 'join', code, 'notice'), /已满/);
});
