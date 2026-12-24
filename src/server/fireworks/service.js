const express = require('express');
const { photoLimits } = require('../../lib/fireworksBackdrop');
const { createStore } = require('./store');

function mountFireworks(app, store = createStore()) {
  const api = express.Router();
  const limits = new Map();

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
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  });
  api.use((err, _req, res, _next) => {
    res.sendStatus(err.name === 'ZodError' || err.status === 400 ? 400 : err.status === 413 ? 413 : 500);
  });
  app.use('/api/fireworks', api);
  app.locals.fireworks = { list: store.list, remove: store.discard };
  const timer = setInterval(() => {
    for (const [ip, limit] of limits) if (limit.reset <= Date.now()) limits.delete(ip);
  }, 60000);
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
