const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { generateDefaultName } = require('../src/server/user/defaultNames');

function isLegacyDefault({ uuid, name, userId, isSystem }) {
  if (isSystem || !/^[a-z0-9]{3,20}$/i.test(userId) || typeof userId !== 'string') return false;
  if (typeof uuid !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uuid)) return false;
  // The browser initially requested Soul + the first 8 hex digits. The userId can change independently.
  return name === '星球旅人 ' + userId.slice(-4).toUpperCase() ||
    name === '星球旅人 ' + uuid.slice(4, 8).toUpperCase();
}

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
function migrate(file, apply = false) {
  const marker = file + '.default-names-v1.done';
  if (fs.existsSync(marker)) return { status: 'already applied' };
  if (!fs.existsSync(file)) return { status: 'no profiles file' };
  if (!fs.lstatSync(file).isFile()) throw new Error('Expected a regular profile file');
  const original = fs.readFileSync(file, 'utf8');
  const data = JSON.parse(original);
  if (!Array.isArray(data.profiles)) throw new Error('Invalid profile data');
  const targets = data.profiles.filter(isLegacyDefault);
  const summary = { total: data.profiles.length, matched: targets.length, preserved: data.profiles.length - targets.length };
  if (!apply) return summary;

  if (targets.length) {
    const taken = new Set(data.profiles.map(profile => profile.name));
    for (const profile of targets) {
      profile.name = generateDefaultName(taken);
      taken.add(profile.name);
    }
    const next = JSON.stringify(data, null, 2);
    fs.writeFileSync(file + '.default-names-v1.' + Date.now() + '.bak', original, { flag: 'wx', mode: 0o600, flush: true });
    if (fs.readFileSync(file, 'utf8') !== original) throw new Error('Profile data changed while migrating');
    writeAtomic(file, next);
    if (fs.readFileSync(file, 'utf8') !== next) throw new Error('Profile write verification failed');
  }
  const remaining = JSON.parse(fs.readFileSync(file, 'utf8')).profiles.filter(isLegacyDefault).length;
  if (remaining) throw new Error('Unmigrated default names remain');
  writeAtomic(marker, JSON.stringify(summary));
  return { ...summary, remaining };
}

module.exports = { migrate };

if (require.main === module) {
  const file = process.env.USER_PROFILE_DATA_FILE;
  if (!file) throw new Error('USER_PROFILE_DATA_FILE is required');
  console.log('Default names preflight:', JSON.stringify(migrate(file)));
  if (process.argv[2] === '--apply') console.log('Default names verified:', JSON.stringify(migrate(file, true)));
}
