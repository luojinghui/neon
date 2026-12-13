const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { createNotesRouter } = require('./routes');

test('云记持久化、访问隔离、冲突、撤销和删除', async (t) => {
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
  const request = async (owner, url = '', method = 'GET', body, status = 200) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/notes' + url, {
      method,
      headers: { 'x-neon-user-uuid': owner, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    assert.equal(res.status, status, JSON.stringify(json));
    assert.match(res.headers.get('cache-control'), /no-store/);
    return json;
  };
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
  notes.close();
  notes = createNotesRouter(profiles);
  await update({ name: 'renamed.html' });
  assert.deepEqual(await request('', link), { name: 'renamed.html', content: 'new' });
  await update({ shared: false });
  await request('', link, 'GET', undefined, 404);
  const next = '/shared/' + (await update({ shared: true })).token;
  assert.notEqual(next, link);
  await request('a', url, 'DELETE');
  await request('', next, 'GET', undefined, 404);
  notes.removeOwner('a');
  assert.deepEqual(await request('a'), []);
});
