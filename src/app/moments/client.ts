'use client';

import { exceedsUploadLimit, UPLOAD_LIMIT_MESSAGE } from '@/lib/uploadLimits';
import { ensureCurrentProfile } from '@/app/profile/client';
import type { CreateMomentInput, Moment, MomentComment, MomentListResponse, UpdateMomentInput } from './types';
import { MOMENT_PAGE_SIZE, patchCachedMoment, updateMomentFeed } from './feedCache';

type ErrorPayload = { error?: string; code?: string };

async function parseJson<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => ({}))) as ErrorPayload & T;
  if (!response.ok) throw Object.assign(new Error(payload.error || '请求失败，请重试'), { code: payload.code || '' });
  return payload;
}

async function identityHeaders(adminRequest = false): Promise<Record<string, string>> {
  const profile = await ensureCurrentProfile();
  return {
    'x-neon-user-uuid': profile.uuid,
    ...(adminRequest ? { 'x-admin-request': '1' } : {})
  };
}

export async function getMoments(options: { page?: number; pageSize?: number; search?: string; ownerUserId?: string } = {}): Promise<MomentListResponse> {
  const query = new URLSearchParams({ page: String(options.page || 1), pageSize: String(options.pageSize || 20) });
  if (options.search) query.set('search', options.search);
  if (options.ownerUserId) query.set('ownerUserId', options.ownerUserId);
  return parseJson<MomentListResponse>(
    await fetch(`/api/moments?${query.toString()}`, {
      headers: await identityHeaders(),
      cache: 'no-store'
    })
  );
}

export async function getMoment(momentId: string, signal?: AbortSignal): Promise<Moment> {
  const result = await parseJson<{ item: Moment }>(await fetch(`/api/moments/${encodeURIComponent(momentId)}`, {
    headers: await identityHeaders(),
    cache: 'no-store',
    signal
  }));
  return result.item;
}

export async function getAllMomentsForOwner(ownerUserId: string): Promise<Moment[]> {
  const items: Moment[] = [];
  let page = 1;
  while (true) {
    const result = await getMoments({ ownerUserId, page, pageSize: 100 });
    items.push(...result.items);
    if (!result.hasMore) return items;
    page += 1;
  }
}

export async function createMoment(input: CreateMomentInput): Promise<Moment> {
  const headers = await identityHeaders();
  const form = new FormData();
  form.set('text', input.text);
  if (input.quoteId !== undefined) form.set('quoteId', input.quoteId);
  if (input.voiceLast !== undefined) form.set('voiceLast', input.voiceLast ? '1' : '0');
  if (input.blocks && input.blocks.length > 0) form.set('blocks', JSON.stringify(input.blocks));
  for (const file of input.inlineImages || []) form.append('inlineImages', file, file.name);
  for (const file of input.media) form.append('media', file, file.name);
  if (input.voice) form.set('voice', input.voice, input.voice.name);
  form.set('voiceDurationMs', String(input.voiceDurationMs || 0));
  if (input.location) form.set('location', JSON.stringify(input.location));
  if (exceedsUploadLimit(form.values())) throw new Error(UPLOAD_LIMIT_MESSAGE);
  const result = await parseJson<{ item: Moment }>(
    await fetch('/api/moments', {
      method: 'POST',
      headers,
      body: form
    })
  );
  updateMomentFeed(headers['x-neon-user-uuid'], data => {
    const total = data.total + (data.items.some(item => item.id === result.item.id) ? 0 : 1);
    return { ...data, items: [result.item, ...data.items.filter(item => item.id !== result.item.id)].slice(0, MOMENT_PAGE_SIZE), total, page: 1, hasMore: total > MOMENT_PAGE_SIZE };
  });
  return result.item;
}

export async function importMomentImage(url: string, signal?: AbortSignal): Promise<File> {
  const headers = await identityHeaders();
  const response = await fetch('/api/moments/import-image', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
    signal
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as ErrorPayload;
    throw new Error(payload.error || '图片拉取失败，请手动替换');
  }
  const blob = await response.blob();
  const mimeType = (response.headers.get('content-type') || blob.type || 'image/png').split(';')[0].trim().toLowerCase();
  const rawName = response.headers.get('x-image-filename');
  let filename = '';
  if (rawName) {
    try {
      filename = decodeURIComponent(rawName);
    } catch {
      filename = '';
    }
  }
  if (!filename) {
    const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1] || 'png';
    filename = `pasted-image-${Date.now()}.${ext}`;
  }
  return new File([blob], filename, { type: mimeType });
}

export async function updateMoment(moment: Pick<Moment, 'id' | 'isOwner'>, input: UpdateMomentInput): Promise<Moment> {
  const headers = await identityHeaders(!moment.isOwner);
  const form = new FormData();
  form.set('text', input.text);
  if (input.quoteId !== undefined) form.set('quoteId', input.quoteId);
  if (input.voiceLast !== undefined) form.set('voiceLast', input.voiceLast ? '1' : '0');
  form.set('blocks', JSON.stringify(input.blocks || []));
  form.set('keepMediaIds', JSON.stringify(input.keepMediaIds));
  form.set('removeVoice', input.removeVoice ? '1' : '0');
  for (const file of input.inlineImages || []) form.append('inlineImages', file, file.name);
  for (const file of input.media) form.append('media', file, file.name);
  if (input.voice) form.set('voice', input.voice, input.voice.name);
  form.set('voiceDurationMs', String(input.voiceDurationMs || 0));
  form.set('location', input.location ? JSON.stringify(input.location) : '');
  if (exceedsUploadLimit(form.values())) throw new Error(UPLOAD_LIMIT_MESSAGE);
  const result = await parseJson<{ item: Moment }>(
    await fetch(`/api/moments/${encodeURIComponent(moment.id)}`, {
      method: 'PATCH',
      headers,
      body: form
    })
  );
  patchCachedMoment(headers['x-neon-user-uuid'], result.item.id, () => result.item);
  return result.item;
}

export async function deleteMoment(moment: Pick<Moment, 'id' | 'isOwner'>): Promise<void> {
  const headers = await identityHeaders(!moment.isOwner);
  const response = await fetch(`/api/moments/${encodeURIComponent(moment.id)}`, {
    method: 'DELETE',
    headers
  });
  if (!response.ok) await parseJson(response);
  updateMomentFeed(headers['x-neon-user-uuid'], data => {
    const total = Math.max(0, data.total - 1);
    return { ...data, items: data.items.filter(item => item.id !== moment.id).slice(0, MOMENT_PAGE_SIZE), total, page: 1, hasMore: total > MOMENT_PAGE_SIZE };
  });
}

export async function getComments(momentId: string): Promise<MomentComment[]> {
  const headers = await identityHeaders();
  const result = await parseJson<{ items: MomentComment[] }>(
    await fetch(`/api/moments/${encodeURIComponent(momentId)}/comments`, {
      headers,
      cache: 'no-store'
    })
  );
  patchCachedMoment(headers['x-neon-user-uuid'], momentId, item => ({ ...item, comments: result.items.slice(0, 2), commentCount: result.items.length }));
  return result.items;
}

export async function setMomentLiked(momentId: string, liked: boolean): Promise<{ liked: boolean; likeCount: number }> {
  const headers = await identityHeaders();
  const result = await parseJson<{ liked: boolean; likeCount: number }>(
    await fetch(`/api/moments/${encodeURIComponent(momentId)}/like`, {
      method: 'PUT',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ liked })
    })
  );
  patchCachedMoment(headers['x-neon-user-uuid'], momentId, item => ({ ...item, ...result }));
  return result;
}

export async function createComment(momentId: string, text: string, replyToCommentId = ''): Promise<MomentComment> {
  const headers = await identityHeaders();
  const result = await parseJson<{ item: MomentComment }>(
    await fetch(`/api/moments/${encodeURIComponent(momentId)}/comments`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ text, replyToCommentId })
    })
  );
  patchCachedMoment(headers['x-neon-user-uuid'], momentId, item => ({ ...item, commentCount: item.commentCount + 1, comments: [...item.comments, result.item].slice(0, 2) }));
  return result.item;
}

export async function updateComment(momentId: string, commentId: string, text: string): Promise<MomentComment> {
  const headers = await identityHeaders();
  const result = await parseJson<{ item: MomentComment }>(
    await fetch(`/api/moments/${encodeURIComponent(momentId)}/comments/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ text })
    })
  );
  patchCachedMoment(headers['x-neon-user-uuid'], momentId, item => ({ ...item, comments: item.comments.map(comment => comment.id === commentId ? result.item : comment) }));
  return result.item;
}

export async function deleteComment(momentId: string, comment: Pick<MomentComment, 'id' | 'isOwner'>): Promise<void> {
  const headers = await identityHeaders(!comment.isOwner);
  const response = await fetch(`/api/moments/${encodeURIComponent(momentId)}/comments/${encodeURIComponent(comment.id)}`, {
    method: 'DELETE',
    headers
  });
  if (!response.ok) await parseJson(response);
  patchCachedMoment(headers['x-neon-user-uuid'], momentId, item => ({ ...item, commentCount: Math.max(0, item.commentCount - 1), comments: item.comments.filter(entry => entry.id !== comment.id) }));
}
