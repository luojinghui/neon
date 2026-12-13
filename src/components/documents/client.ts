import { ensureCurrentProfile } from '@/app/profile/client';

export type Note = { id: string; name: string; size: number; modified: number; revision: number; token: string | null };
export type DocumentFile = { name: string; content: string };
export const accept = '.html,.htm,.md,.markdown,.json,.txt';
export const limit = 5 * 1024 * 1024;
export function format(name: string) {
  const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
  if (!accept.split(',').includes(ext)) return '';
  return ext === '.markdown' ? 'md' : ext === '.htm' ? 'html' : ext.slice(1);
}

async function request<T>(path: string, method = 'GET', body?: unknown, guest = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (!guest) headers['x-neon-user-uuid'] = (await ensureCurrentProfile()).uuid;
  if (body) headers['Content-Type'] = 'application/json';
  const result = await fetch('/api/notes' + path, { method, cache: 'no-store', headers, body: JSON.stringify(body) });
  const data = await result.json().catch(() => null);
  if (!result.ok || !data) throw Object.assign(new Error(data?.error || '请求失败，请重试'), { status: result.status });
  return data;
}
export const library = {
  list: () => request<Note[]>(''),
  open: (id: string) => request<Note & DocumentFile>('/' + id),
  shared: (token: string) => request<DocumentFile>('/shared/' + encodeURIComponent(token), 'GET', undefined, true),
  create: (file: DocumentFile) => request<Note>('', 'POST', { name: file.name, content: file.content }),
  update: (id: string, data: { name: string } | { shared: boolean } | { content: string; revision: number }) => request<Note>('/' + id, 'PATCH', data),
  remove: (id: string) => request('/' + id, 'DELETE')
};

export async function readText(file: Blob) {
  if (file.size > limit) throw new Error('单篇文档最多 5 MB');
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error('请使用 UTF-8 编码');
  }
}

export function download(file: DocumentFile) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([file.content], { type: 'application/octet-stream' }));
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
