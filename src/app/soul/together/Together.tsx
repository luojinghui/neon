'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { Launcher } from './Launcher';
import { Player, downloadFile } from './Player';
import { saveTicket, makeTicket } from './ticket';
import { bytes, total, labels, clock } from './types';
import { useTogether } from './useTogether';
import styles from './together.module.css';

const LaunchContext = createContext<(() => void) | null>(null);
export function TogetherButton() {
  const start = useContext(LaunchContext);
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={!start}
      onClick={() => start?.()}
      aria-label="一起"
      title="一起看 · 一起听"
      className="inline-flex h-8 items-center justify-center gap-1.5 px-2 text-xs"
    >
      <Icon name="play-circle" />
      <span className="hidden sm:inline">一起</span>
    </Button>
  );
}
export function Together({ roomId, connected, children }: { roomId: string; connected: boolean; children: ReactNode }) {
  const {
    state: s,
    send,
    microphone,
    invite,
    launcher,
    launch,
    error,
    setError,
    saved,
    hidden,
    minimize,
    discard
  } = useTogether(roomId, connected);
  const [ending, confirm] = useState(false),
    [full, expand] = useState(false),
    [voiceBlocked, block] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const [busy, load] = useState(false);
  const visible = s && !hidden;
  useEffect(() => {
    const el = audio.current;
    if (!el || !s?.remote) return;
    el.srcObject = s.remote;
    void el.play().catch(() => block(true));
    return () => {
      el.srcObject = null;
      block(false);
    };
  }, [s?.remote]);
  useEffect(() => {
    confirm(false);
    expand(false);
  }, [s?.id, s?.ended, hidden]);
  useEffect(() => {
    if (!full) return;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') expand(false);
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [full]);
  const ticket = s?.started ? saved || makeTicket(s, s.started, s.marks, s.reactions) : null;
  return (
    <LaunchContext.Provider value={!connected ? null : s ? () => minimize(!hidden) : () => launch(true)}>
      {launcher && <Launcher roomId={roomId} close={() => launch(false)} invite={invite} />}
      <div className={styles.layout} data-active={Boolean(visible)}>
        {s && (
          <section hidden={hidden} className={styles.panel} data-full={full} aria-label="一起活动">
            <div className={styles.stack}>
              <div className={styles.row}>
                <span className={styles.symbol}>
                  <Icon
                    name={s.mode === 'album' ? 'picture' : s.mode === 'video' ? 'play-circle' : 'headphones'}
                    tone="primary"
                    size="lg"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-body-lg font-semibold">{labels[s.mode]}</h2>
                  <div className="truncate text-caption text-foreground-muted">{s.names.join(' × ')}</div>
                </div>
                {s.started && !s.ended ? (
                  <span className="shrink-0 text-caption text-foreground-secondary">{s.route}</span>
                ) : null}
                {s.started && !s.ended ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name={full ? 'shrink' : 'expand'} />}
                    aria-label={full ? '恢复' : '放大'}
                    onClick={() => expand(!full)}
                  />
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="minus" />}
                  aria-label="收起活动"
                  onClick={() => minimize(true)}
                />
              </div>
              {!s.started ? (
                <div className={styles.ticket}>
                  <b>{s.host ? '等待 ' + s.names[1] + ' 接受邀请' : s.names[0] + ' 邀请你' + labels[s.mode]}</b>
                  <div className={styles.item}>
                    <span className="min-w-0 flex-1 truncate">{s.queue[0]?.title || s.files[0]?.name}</span>
                    {s.files.length > 0 && (
                      <span className="text-caption">
                        {s.mode === 'album' && s.files.length + ' 张 · '}
                        {bytes(total(s.files))}
                      </span>
                    )}
                  </div>
                  {!s.host && (
                    <details className="text-caption text-foreground-secondary">
                      <summary className="cursor-pointer">连接与隐私</summary>
                      直连可见网络地址，也可能使用中继。{s.files.length > 0 && '双方可保存原件。'}纪念票保存在本机。
                    </details>
                  )}
                  <div className={styles.row}>
                    <Button onClick={() => send('leave')}>{s.host ? '取消邀请' : '婉拒'}</Button>
                    {!s.host && (
                      <Button variant="primary" onClick={() => send('accept')}>
                        {s.files.length ? '接受并同步' : '加入一起听'}
                      </Button>
                    )}
                  </div>
                </div>
              ) : s.ended ? (
                <div className={styles.ticket}>
                  <small>NEON　/　星球纪念票</small>
                  <h2 className="text-heading">{s.names.join(' × ')}</h2>
                  <div>{new Date(s.started).toLocaleString()}</div>
                  {ticket && (
                    <>
                      <div>
                        相伴 {clock(ticket.seconds)}　·　{ticket.marks.length} 个标记　·　{ticket.reactions} 个表情
                      </div>
                      <p>{ticket.marks.slice(0, 6).join('　')}</p>
                      {s.queue.map((t) => (
                        <div key={t.id} className={styles.item}>
                          <a className="truncate underline" href={t.link} target="_blank" rel="noreferrer">
                            {t.title} · {t.artist} · {t.source}
                          </a>
                          {t.download && (
                            <a className="shrink-0 underline" href={t.download} target="_blank" rel="noreferrer">
                              原曲另存
                            </a>
                          )}
                        </div>
                      ))}
                      <div className={styles.row}>
                        <Button variant="primary" onClick={() => saveTicket(ticket)}>
                          导出票根
                        </Button>
                        <Button onClick={discard}>关闭并释放文件</Button>
                      </div>
                    </>
                  )}
                  {s.blobs.map((file, i) => (
                    <div key={i} className={styles.item}>
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      <Button size="sm" onClick={() => downloadFile(file)}>
                        保存原件
                      </Button>
                    </div>
                  ))}
                  <small>{s.ended} · 票根只保存记录，原件请在关闭前另存。</small>
                </div>
              ) : (
                <>
                  <audio ref={audio} autoPlay />
                  {voiceBlocked && (
                    <Button
                      onClick={() =>
                        void audio.current
                          ?.play()
                          .then(() => block(false))
                          .catch(() => setError('请允许浏览器播放音频'))
                      }
                    >
                      打开对方声音
                    </Button>
                  )}
                  {s.files.length && s.progress < 1 ? (
                    <div className={styles.ticket} role="status">
                      <b>
                        {s.host ? '正在发送' : '正在接收'} · {Math.floor(s.progress * 100)}%
                      </b>
                      <progress className="w-full" max={1} value={s.progress} />
                      <p>{bytes(total(s.files))} · 请保持页面打开</p>
                    </div>
                  ) : (
                    <Player s={s} send={send} />
                  )}
                  <div className={styles.row}>
                    <Button
                      size="sm"
                      loading={busy}
                      disabled={s.route === '连接失败'}
                      icon={<Icon name={s.mic ? 'audio' : 'audio-muted'} />}
                      onClick={async () => {
                        load(true);
                        await microphone();
                        load(false);
                      }}
                    >
                      {s.mic ? '关麦' : '开麦'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => ticket && saveTicket(makeTicket(s, s.started, s.marks, s.reactions))}
                    >
                      存票根
                    </Button>
                    <span className="flex-1" />
                    <Button size="sm" onClick={() => confirm(true)}>
                      结束活动
                    </Button>
                  </div>
                </>
              )}
              {error && (
                <p className="text-caption text-danger" role="alert">
                  {error}
                </p>
              )}
            </div>
          </section>
        )}
        <div className={styles.chat}>{children}</div>
      </div>
      {s && hidden && (
        <div className={styles.compact}>
          <Button size="sm" variant="primary" onClick={() => minimize(false)}>
            返回{labels[s.mode]}
          </Button>
        </div>
      )}
      {!s && error && (
        <div className={styles.compact}>
          <Button onClick={() => setError('')} size="sm">
            {error}　×
          </Button>
        </div>
      )}
      <Modal
        open={ending}
        title="结束这次活动？"
        onCancel={() => confirm(false)}
        onOk={() => {
          confirm(false);
          send('leave');
        }}
        okText="结束并留票"
      >
        双方停止同步，各自保留纪念票。原件可以在结束页保存。
      </Modal>
    </LaunchContext.Provider>
  );
}
