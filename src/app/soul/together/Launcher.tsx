import { useState, useEffect, useRef } from 'react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { soulChat } from '../core';
import { history, saveTicket, storeTickets } from './ticket';
import { labels, bytes, total, message, type Mode, type Track } from './types';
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
          placeholder="曲名、演奏者或作曲家"
          value={query}
          onChange={(e) => set(e.target.value)}
          allowClear
        />
        <Button type="submit" loading={busy}>
          搜索
        </Button>
      </form>
      <div className={styles.row}>
        {data.jamendo ? (
          ['Musopen', 'Jamendo'].map((source) => (
            <Button
              key={source}
              size="sm"
              aria-pressed={source === filters.source}
              onClick={() => search({ query, source, page: 0 })}
            >
              {source}
            </Button>
          ))
        ) : (
          <span className="text-caption text-foreground-muted">Musopen · 公共领域录音</span>
        )}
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
      <div className={styles.songs} key={filters.page + filters.query + filters.source}>
        {error ? (
          <p role="alert">{error}</p>
        ) : busy ? (
          '加载曲库…'
        ) : !data.tracks.length ? (
          '没有找到，换个曲名或作曲家试试'
        ) : (
          data.tracks.map((t) => (
            <div className={styles.item} key={t.id}>
              <div className="min-w-0 flex-1">
                <b className="line-clamp-2" title={t.title}>
                  {t.title}
                </b>
                <Source track={t} />
              </div>
              <Button size="sm" onClick={() => pick(t)}>
                {label}
              </Button>
            </div>
          ))
        )}
      </div>
      <div className={styles.row}>
        <Button
          size="sm"
          disabled={!filters.page || busy}
          onClick={() => search({ ...filters, page: filters.page - 1 })}
        >
          上一页
        </Button>
        第 {filters.page + 1} 页
        <Button size="sm" disabled={!data.more || busy} onClick={() => search({ ...filters, page: filters.page + 1 })}>
          下一页
        </Button>
      </div>
    </div>
  );
}
const accept = {
  video: 'video/mp4,video/webm',
  audio: 'audio/mp4,audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/webm',
  album: 'image/jpeg,image/png,image/webp,image/gif'
};
const choices = ['video', 'album', 'online', 'audio'] as const;
export function Launcher({
  roomId,
  close,
  invite
}: {
  roomId: string;
  close: () => void;
  invite: (target: string, mode: Mode, files: File[], track?: string) => Promise<void>;
}) {
  const [people, show] = useState<Person[]>([]),
    [target, setTarget] = useState('');
  const [mode, choose] = useState<Mode>('video'),
    [files, setFiles] = useState<File[]>([]);
  const [track, pick] = useState<Track>(),
    [tickets, showTickets] = useState(history);
  const [error, fail] = useState(''),
    [busy, load] = useState(false),
    [archive, open] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refresh = () => {
    fail('');
    soulChat
      .together<Person[]>({ roomId, op: 'people' })
      .then((v) => {
        show(v);
        setTarget(v.length === 1 ? v[0].key : '');
      })
      .catch((e) => fail(message(e)));
  };
  useEffect(refresh, [roomId]);
  const send = async () => {
    load(true);
    try {
      await invite(target, mode, files, track?.id);
    } catch (e) {
      fail(message(e));
    } finally {
      load(false);
    }
  };
  return (
    <Modal open onCancel={close} footer={null} title={archive ? '我的纪念票' : '邀请伙伴一起'} width={540}>
      <div className={styles.stack}>
        <div className={styles.row}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name={archive ? 'left' : 'history'} />}
            onClick={() => open(!archive)}
          >
            {archive ? '发起活动' : `纪念票 · ${tickets.length}`}
          </Button>
          <small className="text-foreground-muted">
            {archive ? '仅存本机 · 最近 30 张' : '仅邀请当前会话的在线伙伴'}
          </small>
        </div>
        {archive ? (
          <>
            {!tickets.length && <p>第一次一起看或听结束后，就有第一张票了。</p>}
            {tickets.map((t) => (
              <section key={t.id} className={styles.ticket}>
                <b>
                  {t.title} · {t.names.join(' × ')}
                </b>
                <p>
                  {new Date(t.started).toLocaleString()} · {t.marks.length} 个标记
                </p>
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
                      showTickets(rest);
                    }}
                  >
                    删除
                  </Button>
                </div>
              </section>
            ))}
          </>
        ) : (
          <>
            <div className={styles.row}>
              {people.length ? (
                people.map((p) => (
                  <Button
                    key={p.key}
                    aria-pressed={p.key === target}
                    onClick={() => setTarget(p.key)}
                    icon={<Icon name={target === p.key ? 'check-circle' : 'user'} />}
                  >
                    {p.name}
                  </Button>
                ))
              ) : (
                <span>暂时没有空闲伙伴，请对方打开这段聊天</span>
              )}
              <Button variant="ghost" onClick={refresh} aria-label="刷新在线伙伴" icon={<Icon name="refresh" />} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {choices.map((m, i) => (
                <Button
                  key={m}
                  aria-pressed={mode === m}
                  icon={<Icon name={(['video-camera', 'picture', 'play-circle-filled', 'file'] as const)[i]} />}
                  onClick={() => {
                    choose(m);
                    setFiles([]);
                    pick(undefined);
                    fail('');
                  }}
                >
                  {m === 'audio' ? '本地音频' : labels[m]}
                </Button>
              ))}
            </div>
            {mode === 'online' ? (
              track ? (
                <div className={styles.ticket}>
                  <b>{track.title}</b>
                  <Source track={track} />
                  <Button size="sm" onClick={() => pick(undefined)}>
                    重新选歌
                  </Button>
                </div>
              ) : (
                <Catalog roomId={roomId} pick={pick} label="选这首" />
              )
            ) : (
              <>
                <input
                  hidden
                  key={mode}
                  type="file"
                  aria-label="选择本地媒体"
                  ref={input}
                  multiple={mode === 'album'}
                  accept={accept[mode]}
                  onChange={(e) => {
                    setFiles(Array.from(e.target.files || []));
                    e.target.value = '';
                  }}
                />
                <Button block size="lg" icon={<Icon name="plus" />} onClick={() => input.current?.click()}>
                  {mode === 'album'
                    ? '选择照片 · 最多 30 张'
                    : mode === 'video'
                      ? '选择视频 · MP4 / WebM'
                      : '选择本地歌曲'}
                </Button>
                {files.length > 0 && (
                  <div className={styles.songs}>
                    {files.map((f, i) => (
                      <div className={styles.item} key={i}>
                        <span className="flex-1 truncate">
                          {i + 1}. {f.name}
                        </span>
                        {i > 0 && (
                          <Button
                            size="sm"
                            onClick={() => {
                              const next = files.slice();
                              [next[i], next[i - 1]] = [next[i - 1], next[i]];
                              setFiles(next);
                            }}
                          >
                            上移
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          aria-label={'移除 ' + f.name}
                          onClick={() => setFiles(files.filter((x) => x !== f))}
                          icon={<Icon name="close" />}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-caption">
                  {bytes(total(files))} / 256 MiB · 对方可保存完整原件，包括照片定位信息。请确认有权分享。
                </p>
              </>
            )}
            <p className="text-caption text-foreground-secondary">
              同意后通过 WebRTC 连接，可能使用 TURN 中继。直连可能暴露网络地址。结束后双方各自保留一张本机纪念票。
            </p>
            <Button
              variant="primary"
              block
              disabled={
                !target || (mode === 'online' ? !track : !files.length || files.length > 30 || total(files) > 268435456)
              }
              loading={busy}
              onClick={send}
            >
              发送邀请
            </Button>
          </>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
