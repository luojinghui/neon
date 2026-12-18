const test = require('node:test');
const assert = require('node:assert/strict');
const { exceedsUploadLimit } = require('../lib/uploadLimits');
const { readUploadForm, UploadLimitError } = require('./uploadForm');

test('文件合计允许 500 MB，超过一个字节即拒绝，正文不计入', () => {
  const size = 500 * 1024 * 1024;
  assert.equal(exceedsUploadLimit([{ size }]), false);
  assert.equal(exceedsUploadLimit([{ size: size + 1 }]), true);
  const entries = ['正文', { size: size - 1 }, { size: 1 }];
  assert.equal(exceedsUploadLimit(entries), false);
  assert.equal(exceedsUploadLimit([...entries, { size: 1 }]), true);
});

test('multipart 请求保留正文、重复字段和媒体内容，表单开销独立计算', async () => {
  const body = new FormData();
  body.set('text', '正文');
  body.append('files', new Blob(['ab']), 'a.txt');
  body.append('files', new Blob(['cd']), 'b.txt');
  const request = new Request('http://localhost/', { method: 'POST', body });
  request.headers.set('content-length', String(500 * 1024 * 1024 + 1024));
  const form = await readUploadForm(request);
  assert.equal(form.get('text'), '正文');
  assert.deepEqual(form.getAll('files').map(file => file.name), ['a.txt', 'b.txt']);
  assert.equal(await form.get('files').text(), 'ab');
});

test('超大请求在解析前拒绝', async () => {
  const request = new Request('http://localhost/', { method: 'POST', headers: { 'content-length': String(600 * 1024 * 1024) }, body: 'x' });
  await assert.rejects(readUploadForm(request), UploadLimitError);
  assert.equal(request.bodyUsed, false);
});
