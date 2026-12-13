const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { migrate } = require('./migrate-default-ids.cjs');
const { generateDefaultUserId } = require('../src/server/user/defaultUserId');

test('only exact UUID-derived defaults change, once, with an intact backup', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-ids-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'profiles.json');
  const profiles = ['SoulABCD0000', 'SoulABCD000112', 'SoulABCD0002122B4A8B', 'SoulDEADBEEF', 'soulabcd0004', 'SoulABCD0005', 'Mika1234', 'SoulABCD00071'].map((userId, i) => ({
    uuid: 'abcd000' + i + '-122b-4a8b-8a4b-0d2b0f4f3552', userId, isSystem: i === 5, name: '自选昵称', extra: i
  }));
  const original = JSON.stringify({ profiles, version: 1 });
  fs.writeFileSync(file, original);
  const summary = { total: 8, matched: 3, preserved: 5 };
  assert.deepEqual(migrate(file), summary);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.deepEqual(migrate(file, true), { ...summary, remaining: 0 });
  const result = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(new Set(result.profiles.map(p => p.userId.toLowerCase())).size, profiles.length);
  for (const i of [0, 1, 2]) {
    assert.match(result.profiles[i].userId, /^[a-z]{4}[0-9]{4}$/);
    profiles[i].userId = result.profiles[i].userId;
  }
  assert.deepEqual(result, { profiles, version: 1 });
  assert.equal(fs.readFileSync(path.join(dir, fs.readdirSync(dir).find(name => name.endsWith('.bak'))), 'utf8'), original);
  assert.equal(migrate(file, true).status, 'already applied');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), result);
});

test('a collision retries with a different ID and preserves zero padding', () => {
  let number = 0;
  assert.equal(generateDefaultUserId(id => id !== 'baba0000', max => max === 10000 ? number++ : 0), 'baba0001');
});
