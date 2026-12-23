const { validGreeting, validSign, validEmoji } = require('../../lib/fireworksText');
const { parts, dateStyles, limits, validCardText, validDay, validTime } = require('../../lib/fireworksCard');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { z } = require('zod');
const { writeFileAtomic } = require('../storage/filePersistence');

const lifetime = 30 * 24 * 60 * 60 * 1000;
const idPattern = /^[a-f0-9]{32}$/;
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const unit = z.number().min(0).max(1);
const shot = z.strictObject({ x: unit, y: unit, color });
const outline = z.array(z.tuple([unit, unit])).max(1400);
// p1 encodes one 24-bit particle as four unpadded base64 characters.
const particles = z.string().refine((value) => {
  const count = (value.length - 3) / 4;
  return Number.isInteger(count) && count >= 1 && count <= 24576 && /^p1:[A-Za-z0-9+/]+$/.test(value);
});
const gallery = z.array(z.union([particles, outline.min(1)]));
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
    beats: beats.max(600),
    duration: z.literal([30, 60, 90, 120]),
    ending: z.enum(['heart', 'rain', 'stars', 'butterfly', 'flower', 'rings', 'emoji', 'none']),
    sign: z.string().refine(validSign),
    emoji: z.string().refine(validEmoji),
    sequence: z.array(z.union([common.text.refine((s) => !!s.trim()), z.int().min(0).max(5)])).max(12)
  })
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
  calendar: day.optional()
});
const creation = z.strictObject({ kind: z.enum(['show', 'room']), show: z.union([story, legacy]), card: card.optional() });

function digest(key) {
  return createHash('sha256').update(key).digest('hex');
}
function owns(entry, key) {
  return typeof key === 'string' && key.length === 48 && digest(key) === entry.hash;
}

function summarize(id, entry) {
  if (!entry) return null;
  const { kind, show, card, expires } = entry;
  const messages = show.sequence ? show.sequence.filter((item) => typeof item === 'string') : [show.text];
  return {
    id,
    kind,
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
    card
  };
}

// Keep each snapshot separate, alongside Neon's persistent share data across releases.
function createStore(
  directory = path.join(path.dirname(process.env.DOODLE_SHARE_DATA_FILE || '.data/shares.json'), 'fireworks'),
  now = Date.now
) {
  const file = (id) => path.join(directory, id + '.json');
  // Snapshots never change once written, so each one is only parsed for the admin list once.
  let summaries = new Map();
  async function read(id) {
    if (typeof id !== 'string' || !idPattern.test(id)) return null;
    let record;
    try {
      record = JSON.parse(await fs.readFile(file(id), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
    if (record.expires > now()) return record;
    await fs.rm(file(id), { force: true });
    return null;
  }
  async function create(input) {
    const { kind, show, card } = creation.parse(input);
    const id = randomBytes(16).toString('hex');
    const key = randomBytes(24).toString('hex');
    const expires = now() + lifetime;
    await writeFileAtomic(file(id), JSON.stringify({ kind, show, card, expires, hash: digest(key) }));
    return { id, key, expires, kind };
  }
  async function revoke(id, key) {
    const entry = await read(id);
    // Retrying after a lost response must also clear the creator's local record.
    if (!entry) return idPattern.test(id);
    if (!owns(entry, key)) return false;
    await fs.rm(file(id), { force: true });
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
    await fs.rm(file(id), { force: true });
    return true;
  }
  async function cleanup() {
    const files = await fs.readdir(directory).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const name of files) {
      if (!/^[a-f0-9]{32}\.json$/.test(name)) continue;
      const stat = await fs.stat(path.join(directory, name)).catch(() => null);
      if (stat && stat.mtimeMs + lifetime <= now()) await read(name.slice(0, -5));
    }
  }
  return { read, create, revoke, list, discard, cleanup };
}

module.exports = { createStore, lifetime, owns, shot };
