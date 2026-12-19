const { validGreeting } = require('../../lib/fireworksText');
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
const creation = z.strictObject({
  kind: z.enum(['show', 'room']),
  show: z
    .strictObject({
      text: z.string().refine(validGreeting),
      color,
      theme: z.enum(['birthday', 'anniversary', 'newyear']).optional(),
      voice: z.boolean().optional(),
      // Accept existing single-image clients during rollout, never both formats.
      outline: outline.optional(),
      outlines: z.array(z.union([particles, outline.min(1)])).max(3).optional(),
      beats: z
        .array(z.number().min(0).lt(60))
        .max(300)
        .refine((values) => values.every((v, i) => !i || v - values[i - 1] >= 0.19))
    })
    .refine((s) => (s.outline === undefined) !== (s.outlines === undefined))
});

function digest(key) {
  return createHash('sha256').update(key).digest('hex');
}
function owns(entry, key) {
  return typeof key === 'string' && key.length === 48 && digest(key) === entry.hash;
}

// Keep each snapshot separate, alongside Neon's persistent share data across releases.
function createStore(
  directory = path.join(path.dirname(process.env.DOODLE_SHARE_DATA_FILE || '.data/shares.json'), 'fireworks'),
  now = Date.now
) {
  const file = (id) => path.join(directory, id + '.json');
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
    const { kind, show } = creation.parse(input);
    const id = randomBytes(16).toString('hex');
    const key = randomBytes(24).toString('hex');
    const expires = now() + lifetime;
    await writeFileAtomic(file(id), JSON.stringify({ kind, show, expires, hash: digest(key) }));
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
  return { read, create, revoke, cleanup };
}

module.exports = { createStore, lifetime, owns, shot };
