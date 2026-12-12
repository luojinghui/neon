// Preserve movement numbers, accents and version names: these distinguish recordings.
const normalize = (value) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Keep the first playable result, including when a provider repeats tracks across pages.
 * @template {{id: string, url: string, artist: string, title: string}} T
 * @param {T[]} tracks
 * @param {T[]} [exclude]
 * @returns {T[]}
 */
function uniqueTracks(tracks, exclude = []) {
  const ids = new Set(),
    urls = new Set(),
    names = new Set();
  const add = (track) => {
    const name = normalize(track.artist) + '\0' + normalize(track.title);
    const fresh = !ids.has(track.id) && !urls.has(track.url) && !names.has(name);
    ids.add(track.id);
    urls.add(track.url);
    names.add(name);
    return fresh;
  };
  exclude.forEach(add);
  return tracks.filter(add);
}

module.exports = { uniqueTracks };
