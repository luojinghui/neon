const express = require('express');
const { photoLimits } = require('../../lib/fireworksBackdrop');
const { createStore, owns, shot } = require('./store');

function mountFireworks(app, io, store = createStore()) {
  const api = express.Router();
  const channel = io.of('/fireworks');
  const rooms = new Map();
  const limits = new Map();

  // alone 告诉观看的人：场次散了，但作品还在，可以自己看。
  function close(id, reason, alone = false) {
    const room = rooms.get(id);
    if (!room) return;
    rooms.delete(id);
    for (const member of [...room.members]) {
      member.emit('ended', reason, alone);
      member.disconnect();
    }
  }
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  function crowded(ip) {
    const current = Date.now();
    const limit = limits.get(ip);
    if (!limit || limit.reset <= current) limits.set(ip, { reset: current + 60000, count: 0 });
    return ++limits.get(ip).count > 30;
  }
  // Six full packed portraits occupy 576 KiB, plus messages, signature and beats.
  api.post('/', express.json({ limit: '640kb' }), async (req, res, next) => {
    try {
      if (crowded(req.ip)) return res.sendStatus(429);
      res.status(201).json(await store.create(req.body));
    } catch (error) {
      next(error);
    }
  });
  // Backdrop and card photos have their own limit. They stay unreadable until a link claims them.
  api.post('/photo', express.raw({ type: ['image/webp', 'image/jpeg'], limit: photoLimits.bytes }), async (req, res, next) => {
    try {
      if (crowded(req.ip)) return res.sendStatus(429);
      res.status(201).json({ photo: await store.savePhoto(req.body) });
    } catch (error) {
      next(error);
    }
  });
  api.get(['/:id/photo', '/:id/:slot/photo'], async (req, res, next) => {
    try {
      const { id, slot } = req.params;
      if (slot && slot !== 'card') return res.sendStatus(404);
      const photo = await store.readPhoto(id, slot);
      if (!photo) return res.sendStatus(404);
      res.set({ 'Content-Type': photo.type, 'X-Content-Type-Options': 'nosniff' }).send(photo.data);
    } catch (error) {
      next(error);
    }
  });
  api.get('/:id', async (req, res, next) => {
    try {
      const entry = await store.read(req.params.id);
      if (!entry) return res.sendStatus(404);
      const { show, card, expires, kind } = entry;
      res.json({ show, card, expires, kind });
    } catch (error) {
      next(error);
    }
  });
  api.delete('/:id', async (req, res, next) => {
    try {
      if (!(await store.revoke(req.params.id, req.get('X-Fireworks-Key')))) return res.sendStatus(403);
      close(req.params.id, '邀请已撤销');
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  });
  api.use((err, _req, res, _next) => {
    res.sendStatus(err.name === 'ZodError' || err.status === 400 ? 400 : err.status === 413 ? 413 : 500);
  });
  app.use('/api/fireworks', api);
  // The admin console lists and removes links without the creator's key.
  app.locals.fireworks = {
    list: async () => (await store.list()).map((item) => ({ ...item, online: rooms.get(item.id)?.members.size ?? 0 })),
    remove: async (id) => {
      if (!(await store.discard(id))) return false;
      close(id, '邀请已失效');
      return true;
    }
  };

  channel.on('connection', async (socket) => {
    const { id, key } = socket.handshake.auth;
    const reject = (reason, alone = false) => {
      socket.emit('ended', reason, alone);
      socket.disconnect();
    };
    let entry;
    try {
      entry = await store.read(id);
    } catch {
      return reject('暂时无法进入，请稍后重试');
    }
    if (!socket.connected) return;
    if (entry?.kind !== 'room') return reject('邀请已失效');
    const owner = owns(entry, key);
    let room = rooms.get(id);
    if (!room) {
      room = { members: new Set(), host: null, start: 0, wished: 0, expires: entry.expires, deadline: Date.now() + 60000 };
      rooms.set(id, room);
    }
    if (owner && room.host) {
      room.host.emit('ended', '已在另一窗口打开');
      room.host.disconnect();
    }
    // Reserve the creator's seat even when the recipient opens the link first.
    if (!owner && room.members.size > Number(!!room.host)) return reject('已有一位观众加入', true);
    room.members.add(socket);
    socket.join(id);
    if (owner) room.host = socket;
    const refresh = () =>
      channel.to(id).emit('state', {
        members: [...room.members].map((s) => s.id),
        host: room.host?.id || '',
        start: room.start,
        wished: room.wished,
        now: Date.now()
      });
    refresh();
    const waits = entry.show.version === 2;
    let lastShot = 0;
    socket.on('shot', (input) => {
      const now = Date.now();
      if (now >= room.expires || now - lastShot < 175) return;
      lastShot = now;
      const parsed = shot.safeParse(input);
      if (parsed.success) channel.to(id).emit('shot', { ...parsed.data, seed: Math.random(), at: now });
    });
    socket.on('start', () => {
      if (room.host !== socket || room.members.size !== 2 || room.start > Date.now() || Date.now() >= room.expires) return;
      room.start = Date.now() + 3000;
      room.wished = 0;
      refresh();
    });
    // The show waits for a wish. Either viewer can grant it, and only the first one counts.
    socket.on('wish', () => {
      if (!waits || !room.start || room.wished || room.start > Date.now() || Date.now() >= room.expires) return;
      room.wished = Date.now();
      refresh();
    });
    socket.on('remove', (memberId) => {
      if (room.host !== socket) return;
      const guest = [...room.members].find((s) => s.id === memberId && s !== socket);
      if (!guest) return;
      guest.emit('ended', '你已被移出本场');
      guest.disconnect();
    });
    socket.on('disconnect', () => {
      room.members.delete(socket);
      if (room.host === socket) {
        room.host = null;
        room.deadline = Date.now() + 60000;
      }
      if (rooms.get(id) === room) refresh();
    });
  });

  const timer = setInterval(() => {
    for (const [id, room] of rooms) {
      if (room.expires <= Date.now()) close(id, '邀请已过期');
      else if (!room.host && room.deadline <= Date.now()) close(id, '对方暂未加入', true);
    }
    for (const [ip, limit] of limits) if (limit.reset <= Date.now()) limits.delete(ip);
  }, 1000);
  const cleanup = () => store.cleanup().catch((error) => console.error('Fireworks cleanup failed', error.message));
  const expiry = setInterval(cleanup, 3600000);
  timer.unref();
  expiry.unref();
  void cleanup();
  return () => {
    clearInterval(timer);
    clearInterval(expiry);
  };
}
module.exports = { mountFireworks };
