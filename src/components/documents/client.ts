import { ensureCurrentProfile } from '@/app/profile/client';
import { MAX_UPLOAD_BYTES, NOTE_LIMIT_MESSAGE, INLINE_NOTE_BYTES, NOTE_PAGE_SIZE } from '@/lib/uploadLimits';

export type Note = { id: string; name: string; size: number; modified: number; revision: number; token: string | null };
export type DocumentFile = { name: string; content: string };
export type PagedFile = { name: string; pages: number; loadPage: (page: number, signal: AbortSignal) => Promise<string> };
export const accept = '.html,.htm,.md,.markdown,.json,.txt';
export function format(name: string) {
  const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
  if (!accept.split(',').includes(ext)) return '';
  return ext === '.markdown' ? 'md' : ext === '.htm' ? 'html' : ext.slice(1);
}

export function checkSize(bytes: number) {
  if (bytes > MAX_UPLOAD_BYTES) throw new Error(NOTE_LIMIT_MESSAGE);
}

async function request<T>(path: string, method = 'GET', body?: object, guest = false, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  if (!guest) headers['x-neon-user-uuid'] = (await ensureCurrentProfile()).uuid;
  if (body instanceof Blob) {
    checkSize(body.size);
    headers['Content-Type'] = 'application/octet-stream';
  } else if (body) headers['Content-Type'] = 'application/json';
  const result = await fetch('/api/notes' + path, { method, cache: 'no-store', headers, signal, body: body instanceof Blob ? body : JSON.stringify(body) });
  const data = await result.json().catch(() => null);
  if (!result.ok || !data) throw Object.assign(new Error(data?.error || '请求失败，请重试'), { status: result.status });
  return data;
}

async function open<T extends { name: string }>(path: string, guest: boolean, signal: AbortSignal) {
  const file = await request<T & ({ content: string } | { pages: number })>(path, 'GET', undefined, guest, signal);
  if ('content' in file) return file;
  const loadPage = async (page: number, signal: AbortSignal) => (await request<{ content: string }>(path + '?page=' + page, 'GET', undefined, guest, signal)).content;
  return { ...file, loadPage };
}

export const library = {
  list: () => request<Note[]>(''),
  open: (id: string, signal: AbortSignal) => open<Note>('/' + id, false, signal),
  shared: (token: string, signal: AbortSignal) => open<{ name: string }>('/shared/' + encodeURIComponent(token), true, signal),
  create: (file: DocumentFile | File) => request<Note>('?name=' + encodeURIComponent(file.name), 'POST', file instanceof Blob ? file : new Blob([file.content])),
  update: (id: string, data: { name: string } | { shared: boolean } | { content: string; revision: number }) =>
    'content' in data ? request<Note>('/' + id + '?revision=' + data.revision, 'PATCH', new Blob([data.content])) : request<Note>('/' + id, 'PATCH', data),
  remove: (id: string) => request('/' + id, 'DELETE'),
  async download(note: Note) {
    const headers = { 'x-neon-user-uuid': (await ensureCurrentProfile()).uuid };
    const response = await fetch('/api/notes/' + note.id + '/download', { headers, cache: 'no-store' });
    if (!response.ok) throw new Error('下载失败');
    downloadBlob(note.name, await response.blob());
  }
};

function decode(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error('请使用 UTF-8 编码');
  }
}

export async function openBlob(name: string, blob: Blob): Promise<DocumentFile | PagedFile> {
  checkSize(blob.size);
  if (blob.size <= INLINE_NOTE_BYTES) return { name, content: decode(new Uint8Array(await blob.arrayBuffer())) };
  return {
    name,
    pages: Math.ceil(blob.size / NOTE_PAGE_SIZE),
    async loadPage(page) {
      const start = (page - 1) * NOTE_PAGE_SIZE;
      // Include the rest of a UTF-8 character on the page where it starts.
      const bytes = new Uint8Array(await blob.slice(start, start + NOTE_PAGE_SIZE + 3).arrayBuffer());
      let first = 0;
      let end = Math.min(bytes.length, NOTE_PAGE_SIZE);
      while (start > 0 && first < 3 && (bytes[first] & 0xc0) === 0x80) first++;
      while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end++;
      return decode(bytes.subarray(first, end));
    }
  };
}

export function downloadBlob(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function download(file: DocumentFile) {
  downloadBlob(file.name, new Blob([file.content], { type: 'application/octet-stream' }));
}
