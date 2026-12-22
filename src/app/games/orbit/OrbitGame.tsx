'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useStoredState } from '@/app/soul/games/shared';
import { ShareResultButton } from '../components/ShareResultButton';
import type { EmbeddedGameProps } from '../types';
import { MAX_TIER, OrbitEngine, tierForScore, type GamePhase, type ItemKind, type Lane, type OrbitEvent } from './engine';
import { OrbitFx } from './fx';
import { drawGlyph, fitView, OrbitRenderer, type Caption, type View } from './renderer';
import { OrbitAudio } from './sound';
import styles from './orbit.module.css';

const STORAGE_KEY = 'soul-game-orbit';
const TIERS = Array.from({ length: MAX_TIER }, (_, i) => i + 1);
/** 撞上之后先看清发生了什么，再出结算。 */
const RESULT_DELAY = 650;
/** 结算刚出现时忽略键盘，免得还在连按空格就直接重开。 */
const RESTART_GUARD = 350;

interface OrbitRecord {
  best: number;
  /** 旧版双轨模式的最高分；三轨模式早已下线，现在与 best 同步更新。 */
  best2?: number;
  games: number;
  bestShatters: number;
  tier: number;
}

interface Result {
  score: number;
  shatters: number;
  /** 本局开始前的最高分 */
  previous: number;
}

function vibrate(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch { /* 不支持就算了 */ }
}

/** 图例和场上用同一套画法，画好后转成图片，页面里只留一块真正的画布。 */
function Glyph({ kind }: { kind: ItemKind }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 72;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(3, 3);
    drawGlyph(ctx, kind, 24);
    setSrc(canvas.toDataURL());
  }, [kind]);
  return <span className={styles.glyph} style={src ? { backgroundImage: `url(${src})` } : undefined} aria-hidden="true" />;
}

function TierPicker({ value, unlocked, onChange }: { value: number; unlocked: number; onChange: (tier: number) => void }) {
  return (
    <div className={styles.tiers} role="group" aria-label="速度">
      <span className={styles.tiersLabel} aria-hidden="true">速度</span>
      {TIERS.map(tier => {
        const locked = tier > unlocked;
        return (
          <Button
            key={tier}
            variant="ghost"
            data-ui-surface
            className={styles.tier}
            disabled={locked}
            aria-pressed={tier === value}
            aria-label={locked ? `速度 ${tier}，未解锁` : `速度 ${tier}`}
            onClick={() => onChange(tier)}
          >
            <span className={styles.tierFace}>{locked ? <Icon name="lock" size="sm" /> : tier}</span>
          </Button>
        );
      })}
    </div>
  );
}

export function OrbitGame({ mode, paused = false, onShareScore, onStatusChange }: EmbeddedGameProps = {}) {
  const [record, setRecord] = useStoredState<OrbitRecord>(STORAGE_KEY, { best: 0, best2: 0, games: 0, tier: 1, bestShatters: 0 });
  const [phase, setPhase] = useState<GamePhase>('idle');
  const [result, setResult] = useState<Result | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [picked, setPicked] = useState(0);

  const best = Math.max(record.best, record.best2 ?? 0);
  const unlocked = Math.min(MAX_TIER, Math.max(record.tier, tierForScore(best)));
  // 没有主动选过就跟着最高已解锁走
  const tier = picked && picked <= unlocked ? picked : unlocked;

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [engine] = useState(() => new OrbitEngine());
  const [fx] = useState(() => new OrbitFx());
  const [audio] = useState(() => new OrbitAudio());
  const layoutRef = useRef<() => void>(() => {});
  const resultAtRef = useRef(0);
  const hintRef = useRef(false);
  const latest = useRef({ record, best, tier, paused, onStatusChange });
  latest.current = { record, best, tier, paused, onStatusChange };

  useEffect(() => audio.setEnabled(soundOn), [audio, soundOn]);
  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => engine.setDemoTier(tier), [engine, tier, phase]);

  useEffect(() => {
    let timer = 0;
    const onEvent = (event: OrbitEvent) => {
      fx.handle(event, engine);
      switch (event.type) {
        case 'switch':
          hintRef.current = false;
          audio.switchLane(event.lane);
          vibrate(6);
          break;
        case 'star': audio.star(event.streak); break;
        case 'shield': audio.shield(); vibrate(14); break;
        case 'shield-break': audio.shieldBreak(); vibrate(30); break;
        case 'burst-start': audio.burstStart(); vibrate(30); break;
        case 'burst-warn': audio.burstWarn(event.left); break;
        case 'burst-end': audio.burstEnd(); break;
        case 'shatter': audio.shatter(event.count); vibrate(12); break;
        case 'tier':
          audio.tier();
          setRecord(current => ({ ...current, tier: Math.max(current.tier, event.tier) }));
          break;
        case 'over': {
          audio.over();
          vibrate(45);
          const { score, shatters } = engine;
          const previous = latest.current.best;
          setPhase('over');
          setRecord(current => ({
            ...current,
            best: Math.max(current.best, score),
            best2: Math.max(current.best2 ?? current.best, score),
            games: current.games + 1,
            bestShatters: Math.max(current.bestShatters, shatters)
          }));
          timer = window.setTimeout(() => {
            if (engine.phase !== 'over') return;
            resultAtRef.current = performance.now();
            setResult({ score, shatters, previous });
          }, RESULT_DELAY);
          break;
        }
        default:
      }
    };
    engine.onEvent = onEvent;
    return () => {
      window.clearTimeout(timer);
      engine.onEvent = () => {};
    };
  }, [audio, engine, fx, setRecord]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !stage || !ctx) return;
    const renderer = new OrbitRenderer(ctx);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => { fx.reduced = motion.matches; };
    syncMotion();
    motion.addEventListener('change', syncMotion);

    let play: View = { x: 0, y: 0, unit: 0 };
    let menu = play;
    let view: View | null = null;
    let size = '';
    let dirty = true;

    const layout = () => {
      const width = stage.clientWidth, height = stage.clientHeight;
      if (!width || !height) return;
      play = fitView(0, 0, width, height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const key = `${width}x${height}@${dpr}`;
      if (key !== size) {
        size = key;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        renderer.resize(width, height, dpr, play.unit);
        view = null;
      }
      // 开始界面把圆环让到面板之外：竖向在面板上方，横向在面板左侧
      const panel = panelRef.current;
      if (panel) {
        const beside = panel.offsetTop < height * 0.4;
        menu = beside ? fitView(0, 0, panel.offsetLeft, height) : fitView(0, 0, width, panel.offsetTop);
      }
      dirty = true;
    };
    layoutRef.current = layout;
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(stage);

    let frame = 0, last = performance.now(), sent = 0, status = '';
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const still = engine.phase === 'paused' || latest.current.paused;
      if (still && !dirty) return;
      if (!still) {
        engine.step(dt);
        fx.step(dt, engine);
      }
      dirty = false;

      const goal = engine.phase === 'idle' ? menu : play;
      // 停住后不再逐帧重画，圆环要直接到位
      const ease = view && !fx.reduced && !still ? 1 - Math.exp(-dt * 9) : 1;
      view = view ? {
        x: view.x + (goal.x - view.x) * ease,
        y: view.y + (goal.y - view.y) * ease,
        unit: view.unit + (goal.unit - view.unit) * ease
      } : { ...goal };

      let caption: Caption;
      if (engine.phase === 'idle') {
        const { best: top } = latest.current;
        caption = top ? { value: String(top), label: '最高' } : { value: '', label: '' };
      } else if (engine.phase === 'paused') {
        // 分数由暂停面板显示，按钮不和它叠在一起
        caption = { value: '', label: '' };
      } else {
        caption = { value: String(engine.score), label: engine.mult > 1 ? `×${engine.mult}` : '' };
        if (engine.bursting) caption = { ...caption, label: '无敌', strong: true };
        else if (hintRef.current) caption = { ...caption, label: '点击切轨', strong: true };
      }
      renderer.draw(engine, fx, view, caption, now / 1000);

      if (now - sent > 400) {
        sent = now;
        const next = engine.phase !== 'idle' && engine.score ? `${engine.score} 分` : '';
        if (next !== status) {
          status = next;
          latest.current.onStatusChange?.(next);
        }
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener('change', syncMotion);
      layoutRef.current = () => {};
    };
  }, [engine, fx]);

  useLayoutEffect(() => layoutRef.current(), [phase]);

  const start = useCallback(() => {
    if (latest.current.paused) return;
    audio.unlock();
    fx.clear();
    hintRef.current = latest.current.record.games < 3;
    engine.start(latest.current.tier);
    setResult(null);
    setPhase('playing');
    // 焦点留在按钮上会让空格再次触发它
    (document.activeElement as HTMLElement | null)?.blur();
  }, [audio, engine, fx]);

  const pause = useCallback(() => {
    if (engine.phase !== 'playing') return;
    engine.pause();
    setPhase('paused');
  }, [engine]);

  const resume = useCallback(() => {
    if (engine.phase !== 'paused' || latest.current.paused) return;
    engine.resume();
    setPhase('playing');
    (document.activeElement as HTMLElement | null)?.blur();
  }, [engine]);

  useEffect(() => {
    if (paused) pause();
  }, [paused, pause]);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pause]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (latest.current.paused || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // 分享弹窗打开时按键归弹窗；小窗本身也是 dialog，要排除
      const dialog = target?.closest('[role="dialog"]');
      if (dialog && !dialog.contains(stageRef.current)) return;
      const { code } = event;
      const confirm = code === 'Space' || code === 'Enter';
      if (confirm && target?.closest('button, a')) return;

      if (engine.phase === 'playing') {
        const lane: Lane | null = code === 'ArrowUp' || code === 'KeyW' ? 1 : code === 'ArrowDown' || code === 'KeyS' ? 0 : null;
        if (lane === null && code !== 'Space' && code !== 'KeyP' && code !== 'Escape') return;
        event.preventDefault();
        if (event.repeat) return;
        if (lane !== null) engine.setLane(lane);
        else if (code === 'Space') engine.toggleLane();
        else pause();
        return;
      }
      if (event.repeat) return;
      if (engine.phase === 'paused') {
        if (!confirm && code !== 'KeyP') return;
        event.preventDefault();
        resume();
      } else if (confirm) {
        event.preventDefault();
        if (engine.phase === 'over' && (!resultAtRef.current || performance.now() - resultAtRef.current < RESTART_GUARD)) return;
        start();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine, pause, resume, start]);

  // 结算还没出现时清零，键盘不能抢先重开
  useEffect(() => {
    if (!result) resultAtRef.current = 0;
  }, [result]);

  // 按下当刻就换轨；两根手指交替点时第二根不是主指针，也要算
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 || paused) return;
    engine.toggleLane();
  };

  const gap = result ? result.previous - result.score : 0;

  return (
    <div className={`dark ${styles.stage}`} data-skin="violet" data-mode={mode} ref={stageRef}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="双轨跃迁。点击或按空格切换轨道，上键外轨，下键内轨。"
        onPointerDown={onPointerDown}
        onContextMenu={event => event.preventDefault()}
      />

      <div className={styles.actions}>
        <Button size="sm" variant="ghost" aria-label={soundOn ? '关闭音效' : '开启音效'}
          icon={<Icon name={soundOn ? 'sound' : 'sound-muted'} />} onClick={event => { setSoundOn(on => !on); event.currentTarget.blur(); }} />
        {phase === 'playing' && <Button size="sm" variant="ghost" aria-label="暂停" icon={<Icon name="pause" />} onClick={pause} />}
      </div>

      {phase === 'idle' && (
        <div className={styles.menu} ref={panelRef}>
          <ul className={styles.legend}>
            <li><Glyph kind="block" />躲开</li>
            <li><Glyph kind="star" />收集</li>
            <li><Glyph kind="shield" />护盾</li>
          </ul>
          <TierPicker value={tier} unlocked={unlocked} onChange={setPicked} />
          <Button variant="primary" size="lg" data-pill className={styles.main} onClick={start}>开始</Button>
        </div>
      )}

      {phase === 'paused' && (
        <div className={styles.scrim}>
          <div className={styles.stack}>
            <strong className={styles.pausedScore}>{engine.score}</strong>
            <Button variant="primary" size="lg" data-pill className={styles.main} onClick={resume}>继续</Button>
            <Button size="lg" data-pill className={styles.main} onClick={start}>重新开始</Button>
          </div>
        </div>
      )}

      {phase === 'over' && result && (
        <div className={styles.scrim}>
          <section className={styles.card} aria-label="本局结果">
            <div className={styles.score} role="status">
              <strong>{result.score}</strong>
              {gap < 0 && <span data-record="true"><Icon name="trophy" size="sm" />新纪录</span>}
              {gap === 0 && <span>追平最高</span>}
              {gap > 0 && <span>距最高 {result.previous} 还差 {gap}</span>}
            </div>
            <p className={styles.shatters}>撞碎 <b>{result.shatters}</b>{record.bestShatters > result.shatters && <span>最多 {record.bestShatters}</span>}</p>
            <TierPicker value={tier} unlocked={unlocked} onChange={setPicked} />
            <div className={styles.cardActions}>
              <Button variant="primary" size="lg" icon={<Icon name="reload" />} onClick={start}>再来</Button>
              <ShareResultButton payload={{ kind: 'score', game: 'orbit', score: result.score }} onShareScore={onShareScore} size="lg" />
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
