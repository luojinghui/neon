const express = require('express');
const { randomUUID, randomBytes } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { profileRepository } = require('../user/profileRepository');

const META = 'id, name, size, modified, revision, token';
const LIMIT = 5 * 1024 * 1024;
const format = (name) => /\.(html?|md|markdown|txt|json)$/i.exec(name)?.[1].toLowerCase();

function createNotesRouter(profiles = profileRepository) {
  // Lives beside the persistent profile index, never inside a release or public uploads.
  const directory = path.join(path.dirname(profiles.dataFile), 'notes');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(path.join(directory, 'library.sqlite'));
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
      content TEXT NOT NULL, size INTEGER NOT NULL, modified INTEGER NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1, token TEXT UNIQUE, UNIQUE(owner, name)
    );
    CREATE INDEX IF NOT EXISTS notes_by_owner ON notes(owner,modified DESC);
  `);
  const router = express.Router();
  router.close = () => db.close();
  router.removeOwner = (uuid) => db.prepare('DELETE FROM notes WHERE owner=?').run(uuid);
  const get = db.prepare(`SELECT ${META} FROM notes WHERE owner=? AND id=?`);
  const missing = (res) => res.status(404).json({ error: '文档不存在或链接已失效' });
  router.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });
  router.get('/shared/:token', (req, res) => {
    const row = db.prepare('SELECT name,content FROM notes WHERE token=?').get(req.params.token);
    return row ? res.json(row) : missing(res);
  });
  router.use((req, res, next) => {
    const profile = profiles.getByUuid(req.get('x-neon-user-uuid') || '');
    if (!profile || profile.isSystem) return res.status(401).json({ error: '请刷新个人资料' });
    req.owner = profile.uuid;
    next();
  });
  router.get('/', (req, res) => res.json(db.prepare(`SELECT ${META} FROM notes WHERE owner=? ORDER BY modified DESC`).all(req.owner)));
  router.get('/:id', (req, res) => {
    const row = db.prepare(`SELECT ${META},content FROM notes WHERE owner=? AND id=?`).get(req.owner, req.params.id);
    return row ? res.json(row) : missing(res);
  });
  router.use(express.json({ limit: '11mb' }));
  function validate(req, res, next) {
    const { name, content } = req.body || {};
    if (req.method === 'POST' || name !== undefined) {
      if (typeof name !== 'string' || name.length > 200 || name !== name.trim() || !format(name) || /[\\/\p{Cc}]/u.test(name)) {
        return res.status(400).json({ error: '请使用 HTML、Markdown、JSON 或 TXT 文件' });
      }
    }
    if (req.method === 'POST' || content !== undefined) {
      if (typeof content !== 'string' || content.includes('\0')) return res.status(400).json({ error: '无法读取文档' });
      req.bytes = Buffer.byteLength(content);
      if (req.bytes > LIMIT) return res.status(413).json({ error: '单篇文档最多 5 MB' });
      const usage = db.prepare('SELECT count(*) AS total, sum(size) AS bytes FROM notes WHERE owner=? AND id<>?').get(req.owner, req.params.id || '');
      if (usage.total >= 1000 || usage.bytes + req.bytes > 100 * 1024 * 1024) return res.status(413).json({ error: '云记空间已满' });
    }
    next();
  }
  const duplicate = db.prepare('SELECT id FROM notes WHERE owner=? AND name=?');
  router.post('/', validate, (req, res) => {
    const { name, content } = req.body;
    const base = name.slice(0, name.lastIndexOf('.'));
    const ext = name.slice(base.length);
    let candidate = name;
    for (let n = 2; duplicate.get(req.owner, candidate); n++) candidate = base.slice(0, 180) + ' (' + n + ')' + ext;
    const id = randomUUID();
    db.prepare('INSERT INTO notes(id,owner,name,content,size,modified) VALUES(?,?,?,?,?,?)').run(id, req.owner, candidate, content, req.bytes, Date.now());
    res.status(201).json(get.get(req.owner, id));
  });
  router.patch('/:id', validate, (req, res) => {
    const {
      owner,
      params: { id }
    } = req;
    const old = get.get(owner, id);
    if (!old) return missing(res);
    const { name, content, revision, shared } = req.body || {};
    if (typeof shared === 'boolean') {
      const token = shared ? old.token || randomBytes(24).toString('base64url') : null;
      db.prepare('UPDATE notes SET token=? WHERE owner=? AND id=?').run(token, owner, id);
    } else if (name !== undefined) {
      if (format(name) !== format(old.name)) return res.status(400).json({ error: '请保留文件扩展名' });
      const other = duplicate.get(owner, name);
      if (other && other.id !== id) return res.status(409).json({ error: '名称已存在' });
      db.prepare('UPDATE notes SET name=?,modified=? WHERE owner=? AND id=?').run(name, Date.now(), owner, id);
    } else if (typeof content === 'string' && Number.isSafeInteger(revision)) {
      const result = db
        .prepare('UPDATE notes SET content=?,size=?,modified=?,revision=revision+1 WHERE owner=? AND id=? AND revision=?')
        .run(content, req.bytes, Date.now(), owner, id, revision);
      if (!result.changes) {
        // An interrupted response may cause a retry of the exact same write.
        if (db.prepare('SELECT content FROM notes WHERE owner=? AND id=?').get(owner, id)?.content !== content) return res.status(409).json({ error: '文档已在别处更新' });
      }
    } else return res.status(400).json({ error: '无效修改' });
    res.json(get.get(owner, id));
  });
  router.delete('/:id', (req, res) => {
    if (!db.prepare('DELETE FROM notes WHERE owner=? AND id=?').run(req.owner, req.params.id).changes) return missing(res);
    res.json({ deleted: true });
  });
  router.use((err, _req, res, _next) => {
    if (err.status === 413 || err.status === 400) return res.status(err.status).json({ error: '请检查文档格式和大小' });
    console.error('Notes operation failed', err.code);
    res.status(503).json({ error: '云记暂不可用' });
  });
  return router;
}
module.exports = { createNotesRouter };
