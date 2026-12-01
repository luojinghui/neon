'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { EmbeddedGameProps } from '../types';
import { drawRace, paintTable } from './art';
import {
  buildTrack,
  codeFor,
  decodeLayout,
  DEFAULT_BUILD,
  emptyControls,
  freshRace,
  ITEMS,
  LAPS,
  positionAt,
  SLOT_NAMES,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  tick,
  timeLabel,
  type Controls,
  type Item,
  type Point,
  type Race
} from './race';
import styles from './toy-club.module.css';

const savedLayout = 'neon:toy-club:layout:v1';
const springUnlockKey = 'neon:toy-club:spring:v1';
const recordKey = (layout: string) => 'neon:toy-club:best:v1:' + layout;
const bindings: Record<string, keyof Controls> = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift'
};
const pads: { key: keyof Controls; label: string }[] = [
  { key: 'left', label: '向左' },
  { key: 'right', label: '向右' },
  { key: 'brake', label: '刹车' },
  { key: 'drift', label: '漂移' },
  { key: 'gas', label: '油门' }
];
const readBest = (layout: string) => {
  try {
    const value = Number(localStorage.getItem(recordKey(layout)));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
};

function summary(r: Race) {
  let event = r.eventTime > 0 ? r.event : '';
  if (!event && r.speed > 35) {
    if (Math.abs(r.lane) > 27) event = '擦边减速';
    else if (r.drift >= 0.42) event = '松开漂移即可冲刺';
  }
  return { phase: r.phase, lap: r.lap, time: timeLabel(r.elapsed), event, leading: r.distance >= r.rival, splits: [...r.lapTimes], won: r.won };
}

export default function ToyClubGame({ paused = false, onStatusChange }: EmbeddedGameProps) {
  const [layout, setLayout] = useState(DEFAULT_BUILD);
  const [workshop, setWorkshop] = useState(false);
  const [slot, setSlot] = useState(0);
  const [inputCode, setInputCode] = useState('');
  const [message, setMessage] = useState('');
  const [best, setBest] = useState<number | null>(null);
  const [record, setRecord] = useState(false);
  const [earnedSpring, setEarnedSpring] = useState(false);
  const [reward, setReward] = useState(false);
  const springAvailable = useRef(false);
  const board = useRef<HTMLCanvasElement>(null);
  const race = useRef(freshRace());
  const track = useMemo(() => buildTrack(layout), [layout]);
  const [hud, setHud] = useState(() => summary(race.current));
  const heldKeys = useRef(new Set<string>());
  const heldPointers = useRef(new Map<number, keyof Controls>());
  const [pressed, setPressed] = useState<Controls>(emptyControls);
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
    controls.current = next;
    setPressed(next);
  }, []);

  const release = useCallback(() => {
    heldKeys.current.clear();
    heldPointers.current.clear();
    updateInput();
  }, [updateInput]);

  const pause = useCallback(() => {
    if (race.current.phase !== 'racing') return;
    race.current.phase = 'paused';
    release();
    setHud(summary(race.current));
    wake.current();
  }, [release]);

  useEffect(() => {
    let layoutOnDisk = DEFAULT_BUILD;
    try {
      layoutOnDisk = decodeLayout(localStorage.getItem(savedLayout) || '') || DEFAULT_BUILD;
    } catch {
      /* storage is optional */
    }
    try {
      springAvailable.current = localStorage.getItem(springUnlockKey) === '1';
    } catch {
      /* optional save */
    }
    setEarnedSpring(springAvailable.current);
    setLayout(layoutOnDisk);
    setBest(readBest(layoutOnDisk));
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
    const status = { ready: '书桌巡回赛', racing: '第 ' + hud.lap + ' 圈', paused: '比赛已暂停', finished: '三圈完赛' }[hud.phase];
    onStatusChange?.(status);
  }, [onStatusChange, hud.lap, hud.phase]);

  useEffect(() => {
    const canvas = board.current;
    if (!canvas) return;
    const pen = canvas.getContext('2d');
    const cached = document.createElement('canvas');
    const cacheScale = Math.min(2, window.devicePixelRatio || 1);
    cached.width = TABLE_WIDTH * cacheScale;
    cached.height = TABLE_HEIGHT * cacheScale;
    const art = cached.getContext('2d');
    if (!art || !pen) return;
    art.scale(cacheScale, cacheScale);
    paintTable(art, track, workshop, slot);
    let frame = 0,
      last = 0,
      nextHud = 0;
    let trail: Point[] = [];
    let viewport = { width: 0, height: 0 };
    let center: Point | null = null;
    let viewWidth = 0;
    let previousRace = race.current;
    const draw = (now: number) => {
      frame = 0;
      const r = race.current;
      if (r !== previousRace) {
        trail = [];
        previousRace = r;
      }
      const dt = last ? Math.min(0.08, Math.max(0, (now - last) / 1000)) : 0;
      last = now;
      if (r.phase === 'racing' && !locked.current) {
        const steps = Math.max(1, Math.ceil(dt * 100));
        for (let i = 0; i < steps; i++) tick(track, r, controls.current, dt / steps);
        if (r.drift > 0.05 && !r.jump) {
          trail.push(positionAt(track, r.distance - 9, r.lane));
          if (trail.length > 22) trail.shift();
        } else {
          trail = [];
        }
        const crossedFinish = r.lapTimes.length === LAPS;
        if (crossedFinish) {
          if (!springAvailable.current) {
            springAvailable.current = true;
            setEarnedSpring(true);
            setReward(true);
            try {
              localStorage.setItem(springUnlockKey, '1');
            } catch {
              /* available during this session */
            }
          }
          const prior = readBest(layout);
          if (prior === null || r.elapsed < prior) {
            setRecord(true);
            setBest(r.elapsed);
            try {
              localStorage.setItem(recordKey(layout), String(r.elapsed));
            } catch {
              /* session result is still available */
            }
          }
          release();
        }
        if (now >= nextHud || crossedFinish) {
          setHud(summary(r));
          nextHud = now + 90;
        }
      }
      const { width, height } = viewport;
      if (width && height) {
        const ratio = width / height;
        const overview = r.phase === 'ready' || r.phase === 'finished';
        // Whole table in the workshop, then ease in and follow the car.
        const fullWidth = Math.max(TABLE_WIDTH, TABLE_HEIGHT * ratio);
        const targetWidth = overview ? fullWidth : Math.min(fullWidth, width < 600 ? 490 : 730);
        const easing = 1 - Math.exp(-5.5 * dt);
        viewWidth = overview || !viewWidth ? targetWidth : viewWidth + (targetWidth - viewWidth) * easing;
        const viewHeight = viewWidth / ratio;
        const p = positionAt(track, r.distance + 40, r.lane);
        const clampCenter = (v: number, span: number, extent: number) => (span > extent ? extent / 2 : Math.max(span / 2, Math.min(extent - span / 2, v)));
        const desired = overview ? { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT / 2 } : { x: clampCenter(p.x, viewWidth, TABLE_WIDTH), y: clampCenter(p.y, viewHeight, TABLE_HEIGHT) };
        center =
          !center || overview
            ? desired
            : {
                x: center.x + (desired.x - center.x) * easing,
                y: center.y + (desired.y - center.y) * easing
              };
        // During the initial zoom, keep the camera inside the tabletop.
        center.x = clampCenter(center.x, viewWidth, TABLE_WIDTH);
        center.y = clampCenter(center.y, viewHeight, TABLE_HEIGHT);
        pen.clearRect(0, 0, canvas.width, canvas.height);
        drawRace(pen, cached, track, r, { x: center.x - viewWidth / 2, y: center.y - viewHeight / 2, width: viewWidth, height: viewHeight }, canvas.width, canvas.height, trail);
      }
      if (r.phase === 'racing' && !locked.current) frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    wake.current = schedule;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      viewport = { width: rect.width, height: rect.height };
      const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(rect.width * pixelRatio);
      canvas.height = Math.round(rect.height * pixelRatio);
      schedule();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      wake.current = () => {};
    };
  }, [layout, release, slot, track, workshop]);

  function start(resume = false) {
    if (paused) return;
    release();
    setMessage('');
    setWorkshop(false);
    if (!resume) {
      race.current = freshRace();
      setRecord(false);
      setReward(false);
    }
    race.current.phase = 'racing';
    setHud(summary(race.current));
    wake.current();
    board.current?.focus({ preventScroll: true });
  }
  function garage() {
    release();
    race.current = freshRace();
    setHud(summary(race.current));
    setWorkshop(true);
    setMessage('');
    setRecord(false);
    wake.current();
  }
  function applyLayout(next: string) {
    setLayout(next);
    setBest(readBest(next));
    setRecord(false);
    race.current = freshRace();
    setHud(summary(race.current));
    try {
      localStorage.setItem(savedLayout, next);
    } catch {
      /* can race without persistence */
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(codeFor(layout));
      setMessage('赛道码已复制，朋友可以在改装台套用。');
    } catch {
      setMessage('赛道码 ' + codeFor(layout) + '，可以手动复制给朋友。');
    }
  }

  const racing = hud.phase === 'racing',
    waiting = hud.phase === 'paused',
    finished = hud.phase === 'finished';
  return (
    <section
      className={styles.club}
      aria-label="玩具车俱乐部"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) pause();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || paused || workshop) return;
        if (e.code === 'KeyP' && (racing || waiting)) {
          e.preventDefault();
          if (!e.repeat) {
            if (racing) pause();
            else start(true);
          }
          return;
        }
        if (!racing || !bindings[e.code] || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !e.target.hasAttribute('data-drive')) return;
        e.preventDefault();
        if (!heldKeys.current.has(e.code)) {
          heldKeys.current.add(e.code);
          updateInput();
        }
      }}
    >
      <header className={styles.dashboard}>
        <div>
          <h2>书桌巡回赛</h2>
          <p>{racing || waiting ? '第 ' + hud.lap + ' / ' + LAPS + ' 圈 · ' + (hud.leading ? '领跑' : '追赶中') : '遥控双车 · 三圈决胜'}</p>
        </div>
        <div className={styles.telemetry}>
          <div>
            <span>用时</span>
            <strong>{hud.time}</strong>
          </div>
          <div>
            <span>本场地最佳</span>
            <strong>{best !== null ? timeLabel(best) : '—'}</strong>
          </div>
        </div>
      </header>

      <div className={styles.stage}>
        <canvas ref={board} tabIndex={0} aria-label="书桌赛道，红色七号车由你控制。方向键或 WASD 驾驶，空格漂移，P 暂停。" />
        {racing && hud.event && <span className={styles.event}>{hud.event}</span>}
        {waiting && (
          <div className={styles.overlay}>
            <div className={styles.result}>
              <h3>比赛暂停</h3>
              <div className={styles.actions}>
                <Button variant="primary" onClick={() => start(true)} disabled={paused}>
                  继续比赛
                </Button>
                <Button onClick={garage}>返回改装台</Button>
              </div>
            </div>
          </div>
        )}
        {finished && (
          <div className={styles.overlay}>
            <div className={styles.result} role="status">
              <h3>{hud.won ? '率先冲线！' : '三圈完赛'}</h3>
              <strong className={styles.finishTime}>{hud.time}</strong>
              <p>
                {record ? '本场地新纪录 · ' : ''}最快单圈 {timeLabel(Math.min(...hud.splits))}
              </p>
              {reward && <p>获得回形针弹射器，可在改装台安装。</p>}
              <div className={styles.actions}>
                <Button variant="primary" onClick={() => start()}>
                  再跑一场
                </Button>
                <Button onClick={garage}>改装赛道</Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {(racing || waiting) && (
        <div className={styles.pads} role="group" aria-label="遥控器">
          {pads.map(({ key, label }) => (
            <Button
              key={key}
              data-drive=""
              aria-pressed={pressed[key]}
              disabled={!racing || paused}
              variant={key === 'gas' ? 'primary' : 'outline'}
              size="lg"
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
            </Button>
          ))}
        </div>
      )}

      {workshop && (
        <div className={styles.workshop}>
          <div className={styles.garageRow}>
            <span className={styles.fieldLabel}>改装位置</span>
            <div className={styles.actions} role="group" aria-label="改装位置">
              {SLOT_NAMES.map((name, i) => (
                <Button
                  key={name}
                  size="sm"
                  aria-pressed={slot === i}
                  onClick={() => {
                    setSlot(i);
                    setMessage('');
                  }}
                >
                  {i + 1} · {name}
                </Button>
              ))}
            </div>
          </div>
          <div className={styles.garageRow}>
            <span className={styles.fieldLabel}>桌面零件</span>
            <div className={styles.actions} role="group" aria-label="桌面零件">
              {(Object.keys(ITEMS) as Item[]).map((item) => (
                <Button
                  key={item}
                  size="sm"
                  aria-pressed={layout[slot] === item}
                  disabled={item === 'S' && !earnedSpring}
                  title={item === 'S' && !earnedSpring ? '首次完赛即可解锁' : ITEMS[item].effect}
                  onClick={() => {
                    applyLayout(layout.slice(0, slot) + item + layout.slice(slot + 1));
                    setMessage('');
                  }}
                >
                  {ITEMS[item].name}
                  {item === 'S' && !earnedSpring ? ' · 完赛解锁' : ''}
                </Button>
              ))}
            </div>
          </div>
          <p>
            {SLOT_NAMES[slot]} · {ITEMS[layout[slot] as Item].effect}
          </p>
          <div className={styles.garageRow}>
            <span className={styles.fieldLabel}>{codeFor(layout)}</span>
            <Button size="sm" onClick={copy}>
              复制赛道码
            </Button>
            <div className={styles.codeGroup}>
              <Input size="sm" aria-label="朋友的赛道码" placeholder="朋友的赛道码" value={inputCode} maxLength={6} onChange={(e) => setInputCode(e.target.value)} />
              <Button
                size="sm"
                disabled={!decodeLayout(inputCode)}
                onClick={() => {
                  const value = decodeLayout(inputCode);
                  if (!value) return;
                  applyLayout(value);
                  setInputCode('');
                  setMessage('已装好朋友的赛道。');
                }}
              >
                套用赛道码
              </Button>
            </div>
          </div>
          {message && <p role="status">{message}</p>}
        </div>
      )}

      <footer className={styles.footer}>
        <p>
          {workshop ? (
            '三个位置各选一个零件，改装会自动保存。'
          ) : (
            <>
              <span className={styles.keys}>↑ 油门 · ↓ 刹车 · ← → 切线 · 空格漂移</span>
              <span className={styles.touchHint}>按住油门，左右切线。转向时按住漂移，松开冲刺。</span>
            </>
          )}
        </p>
        <div className={styles.actions}>
          {racing ? (
            <Button onClick={pause}>暂停</Button>
          ) : (
            !waiting &&
            !finished && (
              <>
                {!workshop && <Button onClick={garage}>改装赛道</Button>}
                <Button variant="primary" disabled={paused} onClick={() => start()}>
                  开始比赛
                </Button>
              </>
            )
          )}
        </div>
      </footer>
    </section>
  );
}
