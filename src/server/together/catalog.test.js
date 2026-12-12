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

test('default selection mixes composers without dropping or repeating recordings across pages', async () => {
  const first = await browse({});
  assert.equal(new Set(first.tracks.map((t) => t.title.split(' - ')[0])).size, 12);
  const all = [...first.tracks];
  for (let page = 1; page < 20; page++) {
    const next = await browse({ page });
    all.push(...next.tracks);
    if (!next.more) break;
  }
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  assert.equal(all.length, require('./musopen.json').length);
  assert.match((await browse({ query: '巴赫' })).tracks[1].title, /Variation 1$/);
});
test('duplicate recordings are hidden across providers, pages and the shared queue', () => {
  const { uniqueTracks } = require('../../lib/togetherTracks');
  const track = { id: '1', title: 'Sonata 1', artist: 'Shelley Katz', url: 'a' };
  const repeat = { id: '2', title: '  SONATA   １ ', artist: 'shelley KATZ', url: 'b' };
  const variants = [
    { ...repeat, id: '3', url: 'c', title: 'Sonata 2' },
    { ...repeat, id: '4', url: 'd', artist: 'Other' }
  ];
  const rest = [
    repeat,
    { ...repeat, id: '1', title: 'Other title' },
    { ...repeat, id: '5', url: 'a', title: 'Alias' },
    ...variants
  ];
  assert.deepEqual(uniqueTracks([track, ...rest]), [track, ...variants]);
  assert.deepEqual(uniqueTracks(rest, [track]), variants);
});
test('Jamendo filters repeats and invalid rows before indexing, keeping pagination by raw page size', async (t) => {
  const old = process.env.JAMENDO_CLIENT_ID;
  process.env.JAMENDO_CLIENT_ID = 'fixture';
  t.after(() => {
    if (old === undefined) delete process.env.JAMENDO_CLIENT_ID;
    else process.env.JAMENDO_CLIENT_ID = old;
  });
  const song = {
    id: 501,
    name: 'Night',
    artist_name: 'Sky',
    audio: 'https://cdn.jamendo.com/a.mp3',
    shareurl: 'https://www.jamendo.com/track/501',
    license_ccurl: 'https://creativecommons.org/licenses/by/3.0/'
  };
  const results = [
    song,
    { ...song, id: 502, name: ' NIGHT ', audio: 'https://cdn.jamendo.com/b.mp3' },
    { ...song, id: 503, artist_name: 'Sea', audio: 'https://cdn.jamendo.com/c.mp3' },
    null,
    ...Array(8).fill(song)
  ];
  t.mock.method(global, 'fetch', async () => Response.json({ headers: { status: 'success' }, results }));
  const result = await browse({ source: 'Jamendo' });
  assert.deepEqual(
    result.tracks.map((t) => t.id),
    ['j501', 'j503']
  );
  assert.equal(result.more, true);
  assert.throws(() => lookup('j502'), /失效/);
});
