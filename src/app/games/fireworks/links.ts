import type { Card } from './card/model';
import { type LinkRecord, type Show, type Point } from './show';

const storage = 'neon:fireworks:records';
const api = '/api/fireworks/';
export function historyItems(): LinkRecord[] {
  try {
    return (JSON.parse(localStorage.getItem(storage) || '[]') as LinkRecord[]).filter(
      (item) => item.expires > Date.now()
    );
  } catch {
    return [];
  }
}
export function link(id: string) {
  return location.origin + '/games/fireworks?invite=' + id;
}
export async function publish(kind: LinkRecord['kind'], show: Show, card?: Card) {
  const res = await fetch(api, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, show, card })
  });
  if (!res.ok) throw Error(res.status === 429 ? '操作频繁，请稍后再试' : '生成失败，草稿已保留，请重试');
  const item = (await res.json()) as LinkRecord;
  try {
    localStorage.setItem(storage, JSON.stringify([item, ...historyItems()]));
  } catch {
    await revoke(item);
    throw Error('请允许本机保存撤销凭据后再分享');
  }
  return item;
}
export async function revoke(item: LinkRecord) {
  const res = await fetch(api + item.id, { method: 'DELETE', headers: { 'X-Fireworks-Key': item.key } });
  if (!res.ok) throw Error('撤销失败，请稍后重试');
  localStorage.setItem(storage, JSON.stringify(historyItems().filter((x) => x.id !== item.id)));
}
export async function read(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw Error('链接无效');
  const res = await fetch(api + id, { cache: 'no-store' });
  if (!res.ok) throw Error(res.status === 404 ? '链接已过期或被撤销' : '加载失败，请重试');
  const entry: { show: Show & { outline?: Point[] }; card?: Card; expires: number; kind: LinkRecord['kind'] } = await res.json();
  // Keep pre-gallery invitations playable until their normal expiry.
  const legacy = entry.show.outline;
  entry.show.outlines ??= legacy?.length ? [legacy] : [];
  return entry;
}
