'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { submitGameScore } from '@/app/games/client';
import { ShareResultButton } from '@/app/games/components/ShareResultButton';
import type { EmbeddedGameProps } from '@/app/games/types';
import { RulesPanel, RulesToggle, Stat, useStoredState } from '../shared';
import shared from '../games.module.css';
import { REFRESH_EVERY, SIZE, canPlace, createGame, createRandom, fitsAnywhere, place, previewClear, refreshPieces, shapeSize, type BlockPiece, type BlocksState } from './logic';
import styles from './blocks.module.css';

const RULES = ['把下方方块拖进棋盘', '填满一行或一列就会消除', '连续消除有连击加分，放不下就结束', `每放 ${REFRESH_EVERY} 块获得 1 次刷新机会，可重抽底部方块`];
const SAVE_KEY = 'soul-game-blocks-save';

interface DragState {
  index: number;
  pointerId: number;
  x: number;
  y: number;
  lift: number;
  cell: number;
  moved: boolean;
}

interface Feedback { id: number; text: string; combo: number; perfect: boolean }

function restore(): BlocksState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.board) && saved.board.length === SIZE && Array.isArray(saved.pieces) && !saved.over) {
        return { board: saved.board, pieces: saved.pieces, score: saved.score || 0, combo: saved.combo || 0, moves: saved.moves || 0, refreshes: typeof saved.refreshes === 'number' ? saved.refreshes : 0, over: false, rand: createRandom(Date.now()), lastClear: null };
      }
    }
  } catch { /* 存档损坏时开新局 */ }
  return createGame(Date.now());
}

function PieceView({ piece, cell, className, style }: { piece: BlockPiece; cell: number; className?: string; style?: CSSProperties }) {
  const { rows, cols } = shapeSize(piece);
  return <span className={`${styles.piece} ${className || ''}`} style={{ ...style, gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gridTemplateRows: `repeat(${rows}, ${cell}px)` }} aria-hidden="true">
    {piece.cells.map(([r, c]) => <span key={`${r}-${c}`} className={styles.block} data-tone={piece.tone} style={{ gridRow: r + 1, gridColumn: c + 1 }} />)}
  </span>;
}

export function BlocksGame({ onShareScore, onStatusChange }: EmbeddedGameProps = {}) {
  const [game, setGame] = useState<BlocksState | null>(null);
  const [record, setRecord] = useStoredState('soul-game-blocks', { best: 0, games: 0 });
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const [clearing, setClearing] = useState<Record<number, number>>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => { setGame(restore()); }, []);
  useEffect(() => {
    if (!game) return;
    onStatusChange?.(game.score > 0 ? `${game.score} 分` : '');
  }, [game, onStatusChange]);
  useEffect(() => {
    if (!game) return;
    try {
      if (game.over) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, JSON.stringify({ board: game.board, pieces: game.pieces, score: game.score, combo: game.combo, moves: game.moves, refreshes: game.refreshes }));
    } catch { /* 本机存储不可用 */ }
  }, [game]);

  const activeIndex = drag?.index ?? selected;
  const activePiece = activeIndex !== null && game ? game.pieces[activeIndex] : null;
  const target = useMemo(() => {
    if (!game || !activePiece) return null;
    if (drag) {
      const rect = boardRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const { rows, cols } = shapeSize(activePiece);
      const left = drag.x - (cols * drag.cell) / 2;
      const top = drag.y - drag.lift - (rows * drag.cell) / 2;
      const col = Math.round((left - rect.left - 6) / drag.cell);
      const row = Math.round((top - rect.top - 6) / drag.cell);
      return canPlace(game.board, activePiece, row, col) ? { row, col } : null;
    }
    if (hover && canPlace(game.board, activePiece, hover.row, hover.col)) return hover;
    return null;
  }, [game, activePiece, drag, hover]);
  const preview = useMemo(() => {
    if (!game || !activePiece || !target) return { cells: new Set<number>(), clears: new Set<number>() };
    return {
      cells: new Set(activePiece.cells.map(([r, c]) => (target.row + r) * SIZE + target.col + c)),
      clears: new Set(previewClear(game.board, activePiece, target.row, target.col))
    };
  }, [game, activePiece, target]);

  if (!game) return <div className={shared.stage} aria-busy="true" />;

  const commitPlace = (index: number, row: number, col: number) => {
    const result = place(game, index, row, col);
    if (!result) return false;
    if (result.cleared.length) {
      const tones: Record<number, number> = {};
      const board = game.board.map((line) => [...line]);
      game.pieces[index]?.cells.forEach(([r, c]) => { board[row + r][col + c] = game.pieces[index]!.tone; });
      result.cleared.forEach((cell) => { tones[cell] = board[Math.floor(cell / SIZE)][cell % SIZE]; });
      setClearing(tones);
      window.setTimeout(() => setClearing({}), 420);
      setFeedback({ id: Date.now(), text: `+${result.gained}`, combo: result.combo, perfect: result.perfect });
    }
    setGame(result.state);
    setSelected(null);
    setHover(null);
    if (result.state.over) {
      const best = result.state.score > record.best;
      setNewBest(best);
      setRecord((current) => ({ best: Math.max(current.best, result.state.score), games: current.games + 1 }));
      if (result.state.score > 0) void submitGameScore('blocks', { score: result.state.score });
    }
    return true;
  };

  const boardCellSize = () => {
    const rect = boardRef.current?.getBoundingClientRect();
    return rect ? (rect.width - 12) / SIZE : 36;
  };

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    if (game.over || !game.pieces[index] || event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const state = { index, pointerId: event.pointerId, x: event.clientX, y: event.clientY, lift: event.pointerType === 'mouse' ? 0 : 64, cell: boardCellSize(), moved: false };
    dragRef.current = state;
  };

  const moveDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const moved = state.moved || Math.hypot(event.clientX - state.x, event.clientY - state.y) > 6;
    const next = { ...state, x: event.clientX, y: event.clientY, moved };
    dragRef.current = next;
    if (moved) setDrag(next);
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    dragRef.current = null;
    if (!state || state.pointerId !== event.pointerId) return;
    if (state.moved && target) commitPlace(state.index, target.row, target.col);
    if (!state.moved) setSelected((current) => (current === state.index ? null : state.index));
    setDrag(null);
  };

  const handleRefresh = () => {
    const next = refreshPieces(game);
    if (!next) return;
    setGame(next);
    setSelected(null);
    setHover(null);
    if (next.over) {
      const best = next.score > record.best;
      setNewBest(best);
      setRecord((current) => ({ best: Math.max(current.best, next.score), games: current.games + 1 }));
      if (next.score > 0) void submitGameScore('blocks', { score: next.score });
    }
  };

  const restart = () => {
    setGame(createGame(Date.now()));
    setSelected(null);
    setNewBest(false);
    setFeedback(null);
    setClearing({});
  };

  const ghost = drag?.moved && activePiece ? (() => {
    const { rows, cols } = shapeSize(activePiece);
    return createPortal(<PieceView piece={activePiece} cell={drag.cell} className={styles.ghost} style={{ left: drag.x - (cols * drag.cell) / 2, top: drag.y - drag.lift - (rows * drag.cell) / 2 }} />, document.body);
  })() : null;

  const anyFits = game.pieces.some((piece) => piece && fitsAnywhere(game.board, piece));

  return <div className={shared.stage} data-board-game="blocks">
    <div className={shared.bar}>
      <div className={shared.stats}>
        <Stat label="得分" value={game.score} highlight />
        <Stat label="最佳" value={Math.max(record.best, game.score)} />
      </div>
      <div className="flex items-center gap-1">
        <RulesToggle open={rulesOpen} onToggle={() => setRulesOpen((open) => !open)} />
        <Button size="sm" variant="ghost" iconOnly aria-label="重新开始" icon={<Icon name="reload" />} onClick={restart} />
      </div>
    </div>
    <RulesPanel open={rulesOpen} rules={RULES} />

    <div className={styles.frame} data-board-frame>
      <div ref={boardRef} className={styles.board} role="grid" aria-label="8×8 棋盘" onPointerLeave={() => setHover(null)}>
        {game.board.map((line, row) => line.map((tone, col) => {
          const cell = row * SIZE + col;
          const ghostTone = preview.cells.has(cell) ? activePiece?.tone : undefined;
          const clearTone = clearing[cell];
          return <Button data-ui-surface variant="ghost"
            key={cell}
            type="button"
            role="gridcell"
            tabIndex={selected !== null ? 0 : -1}
            className={styles.slot}
            aria-label={`第 ${row + 1} 行第 ${col + 1} 列${tone ? '，已占' : ''}`}
            disabled={game.over}
            onPointerEnter={() => { if (selected !== null) setHover({ row, col }); }}
            onFocus={() => { if (selected !== null) setHover({ row, col }); }}
            onClick={() => { if (selected !== null && game.pieces[selected]) commitPlace(selected, row, col); }}
          >
            {tone > 0 && <span className={styles.block} data-tone={tone} data-clear={preview.clears.has(cell) || undefined} />}
            {!tone && ghostTone && <span className={styles.block} data-tone={ghostTone} data-ghost data-clear={preview.clears.has(cell) || undefined} />}
            {clearTone && <span className={styles.block} data-tone={clearTone} data-vanish />}
          </Button>;
        }))}
        {feedback && <div key={feedback.id} className={styles.feedback} aria-live="polite">
          <span className={styles.gain}>{feedback.text}</span>
          {feedback.perfect ? <span className={styles.combo}>清盘！</span> : feedback.combo > 1 && <span className={styles.combo}>连击 ×{feedback.combo}</span>}
        </div>}
        {game.over && <div className={shared.result} role="status">
          <div className={shared.resultCard}>
            <span className={shared.resultEmoji} aria-hidden="true">🧱</span>
            <span className={shared.resultTitle}>{game.score} 分</span>
            <span className={shared.resultMeta}>没有位置了</span>
            {newBest && game.score > 0 && <span className={shared.resultBadge}>新纪录</span>}
          </div>
          <div className={shared.actions}>
            <Button variant="primary" icon={<Icon name="reload" />} onClick={restart}>再来一局</Button>
            <ShareResultButton payload={{ kind: 'score', game: 'blocks', score: game.score }} onShareScore={onShareScore} />
          </div>
        </div>}
      </div>
    </div>

    <div className={styles.tray} role="group" aria-label="候选方块">
      {game.pieces.map((piece, index) => <div key={piece?.key || `empty-${index}`} className={styles.traySlot}>
        {piece && <Button data-ui-surface variant="ghost"
          type="button"
          className={styles.trayPiece}
          aria-label={`方块 ${index + 1}，${piece.cells.length} 格${selected === index ? '，已选中' : ''}`}
          aria-pressed={selected === index}
          data-dragging={drag?.index === index && drag.moved || undefined}
          data-stuck={!fitsAnywhere(game.board, piece) || undefined}
          disabled={game.over}
          onPointerDown={(event) => startDrag(event, index)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={() => { dragRef.current = null; setDrag(null); }}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected((current) => (current === index ? null : index)); } }}
        >
          <PieceView piece={piece} cell={Math.max(shapeSize(piece).rows, shapeSize(piece).cols) >= 5 ? 19 : 24} />
        </Button>}
      </div>)}
    </div>
    <div className={styles.trayActions}>
      <Button
        size="sm"
        variant={!anyFits && game.refreshes > 0 ? 'primary' : 'outline'}
        icon={<Icon name="reload" size="sm" />}
        disabled={game.over || game.refreshes <= 0}
        onClick={handleRefresh}
      >
        {game.refreshes > 0 ? `刷新方块 ×${game.refreshes}` : `刷新方块 (${game.moves % REFRESH_EVERY}/${REFRESH_EVERY})`}
      </Button>
    </div>
    <p className={shared.hint}>
      {!anyFits && game.refreshes > 0
        ? '当前方块放不下了，点击「刷新方块」换一批'
        : selected !== null
          ? '点棋盘放下，方块左上角对齐所点格子'
          : anyFits
            ? '拖动方块到棋盘，或点一下再点格子'
            : '\u00a0'}
    </p>
    {ghost}
  </div>;
}
