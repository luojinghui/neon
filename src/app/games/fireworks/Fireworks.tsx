'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { io, type Socket } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { Switch } from '@/components/ui/switch';
import { Sound } from './sound';
import { player } from './player';
import { Colors, Editor } from './Editor';
import { historyItems, link, publish, read, revoke } from './links';
import { validGreeting } from '@/lib/fireworksText';
import { useViewing } from './useViewing';
import { initial, palette, duration, type Show, type LinkRecord, type Shot } from './show';
import styles from './fireworks.module.css';

type Panel = 'edit' | 'show' | 'room' | 'members' | 'options' | 'history' | 'copy' | null;
type State = { members: string[]; host: string; start: number; now: number };
const titles = {
  edit: '制作祝福',
  show: '分享祝福',
  room: '一起放烟花',
  members: '我的房间',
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
  const [personalColor, setPersonalColor] = useState<string>();
  const [panel, setPanel] = useState<Panel>(null);
  const [time, setTime] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [soft, setSoft] = useState(true);
  const [fx, setFx] = useState(true),
    [music, setMusic] = useState(true);
  const [placed, setPlaced] = useState(false);
  const [cursor, setCursor] = useState<[number, number]>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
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
  const viewing = kind === 'show' && !cover;
  const viewer = useViewing(paused || panel === 'options');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shifted, setShifted] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const color = personalColor ?? show.color;
  const invite = records.find((x) => x.id === id);

  function open(next: Panel) {
    setPaletteOpen(false);
    setError('');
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
    engine.current?.set(cover ? initial : show, soft);
  }, [show, cover, soft]);
  useEffect(() => {
    audio.settings(fx, music);
  }, [audio, fx, music]);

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
        setPaletteOpen(false);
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

  function preview(shared = false) {
    if (kind === 'show') {
      viewer.enter();
      canvas.current?.focus({ preventScroll: true });
    }
    audio.unlock();
    setAsShared(shared);
    open(null);
    setPaused(false);
    engine.current?.play(0, shared ? undefined : song);
  }
  function fire(x: number, y: number) {
    if (!engine.current || cover || paused || offline || panel || Date.now() - last.current < 175) return;
    audio.unlock();
    last.current = Date.now();
    setPlaced(true);
    const [wx, wy] = engine.current.toWorld(x, y);
    const point = { x: wx, y: wy, color };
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
  async function remove(item: LinkRecord) {
    if (!window.confirm(item.kind === 'room' ? '结束房间并永久撤销邀请？' : '确定撤销这条祝福链接？')) return;
    setBusy(true);
    try {
      await revoke(item);
      setRecords(historyItems());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    engine.current?.stop();
    setPaused(false);
  }
  const mute = (
    <Button
      variant="ghost"
      aria-label={fx || music ? '全部静音' : '开启声音'}
      title={fx || music ? '全部静音' : '开启声音'}
      icon={<SoundIcon on={fx || music} />}
      onClick={() => {
        audio.unlock();
        setFx(!fx && !music);
        setMusic(!fx && !music);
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
  const title = panel ? titles[panel] : '';
  return (
    <main className={'dark ' + styles.stage}>
      <canvas
        ref={canvas}
        className={styles.sky}
        tabIndex={cover ? -1 : 0}
        aria-label={
          viewing && playing ? '烟花夜空，轻点或按回车显示控制栏，拖动环视' : '烟花夜空，方向键移动，回车燃放，拖动环视'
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
            setPaletteOpen(false);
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
          if (paletteOpen) {
            setPaletteOpen(false);
            return;
          }
          if (viewing && playing) {
            viewer.toggle();
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          fire((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        }}
        onBlur={() => setCursor(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setPaletteOpen(false);
          if (viewing && playing) {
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
      {!id || together ? (
        <header className={styles.header}>
          <div className={styles.row}>
            <Link href="/games?from=fireworks" aria-label="返回星游">
              <Icon name="left" />
            </Link>
            {editable && (
              <Button
                variant="ghost"
                aria-label="分享记录"
                title="分享记录"
                icon={<Icon name="history" />}
                onClick={() => open('history')}
              />
            )}
          </div>
          <h1>花火</h1>
          <div className={styles.row}>
            {mute}
            {settings}
          </div>
        </header>
      ) : null}
      {cover ? (
        <div className={styles.invitation}>
          <div className={styles.card}>
            <h2>{failure || (!kind ? '准备中…' : kind === 'room' ? '一起放烟花' : '为你，放一场花火')}</h2>
            {failure ? (
              <div className={styles.row}>
                <Button onClick={() => location.reload()}>重试</Button>
                <Link href="/games/fireworks">制作祝福</Link>
              </div>
            ) : (
              kind && (
                <Button
                  size="lg"
                  variant="primary"
                  icon={<Icon name={kind === 'show' ? 'caret-right-filled' : 'team'} />}
                  onClick={() => {
                    if (kind === 'show') preview(true);
                    else audio.unlock();
                    setCover(false);
                  }}
                >
                  {kind === 'show' ? '开始观看' : '进入房间'}
                </Button>
              )
            )}
          </div>
        </div>
      ) : (
        <>
          {time !== null && time < 0 && <div className={styles.count}>{Math.ceil(-time)}</div>}
          <div className={styles.bottom}>
            {viewing ? (
              (viewer.visible || finished) && (
                <div className={styles.dock}>
                  {finished ? (
                    <Button
                      variant="ghost"
                      aria-label="再看一次"
                      title="再看一次"
                      icon={<Icon name="redo" size="lg" />}
                      onClick={() => preview(true)}
                    />
                  ) : (
                    <>
                      {pause}
                      {mute}
                      {settings}
                    </>
                  )}
                  {center}
                  {viewer.fullscreen && (
                    <Button
                      variant="ghost"
                      aria-label="退出全屏"
                      title="退出全屏"
                      icon={<Icon name="fullscreen-exit" size="lg" />}
                      onClick={viewer.exit}
                    />
                  )}
                </div>
              )
            ) : (
              <>
                {together && (!playing || offline) && (
                  <div className={styles.status} role="status">
                    {offline
                      ? '正在重连…'
                      : !room
                        ? '连接中…'
                        : !room.host
                          ? '等待房主进入'
                          : host
                            ? '你是房主'
                            : '等待房主开场'}
                  </div>
                )}
                {time === null && editable && !placed && !paletteOpen && (
                  <p className={styles.hint}>轻点燃放 · 拖动环视</p>
                )}
                {paletteOpen && !playing && (
                  <div className={styles.dock}>
                    <Colors
                      value={color}
                      change={(next) => {
                        if (editable) setShow({ ...show, color: next });
                        else setPersonalColor(next);
                        if (palette.includes(next)) setPaletteOpen(false);
                      }}
                    />
                  </div>
                )}
                <div className={styles.dock}>
                  {playing ? (
                    <div className={styles.row}>
                      {!together && pause}
                      <progress max={duration} aria-label="播放进度" value={Math.max(0, time)} />
                      <small>
                        {seconds(Math.max(0, time))} / {seconds(duration)}
                      </small>
                    </div>
                  ) : finished && !together ? (
                    <Button
                      variant="ghost"
                      aria-label="再看一次"
                      title="再看一次"
                      icon={<Icon name="redo" />}
                      onClick={() => preview(asShared)}
                    />
                  ) : (
                    <Button
                      variant="ghost"
                      aria-label="选择颜色"
                      title="选择颜色"
                      aria-expanded={paletteOpen}
                      icon={<span className={styles.dot} style={{ color, backgroundColor: color }} />}
                      onClick={() => setPaletteOpen(!paletteOpen)}
                    />
                  )}
                  <div className={styles.actions}>
                    {together ? (
                      <>
                        {host && !playing && (
                          <Button
                            variant="primary"
                            aria-label={finished ? '重新开场' : '开始烟花秀'}
                            icon={<Icon name={finished ? 'redo' : 'caret-right-filled'} />}
                            disabled={offline}
                            onClick={() => {
                              audio.unlock();
                              socket.current?.emit('start');
                            }}
                          >
                            {finished ? '重播' : '开场'}
                          </Button>
                        )}
                        <Button variant="ghost" icon={<Icon name="team" />} onClick={() => open('members')}>
                          {room?.members.length || 0} / 8
                        </Button>
                      </>
                    ) : playing || finished ? (
                      <>
                        <Button
                          aria-label="返回编辑"
                          title="返回编辑"
                          icon={<Icon name="edit" />}
                          variant="ghost"
                          onClick={() => {
                            reset();
                            open('edit');
                          }}
                        />

                        <Button
                          aria-label="分享祝福"
                          title="分享祝福"
                          icon={<Icon name="share" />}
                          variant="primary"
                          onClick={() => {
                            reset();
                            open('show');
                          }}
                        />
                      </>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          aria-label="一起放"
                          title="一起放"
                          icon={<Icon name="team" size="lg" />}
                          onClick={() => open('room')}
                        />
                        <Button
                          variant="primary"
                          aria-label="制作祝福"
                          icon={<Icon name="heart" />}
                          onClick={() => open('edit')}
                        >
                          制作
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </>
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
        title="制作祝福"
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
                    setMusic(v);
                  }}
                />
              </div>
              <div className={styles.between}>
                减少闪烁
                <Switch aria-label="减少闪烁" checked={soft} onChange={setSoft} />
              </div>
              {!viewing && shifted && <div className={styles.between}>视角回正{center}</div>}
            </>
          )}
          {(panel === 'show' || panel === 'room') && (
            <>
              {panel === 'room' && <p>最多 8 人，由你开场。</p>}
              <p className={styles.quote}>{show.text || '自由烟花秀'}</p>
              <small>
                链接 30 天内有效，持有者可看祝福{show.outlines.length ? '和轮廓' : ''}。{song && '音乐只分享节拍。'}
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
                  loading={busy}
                  disabled={!validGreeting(show.text)}
                  onClick={() => create(panel)}
                >
                  {panel === 'room' ? '创建房间' : '生成链接'}
                </Button>
              </div>
            </>
          )}
          {panel === 'copy' && record && (
            <>
              <p>
                {record.kind === 'room' ? '房间邀请' : '专属祝福'} · {new Date(record.expires).toLocaleDateString()}{' '}
                到期
              </p>
              <Invitation id={record.id} />
              {record.kind === 'room' && (
                <Button variant="primary" onClick={() => location.assign(link(record.id))}>
                  进入房间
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
                      {item.kind === 'room' ? '进入房间' : '查看祝福'} · {new Date(item.expires).toLocaleDateString()}{' '}
                      到期
                    </Link>
                    <Button
                      size="sm"
                      aria-label="撤销"
                      title="撤销"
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
          {panel === 'members' && (
            <>
              <Invitation id={id} />
              {room?.members.map((member, i) => (
                <div key={member} className={styles.between}>
                  <span>
                    {member === room.host ? '房主' : '观众 ' + (i + 1)}
                    {member === socket.current?.id ? '（我）' : ''}
                  </span>
                  {host && member !== room.host && (
                    <Button
                      size="sm"
                      aria-label="移出"
                      title="移出"
                      icon={<Icon name="user-delete" />}
                      onClick={() => socket.current?.emit('remove', member)}
                    />
                  )}
                </div>
              ))}
              <Link href="/games/fireworks">离开房间</Link>
              {host && invite && (
                <Button loading={busy} onClick={() => remove(invite)}>
                  结束房间并撤销邀请
                </Button>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </Modal>
    </main>
  );
}
