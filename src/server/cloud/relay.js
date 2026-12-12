const { randomInt, randomUUID } = require('node:crypto');
const { isIP } = require('node:net');
const { DEFAULT_STUN_URL } = require('../../constants/webrtc');

const LIMIT = 6;
const CODE_TTL = 10 * 60_000;
const ITEM_TTL = 24 * 60 * 60_000;
const uuid = (value) => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);

// A common egress only selects candidates for the local WebRTC check.
function network(socket) {
  let ip = socket.handshake.address.replace(/^::ffff:/, '');
  if (ip === '127.0.0.1' || ip === '::1') {
    const headers = socket.handshake.headers;
    const last = String(headers['x-forwarded-for'] || headers['x-real-ip'] || '')
      .split(',')
      .pop()
      .trim();
    if (isIP(last)) ip = last;
    else if (process.env.NODE_ENV === 'production' && !/^(localhost|127\.0\.0\.1)(:|$)/.test(headers.host || '')) return null;
  }
  return ip;
}

// Only presence, signaling and an ordered index live here. Peers fetch the actual
// text, file descriptions and bytes over their encrypted WebRTC data channels.
function mountRelay(io, now = Date.now) {
  const ns = io.of('/relay');
  const clients = new Map();
  const codes = new Map();
  const attempts = new Map();
  const stun = (process.env.WEBRTC_STUN_URLS || DEFAULT_STUN_URL)
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^stuns?:\S+$/.test(x));
  const deviceName = (value) =>
    typeof value === 'string'
      ? value
          .replace(/[\p{C}]/gu, '')
          .trim()
          .slice(0, 24)
      : '';
  const probes = new Map();

  // A code-only room and members who joined by code never advertise access.
  // Both peers must return the OTHER nonce, exchanged over a host-only channel.
  function finish(probe) {
    if (!probes.delete(probe.id)) return;
    clearTimeout(probe.timer);
    for (const peer of probe.peers) {
      peer.probes.delete(probe);
      peer.socket.emit('probeEnd', probe.id);
    }
  }
  function stopLocal(p) {
    p.local = false;
    for (const probe of p.probes) finish(probe);
  }
  function discover(p) {
    if (!p.net || p.room) return;
    stopLocal(p);
    p.local = true;
    const tried = new Set();
    for (const b of clients.values()) {
      if (p === b || !b.local || p.net !== b.net || b.probes.size >= LIMIT || b.room?.members.size >= LIMIT) continue;
      if (b.room && tried.has(b.room)) continue;
      if (b.room) tried.add(b.room);
      const probe = { id: randomUUID(), peers: [p, b], tokens: [randomUUID(), randomUUID()], verified: new Set() };
      probe.timer = setTimeout(() => finish(probe), 10000);
      probe.timer.unref();
      probes.set(probe.id, probe);
      probe.peers.forEach((peer, index) => {
        peer.probes.add(probe);
        peer.socket.emit('probe', { id: probe.id, token: probe.tokens[index], offer: index === 0 });
      });
      if (p.probes.size >= LIMIT) break;
    }
  }
  function rotate(room) {
    let code;
    do {
      code = String(randomInt(100000, 1000000));
    } while (codes.has(code));
    codes.delete(room.code);
    room.code = code;
    room.expires = now() + CODE_TTL;
    codes.set(code, room);
  }
  function sync(room) {
    if (!room) return;
    const members = [...room.members];
    if (!members.length) {
      codes.delete(room.code);
      return;
    }
    const snapshot = {
      id: room.id,
      code: room.code,
      local: room.local,
      members: members.map(({ socket, name, kind }) => ({ id: socket.id, name, kind })),
      items: room.items
    };
    for (const a of members) a.socket.emit('room', snapshot);
  }
  function join(room, additions, local = false) {
    if (additions.some((p) => p.room) || (room?.members.size || 0) + additions.length > LIMIT) return false;
    if (!room) {
      room = { id: randomUUID(), local, members: new Set(), items: [] };
      rotate(room);
    }
    for (const p of additions) {
      room.members.add(p);
      p.room = room;
      if (!local) stopLocal(p);
    }
    sync(room);
    return true;
  }
  function leave(p) {
    stopLocal(p);
    const room = p.room;
    p.room = null;
    if (room) {
      room.members.delete(p);
      p.socket.emit('room', null);
      sync(room);
    }
  }
  ns.use((socket, next) => {
    const { origin, host } = socket.handshake.headers;
    if (origin) {
      try {
        if (new URL(origin).hostname !== new URL('http://' + host).hostname) return next(new Error('来源无效'));
      } catch {
        return next(new Error('来源无效'));
      }
    }
    if (!uuid(socket.handshake.auth?.secret)) return next(new Error('设备标识无效'));
    next();
  });
  ns.on('connection', (socket) => {
    const auth = socket.handshake.auth;
    const p = {
      socket,
      net: network(socket),
      room: null,
      local: false,
      probes: new Set(),
      name: deviceName(auth.name) || '设备',
      kind: ['phone', 'tablet'].includes(auth.kind) ? auth.kind : 'computer'
    };
    clients.set(socket.id, p);
    const warn = (reason) => socket.emit('notice', reason);
    const rates = new Map();
    function listen(event, max, handler) {
      socket.on(event, (data) => {
        const stamp = now();
        let rate = rates.get(event);
        if (!rate || stamp >= rate.end) {
          rate = { end: stamp + 10_000, count: 0 };
          rates.set(event, rate);
        }
        if (++rate.count > max) {
          if (rate.count === max + 1) warn('操作过于频繁，请稍后重试');
          return;
        }
        handler(data);
      });
    }
    listen('rename', 20, (value) => {
      const name = deviceName(value);
      if (!name) return warn('请输入本机名称');
      p.name = name;
      sync(p.room);
    });
    listen('discover', 10, (enabled) => {
      if (enabled === true) discover(p);
      // A simultaneous automatic match must not override explicit code entry.
      else if (p.local && p.room) leave(p);
      else stopLocal(p);
    });
    listen('probeSignal', 150, (data) => {
      const probe = probes.get(data?.id);
      if (!probe || !p.probes.has(probe)) return;
      const other = probe.peers.find((peer) => peer !== p);
      if (typeof data.token === 'string') {
        if (data.token !== probe.tokens[probe.peers.indexOf(other)]) return;
        probe.verified.add(p);
        if (probe.verified.size !== 2) return;
        finish(probe);
        if (p.room && other.room) return;
        const room = p.room || other.room;
        if (
          !join(
            room,
            probe.peers.filter((peer) => !peer.room),
            true
          )
        )
          return warn('房间已满');
        return;
      }
      if (JSON.stringify(data).length > 24000) return;
      const { description, candidate } = data;
      if (typeof description?.sdp === 'string' && description.sdp.length < 16000) {
        other.socket.emit('probeSignal', { id: probe.id, description });
      } else if (typeof candidate?.candidate === 'string' && candidate.candidate.length < 1000) {
        other.socket.emit('probeSignal', { id: probe.id, candidate });
      }
    });
    listen('create', 5, () => {
      if (!p.room) join(null, [p]);
    });
    listen('leave', 10, () => leave(p));
    listen('join', 8, (code) => {
      if (p.room) return;
      const bucket = p.net || socket.handshake.address;
      let rate = attempts.get(bucket);
      if (!rate || rate.until <= now()) {
        rate = { until: now() + 60_000, count: 0 };
        attempts.set(bucket, rate);
      }
      if (rate.count >= 10) return warn('尝试次数过多，请一分钟后再试');
      const room = codes.get(code);
      if (!room || room.expires <= now()) {
        rate.count++;
        return warn('配对码无效或已过期');
      }
      if (!join(room, [p])) warn('房间已满，最多 6 台设备');
    });
    listen('signal', 300, (data) => {
      const b = clients.get(data?.to);
      if (!b || b === p || !p.room || b.room !== p.room || data.room !== p.room.id) return;
      const signal = data.signal;
      if (!signal || typeof signal !== 'object') return;
      if (signal.retry !== true && typeof signal.description?.sdp !== 'string' && typeof signal.candidate?.candidate !== 'string') return;
      try {
        if (JSON.stringify(signal).length > 24000) return;
      } catch {
        return;
      }
      b.socket.emit('signal', { room: p.room.id, from: socket.id, signal });
    });
    listen('publish', 30, (data) => {
      const r = p.room;
      if (!r || data?.room !== r.id || !uuid(data.id) || typeof data.digest !== 'string' || !/^[0-9a-f]{64}$/.test(data.digest)) return;
      if (r.items.some((i) => i.id === data.id)) return;
      r.items.unshift({ id: data.id, digest: data.digest, by: socket.id, name: p.name, time: now(), pin: false });
      if (r.items.length > 100)
        r.items.splice(
          r.items.findLastIndex((i) => !i.pin),
          1
        );
      sync(r);
    });
    listen('edit', 20, (data) => {
      const r = p.room;
      if (!r || data?.room !== r.id) return;
      const item = r.items.find((i) => i.id === data.id);
      if (!item) return;
      if (data.remove === true) r.items.splice(r.items.indexOf(item), 1);
      else if (typeof data.pin === 'boolean') {
        if (data.pin && r.items.filter((i) => i.pin).length >= 20) return warn('最多置顶 20 条');
        item.pin = data.pin;
      }
      sync(r);
    });
    socket.on('disconnect', () => {
      clients.delete(socket.id);
      leave(p);
    });
    socket.emit('ready', { stun });
  });
  const timer = setInterval(() => {
    for (const [bucket, rate] of attempts) if (rate.until <= now()) attempts.delete(bucket);
    for (const room of [...codes.values()]) {
      const expired = room.expires <= now();
      if (expired) rotate(room);
      const before = room.items.length;
      room.items = room.items.filter((i) => i.pin || i.time + ITEM_TTL > now());
      if (expired || before !== room.items.length) sync(room);
    }
  }, 5000);
  timer.unref();
  return () => {
    clearInterval(timer);
    for (const probe of probes.values()) finish(probe);
  };
}
module.exports = { mountRelay };
