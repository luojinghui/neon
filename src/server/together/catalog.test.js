const test = require('node:test');
const assert = require('node:assert/strict');
const { browse, lookup, fromJamendo } = require('./catalog');
const { manifest } = require('./sessions');

test('public domain recordings support Chinese search, pagination, streaming and saving', async () => {
  const { tracks, more } = await browse({ query: '巴赫' });
  assert.equal(more, true);
  assert.equal(tracks.length, 12);
  assert.match(tracks[0].title, /Bach/);
  assert.notEqual((await browse({ query: '巴赫', page: 1 })).tracks[0].id, tracks[0].id);
  for (const t of tracks) {
    assert.equal(t.download, t.url);
    assert.equal(lookup(t.id).artist, t.artist);
    assert.match(t.url, /^https:\/\/archive\.org\/download\/MusopenCollectionAsFlac\/.+\.mp3$/);
  }
  assert.throws(() => lookup('arbitrary'), /失效/);
});
test('provider tracks only link to permitted origins and respect individual download grants', () => {
  const t = {
    id: 1,
    audio: 'https://example.com/audio',
    license_ccurl: 'http://creativecommons.org/licenses/by/3.0/',
    audiodownload: 'https://prod.jamendo.com/file.mp3'
  };
  assert.equal(fromJamendo(t).download, '');
  assert.equal(fromJamendo(t).url, '');
  assert.equal(fromJamendo({ ...t, audiodownload_allowed: true }).download, t.audiodownload);
});
test('local media enforces count, format, total size and safe names', () => {
  const f = { type: 'image/jpeg', size: 23, name: 'dir/pic.jpg' };
  assert.equal(manifest('album', [f])[0].name, 'dirpic.jpg');
  assert.throws(() => manifest('video', [f]));
  assert.throws(() => manifest('album', [{ ...f, size: 268435457 }]));
  assert.throws(() => manifest('album', Array(31).fill(f)));
});
