'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { submitGameScore } from '@/app/games/client';
import { ShareResultButton } from '@/app/games/components/ShareResultButton';
import type { EmbeddedGameProps } from '@/app/games/types';
import { RulesPanel, RulesToggle, Stat, formatTime, useStoredState } from '../shared';
import shared from '../games.module.css';
import { createPuzzle, findConflicts, isSolved, key, nextHint } from './logic';
import styles from './meow.module.css';

type Mark = 'cat' | 'cross';
type Board = Record<number, Mark>;

const RULES = ['每行、每列、每个色块各放一只猫', '猫和猫不能相邻，斜角也不行', '点一下画 ×，再点放猫；按住拖动可连续画 ×'];

export function CatFace({ className }: { className?: string }) {
  return <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path d="M6 5.5 11.5 10a12 12 0 0 1 9 0L26 5.5c.8-.6 1.8 0 1.8 1V17c0 6.2-5.3 10.5-11.8 10.5S4.2 23.2 4.2 17V6.5c0-1 1-1.6 1.8-1Z" fill="currentColor" />
    <circle cx="11.6" cy="17" r="1.9" className={styles.catEye} />
    <circle cx="20.4" cy="17" r="1.9" className={styles.catEye} />
    <path d="M14.6 21.2h2.8L16 22.8Z" className={styles.catEye} />
  </svg>;
}

export function MeowGame({ paused = false, onShareScore, onStatusChange }: EmbeddedGameProps = {}) {
  const [progress, setProgress] = useStoredState('soul-game-meow', { level: 1, unlocked: 1, best: {} as Record<string, number> });
  const level = progress.level;
  const puzzle = useMemo(() => createPuzzle(level), [level]);
  const [board, setBoard] = useState<Board>({});
  const [history, setHistory] = useState<Board[]>([]);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [won, setWon] = useState(false);
  const [hint, setHint] = useState<{ text: string; cell?: number; tone?: 'danger' | 'success' }>({ text: '' });
  const [hints, setHints] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const drag = useRef<{ start: number; moved: boolean; pointerId: number; snapshot: Board; board: Board } | null>(null);
  const suppressClick = useRef(false);
  const pausedAtRef = useRef<number | null>(null);

  useEffect(() => { onStatusChange?.(`第 ${level} 关`); }, [level, onStatusChange]);
  useEffect(() => { setBoard({}); setHistory([]); setStartedAt(null); setElapsed(0); setWon(false); setHints(0); setHint({ text: '' }); pausedAtRef.current = null; }, [level]);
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

  const cats = useMemo(() => new Set(Object.entries(board).filter(([, mark]) => mark === 'cat').map(([cell]) => Number(cell))), [board]);
  const conflicts = useMemo(() => findConflicts(puzzle, cats), [puzzle, cats]);

  const commit = (next: Board, previous: Board = board) => {
    if (won) return;
    if (!startedAt) setStartedAt(Date.now());
    setHistory((list) => [...list.slice(-80), previous]);
    setBoard(next);
    setHint((current) => (current.cell !== undefined ? { text: '' } : current));
    const nextCats = new Set(Object.entries(next).filter(([, mark]) => mark === 'cat').map(([cell]) => Number(cell)));
    if (isSolved(puzzle, nextCats)) {
      const seconds = Math.max(1, Math.floor((Date.now() - (startedAt ?? Date.now())) / 1000));
      setElapsed(seconds);
      setWon(true);
      setProgress((current) => {
        const best = current.best[level];
        return { ...current, unlocked: Math.max(current.unlocked, level + 1), best: { ...current.best, [level]: best ? Math.min(best, seconds) : seconds } };
      });
      void submitGameScore('meow', { level, seconds });
    }
  };

  const cycle = (cell: number) => {
    const current = board[cell];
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
    for (const target of [state.start, cell]) if (!next[target]) next[target] = 'cross';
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

  const goto = (target: number) => setProgress((current) => ({ ...current, level: Math.max(1, Math.min(current.unlocked, target)) }));

  const best = progress.best[level];
  const size = puzzle.size;

  return <div className={shared.stage} data-board-game="meow">
    <div className={shared.bar}>
      <div className={styles.levelNav}>
        <Button size="sm" variant="ghost" iconOnly aria-label="上一关" icon={<Icon name="left" />} disabled={level <= 1} onClick={() => goto(level - 1)} />
        <span className={styles.levelLabel}>第 {level} 关</span>
        <Button size="sm" variant="ghost" iconOnly aria-label="下一关" icon={<Icon name="right" />} disabled={level >= progress.unlocked} onClick={() => goto(level + 1)} />
      </div>
      <RulesToggle open={rulesOpen} onToggle={() => setRulesOpen((open) => !open)} />
    </div>
    <RulesPanel open={rulesOpen} rules={RULES} />
    <div className={shared.stats}>
      <Stat label="用时" value={formatTime(elapsed)} highlight={!!startedAt && !won} />
      <Stat label="猫" value={`${cats.size}/${size}`} />
      <Stat label="最佳" value={best ? formatTime(best) : '—'} />
    </div>

    <div className={styles.frame} data-board-frame>
      <div
        className={styles.board}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
        role="grid"
        aria-label={`${size}×${size} 棋盘`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; }}
      >
        {puzzle.regions.map((line, row) => line.map((region, col) => {
          const cell = key(row, col);
          const mark = board[cell];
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
            data-meow-cell={cell}
            data-region={region}
            data-mark={mark}
            data-conflict={(mark === 'cat' && conflicts.has(cell)) || undefined}
            data-hint={hint.cell === cell ? hint.tone : undefined}
            data-et={edge.top || undefined}
            data-er={edge.right || undefined}
            data-eb={edge.bottom || undefined}
            data-el={edge.left || undefined}
            className={styles.cell}
            aria-label={`第 ${row + 1} 行第 ${col + 1} 列${mark === 'cat' ? '，猫' : mark === 'cross' ? '，已排除' : ''}`}
            disabled={won}
            onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } cycle(cell); }}
          >
            {mark === 'cat' && <CatFace className={styles.cat} />}
            {mark === 'cross' && <span className={styles.cross} aria-hidden="true" />}
          </Button>;
        }))}
        {won && <div className={shared.result} role="status">
          <div className={shared.resultCard}>
            <span className={shared.resultEmoji} aria-hidden="true">🐱</span>
            <span className={shared.resultTitle}>通关！</span>
            <span className={shared.resultMeta}>用时 {formatTime(elapsed)}{hints ? ` · 提示 ${hints} 次` : ''}</span>
            {best === elapsed && <span className={shared.resultBadge}>新纪录</span>}
          </div>
          <div className={shared.actions}>
            <Button variant="primary" icon={<Icon name="arrow-right" />} onClick={() => goto(level + 1)}>下一关</Button>
            <ShareResultButton payload={{ kind: 'score', game: 'meow', level, seconds: elapsed }} onShareScore={onShareScore} />
          </div>
        </div>}
      </div>
    </div>

    <p className={shared.hint} data-tone={hint.tone} role="status">{hint.text || (conflicts.size ? '有猫在打架，换个位置' : '\u00a0')}</p>

    <div className={styles.tools}>
      <Button variant="ghost" icon={<Icon name="undo" />} disabled={won || !history.length} onClick={undo}>撤销</Button>
      <Button variant="ghost" icon={<Icon name="clear" />} disabled={won || !Object.keys(board).length} onClick={clear}>清空</Button>
      <Button variant="ghost" icon={<Icon name="bulb" />} disabled={won} onClick={giveHint}>提示</Button>
    </div>
  </div>;
}
