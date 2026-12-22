'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ShareResultButton } from '@/app/games/components/ShareResultButton';
import type { EmbeddedGameProps } from '@/app/games/types';
import { RulesButton, formatTime, useStoredState } from '../shared';
import shared from '../games.module.css';
import { LevelMap } from './LevelMap';
import { blockedCells, chapterOf, createPuzzle, findConflicts, getChapter, isSolved, key, nextHint, starTime, starsFor } from './logic';
import { CatFace, MeowRules, Stars } from './parts';
import styles from './meow.module.css';

type Mark = 'cat' | 'cross';
type Board = Record<number, Mark>;

const ARROWS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const catCells = (board: Board) => Object.entries(board).filter(([, mark]) => mark === 'cat').map(([cell]) => Number(cell));

export function MeowGame({ paused: hostPaused = false, onShareScore, onStatusChange }: EmbeddedGameProps = {}) {
  const [progress, setProgress] = useStoredState('soul-game-meow', { unlocked: 1, best: {} as Record<string, number> });
  const [prefs, setPrefs] = useStoredState('soul-game-meow-prefs', { auto: false });
  const [level, setLevel] = useState(progress.unlocked);
  const [round, setRound] = useState(0);
  const puzzle = useMemo(() => createPuzzle(level), [level]);
  const [board, setBoard] = useState<Board>({});
  const [history, setHistory] = useState<Board[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [won, setWon] = useState(false);
  const [hint, setHint] = useState<{ text: string; cell?: number; tone?: 'danger' | 'success' }>({ text: '' });
  const [hints, setHints] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [focusCell, setFocusCell] = useState(0);
  const paused = hostPaused || rulesOpen || mapOpen;
  const drag = useRef<{ start: number; moved: boolean; pointerId: number; snapshot: Board; board: Board } | null>(null);
  const suppressClick = useRef(false);
  const pausedAtRef = useRef<number | null>(null);

  useEffect(() => { onStatusChange?.(`第 ${level} 关`); }, [level, onStatusChange]);
  useEffect(() => { setBoard({}); setHistory([]); setStartedAt(null); setElapsed(0); setWon(false); setHints(0); setHint({ text: '' }); setFocusCell(0); pausedAtRef.current = null; }, [level, round]);
  useEffect(() => {
    if (paused) {
      if (startedAt && !won && pausedAtRef.current === null) pausedAtRef.current = Date.now();
      return;
    }
    if (pausedAtRef.current !== null && startedAt && !won) {
      const pausedDuration = Date.now() - pausedAtRef.current;
      pausedAtRef.current = null;
      setStartedAt((prev) => (prev ? prev + pausedDuration : prev));
    }
  }, [paused, startedAt, won]);
  useEffect(() => {
    if (!startedAt || won || paused) return;
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [startedAt, won, paused]);

  const cats = useMemo(() => new Set([...puzzle.sleepers, ...catCells(board)]), [board, puzzle]);
  const auto = useMemo(() => (prefs.auto ? blockedCells(puzzle, cats) : new Set<number>()), [prefs.auto, puzzle, cats]);
  const markAt = (cell: number, source: Board = board): Mark | undefined => source[cell] ?? (auto.has(cell) ? 'cross' : undefined);
  const fixed = (cell: number) => puzzle.sleepers.includes(cell) || puzzle.regions[Math.floor(cell / 64)][cell % 64] < 0;
  const conflicts = useMemo(() => findConflicts(puzzle, cats), [puzzle, cats]);

  const commit = (next: Board, previous: Board = board) => {
    if (won) return;
    if (!startedAt) setStartedAt(Date.now());
    setHistory((list) => [...list.slice(-80), previous]);
    setBoard(next);
    setHint((current) => (current.cell !== undefined ? { text: '' } : current));
    if (isSolved(puzzle, new Set([...puzzle.sleepers, ...catCells(next)]))) {
      const seconds = Math.max(1, Math.floor((Date.now() - (startedAt ?? Date.now())) / 1000));
      setElapsed(seconds);
      setWon(true);
      setProgress((current) => {
        const best = current.best[level];
        return { ...current, unlocked: Math.max(current.unlocked, level + 1), best: { ...current.best, [level]: best ? Math.min(best, seconds) : seconds } };
      });
    }
  };

  const cycle = (cell: number) => {
    if (fixed(cell)) return;
    const current = markAt(cell);
    const next = { ...board };
    if (!current) next[cell] = 'cross';
    else if (current === 'cross') next[cell] = 'cat';
    else delete next[cell];
    commit(next);
  };

  const cellFromPoint = (x: number, y: number) => {
    const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-meow-cell]');
    return element ? Number(element.dataset.meowCell) : null;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    suppressClick.current = false;
    if (won || event.button !== 0) return;
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (cell === null) return;
    setFocusCell(cell);
    drag.current = { start: cell, moved: false, pointerId: event.pointerId, snapshot: board, board };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const cell = cellFromPoint(event.clientX, event.clientY);
    if (cell === null || (cell === state.start && !state.moved)) return;
    if (!state.moved) {
      state.moved = true;
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }
    const next = { ...state.board };
    for (const target of [state.start, cell]) if (!next[target] && !fixed(target)) next[target] = 'cross';
    state.board = next;
    setBoard(next);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    if (!state || state.pointerId !== event.pointerId || !state.moved) return;
    suppressClick.current = true;
    commit(state.board, state.snapshot);
  };

  const undo = () => {
    if (won || !history.length) return;
    setBoard(history[history.length - 1]);
    setHistory((list) => list.slice(0, -1));
  };

  const clear = () => { if (!won && Object.keys(board).length) commit({}); };

  const giveHint = () => {
    if (won) return;
    const next = nextHint(puzzle, cats);
    if (!next) return;
    setHints((count) => count + 1);
    const cell = key(next.row, next.col);
    if (next.type === 'wrong') {
      setHint({ text: '这只猫放错了', cell, tone: 'danger' });
    } else {
      setHint({ text: '这里有一只猫', cell, tone: 'success' });
      const nextBoard = { ...board, [cell]: 'cat' as const };
      commit(nextBoard);
    }
  };

  const goto = (target: number) => setLevel(Math.max(1, Math.min(progress.unlocked, target)));
  const play = (target: number) => {
    setMapOpen(false);
    if (target === level && won) setRound((value) => value + 1);
    else goto(target);
  };

  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const from = Number((event.target as HTMLElement).closest<HTMLElement>('[data-meow-cell]')?.dataset.meowCell ?? focusCell);
    const row = Math.max(0, Math.min(size - 1, Math.floor(from / 64) + step[0]));
    const col = Math.max(0, Math.min(size - 1, (from % 64) + step[1]));
    setFocusCell(key(row, col));
    event.currentTarget.querySelector<HTMLElement>(`[data-meow-cell="${key(row, col)}"]`)?.focus();
  };

  const best = progress.best[level];
  const size = puzzle.size;
  const stars = starsFor(level, Math.max(1, elapsed));
  const target = starTime(level);
  const map = { level, unlocked: progress.unlocked, best: progress.best, won, onPlay: play };

  return <div className={styles.root} data-board-game="meow"><div className={styles.layout}>
    <div className={styles.header}>
      <div className={styles.levelNav}>
        <Button size="sm" variant="ghost" iconOnly aria-label="上一关" icon={<Icon name="left" />} disabled={level <= 1} onClick={() => goto(level - 1)} />
        <div className={styles.levelLabel}>
          <span className={styles.levelTitle}>第 {level} 关</span>
          <span className={styles.levelChapter}>{getChapter(chapterOf(level)).name}</span>
        </div>
        <Button size="sm" variant="ghost" iconOnly aria-label="下一关" icon={<Icon name="right" />} disabled={level >= progress.unlocked} onClick={() => goto(level + 1)} />
      </div>
      <div className={styles.headerActions}>
        <Button size="sm" variant="ghost" className={styles.mapTrigger} icon={<Icon name="apps" />} onClick={() => setMapOpen(true)}>关卡</Button>
        <RulesButton onOpenChange={setRulesOpen}><MeowRules /></RulesButton>
      </div>
    </div>

    <div className={styles.status}>
      <span className={styles.pips} role="img" aria-label={`已放 ${cats.size} 只，共 ${size} 只`}>
        {Array.from({ length: size }, (_, index) => <CatFace key={index} className={`${styles.pip} ${index < cats.size ? styles.pipOn : ''}`} />)}
      </span>
      <span className={styles.clock} data-running={(!!startedAt && !won) || undefined}>
        <Stars value={stars} size={13} />
        <span className={styles.time} role="timer" aria-label={`用时 ${formatTime(elapsed)}`}>{formatTime(elapsed)}</span>
      </span>
    </div>

    <div className={`${styles.palette} ${styles.frame}`} data-board-frame data-won={won || undefined}>
      <div
        className={styles.board}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
        role="grid"
        aria-label={`${size}×${size} 棋盘`}
        onKeyDown={moveFocus}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          // 系统打断拖动时退回起笔前，避免留下没进撤销记录的 ×
          const state = drag.current;
          drag.current = null;
          if (state?.moved) setBoard(state.snapshot);
        }}
      >
        {puzzle.regions.map((line, row) => line.map((region, col) => {
          const cell = key(row, col);
          const asleep = puzzle.sleepers.includes(cell);
          const water = region < 0;
          const mark = asleep ? 'cat' : markAt(cell);
          const edge = {
            top: row === 0 || puzzle.regions[row - 1][col] !== region,
            right: col === size - 1 || puzzle.regions[row][col + 1] !== region,
            bottom: row === size - 1 || puzzle.regions[row + 1][col] !== region,
            left: col === 0 || puzzle.regions[row][col - 1] !== region
          };
          return <Button data-ui-surface variant="ghost"
            key={cell}
            type="button"
            role="gridcell"
            tabIndex={cell === focusCell ? 0 : -1}
            data-meow-cell={cell}
            data-region={water ? 'water' : region}
            data-mark={mark}
            data-fixed={asleep || water || undefined}
            data-conflict={(mark === 'cat' && conflicts.has(cell)) || undefined}
            data-hint={hint.cell === cell ? hint.tone : undefined}
            data-et={edge.top || undefined}
            data-er={edge.right || undefined}
            data-eb={edge.bottom || undefined}
            data-el={edge.left || undefined}
            className={styles.cell}
            aria-label={`第 ${row + 1} 行第 ${col + 1} 列${water ? '，水洼' : asleep ? '，睡着的猫' : mark === 'cat' ? '，猫' : mark === 'cross' ? '，已排除' : ''}`}
            aria-readonly={asleep || water || undefined}
            disabled={won}
            onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } cycle(cell); }}
          >
            {water && <span className={styles.ripple} aria-hidden="true" />}
            {mark === 'cat' && <span className={styles.catWrap} style={{ '--hop': row } as CSSProperties}><CatFace className={styles.cat} asleep={asleep && !won} />{asleep && !won && <span className={styles.snore} aria-hidden="true">z</span>}</span>}
            {mark === 'cross' && <span className={styles.cross} data-auto={!board[cell] || undefined} aria-hidden="true" />}
          </Button>;
        }))}
        {won && <div className={`${shared.result} ${styles.result}`} role="status">
          <div className={shared.resultCard}>
            <span className={styles.bigStars} role="img" aria-label={`${stars} 星`}>
              {[1, 2, 3].map((star) => <Icon key={star} name="star-filled" size={star === 2 ? 44 : 34} className={styles.star} data-on={star <= stars || undefined} />)}
            </span>
            <span className={styles.resultTime}>{formatTime(elapsed)}</span>
            {best === elapsed && <span className={shared.resultBadge}>新纪录</span>}
            <span className={shared.resultMeta}>{[stars < 3 && `三星 ${formatTime(target)}`, hints > 0 && `提示 ${hints} 次`].filter(Boolean).join(' · ')}</span>
          </div>
          <div className={shared.actions}>
            <Button variant="primary" icon={<Icon name="arrow-right" />} onClick={() => goto(level + 1)}>下一关</Button>
            <Button variant="outline" icon={<Icon name="reload" />} onClick={() => setRound((value) => value + 1)}>重玩</Button>
            <ShareResultButton payload={{ kind: 'score', game: 'meow', level, seconds: elapsed }} onShareScore={onShareScore} />
          </div>
        </div>}
      </div>
    </div>

    <p className={`${shared.hint} ${styles.message}`} data-tone={hint.tone} role="status">{hint.text || (conflicts.size ? '有猫在打架，换个位置' : '\u00a0')}</p>

    <div className={styles.tools}>
      <Button variant="ghost" icon={<Icon name="undo" />} disabled={won || !history.length} onClick={undo}>撤销</Button>
      <Button variant="ghost" icon={<Icon name="clear" />} disabled={won || !Object.keys(board).length} onClick={clear}>清空</Button>
      <Button variant="ghost" icon={<Icon name="close" />} aria-label="自动排除" title="放猫后自动画 ×" aria-pressed={prefs.auto} disabled={won} onClick={() => setPrefs((value) => ({ auto: !value.auto }))}>自动</Button>
      <Button variant="ghost" icon={<Icon name="bulb" />} disabled={won} onClick={giveHint}>提示</Button>
    </div>

    <aside className={styles.side} aria-label="关卡"><LevelMap {...map} inline /></aside>
  </div>
    <Modal title="关卡" open={mapOpen} onCancel={() => setMapOpen(false)} footer={null} centered destroyOnHidden width={400} draggable={false}><LevelMap {...map} /></Modal>
  </div>;
}
