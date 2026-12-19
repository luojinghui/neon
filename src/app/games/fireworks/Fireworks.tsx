'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { io, type Socket } from 'socket.io-client';
import { TopBar } from '@/components/topbar';
import { Button, buttonClassName } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { Switch } from '@/components/ui/switch';
import { Sound } from './sound';
import { player } from './player';
import { Colors, Editor, OutlinePreview } from './Editor';
import { historyItems, link, publish, read, revoke } from './links';
import { validGreeting } from '@/lib/fireworksText';
import { useViewing } from './useViewing';
import { useDedication } from './useDedication';
import { initial, clipRange, duration, type Show, type LinkRecord, type Shot } from './show';
import styles from './fireworks.module.css';

type Panel = 'edit' | 'show' | 'invite' | 'options' | 'history' | 'copy' | null;
type State = { members: string[]; host: string; start: number; now: number };
const titles = {
  edit: '制作',
  show: '分享',
  invite: '邀请对方',
  options: '观赏设置',
  history: '分享记录',
  copy: '链接已生成'
};
const seconds = (value: number) => Math.floor(value / 60) + ':' + String(Math.floor(value % 60)).padStart(2, '0');

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="2 2 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 9h4l5-4v14l-5-4H3z" />
      <path d={on ? 'M15 9q3 3 0 6M18 6q6 6 0 12' : 'M16 10l5 5m0-5-5 5'} />
    </svg>
  );
}

function Invitation({ id }: { id: string }) {
  const [copied, setCopied] = useState('');
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <Input aria-label="邀请链接" value={link(id)} readOnly onFocus={(e) => e.target.select()} />
        <Button
          aria-label="复制"
          title="复制"
          icon={<Icon name={copied === '链接已复制' ? 'check' : 'copy'} />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link(id));
              setCopied('链接已复制');
            } catch {
              setCopied('请选择链接并手动复制');
            }
          }}
        />
      </div>
      <small role="status">{copied}</small>
    </div>
  );
}

export default function Fireworks() {
  const id = useSearchParams().get('invite') || '';
  return <Stage key={id} id={id} />;
}
function Stage({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof player> | null>(null);
  const [audio] = useState(() => new Sound());
  const [song, setSong] = useState<AudioBuffer>();
  const [show, setShow] = useState<Show>(initial);
  const [sync, setSync] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [time, setTime] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [soft, setSoft] = useState(true);
  const [fx, setFx] = useState(true),
    [music, setMusic] = useState(true);
  const [muted, setMuted] = useState(false);
  const hasVoice = !!show.voice && !!show.text.trim();
  const soundOn = !muted && (fx || music || hasVoice);
  const caption = useDedication(show, time, audio, !muted && !paused);
  const [placed, setPlaced] = useState(false);
  const [cursor, setCursor] = useState<[number, number]>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const { confirm } = useConfirm();
  const [records, setRecords] = useState<LinkRecord[]>([]);
  const [record, setRecord] = useState<LinkRecord>();
  const [cover, setCover] = useState(!!id);
  const [kind, setKind] = useState<LinkRecord['kind']>();
  const [failure, setFailure] = useState('');
  const [room, setRoom] = useState<State>();
  const [offline, setOffline] = useState(false);
  const [asShared, setAsShared] = useState(false);
  const socket = useRef<Socket | null>(null);
  const last = useRef(0);
  const host = !!room?.host && room.host === socket.current?.id;
  const together = kind === 'room' && !cover;
  const playing = time !== null && time < duration;
  const finished = time === duration;
  const editable = !id;
  const paired = !offline && !!room?.host && room.members.length === 2;
  const viewing = !cover && (kind === 'show' || (together && playing));
  const [focusWithin, setFocusWithin] = useState(false);
  const viewer = useViewing(paused || focusWithin);
  const [shifted, setShifted] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const invite = records.find((x) => x.id === id);

  function open(next: Panel) {
    setError('');
    if (next === 'history') setRecords(historyItems());
    setPanel(next);
  }
  useEffect(() => {
    const instance = player(canvas.current!, audio, setTime);
    engine.current = instance;
    const localRecords = historyItems();
    setRecords(localRecords);
    let cancelled = false;
    if (id)
      read(id)
        .then((entry) => {
          if (cancelled) return;
          // The host already chose to enter from the creation or history panel.
          if (entry.kind === 'room' && localRecords.some((item) => item.id === id)) setCover(false);
          setKind(entry.kind);
          setShow(entry.show);
        })
        .catch((e) => {
          if (!cancelled) setFailure(e.message);
        });
    return () => {
      cancelled = true;
      instance.dispose();
    };
  }, [id, audio]);

  useEffect(() => {
    engine.current?.set(cover ? initial : show, soft, cover);
  }, [show, cover, soft]);
  useEffect(() => {
    audio.settings(!muted && fx, !muted && music);
  }, [audio, muted, fx, music]);

  useEffect(() => {
    if (!together) return;
    const client = io('/fireworks', { path: '/im', auth: { id, key: invite?.key }, forceNew: true });
    socket.current = client;
    let offset = 0,
      started = 0;
    client.on('state', (state: State) => {
      offset = Date.now() - state.now;
      setOffline(false);
      setRoom(state);
      if (state.start && state.start !== started) {
        started = state.start;
        const elapsed = (state.now - started) / 1000;
        if (elapsed < duration) engine.current?.play(elapsed);
        else setTime(duration);
        setPanel(null);
      }
    });
    client.on('shot', (s: Shot) => engine.current?.fire(s, Math.max(0, (Date.now() - offset - s.at) / 1000)));
    client.on('disconnect', () => {
      started = 0;
      setOffline(true);
      engine.current?.stop();
    });
    client.on('connect_error', () => setOffline(true));
    client.on('ended', (reason: string) => {
      engine.current?.stop();
      setFailure(reason);
      setPanel(null);
      setCover(true);
    });
    return () => {
      client.removeAllListeners();
      client.disconnect();
      socket.current = null;
    };
  }, [id, together, invite?.key]);

  function preview(shared = false, segment?: number | 'text') {
    const range = segment === undefined ? undefined : clipRange(show, segment);
    if (kind === 'show') {
      setFocusWithin(false);
      viewer.enter();
      canvas.current?.focus({ preventScroll: true });
    }
    audio.unlock();
    setAsShared(shared);
    open(null);
    setPaused(false);
    engine.current?.set(show, soft);
    engine.current?.play(range?.start ?? 0, shared ? undefined : song,
      range && { end: range.end, done: () => { setPaused(false); open('edit'); } }
    );
  }
  function fire(x: number, y: number) {
    if (!engine.current || cover || paused || offline || panel || Date.now() - last.current < 175) return;
    audio.unlock();
    last.current = Date.now();
    setPlaced(true);
    const [wx, wy] = engine.current.toWorld(x, y);
    const point = { x: wx, y: wy, color: show.color };
    if (together) socket.current?.volatile.emit('shot', point);
    else engine.current?.fire({ ...point, at: 0, seed: Math.random() });
  }
  async function create(type: 'show' | 'room') {
    setBusy(true);
    try {
      const item = await publish(type, show);
      setRecords(historyItems());
      setRecord(item);
      open('copy');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function remove(item: LinkRecord) {
    confirm({
      title: '删除分享记录？',
      content: '删除后链接立即失效，正在进行的双人观看也会结束。',
      okText: '确认删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        await revoke(item);
        setRecords(historyItems());
      }
    });
  }
  function reset() {
    engine.current?.stop();
    setPaused(false);
  }
  const mute = (
    <Button
      variant="ghost"
      aria-label={soundOn ? '全部静音' : '开启声音'}
      title={soundOn ? '全部静音' : '开启声音'}
      icon={<SoundIcon on={soundOn} />}
      onClick={() => {
        audio.unlock();
        if (!fx && !music && !hasVoice) {
          setFx(true);
          setMusic(true);
        }
        setMuted(soundOn);
      }}
    />
  );
  const settings = (
    <Button
      variant="ghost"
      title="观赏设置"
      aria-label="观赏设置"
      icon={<Icon name="setting" />}
      onClick={() => open('options')}
    />
  );
  const center = shifted && (
    <Button
      variant="ghost"
      title="视角回正"
      aria-label="视角回正"
      icon={<Icon name="aim" size="lg" />}
      onClick={() => {
        engine.current?.center();
        setShifted(false);
      }}
    />
  );
  const pause = (
    <Button
      variant="ghost"
      aria-label={paused ? '继续' : '暂停'}
      icon={<Icon name={paused ? 'caret-right-filled' : 'pause'} size="lg" />}
      onClick={() => {
        audio.unlock();
        engine.current?.toggle();
        setPaused(!paused);
      }}
    />
  );
  function pairStatus() {
    if (offline) return '正在重连…';
    if (!room) return '连接中…';
    if (!paired) return '等待对方加入';
    if (finished) return '观看结束';
    return host ? '对方已加入' : '等待对方开场';
  }
  const title = panel ? titles[panel] : '';
  return (
    <main className={'dark ' + styles.stage}>
      <canvas
        ref={canvas}
        className={styles.sky}
        tabIndex={cover ? -1 : 0}
        aria-label={
          viewing ? '烟花夜空，轻点或按回车显示控制栏，拖动环视' : '烟花夜空，方向键移动，回车燃放，拖动环视'
        }
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || cover || panel) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          setCursor(undefined);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 6) return;
          if (!d.moved) {
            setShifted(true);
            setPlaced(true);
          }
          d.moved = true;
          d.x = e.clientX;
          d.y = e.clientY;
          engine.current?.pan(dx / e.currentTarget.clientWidth, dy / e.currentTarget.clientHeight);
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          drag.current = null;
          if (d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 6) return;
          if (viewing && !finished) {
            viewer.toggle();
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          fire((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        }}
        onBlur={() => setCursor(undefined)}
        onKeyDown={(e) => {
          if (viewing && !finished) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              viewer.toggle();
            }
            return;
          }
          const [x, y] = cursor || [0.5, 0.36];
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fire(x, y);
          }
          if (!e.key.startsWith('Arrow')) return;
          e.preventDefault();
          setCursor([
            Math.min(0.96, Math.max(0.04, x + (e.key === 'ArrowRight' ? 0.04 : e.key === 'ArrowLeft' ? -0.04 : 0))),
            Math.min(0.69, Math.max(0.14, y + (e.key === 'ArrowDown' ? 0.04 : e.key === 'ArrowUp' ? -0.04 : 0)))
          ]);
        }}
      />
      {cursor && (
        <span className={styles.target} style={{ left: cursor[0] * 100 + '%', top: cursor[1] * 100 + '%' }}>
          <Icon name="aim" size="lg" />
        </span>
      )}
      {editable && (
        <TopBar
          middle="花火"
          backHref="/games?from=fireworks"
          backLabel="星游"
          primaryAction={settings}
          right={
            <Button
              variant="ghost"
              aria-label="分享记录"
              title="分享记录"
              icon={<Icon name="history" />}
              onClick={() => open('history')}
            />
          }
        />
      )}
      {cover ? (
        <div className={styles.invitation}>
          {failure ? (
            <div className={styles.card}>
              <p role="alert">{failure}</p>
              <Button onClick={() => location.reload()}>重试</Button>
            </div>
          ) : !kind ? (
            <p role="status">准备中…</p>
          ) : (
            <div className={styles.card}>
              <h1 className="text-heading font-medium">{kind === 'show' ? '为你，放一场花火' : '一起看花火'}</h1>
              <div className={styles.row}>
                <Button
                  size="lg"
                  data-pill=""
                  variant="primary"
                  icon={<Icon name="caret-right-filled" />}
                  onClick={() => {
                    if (kind === 'show') preview(true);
                    else audio.unlock();
                    setCover(false);
                  }}
                >
                  {kind === 'show' ? '开始观看' : '一起看'}
                </Button>
                {mute}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {time !== null && time < 0 && <div className={styles.count}>{Math.ceil(-time)}</div>}
          <div className={styles.bottom}>
            {caption && <p className={styles.hint}>{caption}</p>}
            {finished && viewing && !placed && <p className={styles.hint}>再点一朵，留给今晚</p>}
            {editable && time === null && (
              <>
                {!placed && <p className={styles.hint}>轻点燃放 · 拖动环视</p>}
                <div className={styles.composer}>
                  <Colors value={show.color} change={(color) => setShow({ ...show, color })} />
                  <div className={styles.launch}>
                    <Button
                      size="lg"
                      icon={<Icon name="caret-right-filled" />}
                      onClick={() => preview()}
                      disabled={!validGreeting(show.text)}
                    >
                      预览
                    </Button>
                    <Button size="lg" variant="primary" icon={<Icon name="heart" />} onClick={() => open('edit')}>
                      制作
                    </Button>
                  </div>
                </div>
              </>
            )}
            {editable && time !== null && (
              <div className={styles.composer}>
                <div className={styles.row}>
                  {finished ? (
                    <Button variant="ghost" aria-label="再看一次" icon={<Icon name="redo" />} onClick={() => preview(asShared)} />
                  ) : pause}
                  <progress max={duration} aria-label="播放进度" value={time} />
                  <small>{seconds(time)}</small>
                  {mute}
                  <Button variant="ghost" aria-label="退出预览" title="退出预览" icon={<Icon name="close" />} onClick={reset} />
                </div>
                <div className={styles.launch}>
                  <Button
                    aria-label="返回编辑"
                    icon={<Icon name="edit" />}
                    onClick={() => {
                      reset();
                      open('edit');
                    }}
                  >
                    编辑
                  </Button>
                  <Button
                    variant="primary"
                    aria-label="分享"
                    icon={<Icon name="share" />}
                    onClick={() => {
                      reset();
                      open('show');
                    }}
                  >
                    分享
                  </Button>
                </div>
              </div>
            )}
            {together && !playing && (
              <>
                <p role="status" className={styles.hint}>
                  {pairStatus()}
                </p>
                <div className={styles.dock}>
                  <Link href="/games/fireworks" replace className={buttonClassName({ variant: 'ghost' })}>离开</Link>
                  {host && (
                    <>
                      <Button variant="ghost" aria-label="邀请" title="邀请" icon={<Icon name="share" />} onClick={() => open('invite')} />
                      <Button
                        variant="primary"
                        disabled={!paired}
                        onClick={() => {
                          audio.unlock();
                          socket.current?.emit('start');
                        }}
                      >
                        {finished ? '重播' : '开始'}
                      </Button>
                    </>
                  )}
                  {mute}
                  {viewer.fullscreen && (
                    <Button variant="ghost" aria-label="退出全屏" icon={<Icon name="fullscreen-exit" />} onClick={viewer.exit} />
                  )}
                </div>
              </>
            )}
            {viewing && (viewer.visible || finished) && (
              <div
                className={styles.dock}
                onFocus={(e) => setFocusWithin(e.target.matches(':focus-visible'))}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
                }}
              >
                {finished ? (
                  <Button variant="ghost" icon={<Icon name="redo" />} onClick={() => preview(true)}>再看一次</Button>
                ) : !together && pause}
                {mute}
                {center}
                <Button
                  variant="ghost"
                  aria-label={viewer.fullscreen ? '退出全屏' : '全屏'}
                  icon={<Icon name={viewer.fullscreen ? 'fullscreen-exit' : 'fullscreen'} size="lg" />}
                  onClick={viewer.fullscreen ? viewer.exit : viewer.enter}
                />
              </div>
            )}
          </div>
        </>
      )}
      <Modal
        draggable={false}
        styles={{
          wrapper: { overflow: 'clip', overscrollBehavior: 'none' },
          header: { touchAction: 'none' },
          body: { overflowX: 'hidden', overscrollBehavior: 'none' }
        }}
        className={styles.editor}
        open={panel === 'edit'}
        title={titles.edit}
        width={450}
        footer={null}
        onCancel={() => open(null)}
      >
        <Editor
          show={show}
          update={setShow}
          audio={audio}
          song={song}
          setSong={setSong}
          preview={preview}
          share={() => open('show')}
        />
      </Modal>
      <Modal
        open={!!panel && panel !== 'edit'}
        title={title}
        width={430}
        footer={null}
        onCancel={() => {
          if (!busy) open(null);
        }}
      >
        <div className={styles.stack}>
          {panel === 'options' && (
            <>
              <div className={styles.between}>
                烟花音效
                <Switch
                  aria-label="烟花音效"
                  checked={fx}
                  onChange={(v) => {
                    audio.unlock();
                    setMuted(false);
                    setFx(v);
                  }}
                />
              </div>
              <div className={styles.between}>
                背景音乐
                <Switch
                  aria-label="背景音乐"
                  checked={music}
                  onChange={(v) => {
                    audio.unlock();
                    setMuted(false);
                    setMusic(v);
                  }}
                />
              </div>
              <div className={styles.between}>
                减少闪烁
                <Switch aria-label="减少闪烁" checked={soft} onChange={setSoft} />
              </div>
              {shifted && <div className={styles.between}>视角回正{center}</div>}
            </>
          )}
          {panel === 'show' && (
            <>
              <p className={styles.quote}>{show.text || '自由烟花秀'}</p>
              {show.outlines.length > 0 && (
                <div className={styles.row}>
                  {show.outlines.map((points, i) => (
                    <div key={i} className="w-24 min-w-0">
                      <OutlinePreview points={points} color={show.color} label={'分享轮廓 ' + (i + 1)} />
                    </div>
                  ))}
                </div>
              )}
              <div className={styles.between}>
                双人同步观看
                <Switch aria-label="双人同步观看" checked={sync} disabled={busy} onChange={setSync} />
              </div>
              <small>
                {sync ? '仅限两人，对方加入后由你开始。' : '对方可随时观看。'}
                链接 30 天内有效，持有者可查看祝福。
                {show.outlines.length > 0 && '仅分享轮廓，照片中的人仍可能被认出。'}
                {song && '音乐只分享节拍。'}
                {hasVoice && '含系统语音旁白。'}
              </small>
              <div className={styles.row}>
                <Button
                  aria-label="继续编辑"
                  title="继续编辑"
                  icon={<Icon name="edit" />}
                  disabled={busy}
                  onClick={() => open('edit')}
                />
                <Button
                  variant="primary"
                  className="flex-1"
                  loading={busy}
                  disabled={!validGreeting(show.text)}
                  onClick={() => create(sync ? 'room' : 'show')}
                >
                  生成链接
                </Button>
              </div>
            </>
          )}
          {panel === 'copy' && record && (
            <>
              <p>
                {record.kind === 'room' ? '双人邀请' : '专属祝福'} · {new Date(record.expires).toLocaleDateString()}{' '}
                到期
              </p>
              <Invitation id={record.id} />
              {record.kind === 'room' && (
                <Button variant="primary" onClick={() => location.assign(link(record.id))}>
                  等待对方
                </Button>
              )}
            </>
          )}
          {panel === 'history' && (
            <>
              {!records.length && <p>暂无有效链接</p>}
              {records.map((item) => (
                <div key={item.id} className={styles.section}>
                  <div className={styles.between}>
                    <Link href={link(item.id)}>
                      {item.kind === 'room' ? '双人同看' : '查看祝福'} · {new Date(item.expires).toLocaleDateString()}{' '}
                      到期
                    </Link>
                    <Button
                      size="sm"
                      aria-label="删除分享记录"
                      title="删除分享记录"
                      icon={<Icon name="delete" />}
                      disabled={busy}
                      onClick={() => remove(item)}
                    />
                  </div>
                  <Invitation id={item.id} />
                </div>
              ))}
            </>
          )}
          {panel === 'invite' && <Invitation id={id} />}
          {error && <p role="alert">{error}</p>}
        </div>
      </Modal>
    </main>
  );
}
