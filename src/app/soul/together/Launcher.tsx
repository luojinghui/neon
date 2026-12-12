import { useState, useEffect, useId } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
export function Catalog({ roomId, pick, label }: { roomId: string; pick: (t: Track) => void; label: string }) {
  const [query, set] = useState('');
  const [filters, search] = useState({ query: '', source: 'Musopen', page: 0 });
  const [data, show] = useState<{ tracks: Track[]; more: boolean; jamendo: boolean }>({
    tracks: [],
    more: false,
    jamendo: false
  });
  const [error, fail] = useState(''),
    [busy, load] = useState(true);
  useEffect(() => {
    let active = true;
    load(true);
    fail('');
    const timeout = setTimeout(() => {
      soulChat
        .together<typeof data>({ roomId, op: 'browse', ...filters })
        .then((v) => {
          if (active) show(v);
        })
        .catch((e) => {
          if (active) fail(message(e));
        })
        .finally(() => {
          if (active) load(false);
        });
    }, 275);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [roomId, filters]);
  return (
    <div className={styles.stack}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search({ ...filters, query, page: 0 });
        }}
      >
        <Input
          prefix={<Icon name="search" />}
          aria-label="搜索音乐"
          placeholder="搜索音乐"
          value={query}
          onChange={(e) => set(e.target.value)}
          allowClear
        />
        <Button type="submit" loading={busy}>
          搜索
        </Button>
      </form>
      <div className={styles.row}>
        {data.jamendo
          ? ['Musopen', 'Jamendo'].map((source) => (
              <Button
                key={source}
                size="sm"
                aria-pressed={source === filters.source}
                onClick={() => search({ query, source, page: 0 })}
              >
                {source}
              </Button>
            ))
          : null}
        {filters.source === 'Musopen' &&
          ['巴赫', '贝多芬', '莫扎特'].map((q) => (
            <Button
              size="sm"
              variant="ghost"
              key={q}
              onClick={() => {
                set(q);
                search({ ...filters, query: q, page: 0 });
              }}
            >
              {q}
            </Button>
          ))}
      </div>
      <div className={styles.results} key={filters.page + filters.query + filters.source}>
        {error ? (
          <p role="alert">{error}</p>
        ) : busy ? (
          '加载曲库…'
        ) : !data.tracks.length ? (
          '未找到歌曲'
        ) : (
          data.tracks.map((t) => (
            <div className={styles.item} key={t.id}>
              <div className="min-w-0 flex-1">
                <b className="block truncate" title={t.title}>
                  {t.title}
                </b>
                <p className="truncate text-caption text-foreground-muted">
                  {t.artist} · {t.source}
                </p>
              </div>
              <Button size="sm" onClick={() => pick(t)}>
                {label}
              </Button>
            </div>
          ))
        )}
      </div>
      <div className="flex justify-center items-center gap-3 text-caption">
        <Button
          size="sm"
          disabled={!filters.page || busy}
          onClick={() => search({ ...filters, page: filters.page - 1 })}
        >
          上一页
        </Button>
        {filters.page + 1}
        <Button size="sm" disabled={!data.more || busy} onClick={() => search({ ...filters, page: filters.page + 1 })}>
          下一页
        </Button>
      </div>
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
    key: 'online',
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
  const [track, pick] = useState<Track>();
  const [error, fail] = useState('');
  const [busy, load] = useState(false);
  const { people, partner, setTarget, error: presenceError, loading, refresh } = usePartners(roomId);
  const panelId = useId();
  const selected = mode === 'online' ? !!track : !!files.length;
  const multiple = people.length > 1 || (!partner && people.length > 0);
  const switchMode = (key: string) => {
    choose(key as Mode);
    setFiles([]);
    pick(undefined);
    fail('');
  };
  const send = async () => {
    if (!partner || !selected || busy) return;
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
            onClick={() => show('tickets')}
          >
            纪念票
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            aria-label="共享说明"
            icon={<Icon name="info-circle" />}
            onClick={() => show('info')}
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
    <div className={styles.actions} aria-live="polite">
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
                  onClick={() => show('people')}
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
              activeKey={mode === 'audio' ? 'online' : mode}
              aria-label="一起做什么"
              disabled={busy}
              onChange={switchMode}
              panelId={panelId}
            />
            <div id={panelId} className={styles.selection}>
              {mode === 'online' ? (
                track ? (
                  <div className={styles.songChoice}>
                    <div className={styles.record}>
                      <div>NEON</div>
                    </div>
                    <div className="min-w-0 max-w-full">
                      <b className="block truncate">{track.title}</b>
                      <Source track={track} />
                    </div>
                    <Button disabled={busy} onClick={() => pick(undefined)}>
                      换一首
                    </Button>
                  </div>
                ) : (
                  <>
                    <Button variant="ghost" icon={<Icon name="file" />} onClick={() => switchMode('audio')}>
                      本地歌曲
                    </Button>
                    <Catalog
                      roomId={roomId}
                      pick={(t) => {
                        pick(t);
                        fail('');
                      }}
                      label="选这首"
                    />
                  </>
                )
              ) : (
                <>
                  {mode === 'audio' && (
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
