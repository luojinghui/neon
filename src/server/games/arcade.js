const express = require('express');
const { DatabaseSync } = require('node:sqlite');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

function createArcadeRouter(directory) {
  mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(path.join(directory, 'arcade.sqlite'));
  db.exec(`
 PRAGMA busy_timeout=3000;
 PRAGMA foreign_keys=ON;
 PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS rooms (
 code TEXT PRIMARY KEY, game TEXT NOT NULL, variant INTEGER NOT NULL,
 seed INTEGER NOT NULL, start INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS seats (
 code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
 ticket TEXT NOT NULL, uid TEXT NOT NULL, owner INTEGER NOT NULL, seen INTEGER NOT NULL,
 profile TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, packet TEXT, score REAL,
 PRIMARY KEY(code,ticket)
);
CREATE TABLE IF NOT EXISTS runs (
 receipt TEXT PRIMARY KEY, game TEXT NOT NULL, variant INTEGER NOT NULL,
 profile TEXT NOT NULL, uid TEXT NOT NULL, score REAL NOT NULL,
 played INTEGER NOT NULL, online INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS best_runs ON runs(game,variant,online,played,score);
CREATE INDEX IF NOT EXISTS room_ttl ON rooms(expires);
CREATE INDEX IF NOT EXISTS runs_profile ON runs(profile,played);
`);
  const router = express.Router();
  router.close = () => db.close();
  router.post('/:op', (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ error: '请求来源无效' });
    const profile = (req.get('x-neon-user-uuid') || '').toLowerCase().replaceAll('-', '');
    if (!key(profile)) return res.status(401).json({ error: '玩家标识无效' });
    if (!req.is('application/json') || !req.body || Array.isArray(req.body) || typeof req.body !== 'object')
      return res.status(400).json({ error: '请求格式错误' });
    if (JSON.stringify(req.body).length > 32000) return res.status(413).json({ error: '数据过长' });
    try {
      db.exec('BEGIN IMMEDIATE');
      const result = api(req.params.op, req.body, db, profile);
      db.exec(result.status >= 400 ? 'ROLLBACK' : 'COMMIT');
      return res.status(result.status).json(result.data);
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* transaction not active */
      }
      console.error('Arcade service', err.message);
      return res.status(503).json({ error: '暂时无法连接，请重试' });
    }
  });
  return router;
}

module.exports = { createArcadeRouter };

// Each seat writes only its own mailbox. A compact overlapping history survives a missed poll.
const ids = { city: 2, ink: 2, road: 3, merge: 3 };
const key = (s) => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
const uuid = () => crypto.randomUUID().replaceAll('-', '');
const reply = (data, status = 200) => ({ status, data });
const fail = (error, status = 400) => reply({ error }, status);
function freshCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(7)), (n) => letters[n % 32]).join('');
}
function api(op, b, db, profile) {
  const sql = (query, ...args) => db.prepare(query).run(...args);
  const first = (query, ...args) => db.prepare(query).get(...args);
  const all = (query, ...args) => db.prepare(query).all(...args);
  const now = Date.now(),
    { game, variant, ticket, online = 0, score } = b;
  if (
    ['host', 'record', 'ranks'].includes(op) &&
    (!Object.hasOwn(ids, game) || !Number.isInteger(variant) || variant < 0 || variant >= ids[game])
  )
    return fail('找不到这个模式');
  if (op === 'record' || op === 'ranks') {
    if (![0, 1].includes(online) || (online && game === 'merge')) return fail('玩家标识无效');
    if (op === 'record') {
      if (
        !key(b.receipt) ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > { city: 500000, ink: 100, road: 100000, merge: 100000000 }[game]
      )
        return fail('战绩无效');
      const uid = first('SELECT uid FROM runs WHERE profile=? LIMIT 1', profile)?.uid || uuid().slice(0, 12);
      if (online) {
        if (!key(ticket) || typeof b.code !== 'string') return fail('对战凭证无效', 403);
        const seat = first(
          'SELECT s.uid FROM seats s JOIN rooms r ON s.code=r.code WHERE s.ticket=? AND r.code=? AND r.game=? AND r.variant=? AND r.start>0 AND r.start<=? AND r.expires>? AND s.profile=? AND s.score IS NOT NULL',
          ticket,
          b.code,
          game,
          variant,
          now,
          now,
          profile
        );
        if (!seat) return fail('对战凭证无效', 403);
      }
      sql(
        'INSERT OR IGNORE INTO runs (receipt,game,variant,profile,uid,score,played,online) VALUES(?,?,?,?,?,?,?,?)',
        b.receipt,
        game,
        variant,
        profile,
        uid,
        score,
        now,
        online
      );
      return reply({ uid, receipt: b.receipt });
    }
    const day = 86400000,
      midnight = Math.floor((now + 28800000) / day) * day - 28800000;
    const since = b.period === 'day' ? midnight : b.period === 'week' ? midnight - day * 6 : 0;
    const rows = all(
      'WITH top AS (SELECT profile,MAX(score) AS score,COUNT(*) AS runs FROM runs WHERE game=? AND variant=? AND online=? AND played>=? GROUP BY profile), ranked AS (SELECT profile,score,runs, RANK() OVER (ORDER BY score DESC) AS place FROM top) SELECT (SELECT uid FROM runs WHERE profile=ranked.profile ORDER BY played DESC LIMIT 1) AS uid, score,runs,place,profile=? AS mine FROM ranked WHERE place<=30 OR profile=? ORDER BY mine DESC,place,uid LIMIT 31',
      game,
      variant,
      online,
      since,
      profile,
      profile
    );
    return reply({ rows: rows.sort((a, b) => a.place - b.place) });
  }
  if (op === 'challenge') {
    if (!key(b.receipt)) return fail('挑战码无效');
    const record = first('SELECT uid,game,variant,score,online FROM runs WHERE receipt=?', b.receipt);
    return record ? reply(record) : fail('未找到这场挑战', 404);
  }
  if (!key(ticket)) return fail('房间凭证无效');
  const code = op === 'host' ? freshCode() : b.code;
  if (typeof code !== 'string' || !/^[A-Z2-9]{7}$/.test(code)) return fail('请输入 7 位房间码');
  const roomInfo = () => first('SELECT * FROM rooms WHERE code=? AND expires>?', code, now);
  if (op === 'join' && roomInfo()?.game !== game) return fail('请检查游戏和房间码', 404);
  if (op === 'host') {
    if (game === 'merge') return fail('该玩法支持战绩挑战');
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
    sql('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires<? LIMIT 25)', now);
    sql('INSERT INTO rooms(code,game,variant,seed,expires) VALUES(?,?,?,?,?)', code, game, variant, seed, now + 1800000);
    sql(
      'INSERT INTO seats(code,ticket,uid,owner,seen,profile) VALUES(?,?,?,1,?,?)',
      code,
      ticket,
      uuid().slice(0, 12),
      now,
      profile
    );
  } else if (op === 'join') {
    sql(
      'DELETE FROM seats WHERE code=? AND owner=0 AND seen<? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND start=0)',
      code,
      now - 30000,
      code
    );
    sql(
      'INSERT OR IGNORE INTO seats(code,ticket,uid,owner,seen,profile) SELECT code,?,?,0,?,? FROM rooms WHERE code=? AND start=0 AND expires>? AND (SELECT count(*) FROM seats WHERE code=?)<4 AND EXISTS(SELECT 1 FROM seats WHERE code=? AND owner=1 AND seen>?)',
      ticket,
      uuid().slice(0, 12),
      now,
      profile,
      code,
      now,
      code,
      code,
      now - 30000
    );
  } else if (op === 'leave') {
    sql(
      'DELETE FROM rooms WHERE code=? AND start=0 AND EXISTS(SELECT 1 FROM seats WHERE code=? AND ticket=? AND owner=1 AND profile=?)',
      code,
      code,
      ticket,
      profile
    );
    sql(
      'DELETE FROM seats WHERE code=? AND ticket=? AND profile=? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND start=0)',
      code,
      ticket,
      profile,
      code
    );
    return reply({ ok: true });
  } else if (op === 'start') {
    sql(
      'DELETE FROM seats WHERE code=? AND owner=0 AND seen<? AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND start=0) AND EXISTS(SELECT 1 FROM seats WHERE code=? AND ticket=? AND owner=1)',
      code,
      now - 18000,
      code,
      code,
      ticket
    );
    sql(
      'UPDATE rooms SET start=?,expires=? WHERE code=? AND start=0 AND expires>? AND EXISTS (SELECT 1 FROM seats WHERE code=? AND ticket=? AND owner=1) AND (SELECT count(*) FROM seats WHERE code=?)>=2',
      now + 3900,
      now + 600000,
      code,
      now,
      code,
      ticket,
      code
    );
  } else if (op === 'sync') {
    const active = roomInfo();
    if (!active) return fail('房间已关闭或房间码无效', 404);
    if ((b.packet || score != null) && (!active.start || active.start > now + 500)) return fail('比赛尚未开始');
    if (b.packet) {
      let pack = JSON.stringify(b.packet);
      if (pack.length > 27000 || !Number.isSafeInteger(b.seq) || b.seq < 1) return fail('同步数据异常');
      sql(
        'UPDATE seats SET seq=?,packet=?,seen=? WHERE code=? AND ticket=? AND seq<?',
        b.seq,
        pack,
        now,
        code,
        ticket,
        b.seq
      );
    } else if (b.ping) sql('UPDATE seats SET seen=? WHERE code=? AND ticket=?', now, code, ticket);
    if (Number.isFinite(score) && score >= 0 && score <= 1e8)
      sql('UPDATE seats SET score=? WHERE code=? AND ticket=? AND score IS NULL', score, code, ticket);
  } else return fail('未知操作');
  const room = roomInfo();
  const players = all(
    'SELECT uid AS id,owner,seen,score,seq,packet,ticket=? AND profile=? AS me FROM seats WHERE code=? ORDER BY owner DESC,rowid',
    ticket,
    profile,
    code
  );
  if (!room) return fail('房间已关闭或房间码无效', 404);
  const self = players.findIndex((p) => p.me);
  if (self < 0) return fail(room.start ? '比赛已经开始' : players.length >= 4 ? '房间已满' : '房主不在线', 409);
  if (op === 'start' && (!room.start || self !== 0)) return fail('还需要一名好友');
  for (let p of players) {
    if (p.me || b.known?.[p.id] >= p.seq) delete p.packet;
    else if (p.packet) p.packet = JSON.parse(p.packet);
    delete p.me;
  }
  return reply({ ...room, players, self, now: Date.now() });
}
