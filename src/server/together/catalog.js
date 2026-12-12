// Snapshot of https://archive.org/metadata/MusopenCollectionAsFlac (Public Domain Mark).
// No recordings are hosted or proxied by Neon.
const { uniqueTracks } = require('../../lib/togetherTracks');
const snapshot = require('./musopen.json');
const { createHash } = require('node:crypto');
const aliases = {
  巴赫: 'bach',
  贝多芬: 'beethoven',
  莫扎特: 'mozart',
  海顿: 'haydn',
  勃拉姆斯: 'brahms',
  柴可夫斯基: 'tchaikovsky',
  舒伯特: 'schubert',
  德沃夏克: 'dvořák',
  门德尔松: 'mendelssohn',
  格里格: 'grieg',
  交响曲: 'symphony',
  奏鸣曲: 'sonata',
  变奏曲: 'variations'
};
function makeTrack([file, title, artist]) {
  const url =
    'https://archive.org/download/MusopenCollectionAsFlac/' + file.split('/').map(encodeURIComponent).join('/');
  return {
    id: 'm' + createHash('sha256').update(file).digest('hex').slice(0, 16),
    source: 'Musopen',
    title,
    artist,
    url,
    download: url,
    link: 'https://archive.org/details/MusopenCollectionAsFlac',
    license: 'https://creativecommons.org/publicdomain/mark/1.0/'
  };
}
// The snapshot starts with 32 Goldberg variations. Mix composers on the home
// page, but keep movements in their original order for explicit searches.
function mixComposers(tracks) {
  const counts = new Map();
  const rounds = [];
  for (const track of tracks) {
    const composer = track.title.split(' - ', 1)[0];
    const round = counts.get(composer) || 0;
    (rounds[round] ??= []).push(track);
    counts.set(composer, round + 1);
  }
  return rounds.flat();
}
let collection = uniqueTracks(snapshot.map(makeTrack));
let featured = mixComposers(collection);
const index = new Map(collection.map((track) => [track.id, track]));
const localSize = index.size;
// Serve the known-good index immediately. Revalidate with the hosted catalog in the
// background, without sending a visitor's search terms to Internet Archive.
let refreshAfter = 0;
async function refreshCollection() {
  if (Date.now() < refreshAfter || process.env.NODE_TEST_CONTEXT) return;
  refreshAfter = Date.now() + 3600000;
  try {
    const response = await fetch('https://archive.org/metadata/MusopenCollectionAsFlac', {
      signal: AbortSignal.timeout(6000)
    });
    const data = await response.json();
    if (
      !response.ok ||
      !/^https?:\/\/creativecommons\.org\/publicdomain\/mark\/1\.0\/$/.test(data.metadata?.licenseurl)
    )
      return;
    const available = new Set(data.files.map((f) => f.name));
    const tracks = snapshot.filter(([file]) => available.has(file)).map(makeTrack);
    if (tracks.length) {
      collection = uniqueTracks(tracks);
      featured = mixComposers(collection);
    }
  } catch {
    /* Keep the bundled metadata when Archive is unavailable. */
  }
}
function safeUrl(value, domain) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && (url.hostname === domain || url.hostname.endsWith('.' + domain))) return url.href;
  } catch {}
  return '';
}
function fromJamendo(t) {
  return {
    id: 'j' + t.id,
    source: 'Jamendo',
    title: t.name,
    artist: t.artist_name,
    url: safeUrl(t.audio, 'jamendo.com'),
    link: safeUrl(t.shareurl || t.shorturl, 'jamendo.com'),
    license: safeUrl(String(t.license_ccurl).replace(/^http:/, 'https:'), 'creativecommons.org'),
    download: t.audiodownload_allowed === true ? safeUrl(t.audiodownload, 'jamendo.com') : ''
  };
}
async function browse({ query, source, page = 0 }) {
  const q = String(query || '')
    .trim()
    .slice(0, 80)
    .toLowerCase();
  const offset = Math.min(100, Math.max(0, parseInt(page, 10) || 0)) * 12;
  const client = process.env.JAMENDO_CLIENT_ID;
  if (source !== 'Jamendo') {
    void refreshCollection();
    const tracks = !q
      ? featured
      : collection.filter((t) =>
          [t.title, t.artist]
            .join(' ')
            .toLowerCase()
            .includes(Object.hasOwn(aliases, q) ? aliases[q] : q)
        );
    return { tracks: tracks.slice(offset, offset + 12), more: tracks.length > offset + 12, jamendo: Boolean(client) };
  }
  if (!client) throw new Error('尚未配置 Jamendo');
  const params = new URLSearchParams({
    client_id: client,
    limit: '12',
    offset: String(offset),
    format: 'json',
    ...(q ? { search: q } : { order: 'popularity_week' })
  });
  try {
    const response = await fetch('https://api.jamendo.com/v3.0/tracks/?' + params, {
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (result.headers?.status !== 'success') throw new Error();
    const tracks = uniqueTracks(
      result.results
        .filter(
          (t) =>
            t?.id &&
            typeof t.name === 'string' &&
            t.name.trim() &&
            typeof t.artist_name === 'string' &&
            t.artist_name.trim()
        )
        .map(fromJamendo)
        .filter((t) => t.url && t.link && t.license)
    );
    for (const t of tracks) {
      index.set(t.id, t);
      if (index.size > localSize + 500) index.delete([...index.keys()][localSize]);
    }
    return { tracks, more: offset < 1200 && result.results.length === 12, jamendo: true };
  } catch {
    throw new Error('Jamendo 暂时不可用，可切换至 Musopen');
  }
}
function lookup(id) {
  const t = index.get(id);
  if (!t) throw new Error('曲目失效，请重新搜索');
  return t;
}
module.exports = { browse, lookup, fromJamendo };
