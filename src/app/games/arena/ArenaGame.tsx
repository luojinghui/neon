'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useStoredState } from '@/app/soul/games/shared';
import type { EmbeddedGameProps } from '../types';
import { botInput } from './bot';
import { ArenaEngine, chapterOf, saveCheckpoint, type ArenaSnapshot, type UpgradeId } from './engine';
import { ArenaHud, type GuideStep } from './ArenaHud';
import { ClearOverlay, PauseOverlay, ResultOverlay, StartOverlay, UpgradeOverlay, type ArenaRecord } from './ArenaOverlays';
import { CooldownRing, Glyph } from './glyphs';
import { ArenaRenderer, type JoystickVisual } from './renderer';
import { ArenaAudio } from './sound';
import styles from './arena.module.css';

const STORAGE_KEY = 'soul-game-arena';
const JOYSTICK_RADIUS = 52;
const MOVE_KEYS: Record<string, readonly [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0]
};
/** 弹层刚出现时忽略操作，连按冲刺不会误选强化或立刻重开。 */
const CHOICE_GUARD = 0.4;
const RESTART_GUARD = 900;

const now = () => performance.now();

function startDemo(engine: ArenaEngine) {
  engine.start(3, ['equip-turret', 'equip-beam']);
}

export function ArenaGame({ paused = false, onShareScore, onStatusChange, mode }: EmbeddedGameProps = {}) {
  const [record, setRecord] = useStoredState<ArenaRecord>(STORAGE_KEY, { best: 0, bestWave: 1, upgrades: [], stars: {}, games: 0 });
  const [prefs, setPrefs] = useStoredState('soul-game-arena-prefs', { sound: true, guided: false });
  const [engine] = useState(() => new ArenaEngine());
  const [demo] = useState(() => new ArenaEngine());
  const [audio] = useState(() => new ArenaAudio());
  const [snap, setSnap] = useState<ArenaSnapshot>(() => engine.getSnapshot());
  const [guide, setGuide] = useState<GuideStep | null>(null);
  const intro = useRef<{ step: GuideStep; elapsed: number; dashed: boolean } | null>(null);
  const [newBest, setNewBest] = useState(false);
  /** 开始界面选中的关卡，默认停在最新解锁的一关。 */
  const [level, setLevel] = useState(record.bestWave);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recordRef = useRef(record);
  recordRef.current = record;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const levelRef = useRef(level);
  levelRef.current = level;
  const embedded = mode === 'embedded';

  const keysRef = useRef(new Set<string>());
  const stickRef = useRef<JoystickVisual & { pointerId: number; moveX: number; moveY: number }>({
    active: false, pointerId: -1, originX: 0, originY: 0, knobX: 0, knobY: 0, radius: JOYSTICK_RADIUS, moveX: 0, moveY: 0
  });
  const resumedAtRef = useRef(0);
  const endedAtRef = useRef(-RESTART_GUARD);
  const startBestRef = useRef(0);

  const sync = useCallback(() => setSnap(engine.getSnapshot()), [engine]);

  const releaseInput = useCallback(() => {
    keysRef.current.clear();
    Object.assign(stickRef.current, { active: false, pointerId: -1, moveX: 0, moveY: 0 });
  }, []);

  const readMove = useCallback(() => {
    const stick = stickRef.current;
    let moveX = stick.moveX, moveY = stick.moveY;
    for (const code of keysRef.current) {
      moveX += MOVE_KEYS[code][0];
      moveY += MOVE_KEYS[code][1];
    }
    return { moveX, moveY };
  }, []);

  useEffect(() => { audio.setEnabled(prefs.sound); }, [audio, prefs.sound]);
  useEffect(() => () => audio.dispose(), [audio]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const buzz = (ms: number) => { if (!reduced.matches) navigator.vibrate?.(ms); };
    engine.setCallbacks({
      onShoot: () => audio.playShoot(),
      onHit: () => audio.playHit(),
      onKill: combo => audio.playKill(combo),
      onDash: () => { audio.playDash(); buzz(10); },
      onDashHit: () => { audio.playBlast(); buzz(18); },
      onPulse: reflected => audio.playPulse(reflected),
      onSlowField: () => audio.playSlowField(),
      onBeam: () => audio.playBeam(),
      onTurret: () => audio.playTurret(),
      onShard: () => audio.playShard(),
      onHeal: () => audio.playPickup(),
      onOverdrive: () => { audio.playOverdrive(); buzz(24); },
      onBlast: () => audio.playBlast(),
      onBoss: defeated => {
        if (defeated) audio.playBossDown();
        else audio.playAlarm();
        buzz(defeated ? 60 : 30);
      },
      onHurt: () => { audio.playHurt(); buzz(36); sync(); },
      onWaveClear: (wave, stars) => {
        // 一清场就存，选强化前关掉页面也不会丢进度
        setRecord(current => ({
          ...saveCheckpoint(current, wave + 1, engine.upgrades),
          stars: { ...current.stars, [wave]: Math.max(current.stars[wave] || 0, stars) },
          best: Math.max(current.best, engine.score)
        }));
        audio.playWaveClear();
        sync();
      },
      onWaveEnd: () => { endedAtRef.current = now(); releaseInput(); sync(); },
      onGameOver: score => {
        endedAtRef.current = now();
        releaseInput();
        audio.playGameOver();
        buzz(60);
        setNewBest(score > startBestRef.current);
        setRecord(current => ({ ...current, best: Math.max(current.best, score), games: current.games + 1 }));
        sync();
      }
    });
  }, [audio, engine, releaseInput, setRecord, sync]);

  useEffect(() => {
    if (snap.phase === 'idle') onStatusChange?.('');
    else onStatusChange?.(snap.phase === 'gameover' ? `${snap.score} 分` : `第 ${snap.wave} 关 · ${snap.score} 分`);
  }, [onStatusChange, snap.phase, snap.score, snap.wave]);

  /** 中途离开这一局时也保留已经打出的最高分。 */
  const keepBest = useCallback(() => {
    if (engine.score > recordRef.current.best) setRecord(current => ({ ...current, best: Math.max(current.best, engine.score) }));
  }, [engine, setRecord]);

  const start = useCallback((target: number) => {
    keepBest();
    startBestRef.current = Math.max(recordRef.current.best, engine.score);
    releaseInput();
    setNewBest(false);
    // 重玩旧关也带着全部强化，之前练起来的火力一直有效
    engine.start(target, recordRef.current.upgrades);
    const firstRun = target === 1 && !prefs.guided && recordRef.current.bestWave === 1
      && !recordRef.current.best && !recordRef.current.games;
    intro.current = firstRun ? { step: 'move', elapsed: 0, dashed: false } : null;
    setGuide(intro.current?.step ?? null);
    if (firstRun) setPrefs(current => ({ ...current, guided: true }));
    (document.activeElement as HTMLElement | null)?.blur();
    sync();
  }, [engine, keepBest, prefs.guided, releaseInput, setPrefs, sync]);

  const next = useCallback(() => {
    if (now() - endedAtRef.current < CHOICE_GUARD * 1000) return;
    engine.nextWave();
    resumedAtRef.current = now();
    (document.activeElement as HTMLElement | null)?.blur();
    sync();
  }, [engine, sync]);

  const openLevels = useCallback(() => {
    keepBest();
    releaseInput();
    setLevel(engine.wave);
    engine.toTitle();
    sync();
  }, [engine, keepBest, releaseInput, sync]);

  const setPause = useCallback((value: boolean) => {
    if (engine.phase !== (value ? 'playing' : 'paused')) return;
    releaseInput();
    engine.togglePause();
    resumedAtRef.current = now();
    sync();
  }, [engine, releaseInput, sync]);

  const dash = useCallback(() => {
    const { moveX, moveY } = readMove();
    if (engine.triggerDash(moveX, moveY) && intro.current) intro.current.dashed = true;
  }, [engine, readMove]);

  const select = useCallback((id: UpgradeId) => {
    if (engine.time - engine.choicesAt < CHOICE_GUARD || !engine.selectUpgrade(id)) return;
    setRecord(current => saveCheckpoint(current, engine.wave, engine.upgrades));
    resumedAtRef.current = now();
    (document.activeElement as HTMLElement | null)?.blur();
    sync();
  }, [engine, setRecord, sync]);

  // 排行榜打开或小窗收起时停在暂停界面，回来由玩家自己继续
  useEffect(() => { if (paused) setPause(true); }, [paused, setPause]);

  useEffect(() => {
    const pause = () => setPause(true);
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', pause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', pause);
    };
  }, [setPause]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (pausedRef.current || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      // 焦点在弹窗或输入框里时不抢键盘；小窗本身也是 dialog，游戏在里面时照常响应
      const owner = target?.closest('input, textarea, [contenteditable], [role="dialog"]');
      if (owner && !rootRef.current?.contains(target) && !owner.contains(rootRef.current)) return;
      const { code } = event;
      const confirm = code === 'Space' || code === 'Enter';
      if (confirm && target?.closest('button, a')) return;
      if (confirm || code in MOVE_KEYS) event.preventDefault();

      if (engine.phase === 'playing') {
        if (code in MOVE_KEYS) keysRef.current.add(code);
        else if ((code === 'Space' || code.startsWith('Shift')) && !event.repeat) dash();
        else if (code === 'KeyP' || (code === 'Escape' && !embedded)) setPause(true);
      } else if (event.repeat) {
        return;
      } else if (engine.phase === 'upgrade') {
        const option = engine.choices[['1', '2', '3'].findIndex(key => code === `Digit${key}` || code === `Numpad${key}`)];
        if (option) select(option.id);
      } else if (engine.phase === 'paused') {
        if (confirm || code === 'KeyP' || (code === 'Escape' && !embedded)) setPause(false);
      } else if (engine.phase === 'cleared') {
        if (confirm) next();
      } else if (confirm && now() - endedAtRef.current > RESTART_GUARD) {
        start(engine.phase === 'idle' ? levelRef.current : engine.wave);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => { keysRef.current.delete(event.code); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [dash, embedded, engine, next, select, setPause, start]);

  useEffect(() => {
    const canvas = canvasRef.current, stage = stageRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !stage || !ctx) return;
    const renderer = new ArenaRenderer(ctx);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let dirty = true;

    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
      // 小窗收起时尺寸为 0，保留上一次的画布
      if (!w || !h) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      renderer.resize(w, h, dpr);
      const { scale } = renderer;
      for (const item of [engine, demo]) item.setViewport(w / scale, h / scale, { top: 82 / scale, bottom: 112 / scale, side: 56 / scale });
      dirty = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(stage);

    startDemo(demo);
    demo.reducedFx = reduced.matches;
    // 先跑几秒，开始界面一出来就是打斗场面；减弱动态效果时停在这一帧
    for (let i = 0; i < 300; i++) demo.step(1 / 60, botInput(demo));

    let raf = 0, last = now(), sinceSync = 0, pauseDrawn = false;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (time - last) / 1000));
      last = time;
      // 暂停时只重画一次以移除摇杆，旋转屏幕时再按新尺寸重画。
      if (engine.phase === 'paused' && pauseDrawn && !dirty) return;
      pauseDrawn = engine.phase === 'paused';
      if (pausedRef.current && !dirty && !pauseDrawn) return;
      dirty = false;
      engine.reducedFx = reduced.matches;
      if (engine.phase === 'idle') {
        if (!reduced.matches && !pausedRef.current) {
          if (demo.phase === 'upgrade') demo.selectUpgrade(demo.choices[0].id);
          if (demo.phase === 'gameover' || demo.wave > 5) startDemo(demo);
          const input = botInput(demo);
          if (input.dash) demo.triggerDash(input.moveX, input.moveY);
          demo.step(dt, input);
        }
        renderer.setChapter(chapterOf(levelRef.current));
        renderer.draw(demo, { reducedMotion: true, joystick: null });
        return;
      }
      if (!pausedRef.current) {
        // 从暂停或选卡回来时先慢半拍，给手指归位的时间
        const ease = Math.min(1, 0.25 + Math.max(0, time - resumedAtRef.current) / 700);
        const move = readMove();
        const hint = intro.current;
        // 仅首次开局留出找自己的时间。移动或冲刺立即开始，暂停时不计时。
        if (hint && engine.phase === 'playing') {
          hint.elapsed += dt;
          const step = hint.step;
          if (step === 'move' && (move.moveX || move.moveY || hint.dashed || hint.elapsed >= 3)) {
            hint.step = 'fire';
          } else if (step === 'fire' && hint.elapsed >= 3.5) {
            if (hint.dashed) intro.current = null;
            else hint.step = 'dash';
          } else if (step === 'dash' && (hint.dashed || hint.elapsed >= 3.5)) {
            intro.current = null;
          }
          if (step !== intro.current?.step) {
            hint.elapsed = 0;
            setGuide(intro.current?.step ?? null);
          }
        }
        if (intro.current?.step !== 'move' || engine.phase !== 'playing') engine.step(dt * ease, move);
        sinceSync += dt;
        if (sinceSync >= 0.08 && engine.phase === 'playing') {
          sinceSync = 0;
          sync();
        }
      }
      renderer.setChapter(chapterOf(engine.wave));
      renderer.draw(engine, { reducedMotion: reduced.matches, joystick: stickRef.current, markPlayer: intro.current?.step === 'move' });
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [demo, engine, readMove, sync]);

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (engine.phase !== 'playing' || event.button) return;
    const stick = stickRef.current;
    if (stick.active) {
      // 一指走位时，另一指点战场任意位置也能冲刺
      dash();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    Object.assign(stick, { active: true, pointerId: event.pointerId, originX: x, originY: y, knobX: x, knobY: y, moveX: 0, moveY: 0 });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stick = stickRef.current;
    if (!stick.active || stick.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    stick.knobX = event.clientX - rect.left;
    stick.knobY = event.clientY - rect.top;
    let dx = stick.knobX - stick.originX, dy = stick.knobY - stick.originY;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    if (d > JOYSTICK_RADIUS) {
      // 摇杆底座跟着手指走，反向时立刻就有响应
      stick.originX += dx * (d - JOYSTICK_RADIUS);
      stick.originY += dy * (d - JOYSTICK_RADIUS);
    }
    const power = d < 6 ? 0 : Math.min(1, (d / JOYSTICK_RADIUS) * 1.5);
    stick.moveX = dx * power;
    stick.moveY = dy * power;
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stick = stickRef.current;
    if (stick.pointerId === event.pointerId) Object.assign(stick, { active: false, pointerId: -1, moveX: 0, moveY: 0 });
  };

  const { phase } = snap;
  const soundButton = <Button variant="ghost" iconOnly aria-label={prefs.sound ? '关闭音效' : '开启音效'}
    onClick={() => setPrefs(current => ({ ...current, sound: !current.sound }))}>
    <Icon name={prefs.sound ? 'sound' : 'sound-muted'} />
  </Button>;

  return <div ref={rootRef} className={styles.root} data-layout={embedded ? 'embedded' : 'page'}>
    {/* 战场固定夜色，局部主题让 HUD 在亮色页面里也保持同一套霓虹配色 */}
    <div ref={stageRef} className={`${styles.stage} dark`} data-skin="violet" data-paused={phase === 'paused' || undefined}>
      <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label="霓虹特工战场"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd} onContextMenu={event => event.preventDefault()} />

      {phase === 'playing' ? <ArenaHud snap={snap} guide={guide} /> : null}
      {phase === 'playing' ? <div className={styles.controls}>
        <div className={styles.dashSlot}>
          {/* 按下即冲，不等抬手；阻止 mousedown 默认行为，免得焦点留在按钮上把空格吃掉 */}
          <Button variant="ghost" data-ui-surface className={styles.dashButton} aria-label="冲刺闪避" aria-keyshortcuts="Space Shift"
            onPointerDown={event => { if (!event.button) dash(); }}
            onMouseDown={event => event.preventDefault()}
            onClick={event => { if (event.detail === 0) dash(); }}>
            <span className={styles.dash} data-ready={snap.dashRatio >= 1 || undefined} data-hint={guide === 'dash' || undefined}>
              <CooldownRing ratio={snap.dashRatio} className={styles.ring} />
              <Glyph name="dash" />
              <span className={styles.dashLabel} aria-hidden="true">
                <span className={styles.touchOnly}>冲刺</span><span className={styles.mouseOnly}>空格</span>
              </span>
            </span>
          </Button>
        </div>
      </div> : null}

      {phase === 'idle' ? <StartOverlay record={record} level={level} onSelect={setLevel} onStart={() => start(level)} /> : null}
      {phase === 'paused' ? <PauseOverlay snap={snap} soundButton={soundButton} onResume={() => setPause(false)} onRetry={() => start(snap.wave)} onLevels={openLevels} /> : null}
      {phase === 'upgrade' ? <UpgradeOverlay snap={snap} onSelect={select} /> : null}
      {phase === 'cleared' ? <ClearOverlay snap={snap} onNext={next} onRetry={() => start(snap.wave)} onLevels={openLevels} /> : null}
      {phase === 'gameover' ? <ResultOverlay snap={snap} record={record} newBest={newBest}
        onRetry={() => start(snap.wave)} onLevels={openLevels} onShareScore={onShareScore} /> : null}

      {/* 开打后只留暂停，声音开关收在开始和暂停界面，战场上少一个按钮 */}
      {phase === 'playing' || phase === 'idle' || phase === 'gameover' ? <div className={styles.corner}>
        {phase === 'playing'
          ? <Button variant="ghost" iconOnly size="lg" aria-label="暂停游戏" aria-keyshortcuts="P" onClick={() => setPause(true)}><Icon name="pause" /></Button>
          : soundButton}
      </div> : null}
    </div>
  </div>;
}
