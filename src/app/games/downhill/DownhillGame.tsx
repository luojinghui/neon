'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input as TextInput } from '@/components/ui/input';
import type { EmbeddedGameProps } from '../types';
import { draw } from './paint';
import { encodeRun, readChallenge } from './ghost';
import { advance, clearControls, FINISH, formatTime, makeRace, releaseJump, SCALE, section, STEP, type GhostSample, type Race } from './race';
import styles from './downhill.module.css';

const RECORD_KEY = 'neon:downhill-best-v1';
type Input = 'duck' | 'left' | 'right';

function readRecord() {
  try {
    const n = Number(localStorage.getItem(RECORD_KEY));
    return n > 0 && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function overview(s: Race) {
  return {
    phase: s.phase,
    distance: Math.floor(s.x / SCALE),
    progress: s.x / FINISH,
    speed: Math.round((s.vx * 3.6) / SCALE),
    time: s.elapsed,
    routes: s.routes,
    landings: s.landings,
    ahead: s.x >= s.rivalX && s.rivalX < FINISH,
    place: section(s.x),
    cue: s.cueTime > 0 ? s.cue : ''
  };
}

const bindings: Record<string, Input | undefined> = {
  Space: 'duck',
  ArrowDown: 'duck',
  ArrowLeft: 'left',
  ArrowRight: 'right'
};

export default function DownhillGame({ paused = false, onStatusChange }: EmbeddedGameProps) {
  const helpId = useId();
  const race = useRef(makeRace());
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLElement>(null);
  const redraw = useRef<() => void>(() => {});
  const [view, setView] = useState(() => overview(race.current));
  const [best, setBest] = useState<number | null>(null);
  const sessionBest = useRef<number | null>(null);
  const [newBest, setNewBest] = useState(false);
  const opponent = useRef<GhostSample[] | null>(null);
  const [targetTime, setTargetTime] = useState<number | null>(null);
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const held = useRef(new Map<string, Input>());
  const active = view.phase === 'running';
  const finished = view.phase === 'finished';

  const releaseAll = useCallback(() => {
    held.current.clear();
    clearControls(race.current);
  }, []);

  const pause = useCallback(() => {
    const s = race.current;
    if (s.phase !== 'running') return;
    releaseAll();
    s.phase = 'paused';
    setView(overview(s));
    redraw.current();
  }, [releaseAll]);

  function start() {
    if (paused) return;
    if (race.current.phase !== 'paused') race.current = makeRace();
    releaseAll();
    setNewBest(false);
    setShareUrl('');
    race.current.phase = 'running';
    setView(overview(race.current));
    canvas.current?.focus({ preventScroll: true });
    redraw.current();
  }

  useEffect(() => {
    sessionBest.current = readRecord();
    setBest(sessionBest.current);
  }, []);
  useEffect(() => {
    const readHash = () => {
      const ghost = readChallenge(window.location.hash);
      if (!ghost && !opponent.current) return;
      opponent.current = ghost;
      setTargetTime(ghost ? ghost[ghost.length - 1].time : null);
      releaseAll();
      race.current = makeRace();
      setShareUrl('');
      setView(overview(race.current));
      redraw.current();
    };
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, [releaseAll]);
  useEffect(() => {
    if (paused) pause();
  }, [pause, paused]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('blur', pause);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('blur', pause);
    };
  }, [pause]);

  useEffect(() => {
    if (!onStatusChange) return;
    const status = { ready: '等待放学', running: view.place, paused: '骑行暂停', finished: '抵达冰棍摊' };
    onStatusChange(status[view.phase]);
  }, [onStatusChange, view.phase, view.place]);

  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    let width = 0,
      height = 0;
    function paint() {
      if (ctx && width > 0 && height > 0) draw(ctx, width, height, race.current, opponent.current);
    }
    const resize = () => {
      const rect = node.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      if (!width || !height) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      node.width = Math.round(width * dpr);
      node.height = Math.round(height * dpr);
      ctx.setTransform(node.width / width, 0, 0, node.height / height, 0, 0);
      paint();
    };
    redraw.current = paint;
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    return () => {
      observer.disconnect();
      redraw.current = () => {};
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    let id = 0,
      previous = 0,
      acc = 0,
      updated = 0;
    const tick = (now: number) => {
      const s = race.current;
      if (s.phase !== 'running') return;
      if (previous) acc += Math.min(0.075, (now - previous) / 1000);
      previous = now;
      while (acc >= STEP && s.phase === 'running') {
        advance(s, STEP);
        acc -= STEP;
      }
      redraw.current();
      if (s.x >= FINISH) {
        held.current.clear();
        const existing = Math.min(readRecord() ?? Infinity, sessionBest.current ?? Infinity);
        sessionBest.current = Math.min(s.elapsed, existing);
        setBest(sessionBest.current);
        if (s.elapsed < existing) {
          setNewBest(true);
          try {
            localStorage.setItem(RECORD_KEY, String(s.elapsed));
          } catch {
            /* Memory-only when storage is unavailable. */
          }
        }
        setView(overview(s));
        return;
      }
      if (now - updated >= 100) {
        setView(overview(s));
        updated = now;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active]);

  function press(id: string, action: Input) {
    if (race.current.phase !== 'running' || held.current.has(id)) return;
    held.current.set(id, action);
    race.current[action] = true;
  }

  function release(id: string, cancelled = false) {
    const action = held.current.get(id);
    if (!action) return;
    held.current.delete(id);
    if ([...held.current.values()].includes(action)) return;
    if (action === 'duck' && !cancelled) releaseJump(race.current);
    else {
      race.current[action] = false;
      if (action === 'duck') race.current.charge = 0;
    }
  }

  function keyboard(event: KeyboardEvent<HTMLElement>, down: boolean) {
    const s = race.current;
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const target = event.target as HTMLElement;
    const onButton = target.closest('button');
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (s.phase !== 'running' && s.phase !== 'paused') return;
      event.preventDefault();
      event.stopPropagation();
      if (down && !event.repeat) {
        if (s.phase === 'running') pause();
        else start();
      }
      return;
    }
    if (s.phase !== 'running') return;
    const buttonActivation = onButton && (event.code === 'Space' || event.code === 'Enter');
    const action = buttonActivation ? (onButton.dataset.control as Input | undefined) : bindings[event.code];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (down) press(event.code, action);
    else release(event.code);
  }

  function pointerDown(e: PointerEvent<HTMLButtonElement>, action: Input) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    press('pointer-' + e.pointerId, action);
  }

  function control(action: Input, label: string, key: string) {
    return (
      <Button
        size="lg"
        variant={action === 'duck' ? 'primary' : 'outline'}
        disabled={!active}
        data-control={action}
        onPointerDown={(e) => pointerDown(e, action)}
        onPointerUp={(e) => release('pointer-' + e.pointerId)}
        onPointerCancel={(e) => release('pointer-' + e.pointerId, true)}
        onLostPointerCapture={(e) => release('pointer-' + e.pointerId, true)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {label}
        <span className={styles.key} aria-hidden="true">
          {key}
        </span>
      </Button>
    );
  }

  async function shareRun() {
    const fragment = encodeRun(race.current.samples);
    if (!fragment) return;
    const url = new URL('/games/downhill', window.location.origin);
    url.hash = fragment;
    setCopied(false);
    setShareUrl(url.href);
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
    } catch {
      /* The full link is selectable in the field below. */
    }
  }

  const difference = targetTime === null ? 0 : Math.floor(view.time * 100 + 1e-6) - Math.round(targetTime * 100);
  const ghostResult = difference === 0 ? '和好友同时到达！' : (difference < 0 ? '比好友快 ' : '比好友慢 ') + (Math.abs(difference) / 100).toFixed(2) + ' 秒';
  const summary = finished ? (targetTime !== null ? ghostResult : view.ahead ? '你先到了冰棍摊！' : '抵达冰棍摊！') : view.phase === 'paused' ? '骑行暂停' : view.cue;
  return (
    <section
      className={styles.game}
      ref={root}
      aria-label="山顶放学啦"
      onKeyDown={(e) => keyboard(e, true)}
      onKeyUp={(e) => keyboard(e, false)}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget as Node | null)) pause();
      }}
    >
      <div className={styles.instrument}>
        <div className={styles.itinerary}>
          <span className={styles.location}>
            <Icon name="environment" size="sm" />
            {view.phase === 'ready' ? '山顶小学 → 冰棍摊' : view.place}
          </span>
          <progress className={styles.progress} aria-label="赛程进度" value={view.progress} max={1} />
        </div>
        <div className={styles.gauge}>
          <strong>{active || view.phase === 'paused' ? view.speed : 0}</strong>
          <span>km/h</span>
        </div>
        <div className={styles.timer}>
          <Icon name="history" size="sm" />
          <strong>{formatTime(view.time)}</strong>
        </div>
      </div>
      {targetTime !== null && (
        <p className={styles.target}>
          <Icon name="team" size="sm" />
          好友影子挑战 · 目标 {formatTime(targetTime)}
        </p>
      )}
      <div className={styles.scene}>
        <canvas ref={canvas} tabIndex={0} aria-label="山坡赛道，橘色头盔的滑板车是你" aria-describedby={helpId}>
          山顶小学通往冰棍摊的滑板车赛道。
        </canvas>
        {summary && (
          <div className={styles.notice} role="status" key={summary}>
            {summary}
          </div>
        )}
      </div>
      <div className={styles.dashboard}>
        <div className={styles.description}>
          <strong>{finished ? formatTime(view.time) + (newBest ? ' · 个人新纪录' : ' · 完赛') : targetTime !== null ? '追上好友的影子' : '抢在黄头盔同学前到达'}</strong>
          <p id={helpId}>
            {finished ? (
              '屋顶捷径 ' + view.routes + ' 次 · 顺滑落地 ' + view.landings + ' 次'
            ) : (
              <>
                <span className={styles.keyboardTip}>按住空格或 ↓ 压身，松开起跳。空中用 ← → 调姿。</span>
                <span className={styles.touchTip}>按住「压身 / 起跳」，松开飞跃。用左侧两键调整车头。</span>
                在黄色路牌处起跳能抄屋顶捷径。
              </>
            )}
          </p>
        </div>
        {active ? (
          <Button onClick={pause} icon={<Icon name="pause" />}>
            暂停
          </Button>
        ) : (
          <Button variant="primary" disabled={paused} onClick={start} icon={<Icon name={finished ? 'redo' : 'caret-right-filled'} />}>
            {finished ? '再跑一趟' : view.phase === 'paused' ? '继续骑行' : '出发'}
          </Button>
        )}
      </div>
      {finished && (
        <div className={styles.share}>
          <Button onClick={shareRun} icon={<Icon name="link" size="sm" />}>
            复制挑战链接
          </Button>
          {shareUrl && (
            <>
              <span role="status">{copied ? '已复制，发给朋友就能和你的影子比赛。' : '选中下方链接，复制给朋友。'}</span>
              <TextInput aria-label="好友挑战链接" readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
            </>
          )}
        </div>
      )}
      <div className={styles.controls} role="group" aria-label="骑行操作">
        {control('left', '抬车头', '←')}
        {control('right', '压车头', '→')}
        {control('duck', '压身 / 起跳', '空格')}
      </div>
      <div className={styles.footer}>
        <span>
          <Icon name="trophy" size="sm" />
          个人纪录 {best === null ? '—' : formatTime(best)}
        </span>
        <span>
          {view.distance} / {Math.floor(FINISH / SCALE)} m
        </span>
      </div>
    </section>
  );
}
