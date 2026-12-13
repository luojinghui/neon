const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
function writeAtomic(file, data) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temp, data, { flag: 'wx', mode: 0o600, flush: true });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

// Run offline between stopping the single writer and starting the new release.
function migrateProfiles(file, apply, { version, matches, rewrite }) {
  const marker = file + '.' + version + '.done';
  if (fs.existsSync(marker)) return { status: 'already applied' };
  if (!fs.existsSync(file)) return { status: 'no profiles file' };
  if (!fs.lstatSync(file).isFile()) throw new Error('Expected a regular profile file');
  const original = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(original);
  if (!Array.isArray(data.profiles)) throw new Error('Invalid profile data');
  const targets = data.profiles.filter(matches);
  const summary = { total: data.profiles.length, matched: targets.length, preserved: data.profiles.length - targets.length };
  if (!apply) return summary;

  if (targets.length) {
    rewrite(data.profiles, targets);
    const next = JSON.stringify(data, null, 2);
    fs.writeFileSync(file + '.' + version + '.' + Date.now() + '.bak', original, { flag: 'wx', mode: 0o600, flush: true });
    if (fs.readFileSync(file, 'utf8') !== original) throw new Error('Profile data changed while migrating');
    writeAtomic(file, next);
    if (fs.readFileSync(file, 'utf8') !== next) throw new Error('Profile write verification failed');
  }
  const remaining = JSON.parse(fs.readFileSync(file, 'utf8')).profiles.filter(matches).length;
  if (remaining) throw new Error('Unmigrated profiles remain');
  writeAtomic(marker, JSON.stringify(summary));
  return { ...summary, remaining };
}

module.exports = { migrateProfiles };
