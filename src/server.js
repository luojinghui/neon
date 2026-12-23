const express = require('express');
const { mountRelay } = require('./server/cloud/relay');
const { mountFireworks } = require('./server/fireworks/service');
const http = require('http');
const next = require('next');
const { Server } = require('socket.io');
const chatController = require('./server/controller/chatController');
const islandController = require('./server/controller/islandController');
const { mountAdminController } = require('./server/controller/adminController');
const { authenticateCookieHeader } = require('./server/admin/auth');
const { doodleShareRepository } = require('./server/doodle/shareRepository');
const { doodleReviewRepository } = require('./server/doodle/reviewRepository');
const { momentRepository } = require('./server/moment/momentRepository');
const { islandRepository } = require('./server/island/islandRepository');
const { plazaRepository } = require('./server/cloud/plazaRepository');
const { connectDB } = require('./server/models');
const { createMcpRouter } = require('./server/mcp/http');
const { createPushRouter } = require('./server/push/routes');

const dev = process.env.NODE_ENV !== 'production';
const nextApp = next({ dev });
const handle = nextApp.getRequestHandler();
const app = express();
// A 500 MiB upload on a 10 Mbps uplink exceeds Node's five-minute default.
// Keep the header deadline and bound the total time for receiving the body.
const server = http.createServer({ requestTimeout: 30 * 60 * 1000 }, app);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const io = new Server(server, {
  path: '/im',
  ...(allowedOrigins.length > 0 ? { cors: { origin: allowedOrigins } } : {})
});
const port = Number.parseInt(process.env.APP_PORT || '3000', 10);
const host = process.env.APP_HOST || '127.0.0.1';
const releaseId = process.env.NEON_RELEASE_ID || 'development';
const doodleCleanupTimer = setInterval(() => {
  Promise.resolve()
    .then(() => Promise.all([doodleShareRepository.cleanupExpired(), doodleReviewRepository.cleanupExpired()]))
    .catch((error) => {
      console.error('Doodle cleanup failed:', error.message);
    });
}, 60 * 60 * 1000);
doodleCleanupTimer.unref();

// Reclaim files before removing expired records. Reads enforce expiry independently.
const cleanupPlaza = () => {
  if (!process.env.MONGODB_URI) return;
  return connectDB().then(() => plazaRepository.cleanupExpired()).catch(error => console.error('Plaza cleanup failed:', error.message));
};
const plazaCleanupTimer = setInterval(cleanupPlaza, 15 * 60 * 1000);
plazaCleanupTimer.unref();

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('APP_PORT must be an integer between 1 and 65535');
}

server.on('error', (error) => {
  console.error('Server failed:', error);
  process.exit(1);
});

nextApp
  .prepare()
  .then(() => {
    void cleanupPlaza();
    const stopPollScheduler = chatController.startPollScheduler(io);
    const driftCleanup = setInterval(chatController.expireBottles, 60 * 60 * 1000);
    driftCleanup.unref();
    server.once('close', () => clearInterval(driftCleanup));
    server.once('close', stopPollScheduler);

    io.use(async (socket, nextSocket) => {
      try {
        socket.data.admin = await authenticateCookieHeader(socket.handshake.headers.cookie || '');
      } catch (error) {
        socket.data.admin = null;
        console.error('Socket admin session could not be verified:', error.message);
      }
      nextSocket();
    });

    // wss服务
    io.on('connection', (socket) => {
      chatController.onSocket(socket, io);
      islandController.onSocket(socket, io);
    });

    const notes = require('./server/notes/routes').createNotesRouter();
    app.locals.notes = notes;
    app.use('/api/notes', notes);
    server.once('close', notes.close);
    mountAdminController(app, io);
    server.once('close', mountRelay(io));
    server.once('close', mountFireworks(app, io));
    app.use('/api/push', createPushRouter());
    chatController.mountCallSharing(app, io);
    chatController.mountGameRoutes(app, io);
    const mcpRouter = createMcpRouter();
    app.use('/mcp', mcpRouter);
    server.once('close', () => { void mcpRouter.close?.(); });

    app
      .all('/api/cloud', (req, res, nextRoute) => {
        if (req.method !== 'POST' && req.method !== 'OPTIONS') return nextRoute();

        res.set({
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type'
        });
        if (req.method === 'OPTIONS') return res.status(204).end();

        return nextRoute();
      })
      .get('/healthz', (_req, res) =>
        res.status(200).json({ status: 'ok', releaseId })
      )
      .use('/uploads/doodle', express.static(doodleShareRepository.uploadDirectory, { index: false, redirect: false, maxAge: 0 }))
      .use('/uploads/moments', express.static(momentRepository.uploadDirectory, { fallthrough: true, maxAge: '1h' }))
      .use('/uploads/islands', express.static(islandRepository.uploadDirectory, { fallthrough: true, maxAge: '1h' }))
      .use(express.static('public'))
      .use(express.static('static'))
      .all('*', (req, res) => handle(req, res));

    server.listen(port, host, () => {
      console.log(`> Ready on http://${host}:${port}`);
    });
  })
  .catch((ex) => {
    console.error(ex.stack);
    process.exit(1);
  });
