'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { soulChat } from '../core';
import { useSoulStore } from '../store';
import type { Topic } from '../core/topics';

export function submissionId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
}

export function TopicComposer({ origin, previous, close, published }: {
  origin?: string; previous?: Topic; close: () => void; published: (id: string) => void;
}) {
  const rooms = useSoulStore(state => state.rooms);
  const connected = useSoulStore(state => state.connectionState === 'connected');
  const eligible = rooms.filter(room => room.canHostTopic);
  const [roomId, setRoomId] = useState(eligible.some(room => room.id === origin) ? origin! : '');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [requestId] = useState(submissionId);
  const canSubmit = connected && title.trim() && body.trim() && !saving;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setError('');
    try {
      const id = await soulChat.topics.create({ title, body, roomId, previousId: previous?.id, requestId });
      published(id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '发布失败，请重试');
      setSaving(false);
    }
  }

  return <Modal title={previous ? '发起下一期' : '发起话题'} open onCancel={() => { if (!saving) close(); }} width={520} footer={null}>
    <form onSubmit={submit} className="space-y-4">
      {previous && <p className="break-words text-caption text-foreground-muted">接续《{previous.title}》</p>}
      <label className="grid gap-1.5">标题<Input autoFocus value={title} onChange={e => setTitle(e.target.value)} maxLength={80} disabled={saving} /></label>
      <label className="grid gap-1.5">想聊什么<Textarea value={body} onChange={e => setBody(e.target.value)} rows={4} maxLength={2000} disabled={saving} /></label>
      <div className="grid gap-1.5"><span id="topic-origin">发起身份</span>
        <Select aria-labelledby="topic-origin" value={roomId || 'personal'} disabled={saving} onChange={value => setRoomId(value === 'personal' ? '' : value)}
          options={[{ value: 'personal', label: '以个人名义' }, ...eligible.map(room => ({ value: room.id, label: room.name }))]} />
      </div>
      <p className="text-caption text-foreground-secondary">话题和回复对所有人公开。</p>
      {error && <p role="alert" className="text-body text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={saving} onClick={close}>取消</Button>
        <Button variant="primary" type="submit" disabled={!canSubmit} loading={saving}>发布话题</Button>
      </div>
    </form>
  </Modal>;
}
