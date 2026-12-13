const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { migrate } = require('./migrate-default-names.cjs');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-names-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'profiles.json');
}

test('dry run, exact legacy match, backup, verified rewrite and one-time execution', t => {
  const file = fixture(t);
  const profiles = ['星球旅人 AB12', '星球旅人 0001', '星球旅人', '星球旅人 ABCD', '星球旅人 0004!', '云眠', '星球旅人 0006'].map((name, i) => ({
    uuid: 'abcd000' + i + '-122b-4a8b-8a4b-0d2b0f4f3552',
    userId: i === 0 ? 'Userab12' : 'renamed' + i,
    name, isSystem: i === 6, bio: 'keep', updatedAt: 'unchanged', extra: { preserve: true }
  }));
  const data = { profiles, version: 1 };
  const original = JSON.stringify(data);
  fs.writeFileSync(file, original);
  assert.deepEqual(migrate(file), { total: 7, matched: 2, preserved: 5 });
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.deepEqual(migrate(file, true), { total: 7, matched: 2, preserved: 5, remaining: 0 });
  const backup = fs.readdirSync(path.dirname(file)).find(name => name.endsWith('.bak'));
  assert.equal(fs.readFileSync(path.join(path.dirname(file), backup), 'utf8'), original);
  const result = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const i of [0, 1]) {
    assert.match(result.profiles[i].name, /^[一-龥]{1,5}$/);
    profiles[i].name = result.profiles[i].name;
  }
  assert.deepEqual(result, data);
  result.profiles[0].name = '星球旅人 AB12';
  fs.writeFileSync(file, JSON.stringify(result));
  assert.equal(migrate(file, true).status, 'already applied');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), result);
});

test('invalid data aborts without replacing the original', t => {
  const file = fixture(t);
  fs.writeFileSync(file, '{}');
  assert.throws(() => migrate(file, true));
  assert.equal(fs.readFileSync(file, 'utf8'), '{}');
});
