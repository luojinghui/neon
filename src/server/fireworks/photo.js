const { photoLimits } = require('../../lib/fireworksBackdrop');

// Read the size from the bitstream itself. The declared content type is never trusted.
function webp(data) {
  if (data.length < 30 || data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WEBP') return null;
  // The declared length must match, so truncated files and appended data are refused.
  if (data.readUInt32LE(4) + 8 !== data.length) return null;
  const chunk = data.toString('latin1', 12, 16);
  if (chunk === 'VP8 ' && data.readUIntBE(23, 3) === 0x9d012a)
    return { type: 'image/webp', width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L' && data[20] === 0x2f) {
    const bits = data.readUInt32LE(21);
    return { type: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  // Extended files: refuse animation, accept colour profiles and alpha.
  if (chunk === 'VP8X' && !(data[20] & 2))
    return { type: 'image/webp', width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1 };
  return null;
}

function jpeg(data) {
  if (data.length < 20 || data.readUInt16BE(0) !== 0xffd8 || data.readUInt16BE(data.length - 2) !== 0xffd9) return null;
  for (let at = 2; at + 9 < data.length && data[at] === 0xff; ) {
    const marker = data[at + 1];
    if ([0xc0, 0xc1, 0xc2].includes(marker))
      return { type: 'image/jpeg', width: data.readUInt16BE(at + 7), height: data.readUInt16BE(at + 5) };
    if (marker === 0xda) return null;
    at += 2 + data.readUInt16BE(at + 2);
  }
  return null;
}

/** The real type of a compressed backdrop photo, or null when it is not one. */
function inspect(data) {
  if (!Buffer.isBuffer(data) || data.length > photoLimits.bytes) return null;
  const found = webp(data) || jpeg(data);
  if (!found || !found.width || !found.height || Math.max(found.width, found.height) > photoLimits.edge) return null;
  return found.type;
}

module.exports = { inspect };
