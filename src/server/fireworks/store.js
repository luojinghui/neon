const { validGreeting, validSign, validEmoji } = require('../../lib/fireworksText');
const { parts, dateStyles, limits, validCardText, validDay, validTime } = require('../../lib/fireworksCard');
const { places, tones, bases, photoLimits } = require('../../lib/fireworksBackdrop');
const { inspect } = require('./photo');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { z } = require('zod');
const { writeFileAtomic } = require('../storage/filePersistence');

const lifetime = 30 * 24 * 60 * 60 * 1000;
// An uploaded photo that never becomes part of a link is removed after an hour.
const waiting = 60 * 60 * 1000;
const idPattern = /^[a-f0-9]{32}$/;
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const unit = z.number().min(0).max(1);
const outline = z.array(z.tuple([unit, unit])).max(1400);
// p1 encodes one 24-bit particle as four unpadded base64 characters.
const particles = z.string().refine((value) => {
  const count = (value.length - 3) / 4;
  return Number.isInteger(count) && count >= 1 && count <= 24576 && /^p1:[A-Za-z0-9+/]+$/.test(value);
});
const gallery = z.array(z.union([particles, outline.min(1)]));
// The photo itself is stored beside the snapshot, which only keeps the framing.
const backdrop = z.discriminatedUnion('scene', [
  z.strictObject({ scene: z.enum(places), tone: z.enum(tones) }),
  z.strictObject({
    scene: z.literal('photo'),
    photo: z.strictObject({ x: unit, y: unit, zoom: z.number().min(1).max(photoLimits.zoom), light: unit, base: z.enum(bases) })
  })
]);
const common = {
  text: z.string().refine(validGreeting),
  color,
  theme: z.enum(['birthday', 'anniversary', 'newyear']).optional(),
  voice: z.boolean().optional()
};
const beats = z.array(z.number().min(0)).refine((values) => values.every((v, i) => !i || v - values[i - 1] >= 0.19));

// Older clients send a single outline or a gallery on the original minute-long score.
const legacy = z
  .strictObject({
    ...common,
    outline: outline.optional(),
    outlines: gallery.max(3).optional(),
    beats: beats.max(300).refine((values) => values.every((v) => v < 60))
  })
  .refine((s) => (s.outline === undefined) !== (s.outlines === undefined));

const story = z
  .strictObject({
    ...common,
    outlines: gallery.max(6),
    backdrop: backdrop.optional(),
    beats: beats.max(600),
    duration: z.literal([30, 60, 90, 120]),
    ending: z.enum(['heart', 'rain', 'stars', 'butterfly', 'flower', 'rings', 'emoji', 'none']),
    sign: z.string().refine(validSign),
    emoji: z.string().refine(validEmoji),
    sequence: z.array(z.union([common.text.refine((s) => !!s.trim()), z.int().min(0).max(5)])).max(12),
    // Works without a version keep playing on the score they were made with.
    version: z.literal(2).optional(),
    light: z.enum(['bright', 'soft']).optional(),
    match: z.boolean().optional()
  })
  .refine(({ version, light, match }) => version === 2 || (light === undefined && match === undefined))
  .refine(({ sequence, outlines, beats, duration, text }) => {
    const messages = sequence.filter((item) => typeof item === 'string');
    const photos = sequence.filter((item) => typeof item === 'number');
    // Every photo appears exactly once. A stale index must never retarget a different portrait.
    return (
      messages.length <= 6 &&
      text === (messages[0] ?? '') &&
      photos.length === outlines.length &&
      new Set(photos).size === photos.length &&
      photos.every((index) => index < outlines.length) &&
      beats.every((v) => v < duration)
    );
  });
const line = (limit) => z.string().refine((value) => validCardText(value, limit));
const day = z.string().refine(validDay);
const card = z.strictObject({
  look: z.strictObject(Object.fromEntries(Object.entries(parts).map(([part, keys]) => [part, z.enum(keys)]))),
  to: line(limits.to),
  title: line(limits.title),
  body: line(limits.body),
  from: line(limits.from),
  date: day,
  time: z.string().refine(validTime).optional(),
  dateStyle: z.enum(dateStyles),
  calendar: day.optional(),
  // Which part of the window photo is visible. The file is stored beside the snapshot.
  photo: z.strictObject({ x: unit, y: unit }).optional()
});
const creation = z
  .strictObject({
    // Older editors still submit room. Always publish a standalone show.
    kind: z.enum(['show', 'room']).transform(() => 'show'),
    show: z.union([story, legacy]),
    card: card.optional(),
    // Upload tokens: the backdrop photo and the photo in the card window.
    photo: z.string().regex(idPattern).optional(),
    picture: z.string().regex(idPattern).optional()
  })
  .refine(({ show, photo }) => (show.backdrop?.scene === 'photo') === (photo !== undefined))
  .refine(({ card, picture }) => (card?.photo !== undefined) === (picture !== undefined))
  .refine(({ photo, picture }) => !photo || photo !== picture);

function digest(key) {
  return createHash('sha256').update(key).digest('hex');
}
function owns(entry, key) {
  return typeof key === 'string' && key.length === 48 && digest(key) === entry.hash;
}

function summarize(id, entry) {
  if (!entry) return null;
  const { show, card, expires } = entry;
  const messages = show.sequence ? show.sequence.filter((item) => typeof item === 'string') : [show.text];
  return {
    id,
    created: expires - lifetime,
    expires,
    messages: messages.filter((item) => item.trim()),
    portraits: show.outlines?.length ?? (show.outline?.length ? 1 : 0),
    theme: show.theme,
    // Links made before the editor had these fields play for a minute without a chosen ending.
    duration: show.duration ?? 60,
    ending: show.ending,
    emoji: show.emoji,
    sign: show.sign,
    voice: !!show.voice,
    backdrop: show.backdrop,
    card
  };
}

// Keep each snapshot separate, alongside Neon's persistent share data across releases.
function createStore(
  directory = path.join(path.dirname(process.env.DOODLE_SHARE_DATA_FILE || '.data/shares.json'), 'fireworks'),
  now = Date.now
) {
  const file = (id) => path.join(directory, id + '.json');
  // The backdrop photo ends in .photo, the one in the card window in .card.
  const image = (id, slot) => path.join(directory, id + (slot === 'card' ? '.card' : '.photo'));
  // Snapshots never change once written, so each one is only parsed for the admin list once.
  let summaries = new Map();
  const upload = (token) => path.join(directory, token + '.upload');
  // Photos go first: an interrupted removal must never leave them readable or orphaned.
  async function remove(id) {
    await fs.rm(image(id), { force: true });
    await fs.rm(image(id, 'card'), { force: true });
    await fs.rm(file(id), { force: true });
  }
  async function read(id) {
    if (typeof id !== 'string' || !idPattern.test(id)) return null;
    let record;
    try {
      record = JSON.parse(await fs.readFile(file(id), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
    if (record.expires > now()) {
      record.kind = 'show';
      return record;
    }
    await remove(id);
    return null;
  }
  async function create(input) {
    const { kind, show, card, photo, picture } = creation.parse(input);
    const id = randomBytes(16).toString('hex');
    const key = randomBytes(24).toString('hex');
    const expires = now() + lifetime;
    // Renaming claims the upload, so one photo can never belong to two links.
    const claim = (token, slot) =>
      fs.rename(upload(token), image(id, slot)).catch((error) => {
        if (error.code === 'ENOENT') throw Object.assign(Error('Unknown photo'), { status: 400 });
        throw error;
      });
    try {
      if (photo) await claim(photo);
      if (picture) await claim(picture, 'card');
      await writeFileAtomic(file(id), JSON.stringify({ kind, show, card, expires, hash: digest(key) }));
    } catch (error) {
      await remove(id);
      throw error;
    }
    return { id, key, expires, kind };
  }
  async function savePhoto(data) {
    if (!inspect(data)) throw Object.assign(Error('Unsupported photo'), { status: 400 });
    const token = randomBytes(16).toString('hex');
    await writeFileAtomic(upload(token), data);
    return token;
  }
  async function readPhoto(id, slot) {
    const entry = await read(id);
    if (!entry || !(slot === 'card' ? entry.card?.photo : entry.show.backdrop?.scene === 'photo')) return null;
    const data = await fs.readFile(image(id, slot)).catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    return data && { data, type: inspect(data) };
  }
  async function revoke(id, key) {
    const entry = await read(id);
    // Retrying after a lost response must also clear the creator's local record.
    if (!entry) return idPattern.test(id);
    if (!owns(entry, key)) return false;
    await remove(id);
    return true;
  }
  /** Every link that still works, newest first. The creator's key hash and particle data stay out. */
  async function list() {
    const files = await fs.readdir(directory).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const found = new Map();
    for (const name of files) {
      const id = name.endsWith('.json') ? name.slice(0, -5) : '';
      if (!idPattern.test(id)) continue;
      try {
        const summary = summaries.get(id) ?? summarize(id, await read(id));
        if (summary && summary.expires > now()) found.set(id, summary);
      } catch (error) {
        // One damaged file must not hide the other links.
        console.error('Fireworks link could not be read:', id, error.message);
      }
    }
    summaries = found;
    return [...found.values()].sort((a, b) => b.created - a.created);
  }
  async function discard(id) {
    if (!(await read(id))) return false;
    await remove(id);
    return true;
  }
  async function cleanup() {
    const files = await fs.readdir(directory).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const name of files) {
      const [, id, kind] = /^([a-f0-9]{32})\.(json|photo|card|upload)$/.exec(name) ?? [];
      if (!id) continue;
      const stat = await fs.stat(path.join(directory, name)).catch(() => null);
      if (!stat) continue;
      if (kind === 'json') {
        if (stat.mtimeMs + lifetime <= now()) await read(id);
      } else if (stat.mtimeMs + waiting <= now()) {
        // Abandoned uploads, and photos whose link was never written or is gone.
        if (kind === 'upload' || !(await read(id))) await fs.rm(path.join(directory, name), { force: true });
      }
    }
  }
  return { read, create, revoke, list, discard, cleanup, savePhoto, readPhoto };
}

module.exports = { createStore, lifetime };
