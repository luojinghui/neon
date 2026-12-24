'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { io, type Socket } from 'socket.io-client';
import { TopBar, TopBarBack } from '@/components/topbar';
import { Button, buttonClassName } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { Switch } from '@/components/ui/switch';
import { StepHeader, type SheetSize } from './StepHeader';
import { Sound } from './sound';
import { player, type Wishing } from './player';
import { castShow } from './stage/match';
import { pairedTime } from './stage/score';
import { ShareCode } from './ShareCode';
import { shore } from './landscape';
import { Editor, OutlinePreview, pages, isStep, type Page, type Photo } from './Editor';
import { historyItems, link, publish, read, readPhoto, revoke } from './links';
import { openPhoto } from './backdrop/photo';
import { useBackdrop } from './backdrop/useBackdrop';
import { characters, validGreeting } from '@/lib/fireworksText';
import { useRecording } from './useRecording';
import { useViewing } from './useViewing';
import { useDedication } from './useDedication';
import type { Aim, Phase } from './card/GiftCard';
import type { Card } from './card/model';
import { openPicture } from './card/photo';
import { useCard } from './card/useCard';
import { readDraft, useAutosave, type Parts, type Saved, type Track } from './draft';
import { decodeSong } from './media';
import { initial, clipRange, replyShow, showDuration, sequenceFor, type Segment, type Show, type LinkRecord, type Shot } from './show';
import styles from './fireworks.module.css';

const loadGift = () => import('./card/GiftCard');
const GiftCard = dynamic(loadGift, { ssr: false });
const CardFields = dynamic(() => import('./card/CardEditor').then((mod) => mod.CardFields), { ssr: false });
const CardEditor = dynamic(() => import('./card/CardEditor'), { ssr: false });

type Panel = 'edit' | 'show' | 'invite' | 'options' | 'history' | 'copy' | 'code' | null;
type Received = { show: Show; card: Card };
type State = { members: string[]; host: string; start: number; wished?: number; now: number };
const prompts: Record<Exclude<Wishing, null>, string> = {
  ask: '长按，许个愿',
  hold: '闭上眼睛，想一件事',
  full: '松开手',
  short: '再多按一会儿',
  auto: '风替你许好了'
};
const titles = {
  edit: '创作',
  show: '分享',
  invite: '邀请对方',
  options: '观赏设置',
  history: '分享记录',
  copy: '链接已生成',
  code: '二维码'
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

function Invitation({ id, code }: { id: string; code?: () => void }) {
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
        {code && <Button aria-label="二维码" title="二维码" icon={<Icon name="qrcode" />} onClick={code} />}
      </div>
      <small role="status">{copied}</small>
    </div>
  );
}

function Chapters({ show, time, jump, thumbs }: { thumbs: string[]; show: Show; time: number; jump: (at: number) => void }) {
  const plan = useMemo(() => sequenceFor(show), [show]);
  const bar = useRef<HTMLDivElement>(null);
  const { stage } = plan;
  const active =
    stage && time >= stage.wish - 0.1 && time < (plan.finale?.start ?? plan.duration) ? 'wish' :
    plan.finale && time >= plan.finale.start ? 'end' : plan.slots.findLast((s) => time >= s.start && time < s.end)?.index;
  useEffect(() => {
    const host = bar.current;
    const item = host?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (host && item) host.scrollLeft = item.offsetLeft - (host.clientWidth - item.offsetWidth) / 2;
  }, [active]);
  return (
    <div className={styles.chapters} ref={bar} role="group" aria-label="片段跳转">
      {plan.slots.map((slot) => {
        const item = show.sequence![slot.index];
        return (
          <Button
            key={slot.index}
            size="sm"
            variant="ghost"
            aria-pressed={active === slot.index}
            aria-label={'跳至第 ' + (slot.index + 1) + ' 段'}
            title={typeof item === 'string' ? item : '照片 ' + (item + 1)}
            onClick={() => jump(slot.start)}
          >
            {typeof item === 'string' ? (
              characters(item).slice(0, 2).join('')
            ) : (
              <span className={styles.chapterImage} style={{ backgroundImage: 'url(' + thumbs[item] + ')' }} />
            )}
          </Button>
        );
      })}
      {stage && (
        <Button size="sm" variant="ghost" aria-pressed={active === 'wish'} aria-label="跳至许愿" onClick={() => jump(stage.wish - 0.5)}>
          许愿
        </Button>
      )}
      {plan.finale && (
        <Button
          size="sm"
          variant="ghost"
          aria-pressed={active === 'end'}
          aria-label="跳至收尾"
          onClick={() => jump(plan.finale!.start)}
        >
          收尾
        </Button>
      )}
    </div>
  );
}

export default function Fireworks() {
  const id = useSearchParams().get('invite') || '';
  const router = useRouter();
  // 回赠的底稿只在本页传递，不写进地址；返回上一页仍是收到的那张。
  const [source, setSource] = useState<Received>();
  const reply = (received: Received) => {
    setSource(received);
    router.push('/games/fireworks');
  };
  if (id || source) return <Stage key={id} id={id} source={id ? undefined : source} reply={reply} />;
  return <Composer reply={reply} />;
}
/** 自己的创作：先取回上次的草稿再打开，清空后从初始内容重新开始。 */
function Composer({ reply }: { reply: (received: Received) => void }) {
  const [saved, setSaved] = useState<Saved | null>();
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    readDraft()
      .catch(() => undefined)
      .then((draft) => live && setSaved(draft ?? null));
    return () => {
      live = false;
    };
  }, []);
  if (saved === undefined) return <main className={'dark ' + styles.stage} />;
  return (
    <Stage
      key={round}
      id=""
      saved={saved ?? undefined}
      editNow={round > 0}
      reply={reply}
      restart={() => {
        setSaved(null);
        setRound(round + 1);
      }}
    />
  );
}
type StageProps = {
  id: string;
  source?: Received;
  reply: (received: Received) => void;
  saved?: Saved;
  /** 打开后直接进入编辑。 */
  editNow?: boolean;
  /** 只有自己的创作会存进本机，也只有它能清空。 */
  restart?: () => void;
};
function Stage({ id, source, reply, saved, editNow, restart }: StageProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ReturnType<typeof player> | null>(null);
  const [audio] = useState(() => new Sound());
  const [song, setSong] = useState<AudioBuffer>();
  const [track, setTrack] = useState<Track | undefined>(saved?.song);
  const [photos, setPhotos] = useState<Photo[]>(saved?.photos ?? []);
  const [show, setShow] = useState<Show>(() => (source ? replyShow(source.show) : (saved?.show ?? initial)));
  const duration = showDuration(show);
  const [page, changePage] = useState<Page>('card');
  const [sheet, setSheet] = useState<SheetSize>('normal');
  const primary = isStep(page);
  const cardSettings = page === 'design' || page === 'details';
  const thumbs = useMemo(() => photos.filter((p) => p.points).map((p) => p.preview), [photos]);
  const [panel, setPanel] = useState<Panel>(null);
  const [time, setTime] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [picked, setSoft] = useState(saved?.settings.soft);
  const [reduced, setReduced] = useState(false);
  // 新编排按作品保存的亮度播放，观看者可以自己调低；系统要求减少动态时始终柔和。
  const soft = show.version === 2 ? reduced || (picked ?? show.light === 'soft') : (picked ?? true);
  const [wish, setWish] = useState<Wishing>(null);
  const [kept, setKept] = useState(false);
  const spark = useRef<HTMLSpanElement>(null);
  const [fx, setFx] = useState(saved?.settings.fx ?? true),
    [music, setMusic] = useState(saved?.settings.music ?? true);
  const [gift, setGift] = useState<Phase>();
  const [silenced, setMuted] = useState<boolean>();
  const muted = silenced ?? (!id && time === null && !gift);
  const recording = useRecording(canvas, engine, audio, time, duration);
  const hasVoice = !!show.voice && !!show.text.trim();
  const soundOn = !muted && (fx || music || hasVoice);
  const [cursor, setCursor] = useState<[number, number]>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const { confirm } = useConfirm();
  const [records, setRecords] = useState<LinkRecord[]>([]);
  const [record, setRecord] = useState<LinkRecord>();
  const [cover, setCover] = useState(!!id);
  const [linkKind, setKind] = useState<LinkRecord['kind']>();
  // 对方不在也能自己看：同一条链接按单人播放，不再连接房间。
  const [solo, setSolo] = useState(false);
  const [canSolo, setCanSolo] = useState(false);
  const kind = solo ? 'show' : linkKind;
  const [failure, setFailure] = useState('');
  const [room, setRoom] = useState<State>();
  const [offline, setOffline] = useState(false);
  const [asShared, setAsShared] = useState(false);
  const draft = useCard(show.theme, source?.card, saved && { ...saved.card, picture: saved.picture });
  const { setPicture } = draft;
  const [received, setReceived] = useState<Card>();
  const resume = useRef(0);
  const trialShared = useRef(true);
  const card = received ?? draft.card;
  // 烟花按卡片换上主角花型、名字和配色。双人的房主不看卡片，但两边的时间线必须一致。
  const [sealed, setSealed] = useState<Card>();
  const cast = id ? sealed : card;
  const staging = useCallback((model: Show) => castShow(model, cast), [cast]);
  const staged = useMemo(() => staging(show), [staging, show]);
  const wishAt = useMemo(() => sequenceFor(staged).stage?.wish, [staged]);
  const alive = show.version === 2;
  const caption = useDedication(staged, time, audio, !muted && !paused && !recording.capturing && !recording.result);
  const backdrop = useBackdrop(engine, canvas, show.backdrop, setShow, alive, saved && { ...saved.backdrop, photo: saved.scenery });
  const { apply: paintBackdrop, setPhoto: setBackdropPhoto } = backdrop;
  const parts = useMemo<Parts>(
    () => ({
      state: {
        show,
        card: draft.memory,
        backdrop: { picked: backdrop.picked, tones: backdrop.tones, framing: backdrop.framing },
        settings: { fx, music, soft: picked }
      },
      photos,
      song: track,
      picture: draft.picture?.blob,
      scenery: backdrop.photo?.blob
    }),
    [show, draft.memory, backdrop.picked, backdrop.tones, backdrop.framing, fx, music, picked, photos, track, draft.picture, backdrop.photo]
  );
  const autosave = useAutosave(parts, !!restart && !draft.restoring);
  const recorded = saved?.song?.file;
  useEffect(() => {
    if (!recorded) return;
    let live = true;
    // 离线上下文不需要用户手势就能解码。
    decodeSong(new OfflineAudioContext(1, 1, 44100), recorded).then(
      (buffer) => live && setSong((now) => now ?? buffer),
      () => {
        if (!live) return;
        setTrack(undefined);
        setShow((now) => ({ ...now, beats: [] }));
      }
    );
    return () => {
      live = false;
    };
  }, [recorded]);
  const socket = useRef<Socket | null>(null);
  const last = useRef(0);
  const host = !!room?.host && room.host === socket.current?.id;
  const together = kind === 'room' && !cover;
  const relay = useRef(false);
  const playing = time !== null && time < duration;
  const finished = time === duration;
  const editable = !id;
  const paired = !offline && !!room?.host && room.members.length === 2;
  const editing = panel === 'edit';
  // 挑选背景时可以直接拖动上方的画面：照片用来取景，其他场景环视。
  const framing = editing && page === 'scene';
  // 礼物和卡片盖住夜空的阶段；编辑面板里的小预览不算。
  const wrapped = !!gift && gift !== 'gone' && !editing;
  const viewing = !cover && (editable ? time !== null : kind === 'show' || (together && playing));
  const home = editable && time === null;
  const playbackSong = asShared || !editable ? undefined : song;
  const [focusWithin, setFocusWithin] = useState(false);
  const viewer = useViewing(playing && !paused && !focusWithin && !recording.capturing && !recording.result && !panel);
  const controls = viewer.visible || finished;
  const { reveal } = viewer;
  const [shifted, setShifted] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const invite = records.find((x) => x.id === id);

  function settle() {
    if (!framing) return;
    engine.current?.center();
    setShifted(false);
  }
  function open(next: Panel) {
    setError('');
    settle();
    if (next === 'history') setRecords(historyItems());
    if (next === 'edit') placeGift(page);
    else if (editing) setGift(undefined);
    setPanel(next);
  }
  useEffect(() => {
    const instance = player(canvas.current!, audio, (value) => {
      setTime(value);
      if (value === null) reveal();
    }, {
      wish: setWish,
      send: () => {
        if (!relay.current || !socket.current?.connected) return false;
        socket.current.emit('wish');
        return true;
      }
    });
    engine.current = instance;
    const localRecords = historyItems();
    setRecords(localRecords);
    let cancelled = false;
    if (id)
      read(id)
        .then(async (entry) => {
          // The host already chose to enter from the creation or history panel.
          const host = entry.kind === 'room' && localRecords.some((item) => item.id === id);
          // 卡片代码加载失败时退回原有封面，烟花仍可观看。
          // 背景照片取不到时显示湖畔，烟花照常。
          const scenery = async () => {
            const photo =
              entry.show.backdrop?.scene === 'photo' ? await readPhoto(id).then(openPhoto).catch(() => undefined) : undefined;
            if (!cancelled) await paintBackdrop(entry.show.backdrop, photo, entry.show.version === 2);
            return photo;
          };
          // 画窗照片取不到时，窗里仍是远处的夜空。
          const picture = !host && entry.card?.photo ? readPhoto(id, '/card').then(openPicture).catch(() => undefined) : undefined;
          const [ready, photo, framed] = await Promise.all([
            !host && entry.card && loadGift().catch(() => null),
            scenery(),
            picture
          ]);
          if (cancelled) {
            if (framed) URL.revokeObjectURL(framed.url);
            return;
          }
          if (host) setCover(false);
          if (ready) {
            setReceived(entry.card);
            setPicture(framed);
            setGift('sealed');
          }
          setSealed(entry.card);
          setKind(entry.kind);
          setBackdropPhoto(photo);
          setShow(entry.show);
        })
        .catch((e) => {
          if (!cancelled) setFailure(e.message);
        });
    else if (source || editNow) {
      // 回赠和清空之后直接从写卡片开始。
      setPanel('edit');
      setGift('card');
    }
    return () => {
      cancelled = true;
      instance.dispose();
    };
  }, [id, source, editNow, audio, reveal, paintBackdrop, setBackdropPhoto, setPicture]);

  const still = useCallback(
    (model: Show, offset: number | null) => {
      engine.current?.set(staging(model), soft);
      engine.current?.still(offset);
    },
    [soft, staging]
  );
  const fit = useCallback((height: number) => {
    canvas.current?.style.setProperty('--sheet-height', height + 'px');
  }, []);
  // 拆开之后画窗里要有远景烟花，封面和未拆的礼物后面不必渲染。
  const gifted = !!gift;
  const asleep = gift ? gift === 'sealed' : cover;
  useEffect(() => {
    if (editing) {
      engine.current?.center();
      setShifted(false);
      return;
    }
    engine.current?.still(null);
    engine.current?.set(asleep && !gifted ? initial : staged, soft, asleep);
  }, [staged, asleep, gifted, soft, editing]);
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => setReduced(query.matches);
    change();
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (finished) reveal();
  }, [finished, reveal]);
  // 放完之后窗收回卡片：还是同一张卡，窗里的画面停在看完的样子。
  const putAway = alive && finished && gift === 'gone' && !recording.capturing && !recording.result && !panel && !failure;
  useEffect(() => {
    if (!putAway) return;
    engine.current?.center();
    setShifted(false);
    setKept(true);
    setGift('closing');
  }, [putAway]);
  const aimAt = useCallback<Aim>(() => {
    const focus = engine.current?.focus();
    return focus && (kept ? focus : { ...focus, ...focus.before });
  }, [kept]);
  useEffect(() => {
    relay.current = together;
  }, [together]);
  useEffect(() => {
    engine.current?.ambience(home && !panel && !gifted && !muted && fx);
  }, [home, panel, gifted, muted, fx]);
  useEffect(() => {
    audio.settings(!muted && fx, !muted && music);
  }, [audio, muted, fx, music]);

  useEffect(() => {
    if (!together) return;
    const client = io('/fireworks', { path: '/im', auth: { id, key: invite?.key }, forceNew: true });
    socket.current = client;
    let offset = 0,
      started = 0,
      wished = 0;
    client.on('state', (state: State) => {
      offset = Date.now() - state.now;
      setOffline(false);
      setRoom(state);
      if (state.start && state.start !== started) {
        started = state.start;
        wished = state.wished ?? 0;
        const elapsed = pairedTime(state.now, started, wishAt, wished);
        setKept(false);
        if (elapsed < duration) engine.current?.play(elapsed);
        else setTime(duration);
        setPanel(null);
        // 正在重看卡片时开场，直接回到夜空。
        setGift((now) => now && (now === 'gone' ? now : 'leaving'));
      } else if (state.start && state.wished && state.wished !== wished) {
        // 两个人谁先松手都算，服务端只认第一次。
        wished = state.wished;
        engine.current?.grant(pairedTime(state.now, started, wishAt, wished));
      }
    });
    client.on('shot', (s: Shot) => engine.current?.fire(s, Math.max(0, (Date.now() - offset - s.at) / 1000)));
    client.on('disconnect', () => {
      started = 0;
      setOffline(true);
      engine.current?.stop();
    });
    client.on('connect_error', () => setOffline(true));
    client.on('ended', (reason: string, alone?: boolean) => {
      engine.current?.stop();
      setFailure(reason);
      setCanSolo(!!alone);
      setPanel(null);
      setCover(true);
    });
    return () => {
      client.removeAllListeners();
      client.disconnect();
      socket.current = null;
    };
  }, [id, together, invite?.key, duration, wishAt]);

  function preview(shared = false, segment?: Segment, draftShow = show, lead = 0) {
    const model = staging(draftShow);
    const range = segment === undefined ? undefined : clipRange(model, segment);
    if (kind === 'show') {
      setFocusWithin(false);
      // 带卡片的链接在拆封时已请求过，推近途中再改变尺寸会跳位。
      if (!gift) viewer.enter();
      canvas.current?.focus({ preventScroll: true });
    }
    audio.unlock();
    reveal();
    setAsShared(shared);
    open(null);
    setPaused(false);
    engine.current?.set(model, soft);
    setKept(false);
    engine.current?.play(
      range?.start ?? -lead,
      shared ? undefined : song,
      range && {
        end: range.end,
        done: () => {
          setPaused(false);
          open('edit');
        }
      }
    );
  }
  function unwrap() {
    if (kind === 'show') viewer.enter();
    const context = audio.unlock();
    return muted || !fx ? undefined : context;
  }
  // 火星从按钮飞到地平线，第一朵烟花的升空轨迹接着它往上走，炸开时窗正好推到全屏。
  function kindle(button?: HTMLElement) {
    const dot = spark.current, sky = canvas.current;
    if (!button || !dot || !sky || reduced) return;
    const from = button.getBoundingClientRect(), all = sky.parentElement!.getBoundingClientRect();
    const at = (x: number, y: number, size: number) => `translate(${x - all.left}px, ${y - all.top}px) scale(${size})`;
    const x = from.x + from.width / 2, y = from.y + from.height / 2, end = [all.left + sky.offsetWidth / 2, all.top + sky.offsetHeight * shore] as const;
    dot.animate(
      [
        { opacity: 1, transform: at(x, y, 0.5) },
        { opacity: 1, transform: at(x, y, 2.2), offset: 0.35, easing: 'cubic-bezier(.6, 0, .9, .6)' },
        { opacity: 1, transform: at(...end, 0.8), offset: 0.96 },
        { opacity: 0, transform: at(...end, 0.5) }
      ],
      { duration: 750 }
    );
  }
  function watch(button?: HTMLElement) {
    setGift('leaving');
    if (kind === 'room') audio.unlock();
    else {
      const from = kept ? 0 : resume.current;
      preview(editable ? trialShared.current : true, undefined, show, alive && !from ? 0.75 : 0);
      if (from) engine.current?.seek(from);
      else if (alive) kindle(button);
    }
    setCover(false);
  }
  function watchAlone() {
    setSolo(true);
    setFailure('');
    setCover(false);
    setGift((now) => now && 'gone');
    viewer.enter();
    preview(true);
  }
  function clearAll() {
    confirm({
      title: '全部清空？',
      content: '卡片、文字、照片、音乐和设置都会恢复成最初的样子，无法找回。已生成的链接不受影响。',
      okText: '确认清空',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        await autosave.clear();
        restart!();
      }
    });
  }
  function sendBack() {
    if (viewer.fullscreen) viewer.exit();
    reply({ show, card: received! });
  }
  function seeCard() {
    setKept(false);
    resume.current = playing ? Math.max(0, time) : 0;
    engine.current?.stop();
    engine.current?.center();
    setShifted(false);
    setPaused(false);
    setGift('closing');
  }
  function placeGift(next: Page) {
    setKept(false);
    const face = next === 'card' || next === 'details';
    setGift(face ? 'card' : next === 'design' ? 'sealed' : undefined);
  }
  function trial(shared: boolean) {
    trialShared.current = shared;
    resume.current = 0;
    open(null);
    setKept(false);
    setGift('sealed');
  }
  function turn(next: Page) {
    settle();
    if (sheet === 'compact') setSheet('normal');
    changePage(next);
    placeGift(next);
  }
  function cancelEdit() {
    if (primary) {
      setSheet('normal');
      open(null);
    } else turn(cardSettings ? 'card' : 'main');
  }
  function fire(x: number, y: number) {
    if (!engine.current || cover || wrapped || paused || offline || panel || Date.now() - last.current < 175) return;
    audio.unlock();
    last.current = Date.now();
    const [wx, wy] = engine.current.toWorld(x, y);
    const point = { x: wx, y: wy, color: show.color };
    if (together) socket.current?.volatile.emit('shot', point);
    else engine.current?.fire({ ...point, at: 0, seed: Math.random() });
  }
  async function create() {
    setBusy(true);
    try {
      const item = await publish(
        'room',
        show,
        draft.snapshot(),
        {
          backdrop: show.backdrop?.scene === 'photo' ? backdrop.photo?.blob : undefined,
          card: draft.picture?.blob
        }
      );
      setRecords(historyItems());
      setRecord(item);
      open('copy');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const [codeFrom, setCodeFrom] = useState<Panel>(null);
  function showCode(item: LinkRecord, from: Panel) {
    setRecord(item);
    setCodeFrom(from);
    open('code');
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
    setKept(false);
    setGift(undefined);
    reveal();
  }
  function shareNow() {
    reset();
    open('show');
  }
  const again = { label: kind === 'room' ? '一起看' : kept ? '再看一次' : '看烟花', run: watch };
  // 收到的卡片看完以后先请对方回赠，自己完整预览过的作品接着去分享。
  const onward = !kept || invite ? undefined : received ? { label: '回赠一张', run: sendBack } : editable ? { label: '去分享', run: shareNow } : undefined;
  const cardActions = onward ? { action: onward, second: again } : { action: again };
  const mute = (
    <Button
      aria-label={soundOn ? '静音' : '开启声音'}
      title={soundOn ? '静音' : '开启声音'}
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
      key="settings"
      title="观赏设置"
      aria-label="观赏设置"
      icon={<Icon name="setting" />}
      onClick={() => open('options')}
    />
  );
  const center = shifted && (
    <Button
      key="center"
      title="视角回正"
      aria-label="视角回正"
      icon={<Icon name="aim" />}
      onClick={() => {
        engine.current?.center();
        setShifted(false);
      }}
    />
  );
  const back = (
    <TopBarBack
      label="编辑"
      onBack={() => {
        reset();
        open('edit');
      }}
    />
  );
  const seeAgain = gift === 'gone' && (
    <Button key="card" title="看卡片" aria-label="看卡片" icon={<Icon name="gift" />} onClick={seeCard} />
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
  const clear = (
    <Button
      key="clear"
      aria-label="清屏"
      title="清屏"
      icon={<Icon name="expand" />}
      onClick={() => {
        canvas.current?.focus({ preventScroll: true });
        viewer.toggle();
      }}
    />
  );
  const fullscreen = (
    <Button
      title={viewer.fullscreen ? '退出全屏' : '全屏'}
      aria-label={viewer.fullscreen ? '退出全屏' : '全屏'}
      icon={<Icon name={viewer.fullscreen ? 'fullscreen-exit' : 'fullscreen'} />}
      onClick={viewer.fullscreen ? viewer.exit : viewer.enter}
    />
  );
  const timeline = (
    <div
      className={styles.dock}
      onFocus={(e) => setFocusWithin(e.target.matches(':focus-visible'))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
      }}
      onPointerDown={reveal}
    >
      {!together &&
        (finished ? (
          <Button variant="ghost" aria-label="再看一次" icon={<Icon name="redo" />} onClick={() => preview(asShared)} />
        ) : (
          pause
        ))}
      <input
        type="range"
        aria-label="播放进度"
        min={0}
        max={duration}
        step={0.1}
        value={Math.max(0, time ?? 0)}
        disabled={together}
        onChange={(e) => {
          reveal();
          engine.current?.seek(e.currentTarget.valueAsNumber, playbackSong);
        }}
      />
      <time>{seconds(Math.max(0, time ?? 0))}</time>
      <Button
        variant="ghost"
        title={together ? '录制当前画面' : '从头录制'}
        icon={<Icon name="video-camera" />}
        onClick={() => void recording.start(together, !muted && (fx || music), playbackSong)}
      >
        录制
      </Button>
      {editable && (
        <Button
          variant="ghost"
          aria-label="分享"
          icon={<Icon name="share" size="lg" />}
          onClick={shareNow}
        />
      )}
    </div>
  );
  return (
    <main className={'dark ' + styles.stage}>
      <canvas
        ref={canvas}
        className={styles.sky}
        data-editing={editing || undefined}
        tabIndex={cover || wrapped || recording.capturing ? -1 : 0}
        aria-label={
          wish ? '烟花夜空，按住空格或长按屏幕许愿，松开后继续' : viewing || !controls ? '烟花夜空，轻点或按回车显示控制栏，拖动环视' : '烟花夜空，方向键移动，回车燃放，拖动环视'
        }
        data-wishing={wish ? '' : undefined}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || cover || wrapped || (panel && !framing) || recording.capturing) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (wish) {
            audio.unlock();
            engine.current?.press();
            return;
          }
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          setCursor(undefined);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (!d.moved && Math.hypot(dx, dy) < 6) return;
          d.moved = true;
          d.x = e.clientX;
          d.y = e.clientY;
          if (framing && show.backdrop?.scene === 'photo') return backdrop.drag(dx, dy);
          setShifted(true);
          engine.current?.pan(dx / e.currentTarget.clientWidth, dy / e.currentTarget.clientHeight);
        }}
        onLostPointerCapture={(e) => {
          engine.current?.release();
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onContextMenu={(e) => wish && e.preventDefault()}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') engine.current?.release();
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || e.pointerId !== d.id) return;
          drag.current = null;
          if (framing || d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 6) return;
          if (!controls || (viewing && !finished)) {
            viewer.toggle();
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          fire((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        }}
        onBlur={() => {
          setCursor(undefined);
          engine.current?.release();
        }}
        onKeyDown={(e) => {
          if (recording.capturing) return;
          if (wish && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            if (!e.repeat) engine.current?.press();
            return;
          }
          if (e.key === 'Escape' && !controls) {
            reveal();
            return;
          }
          if (!controls || (viewing && !finished)) {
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
      {gift && !failure && (
        <GiftCard
          card={card}
          picture={draft.picture?.url}
          aim={editing ? (photo) => draft.edit({ photo }) : undefined}
          phase={gift}
          change={setGift}
          sky={canvas}
          open={unwrap}
          aimAt={alive ? aimAt : undefined}
          kept={kept}
          {...(wrapped && cardActions)}
        />
      )}
      {wrapped && !failure && (
        <div className={styles.corners}>
          {editable && back}
          {mute}
        </div>
      )}
      <span ref={spark} className={styles.spark} aria-hidden />
      {wish && !wrapped && !panel && (
        <p className={styles.wish} role="status">
          {prompts[wish]}
        </p>
      )}
      {cursor && (
        <span className={styles.target} style={{ left: cursor[0] * 100 + '%', top: cursor[1] * 100 + '%' }}>
          <Icon name="aim" size="lg" />
        </span>
      )}
      {!cover && !wrapped && !editing && controls && !recording.capturing && !recording.result && (home || viewing) && (
        <div
          onPointerDown={reveal}
          onFocus={(e) => setFocusWithin(e.target.matches(':focus-visible'))}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
          }}
        >
          <TopBar
            middle="烟花"
            backHref="/games?from=fireworks"
            backLabel="星游"
            leading={home ? undefined : editable ? back : fullscreen}
            primaryAction={mute}
            inlineIcons
            right={[
              // 双人播放由房主控制进度，中途离开会丢掉这一场，等候时再看。
              !together && seeAgain,
              !finished && clear,
              home ? settings : center,
              editable && !home && (
                <Button key="exit" aria-label="退出预览" title="退出预览" icon={<Icon name="close" />} onClick={reset} />
              )
            ]}
          />
        </div>
      )}
      {recording.capturing && (
        <div className={styles.capture}>
          <Button data-pill="" aria-label="结束录制" onClick={recording.stop}>
            <span className={styles.stopMark} aria-hidden />
            <time>{seconds(Math.max(0, time ?? 0))}</time>
          </Button>
        </div>
      )}
      {recording.error && !recording.result && (
        <div className={styles.notice} role="alert">
          {recording.error}
        </div>
      )}
      {wrapped && !failure ? null : cover ? (
        <div className={styles.invitation}>
          {failure ? (
            <div className={styles.card}>
              <p role="alert">{failure}</p>
              <div className={styles.row}>
                <Button onClick={() => location.reload()}>重试</Button>
                {canSolo && (
                  <Button variant="primary" onClick={watchAlone}>
                    先自己看
                  </Button>
                )}
              </div>
            </div>
          ) : !kind ? (
            <p role="status">准备中…</p>
          ) : (
            <div className={styles.card}>
              <h1 className="text-heading font-medium">{kind === 'show' ? '为你，放一场烟花' : '一起看烟花'}</h1>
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
          {together && time !== null && time < 0 && <div className={styles.count}>{Math.ceil(-time)}</div>}
          <div className={styles.bottom} hidden={recording.capturing || !!recording.result}>
            {caption && <p className={styles.hint}>{caption}</p>}
            {received && !invite && finished && gift === 'gone' && (
              <div className={styles.create}>
                <Button
                  data-pill=""
                  size="lg"
                  variant="primary"
                  icon={<Icon name="gift" />}
                  onClick={sendBack}
                >
                  回赠一张
                </Button>
              </div>
            )}
            {home && controls && !panel && (
              <div className={styles.create}>
                <Button data-pill="" size="lg" variant="primary" icon={<Icon name="edit" />} onClick={() => open('edit')}>
                  创作
                </Button>
              </div>
            )}
            {viewing && (
              <div className={styles.timeline} hidden={!controls}>
                {editable && show.sequence && (alive || show.sequence.length > 0 || show.ending !== 'none') && (
                  <Chapters
                    show={staged}
                    thumbs={thumbs}
                    time={time ?? 0}
                    jump={(at) => {
                      reveal();
                      engine.current?.play(at, playbackSong);
                      setPaused(false);
                    }}
                  />
                )}
                {timeline}
              </div>
            )}
            {together && !playing && (
              <>
                <p role="status" className={styles.hint}>
                  {pairStatus()}
                </p>
                <div className={styles.dock}>
                  <Link href="/games/fireworks" replace className={buttonClassName({ variant: 'ghost' })}>
                    离开
                  </Link>
                  {host && (
                    <>
                      <Button
                        variant="ghost"
                        aria-label="邀请"
                        title="邀请"
                        icon={<Icon name="share" />}
                        onClick={() => open('invite')}
                      />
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
                  {!invite && !finished && (
                    <Button variant="primary" onClick={watchAlone}>
                      先自己看
                    </Button>
                  )}
                  {seeAgain}
                  {mute}
                  {viewer.fullscreen && (
                    <Button variant="ghost" aria-label="退出全屏" icon={<Icon name="fullscreen-exit" />} onClick={viewer.exit} />
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}
      <Modal
        open={!!recording.result}
        aria-label="录制完成"
        width={420}
        draggable={false}
        footer={null}
        onCancel={recording.close}
        destroyOnHidden
      >
        {recording.result && (
          <div className={styles.stack}>
            <video src={recording.result.url} className={styles.movie} controls playsInline preload="metadata" />
            <div className={styles.exportActions}>
              <Button block data-pill="" size="lg" variant="primary" icon={<Icon name="download" />} onClick={recording.save}>
                保存
              </Button>
              {recording.canShare && (
                <Button
                  block
                  data-pill=""
                  size="lg"
                  icon={<Icon name="share" />}
                  loading={recording.sharing}
                  onClick={recording.share}
                >
                  系统分享
                </Button>
              )}
            </div>
            {recording.error && <p role="alert">{recording.error}</p>}
          </div>
        )}
      </Modal>
      <Modal
        draggable={false}
        styles={{
          wrapper: { overflow: 'clip', overscrollBehavior: 'none' },
          header: { touchAction: 'none' },
          body: { overflowX: 'hidden', overscrollBehavior: 'none' }
        }}
        swipeToClose={!primary}
        rootClassName={styles.composerRoot + (gift || framing ? ' ' + styles.seeThrough : '')}
        className={styles.editor}
        data-sheet={primary ? sheet : undefined}
        data-card-settings={cardSettings ? sheet : undefined}
        open={editing}
        aria-label={pages[page]}
        title={
          primary ? (
            <StepHeader page={page} turn={turn} size={sheet} resize={setSheet} close={cancelEdit} />
          ) : (
            <span className={styles.editorTitle}>
              {pages[page]}
              {cardSettings && (
                <Button variant="ghost" icon={<Icon name="gift" />} onClick={() => trial(true)}>
                  试拆
                </Button>
              )}
            </span>
          )
        }
        width={416}
        footer={null}
        onCancel={cancelEdit}
      >
        <Editor
          show={show}
          page={page}
          changePage={turn}
          reply={!!source}
          trial={trial}
          cardEditor={
            page === 'card' ? (
              <CardFields draft={draft} open={turn} clear={restart && clearAll} />
            ) : (
              <CardEditor draft={draft} words={page === 'details'} show={setGift} done={() => turn('card')} />
            )
          }
          backdrop={backdrop}
          active={editing}
          photos={photos}
          setPhotos={setPhotos}
          unsaved={autosave.failed}
          still={still}
          staging={staging}
          fit={fit}
          update={setShow}
          audio={audio}
          song={song}
          track={track}
          setSong={(buffer, next) => {
            setSong(buffer);
            setTrack(next);
          }}
          settings={{
            fx,
            music,
            soft,
            setSoft,
            follow: () => setSoft(undefined),
            setFx: (v) => {
              audio.unlock();
              setMuted(false);
              setFx(v);
            },
            setMusic: (v) => {
              audio.unlock();
              setMuted(false);
              setMusic(v);
            }
          }}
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
          if (!busy) open(panel === 'code' ? codeFrom : null);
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
                <Switch aria-label="减少闪烁" checked={soft} disabled={alive && reduced} onChange={setSoft} />
              </div>
              {shifted && <div className={styles.between}>视角回正{center}</div>}
              <div className={styles.between}>
                <Button variant="ghost" icon={<Icon name="history" />} onClick={() => open('history')}>
                  分享记录
                </Button>
                {fullscreen}
              </div>
            </>
          )}
          {panel === 'show' && (
            <>
              <p className={styles.quote}>
                {show.sequence?.filter((item) => typeof item === 'string').join(' · ') || show.text || '自由烟花秀'}
              </p>
              {show.outlines.length > 0 && (
                <div className={styles.gallery}>
                  {(show.sequence?.filter((item) => typeof item === 'number') ?? show.outlines.map((_, i) => i)).map(
                    (photo, i) => (
                      <div key={i} className="w-24 min-w-0">
                        <OutlinePreview points={show.outlines[photo]} color={show.color} label={'分享轮廓 ' + (i + 1)} />
                      </div>
                    )
                  )}
                </div>
              )}
              <small>
                对方先拆卡片，再等你一起看，也可以先自己看。链接 30 天内有效。
                {show.outlines.length > 0 && '仅分享粒子，人物仍可被认出。'}
                {song && '音乐只分享节拍。'}
                {(show.backdrop?.scene === 'photo' || draft.picture) && '照片会随链接上传，持有链接的人可以看到。'}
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
                  onClick={() => create()}
                >
                  生成链接
                </Button>
              </div>
            </>
          )}
          {panel === 'copy' && record && (
            <>
              <p>
                {record.kind === 'room' ? '双人邀请' : '专属祝福'} · {new Date(record.expires).toLocaleDateString()} 到期
              </p>
              <Invitation id={record.id} />
              <Button variant={record.kind === 'room' ? undefined : 'primary'} icon={<Icon name="qrcode" />} onClick={() => showCode(record, 'copy')}>
                二维码
              </Button>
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
                      {item.kind === 'room' ? '双人同看' : '查看祝福'} · {new Date(item.expires).toLocaleDateString()} 到期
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
                  <Invitation id={item.id} code={() => showCode(item, 'history')} />
                </div>
              ))}
            </>
          )}
          {panel === 'invite' && <Invitation id={id} code={invite && (() => showCode(invite, 'invite'))} />}
          {panel === 'code' && record && <ShareCode record={record} />}
          {error && <p role="alert">{error}</p>}
        </div>
      </Modal>
    </main>
  );
}
