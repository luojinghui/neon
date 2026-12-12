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
import { missingGlyph, initial, duration, type Show, type LinkRecord, type Shot } from './show';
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
const seconds = (value: number) => '0:' + String(Math.floor(value)).padStart(2, '0');

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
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
          icon={<Icon name="copy" />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link(id));
              setCopied('链接已复制');
            } catch {
              setCopied('请选择链接并手动复制');
            }
          }}
        >
          复制
        </Button>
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
  const [still, setStill] = useState(false),
    [soft, setSoft] = useState(false);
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
  const invite = records.find((x) => x.id === id);

  function open(next: Panel) {
    setError('');
    setPanel(next);
  }
  useEffect(() => {
    const instance = player(canvas.current!, audio, setTime);
    engine.current = instance;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setStill(reduced);
    setSoft(reduced);
    setRecords(historyItems());
    let cancelled = false;
    if (id)
      read(id)
        .then((entry) => {
          if (cancelled) return;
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
    engine.current?.set(cover ? initial : show, still, soft);
  }, [show, cover, still, soft]);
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
    audio.unlock();
    setAsShared(shared);
    open(null);
    setPaused(false);
    engine.current?.play(0, shared ? undefined : song);
  }
  function fire(x: number, y: number) {
    if (cover || still || paused || offline || panel || Date.now() - last.current < 175) return;
    audio.unlock();
    last.current = Date.now();
    setPlaced(true);
    const point = { x, y, color: personalColor ?? show.color };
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
  const title = panel ? titles[panel] : '';
  return (
    <main className={'dark ' + styles.stage}>
      <canvas
        ref={canvas}
        className={styles.sky}
        tabIndex={cover ? -1 : 0}
        aria-label="烟花夜空，方向键移动，回车燃放"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setCursor(undefined);
          const r = e.currentTarget.getBoundingClientRect();
          fire((e.clientX - r.left) / r.width, Math.min(0.7, (e.clientY - r.top) / r.height));
        }}
        onBlur={() => setCursor(undefined)}
        onKeyDown={(e) => {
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
      <header className={styles.header}>
        <Link href="/games?from=fireworks" aria-label="返回星游">
          <Icon name="left" />
          星游
        </Link>
        <h1>
          花 火<span>HANABI</span>
        </h1>
        <div className={styles.row}>
          {editable && (
            <Button
              variant="ghost"
              aria-label="分享记录"
              title="分享记录"
              icon={<Icon name="history" size="lg" />}
              onClick={() => open('history')}
            />
          )}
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
          <Button
            variant="ghost"
            title="观赏设置"
            aria-label="观赏设置"
            icon={<Icon name="setting" size="lg" />}
            onClick={() => open('options')}
          />
        </div>
      </header>
      {cover ? (
        <div className={styles.invitation}>
          <div className={styles.card}>
            <Icon name="heart" size={28} />
            <h2>
              {failure || (!kind ? '正在准备夜空…' : kind === 'room' ? '有人邀你一起放烟花' : '有一场烟花，为你而放')}
            </h2>
            {failure ? (
              <div className={styles.row}>
                <Button onClick={() => location.reload()}>重试</Button>
                <Link href="/games/fireworks">我也制作</Link>
              </div>
            ) : (
              kind && (
                <Button
                  size="lg"
                  variant="primary"
                  onClick={() => {
                    audio.unlock();
                    setCover(false);
                    if (kind === 'show') preview(true);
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
          {still && <div className={styles.static}>{show.text || '花火'}</div>}
          {time !== null && time < 0 && <div className={styles.count}>{Math.ceil(-time)}</div>}
          <div className={styles.bottom}>
            {together && (
              <div className={styles.status} role="status">
                {offline
                  ? '正在重连…'
                  : !room
                    ? '连接中…'
                    : !room.host
                      ? '等待房主进入'
                      : host
                        ? '你是房主'
                        : playing
                          ? '一起看烟花'
                          : '等待房主开场'}
              </div>
            )}
            {!playing && !finished && !together && (
              <p className={styles.hint}>
                {still ? '静态观赏模式' : placed ? '再点一下，点亮另一片夜空' : '轻点夜空，绽放一朵烟花'}
              </p>
            )}
            <div className={styles.dock}>
              {playing ? (
                <div className={styles.row}>
                  {!together && (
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
                  )}
                  <progress max={duration} aria-label="播放进度" value={Math.max(0, time)} />
                  <small>{seconds(Math.max(0, time))} / 0:20</small>
                </div>
              ) : finished && !together ? (
                <Button variant="ghost" icon={<Icon name="redo" />} onClick={() => preview(asShared)}>
                  再看一次
                </Button>
              ) : (
                <Colors
                  value={personalColor ?? show.color}
                  change={(color) => (editable ? setShow({ ...show, color }) : setPersonalColor(color))}
                />
              )}
              <div className={styles.actions}>
                {together ? (
                  <>
                    {host && (
                      <Button
                        variant="primary"
                        disabled={offline || playing}
                        onClick={() => {
                          audio.unlock();
                          socket.current?.emit('start');
                        }}
                      >
                        {finished ? '重新开场' : '开始烟花秀'}
                      </Button>
                    )}
                    <Button variant="ghost" icon={<Icon name="team" />} onClick={() => open('members')}>
                      {room?.members.length || 0} / 8
                    </Button>
                  </>
                ) : playing || finished ? (
                  <>
                    {editable ? (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          reset();
                          open('edit');
                        }}
                      >
                        返回编辑
                      </Button>
                    ) : (
                      <Button variant="ghost" onClick={reset}>
                        自由燃放
                      </Button>
                    )}
                    {editable ? (
                      <Button
                        variant="primary"
                        onClick={() => {
                          reset();
                          open('show');
                        }}
                      >
                        分享祝福
                      </Button>
                    ) : (
                      <Link href="/games/fireworks">我也制作</Link>
                    )}
                  </>
                ) : editable ? (
                  <>
                    <Button
                      variant="ghost"
                      size="lg"
                      icon={<Icon name="team" size="lg" />}
                      onClick={() => open('room')}
                    >
                      一起放
                    </Button>
                    <Button variant="primary" size="lg" icon={<Icon name="heart" />} onClick={() => open('edit')}>
                      制作祝福
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="ghost" icon={<Icon name="redo" />} onClick={() => preview(true)}>
                      再看一次
                    </Button>
                    <Link href="/games/fireworks">我也制作</Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      <Modal open={panel === 'edit'} title="制作祝福" width={450} footer={null} onCancel={() => open(null)}>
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
              <div className={styles.between}>
                静态观赏
                <Switch aria-label="静态观赏" checked={still} onChange={setStill} />
              </div>
              <small>方向键移动落点，按回车燃放。静态模式保留定格画面与祝福文字。</small>
            </>
          )}
          {(panel === 'show' || panel === 'room') && (
            <>
              <p>
                {panel === 'room'
                  ? '邀请好友一起点亮夜空，最多 8 人。由你控制开场，离开 60 秒后本场结束，可用原邀请重新进入。'
                  : '朋友打开链接后可独立观看和重播。继续编辑不会改变已分享的作品。'}
              </p>
              <p className={styles.quote}>{show.text || '自由烟花秀'}</p>
              <small>
                有效期 30 天。持有链接的人可看到祝福及图案轮廓。仅分享节拍，不上传原曲。可在本机分享记录中提前撤销。
              </small>
              <div className={styles.row}>
                <Button disabled={busy} onClick={() => open('edit')}>
                  继续编辑
                </Button>
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={Array.from(show.text).length > 24 || missingGlyph(show.text)}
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
              {!records.length && <p>这里会保留本机创建的有效链接。</p>}
              {records.map((item) => (
                <div key={item.id} className={styles.section}>
                  <div className={styles.between}>
                    <Link href={link(item.id)}>
                      {item.kind === 'room' ? '进入房间' : '查看祝福'} · {new Date(item.expires).toLocaleDateString()}{' '}
                      到期
                    </Link>
                    <Button size="sm" disabled={busy} onClick={() => remove(item)}>
                      撤销
                    </Button>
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
                    <Button size="sm" onClick={() => socket.current?.emit('remove', member)}>
                      移出
                    </Button>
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
