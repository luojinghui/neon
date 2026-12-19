const express = require('express');
const { randomUUID, randomBytes } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream');
const { profileRepository } = require('../user/profileRepository');
const { createPages } = require('./pages');

const META = 'id, name, size, modified, revision, token';
const USER_BYTES = 1024 * 1024 * 1024;
const format = (name) => /\.(html?|md|markdown|txt|json)$/i.exec(name)?.[1].toLowerCase();

function createNotesRouter(profiles = profileRepository) {
  // Lives beside the persistent profile index, never inside a release or public uploads.
  const directory = path.join(path.dirname(profiles.dataFile), 'notes');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(path.join(directory, 'library.sqlite'));
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
      content TEXT NOT NULL, size INTEGER NOT NULL, modified INTEGER NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1, token TEXT UNIQUE, UNIQUE(owner, name)
    );
    CREATE INDEX IF NOT EXISTS notes_by_owner ON notes(owner,modified DESC);
  `);
  const pages = createPages(db);
  const router = express.Router();
  router.close = () => db.close();
  router.removeOwner = (uuid) => db.prepare('DELETE FROM notes WHERE owner=?').run(uuid);
  const get = db.prepare(`SELECT ${META} FROM notes WHERE owner=? AND id=?`);
  const open = db.prepare(`SELECT ${META},content,page_key FROM notes WHERE owner=? AND id=?`);
  const shared = db.prepare('SELECT name,content,page_key FROM notes WHERE token=?');
  const missing = (res) => res.status(404).json({ error: '文档不存在或链接已失效' });
  router.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });
  function read(req, res, row) {
    const result = row && pages.read(row, req.query.page);
    return result ? res.json(result) : missing(res);
  }
  router.get('/shared/:token', (req, res) => read(req, res, shared.get(req.params.token)));
  router.use('/shared', (_req, res) => missing(res));
  router.use((req, res, next) => {
    const profile = profiles.getByUuid(req.get('x-neon-user-uuid') || '');
    if (!profile || profile.isSystem) return res.status(401).json({ error: '请刷新个人资料' });
    req.owner = profile.uuid;
    next();
  });
  router.get('/', (req, res) => res.json(db.prepare(`SELECT ${META} FROM notes WHERE owner=? ORDER BY modified DESC`).all(req.owner)));
  router.get('/:id', (req, res) => read(req, res, open.get(req.owner, req.params.id)));
  router.get('/:id/download', (req, res) => {
    const row = open.get(req.owner, req.params.id);
    if (!row) return missing(res);
    res.attachment(row.name).type('application/octet-stream').set('Content-Length', String(row.size));
    pipeline(pages.download(row), res, (error) => {
      if (error && !res.destroyed) res.destroy(error);
    });
  });

  // Metadata and legacy JSON only. New uploads and saves stream the raw bytes.
  router.use(express.json({ limit: '16mb' }));
  const duplicate = db.prepare('SELECT id FROM notes WHERE owner=? AND name=?');
  const usage = db.prepare('SELECT count(*) AS total, sum(size) AS bytes FROM notes WHERE owner=? AND id<>?');
  function hasRoom(owner, id, bytes) {
    const used = usage.get(owner, id || '');
    return used.total < 1000 && used.bytes + bytes <= USER_BYTES;
  }
  function validName(name) {
    return typeof name === 'string' && name.length <= 200 && name === name.trim() && format(name) && !/[\\/\p{Cc}]/u.test(name);
  }
  function save(req, res, next) {
    const {
      owner,
      params: { id }
    } = req;
    const raw = req.is('application/octet-stream');
    const name = raw ? req.query.name : req.body?.name;
    const revision = raw ? Number(req.query.revision) : req.body?.revision;
    if (!id && !validName(name)) return res.status(400).json({ error: '请使用 HTML、Markdown、JSON 或 TXT 文件' });
    if (id && !get.get(owner, id)) return missing(res);
    if ((!raw && typeof req.body?.content !== 'string') || (id && !Number.isSafeInteger(revision))) {
      return res.status(400).json({ error: '无效文档' });
    }
    if (raw && !hasRoom(owner, id, Number(req.get('content-length') || 0))) return res.status(413).json({ error: '云记空间已满' });
    pages
      .receive(req, ({ bytes, content, key }) => {
        // Check again after the async upload, immediately before publishing.
        if (!profiles.getByUuid(owner) || (id && !get.get(owner, id))) {
          missing(res);
          return false;
        }
        if (!hasRoom(owner, id, bytes)) {
          res.status(413).json({ error: '云记空间已满' });
          return false;
        }
        if (!id) {
          const base = name.slice(0, name.lastIndexOf('.'));
          const ext = name.slice(base.length);
          let candidate = name;
          for (let n = 2; duplicate.get(owner, candidate); n++) candidate = base.slice(0, 180) + ' (' + n + ')' + ext;
          const newId = randomUUID();
          db.prepare('INSERT INTO notes(id,owner,name,content,size,modified,page_key) VALUES(?,?,?,?,?,?,?)').run(newId, owner, candidate, content, bytes, Date.now(), key);
          res.status(201).json(get.get(owner, newId));
        } else {
          const result = db
            .prepare('UPDATE notes SET content=?,page_key=?,size=?,modified=?,revision=revision+1 WHERE owner=? AND id=? AND revision=?')
            .run(content, key, bytes, Date.now(), owner, id, revision);
          if (!result.changes) {
            // An interrupted response may cause a retry of the exact same edit.
            const current = open.get(owner, id);
            if (key || current.page_key || current.content !== content) {
              res.status(409).json({ error: '文档已在别处更新' });
              return false;
            }
          }
          res.json(get.get(owner, id));
        }
        return true;
      })
      .catch(next);
  }
  router.post('/', save);
  router.patch('/:id', (req, res, next) => {
    const {
      owner,
      params: { id }
    } = req;
    if (req.is('application/octet-stream') || req.body?.content !== undefined) return save(req, res, next);
    const old = get.get(owner, id);
    if (!old) return missing(res);
    const { name, shared } = req.body || {};
    if (typeof shared === 'boolean') {
      const token = shared ? old.token || randomBytes(24).toString('base64url') : null;
      db.prepare('UPDATE notes SET token=? WHERE owner=? AND id=?').run(token, owner, id);
    } else if (name !== undefined) {
      if (!validName(name) || format(name) !== format(old.name)) return res.status(400).json({ error: '请保留文件扩展名' });
      const other = duplicate.get(owner, name);
      if (other && other.id !== id) return res.status(409).json({ error: '名称已存在' });
      db.prepare('UPDATE notes SET name=?,modified=? WHERE owner=? AND id=?').run(name, Date.now(), owner, id);
    } else return res.status(400).json({ error: '无效修改' });
    res.json(get.get(owner, id));
  });
  router.delete('/:id', (req, res) => {
    if (!db.prepare('DELETE FROM notes WHERE owner=? AND id=?').run(req.owner, req.params.id).changes) return missing(res);
    res.json({ deleted: true });
  });
  router.use((err, _req, res, _next) => {
    if (err.status === 413 || err.status === 400) return res.status(err.status).json({ error: err.type ? '请检查文档格式和大小' : err.message });
    console.error('Notes operation failed', err.code);
    res.status(503).json({ error: '云记暂不可用' });
  });
  return router;
}
module.exports = { createNotesRouter };
