'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import type { EmbeddedGameProps } from '../types';
import { MAP_THEMES, trackPath, trackSvg } from './art';
import {
  buildTrack,
  codeFor,
  decodeLayout,
  driftTier,
  emptyControls,
  freshRace,
  ITEMS,
  MAPS,
  OFF_ROAD,
  PLAYER,
  positionAt,
  RIVALS,
  startCountdown,
  starsFor,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  tick,
  timeLabel,
  type Controls,
  type Item,
  type MapId,
  type Point,
  type Race,
  type Track
} from './race';
import { ToyScene, type CameraMode } from './scene3d';
import styles from './toy-club.module.css';

const mapKey = 'neon:toy-club:map:v2';
const progressKey = 'neon:toy-club:progress:v2';
const springUnlockKey = 'neon:toy-club:spring:v1';
const layoutKey = (id: MapId) => 'neon:toy-club:layout:v2:' + id;
const recordKey = (id: MapId, layout: string) => 'neon:toy-club:best:v2:' + id + ':' + layout;
const bindings: Record<string, keyof Controls> = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
  ShiftLeft: 'nitro',
  ShiftRight: 'nitro',
  KeyN: 'nitro'
};
const PADS = [
  { key: 'nitro', label: '氮气', hint: 'Shift' },
  { key: 'brake', label: '刹车', hint: '↓' },
  { key: 'drift', label: '漂移', hint: '空格' }
] as const;
const PLACE_LABEL = ['', '冠军', '亚军', '季军', '第四名'];

type Progress = { unlocked: number; stars: Partial<Record<MapId, number>> };
function load(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* progress still lives for this session */
  }
}
const readBest = (id: MapId, layout: string) => {
  const value = Number(load(recordKey(id, layout)));
  return Number.isFinite(value) && value > 0 ? value : null;
};
function readProgress(): Progress {
  try {
    const raw = JSON.parse(load(progressKey) || '{}');
    return { unlocked: Math.min(MAPS.length - 1, Math.max(0, Number(raw.unlocked) || 0)), stars: raw.stars && typeof raw.stars === 'object' ? raw.stars : {} };
  } catch {
    return { unlocked: 0, stars: {} };
  }
}

function summary(r: Race) {
  let event = r.eventTime > 0 ? r.event : '';
  let tone = r.eventTone;
  const tier = driftTier(r.drift);
  if (!event && r.phase === 'racing' && r.speed > 35) {
    if (Math.abs(r.lane) > OFF_ROAD) {
      event = '压到路肩 · 减速';
      tone = 'bad';
    } else if (tier) {
      event = tier === 2 ? '橙色火花 · 松开冲刺' : '蓝色火花 · 继续拉住';
      tone = 'info';
    }
  }
  return {
    phase: r.phase,
    lap: Math.min(r.lap, r.laps),
    laps: r.laps,
    time: timeLabel(r.elapsed),
    event,
    tone,
    place: r.place,
    speed: Math.round(r.speed * 0.6),
    nitro: r.nitro,
    nitroOn: r.nitroOn,
    tier,
    count: Math.ceil(r.countdown),
    go: r.phase === 'racing' && r.elapsed < 0.7,
    splits: [...r.lapTimes],
    results: r.results
  };
}

function Stars({ value, size = 'sm' }: { value: number; size?: 'sm' | 'md' }) {
  return (
    <span className={styles.stars} aria-label={value + ' 星'}>
      {[1, 2, 3].map((n) => (
        <span key={n} data-off={n > value || undefined}>
          <Icon name="star-filled" size={size} />
        </span>
      ))}
    </span>
  );
}

export default function ToyClubGame({ paused = false, onStatusChange }: EmbeddedGameProps) {
  const [mapIdx, setMapIdx] = useState(0);
  const [layouts, setLayouts] = useState(() => MAPS.map((m) => m.defaultBuild));
  const [progress, setProgress] = useState<Progress>({ unlocked: 0, stars: {} });
  const [workshop, setWorkshop] = useState(false);
  const [slot, setSlot] = useState(0);
  const [inputCode, setInputCode] = useState('');
  const [message, setMessage] = useState('');
  const [best, setBest] = useState<number | null>(null);
  const [record, setRecord] = useState(false);
  const [earnedSpring, setEarnedSpring] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [webglFailed, setWebglFailed] = useState(false);
  const map = MAPS[mapIdx];
  const layout = layouts[mapIdx];
  const springAvailable = useRef(false);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const board = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const race = useRef(freshRace(MAPS[0]));
  const track = useMemo(() => buildTrack(map, layout), [map, layout]);
  const thumbnails = useMemo(() => MAPS.map((m) => trackSvg(buildTrack(m, m.defaultBuild))), []);
  const [hud, setHud] = useState(() => summary(race.current));
  const heldKeys = useRef(new Set<string>());
  const heldPointers = useRef(new Map<number, keyof Controls>());
  const [pressed, setPressed] = useState<Controls>(emptyControls);
  // Touch steering pad: one finger slides between the left and right halves.
  const steering = useRef<{ id: number; direction: 'left' | 'right' | null } | null>(null);
  // Holding the road (mouse or touch) works as a throttle.
  const throttle = useRef<number | null>(null);
  // Touch devices accelerate automatically once the race is live.
  const autoGas = useRef(false);
  const slotMarkers = useRef<Point[]>([]);
  const controls = useRef(emptyControls());
  const wake = useRef<() => void>(() => {});
  const locked = useRef(paused);
  locked.current = paused;

  const updateInput = useCallback(() => {
    const next = emptyControls();
    heldKeys.current.forEach((key) => {
      if (bindings[key]) next[bindings[key]] = true;
    });
    heldPointers.current.forEach((action) => {
      next[action] = true;
    });
    if (steering.current?.direction) next[steering.current.direction] = true;
    if (throttle.current !== null) next.gas = true;
    controls.current = next;
    setPressed(next);
  }, []);

  const release = useCallback(() => {
    steering.current = null;
    throttle.current = null;
    heldKeys.current.clear();
    heldPointers.current.clear();
    updateInput();
  }, [updateInput]);

  const pause = useCallback(() => {
    const phase = race.current.phase;
    if (phase !== 'racing' && phase !== 'countdown') return;
    race.current.phase = 'paused';
    release();
    setHud(summary(race.current));
    wake.current();
  }, [release]);

  useEffect(() => {
    springAvailable.current = load(springUnlockKey) === '1';
    setEarnedSpring(springAvailable.current);
    const stored = readProgress();
    setProgress(stored);
    const nextLayouts = MAPS.map((m) => {
      const decoded = decodeLayout(load(layoutKey(m.id)) || '');
      return decoded?.layout ?? m.defaultBuild;
    });
    setLayouts(nextLayouts);
    const storedMap = MAPS.findIndex((m) => m.id === load(mapKey));
    const index = storedMap >= 0 && storedMap <= stored.unlocked ? storedMap : 0;
    setMapIdx(index);
    race.current = freshRace(MAPS[index]);
    setHud(summary(race.current));
    setBest(readBest(MAPS[index].id, nextLayouts[index]));
  }, []);

  useEffect(() => {
    const blur = () => pause();
    const visibility = () => {
      if (document.hidden) pause();
    };
    const keyup = (e: KeyboardEvent) => {
      if (heldKeys.current.delete(e.code)) updateInput();
    };
    window.addEventListener('blur', blur);
    window.addEventListener('keyup', keyup);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', blur);
      window.removeEventListener('keyup', keyup);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [pause, updateInput]);

  useEffect(() => {
    if (paused) pause();
  }, [paused, pause]);
  useEffect(() => {
    const status = {
      ready: map.name,
      countdown: '准备发车',
      racing: '第 ' + hud.lap + ' 圈 · 第 ' + hud.place + ' 名',
      paused: '比赛已暂停',
      finished: PLACE_LABEL[hud.place] + '完赛'
    }[hud.phase];
    onStatusChange?.(status);
  }, [onStatusChange, hud.lap, hud.phase, hud.place, map.name]);

  const finishRace = useCallback(
    (r: Race) => {
      const lines: string[] = [];
      if (!springAvailable.current) {
        springAvailable.current = true;
        setEarnedSpring(true);
        save(springUnlockKey, '1');
        lines.push('获得零件「回形针弹射器」，可在改装台安装。');
      }
      const prior = readBest(map.id, layout);
      if (prior === null || r.elapsed < prior) {
        setRecord(true);
        setBest(r.elapsed);
        save(recordKey(map.id, layout), String(r.elapsed));
      }
      const current = progressRef.current;
      const stars = Math.max(current.stars[map.id] ?? 0, starsFor(r.place));
      let unlocked = current.unlocked;
      if (r.place <= 3 && mapIdx === unlocked && unlocked < MAPS.length - 1) {
        unlocked++;
        lines.push('新地图解锁：' + MAPS[unlocked].name + '！');
      }
      const next = { unlocked, stars: { ...current.stars, [map.id]: stars } };
      progressRef.current = next;
      setProgress(next);
      save(progressKey, JSON.stringify(next));
      setNotes(lines);
    },
    [layout, map.id, mapIdx]
  );

  const sceneRef = useRef<ToyScene | null>(null);
  const finishRef = useRef(finishRace);
  finishRef.current = finishRace;
  const trackRef = useRef(track);
  trackRef.current = track;
  const workshopRef = useRef(workshop);
  workshopRef.current = workshop;

  useEffect(() => {
    const canvas = board.current;
    if (!canvas) return;
    let scene: ToyScene;
    try {
      scene = new ToyScene(canvas, RIVALS);
    } catch {
      setWebglFailed(true);
      return;
    }
    sceneRef.current = scene;
    autoGas.current = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    let frame = 0,
      last = 0,
      nextHud = 0;
    let previousRace = race.current;
    let jolts = previousRace.jolts;
    let outline: { track: Track; path: Path2D } | null = null;
    const drawMinimap = (r: Race, t: Track) => {
      const target = mini.current;
      const m = target?.getContext('2d');
      if (!target || !m) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(target.clientWidth * ratio),
        h = Math.round(target.clientHeight * ratio);
      if (!w || !h) return;
      if (target.width !== w || target.height !== h) {
        target.width = w;
        target.height = h;
      }
      if (outline?.track !== t) outline = { track: t, path: trackPath(t) };
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, w, h);
      const scale = Math.min(w / TABLE_WIDTH, h / TABLE_HEIGHT);
      m.translate((w - TABLE_WIDTH * scale) / 2, (h - TABLE_HEIGHT * scale) / 2);
      m.scale(scale, scale);
      m.lineJoin = 'round';
      m.lineWidth = 46;
      m.strokeStyle = 'rgba(255,255,255,0.22)';
      m.stroke(outline.path);
      m.lineWidth = 14;
      m.strokeStyle = 'rgba(255,255,255,0.55)';
      m.stroke(outline.path);
      const dot = (p: Point, color: string, radius: number) => {
        m.beginPath();
        m.arc(p.x, p.y, radius, 0, Math.PI * 2);
        m.fillStyle = color;
        m.fill();
      };
      const start = positionAt(t, 0);
      m.fillStyle = '#fff';
      m.fillRect(start.x - 10, start.y - 30, 20, 60);
      r.rivals.forEach((rv) => dot(positionAt(t, rv.distance, rv.lane), rv.color, 26));
      const me = positionAt(t, r.distance, r.lane);
      dot(me, '#fff', 40);
      dot(me, PLAYER.color, 30);
    };
    const draw = (now: number) => {
      frame = 0;
      const r = race.current;
      const t = trackRef.current;
      if (r !== previousRace) {
        previousRace = r;
        jolts = r.jolts;
      }
      const dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0;
      last = now;
      const live = (r.phase === 'racing' || r.phase === 'countdown') && !locked.current;
      if (live) {
        const held = controls.current;
        const input = autoGas.current && r.phase === 'racing' && !held.brake ? { ...held, gas: true } : held;
        const steps = Math.max(1, Math.ceil(dt * 120));
        for (let i = 0; i < steps; i++) tick(t, r, input, dt / steps);
        if (r.jolts !== jolts) {
          jolts = r.jolts;
          try {
            navigator.vibrate?.(28);
          } catch {
            /* haptics are optional */
          }
        }
        const done = r.phase === 'finished';
        if (done) {
          finishRef.current(r);
          release();
        }
        if (now >= nextHud || done) {
          setHud(summary(r));
          nextHud = now + 90;
        }
      }
      const mode: CameraMode = workshopRef.current || r.phase === 'ready' ? 'overview' : r.phase === 'finished' ? 'orbit' : 'chase';
      scene.setMode(mode);
      scene.update(r, locked.current ? 0 : dt);
      scene.render();
      if (mode === 'chase') drawMinimap(r, t);
      if (workshopRef.current)
        slotMarkers.current = t.slots.map((part) => {
          const p = positionAt(t, part.distance, part.lane);
          return scene.project(p.x, p.y - 40);
        });
      const keepGoing = !locked.current && !document.hidden && (live || scene.settling || r.phase === 'finished');
      if (keepGoing) frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    wake.current = schedule;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      scene.resize(rect.width, rect.height);
      schedule();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      wake.current = () => {};
      sceneRef.current = null;
      scene.dispose();
    };
  }, [release]);

  useEffect(() => {
    sceneRef.current?.setTrack(map, track, workshop, slot);
    wake.current();
  }, [map, track, workshop, slot]);
  function resetRace(index = mapIdx) {
    race.current = freshRace(MAPS[index]);
    setHud(summary(race.current));
    setRecord(false);
    setNotes([]);
  }
  function start(resume = false) {
    if (paused) return;
    release();
    setMessage('');
    setWorkshop(false);
    if (resume) race.current.phase = race.current.countdown > 0 ? 'countdown' : 'racing';
    else {
      resetRace();
      startCountdown(race.current);
      sceneRef.current?.snapBehind(race.current);
    }
    setHud(summary(race.current));
    wake.current();
    board.current?.focus({ preventScroll: true });
  }
  function toMenu() {
    release();
    setWorkshop(false);
    resetRace();
    wake.current();
  }
  function garage() {
    toMenu();
    setWorkshop(true);
    setMessage('');
  }
  function chooseMap(index: number, nextLayout = layouts[index]) {
    release();
    setMapIdx(index);
    setSlot(0);
    setBest(readBest(MAPS[index].id, nextLayout));
    save(mapKey, MAPS[index].id);
    resetRace(index);
    wake.current();
  }
  function applyLayout(next: string, index = mapIdx) {
    const nextLayouts = layouts.map((value, i) => (i === index ? next : value));
    setLayouts(nextLayouts);
    save(layoutKey(MAPS[index].id), next);
    chooseMap(index, next);
  }
  async function copy() {
    const code = codeFor(map, layout);
    try {
      await navigator.clipboard.writeText(code);
      setMessage('赛道码已复制，朋友可以在改装台套用。');
    } catch {
      setMessage('赛道码 ' + code + '，可以手动复制给朋友。');
    }
  }

  const racing = hud.phase === 'racing',
    counting = hud.phase === 'countdown',
    driving = racing || counting,
    waiting = hud.phase === 'paused',
    finished = hud.phase === 'finished';
  const nextMap = mapIdx + 1 < MAPS.length && mapIdx + 1 <= progress.unlocked ? mapIdx + 1 : null;
  const winner = hud.results[0];
  return (
    <section
      className={styles.stage}
      data-workshop={workshop || undefined}
      aria-label="玩具车俱乐部"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) pause();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || paused || workshop) return;
        if ((e.code === 'KeyP' || e.code === 'Escape') && (driving || waiting)) {
          e.preventDefault();
          if (!e.repeat) {
            if (driving) pause();
            else start(true);
          }
          return;
        }
        if (!driving || !bindings[e.code] || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !e.target.hasAttribute('data-drive')) return;
        e.preventDefault();
        if (!heldKeys.current.has(e.code)) {
          heldKeys.current.add(e.code);
          updateInput();
        }
      }}
    >
      <canvas
        ref={board}
        tabIndex={0}
        aria-label="桌面赛道，方向键或 WASD 驾驶，空格漂移，Shift 氮气，P 暂停。"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button !== 0 || paused) return;
          if (workshop) {
            const rect = e.currentTarget.getBoundingClientRect();
            const index = slotMarkers.current.findIndex((p) => Math.hypot(e.clientX - rect.left - p.x, e.clientY - rect.top - p.y) <= 32);
            if (index >= 0) setSlot(index);
          } else if (driving && throttle.current === null) {
            e.currentTarget.setPointerCapture(e.pointerId);
            throttle.current = e.pointerId;
            updateInput();
          }
        }}
        onLostPointerCapture={(e) => {
          if (throttle.current === e.pointerId) {
            throttle.current = null;
            updateInput();
          }
        }}
      />
      {webglFailed && (
        <div className={styles.panel} data-compact="">
          <p>当前设备不支持 3D 渲染（WebGL），暂时无法开始比赛。</p>
        </div>
      )}

      {(driving || waiting) && (
        <div className={styles.hud}>
          <div className={`${styles.glass} ${styles.place}`}>
            <span className={styles.placeNum} data-place={hud.place}>
              {hud.place}
              <small>/4</small>
            </span>
            <span className={styles.stat}>
              <span className={styles.caption}>Lap</span>
              <span className={styles.value}>
                {hud.lap}/{hud.laps}
              </span>
            </span>
            <span className={styles.stat}>
              <span className={styles.caption}>Time</span>
              <span className={styles.value}>{hud.time}</span>
            </span>
          </div>
          <div className={styles.hudRight}>
            <div className={`${styles.glass} ${styles.minimap}`} aria-hidden="true">
              <canvas ref={mini} />
            </div>
            <button type="button" className={`${styles.glass} ${styles.iconBtn}`} aria-label="暂停" onClick={pause}>
              <Icon name="pause" />
            </button>
          </div>
        </div>
      )}

      {counting && hud.count > 0 && (
        <div className={styles.countdown} aria-live="assertive">
          <strong key={hud.count}>{hud.count}</strong>
          {hud.count === 3 && <p className={styles.glass}>倒数到 1 时按住 ↑ 或屏幕，完美起步</p>}
        </div>
      )}
      {racing && hud.go && (
        <div className={styles.countdown} aria-hidden="true">
          <strong data-go="">GO!</strong>
        </div>
      )}
      {racing && hud.event && !hud.go && (
        <span className={styles.toast} data-tone={hud.tone} key={hud.event}>
          {hud.event}
        </span>
      )}

      {driving && (
        <>
          <div className={`${styles.glass} ${styles.dash}`} aria-hidden="true">
            <div className={styles.speed}>
              <span className={styles.speedValue}>{hud.speed}</span>
              <span className={styles.unit}>km/h</span>
              <span className={styles.tier} title="漂移火花">
                <i data-lit={hud.tier >= 1 ? hud.tier : undefined} />
                <i data-lit={hud.tier >= 2 ? 2 : undefined} />
              </span>
            </div>
            <div className={styles.nitroRow}>
              <span>NOS</span>
              <span className={styles.nitroBar}>
                <span className={styles.nitroFill} data-on={hud.nitroOn || undefined} style={{ width: Math.round(hud.nitro * 100) + '%' }} />
              </span>
            </div>
          </div>
          <div
            className={styles.steer}
            role="group"
            aria-label="方向"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (e.button !== 0 || paused || steering.current) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              steering.current = { id: e.pointerId, direction: e.clientX < rect.left + rect.width / 2 ? 'left' : 'right' };
              updateInput();
            }}
            onPointerMove={(e) => {
              const held = steering.current;
              if (held?.id !== e.pointerId) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const direction = e.clientX < rect.left + rect.width / 2 ? 'left' : 'right';
              if (held.direction !== direction) {
                held.direction = direction;
                updateInput();
              }
            }}
            onLostPointerCapture={(e) => {
              if (steering.current?.id === e.pointerId) {
                steering.current = null;
                updateInput();
              }
            }}
          >
            <span data-on={pressed.left || undefined}>
              <Icon name="left" size="lg" />
            </span>
            <span data-on={pressed.right || undefined}>
              <Icon name="right" size="lg" />
            </span>
          </div>
          <div className={styles.pads} role="group" aria-label="遥控器">
            {PADS.map(({ key, label, hint }) => (
              <button
                type="button"
                key={key}
                data-drive=""
                data-kind={key}
                className={styles.pad}
                aria-pressed={pressed[key]}
                disabled={!driving || paused || (key === 'nitro' && hud.nitro <= 0)}
                style={key === 'nitro' ? ({ '--fill': Math.round(hud.nitro * 100) + '%' } as CSSProperties) : undefined}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  heldPointers.current.set(e.pointerId, key);
                  updateInput();
                }}
                onLostPointerCapture={(e) => {
                  if (heldPointers.current.delete(e.pointerId)) updateInput();
                }}
                onPointerCancel={(e) => {
                  if (heldPointers.current.delete(e.pointerId)) updateInput();
                }}
                onPointerUp={(e) => {
                  if (heldPointers.current.delete(e.pointerId)) updateInput();
                }}
                onKeyDown={(e) => {
                  if (e.code !== 'Enter' && e.code !== 'Space') return;
                  e.preventDefault();
                  e.stopPropagation();
                  heldPointers.current.set(-1, key);
                  updateInput();
                }}
                onKeyUp={(e) => {
                  if (e.code !== 'Enter' && e.code !== 'Space') return;
                  e.preventDefault();
                  if (heldPointers.current.delete(-1)) updateInput();
                }}
                onBlur={() => {
                  if (heldPointers.current.delete(-1)) updateInput();
                }}
              >
                {label}
                <small>{hint}</small>
              </button>
            ))}
          </div>
        </>
      )}
      {waiting && (
        <div className={styles.panel} data-compact="">
          <div className={styles.panelHead}>
            <h3 className={styles.title}>比赛暂停</h3>
            <span className={styles.muted}>
              {map.name} · 第 {hud.lap}/{hud.laps} 圈 · 当前第 {hud.place} 名
            </span>
          </div>
          <div className={styles.actions}>
            <Button variant="primary" icon={<Icon name="play-circle-filled" />} onClick={() => start(true)} disabled={paused}>
              继续比赛
            </Button>
            <Button icon={<Icon name="reload" />} onClick={() => start()} disabled={paused}>
              重新开始
            </Button>
            <Button onClick={toMenu}>返回选图</Button>
          </div>
        </div>
      )}

      {finished && (
        <div className={styles.panel} data-compact="" role="status">
          <div className={styles.podium}>
            <span className={styles.bigPlace} data-place={hud.place}>
              {hud.place === 1 ? <Icon name="trophy" size="lg" /> : null}
              {PLACE_LABEL[hud.place]}
            </span>
            <span style={{ display: 'grid' }}>
              <strong className={styles.finishTime}>{hud.time}</strong>
              <span className={styles.muted}>最快单圈 {timeLabel(Math.min(...hud.splits))}</span>
            </span>
            <span style={{ marginLeft: 'auto' }}>
              <Stars value={starsFor(hud.place)} size="md" />
            </span>
          </div>
          <ol className={styles.results}>
            {hud.results.map((row, i) => (
              <li key={row.name} data-player={row.player || undefined}>
                <b>{i + 1}</b>
                <span className={styles.swatch} style={{ background: row.color }} />
                <span>
                  {row.name} <span className={styles.muted}>#{row.number}</span>
                </span>
                <span>{i === 0 ? timeLabel(row.time) : '+' + (row.time - winner.time).toFixed(2) + 's'}</span>
              </li>
            ))}
          </ol>
          {(record || notes.length > 0) && (
            <div className={styles.badges}>
              {record && <span className={styles.badge}>本赛道新纪录</span>}
              {notes.map((note) => (
                <span key={note} className={styles.badge}>
                  {note}
                </span>
              ))}
            </div>
          )}
          <div className={styles.actions}>
            <Button variant="primary" icon={<Icon name="reload" />} onClick={() => start()}>
              再跑一场
            </Button>
            {nextMap !== null && <Button onClick={() => chooseMap(nextMap)}>下一张地图 · {MAPS[nextMap].name}</Button>}
            <Button onClick={garage}>改装赛道</Button>
            <Button onClick={toMenu}>选图</Button>
          </div>
        </div>
      )}

      {workshop && (
        <div className={styles.workshop}>
          <div className={styles.panelHead}>
            <strong>{map.name} · 改装台</strong>
            <span className={styles.muted}>点选赛道上的数字或下方位置，换上不同的桌面零件</span>
          </div>
          <div className={styles.row} role="group" aria-label="改装位置">
            <span className={styles.fieldLabel}>改装位置</span>
            {map.slotNames.map((name, i) => (
              <Button
                key={name}
                size="sm"
                aria-pressed={slot === i}
                variant={slot === i ? 'primary' : 'outline'}
                onClick={() => {
                  setSlot(i);
                  setMessage('');
                }}
              >
                {i + 1} · {name}
              </Button>
            ))}
          </div>
          <div className={styles.parts} role="group" aria-label="桌面零件">
            {(Object.keys(ITEMS) as Item[]).map((item) => {
              const lockedPart = item === 'S' && !earnedSpring;
              return (
                <button
                  type="button"
                  key={item}
                  className={styles.part}
                  aria-pressed={layout[slot] === item}
                  disabled={lockedPart}
                  onClick={() => {
                    applyLayout(layout.slice(0, slot) + item + layout.slice(slot + 1));
                    setMessage('');
                  }}
                >
                  <b>{ITEMS[item].name}</b>
                  <span>{lockedPart ? '首次完赛即可解锁' : ITEMS[item].effect}</span>
                </button>
              );
            })}
          </div>
          <div className={styles.row}>
            <span className={styles.fieldLabel}>{codeFor(map, layout)}</span>
            <Button size="sm" icon={<Icon name="copy" />} onClick={copy}>
              复制赛道码
            </Button>
            <div className={styles.codeGroup}>
              <Input size="sm" aria-label="朋友的赛道码" placeholder="朋友的赛道码" value={inputCode} maxLength={7} onChange={(e) => setInputCode(e.target.value)} />
              <Button
                size="sm"
                disabled={!decodeLayout(inputCode)}
                onClick={() => {
                  const value = decodeLayout(inputCode);
                  if (!value) return;
                  applyLayout(value.layout, value.map);
                  setInputCode('');
                  setMessage('已装好朋友的赛道：' + MAPS[value.map].name + '。');
                }}
              >
                套用赛道码
              </Button>
            </div>
          </div>
          {message && (
            <p className={styles.muted} role="status">
              {message}
            </p>
          )}
          <div className={styles.actions}>
            <Button variant="primary" disabled={paused} onClick={() => start()}>
              开始比赛
            </Button>
            <Button onClick={toMenu}>完成改装</Button>
          </div>
        </div>
      )}

      {hud.phase === 'ready' && !workshop && (
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.title}>玩具车俱乐部</h2>
            <span className={styles.muted}>4 车同场 · 前三名解锁下一张地图</span>
          </div>
          <div className={styles.maps} role="group" aria-label="选择地图">
            {MAPS.map((m, i) => {
              const lockedMap = i > progress.unlocked;
              const bg = MAP_THEMES[m.id];
              return (
                <button
                  type="button"
                  key={m.id}
                  className={styles.mapCard}
                  aria-pressed={i === mapIdx}
                  disabled={lockedMap || paused}
                  style={{ '--map-accent': m.accent, '--map-bg': bg.border } as CSSProperties}
                  onClick={() => chooseMap(i)}
                >
                  <svg className={styles.thumb} viewBox="0 0 1000 580" aria-hidden="true">
                    <path d={thumbnails[i]} fill="none" stroke={bg.edge} strokeWidth={128} strokeLinejoin="round" />
                    <path d={thumbnails[i]} fill="none" stroke={bg.asphalt} strokeWidth={108} strokeLinejoin="round" />
                    <path d={thumbnails[i]} fill="none" stroke={m.accent} strokeWidth={10} strokeDasharray="34 30" strokeLinejoin="round" />
                  </svg>
                  <span className={styles.mapName}>{m.name}</span>
                  <span className={styles.mapMeta}>
                    <span>{m.laps} 圈</span>
                    <Stars value={progress.stars[m.id] ?? 0} />
                  </span>
                  {lockedMap && (
                    <span className={styles.lock}>
                      <Icon name="lock" />
                      {MAPS[i - 1].name}
                      <br />
                      进入前三解锁
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className={styles.muted}>
            {map.subtitle}
            {best !== null && ' · 本赛道最佳 ' + timeLabel(best)}
          </p>
          <div className={styles.tips}>
            <span className={`${styles.tip} ${styles.keys}`}>
              <b>方向键 / WASD</b> 驾驶
            </span>
            <span className={`${styles.tip} ${styles.keys}`}>
              <b>空格</b> 漂移，松开冲刺
            </span>
            <span className={`${styles.tip} ${styles.keys}`}>
              <b>Shift</b> 氮气
            </span>
            <span className={`${styles.tip} ${styles.touchHint}`}>
              <b>左下方向盘</b> 转向，自动油门
            </span>
            <span className={`${styles.tip} ${styles.touchHint}`}>
              <b>转弯时按住漂移</b> 攒火花再松开
            </span>
            <span className={styles.tip}>
              <b>电池</b> 充能氮气
            </span>
          </div>
          <div className={styles.actions}>
            <Button variant="primary" icon={<Icon name="play-circle-filled" />} disabled={paused} onClick={() => start()}>
              开始比赛
            </Button>
            <Button icon={<Icon name="setting" />} onClick={garage}>
              改装赛道
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
