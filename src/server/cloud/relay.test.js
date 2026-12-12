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

async function probe(a, b) {
  const pair = Promise.all([event(a, 'probe'), event(b, 'probe')]);
  a.emit('discover', true);
  b.emit('discover', true);
  const [first, second] = await pair;
  assert.equal(first.id, second.id);
  assert.notEqual(first.token, second.token);
  return [first, second];
}

test('local discovery joins after both peers exchange nonces, rename synchronizes, explicit leave stops discovery', async (t) => {
  const { client } = await fixture(t);
  const a = await client('a'),
    b = await client('b'),
    c = await client('c', '192.0.2.2');
  const unexpected = [];
  c.on('probe', () => unexpected.push('foreign probe'));
  c.emit('discover', true);
  const [first, second] = await probe(a, b);
  const rooms = [];
  a.on('room', (r) => rooms.push(r));
  a.emit('probeSignal', first);
  b.emit('probeSignal', first);
  c.emit('probeSignal', second);
  await command(b, 'join', '000000', 'notice');
  assert.equal(rooms.length, 0);
  const room = await command(a, 'probeSignal', second);
  assert.equal(room.local, true);
  assert.equal(room.members.length, 2);
  const renamed = await command(b, 'rename', '   my\n phone   ', 'room', (r) => r.members.some((m) => m.name === 'my phone'));
  assert.equal(renamed.id, room.id);
  assert.match(await command(b, 'rename', '  ', 'notice'), /名称/);
  await command(a, 'leave');
  a.on('probe', () => unexpected.push('rejoined'));
  const d = await client('d');
  await command(d, 'discover', true, 'probe');
  await command(a, 'join', '000000', 'notice');
  assert.deepEqual(unexpected, []);
});

test('creating a code cancels pending local checks and prevents same-network access without the code', async (t) => {
  const { client } = await fixture(t);
  const a = await client('a'),
    b = await client('b');
  const [first, second] = await probe(a, b);
  const room = await command(a, 'create');
  assert.equal(room.local, false);
  let leaked = false;
  a.on('probe', () => {
    leaked = true;
  });
  b.on('room', () => {
    leaked = true;
  });
  b.emit('probeSignal', first);
  a.emit('probeSignal', second);
  b.emit('discover', true);
  assert.match(await command(b, 'join', '000000', 'notice'), /无效/);
  assert.equal(leaked, false);
  assert.equal((await command(b, 'join', room.code)).id, room.id);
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
  await command(outside, 'join', '000000', 'notice');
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

test('expired codes are rejected, existing members stay connected and room size is limited', async (t) => {
  const { client, advance } = await fixture(t);
  const a = await client('a');
  const room = await command(a, 'create');
  for (const name of ['b', 'c', 'd', 'e', 'f']) await command(await client(name), 'join', room.code);
  const outside = await client('outside');
  assert.match(await command(outside, 'join', room.code, 'notice'), /已满/);
  advance(601000);
  assert.match(await command(outside, 'join', room.code, 'notice'), /过期/);
  assert.equal((await command(a, 'rename', 'host', 'room', (r) => r.members[0].name === 'host')).members.length, 6);
});

test('code attempts are limited across sockets on the same network', async (t) => {
  const { client, advance } = await fixture(t);
  const room = await command(await client('host'), 'create');
  for (const name of ['one', 'two']) {
    const peer = await client(name);
    for (let i = 0; i < 5; i++) assert.match(await command(peer, 'join', '000000', 'notice'), /无效/);
  }
  const next = await client('next');
  assert.match(await command(next, 'join', room.code, 'notice'), /次数/);
  advance(61000);
  assert.equal((await command(next, 'join', room.code)).id, room.id);
});
