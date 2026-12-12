'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { Horizon } from './Horizon';
import { Launcher } from './Launcher';
import { Player } from './Player';
import { bytes, total, labels } from './types';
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
    hidden,
    minimize,
  } = useTogether(roomId, connected);
  const [ending, confirm] = useState(false),
    [full, expand] = useState(false),
    [voiceBlocked, block] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const [busy, load] = useState(false);
  useEffect(() => {
    if (!s?.id) return;
    const leave = (event: MouseEvent) => {
      const link = (event.target as HTMLElement)?.closest('a');
      if (!link || link.target === '_blank' || link.download || link.pathname === location.pathname) return;
      if (!window.confirm('离开聊天将结束本次一起，确定离开？')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', leave, true);
    return () => document.removeEventListener('click', leave, true);
  }, [s?.id]);
  const active = s && !!s.started;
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
  }, [s?.id, hidden]);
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
              <h2 className="truncate font-semibold">{labels[s.mode]}</h2>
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
                      直连可见网络地址，也可能使用中继。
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
            title="结束活动？"
            onCancel={() => confirm(false)}
            onOk={() => {
              confirm(false);
              send('leave');
            }}
            okText="确认结束"
          >
            双方将停止同步。
          </Modal>
        </Modal>
      )}
      {s && hidden && (
        <div className={styles.compact}>
          <Button size="sm" variant="primary" icon={<Icon name="play-circle" />} onClick={() => minimize(false)}>
            {s.started ? '返回' : '查看邀请 · '}{labels[s.mode]}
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
