const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { createArcadeRouter } = require('./arcade');
test('Arcade rooms, results and scores', async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'neon-arcade-'));
  const router = createArcadeRouter(dir);
  const app = express();
  app.use(express.json(), router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    router.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const uid = () => crypto.randomUUID().replaceAll('-', '');
  const root = 'http://127.0.0.1:' + server.address().port + '/';
  async function post(op, args, expected = 200) {
    let response = await fetch(root + op, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-neon-user-uuid': args.ticket || opts.ticket },
      body: JSON.stringify({ game: 'ink', ...args })
    });
    const output = await response.json();
    assert.equal(response.status, expected, op + ' ' + output.error);
    return output;
  }
  const opts = { ticket: uid(), profile: uid(), game: 'ink', variant: 1 },
    host = await post('host', opts),
    { code } = host;
  assert.equal(host.self, 0);
  const tickets = [opts.ticket, uid(), uid(), uid()];
  await post('start', { code, ticket: opts.ticket }, 400);
  for (let i = 1; i < 4; i++) {
    const room = await post('join', { code, ticket: tickets[i] });
    assert.equal(room.self, i);
    assert(!JSON.stringify(room).includes(tickets[0]));
  }
  await post('join', { code, ticket: uid() }, 409);
  await post('start', { code, ticket: tickets[1] }, 400);
  const start = await post('start', { code, ticket: tickets[0] });
  assert(start.start > 0);
  await post('join', { code, ticket: uid() }, 409);
  await post('sync', { code, ticket: opts.ticket, score: 1 }, 400);
  await new Promise((resolve) => setTimeout(resolve, 4000));
  await Promise.all(tickets.map((ticket, i) => post('sync', { code, ticket, packet: { cmds: [[1, i]] }, seq: 1 })));
  for (const [slot, ticket] of tickets.entries()) {
    let r = await post('sync', { code, ticket });
    assert(r.players.every((p, i) => i === slot || p.packet.cmds[0][1] === i));
  }
  const score = { game: 'ink', variant: 1, profile: opts.profile, score: 32.7, receipt: uid() };
  await post('record', score);
  await post('record', score);
  await post('record', { ...score, score: 120 }, 400);
  const board = await post('ranks', { ...opts, period: 'day' });
  const mine = board.rows.find((p) => p.mine);
  assert.equal(mine.runs, 1);
  assert.equal(mine.score, score.score);
  assert.equal((await post('challenge', { receipt: score.receipt })).score, score.score);
  await post('record', { ...score, online: 1, code, ticket: opts.ticket }, 403);
  await post('sync', { code, ticket: opts.ticket, score: score.score });
  await post('record', { ...score, online: 1, receipt: uid(), code, ticket: opts.ticket });
  assert.equal((await post('ranks', { ...opts, online: 1 })).rows.length, 1);
  assert.equal((await post('ranks', { ...opts, variant: 0 })).rows.length, 0);
  await post('host', { ...opts, game: 'merge' }, 400);
  const other = await post('host', opts);
  await post('leave', { code: other.code, ticket: opts.ticket });
  await post('join', { code: other.code, ticket: uid() }, 404);
});
