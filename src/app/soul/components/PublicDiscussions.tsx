'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { buttonClassName } from '@/components/ui/button-styles';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/textarea';
import { soulChat } from '../core';
import type { Topic, TopicReply } from '../core/topics';
import { CreateRoomModal } from './CreateRoomModal';
import { submissionId } from './TopicComposer';
import { useTopicData } from './useTopicData';

export const topicHref = (id: string) => `/soul?topic=${encodeURIComponent(id)}`;
const planetHref = (id: string) => `/soul?planet=${encodeURIComponent(id)}`;
const date = (time: number) => new Date(time).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
const prose = 'whitespace-pre-wrap break-words [overflow-wrap:anywhere]';

export function TopicStatus({ error, retry }: { error: string; retry: () => void }) {
  return <div role="status" className="flex items-center gap-3 py-4 text-body text-foreground-secondary">
    {error || '正在加载…'}{error && <Button size="sm" onClick={retry}>重试</Button>}
  </div>;
}

export function TopicFeed({ roomId }: { roomId: string }) {
  const load = useCallback(() => soulChat.topics.list(roomId), [roomId]);
  const { data, error, retry } = useTopicData(load, 'topics:changed');
  return <div className="grid gap-3">
    {(!data || error) && <TopicStatus error={error} retry={retry} />}
    {data?.length === 0 && <p className="py-8 text-body text-foreground-secondary">还没有公开话题。</p>}
    {data?.map(topic => <Card key={topic.id} href={topicHref(topic.id)} bodyClassName="grid gap-2" aria-label={topic.title}>
      <p className="text-caption text-foreground-muted">{topic.room?.label || topic.authorName || '个人话题'}</p>
      <h2 className="break-words text-title font-semibold text-foreground [overflow-wrap:anywhere]">{topic.title}</h2>
      <p className="line-clamp-2 break-words text-body text-foreground-secondary [overflow-wrap:anywhere]">{topic.body}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-caption text-foreground-muted">
        <Icon name="comment" size="sm" />{topic.replyCount ? `${topic.replyCount} 条回复` : '写下第一条回复'}
        {topic.createdAt && <time dateTime={new Date(topic.createdAt).toISOString()}>· {date(topic.createdAt)}</time>}
      </div>
    </Card>)}
  </div>;
}

export function TopicDiscussion({ id, next }: { id: string; next: (topic: Topic) => void }) {
  const load = useCallback(() => soulChat.topics.detail(id), [id]);
  const { data: topic, error, retry, connected } = useTopicData(load, 'topics:changed', id);
  const [parent, setParent] = useState<TopicReply | null>(null);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [createRoom, setCreateRoom] = useState(false);
  const [requestId, setRequestId] = useState(submissionId);
  const input = useRef<HTMLTextAreaElement>(null);
  const located = useRef('');
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (!anchor || !topic || located.current === anchor) return;
    const reply = document.getElementById(anchor);
    if (reply) { reply.scrollIntoView({ block: 'center' }); located.current = anchor; }
  }, [topic]);
  const canReply = connected && !saving && Boolean(body.trim());
  async function reply(event: FormEvent) {
    event.preventDefault();
    if (!canReply) return;
    setSaving(true);
    setFailure('');
    try {
      await soulChat.topics.reply({ topicId: id, parentId: parent?.id, body, requestId });
      setBody(''); setParent(null); setRequestId(submissionId);
    } catch (reason) { setFailure(reason instanceof Error ? reason.message : '回复失败，请重试'); }
    finally { setSaving(false); }
  }
  if (!topic) return <TopicStatus error={error} retry={retry} />;
  const authors = new Map(topic.replies.map(item => [item.id, item.authorName]));
  return <div className="grid gap-5">
    {error && <TopicStatus error={error} retry={retry} />}
    <Card bodyClassName="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-caption text-foreground-muted">
        {topic.room && <Link href={planetHref(topic.room.id)} className="underline">{topic.room.label}</Link>}
        {topic.authorName && <span>{topic.authorName} 发起</span>}
        {topic.createdAt && <time dateTime={new Date(topic.createdAt).toISOString()}>{date(topic.createdAt)}</time>}
      </div>
      <h1 className={`${prose} text-heading font-semibold`}>{topic.title}</h1>
      <p data-selectable className={`${prose} text-body-lg`}>{topic.body}</p>
      {topic.previous && <Link className="break-words text-caption text-foreground-secondary underline" href={topicHref(topic.previous.id)}>上一期 · {topic.previous.title}</Link>}
      <div className="flex flex-wrap gap-2">
        {topic.room && <Link href={`/soul/${encodeURIComponent(topic.room.id)}`} prefetch={false} className={buttonClassName({ size: 'sm' })}>前往星球</Link>}
        {!topic.room && topic.mine && <Button size="sm" disabled={!connected} onClick={() => setCreateRoom(true)}>为话题创建星球</Button>}
        <Button variant="ghost" size="sm" disabled={!connected} onClick={() => next(topic)}>发起下一期</Button>
      </div>
    </Card>
    <section className="grid gap-3" aria-label="公开回复">
      <h2 className="text-title font-semibold">回复{topic.replyCount > 0 && <span className="ml-2 text-body text-foreground-muted">{topic.replyCount}</span>}</h2>
      {topic.replies.map(item => <div key={item.id} id={item.id} className="border-b border-border pb-3">
        <div className="flex flex-wrap items-baseline gap-2 text-caption text-foreground-secondary">
          <strong>{item.authorName}</strong>
          {item.parentId && authors.has(item.parentId) && <a href={`#${item.parentId}`} className="underline">回复 {authors.get(item.parentId)}</a>}
          <time dateTime={new Date(item.createdAt).toISOString()}>{date(item.createdAt)}</time>
        </div>
        <p data-selectable className={`${prose} mt-1 text-body-lg`}>{item.body}</p>
        <Button size="sm" variant="ghost" disabled={!connected || saving} aria-label={`回复 ${item.authorName}`} onClick={() => { setParent(item); input.current?.focus(); }}>回复</Button>
      </div>)}
      <form className="grid gap-2" onSubmit={reply}>
        {parent && <div className="flex items-center gap-2 text-caption">回复 {parent.authorName}<Button size="sm" variant="ghost" disabled={saving} onClick={() => setParent(null)}>取消回复对象</Button></div>}
        <Textarea ref={input} aria-label="写回复" aria-describedby="reply-scope" value={body} onChange={e => setBody(e.target.value)}
          rows={3} maxLength={2000} disabled={saving} placeholder="写下你的回复…" />
        <div className="flex flex-wrap items-center justify-between gap-2"><p id="reply-scope" className="text-caption text-foreground-secondary">回复对所有人公开，仅显示在此话题中。</p>
          <Button variant="primary" type="submit" disabled={!canReply} loading={saving}>发送回复</Button>
        </div>
        {failure && <p role="alert" className="text-body text-danger">{failure}</p>}
      </form>
    </section>
    <CreateRoomModal open={createRoom} topicId={id} onClose={() => setCreateRoom(false)} onSaved={() => setCreateRoom(false)} />
  </div>;
}
