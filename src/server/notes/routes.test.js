const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { createNotesRouter } = require('./routes');

async function startNotes(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-notes-'));
  const profiles = { dataFile: path.join(dir, 'profiles.json'), getByUuid: (uuid) => ['a', 'b'].includes(uuid) && { uuid } };
  let notes = createNotesRouter(profiles);
  const app = express();
  app.use('/api/notes', (req, res, next) => notes(req, res, next));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    notes.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/notes';
  const send = (owner, url, method = 'GET', body) => {
    const raw = Buffer.isBuffer(body);
    return fetch(base + url, {
      method,
      headers: { 'x-neon-user-uuid': owner, 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
      body: raw ? body : JSON.stringify(body)
    });
  };
  const request = async (owner, url = '', method = 'GET', body, status = 200) => {
    const res = await send(owner, url, method, body);
    const json = await res.json();
    assert.equal(res.status, status, method + ' ' + url + ': ' + (json.error || res.status));
    assert.match(res.headers.get('cache-control'), /no-store/);
    return json;
  };
  return {
    base,
    send,
    request,
    restart() {
      notes.close();
      notes = createNotesRouter(profiles);
    },
    removeOwner: (uuid) => notes.removeOwner(uuid)
  };
}

test('云记持久化、访问隔离、冲突、撤销和删除', async (t) => {
  const { request, restart, removeOwner } = await startNotes(t);
  await request('', '', 'GET', undefined, 401);
  await request('a', '', 'POST', { name: 'a.jpg', content: 'image' }, 400);
  const payload = { name: '试用.html', content: '<p>first</p>' };
  const item = await request('a', '', 'POST', payload, 201);
  const url = '/' + item.id;
  assert.equal(item.token, null);
  assert.equal((await request('a', '', 'POST', payload, 201)).name, '试用 (2).html');
  assert.deepEqual(await request('b'), []);
  for (const method of ['GET', 'PATCH', 'DELETE']) await request('b', url, method, method === 'PATCH' ? { shared: true } : undefined, 404);
  const update = (body) => request('a', url, 'PATCH', body);
  const link = '/shared/' + (await update({ shared: true })).token;
  assert.deepEqual(await request('', link), payload);
  const patch = { content: 'new', revision: 1 };
  assert.equal((await update(patch)).revision, 2);
  assert.equal((await update(patch)).revision, 2);
  await request('a', url, 'PATCH', { ...patch, content: 'old' }, 409);
  restart();
  await update({ name: 'renamed.html' });
  assert.deepEqual(await request('', link), { name: 'renamed.html', content: 'new' });
  await update({ shared: false });
  await request('', link, 'GET', undefined, 404);
  const next = '/shared/' + (await update({ shared: true })).token;
  assert.notEqual(next, link);
  await request('a', url, 'DELETE');
  await request('', next, 'GET', undefined, 404);
  removeOwner('a');
  assert.deepEqual(await request('a'), []);
});

test('云记大文档原始上传、分页、重启、更新、下载及只读分享', async (t) => {
  const { request, send, restart } = await startNotes(t);
  const name = '星图 #1 + 观测 & 记录.md';
  const line = '天鹅座🌌é\t"夏夜" \\ <星光> & 鸭川\r\n';
  const original = Buffer.from('\uFEFF# 星图\r\n' + line.repeat(Math.ceil((9 * 1024 * 1024) / Buffer.byteLength(line))) + '末尾🌙');
  const item = await request('a', '?name=' + encodeURIComponent(name), 'POST', original, 201);
  assert.equal(item.size, original.length);
  assert.equal(item.revision, 1);
  const url = '/' + item.id;
  const checkPages = async (owner, path, expected) => {
    const info = await request(owner, path);
    assert.equal(info.name, name);
    assert.ok(Number.isSafeInteger(info.pages) && info.pages > 1);
    assert.ok(!Object.hasOwn(info, 'content'));
    let offset = 0;
    for (let n = 1; n <= info.pages; n++) {
      const { content } = await request(owner, path + '?page=' + n);
      assert.equal(typeof content, 'string');
      const chunk = Buffer.from(content);
      assert.ok(chunk.equals(expected.subarray(offset, offset + chunk.length)), '第 ' + n + ' 页内容与原始字节不符');
      offset += chunk.length;
    }
    assert.equal(offset, expected.length);
  };
  restart();
  await checkPages('a', url, original);
  await request('b', url + '?page=1', 'GET', undefined, 404);
  const revised = Buffer.concat([original, Buffer.from('\r\n更新✨')]);
  const updated = await request('a', url + '?revision=1', 'PATCH', revised);
  assert.equal(updated.revision, 2);
  assert.equal(updated.size, revised.length);
  await request('a', url + '?revision=1', 'PATCH', Buffer.from('过期修改'), 409);
  const link = '/shared/' + (await request('a', url, 'PATCH', { shared: true })).token;
  restart();
  const download = await send('a', url + '/download');
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-disposition'), /^attachment/i);
  assert.ok(Buffer.from(await download.arrayBuffer()).equals(revised));
  await request('b', url + '/download', 'GET', undefined, 404);
  await request('', url + '/download', 'GET', undefined, 401);
  for (const [path, method, body] of [
    [link, 'PATCH', { revision: 2, content: '修改' }],
    [link, 'DELETE'],
    [link + '/download', 'GET']
  ]) {
    const res = await send('', path, method, body);
    assert.ok([401, 403, 404, 405].includes(res.status), method + ' ' + path + ': ' + res.status);
    await res.body?.cancel();
  }
  await checkPages('', link, revised);
  await request('a', url, 'PATCH', { shared: false });
  await request('', link, 'GET', undefined, 404);
  await request('', link + '?page=2', 'GET', undefined, 404);
  await request('a', url, 'DELETE');
  await request('a', url + '?page=1', 'GET', undefined, 404);
  await request('a', url + '/download', 'GET', undefined, 404);
  assert.deepEqual(await request('a'), []);
});

test('云记原始上传拒绝无效 UTF-8、NUL，收到超限请求头后直接拒绝', async (t) => {
  const { request, base } = await startNotes(t);
  const url = '?name=bad.html';
  for (const body of [Buffer.from([0xc3, 0x28]), Buffer.from([0xe4, 0xb8]), Buffer.from('前\0后')]) {
    await request('a', url, 'POST', body, 400);
  }
  const status = await new Promise((resolve, reject) => {
    const req = http.request(base + url, {
      method: 'POST',
      headers: {
        'x-neon-user-uuid': 'a',
        'Content-Type': 'application/octet-stream',
        'Content-Length': 500 * 1024 * 1024 + 1,
        Connection: 'close'
      }
    });
    req.once('error', reject);
    req.once('response', (res) => {
      resolve(res.statusCode);
      req.destroy();
    });
    req.setTimeout(5000, () => req.destroy(new Error('超限请求不应等待正文')));
    req.flushHeaders();
  });
  assert.equal(status, 413);
  assert.deepEqual(await request('a'), []);
});

test('500 MiB 原文上传、分享末页和完整下载', { skip: !process.env.NOTES_TEST_500MB }, async (t) => {
  const { base, request, send } = await startNotes(t);
  const chunk = Buffer.alloc(1024 * 1024, 'A');
  const size = 500 * chunk.length;
  const result = await fetch(base + '?name=large.md', {
    method: 'POST',
    headers: { 'x-neon-user-uuid': 'a', 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) },
    duplex: 'half',
    body: (async function* () {
      for (let i = 0; i < 500; i++) yield chunk;
    })()
  });
  assert.equal(result.status, 201);
  const note = await result.json();
  assert.equal(note.size, size);
  const url = '/' + note.id;
  const link = '/shared/' + (await request('a', url, 'PATCH', { shared: true })).token;
  const { pages } = await request('', link);
  assert.ok(pages > 1);
  assert.match((await request('', link + '?page=' + pages)).content, /^A+$/);
  let bytes = 0;
  const download = await send('a', url + '/download');
  for await (const data of download.body) {
    assert.ok(chunk.subarray(0, data.length).equals(data));
    bytes += data.length;
  }
  assert.equal(bytes, size);
  await request('a', url, 'DELETE');
  await request('', link + '?page=1', 'GET', undefined, 404);
});
