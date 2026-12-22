'use client';

import { Button } from '@/components/ui/button';
import { Tag } from '@/components/ui/display';
import { Icon, type IconName } from '@/components/ui/icon';
import { useStoredState } from '@/app/soul/games/shared';
import { ShareResultButton } from '../components/ShareResultButton';
import type { EmbeddedGameProps } from '../types';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from 'react';
import {
  ArenaEngine,
  ITEM_CATALOG,
  type ArenaInput,
  type ArenaSnapshot,
  type ItemId
} from './engine';
import {
  renderArenaFrame,
  resolveArenaPalette,
  type ArenaPalette,
  type JoystickVisual
} from './renderer';
import { ArenaAudio } from './sound';
import styles from './arena.module.css';

const STORAGE_KEY = 'soul-game-arena';
const JOYSTICK_RADIUS = 48;

interface ArenaRecord {
  best: number;
  bestWave: number;
  upgrades: string[];
  games: number;
}

function vibrate(ms: number) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    /* ignore */
  }
}

function getItemIcon(id: ItemId): IconName {
  if (id === 'pulse') return 'thunderbolt-filled';
  if (id === 'slow') return 'clock-circle';
  if (id === 'beam') return 'rocket';
  return 'aim';
}

const INITIAL_SNAPSHOT: ArenaSnapshot = {
  phase: 'idle',
  score: 0,
  wave: 1,
  waveRemaining: 0,
  kills: 0,
  combo: 1,
  maxCombo: 1,
  hp: 5,
  maxHp: 5,
  dashRatio: 1,
  items: [
    { id: 'pulse', ratio: 1, cooldown: 0 },
    { id: 'slow', ratio: 1, cooldown: 0 }
  ],
  upgrades: []
};

export function ArenaGame({
  paused = false,
  onShareScore,
  onStatusChange,
  mode
}: EmbeddedGameProps = {}) {
  const [record, setRecord] = useStoredState<ArenaRecord>(STORAGE_KEY, {
    best: 0,
    bestWave: 1,
    upgrades: [],
    games: 0
  });
  const [prefs, setPrefs] = useStoredState('soul-game-arena-prefs', { sound: true, autoFire: true });
  const soundOn = prefs.sound;
  const autoFireDesktop = prefs.autoFire;
  const [isMobileLayout, setIsMobileLayout] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const [snap, setSnap] = useState<ArenaSnapshot>(INITIAL_SNAPSHOT);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ArenaEngine | null>(null);
  const audioRef = useRef<ArenaAudio | null>(null);
  const paletteRef = useRef<ArenaPalette | null>(null);
  const reducedMotionRef = useRef(false);

  const recordRef = useRef(record);
  recordRef.current = record;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const autoFireRef = useRef(autoFireDesktop);
  autoFireRef.current = autoFireDesktop;
  const mobileRef = useRef(isMobileLayout);
  mobileRef.current = isMobileLayout;

  // Live input state (keyboard + mouse + virtual joystick)
  const keysRef = useRef<Set<string>>(new Set());
  const mouseDownRef = useRef(false);
  const mouseScreenRef = useRef<{ x: number; y: number } | null>(null);
  const joystickRef = useRef<{
    pointerId: number | null;
    originX: number;
    originY: number;
    knobX: number;
    knobY: number;
    moveX: number;
    moveY: number;
  }>({
    pointerId: null,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
    moveX: 0,
    moveY: 0
  });

  if (!engineRef.current) {
    engineRef.current = new ArenaEngine();
  }
  if (!audioRef.current) {
    audioRef.current = new ArenaAudio();
  }

  useEffect(() => {
    audioRef.current?.setEnabled(soundOn);
  }, [soundOn]);

  // Detect mobile portrait vs desktop landscape
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px), (pointer: coarse)');
    const sync = () => setIsMobileLayout(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const syncSnapshot = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setSnap(engine.getSnapshot());
  }, []);

  // Wire engine callbacks
  useEffect(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine || !audio) return;

    engine.setCallbacks({
      onShoot: (heavy) => audio.playShoot(heavy),
      onHit: () => audio.playHit(),
      onKill: (combo) => {
        audio.playKill(combo);
        vibrate(8);
      },
      onDash: () => {
        audio.playDash();
        vibrate(14);
      },
      onPulse: (reflected) => {
        audio.playPulse(reflected);
        vibrate(reflected > 0 ? 24 : 16);
      },
      onSlowField: () => {
        audio.playSlowField();
        vibrate(16);
      },
      onBeam: () => {
        audio.playBeam();
        vibrate(22);
      },
      onTurret: () => {
        audio.playTurret();
        vibrate(14);
      },
      onGraze: () => {
        audio.playGraze();
        vibrate(10);
      },
      onPickup: () => {
        audio.playPickup();
        vibrate(12);
      },
      onHurt: () => {
        audio.playHurt();
        vibrate(32);
        syncSnapshot();
      },
      onWaveClear: wave => {
        setRecord(current => ({ ...current, bestWave: Math.max(current.bestWave, wave + 1) }));
        audio.playWaveClear();
        vibrate(20);
        syncSnapshot();
      },
      onGameOver: (finalScore, finalWave) => {
        audio.playGameOver();
        vibrate(45);
        const prev = recordRef.current;
        const isNew = finalScore > prev.best;
        setNewBest(isNew);
        setRecord({
          ...prev,
          best: Math.max(prev.best, finalScore),
          bestWave: Math.max(prev.bestWave, finalWave),
          games: prev.games + 1
        });
        syncSnapshot();
      }
    });
  }, [setRecord, syncSnapshot]);

  // Report live status to Mini-App pill if embedded
  useEffect(() => {
    if (!onStatusChange) return;
    if (snap.phase === 'playing' || snap.phase === 'upgrade' || snap.phase === 'paused') {
      onStatusChange(`第 ${snap.wave} 波 · ${snap.score} 分`);
    } else if (snap.phase === 'gameover') {
      onStatusChange(`${snap.score} 分`);
    } else {
      onStatusChange('');
    }
  }, [onStatusChange, snap.phase, snap.score, snap.wave]);

  const computeMoveVector = useCallback(() => {
    const keys = keysRef.current;
    let mx = joystickRef.current.pointerId !== null ? joystickRef.current.moveX : 0;
    let my = joystickRef.current.pointerId !== null ? joystickRef.current.moveY : 0;

    if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    return { mx, my };
  }, []);

  const handleStart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setNewBest(false);
    keysRef.current.clear();
    joystickRef.current.pointerId = null;
    joystickRef.current.moveX = 0;
    joystickRef.current.moveY = 0;
    const { bestWave, upgrades } = recordRef.current;
    engine.start(bestWave, upgrades);
    (document.activeElement as HTMLElement | null)?.blur();
    syncSnapshot();
  }, [syncSnapshot]);

  const handleDash = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const { mx, my } = computeMoveVector();
    engine.triggerDash(mx, my);
  }, [computeMoveVector]);

  const handleItem = useCallback((slot: 0 | 1) => {
    engineRef.current?.triggerItem(slot);
  }, []);

  const handleSelectUpgrade = useCallback(
    (id: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const wave = engine.wave;
      engine.selectUpgrade(id);
      if (engine.wave > wave) {
        setRecord(current => ({ ...current, upgrades: [...current.upgrades, id] }));
      }
      syncSnapshot();
    },
    [syncSnapshot, setRecord]
  );

  // Keyboard bindings (desktop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }

      if (engine.phase === 'upgrade') {
        if (e.code === 'Digit1' && engine.upgradeChoices[0]) {
          handleSelectUpgrade(engine.upgradeChoices[0].id);
        } else if (e.code === 'Digit2' && engine.upgradeChoices[1]) {
          handleSelectUpgrade(engine.upgradeChoices[1].id);
        } else if (e.code === 'Digit3' && engine.upgradeChoices[2]) {
          handleSelectUpgrade(engine.upgradeChoices[2].id);
        }
        return;
      }

      if ((engine.phase === 'idle' || engine.phase === 'gameover') && (e.code === 'Enter' || e.code === 'Space')) {
        handleStart();
        return;
      }

      if (engine.phase === 'paused' && (e.code === 'Enter' || e.code === 'Space')) {
        engine.togglePause();
        syncSnapshot();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (engine.phase === 'playing' || engine.phase === 'paused') {
          engine.togglePause();
          syncSnapshot();
        }
        return;
      }

      if (engine.phase !== 'playing') return;

      keysRef.current.add(e.code);

      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        handleDash();
      } else if (e.code === 'KeyQ' || e.code === 'Digit1') {
        handleItem(0);
      } else if (e.code === 'KeyE' || e.code === 'Digit2' || e.code === 'KeyF') {
        handleItem(1);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => {
      keysRef.current.clear();
      mouseDownRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleDash, handleItem, handleSelectUpgrade, handleStart, syncSnapshot]);

  // 切走标签页或窗口失焦时自动暂停，避免回来时已被围攻
  useEffect(() => {
    const autoPause = () => {
      const engine = engineRef.current;
      if (!engine || engine.phase !== 'playing') return;
      keysRef.current.clear();
      mouseDownRef.current = false;
      joystickRef.current.pointerId = null;
      joystickRef.current.moveX = 0;
      joystickRef.current.moveY = 0;
      engine.togglePause();
      syncSnapshot();
    };
    const onVisibility = () => { if (document.hidden) autoPause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', autoPause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', autoPause);
    };
  }, [syncSnapshot]);

  // Main animation loop + responsive DPR canvas + live theme observer
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const engine = engineRef.current;
    if (!canvas || !stage || !engine) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = motionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    motionQuery.addEventListener('change', onMotionChange);

    let cssW = 640;
    let cssH = 400;
    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      cssW = Math.max(240, Math.round(rect.width));
      cssH = Math.max(240, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.setViewport(cssW, cssH);
      paletteRef.current = resolveArenaPalette(stage);
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(stage);

    const refreshPalette = () => {
      paletteRef.current = resolveArenaPalette(stage);
    };
    const themeObserver = new MutationObserver(refreshPalette);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-skin', 'style']
    });

    let raf = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!pausedRef.current) {
        const { mx, my } = computeMoveVector();
        const isMobile = mobileRef.current;
        const mouseScreen = mouseScreenRef.current;

        let aimWorldX: number | null = null;
        let aimWorldY: number | null = null;
        if (!isMobile && mouseScreen) {
          aimWorldX = mouseScreen.x - cssW / 2 + engine.camX;
          aimWorldY = mouseScreen.y - cssH / 2 + engine.camY;
        }

        const input: ArenaInput = {
          moveX: mx,
          moveY: my,
          aimWorldX,
          aimWorldY,
          aimDirX: 0,
          aimDirY: 0,
          useAutoAim: isMobile || mouseScreen === null,
          firing: isMobile ? true : autoFireRef.current || mouseDownRef.current
        };

        engine.step(rawDt, input);

        uiSyncAccum += rawDt;
        if (uiSyncAccum >= 0.08) {
          uiSyncAccum = 0;
          setSnap(engine.getSnapshot());
        }
      }

      if (paletteRef.current) {
        const j = joystickRef.current;
        const joystickVisual: JoystickVisual = {
          active: j.pointerId !== null,
          originX: j.originX,
          originY: j.originY,
          knobX: j.knobX,
          knobY: j.knobY,
          radius: JOYSTICK_RADIUS
        };

        renderArenaFrame(ctx, engine, paletteRef.current, cssW, cssH, {
          reducedMotion: reducedMotionRef.current,
          reticleScreenX: !mobileRef.current && mouseScreenRef.current ? mouseScreenRef.current.x : null,
          reticleScreenY: !mobileRef.current && mouseScreenRef.current ? mouseScreenRef.current.y : null,
          joystick: joystickVisual
        });
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, [computeMoveVector]);

  // Canvas pointer events: desktop mouse aim/shoot + mobile floating virtual joystick
  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || engine.phase !== 'playing') return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (e.pointerType === 'touch' || isMobileLayout) {
      if (joystickRef.current.pointerId === null) {
        e.currentTarget.setPointerCapture(e.pointerId);
        joystickRef.current = {
          pointerId: e.pointerId,
          originX: x,
          originY: y,
          knobX: x,
          knobY: y,
          moveX: 0,
          moveY: 0
        };
      }
    } else {
      mouseScreenRef.current = { x, y };
      if (e.button === 2) {
        handleItem(0);
      } else if (e.button === 1) {
        e.preventDefault();
        handleItem(1);
      } else {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        mouseDownRef.current = true;
      }
    }
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (e.pointerType === 'touch' || isMobileLayout) {
      const j = joystickRef.current;
      if (j.pointerId === e.pointerId) {
        const dx = x - j.originX;
        const dy = y - j.originY;
        const d = Math.hypot(dx, dy);
        const clamped = Math.min(d, JOYSTICK_RADIUS);
        const angle = Math.atan2(dy, dx);
        j.knobX = j.originX + Math.cos(angle) * clamped;
        j.knobY = j.originY + Math.sin(angle) * clamped;
        const norm = clamped / JOYSTICK_RADIUS;
        j.moveX = norm > 0.1 ? Math.cos(angle) * norm : 0;
        j.moveY = norm > 0.1 ? Math.sin(angle) * norm : 0;
      }
    } else {
      mouseScreenRef.current = { x, y };
    }
  };

  const onCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (joystickRef.current.pointerId === e.pointerId) {
      joystickRef.current.pointerId = null;
      joystickRef.current.moveX = 0;
      joystickRef.current.moveY = 0;
    }
    if (e.pointerType !== 'touch') {
      mouseDownRef.current = false;
    }
  };

  const onCanvasPointerLeave = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) mouseDownRef.current = false;
  };

  const item0Meta = ITEM_CATALOG[snap.items[0].id];
  const item1Meta = ITEM_CATALOG[snap.items[1].id];

  return (
    <div className={styles.root} data-layout={mode === 'embedded' ? 'embedded' : 'page'}>
      {/* Top HUD */}
      <div className={styles.hud}>
        <div className={styles.hudLeft}>
          <div className={styles.hpBar} aria-label={`生命值 ${snap.hp}/${snap.maxHp}`}>
            {Array.from({ length: snap.maxHp }, (_, idx) => (
              <span
                key={idx}
                className={idx < snap.hp ? styles.hpHeart : styles.hpHeartEmpty}
                data-danger={snap.hp === 1 && idx === 0 ? true : undefined}
              >
                <Icon name={idx < snap.hp ? 'heart-filled' : 'heart'} size="sm" />
              </span>
            ))}
          </div>

          <div className={styles.statPill}>
            <span className={styles.statLabel}>波次</span>
            <span className={styles.statValue}>{snap.phase === 'idle' ? record.bestWave : snap.wave}</span>
          </div>

          <div className={styles.statPill}>
            <span className={styles.statLabel}>得分</span>
            <span className={styles.statValue}>{snap.score}</span>
          </div>

          {snap.combo > 1 ? (
            <div className={`${styles.statPill} ${styles.comboPill}`}>
              <span>×{snap.combo} 连击</span>
            </div>
          ) : null}
        </div>

        <div className={styles.hudRight}>
          {!isMobileLayout ? (
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={autoFireDesktop}
              onClick={() => setPrefs((p) => ({ ...p, autoFire: !p.autoFire }))}
              title="切换自动连发"
            >
              {autoFireDesktop ? '自动射击：开' : '自动射击：关（按住左键）'}
            </Button>
          ) : null}

          {snap.phase === 'playing' || snap.phase === 'paused' ? (
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label={snap.phase === 'paused' ? '继续游戏' : '暂停游戏'}
              onClick={() => {
                engineRef.current?.togglePause();
                syncSnapshot();
              }}
            >
              <Icon name={snap.phase === 'paused' ? 'caret-right-filled' : 'pause'} />
            </Button>
          ) : null}

          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label={soundOn ? '关闭音效' : '开启音效'}
            onClick={() => setPrefs((p) => ({ ...p, sound: !p.sound }))}
          >
            <Icon name={soundOn ? 'audio' : 'audio-muted'} />
          </Button>
        </div>
      </div>

      {/* Adaptive Canvas Stage */}
      <div ref={stageRef} className={styles.stageWrap}>
        <canvas
          ref={canvasRef}
          className={`${styles.canvas} ${snap.phase !== 'playing' ? styles.canvasIdle : ''}`}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          aria-label="霓虹特工战场"
          onLostPointerCapture={onCanvasPointerUp}
          onPointerCancel={onCanvasPointerUp}
          onPointerLeave={onCanvasPointerLeave}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Mobile portrait touch controls */}
        {snap.phase === 'playing' ? (
          <div className={styles.touchControls}>

            <div className={styles.touchPadGroup}>
              {([1, 0] as const).map(slot => {
                const item = snap.items[slot], meta = ITEM_CATALOG[item.id];
                return <Button key={slot} className={styles.touchActionBtn} data-ready={item.ratio >= 1 || undefined}
                  disabled={item.ratio < 1 || paused} aria-label={`释放 ${meta.name}`}
                  onPointerDown={(e) => { if (e.pointerType === 'touch') handleItem(slot); }}
                  onClick={(e) => { if (e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType !== 'touch') handleItem(slot); }}
                  icon={<Icon name={getItemIcon(item.id)}/>}>
                  <span className={styles.skillFill} style={{ transform: `scaleX(${item.ratio})` }} />
                  <span className={styles.touchLabel}>{meta.shortName}</span>
                </Button>;
              })}
              <Button variant="primary" className={styles.touchDashBtn} aria-label="冲刺闪避" data-ready={snap.dashRatio >= 1 || undefined}
                disabled={snap.dashRatio < 1 || paused}
                onPointerDown={(e) => { if (e.pointerType === 'touch') handleDash(); }}
                onClick={(e) => { if (e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType !== 'touch') handleDash(); }}
                icon={<Icon name="rocket"/>}>冲刺</Button>
            </div>
          </div>
        ) : null}

        {/* Idle / Start Overlay */}
        {snap.phase === 'idle' ? (
          <div className={styles.overlay}>
            <div className={styles.overlayCard}>
              <h2 className={styles.overlayTitle}>霓虹特工</h2>
              <p className={styles.overlayDesc}>{isMobileLayout ? '拖动战场移动，自动瞄准并射击。右下角冲刺、释放技能。' : 'WASD 移动，鼠标瞄准，空格冲刺，Q / E（或右键 / 中键）释放道具，P 暂停。'}</p>
              {isMobileLayout ? null : <p className={styles.overlayHint}>按 Enter 开始</p>}
              <Button variant="primary" size="lg" onClick={handleStart}>
                {record.bestWave > 1 ? `继续第 ${record.bestWave} 波` : '开始行动'}
              </Button>
            </div>
          </div>
        ) : null}

        {/* Paused Overlay */}
        {snap.phase === 'paused' ? (
          <div className={styles.overlay}>
            <div className={styles.overlayCard}>
              <h2 className={styles.overlayTitle}>战术暂停</h2>
              <p className={styles.overlayDesc}>
                第 {snap.wave} 波 · 当前得分 {snap.score}
              </p>
              <div className={styles.actionsRow}>
                <Button
                  variant="primary"
                  onClick={() => {
                    engineRef.current?.togglePause();
                    syncSnapshot();
                  }}
                >
                  继续行动
                </Button>
                <Button variant="outline" onClick={handleStart}>
                  重新开始
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Wave Clear Upgrade Overlay */}
        {snap.phase === 'upgrade' ? (
          <div className={styles.overlay}>
            <div className={`${styles.overlayCard} ${styles.upgradeCardWide}`}>
              <Tag color="success">第 {snap.wave} 波肃清</Tag>
              <h2 className={styles.overlayTitle}>选择一项战术强化</h2>
              <div className={styles.upgradeGrid}>
                {snap.upgrades.map((up, idx) => (
                  <Button
                    key={up.id}
                    variant="outline"
                    className={styles.upgradeOption}
                    onClick={() => handleSelectUpgrade(up.id)}
                  >
                    <Tag color={up.tone === 'primary' ? 'processing' : up.tone === 'info' ? 'processing' : up.tone}>
                      {isMobileLayout ? up.badge : `${idx + 1} · ${up.badge}`}
                    </Tag>
                    <span className={styles.upgradeTitle}>{up.title}</span>
                    <span className={styles.upgradeDesc}>{up.description}</span>
                  </Button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* Game Over Overlay */}
        {snap.phase === 'gameover' ? (
          <div className={styles.overlay}>
            <div className={styles.overlayCard}>
              {newBest ? <Tag color="warning">新纪录</Tag> : null}
              <h2 className={styles.overlayTitle}>行动结束</h2>
              {!newBest && record.best > 0 ? <p className={styles.overlayDesc}>最高纪录 {record.best} 分 · 第 {record.bestWave} 波</p> : null}
              <div className={styles.resultStats}>
                <div className={styles.resultBox}>
                  <span className={styles.resultNum}>{snap.score}</span>
                  <span className={styles.resultLbl}>本局得分</span>
                </div>
                <div className={styles.resultBox}>
                  <span className={styles.resultNum}>第 {snap.wave} 波</span>
                  <span className={styles.resultLbl}>抵达波次</span>
                </div>
                <div className={styles.resultBox}>
                  <span className={styles.resultNum}>{snap.kills}</span>
                  <span className={styles.resultLbl}>击毁敌机</span>
                </div>
              </div>
              <div className={styles.actionsRow}>
                <Button variant="primary" onClick={handleStart}>
                  {record.bestWave > 1 ? `重试第 ${record.bestWave} 波` : '再来一局'}
                </Button>
                <ShareResultButton
                  payload={{ kind: 'score', game: 'arena', score: snap.score }}
                  onShareScore={onShareScore}
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Desktop bottom skill bar */}
      {snap.phase === 'playing' && <div className={styles.desktopBar}>
        <div className={styles.skillList}>
          <Button
            disabled={snap.dashRatio < 1 || paused}
            className={styles.skillChip}
            data-ready={snap.dashRatio >= 1 || undefined}
            onClick={handleDash}
          >
            <span
              className={styles.skillFill}
              style={{ transform: `scaleX(${snap.dashRatio})` }}
            />
            <span className={styles.skillKey}>Space</span>
            <span className={styles.skillName}>无敌冲刺</span>
          </Button>

          <Button
            disabled={snap.items[0].ratio < 1 || paused}
            className={styles.skillChip}
            data-ready={snap.items[0].ratio >= 1 || undefined}
            onClick={() => handleItem(0)}
          >
            <span
              className={styles.skillFill}
              style={{ transform: `scaleX(${snap.items[0].ratio})` }}
            />
            <span className={styles.skillKey}>Q</span>
            <span className={styles.skillName}>{item0Meta.name}</span>
            {snap.items[0].cooldown > 0.05 ? (
              <span className={styles.skillCd}>{snap.items[0].cooldown.toFixed(1)}s</span>
            ) : null}
          </Button>

          <Button
            disabled={snap.items[1].ratio < 1 || paused}
            className={styles.skillChip}
            data-ready={snap.items[1].ratio >= 1 || undefined}
            onClick={() => handleItem(1)}
          >
            <span
              className={styles.skillFill}
              style={{ transform: `scaleX(${snap.items[1].ratio})` }}
            />
            <span className={styles.skillKey}>E</span>
            <span className={styles.skillName}>{item1Meta.name}</span>
            {snap.items[1].cooldown > 0.05 ? (
              <span className={styles.skillCd}>{snap.items[1].cooldown.toFixed(1)}s</span>
            ) : null}
          </Button>
        </div>

      </div>}
    </div>
  );
}
