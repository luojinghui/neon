const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { DuetRepository } = require('./duets');

async function fixture(context) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'neon-duet-'));
  context.after(() => fs.rm(dir, { force: true, recursive: true }));
  let now = Date.now();
  const options = { dataFile: path.join(dir, 'sessions.json'), now: () => now };
  return { games: new DuetRepository(options), reopen: () => new DuetRepository(options), expire: () => { now += 49 * 3600000; } };
}

test('radio seats are exclusive, private, asynchronous and resumable', async context => {
  const { games, reopen, expire } = await fixture(context);
  const { id, questions } = await games.create('radio', 'owner');
  assert.equal(new Set(questions).size, 3);
  const pick = (user, round) => games.act('radio', id, user, { type: 'pick', round, value: round % 2 });
  await assert.rejects(pick('stranger', 0), { status: 403 });
  for (let round = 0; round < 3; round++) await pick('owner', round);
  const candidates = await Promise.allSettled(['second', 'third'].map(user => games.act('radio', id, user, { type: 'join' })));
  assert.equal(candidates.filter(item => item.status === 'fulfilled').length, 1);
  const partner = candidates[0].status === 'fulfilled' ? 'second' : 'third';
  const waiting = await reopen().get('radio', id, partner);
  assert.equal(waiting.partnerCount, 3);
  assert.deepEqual(waiting.mine, []);
  assert.equal(waiting.answers, undefined);
  await pick(partner, 0);
  await assert.rejects(pick(partner, 0), { status: 409 });
  await pick(partner, 1);
  assert.equal((await pick(partner, 2)).done, true);
  assert.deepEqual((await games.get('radio', id, 'owner')).answers, [[0, 1, 0], [0, 1, 0]]);
  expire();
  await assert.rejects(games.get('radio', id, partner), { status: 404 });
});

test('repair assigns complementary roles, transmits signals and rejects stale operations', async context => {
  const { games } = await fixture(context);
  const { id } = await games.create('repair', 'tech');
  await games.act('repair', id, 'book', { type: 'join' });
  for (let round = 0; round < 3; round++) {
    const panel = await games.get('repair', id, 'tech');
    assert.equal(panel.rows, undefined);
    assert.equal((await games.get('repair', id, 'book')).signal, null);
    await assert.rejects(games.act('repair', id, 'book', { type: 'connect', round, revision: panel.revision, value: 0 }));
    await games.act('repair', id, 'tech', { type: 'signal', revision: panel.revision, round });
    const book = await games.get('repair', id, 'book');
    const value = book.rows.find(row => row.signal === book.signal).port;
    const relay = await games.act('repair', id, 'book', { type: 'relay', value, revision: book.revision, round });
    await assert.rejects(games.act('repair', id, 'tech', { type: 'connect', value, revision: panel.revision, round }), { status: 409 });
    const result = await games.act('repair', id, 'tech', { type: 'connect', value, revision: relay.revision, round });
    assert.equal(result.round, round + 1);
    assert.equal(result.done, round === 2);
  }
});

test('repair ends after three crossed wires', async context => {
  const { games } = await fixture(context);
  const { id } = await games.create('repair', 'tech');
  await games.act('repair', id, 'book', { type: 'join' });
  let state = await games.get('repair', id, 'tech');
  const book = await games.get('repair', id, 'book');
  const wrong = (book.rows.find(row => row.signal === state.signal).port + 1) % 3;
  for (let attempt = 0; attempt < 3; attempt++) state = await games.act('repair', id, 'tech', { type: 'connect', round: 0, revision: state.revision, value: wrong });
  assert.equal(state.lives, 0); assert.equal(state.done, true);
  await assert.rejects(games.act('repair', id, 'tech', { type: 'signal', round: 0, revision: state.revision }), { status: 409 });
});
