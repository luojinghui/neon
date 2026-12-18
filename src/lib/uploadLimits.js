// 云传、广场和星河按一次发送中所有文件的原始字节数计算。
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const UPLOAD_LIMIT_MESSAGE = '每次发送的文件总大小不能超过 500 MB';

/** @param {Iterable<string | { size: number }>} entries */
function exceedsUploadLimit(entries) {
  let total = 0;
  for (const entry of entries) {
    if (typeof entry === 'string') continue;
    total += entry.size;
    if (total > MAX_UPLOAD_BYTES) return true;
  }
  return false;
}

module.exports = { MAX_UPLOAD_BYTES, UPLOAD_LIMIT_MESSAGE, exceedsUploadLimit };
