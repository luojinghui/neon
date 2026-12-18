const { randomInt } = require('node:crypto');

// Omit o/0 and i/l/1 only for newly generated codes.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function generateCloudPassword(length) {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

/** @param {unknown} value */
function cloudPasswordQuery(value) {
  if (typeof value !== 'string') return null;
  const password = value.trim();
  if (!/^[a-z0-9]{2,4}$/i.test(password)) return null;
  // Older records can contain uppercase letters.
  return new RegExp(`^${password.toLowerCase()}$`, 'i');
}

module.exports = { generateCloudPassword, cloudPasswordQuery };
