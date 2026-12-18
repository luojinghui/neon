const { MAX_UPLOAD_BYTES, UPLOAD_LIMIT_MESSAGE, exceedsUploadLimit } = require('../lib/uploadLimits');

// 为正文、路径、multipart 头和分隔符预留空间，不占用文件额度。
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 16 * 1024 * 1024;

class UploadLimitError extends Error {
  constructor() {
    super(UPLOAD_LIMIT_MESSAGE);
    this.code = 'REQUEST_TOO_LARGE';
  }
}

/** @param {Request} request */
async function readUploadForm(request) {
  if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES) throw new UploadLimitError();

  // 分块上传可能没有 Content-Length，解析表单前也要限制实际读取量。
  let bytes = 0;
  const body = request.body?.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > MAX_REQUEST_BYTES) throw new UploadLimitError();
      controller.enqueue(chunk);
    }
  }));
  const form = await new Response(body, { headers: request.headers }).formData();
  if (exceedsUploadLimit(form.values())) throw new UploadLimitError();
  return form;
}

module.exports = { readUploadForm, UploadLimitError };
