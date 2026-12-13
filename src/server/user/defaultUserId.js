const { randomInt } = require('node:crypto');

function isLegacyUserId({ uuid, userId, isSystem }) {
  if (isSystem || typeof uuid !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uuid)) return false;
  const compact = uuid.replaceAll('-', '').toUpperCase();
  // Older clients requested eight hex digits. The server extended by pairs on collision.
  return [8, 10, 12, 14, 16].some(length => userId === 'Soul' + compact.slice(0, length));
}

function generateDefaultUserId(available, pick = randomInt) {
  const letter = alphabet => alphabet[pick(alphabet.length)];
  const syllable = () => letter('bcdfghjkmnprstvwxyz') + letter('aeiou');
  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate = syllable() + syllable() + String(pick(10000)).padStart(4, '0');
    if (available(candidate)) return candidate;
  }
  throw new Error('暂时无法生成 userId，请重试');
}

module.exports = { generateDefaultUserId, isLegacyUserId };
