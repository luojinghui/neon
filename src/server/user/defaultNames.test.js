const assert = require('node:assert/strict');
const test = require('node:test');
const { catalog, generateDefaultName } = require('./defaultNames');

test('all names fit their bucket and the cross-style library contains the reviewed examples', () => {
  const names = new Set();
  for (const row of catalog) {
    row.forEach(({ all, featured }, i) => {
      assert.ok(featured.length && featured.every(name => all.includes(name)));
      for (const name of all) {
        assert.match(name, /^[一-龥]{1,5}$/);
        assert.equal(name.length, i + 1);
        names.add(name);
      }
    });
  }
  assert.ok(names.size >= 10000);
  for (const name of ['屿', '云眠', '月见川', '晚风知意', '橘子星球', '星河来信', '住在月亮上']) assert.ok(names.has(name));
});

test('the two independent draws cover all style and length percentiles', () => {
  const styles = [35, 30, 25, 5, 5].flatMap((size, i) => Array(size).fill(i));
  const lengths = [5, 30, 30, 25, 10].flatMap((size, i) => Array(size).fill(i));
  for (const [s, style] of styles.entries()) {
    for (const [l, length] of lengths.entries()) {
      const draws = [s, l, 0, 0];
      assert.equal(generateDefaultName(undefined, () => draws.shift()), catalog[style][length].featured[0]);
    }
  }
});

test('avoids collisions until the chosen bucket is exhausted, then allows plain duplicates', () => {
  const { all } = catalog[0][0];
  assert.equal(generateDefaultName(new Set([all[0]]), () => 0), all[1]);
  assert.equal(generateDefaultName(new Set(all), () => 0), all[0]);
});
