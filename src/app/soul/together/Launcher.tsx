import { useState, useEffect, useId } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Catalog, PreviewBar, usePreview } from './Music';
import { Icon } from '@/components/ui/icon';
import { Tabs } from '@/components/ui/tabs';
import { useSoulStore } from '../store';
import { soulChat } from '../core';
import { history, saveTicket, storeTickets } from './ticket';
import { LocalMedia } from './LocalMedia';
import { clock, message, type Mode, type Track } from './types';
import styles from './together.module.css';

type Person = { key: string; name: string };
export function Source({ track }: { track: Track }) {
  return (
    <div className="flex flex-wrap gap-2 text-caption text-foreground-muted">
      {track.artist} ·{' '}
      <a className="underline" target="_blank" rel="noreferrer" href={track.link}>
        {track.source} 原曲
      </a>
      <a className="underline" target="_blank" rel="noreferrer" href={track.license}>
        许可
      </a>
    </div>
  );
}
function Tickets() {
  const [tickets, setTickets] = useState(history);
  return (
    <div className={styles.stack}>
      {!tickets.length && <p>暂无纪念票</p>}
      {tickets.map((t) => (
        <section key={t.id} className={styles.ticket}>
          <div className={styles.stub}>
            <span>{t.title}</span>
            <span>{clock(t.seconds)}</span>
          </div>
          <b>{t.names.join(' × ')}</b>
          <span className="text-caption text-foreground-muted">{new Date(t.started).toLocaleString()}</span>
          <details>
            <summary>查看内容</summary>
            {t.contents.map((v, i) => (
              <div key={i}>
                {t.sources[i] ? (
                  <a className="underline" href={t.sources[i]} target="_blank" rel="noreferrer">
                    {v}
                  </a>
                ) : (
                  v
                )}
              </div>
            ))}
            {t.marks.join(' / ')}
          </details>
          <div className={styles.row}>
            <Button size="sm" onClick={() => saveTicket(t)}>
              导出票根
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const rest = tickets.filter((v) => v.id !== t.id);
                storeTickets(rest);
                setTickets(rest);
              }}
            >
              删除
            </Button>
          </div>
        </section>
      ))}
    </div>
  );
}

// Only expose third-party streams on deployments with a verified catalog.
const onlineMusic = process.env.NEXT_PUBLIC_TOGETHER_ONLINE_MUSIC === 'true';
const tabs = [
  {
    key: 'video',
    label: (
      <>
        <Icon name="play-circle" />
        视频
      </>
    )
  },
  {
    key: 'album',
    label: (
      <>
        <Icon name="picture" />
        相册
      </>
    )
  },
  {
    key: onlineMusic ? 'online' : 'audio',
    label: (
      <>
        <Icon name="headphones" />
        音乐
      </>
    )
  }
];

function usePartners(roomId: string) {
  const version = useSoulStore((state) => state.membersVersion);
  const [people, setPeople] = useState<Person[]>([]);
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const next = await soulChat.together<Person[]>({ roomId, op: 'people' });
        if (!active) return;
        setPeople(next);
        setError('');
        // Never silently substitute another recipient if the intended partner leaves.
        setTarget((old) => old || (next.length === 1 ? next[0].key : ''));
      } catch (e) {
        if (active) setError(message(e));
      } finally {
        if (active) {
          setLoading(false);
          // Busy partners can become available without rejoining the room.
          timer = setTimeout(update, 5000);
        }
      }
    }
    void update();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [roomId, version, revision]);
  return {
    people,
    partner: people.find((p) => p.key === target),
    setTarget,
    error,
    loading,
    refresh: () => {
      setLoading(true);
      setRevision((v) => v + 1);
    }
  };
}

export function Launcher({
  roomId,
  close,
  invite
}: {
  roomId: string;
  close: () => void;
  invite: (target: string, mode: Mode, files: File[], track?: string) => Promise<void>;
}) {
  const [view, show] = useState<'main' | 'tickets' | 'people' | 'info'>('main');
  const [mode, choose] = useState<Mode>('video');
  const [files, setFiles] = useState<File[]>([]);
  const player = usePreview();
  const track = player.selected;
  const [error, fail] = useState('');
  const [busy, load] = useState(false);
  const { people, partner, setTarget, error: presenceError, loading, refresh } = usePartners(roomId);
  const panelId = useId();
  const selected = mode === 'online' ? !!track : !!files.length;
  const multiple = people.length > 1 || (!partner && people.length > 0);
  const switchMode = (key: string) => {
    choose(key as Mode);
    setFiles([]);
    player.clear();
    fail('');
  };
  const send = async () => {
    if (!partner || !selected || busy) return;
    player.pause();
    load(true);
    fail('');
    try {
      await invite(partner.key, mode, files, track?.id);
    } catch (e) {
      fail(message(e));
      refresh();
    } finally {
      load(false);
    }
  };
  const title = (
    <div className={styles.item}>
      {view === 'main' ? (
        <>
          <Button
            variant="ghost"
            disabled={busy}
            icon={<Icon name="left" />}
            aria-label="关闭弹窗"
            title="返回聊天"
            onClick={close}
          />
          <span className="flex-1">一起</span>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            icon={<Icon name="history" />}
            onClick={() => {
              player.pause();
              show('tickets');
            }}
          >
            纪念票
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            aria-label="共享说明"
            icon={<Icon name="info-circle" />}
            onClick={() => {
              player.pause();
              show('info');
            }}
          />
        </>
      ) : (
        <>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="left" />}
            aria-label="返回"
            onClick={() => show('main')}
          />
          {{ people: '选择伙伴', info: '共享说明', tickets: '我的纪念票' }[view]}
        </>
      )}
    </div>
  );
  const footer = (
    <div className={styles.actions}>
      {mode === 'online' && <PreviewBar player={player} disabled={busy} />}
      {(error || presenceError) && (
        <p role="alert" className="text-danger text-caption">
          {error || presenceError}
        </p>
      )}
      <div className={styles.item}>
        {presenceError || !people.length ? (
          <>
            <span role="status" className="min-w-0 flex-1 text-foreground-secondary">
              {loading ? '正在查找伙伴…' : presenceError ? '伙伴列表不可用' : '等对方打开这段聊天'}
            </span>
            <Button onClick={refresh} loading={loading} icon={<Icon name="refresh" />}>
              刷新
            </Button>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              {multiple ? (
                <Button
                  variant={partner ? 'ghost' : selected ? 'primary' : 'outline'}
                  disabled={busy}
                  className="max-w-full"
                  icon={<Icon name="team" />}
                  onClick={() => {
                    player.pause();
                    show('people');
                  }}
                >
                  <span className="truncate">{partner?.name || '选择伙伴'}</span>
                  <Icon name="down" size="sm" />
                </Button>
              ) : (
                <div className={styles.item} role="status">
                  <span aria-hidden="true" className={styles.avatar}>
                    {Array.from(partner?.name || '')[0]}
                    <span className={styles.online} />
                  </span>
                  <span className="truncate">{partner?.name}</span>
                </div>
              )}
            </div>
            {partner && selected && (
              <Button variant="primary" size="lg" loading={busy} icon={<Icon name="send" />} onClick={send}>
                发送邀请
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
  return (
    <Modal
      open
      width="100%"
      rootClassName={styles.fullscreen}
      draggable={false}
      closable={false}
      title={title}
      onCancel={() => (view === 'main' ? close() : show('main'))}
      confirmLoading={busy}
      footer={view === 'main' ? footer : null}
      classNames={{ body: styles.launchBody }}
    >
      <div className={styles.launchContent} key={view}>
        {view === 'tickets' ? (
          <Tickets />
        ) : view === 'info' ? (
          <div className={styles.stack}>
            <p>仅分享已获授权的内容。对方可保存原件及照片定位。</p>
            <p>直连时网络地址可见，也可能使用中继。</p>
            <p>最近 30 张纪念票存于本机。</p>
          </div>
        ) : view === 'people' ? (
          <div className={styles.stack}>
            {!people.length && <p role="status">暂无在线伙伴</p>}
            {people.map((p) => (
              <Button
                block
                variant="ghost"
                align="start"
                key={p.key}
                aria-pressed={partner?.key === p.key}
                onClick={() => {
                  setTarget(p.key);
                  fail('');
                  show('main');
                }}
              >
                <Icon name="user" />
                <span className="min-w-0 flex-1 truncate text-left">{p.name}</span>
                {partner?.key === p.key && <Icon name="check" />}
              </Button>
            ))}
          </div>
        ) : (
          <div className={styles.chooser}>
            <Tabs
              className={styles.mediaTabs}
              block
              size="lg"
              items={tabs}
              activeKey={onlineMusic && mode === 'audio' ? 'online' : mode}
              aria-label="一起做什么"
              disabled={busy}
              onChange={switchMode}
              panelId={panelId}
            />
            <div id={panelId} className={styles.selection}>
              {mode === 'online' ? (
                <Catalog
                  roomId={roomId}
                  disabled={busy}
                  preview={player.preview}
                  local={() => switchMode('audio')}
                  listen={(t) => {
                    fail('');
                    player.listen(t);
                  }}
                />
              ) : (
                <>
                  {onlineMusic && mode === 'audio' && (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      icon={<Icon name="left" />}
                      onClick={() => switchMode('online')}
                    >
                      在线曲库
                    </Button>
                  )}
                  <LocalMedia mode={mode} busy={busy} files={files} setFiles={setFiles} fail={fail} />
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
