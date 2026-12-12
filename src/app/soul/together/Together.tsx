'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { Horizon } from './Horizon';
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
  const active = s && !!s.started && !s.ended;
  const transferring = active && s.files.length > 0 && s.progress < 1;
  const back = () => (full ? expand(false) : minimize(true));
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
  const ticket = s?.ended && s.started ? saved || makeTicket(s, s.started, s.marks, s.reactions) : null;
  return (
    <LaunchContext.Provider value={!connected ? null : s ? () => minimize(!hidden) : () => launch(true)}>
      {launcher && <Launcher roomId={roomId} close={() => launch(false)} invite={invite} />}
      <div className={styles.chat}>{children}</div>
      {s && (
        <Modal
          open={!hidden}
          forceRender
          width="100%"
          rootClassName={styles.fullscreen}
          classNames={{ body: styles.session }}
          draggable={false}
          aria-label="一起活动"
          closable={false}
          onCancel={back}
          footer={null}
        >
          <header className={styles.bar}>
            <Button
              variant="ghost"
              icon={<Icon name="down" />}
              aria-label="收起活动"
              title="返回聊天"
              onClick={() => minimize(true)}
            />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold">{s.ended ? '纪念票' : labels[s.mode]}</h2>
              {active && <div className="truncate text-caption text-foreground-muted">{s.names.join(' × ')}</div>}
            </div>
            {active && (
              <>
                <span className={styles.route} title={s.route}>
                  {s.route.replace('WebRTC ', '').replace('TURN ', '')}
                </span>
                <Button
                  variant="ghost"
                  loading={busy}
                  disabled={s.route === '连接失败'}
                  aria-pressed={s.mic}
                  aria-label={s.mic ? '关麦' : '开麦'}
                  title={s.mic ? '关麦' : '开麦'}
                  icon={<Icon name={s.mic ? 'audio' : 'audio-muted'} />}
                  onClick={async () => {
                    load(true);
                    try {
                      await microphone();
                    } finally {
                      load(false);
                    }
                  }}
                />
                <Button
                  variant="ghost"
                  aria-label="存票根"
                  title="存票根"
                  icon={<Icon name="idcard" />}
                  onClick={() => saveTicket(makeTicket(s, s.started, s.marks, s.reactions))}
                />
                <Button size="sm" aria-label="结束活动" onClick={() => confirm(true)}>
                  结束
                </Button>
              </>
            )}
          </header>
          {!s.started ? (
            <div className={styles.centered}>
              <section className={styles.invitation}>
                <div className={styles.cover}>
                  <Horizon />
                  <Icon
                    size={36}
                    name={s.mode === 'album' ? 'picture' : s.mode === 'video' ? 'play-circle' : 'headphones'}
                  />
                </div>
                <div className={styles.inviteText}>
                  <h2 className="text-title font-semibold">
                    {s.host ? '等待 ' + s.names[1] + ' 加入' : s.names[0] + ' 邀请你' + labels[s.mode]}
                  </h2>
                  <div className="truncate text-foreground-secondary">{s.queue[0]?.title || s.files[0]?.name}</div>
                  {s.files.length > 0 && (
                    <span className="text-caption text-foreground-muted">
                      {s.mode === 'album' && s.files.length + ' 张 · '}
                      {bytes(total(s.files))} · 可保存原件
                    </span>
                  )}
                  {!s.host && (
                    <details className="text-caption text-foreground-secondary">
                      <summary className="cursor-pointer">连接与隐私</summary>
                      直连可见网络地址，也可能使用中继。纪念票保存在本机。
                    </details>
                  )}
                  <div className={styles.inviteActions}>
                    <Button size="lg" onClick={() => send('leave')}>
                      {s.host ? '取消邀请' : '婉拒'}
                    </Button>
                    {!s.host && (
                      <Button size="lg" variant="primary" onClick={() => send('accept')}>
                        {s.files.length ? '接受并同步' : '加入一起听'}
                      </Button>
                    )}
                  </div>
                </div>
              </section>
            </div>
          ) : ticket ? (
            <div className={styles.centered}>
              <section className={styles.ticket}>
                <div className={styles.stub}>
                  <span>{labels[s.mode]}</span>
                  <span>NO. {s.id.slice(0, 8).toUpperCase()}</span>
                </div>
                <h2 className="text-heading font-semibold">{s.names.join(' × ')}</h2>
                <time className="text-caption text-foreground-muted">
                  {new Date(s.started).toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
                <div className={styles.stats}>
                  <span>
                    <Icon name="clock-circle" />
                    {clock(ticket.seconds)}
                  </span>
                  <span>
                    <Icon name="star" />
                    {ticket.marks.length}
                  </span>
                  <span>
                    <Icon name="smile" />
                    {ticket.reactions}
                  </span>
                </div>
                {ticket.marks.length > 0 && <p className="text-caption">{ticket.marks.slice(0, 6).join(' · ')}</p>}
                <div className={styles.files}>
                  {s.queue.map((t) => (
                    <div key={t.id} className={styles.item}>
                      <a className="flex-1 truncate underline" href={t.link} target="_blank" rel="noreferrer">
                        {t.title} · {t.artist} · {t.source}
                      </a>
                      {t.download && (
                        <a className="shrink-0 underline" href={t.download} target="_blank" rel="noreferrer">
                          另存
                        </a>
                      )}
                    </div>
                  ))}
                  {s.blobs.map((file, i) => (
                    <div key={i} className={styles.item}>
                      <span className="min-w-0 flex-1 truncate">{file.name}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="保存原件"
                        title="保存原件"
                        icon={<Icon name="download" />}
                        onClick={() => downloadFile(file)}
                      />
                    </div>
                  ))}
                </div>
                <p className="text-caption text-foreground-muted">
                  {s.ended}
                  {s.blobs.length > 0 && ' · 关闭前请另存原件'}
                </p>
                <div className={styles.item}>
                  <Button
                    size="lg"
                    variant="primary"
                    className="min-w-0 flex-1"
                    icon={<Icon name="download" />}
                    onClick={() => saveTicket(ticket)}
                  >
                    导出票根
                  </Button>
                  <Button size="lg" aria-label="关闭并释放文件" onClick={discard}>
                    完成
                  </Button>
                </div>
              </section>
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
                      .catch(() => setError('请允许播放音频'))
                  }
                >
                  打开对方声音
                </Button>
              )}
              {transferring ? (
                <div className={styles.centered}>
                  <div className={styles.transfer} role="status">
                    <Icon size={40} tone="primary" name={s.route === '连接失败' ? 'exclamation-circle' : 'swap'} />
                    <div className="truncate">{s.files[0].name}</div>
                    <progress className="w-full" max={1} value={s.progress} />
                    <div className={styles.item}>
                      <span className="flex-1 text-left">
                        {s.route === '连接失败' ? s.route : s.host ? '发送中' : '接收中'} · {bytes(total(s.files))}
                      </span>
                      <b>{Math.floor(s.progress * 100)}%</b>
                    </div>
                  </div>
                </div>
              ) : (
                <Player s={s} send={send} full={full} expand={expand} />
              )}
            </>
          )}
          {error && (
            <p className="text-caption text-danger text-center" role="alert">
              {error}
            </p>
          )}
          <Modal
            open={ending && !!active}
            title="结束并留票？"
            onCancel={() => confirm(false)}
            onOk={() => {
              confirm(false);
              send('leave');
            }}
            okText="结束并留票"
          >
            双方将停止同步。
          </Modal>
        </Modal>
      )}
      {s && hidden && (
        <div className={styles.compact}>
          <Button size="sm" variant="primary" icon={<Icon name="play-circle" />} onClick={() => minimize(false)}>
            返回{s.ended ? '纪念票' : labels[s.mode]}
            {s.mic && <Icon name="audio" label="麦克风已开启" />}
          </Button>
        </div>
      )}
      {!s && error && !launcher && (
        <div className={styles.compact}>
          <Button onClick={() => setError('')} size="sm">
            {error}　×
          </Button>
        </div>
      )}
    </LaunchContext.Provider>
  );
}
