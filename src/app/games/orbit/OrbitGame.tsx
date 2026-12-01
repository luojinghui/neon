'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useStoredState } from '@/app/soul/games/shared';
import { submitGameScore } from '../client';
import { ShareResultButton } from '../components/ShareResultButton';
import type { EmbeddedGameProps } from '../types';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from 'react';
import { OrbitEngine, type Lane, type OrbitSnapshot } from './engine';
import { renderOrbitFrame, resolveOrbitPalette, type OrbitPalette } from './renderer';
import { OrbitAudio } from './sound';
import styles from './orbit.module.css';

const STORAGE_KEY = 'soul-game-orbit';
const SWIPE_THRESHOLD = 26;

interface OrbitRecord {
  best: number;
  best2?: number;
  games: number;
  bestShatters: number;
}

function vibrate(ms: number) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch { /* ignore */ }
}

/** Dynamic 2-ring indicator whose glowing orb slides smoothly between orbits. */
function LaneGlyph({ lane }: { lane: Lane }) {
  const rings = [6.2, 11];
  const clampedLane = Math.min(rings.length - 1, Math.max(0, lane));
  const dotY = -rings[clampedLane];

  return (
    <svg viewBox="0 0 28 28" className={styles.laneGlyph} fill="none" aria-hidden="true">
      {rings.map((r, idx) => (
        <circle
          key={r}
          cx="14"
          cy="14"
          r={r}
          stroke="currentColor"
          strokeWidth={idx === clampedLane ? 1.8 : 1.05}
          opacity={idx === clampedLane ? 0.92 : 0.34}
        />
      ))}
      <circle
        cx="14"
        cy="14"
        r="2.6"
        fill="hsl(var(--primary))"
        className={styles.laneDot}
        style={{ transform: `translateY(${dotY}px)` }}
      />
    </svg>
  );
}

export function OrbitGame({ paused = false, onShareScore, onStatusChange, mode }: EmbeddedGameProps = {}) {
  const [record, setRecord] = useStoredState<OrbitRecord>(STORAGE_KEY, {
    best: 0,
    best2: 0,
    games: 0,
    bestShatters: 0
  });
  const [soundOn, setSoundOn] = useState(true);
  const [newBest, setNewBest] = useState(false);
  const [switchPressed, setSwitchPressed] = useState(false);
  const [dashPressed, setDashPressed] = useState(false);
  const [dashDenied, setDashDenied] = useState(false);
  const [snap, setSnap] = useState<OrbitSnapshot>({
    phase: 'idle',
    trackCount: 2,
    score: 0,
    coins: 0,
    combo: 1,
    maxCombo: 1,
    shatters: 0,
    tier: 1,
    lane: 1,
    dashEnergy: 1,
    dashing: false,
    shielded: false,
    magnetRatio: 0,
    dashDeniedTick: 0
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<OrbitEngine | null>(null);
  const audioRef = useRef<OrbitAudio | null>(null);
  const paletteRef = useRef<OrbitPalette | null>(null);
  const reducedMotionRef = useRef(false);
  const recordRef = useRef(record);
  recordRef.current = record;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Canvas swipe tracking for single-hand Dash gesture
  const pointerStartRef = useRef<{ id: number; x: number; y: number; swiped: boolean } | null>(null);

  if (!engineRef.current) {
    engineRef.current = new OrbitEngine({}, 2);
  }
  if (!audioRef.current) {
    audioRef.current = new OrbitAudio();
  }

  useEffect(() => {
    audioRef.current?.setEnabled(soundOn);
  }, [soundOn]);

  const syncSnapshot = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setSnap(engine.getSnapshot());
  }, []);

  // Wire engine callbacks (audio + haptics + record persistence)
  useEffect(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine || !audio) return;

    engine.setCallbacks({
      onSwitch: (lane, trackCount, wrapped) => {
        audio.playSwitch(lane, trackCount, wrapped);
        vibrate(wrapped ? 12 : 8);
      },
      onCrystal: (combo) => {
        audio.playCrystal(combo);
      },
      onCoin: (combo) => {
        audio.playCoin(combo);
        vibrate(8);
      },
      onShieldGain: () => {
        audio.playPowerUp('shield');
        vibrate(14);
      },
      onShieldBreak: () => {
        audio.playShieldBreak();
        vibrate(24);
      },
      onMagnetGain: () => {
        audio.playPowerUp('magnet');
        vibrate(14);
      },
      onComet: () => {
        audio.playComet();
        vibrate(20);
      },
      onDash: () => {
        audio.playDash();
        vibrate(14);
      },
      onDashDenied: () => {
        vibrate(10);
        setDashDenied(true);
        window.setTimeout(() => setDashDenied(false), 230);
      },
      onShatter: (combo) => {
        audio.playShatter(combo);
        vibrate(22);
      },
      onNearMiss: () => {
        audio.playNearMiss();
      },
      onPhaseUp: () => {
        audio.playPhaseUp();
      },
      onGameOver: (finalScore, shatters) => {
        audio.playGameOver();
        vibrate(35);
        const prev = recordRef.current;
        const prevBest = prev.best2 ?? prev.best;
        const isNew = finalScore > prevBest;
        setNewBest(isNew);
        const nextBest = Math.max(prevBest, finalScore);
        setRecord({
          ...prev,
          best: Math.max(prev.best, finalScore),
          best2: nextBest,
          games: prev.games + 1,
          bestShatters: Math.max(prev.bestShatters, shatters)
        });
        if (finalScore > 0) {
          void submitGameScore('orbit', { score: finalScore });
        }
        syncSnapshot();
      }
    });
  }, [setRecord, syncSnapshot]);

  // Main animation loop + responsive DPR canvas + live theme/skin observer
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

    let cssSize = 420;
    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      cssSize = Math.max(200, Math.round(rect.width));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssSize * dpr);
      canvas.height = Math.round(cssSize * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paletteRef.current = resolveOrbitPalette(stage);
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(stage);

    const refreshPalette = () => {
      paletteRef.current = resolveOrbitPalette(stage);
    };
    const themeObserver = new MutationObserver(refreshPalette);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-skin', 'style']
    });

    let raf = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      engine.step(dt);
      const palette = paletteRef.current ?? resolveOrbitPalette(stage);
      renderOrbitFrame(ctx, cssSize, engine, palette, reducedMotionRef.current);

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.06) {
        uiSyncAccum = 0;
        setSnap(engine.getSnapshot());
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  // Auto-pause when tab loses visibility
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && engineRef.current?.phase === 'playing') {
        engineRef.current.pause();
        syncSnapshot();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [syncSnapshot]);

  const handleStart = useCallback(() => {
    setNewBest(false);
    engineRef.current?.start();
    syncSnapshot();
  }, [syncSnapshot]);

  const handleSwitch = useCallback(
    (direction: 1 | -1 = 1) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (engine.phase === 'idle') {
        handleStart();
        return;
      }
      if (engine.phase === 'playing') {
        engine.switchLane(direction);
        syncSnapshot();
      }
    },
    [handleStart, syncSnapshot]
  );

  const handleDash = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || engine.phase !== 'playing') return;
    engine.triggerDash();
    syncSnapshot();
  }, [syncSnapshot]);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.phase === 'playing' || engine.phase === 'paused') {
      engine.togglePause();
      syncSnapshot();
    }
  }, [syncSnapshot]);

  const handleRestart = useCallback(() => {
    handleStart();
  }, [handleStart]);

  useEffect(() => {
    if (paused && engineRef.current?.phase === 'playing') {
      engineRef.current.togglePause();
      syncSnapshot();
    }
  }, [paused, syncSnapshot]);

  useEffect(() => {
    onStatusChange?.(snap.score > 0 ? `${snap.score} 分` : '');
  }, [snap.score, onStatusChange]);

  // Keyboard shortcuts (Space/ArrowUp = cyclic jump, ArrowDown = reverse jump, Shift/J/Enter = dash, P/Esc = pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (engineRef.current?.phase === 'over') {
          handleStart();
        } else {
          handleSwitch(1);
        }
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        if (engineRef.current?.phase === 'over') {
          handleStart();
        } else {
          handleSwitch(-1);
        }
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyJ' || e.code === 'Enter') {
        if (engineRef.current?.phase === 'playing') {
          e.preventDefault();
          handleDash();
        } else if (e.code === 'Enter' && (engineRef.current?.phase === 'idle' || engineRef.current?.phase === 'over')) {
          e.preventDefault();
          handleStart();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (engineRef.current?.phase === 'playing' || engineRef.current?.phase === 'paused') {
          e.preventDefault();
          handleTogglePause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDash, handleStart, handleSwitch, handleTogglePause]);

  // Canvas pointer gestures: instant tap = cyclic jump + ripple, swipe > 26px = dash, right-click = dash
  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const unit = rect.width * 0.46;
    if (unit > 0) {
      const nx = (e.clientX - rect.left - rect.width / 2) / unit;
      const ny = (e.clientY - rect.top - rect.height / 2) / unit;
      engineRef.current?.addTapRipple(nx, ny);
    }

    if (e.button === 2) {
      e.preventDefault();
      handleDash();
      return;
    }
    if (snap.phase !== 'playing') return;
    pointerStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, swiped: false };
    handleSwitch(1);
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId || start.swiped) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dx * dx + dy * dy >= SWIPE_THRESHOLD * SWIPE_THRESHOLD) {
      start.swiped = true;
      handleDash();
    }
  };

  const onCanvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerStartRef.current?.id === e.pointerId) {
      pointerStartRef.current = null;
    }
  };

  const dashReady = snap.dashEnergy >= 0.999 && !snap.dashing && snap.phase === 'playing';
  const dashFill = snap.dashing ? 1 : snap.dashEnergy;
  const modeBest = record.best2 ?? record.best;
  const displayBest = Math.max(modeBest, snap.score);

  return (
    <div className={styles.root} data-layout={mode === 'embedded' ? 'embedded' : 'page'}>
      {/* Compact Icon-Led Top HUD */}
      <div className={styles.hud}>
        <div className={styles.hudStats}>
          <span className={styles.pill} aria-label={`最高分 ${displayBest}`}>
            <Icon name="star-filled" size="sm" tone="primary" />
            <span className={styles.pillValue}>{displayBest}</span>
          </span>
          {snap.phase === 'playing' && snap.coins > 0 ? (
            <span className={`${styles.pill} ${styles.pillCoin}`} aria-label={`星币 ${snap.coins}`}>
              <Icon name="star-filled" size="sm" className={styles.coinGlyph} />
              <span>{snap.coins}</span>
            </span>
          ) : null}
          {snap.phase === 'playing' && snap.combo >= 2 ? (
            <span className={`${styles.pill} ${styles.pillCombo}`} aria-label={`连击 ${snap.combo} 倍`}>
              ×{snap.combo}
            </span>
          ) : null}
          {snap.phase === 'playing' && snap.shielded ? (
            <span className={`${styles.pill} ${styles.pillShield}`} aria-label="护盾生效" title="护盾">
              <Icon name="safety-certificate" size="sm" />
            </span>
          ) : null}
          {snap.phase === 'playing' && snap.magnetRatio > 0 ? (
            <span className={`${styles.pill} ${styles.pillMagnet}`} aria-label="星磁生效" title="星磁">
              <Icon name="aim" size="sm" />
            </span>
          ) : null}
        </div>

        <div className={styles.hudActions}>
          <Button
            size="sm"
            variant="ghost"
            aria-label={soundOn ? '关闭音效' : '开启音效'}
            aria-pressed={soundOn}
            icon={<Icon name={soundOn ? 'audio' : 'audio-muted'} />}
            onClick={() => setSoundOn((v) => !v)}
          />
          {snap.phase === 'playing' || snap.phase === 'paused' ? (
            <Button
              size="sm"
              variant="ghost"
              aria-label={snap.phase === 'paused' ? '继续' : '暂停'}
              icon={<Icon name={snap.phase === 'paused' ? 'caret-right-filled' : 'pause'} />}
              onClick={handleTogglePause}
            />
          ) : null}
          {snap.phase !== 'idle' ? (
            <Button
              size="sm"
              variant="ghost"
              aria-label="重新开始"
              icon={<Icon name="reload" />}
              onClick={handleRestart}
            />
          ) : null}
        </div>
      </div>

      {/* 1:1 星环舞台。手机上由外层槽位把正方形撑到剩余视口 */}
      <div className={styles.stageSlot}>
      <div ref={stageRef} className={styles.stageWrap}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={onCanvasPointerUp}
          onPointerCancel={onCanvasPointerUp}
          onContextMenu={(e) => e.preventDefault()}
        />

        {/* Idle Overlay — minimal, visual-first */}
        {snap.phase === 'idle' ? (
          <div className={styles.overlay}>
            <div className={styles.idleCenter}>
              <Button
                variant="primary"
                size="lg"
                icon={<Icon name="caret-right-filled" />}
                onClick={handleStart}
              >
                开始
              </Button>
              <div className={styles.visualHints} aria-hidden="true">
                <span className={styles.hintChip}>
                  <Icon name="swap" size="sm" tone="primary" />
                  <span>双轨跃迁</span>
                </span>
                <span className={styles.hintDivider} />
                <span className={styles.hintChip}>
                  <Icon name="thunderbolt-filled" size="sm" tone="danger" />
                  <span className={styles.hintCrystal} />
                  <span>破障</span>
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* Paused Overlay */}
        {snap.phase === 'paused' ? (
          <div className={`${styles.overlay} ${styles.overlayBackdrop}`}>
            <Button
              variant="primary"
              size="lg"
              icon={<Icon name="caret-right-filled" />}
              onClick={handleTogglePause}
            >
              继续
            </Button>
          </div>
        ) : null}

        {/* Game Over Overlay */}
        {snap.phase === 'over' ? (
          <div className={`${styles.overlay} ${styles.overlayBackdrop}`}>
            <div className={styles.resultCard}>
              {newBest ? (
                <span className={styles.newBestBadge}>
                  <Icon name="star-filled" size="sm" />
                  <span>新纪录</span>
                </span>
              ) : null}
              <p className={styles.resultScore}>{snap.score}</p>
              <div className={styles.resultMeta}>
                <span className={styles.resultMetric} title="最高连击">
                  <Icon name="rocket" size="sm" tone="primary" />
                  <span>×{snap.maxCombo}</span>
                </span>
                <span className={styles.resultMetric} title="星币">
                  <Icon name="star-filled" size="sm" className={styles.coinGlyph} />
                  <span>{snap.coins}</span>
                </span>
                <span className={styles.resultMetric} title="破障数">
                  <Icon name="thunderbolt-filled" size="sm" tone="danger" />
                  <span>{snap.shatters}</span>
                </span>
              </div>
              <div className={styles.resultActions}>
                <Button
                  variant="primary"
                  size="md"
                  icon={<Icon name="reload" />}
                  onClick={handleRestart}
                >
                  再来
                </Button>
                <ShareResultButton
                  payload={{ kind: 'score', game: 'orbit', score: snap.score }}
                  onShareScore={onShareScore}
                  size="md"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
      </div>

      {/* Dual-Thumb Tactile Control Deck (zero-latency pointerdown + multi-touch) */}
      <div className={styles.deck} role="group" aria-label="星轨控制">
        <div className={styles.pad} data-pressed={switchPressed || undefined}>
          <Button
            variant="ghost"
            data-ui-surface
            className={styles.padTrigger}
            aria-label="循环跳跃轨道"
            onPointerDown={(e) => {
              e.preventDefault();
              setSwitchPressed(true);
              handleSwitch(1);
            }}
            onPointerUp={() => setSwitchPressed(false)}
            onPointerLeave={() => setSwitchPressed(false)}
            onPointerCancel={() => setSwitchPressed(false)}
            onClick={(e) => {
              if (e.detail === 0) handleSwitch(1);
            }}
          >
            <LaneGlyph lane={snap.lane} />
            <span>跃轨</span>
            <kbd className={styles.keyCap}>Space</kbd>
          </Button>
        </div>

        <div
          className={styles.pad}
          data-pressed={dashPressed || undefined}
          data-ready={dashReady || undefined}
          data-dashing={snap.dashing || undefined}
          data-denied={dashDenied || undefined}
        >
          <div
            className={styles.padFill}
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, dashFill))})` }}
            aria-hidden="true"
          />
          <Button
            variant="ghost"
            data-ui-surface
            className={styles.padTrigger}
            aria-label="冲刺破障"
            disabled={snap.phase !== 'playing'}
            onPointerDown={(e) => {
              if (snap.phase !== 'playing') return;
              e.preventDefault();
              setDashPressed(true);
              handleDash();
            }}
            onPointerUp={() => setDashPressed(false)}
            onPointerLeave={() => setDashPressed(false)}
            onPointerCancel={() => setDashPressed(false)}
            onClick={(e) => {
              if (e.detail === 0) handleDash();
            }}
          >
            <Icon name={dashReady || snap.dashing ? 'thunderbolt-filled' : 'thunderbolt'} size="md" />
            <span>冲刺</span>
            <kbd className={styles.keyCap}>Shift</kbd>
          </Button>
        </div>
      </div>
    </div>
  );
}
