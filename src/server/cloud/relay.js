const { randomInt, randomUUID, createHash } = require('node:crypto');
const { isIP } = require('node:net');
const { DEFAULT_STUN_URL } = require('../../constants/webrtc');

const LIMIT = 6;
const CODE_TTL = 10 * 60_000;
const ITEM_TTL = 24 * 60 * 60_000;
const uuid = (value) => typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);

// A common egress is only a discovery hint. Never grant access based on it.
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
  const visible = (a, b) => a !== b && a.net && a.net === b.net && a.visible && b.visible;
  const trusted = (a, b) => a.trust.has(b.key) && b.trust.has(a.key);
  const describe = (a, b) => ({
    id: b.socket.id,
    name: b.name,
    kind: b.kind,
    trusted: trusted(a, b),
    saved: a.trust.has(b.key),
    ...(a.room && a.room === b.room ? { key: b.key } : {})
  });
  function compatible(a, b) {
    return trusted(a, b) && [...((a.room || b.room)?.members || [])].every((m) => trusted(m, a.room ? b : a));
  }
  function nearby(a) {
    const list = [];
    for (const b of clients.values()) {
      if (!visible(a, b) || (a.room && a.room === b.room) || (a.room && b.room)) continue;
      list.push({ ...describe(a, b), trusted: compatible(a, b), count: b.room?.members.size || 0 });
      if (list.length >= 60) break;
    }
    a.socket.emit('nearby', list);
  }
  function refresh(net) {
    for (const p of clients.values()) if (net === p.net) nearby(p);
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
    for (const a of members)
      a.socket.emit('room', {
        id: room.id,
        code: room.code,
        members: members.map((b) => describe(a, b)),
        items: room.items
      });
  }
  function join(room, additions) {
    if (additions.some((p) => p.room) || (room?.members.size || 0) + additions.length > LIMIT) return false;
    if (!room) {
      room = { id: randomUUID(), members: new Set(), items: [] };
      rotate(room);
    }
    for (const p of additions) {
      room.members.add(p);
      p.room = room;
      p.invite = null;
    }
    sync(room);
    for (const net of new Set([...room.members].map((p) => p.net))) refresh(net);
    return true;
  }
  function leave(p) {
    const room = p.room;
    p.invite = null;
    p.room = null;
    if (room) {
      room.members.delete(p);
      p.socket.emit('room', null);
      sync(room);
      for (const net of new Set([...room.members].map((b) => b.net))) refresh(net);
    }
    refresh(p.net);
  }
  // An invitation is only valid for the exact group that was shown at the time.
  const groupKey = (p) => (p.room ? [p.room.id, ...[...p.room.members].map((m) => m.socket.id)].join(':') : null);
  function pair(a, b) {
    if (!visible(a, b) || (a.room && b.room)) return false;
    return a.room ? join(a.room, [b]) : b.room ? join(b.room, [a]) : join(null, [a, b]);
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
    const key = createHash('sha256').update(auth.secret).digest('hex');
    const p = {
      socket,
      key,
      net: network(socket),
      room: null,
      invite: null,
      trust: new Set(),
      name:
        String(auth.name || '设备')
          .replace(/[\p{C}]/gu, '')
          .slice(0, 24) || '设备',
      kind: ['phone', 'tablet'].includes(auth.kind) ? auth.kind : 'computer',
      visible: auth.visible !== false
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
    function trust(list) {
      p.trust = new Set(Array.isArray(list) ? list.slice(0, 40).filter((k) => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k)) : []);
    }
    trust(auth.trust);
    listen('trust', 20, (list) => {
      trust(list);
      sync(p.room);
      refresh(p.net);
    });
    listen('visible', 10, (on) => {
      p.visible = on === true;
      refresh(p.net);
    });
    listen('refresh', 10, () => nearby(p));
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
    listen('pair', 8, (id) => {
      const b = clients.get(id);
      if (p.room && p.room === b?.room) return;
      if (!b || !visible(p, b) || (p.room && b.room)) return warn('设备状态已变化，请刷新');
      if (compatible(p, b)) {
        if (!pair(p, b)) warn('房间已满');
        return;
      }
      if (b.invite?.until > now()) return warn('对方正在处理连接请求');
      const token = randomUUID();
      b.invite = { id: socket.id, token, from: groupKey(p), to: groupKey(b), until: now() + 30_000 };
      b.socket.emit('invite', { token, device: describe(b, p), count: p.room?.members.size || 0 });
      socket.emit('waiting', b.socket.id);
    });
    listen('answer', 12, (data) => {
      const ask = p.invite;
      if (!ask || ask.token !== data?.token) return warn('请求已失效');
      p.invite = null;
      const a = clients.get(ask.id);
      if (!a || ask.until <= now() || ask.from !== groupKey(a) || ask.to !== groupKey(p)) {
        a?.socket.emit('notice', '设备状态有变化，请重新配对');
        return warn('请求已失效');
      }
      if (data.accept !== true) return a.socket.emit('notice', '对方拒绝了配对');
      if (!pair(a, p)) {
        warn('配对失败，请刷新设备');
        a.socket.emit('notice', '配对失败，请刷新设备');
      }
    });
    listen('group', 6, (ids) => {
      if (!Array.isArray(ids) || !ids.length || ids.length > LIMIT) return;
      const targets = [...new Set(ids)].map((id) => clients.get(id));
      if (p.room && targets.every((b) => b?.room === p.room)) return;
      if (!targets.every((b) => b && !b.room && visible(p, b) && compatible(p, b))) return warn('已信任设备状态有变化，请刷新');
      if (!targets.every((a) => targets.every((b) => a === b || trusted(a, b)))) return warn('设备之间尚未互相信任，请逐台邀请');
      if (!join(p.room, p.room ? targets : [p, ...targets])) warn('房间已满，最多 6 台设备');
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
    refresh(p.net);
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
  return () => clearInterval(timer);
}
module.exports = { mountRelay };
