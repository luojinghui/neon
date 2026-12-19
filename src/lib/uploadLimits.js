// 云传、广场和星河按一次发送中所有文件的原始字节数计算。
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
// 云记按单篇原始 UTF-8 字节数计量，较大的文档只分段读取。
const NOTE_LIMIT_MESSAGE = `单篇文档最多 ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`;
const INLINE_NOTE_BYTES = 8 * 1024 * 1024;
// 云端按 UTF-16 码元分页，本地 Blob 切片按字节分页。
const NOTE_PAGE_SIZE = 128 * 1024;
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

module.exports = { MAX_UPLOAD_BYTES, NOTE_LIMIT_MESSAGE, INLINE_NOTE_BYTES, NOTE_PAGE_SIZE, UPLOAD_LIMIT_MESSAGE, exceedsUploadLimit };
