'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { message } from '@/components/ui/message';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { Popconfirm } from '@/components/ui/popconfirm';
import { Badge, Spin, Tag } from '@/components/ui/display';
import { bottleAction, useSocialStore, type Bottle, type BottleAction } from '../social/client';
import styles from './bottle.module.css';

const labels = {
  sea: '漂流中',
  held: '待回信',
  waiting: '等待接受',
  chat: '已私聊',
  closed: '已结束',
  recalled: '已收回',
  expired: '已过期',
  released: '已放回',
  removed: '已下架'
};
const status = (b: Bottle) => (b.out && b.state === 'waiting' ? '等你回应' : labels[b.state]);
const duration = (ms: number) => {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 1) return '刚刚出发';
  return '漂了 ' + (minutes < 60 ? minutes + ' 分钟' : minutes < 1440 ? Math.floor(minutes / 60) + ' 小时' : Math.floor(minutes / 1440) + ' 天');
};
export const errorText = (error: unknown) => (error instanceof Error ? error.message : '操作失败，请重试');

export function LetterInput({ value, change, disabled }: { value: string; change: (text: string) => void; disabled: boolean }) {
  return (
    <Input.TextArea
      className={styles.editor}
      inputClassName={styles.letter}
      autoFocus
      aria-label="信件正文"
      disabled={disabled}
      maxLength={300}
      placeholder="此刻，想说些什么？"
      value={value}
      onChange={(e) => change(e.target.value)}
    />
  );
}

const recordTime = new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

function RecordStatus({ bottle }: { bottle: Bottle }) {
  const actionable = bottle.state === 'held' || (bottle.state === 'waiting' && bottle.out);
  return <Tag color={actionable ? 'processing' : bottle.state === 'chat' ? 'success' : undefined}>{status(bottle)}</Tag>;
}

export function BottleDialog({ initialId, close, scene }: { initialId?: string; close: () => void; scene?: 'light' | 'dark' }) {
  const panelId = useId();
  const router = useRouter();
  const notifications = useSocialStore((s) => s.notifications);
  const [items, setItems] = useState<Bottle[]>();
  const [out, setOut] = useState(true);
  const [id, setId] = useState(initialId);
  const [mode, setMode] = useState<'detail' | 'reply' | 'report'>('detail');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const item = items?.find((b) => b.id === id);
  const refresh = useCallback(async () => {
    const current = ++version.current;
    try {
      const data = await bottleAction('list');
      if (version.current === current) {
        setItems(data.items ?? []);
        setError('');
      }
    } catch (e) {
      if (version.current === current) setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [notifications, refresh]);
  useEffect(() => {
    if (!item?.unread || !id) return;
    const read = () => {
      if (!document.hidden) void bottleAction('read', { id }).catch((e) => setError(errorText(e)));
    };
    const frame = requestAnimationFrame(read);
    document.addEventListener('visibilitychange', read);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', read);
    };
  }, [item?.unread, id]);

  const act = async (action: BottleAction, reason?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await bottleAction(action, { id, body: text, reason });
      if (result.item?.roomId) router.push('/soul/' + result.item.roomId);
      else message.success(action === 'reply' ? '回信已寄出' : action === 'report' ? '已举报并屏蔽' : '已更新漂流记录');
      close();
    } catch (e) {
      message.error(errorText(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const back = () => {
    if (busy) return;
    if (mode !== 'detail') setMode('detail');
    else if (!initialId && id) setId(undefined);
    else close();
  };
  const held = item?.state === 'held';
  const waiting = item?.state === 'waiting';
  const canGoBack = mode !== 'detail' || (!initialId && !!id);
  let title = '漂流记录';
  if (id) {
    if (!item) title = '漂流瓶';
    else if (mode === 'report') title = '举报并屏蔽';
    else if (held && mode === 'reply') title = '写回信';
    else if (!item.out) title = '捞到一封信';
    else title = item.reply ? '收到回信' : '我扔的瓶子';
  }
  const visible = items?.filter((b) => b.out === out);
  const tab = out ? 'out' : 'in';
  return (
    <Modal
      open
      centered
      classNames={{ mask: styles.mask, container: styles.records, body: styles.recordsBody }}
      title={
        <span className="flex items-center gap-2">
          {canGoBack && <Button size="sm" variant="ghost" icon={<Icon name="left" />} aria-label="返回" disabled={busy} onClick={back} />}
          {title}
          {!id && <span className="text-caption font-normal text-foreground-muted">近 30 天</span>}
        </span>
      }
      footer={null}
      width={510}
      closable={{ disabled: busy }}
      onCancel={(event) => {
        if (busy) return;
        if (event.type === 'keydown') back();
        else close();
      }}
    >
      {error && (
        <p role="alert" className="flex items-center justify-between gap-2 pb-3 text-foreground-secondary">
          {error}
          <Button size="sm" onClick={refresh}>
            重试
          </Button>
        </p>
      )}
      {!initialId && (
        <div hidden={!!id} className={styles.history}>
          <Tabs
            block
            id={panelId}
            panelId={panelId + '-list'}
            data-mode={scene}
            aria-label="漂流记录"
            activeKey={tab}
            onChange={(v) => setOut(v === 'out')}
            items={[
              { key: 'out', label: '我扔的' },
              { key: 'in', label: '我捞的' }
            ]}
          />
          <div key={tab} id={panelId + '-list'} role="tabpanel" aria-labelledby={panelId + '-tab-' + tab} className={styles.recordList}>
            {!visible && !error && (
              <div className={styles.placeholder}>
                <Spin />
              </div>
            )}
            {visible?.length === 0 && (
              <div className={styles.placeholder} role="status">
                <Icon name={out ? 'send' : 'inbox'} size={30} />
                {out ? '还没扔过瓶子' : '还没捞到瓶子'}
              </div>
            )}
            {visible?.map((b) => (
              <div key={b.id} className={styles.recordRow}>
                <Button
                  block
                  align="start"
                  variant="ghost"
                  onClick={() => {
                    setText('');
                    setId(b.id);
                  }}
                >
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-foreground">{b.body || (out ? '我扔的瓶子' : '我捞的瓶子')}</span>
                    <time className="mt-1 block text-caption font-normal tabular-nums text-foreground-muted" dateTime={new Date(b.updated).toISOString()}>
                      {recordTime.format(b.updated)}
                    </time>
                  </span>
                  {b.unread && <Badge dot />}
                  <RecordStatus bottle={b} />
                  <Icon name="right" size="sm" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
      {id &&
        (!items ? (
          !error && (
            <div className={styles.placeholder}>
              <Spin />
            </div>
          )
        ) : !item ? (
          <p className={styles.placeholder}>漂流记录已失效</p>
        ) : (
          <div key={mode} className={styles.detail}>
            {mode === 'report' && (waiting || held) ? (
              <>
                <p>请选择原因。提交后双方不会再捞到彼此的瓶子。</p>
                {['骚扰或不友善内容', '广告引流', '泄露隐私', '其他违规内容'].map((reason) => (
                  <Button key={reason} disabled={busy} onClick={() => act('report', reason)}>
                    {reason}
                  </Button>
                ))}
              </>
            ) : mode === 'reply' && held ? (
              <>
                <blockquote className="truncate text-foreground-secondary">{item.body}</blockquote>
                <LetterInput value={text} change={setText} disabled={busy} />
                <small className="text-caption text-foreground-muted">对方接受邀请后，双方可见彼此的公开资料。</small>
                <Button variant="primary" loading={busy} disabled={!text.trim()} onClick={() => act('reply')}>
                  回信并邀请私聊
                </Button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-caption text-foreground-muted">
                  <RecordStatus bottle={item} />
                  {item.body ? duration((item.state === 'sea' ? Date.now() : item.updated) - item.created) : recordTime.format(item.updated)}
                </div>
                {item.body && <p className={styles.body}>{item.body}</p>}
                {item.reply && (
                  <div className="rounded-lg bg-surface-inset p-4">
                    <p className="mb-2 text-caption text-foreground-muted">{item.out ? '匿名回信' : '我的回信'}</p>
                    <p className="whitespace-pre-wrap break-words">{item.reply}</p>
                  </div>
                )}
                {(waiting || held) && (
                  <div className="flex items-center justify-between">
                    <span className="text-caption text-foreground-muted">
                      {held && item.until ? '保留至 ' + new Date(item.until).toLocaleString('zh-CN', { hour12: false }) : ''}
                    </span>
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => setMode('report')}>
                      举报
                    </Button>
                  </div>
                )}
                {waiting && item.out && <p className="text-caption text-foreground-secondary">接受后双方可见彼此的公开资料，原信和回信将进入私聊。</p>}
                <div className="mt-auto flex flex-wrap gap-3">
                  {held && (
                    <>
                      <Button className="flex-1" disabled={busy} onClick={() => act('release')}>
                        放回海里
                      </Button>
                      <Button variant="primary" className="flex-1" disabled={busy} onClick={() => setMode('reply')}>
                        写回信
                      </Button>
                    </>
                  )}
                  {(item.state === 'sea' || waiting) && (
                    <Popconfirm title="确认结束本次漂流？" onConfirm={() => act(waiting ? 'cancel' : 'recall')}>
                      <Button className="flex-1" disabled={busy}>
                        {!waiting ? '收回瓶子' : item.out ? '婉拒' : '撤回邀请'}
                      </Button>
                    </Popconfirm>
                  )}
                  {waiting && item.out && (
                    <Button variant="primary" className="flex-1" loading={busy} onClick={() => act('accept')}>
                      接受并私聊
                    </Button>
                  )}
                  {item.roomId && (
                    <Button block variant="primary" onClick={() => router.push('/soul/' + item.roomId)}>
                      继续私聊
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
    </Modal>
  );
}
