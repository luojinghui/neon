// Share counting and line wrapping between the editor, drawing code and Node.
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null;

/** @param {string} value */
function characters(value) {
  if (segmenter) return Array.from(segmenter.segment(value), (item) => item.segment);
  // Legacy WebViews without Intl.Segmenter: keep common emoji sequences together.
  const result = [];
  for (const c of value) {
    const previous = result.at(-1);
    if (
      previous &&
      (previous.endsWith('\u200d') ||
        /[\p{Mark}\p{Emoji_Modifier}\u200d]/u.test(c) ||
        (/^\p{Regional_Indicator}$/u.test(previous) && /\p{Regional_Indicator}/u.test(c)))
    ) {
      result[result.length - 1] += c;
    } else result.push(c);
  }
  return result;
}

/** @param {string} value */
function validGreeting(value) {
  return value.length <= 768 && !/\p{Cc}/u.test(value) && characters(value).length <= 24;
}
module.exports = { characters, validGreeting };
