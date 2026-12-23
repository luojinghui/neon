// Gift card vocabulary shared by the editor, the recipient page and Node.
// Published keys are stored in snapshots: add new ones, never rename or remove.
const { characters } = require('./fireworksText');

const parts = {
  gift: /** @type {const} */ (['kitten', 'gacha', 'pack', 'handheld', 'boba', 'box', 'calendar', 'packet', 'cake', 'envelope', 'matchbox', 'pouch', 'bouquet']),
  set: /** @type {const} */ (['stickers', 'checker', 'pixel', 'live', 'desktop', 'lunar', 'snow', 'sill', 'lanterns', 'party', 'leaves', 'moon', 'ridge', 'garden', 'stars']),
  frame: /** @type {const} */ (['booth', 'heart', 'popup', 'bubble', 'disc', 'ticket', 'arch', 'sun', 'moongate', 'garland', 'stamp', 'polaroid', 'film', 'lattice', 'curtain', 'wreath']),
  paper: /** @type {const} */ (['dots', 'doodle', 'checks', 'holo', 'plain', 'band', 'gold', 'lines', 'grid', 'motif', 'border', 'night']),
  layout: /** @type {const} */ (['left', 'center', 'vertical']),
  air: /** @type {const} */ (['heart', 'star', 'bubble', 'pixel', 'none', 'snow', 'petal', 'dust', 'foil', 'leaf']),
  palette: /** @type {const} */ ([
    'strawberry', 'dopamine', 'bubblegum', 'icy', 'klein', 'acid', 'neon', 'blueberry', 'peach', 'taro', 'soda', 'chocomint', 'tomato',
    'pine', 'berry', 'snow', 'dawn', 'persimmon', 'indigo', 'cinnabar', 'gilt', 'porcelain', 'raspberry', 'apricot', 'mint', 'dusk', 'lotus',
    'moss', 'ink', 'moonlight', 'sakura', 'lilac', 'ocean', 'chestnut', 'osmanthus', 'matcha', 'coral'
  ]),
  type: /** @type {const} */ (['pop', 'round', 'hand', 'classic'])
};
const dateStyles = /** @type {const} */ (['solar', 'lunar', 'both', 'none']);
const limits = { to: 12, title: 6, body: 70, from: 12 };
// The built-in lunar table has been verified for exactly this range.
const days = { min: '1970-01-01', max: '2096-12-31' };

/** @param {string} value @param {number} limit */
function validCardText(value, limit) {
  return value.length <= limit * 32 && !/\p{Cc}/u.test(value) && characters(value).length <= limit;
}

/** @param {string} value */
function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < days.min || value > days.max) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** @param {string} value */
function validTime(value) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

module.exports = { parts, dateStyles, limits, days, validCardText, validDay, validTime };
