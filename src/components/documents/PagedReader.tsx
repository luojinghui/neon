'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { format, type PagedFile } from './client';
import { MarkupView } from './MarkupView';
import { PreviewContent } from './PreviewPanel';

type Props = PagedFile & {
  onClose: () => void;
  actions?: ReactNode;
  guest: boolean;
};

export function PagedReader({ name, pages, loadPage, onClose, actions, guest }: Props) {
  const kind = format(name);
  const markup = kind === 'md' || kind === 'html';
  const [raw, setRaw] = useState(false);
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState('1');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ text: string } | { error: string }>();
  const valid = /^\d+$/.test(target) && Number(target) >= 1 && Number(target) <= pages;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadPage(page, signal)
      .then((text) => {
        if (!signal.aborted) setResult({ text });
      })
      .catch((error) => {
        if (!signal.aborted) setResult({ error: error instanceof Error ? error.message : '文档读取失败' });
      });
    return () => controller.abort();
  }, [page, retry, loadPage]);

  function go(next: number) {
    setTarget(String(next));
    if (next === page) return;
    setResult(undefined);
    setPage(next);
  }

  const navigation = (
    <nav aria-label="文档分页" className="flex items-center justify-center gap-1 px-2 py-1 text-caption tabular-nums">
      <Button variant="ghost" size="sm" aria-label="上一页" icon={<Icon name="left" />} disabled={page === 1} onClick={() => go(page - 1)} />
      <Input
        size="sm"
        className="max-w-32"
        aria-label="页码"
        inputMode="numeric"
        enterKeyHint="go"
        value={target}
        suffix={`/ ${pages}`}
        status={!valid && target ? 'error' : undefined}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setTarget(event.target.value)}
        onPressEnter={(event) => {
          if (valid) {
            go(Number(target));
            event.currentTarget.blur();
          }
        }}
      />
      <Button variant="ghost" size="sm" aria-label="下一页" icon={<Icon name="right" />} disabled={page === pages} onClick={() => go(page + 1)} />
      <Button size="sm" disabled={!valid || Number(target) === page} onClick={() => go(Number(target))}>
        跳转
      </Button>
      {markup && (
        <Button variant="ghost" size="sm" onClick={() => setRaw(!raw)}>
          {raw ? '预览' : '原文'}
        </Button>
      )}
    </nav>
  );

  return (
    <PreviewContent name={name} status={guest ? '仅查看' : '分页阅读'} onClose={onClose} actions={!guest && actions} notice={navigation}>
      {!result ? (
        <div className="grid h-full place-items-center" role="status">
          <Icon name="loading" label={`正在加载第 ${page} 页`} />
        </div>
      ) : 'error' in result ? (
        <div className="flex h-full flex-col items-center justify-center gap-4" role="alert">
          {result.error}
          <Button
            onClick={() => {
              setResult(undefined);
              setRetry(retry + 1);
            }}
          >
            重试
          </Button>
        </div>
      ) : markup && !raw ? (
        <MarkupView key={page} source={result.text} markdown={kind === 'md'} editing={false} onEscape={onClose} onText={() => {}} onComposition={() => {}} />
      ) : (
        <pre key={page} className="note-paper h-full overflow-auto whitespace-pre-wrap">
          {result.text}
        </pre>
      )}
    </PreviewContent>
  );
}
