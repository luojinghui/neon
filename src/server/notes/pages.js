const { randomUUID } = require('node:crypto');
const { MAX_UPLOAD_BYTES, NOTE_LIMIT_MESSAGE, INLINE_NOTE_BYTES, NOTE_PAGE_SIZE } = require('../../lib/uploadLimits');

function createPages(db) {
  if (
    !db
      .prepare('PRAGMA table_info(notes)')
      .all()
      .some((column) => column.name === 'page_key')
  ) {
    db.exec('ALTER TABLE notes ADD COLUMN page_key TEXT');
  }
  // A fresh key per upload keeps partial writes invisible. Only the final notes
  // INSERT/UPDATE publishes the pages, including when two saves race.
  db.exec(`
    CREATE TABLE IF NOT EXISTS note_pages (
      key TEXT NOT NULL, page INTEGER NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch()),
      content TEXT NOT NULL, PRIMARY KEY (key, page)
    );
    CREATE TRIGGER IF NOT EXISTS delete_note_pages AFTER DELETE ON notes WHEN OLD.page_key IS NOT NULL
    BEGIN DELETE FROM note_pages WHERE key=OLD.page_key; END;
    CREATE TRIGGER IF NOT EXISTS replace_note_pages AFTER UPDATE OF page_key ON notes WHEN OLD.page_key IS NOT NULL
    BEGIN DELETE FROM note_pages WHERE key=OLD.page_key; END;
    DELETE FROM note_pages WHERE created < unixepoch() - 86400
      AND key NOT IN (SELECT page_key FROM notes WHERE page_key IS NOT NULL);
  `);
  const insert = db.prepare('INSERT INTO note_pages(key, page, content) VALUES(?, ?, ?)');
  const discard = db.prepare('DELETE FROM note_pages WHERE key=?');
  const find = db.prepare('SELECT content FROM note_pages WHERE key=? AND page=?');
  const last = db.prepare('SELECT max(page) AS pages FROM note_pages WHERE key=?');

  async function receive(req, publish) {
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    let bytes = 0;
    let content = '';
    let key = null;
    let page = 0;
    function decode(chunk) {
      try {
        return decoder.decode(chunk, { stream: !!chunk });
      } catch {
        throw Object.assign(new Error('请使用 UTF-8 编码'), { status: 400 });
      }
    }
    function append(chunk) {
      bytes += chunk.length;
      if (bytes > MAX_UPLOAD_BYTES) throw Object.assign(new Error(NOTE_LIMIT_MESSAGE), { status: 413 });
      const text = decode(chunk);
      if (text.includes('\0')) throw Object.assign(new Error('无法读取文档'), { status: 400 });
      content += text;
      if (bytes <= INLINE_NOTE_BYTES) return;
      key ??= randomUUID();
      // Prefer line breaks and never bisect a surrogate pair.
      while (content.length > NOTE_PAGE_SIZE) {
        let end = content.lastIndexOf('\n', NOTE_PAGE_SIZE - 1) + 1;
        if (end < NOTE_PAGE_SIZE / 2) end = NOTE_PAGE_SIZE;
        if (/[\uD800-\uDBFF]/.test(content[end - 1])) end--;
        insert.run(key, ++page, content.slice(0, end));
        content = content.slice(end);
      }
    }
    try {
      if (req.is('application/octet-stream')) {
        if (Number(req.get('content-length')) > MAX_UPLOAD_BYTES) throw Object.assign(new Error(NOTE_LIMIT_MESSAGE), { status: 413 });
        for await (const chunk of req.iterator({ destroyOnReturn: false })) append(chunk);
      } else {
        // Compatibility with the original small JSON clients.
        append(Buffer.from(req.body.content));
      }
      decode(); // Reject a truncated UTF-8 sequence at EOF.
      if (key) insert.run(key, ++page, content);
      if (publish({ bytes, content: key ? '' : content, key })) key = null;
    } finally {
      if (key) discard.run(key);
    }
  }

  function read(row, page) {
    const { page_key: key, content, ...meta } = row;
    if (page === undefined) return key ? { ...meta, ...last.get(key) } : { ...meta, content };
    if (!key || typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page)) return;
    return find.get(key, Number(page));
  }

  async function* download(row) {
    if (!row.page_key) {
      yield row.content;
      return;
    }
    const { pages } = last.get(row.page_key);
    for (let page = 1; page <= pages; page++) yield find.get(row.page_key, page).content;
  }
  return { receive, read, download };
}

module.exports = { createPages };
