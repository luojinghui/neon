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
        /[\p{Mark}\p{Emoji_Modifier}\u200d\u{e0020}-\u{e007f}]/u.test(c) ||
        (/^\p{Regional_Indicator}$/u.test(previous) && /\p{Regional_Indicator}/u.test(c)))
    ) {
      result[result.length - 1] += c;
    } else result.push(c);
  }
  return result;
}

// Bound the UTF-16 length before segmentation, including long combining sequences.
function validText(value, limit) {
  return value.length <= limit * 32 && !/\p{Cc}/u.test(value) && characters(value).length <= limit;
}

/** @param {string} value */
function validGreeting(value) {
  return validText(value, 24);
}

/** @param {string} value */
function validSign(value) {
  return validText(value, 12);
}

/** @param {string} value */
function validEmoji(value) {
  if (!value || value.length > 80 || characters(value).length !== 1) return false;
  // Flags, keycaps and pictographs (including joined families and skin tones).
  if (/^(?:\p{Regional_Indicator}{2}|\u{1f3f4}[\u{e0061}-\u{e007a}]{2,7}\u{e007f}|[#*0-9]\ufe0f?\u20e3)$/u.test(value)) return true;
  return value.split('\u200d').every((part) => /^\p{Extended_Pictographic}\ufe0f?\p{Emoji_Modifier}?$/u.test(part));
}

module.exports = { characters, validGreeting, validSign, validEmoji };
