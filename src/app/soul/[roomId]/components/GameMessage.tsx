'use client';

import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LoadingOutlined } from '@ant-design/icons';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { useRef, useState } from 'react';
import { getGameMeta } from '@/app/games/catalog';
import { isRankedGame } from '@/app/games/client';
import { GameCover } from '@/app/games/GameCovers';
import { soulChat } from '../../core';
import type { ChatMessage, GameActionInput, GameChoice } from '../../core/types';
import { useSoulStore } from '../../store';
import { DrawingCanvas } from './DrawingCanvas';
import { GAME_CHOICES, GameChoicePicker } from './GameLauncher';
import { ImposterMessageCard } from '../../games/imposter/ImposterGame';
import { formatTime, openGameLeaderboard, openSoulGame } from '../../games/shared';

const primaryClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium';
const cardClass = 'min-w-0 max-w-full p-3 text-left';

function DiceFace({ value }: { value: number }) {
  const positions: Record<number, [number, number][]> = {
    1: [[32, 32]], 2: [[20, 20], [44, 44]], 3: [[20, 20], [32, 32], [44, 44]],
    4: [[20, 20], [44, 20], [20, 44], [44, 44]],
    5: [[20, 20], [44, 20], [32, 32], [20, 44], [44, 44]],
    6: [[20, 18], [44, 18], [20, 32], [44, 32], [20, 46], [44, 46]]
  };
  return <svg width="56" height="56" viewBox="0 0 64 64" role="img" aria-label={`${value} 点骰子`} className="shrink-0 -rotate-6 text-primary">
    <rect x="3" y="3" width="58" height="58" rx="15" className="fill-surface stroke-border" strokeWidth="1.5" />
    {(positions[value] || []).map(([x, y], index) => <circle key={index} cx={x} cy={y} r="4.3" fill="currentColor" />)}
  </svg>;
}

function Hand({ choice, name }: { choice?: GameChoice; name: string }) {
  const hand = GAME_CHOICES.find((item) => item.value === choice);
  return <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
    <span role="img" aria-label={hand?.label || '待揭晓'} className="text-3xl leading-none">{hand?.emoji || '✊'}</span>
    <span className="max-w-full truncate text-xs text-foreground-muted" title={name}>{name}</span>
  </div>;
}

function RpsResult({ message }: { message: ChatMessage }) {
  const game = message.game;
  if (game?.kind !== 'rps') return null;
  return <div className="space-y-3">
    <div className="flex items-center gap-3"><Hand choice={game.hostChoice} name={message.senderName} /><span className="text-xs text-foreground-muted">VS</span><Hand choice={game.guest?.choice} name={game.guest?.name || '聊天伙伴'} /></div>
    <p className="break-words text-center text-sm font-medium text-primary" role="status">{game.winner === 'draw' ? '平局' : `${game.winner === 'host' ? message.senderName : game.guest?.name || '聊天伙伴'} 获胜`}</p>
  </div>;
}

export function GameMessage({ message }: { message: ChatMessage }) {
  const router = useRouter();
  const game = message.game;
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<GameChoice | null>(null);
  const [guess, setGuess] = useState('');
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState('');
  const connected = useSoulStore((state) => state.connectionState === 'connected');
  const canAccess = useSoulStore((state) => state.accessState === 'granted' && !state.room?.readOnly);
  const isSending = useSoulStore((state) => state.isSending);
  const disabled = pending || !connected || !canAccess || isSending;

  const act = async (input: Omit<GameActionInput, 'messageId'>, onSuccess?: () => void) => {
    if (disabled || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError('');
    try {
      if (await soulChat.actOnGame({ messageId: message.id, ...input })) onSuccess?.();
      else setError(useSoulStore.getState().chatError || '操作失败，请重试');
    } catch { setError('操作失败，请重试'); }
    finally { pendingRef.current = false; setPending(false); }
  };

  if (!game) return null;
  if (game.kind === 'imposter') return <ImposterMessageCard message={message} />;
  if (game.kind === 'score') {
    const meta = getGameMeta(game.game);
    const race = game.game === 'stick' && game.raceTime;
    const rankedGameId = !race && isRankedGame(game.game) ? game.game : null;
    const isPool = game.game === 'pool';
    const badge = isPool
      ? game.mode === 'pvp' ? '双人' : '人机'
      : 'rank' in game && game.rank
        ? `第 ${game.rank} 名`
        : '';

    const headline = race ? (race / 100).toFixed(2) + ' 秒' : game.game === 'meow'
      ? `第 ${game.level} 关`
      : game.game === 'pool'
        ? game.winnerName
          ? `${game.winnerName} 获胜`
          : game.outcome === 'win' ? '获胜' : '完赛'
        : `${game.score} 分`;

    const subline = race ? '十桥追影 · 7 天有效' : game.game === 'meow'
      ? formatTime(game.seconds)
      : game.game === 'pool'
        ? game.scoreText || ''
        : '';

    return (
      <Card
        as="section"
        padding="none"
        bodyWrap={false}
        className={`${cardClass} flex w-[256px] flex-col gap-3`}
        aria-label={`${meta.title}战绩`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="h-6 w-9 shrink-0 overflow-hidden rounded-sm bg-surface-inset" aria-hidden="true">
              <GameCover id={game.game} />
            </span>
            <span className="truncate text-caption font-medium text-foreground-secondary">{meta.title}</span>
          </div>
          {badge ? (
            <span className="shrink-0 rounded-sm bg-primary-soft px-1.5 py-0.5 text-caption font-medium tabular-nums text-primary">
              {badge}
            </span>
          ) : null}
        </div>

        <div className="flex items-baseline gap-2">
          <span className="text-heading font-semibold tabular-nums text-foreground">{headline}</span>
          {subline ? <span className="text-caption tabular-nums text-foreground-muted">{subline}</span> : null}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            className="flex-1"
            onClick={() => {
              if (race) {
                router.push('/games/stick?' + new URLSearchParams({ room: message.roomId, challenge: message.id }));
              } else openSoulGame(game.game);
            }}
          >
            {race ? '开始追影' : isPool ? '来一局' : message.isLocal ? '再玩' : '挑战'}
          </Button>
          {rankedGameId ? (
            <Button
              size="sm"
              variant="outline"
              aria-label={`${meta.title}全站排行`}
              icon={<Icon name="trophy" size="sm" />}
              onClick={() => openGameLeaderboard(rankedGameId)}
            >
              排行
            </Button>
          ) : null}
        </div>
      </Card>
    );
  }
  if (game.kind === 'dice') return <Card as="section" padding="none" bodyWrap={false} className={`${cardClass} inline-flex flex-row items-center gap-3 pr-5`} aria-label="掷骰子结果"><DiceFace value={game.value} /><span className="font-medium tabular-nums">{game.value} 点</span></Card>;

  const title = game.kind === 'rps' ? '猜拳' : '你画我猜';
  const finished = game.status === 'completed';
  const drawingCaption = game.kind === 'draw' ? finished ? `谜底：${game.answer || '已揭晓'}` : `${game.wordLength} 个字 · 等待猜中` : '';

  return <>
    {game.kind === 'rps' && (finished ? <Card as="section" padding="none" bodyWrap={false} className={`${cardClass} w-[240px]`} aria-label="猜拳结果"><RpsResult message={message} /></Card> : game.status === 'cancelled' ? <div className="rounded-md bg-surface-hover px-3 py-2 text-xs text-foreground-muted">猜拳已取消</div> :
      <Button data-ui-surface variant="ghost" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={message.isLocal ? '查看猜拳邀请' : '参与猜拳'} className="flex min-w-0 max-w-full items-center gap-3 text-left text-sm"><span className="text-3xl" aria-hidden="true">✊</span><span className="text-xs text-foreground-secondary">猜拳 · 等待应战</span></Button>
    )}
    {game.kind === 'draw' && <Button data-ui-surface variant="ghost" type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={finished ? '查看画作结果' : message.isLocal ? '查看我的画作' : '参与猜画'} className="block min-w-0 max-w-full w-[260px] space-y-2 text-left text-sm">
      <DrawingCanvas strokes={game.strokes} readOnly />
      <span className={`block break-words text-center text-xs ${finished ? 'font-medium text-primary' : 'text-foreground-muted'}`}>{drawingCaption}</span>
      {finished && game.winnerName && <span className="block text-center text-xs text-foreground-muted">{game.winnerName} 猜中了</span>}
    </Button>}

    <Modal className={game.kind === 'draw' ? 'soul-game-modal soul-game-board' : 'soul-game-modal'} title={title} open={open} onCancel={() => setOpen(false)} footer={null} centered destroyOnHidden width={game.kind === 'draw' ? 480 : 360}>
      <div className="space-y-4 pt-2 text-foreground">
        {game.kind === 'rps' && (finished ? <RpsResult message={message} /> : game.status === 'cancelled' ? <p className="text-sm text-foreground-muted">邀请已取消</p> : message.isLocal ? <p className="py-6 text-center text-sm text-foreground-muted">等待对方出拳</p> : <>
          <GameChoicePicker value={choice} onChange={hand => { setChoice(hand); void act({ action: 'join', choice: hand }); }} disabled={disabled} />
        </>)}
        {game.kind === 'draw' && <>
          <DrawingCanvas strokes={game.strokes} readOnly />
          <p className="break-words text-center text-sm font-medium">{drawingCaption}</p>
          {game.guesses.length > 0 && <div className="max-h-48 space-y-2 overflow-y-auto text-xs text-foreground-secondary" aria-label={finished ? '猜测结果' : '最近的猜测'}>{(finished ? game.guesses : game.guesses.slice(-3)).map((item, index) => <p key={`${item.timestamp}-${index}`} className="flex items-start justify-between gap-3"><span className="min-w-0 break-words">{item.name}：{item.text}</span>{finished && <span className={`shrink-0 font-medium ${item.correct ? 'text-success' : 'text-foreground-muted'}`}>{item.correct ? '✓ 正确' : '✕ 未猜中'}</span>}</p>)}</div>}
          {!finished && !message.isLocal && <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (guess.trim()) void act({ action: 'guess', guess: guess.trim() }, () => setGuess('')); }}>
            <Input value={guess} onChange={(event) => setGuess(Array.from(event.target.value).slice(0, 40).join(''))} onKeyDown={(event) => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault(); }} disabled={disabled} placeholder="我猜是…" aria-label="你的猜测" autoComplete="off" className="min-w-0 flex-1" />
            <Button variant="primary" type="submit" className={primaryClass} disabled={disabled || !guess.trim()}>{pending ? <LoadingOutlined /> : '猜一下'}</Button>
          </form>}
        </>}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        {(!connected || !canAccess) && !finished && <p role="status" className="text-xs text-foreground-muted">{!connected ? '连接已断开' : '请先加入聊天'}</p>}
      </div>
    </Modal>
  </>;
}
