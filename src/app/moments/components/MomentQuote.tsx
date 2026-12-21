'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { SearchOutlined } from '@ant-design/icons';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { VideoCover } from '@/components/video-player/VideoPlayer';
import { getMoments } from '../client';
import { formatMomentTime } from '../format';
import type { Moment, Quote } from '../types';
import { MomentAvatar } from './MomentAvatar';

export function summarize(p: Moment): Quote {
  return {
    id: p.id,
    author: p.author,
    text: p.text,
    createdAt: p.createdAt,
    voice: !!p.voice,
    attachments: p.attachments?.length || 0,
    media: [...(p.blocks || []).filter((b) => b.type === 'image'), ...p.media]
  };
}

export function QuoteSummary({ quote: q, compact = false }: { quote: Quote; compact?: boolean }) {
  const count = compact ? 1 : 3;
  return (
    <span className={`star-summary${compact ? ' compact' : ''}`}>
      <span className="flex min-w-0 items-center gap-1.5">
        <MomentAvatar author={q.author} size={22} link={false} />
        <strong className="truncate font-semibold">{q.author.name}</strong>
        <span className="shrink-0 text-caption text-foreground-secondary">· {formatMomentTime(q.createdAt)}</span>
      </span>
      <span className="star-excerpt">
        {q.text || (q.media.length ? '影像星语' : q.voice ? '语音星语' : q.attachments ? '附件星语' : '引用了一篇星语')}
      </span>
      {!!q.media.length && (
        <span className="star-mosaic">
          {q.media.slice(0, count).map((item, i) => (
            <span key={item.id}>
              {item.type === 'video' ? (
                <VideoCover src={item.url} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt="" loading="lazy" />
              )}
              {!compact && i === count - 1 && q.media.length > count && <span>+{q.media.length - count}</span>}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

export function QuoteCard({ quote, quoteId }: { quote?: Quote | null; quoteId?: string }) {
  if (!quote) return quoteId ? <div className="star-quote p-3 text-foreground-secondary">原帖已删除</div> : null;
  return (
    <Link href={`/moments/${quote.id}`} className="star-quote" aria-label={`查看原帖 · ${quote.author.name}`}>
      <QuoteSummary quote={quote} />
    </Link>
  );
}

export function QuoteAction({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      feedback="none"
      aria-label="引用这篇星语"
      title="引用这篇星语"
      data-ui-surface
      size="sm"
      className="moment-action is-quote"
      onClick={onClick}
    >
      <Icon name="retweet" />
    </Button>
  );
}

export function QuotePicker({
  exclude,
  selected,
  onPick,
  onClose
}: {
  exclude?: string;
  selected?: string;
  onPick: (q: Quote) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Quote[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setBusy(true);
    setError('');
    const timer = setTimeout(
      () => {
        getMoments({ search, page, pageSize: 15 })
          .then((result) => {
            if (!active) return;
            setItems((prev) => [...(page === 1 ? [] : prev), ...result.items.filter((p) => p.id !== exclude).map(summarize)]);
            setMore(result.hasMore);
          })
          .catch(() => {
            if (active) setError('加载失败，请重试');
          })
          .finally(() => {
            if (active) setBusy(false);
          });
      },
      search ? 280 : 0
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, page, exclude, retry]);
  return (
    <Modal open rootClassName="moment-sheet" title="选择要引用的星语" footer={null} onCancel={onClose} width={480}>
      <Input
        prefix={<SearchOutlined />}
        aria-label="搜索星语"
        placeholder="搜索作者或正文"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
          setItems([]);
        }}
      />
      <div className="star-options chat-scrollbar">
        {items.map((q) => (
          <Button block key={q.id} variant="ghost" data-ui-surface aria-pressed={q.id === selected} onClick={() => onPick(q)}>
            <QuoteSummary quote={q} compact />
            <Icon name={q.id === selected ? 'check' : 'right'} />
          </Button>
        ))}
        {busy ? (
          <Icon name="loading" />
        ) : error ? (
          <Button onClick={() => setRetry((n) => n + 1)}>{error}</Button>
        ) : more ? (
          <Button block variant="ghost" onClick={() => setPage((n) => n + 1)}>
            加载更多
          </Button>
        ) : !items.length ? (
          <p>没有找到星语</p>
        ) : null}
      </div>
    </Modal>
  );
}
