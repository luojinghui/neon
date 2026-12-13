const { migrateProfiles } = require('./migrate-profiles.cjs');
const { generateDefaultName } = require('../src/server/user/defaultNames');

function isLegacyDefault({ uuid, name, userId, isSystem }) {
  if (isSystem || !/^[a-z0-9]{3,20}$/i.test(userId) || typeof userId !== 'string') return false;
  if (typeof uuid !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uuid)) return false;
  // The browser initially requested Soul + the first 8 hex digits. The userId can change independently.
  return name === '星球旅人 ' + userId.slice(-4).toUpperCase() ||
    name === '星球旅人 ' + uuid.slice(4, 8).toUpperCase();
}

function migrate(file, apply = false) {
  return migrateProfiles(file, apply, {
    version: 'default-names-v1',
    matches: isLegacyDefault,
    rewrite(profiles, targets) {
      const taken = new Set(profiles.map(profile => profile.name));
      for (const profile of targets) {
        profile.name = generateDefaultName(taken);
        taken.add(profile.name);
      }
    }
  });
}

module.exports = { migrate };

if (require.main === module) {
  const file = process.env.USER_PROFILE_DATA_FILE;
  if (!file) throw new Error('USER_PROFILE_DATA_FILE is required');
  console.log('Default names preflight:', JSON.stringify(migrate(file)));
  if (process.argv[2] === '--apply') console.log('Default names verified:', JSON.stringify(migrate(file, true)));
}
