const { migrateProfiles } = require('./migrate-profiles.cjs');
const { generateDefaultUserId, isLegacyUserId } = require('../src/server/user/defaultUserId');

function migrate(file, apply = false) {
  return migrateProfiles(file, apply, {
    version: 'default-ids-v1',
    matches: isLegacyUserId,
    rewrite(profiles, targets) {
      const taken = new Set(profiles.map(profile => profile.userId.toLowerCase()));
      for (const profile of targets) {
        profile.userId = generateDefaultUserId(candidate => !taken.has(candidate));
        taken.add(profile.userId);
      }
    }
  });
}

module.exports = { migrate };

if (require.main === module) {
  const file = process.env.USER_PROFILE_DATA_FILE;
  if (!file) throw new Error('USER_PROFILE_DATA_FILE is required');
  console.log('Default IDs preflight:', JSON.stringify(migrate(file)));
  if (process.argv[2] === '--apply') console.log('Default IDs verified:', JSON.stringify(migrate(file, true)));
}
