const MAX_MOMENT_TEXT_LENGTH = 100_000;
const MAX_MOMENT_INLINE_IMAGES = 30;

// Count Unicode code points consistently for drafts, published posts and edits.
function momentTextLength(text) {
  let length = text.length;
  for (let i = 0; i < text.length; i++) {
    if (text.codePointAt(i) > 0xffff) {
      length--;
      i++;
    }
  }
  return length;
}

module.exports = { MAX_MOMENT_TEXT_LENGTH, MAX_MOMENT_INLINE_IMAGES, momentTextLength };
