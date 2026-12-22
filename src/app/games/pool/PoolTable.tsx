'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { ShareResultButton } from '../components/ShareResultButton';
import type { GameScorePayload } from '../types';
import { planAiShot, type AiDifficulty } from './ai';
import { poolAudio } from './audio';
import { ballColor, CLOTH_THEMES, cueStyle } from './cues';
import { clothVars, GameKey, hallClass, materialsClass, PoolBall } from './parts';
import { powerToSpeed } from './physics';
import { updateRecord } from './record';
import type { PoolMode } from './PoolLobby';
import { PoolCanvasRenderer } from './renderer';
import {
  choose,
  createGame,
  createPractice,
  placeCue,
  playShot,
  playerName,
  type BallGroup,
  type GameState
} from './rules';
import styles from './pool.module.css';

function groupShort(group: BallGroup) {
  if (group === 'solid') return '全色';
  if (group === 'stripe') return '花色';
  return '';
}

interface BallSlot {
  id: number;
  pocketed: boolean;
  target?: boolean;
}

function groupSlots(game: GameState, group: BallGroup, live: ReadonlySet<number>): BallSlot[] {
  if (!group) return [];
  const ids = group === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  const gone = (id: number) => live.has(id) || !!game.balls.find(b => b.id === id)?.pocketed;
  const slots: BallSlot[] = ids.map(id => ({ id, pocketed: gone(id) }));
  const cleared = slots.every(slot => slot.pocketed);
  slots.push({ id: 8, pocketed: gone(8), target: cleared });
  return slots;
}

interface PlayerStats {
  shots: number;
  pots: number;
  run: number;
  bestRun: number;
}

const EMPTY_STATS: [PlayerStats, PlayerStats] = [
  { shots: 0, pots: 0, run: 0, bestRun: 0 },
  { shots: 0, pots: 0, run: 0, bestRun: 0 }
];

interface ShotBanner {
  key: number;
  tone: 'good' | 'warn' | 'info';
  title: string;
  /** 本杆进袋的球，横幅上直接摆出实物。 */
  balls?: number[];
  sub?: string;
}

function foulReason(message: string) {
  const reason = message.split('：')[1]?.split('。')[0];
  return reason || '';
}

function shortEndReason(message: string): string {
  if (message.includes('获胜')) return '黑八进袋';
  if (message.includes('离台')) return '黑八离台';
  if (message.includes('再次开球')) return '二次开球犯规';
  if (message.includes('不合法')) return '黑八犯规';
  return '本局结束';
}

/** 音效开关用喇叭，避免与语音麦克风混淆。 */
function SpeakerGlyph({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z" fill="currentColor" />
      {muted ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />}
    </svg>
  );
}

export function PoolTable({
  embedded = false,
  mode,
  difficulty,
  cueId,
  clothId,
  guideMode,
  muted,
  onShareScore,
  onClothChange,
  onGuideChange,
  onMutedChange,
  onExit
}: {
  embedded?: boolean;
  mode: PoolMode;
  difficulty: AiDifficulty;
  cueId: string;
  clothId: string;
  guideMode: 'long' | 'short';
  muted: boolean;
  onShareScore?: (payload: GameScorePayload) => void;
  onClothChange: (id: string) => void;
  onGuideChange: (mode: 'long' | 'short') => void;
  onMutedChange: (muted: boolean) => void;
  onExit: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<PoolCanvasRenderer | null>(null);
  const [game, setGame] = useState<GameState>(() => (mode === 'practice' ? createPractice() : createGame()));
  const [rolling, setRolling] = useState(false);
  const [pullPower, setPullPower] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [spin, setSpin] = useState({ x: 0, y: 0 });
  const [spinOpen, setSpinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [livePocketed, setLivePocketed] = useState<ReadonlySet<number>>(() => new Set());
  const [banner, setBanner] = useState<ShotBanner | null>(null);
  const [stats, setStats] = useState<[PlayerStats, PlayerStats]>(EMPTY_STATS);
  const [charging, setCharging] = useState(false);
  const [hintOpen, setHintOpen] = useState(() => {
    try {
      return localStorage.getItem('neon:pool-hint') !== '1';
    } catch {
      return false;
    }
  });

  const rollingRef = useRef(false);
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const recordedRef = useRef(false);
  const bannerKeyRef = useRef(0);
  const latestRef = useRef({ game, spin, cueId, clothId, guideMode, pullPower });
  latestRef.current = { game, spin, cueId, clothId, guideMode, pullPower };

  const isAiTurn = mode === 'ai' && game.current === 1 && !game.practice;
  const cueBall = game.balls.find(b => b.id === 0);
  const canInteract = game.phase === 'aim' && !rolling && !isAiTurn;
  const canShoot = canInteract && !!cueBall && !cueBall.pocketed;

  useEffect(() => {
    const check = () => setIsPortrait(window.innerHeight > window.innerWidth * 1.06);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const renderer = new PoolCanvasRenderer(host, {
      onPlace: (x, z) => {
        setGame(current => {
          const next = placeCue(current, x, z);
          return next === current ? current : next;
        });
      },
      onPocket: id => {
        setLivePocketed(prev => {
          if (prev.has(id)) return prev;
          const next = new Set(prev);
          next.add(id);
          return next;
        });
        try {
          navigator.vibrate?.(id === 0 ? [10, 40, 10] : 14);
        } catch {
          // 部分浏览器禁用震动
        }
      }
    });
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.sync(game, {
      cueId,
      clothId,
      spinX: spin.x,
      spinY: spin.y,
      pullPower,
      guideMode,
      interactive: canInteract
    });
  }, [game, cueId, clothId, spin, pullPower, guideMode, canInteract]);

  const hintOpenRef = useRef(hintOpen);
  hintOpenRef.current = hintOpen;
  const dismissHint = useCallback(() => {
    setHintOpen(false);
    try {
      localStorage.setItem('neon:pool-hint', '1');
    } catch {
      // 忽略隐私模式写入失败
    }
  }, []);

  const nameOf = useCallback(
    (index: number) => (mode === 'ai' ? (index === 0 ? '你' : 'AI') : playerName(index)),
    [mode]
  );

  const deriveBanner = useCallback(
    (prev: GameState, next: GameState, potted: number[], cueDown: boolean, run: number): ShotBanner | null => {
      const key = (bannerKeyRef.current += 1);
      if (prev.practice) {
        if (cueDown) return { key, tone: 'warn', title: '母球落袋', sub: '点击台面摆回母球' };
        if (potted.length === 0) return null;
        return { key, tone: 'good', title: run >= 2 ? `连杆 ×${run}` : '进球', balls: potted };
      }
      if (next.phase === 'choice') return { key, tone: 'warn', title: '开球犯规', sub: `${nameOf(next.current === prev.current ? 1 - prev.current : next.current)}选择处理方式` };
      if (next.message.includes('犯规')) {
        return { key, tone: 'warn', title: `犯规 · ${foulReason(next.message) || '违例'}`, sub: `${nameOf(next.current)}获得自由球` };
      }
      if (prev.isBreak) {
        return next.current === prev.current
          ? { key, tone: 'good', title: '开球进球', balls: potted, sub: '继续击球' }
          : { key, tone: 'info', title: '开球合法', sub: `换${nameOf(next.current)}击球` };
      }
      if (next.message.includes('选定')) {
        const group = groupShort(next.groups[prev.current]);
        return { key, tone: 'good', title: `选定${group}`, balls: potted, sub: '继续击球' };
      }
      if (next.current === prev.current && potted.length > 0) {
        return { key, tone: 'good', title: run >= 2 ? `连杆 ×${run}` : '漂亮进球', balls: potted };
      }
      return { key, tone: 'info', title: `换${nameOf(next.current)}击球`, balls: potted, sub: potted.length ? '进袋但非己方球' : undefined };
    },
    [nameOf]
  );

  const executeShot = useCallback((powerValue: number, override?: { angle?: number; spinX?: number; spinY?: number }) => {
    const renderer = rendererRef.current;
    const current = latestRef.current;
    if (!renderer || rollingRef.current || current.game.phase !== 'aim') return;
    const cue = current.game.balls.find(b => b.id === 0);
    if (!cue || cue.pocketed) return;

    const clampedPower = Math.max(0.05, Math.min(1, powerValue));
    const angle = override?.angle ?? renderer.getAim();
    const spinX = override?.spinX ?? current.spin.x;
    const spinY = override?.spinY ?? current.spin.y;

    const result = playShot(current.game, {
      angle,
      speed: powerToSpeed(clampedPower),
      offsetX: spinX,
      offsetY: spinY,
      elevation: 0
    });
    if (!result.simulation) return;

    rollingRef.current = true;
    setRolling(true);
    setPullPower(0);
    setPulling(false);
    setCharging(false);
    setSpinOpen(false);
    setSettingsOpen(false);
    setBanner(null);
    if (hintOpenRef.current) dismissHint();

    const prev = current.game;
    const potted = result.simulation.pocketed.filter(id => id >= 1 && id <= 15);
    const cueDown = result.simulation.pocketed.includes(0);
    const shooter = prev.current;

    renderer.play(result.simulation, clampedPower, () => {
      rollingRef.current = false;
      const next = result.state;
      setGame(next);
      setRolling(false);
      setSpin({ x: 0, y: 0 });
      setLivePocketed(new Set());

      // Per-player shot stats and consecutive-pot runs
      const keepsTurn = next.current === shooter && potted.length > 0;
      const nextStats = statsRef.current.map(item => ({ ...item })) as [PlayerStats, PlayerStats];
      const me = nextStats[shooter];
      me.shots += 1;
      me.pots += potted.length;
      me.run = keepsTurn || (prev.practice && potted.length > 0) ? me.run + 1 : 0;
      me.bestRun = Math.max(me.bestRun, me.run);
      setStats(nextStats);

      if (next.phase === 'over') {
        setBanner(null);
        return;
      }
      setBanner(deriveBanner(prev, next, potted, cueDown, me.run));
    });
  }, [deriveBanner, dismissHint]);

  // Shot banner auto-dismiss
  useEffect(() => {
    if (!banner) return undefined;
    const timer = window.setTimeout(() => setBanner(null), banner.tone === 'warn' ? 2200 : 1600);
    return () => window.clearTimeout(timer);
  }, [banner]);

  // Persist career record once per finished match
  useEffect(() => {
    if (game.phase !== 'over' || game.practice || recordedRef.current) return;
    recordedRef.current = true;
    const s0 = statsRef.current[0];
    const s1 = statsRef.current[1];
    updateRecord(record => ({
      aiWins: record.aiWins + (mode === 'ai' && game.winner === 0 ? 1 : 0),
      aiLosses: record.aiLosses + (mode === 'ai' && game.winner !== 0 ? 1 : 0),
      pvpGames: record.pvpGames + (mode === 'pvp' ? 1 : 0),
      bestRun: Math.max(record.bestRun, s0.bestRun, mode === 'pvp' ? s1.bestRun : 0),
      totalPots: record.totalPots + s0.pots + (mode === 'pvp' ? s1.pots : 0)
    }));
  }, [game.phase, game.practice, game.winner, mode]);

  // AI Turn orchestration
  const gamePhase = game.phase;
  const gameCurrent = game.current;
  const gameChoiceKind = game.choice?.kind;
  useEffect(() => {
    if (mode !== 'ai' || rolling) return undefined;

    if (gamePhase === 'choice' && gameCurrent === 0) {
      setAiThinking(true);
      const timer = window.setTimeout(() => {
        setAiThinking(false);
        setGame(curr => choose(curr, curr.choice?.kind === 'break-eight' ? 'as-is' : 'take'));
      }, 800);
      return () => window.clearTimeout(timer);
    }

    if (gamePhase !== 'aim' || gameCurrent !== 1) {
      setAiThinking(false);
      return undefined;
    }

    setAiThinking(true);
    let cancelled = false;
    let rafId = 0;

    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const plan = planAiShot(latestRef.current.game, difficulty);

      if (plan.place) {
        setGame(curr => placeCue(curr, plan.place!.x, plan.place!.z));
      }

      const renderer = rendererRef.current;
      if (!renderer) return;

      const startAngle = renderer.getAim();
      let diff = plan.angle - startAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const aimDuration = 500;
      const pullDuration = 360;
      const t0 = performance.now();

      const animateAi = (now: number) => {
        if (cancelled) return;
        const dt = now - t0;
        if (dt < aimDuration) {
          const k = 1 - Math.pow(1 - dt / aimDuration, 3);
          renderer.setAim(startAngle + diff * k);
          rafId = requestAnimationFrame(animateAi);
          return;
        }
        renderer.setAim(plan.angle);
        const pt = dt - aimDuration;
        if (pt < pullDuration) {
          const k = pt / pullDuration;
          setPullPower(plan.power * k);
          rafId = requestAnimationFrame(animateAi);
          return;
        }
        setAiThinking(false);
        executeShot(plan.power, { angle: plan.angle, spinX: plan.spinX, spinY: plan.spinY });
      };

      rafId = requestAnimationFrame(animateAi);
    }, 520);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      cancelAnimationFrame(rafId);
    };
  }, [mode, difficulty, gamePhase, gameCurrent, gameChoiceKind, rolling, executeShot]);

  // Keyboard: arrows aim (Shift = fine), hold Space to charge & release to shoot, Esc cancels
  const chargeRef = useRef<{ t0: number; raf: number } | null>(null);
  const stopCharge = useCallback(() => {
    const charge = chargeRef.current;
    if (charge) cancelAnimationFrame(charge.raf);
    chargeRef.current = null;
    setCharging(false);
  }, []);

  useEffect(() => {
    const isField = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON');
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isField(event.target)) return;
      if (event.key === 'Escape') {
        setSpinOpen(false);
        setSettingsOpen(false);
        if (chargeRef.current) {
          stopCharge();
          setPullPower(0);
        }
        return;
      }
      if (!canInteract) return;
      const renderer = rendererRef.current;
      if (!renderer) return;
      const step = event.shiftKey ? 0.002 : 0.012;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        renderer.nudgeAim(-step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        renderer.nudgeAim(step);
      } else if (event.key === ' ') {
        event.preventDefault();
        if (!canShoot || event.repeat || chargeRef.current) return;
        const t0 = performance.now();
        const tick = (now: number) => {
          const charge = chargeRef.current;
          if (!charge) return;
          // Ping-pong 0 → 100% → 0 every 2.4s so players can time their release
          const phase = ((now - t0) / 1200) % 2;
          setPullPower(phase <= 1 ? phase : 2 - phase);
          charge.raf = requestAnimationFrame(tick);
        };
        chargeRef.current = { t0, raf: requestAnimationFrame(tick) };
        setCharging(true);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== ' ' || !chargeRef.current) return;
      event.preventDefault();
      stopCharge();
      const power = latestRef.current.pullPower;
      if (power >= 0.06) executeShot(power);
      else setPullPower(0);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [canInteract, canShoot, executeShot, stopCharge]);

  useEffect(() => () => stopCharge(), [stopCharge]);

  const restart = useCallback(() => {
    rollingRef.current = false;
    setRolling(false);
    setPullPower(0);
    setPulling(false);
    setSpin({ x: 0, y: 0 });
    setAiThinking(false);
    setSettingsOpen(false);
    setBanner(null);
    setStats(EMPTY_STATS);
    setLivePocketed(new Set());
    stopCharge();
    recordedRef.current = false;
    setGame(mode === 'practice' ? createPractice() : createGame());
    rendererRef.current?.resetAim(0);
  }, [mode, stopCharge]);

  // --- Pull-to-Shoot Power Gauge ---
  const powerDragRef = useRef<{ pointerId: number; startPos: number; span: number } | null>(null);

  const onPowerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canShoot) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const span = isPortrait ? Math.max(120, rect.width - 36) : Math.max(140, rect.height - 36);
    const startPos = isPortrait ? event.clientX : event.clientY;
    powerDragRef.current = { pointerId: event.pointerId, startPos, span };
    setPulling(true);
    setPullPower(0.02);
  };

  const onPowerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = powerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = isPortrait ? event.clientX - drag.startPos : event.clientY - drag.startPos;
    const ratio = Math.max(0, Math.min(1, delta / drag.span));
    setPullPower(ratio);
  };

  const onPowerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = powerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    powerDragRef.current = null;
    const finalPower = latestRef.current.pullPower;
    setPulling(false);
    if (finalPower >= 0.06) {
      try {
        navigator.vibrate?.(Math.round(8 + finalPower * 22));
      } catch {
        // 部分浏览器禁用震动
      }
      executeShot(finalPower);
    } else {
      setPullPower(0);
    }
  };

  // --- Fine-Aim Wheel ---
  const fineDragRef = useRef<{ pointerId: number; lastPos: number } | null>(null);
  const fineRollRef = useRef(0);

  const onFineDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    fineDragRef.current = {
      pointerId: event.pointerId,
      lastPos: isPortrait ? event.clientX : event.clientY
    };
  };

  const onFineMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = fineDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pos = isPortrait ? event.clientX : event.clientY;
    const delta = pos - drag.lastPos;
    drag.lastPos = pos;
    rendererRef.current?.nudgeAim(delta * 0.0014);
    // Knurled wheel turns under the finger
    fineRollRef.current += delta;
    event.currentTarget.style.setProperty('--roll', `${fineRollRef.current}px`);
  };

  const onFineUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = fineDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    fineDragRef.current = null;
  };

  // --- Spin Pad ---
  const updateSpinFromPointer = (clientX: number, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const len = Math.hypot(x, y);
    const maxR = 0.84;
    const scale = len > maxR ? maxR / len : 1;
    setSpin({ x: x * scale, y: y * scale });
  };

  const p1Name = mode === 'ai' ? '你' : playerName(0);
  const p2Name = mode === 'ai' ? 'AI' : playerName(1);
  const p1Group = groupShort(game.groups[0]);
  const p2Group = groupShort(game.groups[1]);
  const p1Slots = useMemo(() => groupSlots(game, game.groups[0], livePocketed), [game, livePocketed]);
  const p2Slots = useMemo(() => groupSlots(game, game.groups[1], livePocketed), [game, livePocketed]);
  const practiceRemaining = useMemo(
    () => game.balls.filter(b => b.id !== 0 && !b.pocketed && !livePocketed.has(b.id)).length,
    [game, livePocketed]
  );

  // Ultra-concise badge only when needed (keeps table clean!)
  const statusBadge = useMemo(() => {
    if (rolling || banner) return '';
    if (aiThinking) return 'AI 思考中';
    if (charging) return '松开空格出杆';
    if (game.practice) return game.ballInHand ? '拖动母球摆放' : '';
    if (game.isBreak) return game.ballInHand === 'kitchen' && !isAiTurn ? '开球 · 可在线后拖动母球' : '开球';
    if (game.ballInHand && !isAiTurn) return game.ballInHand === 'kitchen' ? '线后自由球 · 拖动母球' : '自由球 · 拖动母球';
    return '';
  }, [rolling, banner, aiThinking, charging, game, isAiTurn]);

  const hasSpin = Math.hypot(spin.x, spin.y) > 0.04;
  const cueMeta = cueStyle(cueId);
  const powerPct = Math.round(pullPower * 100);
  const powerLevel = powerPct >= 85 ? 'max' : powerPct >= 55 ? 'high' : 'low';
  const activeRun = stats[game.current]?.run ?? 0;
  const playerWon = game.winner === 0;
  const celebrate = mode !== 'ai' || playerWon;

  const renderPlayerSlot = (index: number) => {
    const name = index === 0 ? p1Name : p2Name;
    const group = index === 0 ? p1Group : p2Group;
    const slots = index === 0 ? p1Slots : p2Slots;
    const active = game.current === index && game.phase !== 'over';
    const thinking = active && aiThinking && mode === 'ai' && index === 1;
    return (
      <div
        className={styles.playerSlot}
        data-side={index === 1 ? 'right' : undefined}
        data-active={active || undefined}
      >
        <div className={styles.playerHeader}>
          <span className={styles.playerName}>{name}</span>
          <span className={styles.groupTag}>{group || (game.isBreak ? '待开球' : '未分组')}</span>
          {thinking ? (
            <span className={styles.thinkingDots} aria-label="AI 思考中">
              <span />
              <span />
              <span />
            </span>
          ) : active && activeRun >= 2 ? (
            <span className={styles.runTag}>连杆 {activeRun}</span>
          ) : null}
        </div>
        <div className={styles.ballTray} aria-label={slots.length ? `${name}目标球` : undefined}>
          {slots.length > 0
            ? slots.map(slot => (
                <span
                  key={slot.id}
                  className={styles.traySlot}
                  data-pocketed={slot.pocketed || undefined}
                  data-target={slot.target || undefined}
                  data-eight={slot.id === 8 || undefined}
                  title={slot.pocketed ? `${slot.id} 号已进袋` : `${slot.id} 号`}
                >
                  <PoolBall id={slot.id} label={slot.pocketed ? `${slot.id} 号已进袋` : `${slot.id} 号`} />
                </span>
              ))
            : Array.from({ length: 8 }, (_, hole) => <span key={hole} className={styles.traySlot} aria-hidden="true" />)}
        </div>
      </div>
    );
  };

  const spinPopoverContent = (
    <div className={`${materialsClass} ${styles.spinPopover}`}>
      <div className={styles.spinCompass}>
        <span className={styles.spinDirTop} aria-hidden="true">高</span>
        <span className={styles.spinDirBottom} aria-hidden="true">低</span>
        <span className={styles.spinDirLeft} aria-hidden="true">左</span>
        <span className={styles.spinDirRight} aria-hidden="true">右</span>
        <div
          className={styles.spinPadLarge}
          role="application"
          aria-label="母球击点"
          onPointerDown={event => {
            event.currentTarget.setPointerCapture(event.pointerId);
            updateSpinFromPointer(event.clientX, event.clientY, event.currentTarget);
          }}
          onPointerMove={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              updateSpinFromPointer(event.clientX, event.clientY, event.currentTarget);
            }
          }}
        >
          <span className={styles.spinAxisH} aria-hidden="true" />
          <span className={styles.spinAxisV} aria-hidden="true" />
          <span
            className={styles.spinDotLarge}
            style={{
              left: `${(spin.x + 1) * 50}%`,
              top: `${(-spin.y + 1) * 50}%`
            }}
          />
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        block
        disabled={!hasSpin}
        onClick={() => setSpin({ x: 0, y: 0 })}
      >
        归中
      </Button>
    </div>
  );

  const settingsPopoverContent = (
    <div className={styles.settingsPopover}>
      <div className={styles.settingsRow}>
        <span className="text-caption text-foreground-secondary">台呢</span>
        <div className="flex items-center gap-1.5">
          {CLOTH_THEMES.map(theme => (
            <Button
              key={theme.id}
              size="sm"
              variant={theme.id === clothId ? 'primary' : 'ghost'}
              iconOnly
              aria-label={theme.name}
              aria-pressed={theme.id === clothId}
              title={theme.name}
              onClick={() => onClothChange(theme.id)}
            >
              <span
                className={styles.clothDotSmall}
                style={{ background: theme.feltCenter }}
                aria-hidden="true"
              />
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.settingsRow}>
        <span className="text-caption text-foreground-secondary">辅助线</span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={guideMode === 'long' ? 'primary' : 'outline'}
            aria-pressed={guideMode === 'long'}
            onClick={() => onGuideChange('long')}
          >
            长
          </Button>
          <Button
            size="sm"
            variant={guideMode === 'short' ? 'primary' : 'outline'}
            aria-pressed={guideMode === 'short'}
            onClick={() => onGuideChange('short')}
          >
            短
          </Button>
        </div>
      </div>

      {game.practice && (
        <Button
          size="sm"
          block
          onClick={() => {
            setGame(curr => ({ ...curr, ballInHand: 'table' }));
            setSettingsOpen(false);
          }}
        >
          摆母球
        </Button>
      )}
    </div>
  );

  const statusSign = statusBadge ? (
    <div className={styles.statusSign} role="status" aria-live="polite">{statusBadge}</div>
  ) : null;

  return (
    <div
      className={`${hallClass} ${styles.tableScreen} ${embedded ? styles.tableScreenEmbedded : ''}`}
      data-embedded={embedded || undefined}
      data-portrait={isPortrait || undefined}
      style={clothVars(clothId)}
    >
      <header className={styles.hudTop}>
        <div className={styles.hudGroup}>
          <GameKey shape="round" icon={<Icon name="left" size="sm" />} aria-label="返回大厅" onClick={onExit} />
          <GameKey
            shape="round"
            icon={<SpeakerGlyph muted={muted} />}
            aria-label={muted ? '开启音效' : '静音'}
            aria-pressed={muted}
            onClick={() => onMutedChange(!muted)}
          />
        </div>

        {isPortrait ? <div className={styles.hudStatus}>{statusSign}</div> : null}

        {/* Center Match Scoreboard */}
        {game.practice ? (
          <div className={styles.scoreboard} data-practice="">
            <span className={styles.playerName}>自由练习</span>
            <dl className={styles.counters}>
              <div>
                <dt>余球</dt>
                <dd>{practiceRemaining}</dd>
              </div>
              <div>
                <dt>进球</dt>
                <dd>{stats[0].pots}</dd>
              </div>
              <div>
                <dt>连杆</dt>
                <dd>{stats[0].bestRun}</dd>
              </div>
            </dl>
            <GameKey
              className={styles.placeKey}
              disabled={!canInteract}
              onClick={() => setGame(curr => ({ ...curr, ballInHand: 'table' }))}
            >
              摆母球
            </GameKey>
          </div>
        ) : (
          <div className={styles.scoreboard} aria-label="对局比分">
            {renderPlayerSlot(0)}
            <span className={styles.turnMedal} data-turn={game.phase === 'over' ? undefined : game.current} aria-hidden="true">
              <PoolBall id={8} />
            </span>
            {renderPlayerSlot(1)}
          </div>
        )}

        <div className={styles.hudGroup} data-side="right">
          <GameKey shape="round" icon={<Icon name="reload" size="sm" />} aria-label="重新开局" onClick={restart} />
          <Popover
            trigger="click"
            placement="bottomRight"
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            radius="lg"
            fitViewport
            boundaryPadding={12}
            width="min(232px, calc(100vw - 24px))"
            content={settingsPopoverContent}
          >
            <GameKey shape="round" icon={<Icon name="setting" size="sm" />} aria-label="设置" aria-expanded={settingsOpen} />
          </Popover>
        </div>
      </header>

      {/* Main Stage: Complete Table Canvas + Dedicated Controls Dock */}
      <div className={styles.tableBody}>
        <div className={styles.stageWrap}>
          {!isPortrait ? statusSign : null}
          {banner && (
            <div key={banner.key} className={styles.shotBanner} data-tone={banner.tone} role="status" aria-live="polite">
              <span className={styles.shotBannerTitle}>{banner.title}</span>
              {banner.balls?.length || banner.sub ? (
                <span className={styles.shotBannerSub}>
                  {banner.balls?.map(id => <PoolBall key={id} id={id} label={`${id} 号`} />)}
                  {banner.sub}
                </span>
              ) : null}
            </div>
          )}
          {hintOpen && canInteract && (
            <div className={styles.coachCard} role="note">
              <div className={styles.coachItems}>
                <span><Icon name="aim" size="sm" /> 点按 / 拖动台面瞄准</span>
                <span><Icon name="drag" size="sm" /> 拖动球杆或微调轮细调</span>
                <span><Icon name="thunderbolt" size="sm" /> {isPortrait ? '向右' : '向下'}拉动拉杆蓄力，松手出杆</span>
                <span className={styles.coachDesktop}><Icon name="desktop" size="sm" /> 键盘：← → 瞄准，按住空格蓄力</span>
              </div>
              <GameKey tone="brass" onClick={dismissHint}>知道了</GameKey>
            </div>
          )}
          <div ref={hostRef} className={styles.canvasStage} />
        </div>

        {/* Dedicated Controls Dock */}
        <aside className={styles.controlDock} aria-label="击球控制">
          <Popover
            trigger="click"
            placement={isPortrait ? 'topLeft' : 'leftTop'}
            open={spinOpen}
            onOpenChange={setSpinOpen}
            radius="lg"
            fitViewport
            boundaryPadding={12}
            width="min(216px, calc(100vw - 24px))"
            content={spinPopoverContent}
          >
            <Button
              variant="ghost"
              data-ui-surface=""
              className={styles.spinTrigger}
              aria-label="调整母球击点"
              aria-expanded={spinOpen}
              disabled={!canInteract}
            >
              <span className={styles.spinSocket}>
                <span className={styles.spinBallMini}>
                  <span
                    className={styles.spinDotMini}
                    style={{
                      left: `${(spin.x + 1) * 50}%`,
                      top: `${(-spin.y + 1) * 50}%`
                    }}
                  />
                </span>
              </span>
            </Button>
          </Popover>

          <div
            className={styles.fineWheel}
            role="slider"
            aria-label="微调瞄准"
            aria-valuemin={-180}
            aria-valuemax={180}
            aria-valuenow={0}
            aria-disabled={!canInteract}
            onPointerDown={onFineDown}
            onPointerMove={onFineMove}
            onPointerUp={onFineUp}
            onPointerCancel={onFineUp}
          >
            <span className={styles.fineLabel}>微调</span>
            <span className={styles.fineDrum} aria-hidden="true" />
          </div>

          <div
            className={styles.powerGauge}
            data-disabled={!canShoot || undefined}
            data-pulling={pulling || charging || undefined}
            data-level={pullPower > 0 ? powerLevel : undefined}
            role="slider"
            aria-label="蓄力拉杆"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={powerPct}
            aria-disabled={!canShoot}
            style={{ '--power': pullPower } as CSSProperties}
            onPointerDown={onPowerDown}
            onPointerMove={onPowerMove}
            onPointerUp={onPowerUp}
            onPointerCancel={onPowerUp}
          >
            <span className={styles.powerLamps} aria-hidden="true" />
            <span className={styles.powerLamps} data-lit="" aria-hidden="true" />
            <span
              className={styles.powerCue}
              aria-hidden="true"
              style={{
                '--cue-tip': cueMeta.tip,
                '--cue-ferrule': cueMeta.ferrule,
                '--cue-shaft': cueMeta.shaft,
                '--cue-mid': cueMeta.shaftMid,
                '--cue-ring': cueMeta.ring,
                '--cue-wrap': cueMeta.wrap,
                '--cue-butt': cueMeta.butt
              } as CSSProperties}
            />
            <span className={styles.powerBadge}>
              {pulling || charging ? (powerPct < 6 ? (pulling ? '取消' : '0%') : `${powerPct}%`) : '拉杆'}
            </span>
          </div>
        </aside>
      </div>

      {/* Break Foul Choice Modal */}
      {game.phase === 'choice' && !(mode === 'ai' && game.current === 0) && (
        <div className={styles.overlay}>
          <div className={styles.resultCard} role="dialog" aria-modal="true" aria-label="开球犯规">
            <h2 className={styles.resultTitle}>开球犯规</h2>
            <div className={styles.choiceActions}>
              {game.choice?.kind === 'break' && (
                <>
                  <GameKey tone="brass" onClick={() => setGame(curr => choose(curr, 'take'))}>自由球接打</GameKey>
                  <GameKey onClick={() => setGame(curr => choose(curr, 'self'))}>我来重开</GameKey>
                  <GameKey onClick={() => setGame(curr => choose(curr, 'again'))}>对方重开</GameKey>
                </>
              )}
              {game.choice?.kind === 'break-eight' && (
                <>
                  <GameKey tone="brass" onClick={() => setGame(curr => choose(curr, 'as-is'))}>原位继续</GameKey>
                  <GameKey onClick={() => setGame(curr => choose(curr, 'kitchen'))}>线后自由球</GameKey>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {game.phase === 'over' && (
        <div className={styles.overlay} data-win={celebrate || undefined}>
          {celebrate ? (
            <div className={styles.confetti} aria-hidden="true">
              {Array.from({ length: 18 }, (_, index) => (
                <i
                  key={index}
                  style={{
                    left: `${(index * 37) % 100}%`,
                    background: ballColor((index % 7) + 1),
                    animationDelay: `${(index % 6) * 0.22}s`,
                    animationDuration: `${2.4 + (index % 5) * 0.35}s`
                  }}
                />
              ))}
            </div>
          ) : null}
          <div className={styles.resultCard} role="dialog" aria-modal="true" aria-label="本局结果">
            <div className={styles.resultEmblem} data-win={celebrate || undefined} aria-hidden="true">
              <PoolBall id={8} />
            </div>
            <h2 className={styles.resultTitle}>
              {mode === 'ai'
                ? playerWon ? '你赢了' : 'AI 获胜'
                : `${game.winner === 0 ? p1Name : p2Name}获胜`}
            </h2>
            <span className={styles.resultReason}>{shortEndReason(game.message)}</span>
            <div className={styles.resultStats} aria-label="本局数据">
              <div className={styles.resultStatsHead}>
                <span>{p1Name}</span>
                <span>{p2Name}</span>
              </div>
              {([
                ['出杆', stats[0].shots, stats[1].shots],
                ['进球', stats[0].pots, stats[1].pots],
                ['最长连杆', stats[0].bestRun, stats[1].bestRun]
              ] as const).map(([label, a, b]) => (
                <div key={label} className={styles.resultStatsRow} style={{ '--share': a + b > 0 ? a / (a + b) : 0.5 } as CSSProperties}>
                  <b data-lead={a > b || undefined}>{a}</b>
                  <span>{label}</span>
                  <b data-lead={b > a || undefined}>{b}</b>
                </div>
              ))}
            </div>
            <div className={styles.resultActions}>
              <GameKey tone="brass" onClick={restart}>再来一局</GameKey>
              {mode === 'ai' || mode === 'pvp' ? (
                <ShareResultButton
                  payload={{
                    kind: 'score',
                    game: 'pool',
                    mode,
                    outcome: mode === 'ai' ? (playerWon ? 'win' : 'loss') : 'win',
                    winnerName: mode === 'ai' ? (playerWon ? undefined : 'AI') : (game.winner === 0 ? p1Name : p2Name),
                    scoreText: shortEndReason(game.message)
                  }}
                  onShareScore={onShareScore}
                  renderTrigger={open => (
                    <GameKey icon={<Icon name="share-alt" size="sm" />} onClick={open}>分享战报</GameKey>
                  )}
                />
              ) : null}
              <GameKey onClick={onExit}>返回大厅</GameKey>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
