const express = require('express');
const path = require('node:path');
const { createArcadeRouter } = require('./arcade');
const { authenticateCookieHeader } = require('../admin/auth');
const { profileRepository } = require('../user/profileRepository');
const { RoomRepositoryError } = require('../chat/roomRepository');
const { GameScoreError, RANKED_GAMES } = require('./scoreRepository');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function resolveRequestUser(req) {
  const raw = typeof req.headers['x-neon-user-uuid'] === 'string' ? req.headers['x-neon-user-uuid'].trim().toLowerCase() : '';
  if (!raw || !UUID_PATTERN.test(raw)) return null;
  const profile = profileRepository.getByUuid(raw) || (() => {
    try {
      return profileRepository.ensureProfile({ uuid: raw });
    } catch {
      return null;
    }
  })();
  if (!profile) return null;
  return {
    id: `guest-${profile.uuid}`,
    userId: profile.userId,
    publicKey: profile.publicKey,
    name: profile.name,
    avatarUrl: profile.avatarUrl || ''
  };
}

async function resolveIsAdmin(req) {
  try {
    const admin = await authenticateCookieHeader(req.headers.cookie || '');
    return admin?.role === 'super_admin';
  } catch {
    return false;
  }
}

function sendError(res, error) {
  if (error instanceof GameScoreError) {
    return res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
  if (error instanceof RoomRepositoryError) {
    const status = error.code === 'ROOM_NOT_FOUND' ? 404 : error.code === 'GAME_RATE_LIMITED' ? 429 : 400;
    return res.status(status).json({ error: error.message, code: error.code });
  }
  return res.status(500).json({ error: error?.message || '操作失败，请重试', code: 'GAME_INTERNAL_ERROR' });
}

function createGameRouter({
  repository,
  scoreRepository,
  io,
  notifyDirectChanged,
  broadcastRoomsChanged,
  getOnlineCount
}) {
  const router = express.Router();
  router.use(express.json({ limit: '192kb' }));

  router.use('/arcade', createArcadeRouter(path.dirname(scoreRepository.dataFile)));

  repository.expireStickRaces();
  setInterval(() => repository.expireStickRaces(), 60 * 60 * 1000).unref();

  router.get('/stick/challenge/:room/:id', (req, res) => {
    try {
      const user = resolveRequestUser(req);
      if (!user) return res.status(401).json({ error: '无法读取身份' });
      const replay = repository.readStickRace(req.params.room, req.params.id, user);
      return res.set('Cache-Control', 'private, no-store').json(replay);
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/progress', async (req, res) => {
    try {
      const user = resolveRequestUser(req);
      const result = scoreRepository.syncProgress(user, req.body);
      await scoreRepository.writeQueue;
      if (scoreRepository.saveFailed) throw new GameScoreError('存档失败，请重试', 'SAVE_FAILED', 503);
      return res.set('Cache-Control', 'private, no-store').json(result);
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.get('/rooms', async (req, res) => {
    try {
      const user = resolveRequestUser(req);
      if (!user) return res.status(401).json({ error: '身份无效，请刷新页面重试', code: 'USER_INVALID' });
      const isAdmin = await resolveIsAdmin(req);

      const planets = repository
        .listRooms(user, { isAdmin })
        .filter((room) => repository.isMember(room,user) && repository.canPostToRoom(room, user, isAdmin))
        .map((room) => ({
          id: room.id,
          kind: 'planet',
          name: room.name,
          avatarUrl: '',
          onlineCount: typeof getOnlineCount === 'function' ? getOnlineCount(room.id) : 0,
          lastMessageAt: room.lastMessageAt || room.createdAt,
          isFixed: Boolean(room.isFixed)
        }));

      const directs = repository
        .listDirects(user)
        .filter((direct) => direct.messageCount && direct.peer && !repository.blocked(user.publicKey, direct.peer.publicKey))
        .map((direct) => ({
          id: direct.id,
          kind: 'direct',
          self: direct.self,
          name: direct.peer.name,
          avatarUrl: direct.peer.avatarUrl || '',
          onlineCount: 0,
          lastMessageAt: direct.lastMessageAt || direct.createdAt,
          isFixed: false
        }));

      const combined = [...planets, ...directs].sort((a, b) => {
        const diff = new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime();
        if (diff !== 0) return diff;
        if (a.isFixed !== b.isFixed) return a.isFixed ? -1 : 1;
        return a.name.localeCompare(b.name, 'zh-Hans-CN');
      });

      return res.json({ rooms: combined });
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.get('/:gameId/leaderboard', (req, res) => {
    try {
      const user = resolveRequestUser(req);
      const limit = Number.parseInt(String(req.query.limit || '20'), 10);
      const result = scoreRepository.getLeaderboard(req.params.gameId, {
        userId: user?.userId || '',
        publicKey: user?.publicKey || '',
        limit: Number.isFinite(limit) ? limit : 20
      });
      return res.json(result);
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/:gameId/scores', (req, res) => {
    try {
      const user = resolveRequestUser(req);
      if (!user) return res.status(401).json({ error: '身份无效，请刷新页面重试', code: 'USER_INVALID' });
      const result = scoreRepository.submitScore(user, req.params.gameId, req.body || {});
      return res.json(result);
    } catch (error) {
      return sendError(res, error);
    }
  });

  router.post('/share', async (req, res) => {
    try {
      const user = resolveRequestUser(req);
      if (!user) return res.status(401).json({ error: '身份无效，请刷新页面重试', code: 'USER_INVALID' });
      const isAdmin = await resolveIsAdmin(req);

      const rawIds = Array.isArray(req.body?.roomIds) ? req.body.roomIds : [];
      const roomIds = [...new Set(rawIds.filter((id) => typeof id === 'string' && id.trim()).map((id) => id.trim()))];
      if (roomIds.length === 0 || roomIds.length > 8) {
        return res.status(400).json({ error: '请选择 1–8 个聊天室', code: 'SHARE_ROOMS_INVALID' });
      }

      const rawGame = req.body?.game;
      if (!rawGame || rawGame.kind !== 'score') {
        return res.status(400).json({ error: '战绩数据无效', code: 'GAME_SCORE_INVALID' });
      }

      // Validate target room permissions up front
      const targetRooms = roomIds.map((roomId) => {
        const room = repository.getRoomOrThrow(roomId);
        if (!repository.isMember(room,user) || !repository.canPostToRoom(room, user, isAdmin)) {
          throw new RoomRepositoryError('无权向该聊天室发送战绩', 'ROOM_POST_FORBIDDEN');
        }
        return room;
      });

      // Ensure ranked score is recorded and attach authoritative global rank
      let rank;
      const challenge = rawGame.game === 'stick' && rawGame.race;
      if (challenge && (targetRooms.length !== 1 || targetRooms[0].kind !== 'direct')) {
        return res.status(400).json({ error: '请选择一位单聊好友' });
      }
      if (!challenge && RANKED_GAMES.includes(rawGame.game)) {
        const submitted = scoreRepository.submitScore(user, rawGame.game, rawGame);
        rank = submitted.rank;
      }

      const gameInput = { ...rawGame, ...(rank ? { rank } : {}) };
      const shared = [];
      for (let i = 0; i < targetRooms.length; i += 1) {
        const room = targetRooms[i];
        const message = repository.createGame(room.id, user, gameInput, { skipRateLimit: i > 0 });
        io?.to(room.id).emit('chat:message', message);
        if (room.kind === 'direct') {
          notifyDirectChanged?.(io, room.id);
        }
        shared.push({ roomId: room.id, messageId: message.id });
      }
      broadcastRoomsChanged?.(io);

      return res.json({ shared, ...(rank ? { rank } : {}) });
    } catch (error) {
      return sendError(res, error);
    }
  });

  return router;
}

module.exports = { createGameRouter };
