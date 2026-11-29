'use client';

import { Input } from '@/components/ui/input';

import { Popover } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import styles from './chat-menus.module.css';

import { Modal } from '@/components/ui/modal';
import { useId, useRef, useState } from 'react';
import { soulChat } from '../../core';
import type { DrawingStroke, GameChoice, GameCreateInput } from '../../core/types';
import { useSoulStore } from '../../store';
import { DrawingCanvas } from './DrawingCanvas';
import { BlocksGame } from '../../games/blocks/BlocksGame';
import { ImposterPanel, ImposterSetupModal } from '../../games/imposter/ImposterGame';
import { MeowGame } from '../../games/meow/MeowGame';
import { useOpenSoulGame, type SoloGameKind } from '../../games/shared';

export const GAME_CHOICES: { value: GameChoice; emoji: string; label: string }[] = [
  { value: 'rock', emoji: '✊', label: '石头' },
  { value: 'scissors', emoji: '✌️', label: '剪刀' },
  { value: 'paper', emoji: '✋', label: '布' }
];

const WORDS = ['小猫', '火箭', '向日葵', '热气球', '冰淇淋', '自行车', '宇航员', '彩虹'];
const primaryButtonClass = 'inline-flex min-h-9 items-center justify-center gap-2 px-4 py-2 text-sm font-medium';

export function GameChoicePicker({ value, onChange, disabled = false }: { value: GameChoice | null; onChange: (choice: GameChoice) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="选择猜拳手势">
      {GAME_CHOICES.map((choice) => (
        <Button variant="ghost" key={choice.value} type="button" aria-pressed={value === choice.value} onClick={() => onChange(choice.value)} disabled={disabled} className="flex min-w-0 flex-col items-center gap-1.5 px-2 py-3 text-sm">
          <span className="text-2xl leading-none" aria-hidden="true">{choice.emoji}</span>
          <span>{choice.label}</span>
        </Button>
      ))}
    </div>
  );
}

export function GameSetupModal({ kind, onClose }: { kind: 'rps' | 'draw'; onClose: () => void }) {
  const wordInputId = useId();
  const [choice, setChoice] = useState<GameChoice | null>(null);
  const [word, setWord] = useState(WORDS[0]);
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState('');
  const connected = useSoulStore((state) => state.connectionState === 'connected');
  const isSending = useSoulStore((state) => state.isSending);
  const disabled = pending || !connected || isSending;
  const wordLength = Array.from(word.trim()).length;

  const submit = async () => {
    if (disabled || pendingRef.current) return;
    let input: GameCreateInput;
    if (kind === 'rps') {
      if (!choice) { setError('先选一个手势吧。'); return; }
      input = { kind: 'rps', choice };
    } else {
      if (wordLength < 2 || wordLength > 12) { setError('谜底需要 2–12 个字。'); return; }
      if (!strokes.length) { setError('先画几笔，再邀请大家来猜吧。'); return; }
      input = { kind: 'draw', word: word.trim(), strokes };
    }
    pendingRef.current = true;
    setPending(true);
    setError('');
    try {
      if (await soulChat.createGame(input)) onClose();
      else setError(useSoulStore.getState().chatError || (kind === 'draw' ? '发起失败，请重试。你的画作仍保留在这里。' : '发起失败，请重试。'));
    } catch {
      setError('发起失败，请稍后重试。');
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <Modal className="soul-game-modal" title={kind === 'rps' ? '✊ 来一局猜拳' : '🎨 你画我猜'} open onCancel={onClose} footer={null} centered destroyOnHidden width={kind === 'draw' ? 560 : 380} closable={!pending} mask={{ closable: !pending }} keyboard={!pending}>
      <div className="space-y-4 pt-1 text-sm text-foreground">
        {kind === 'rps' ? (
          <>
            <p className="text-foreground-muted">悄悄选好你的手势，邀请星球上的伙伴应战。双方出拳后一起揭晓！</p>
            <GameChoicePicker value={choice} onChange={setChoice} disabled={disabled} />
          </>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={wordInputId} className="font-medium">画什么？</label>
                <span className="text-xs text-foreground-muted">2–12 个字 · 揭晓前保密</span>
              </div>
              <Input id={wordInputId} value={word} onChange={(event) => setWord(Array.from(event.target.value).slice(0, 12).join(''))} disabled={disabled} autoComplete="off" placeholder="输入你的谜底" className="w-full" />
              <div className="flex flex-wrap gap-1.5">
                {WORDS.map((suggestion) => (
                  <Button size="sm" aria-pressed={word === suggestion} variant="ghost" key={suggestion} type="button" onClick={() => setWord(suggestion)} disabled={disabled} className="px-2.5 py-1 text-xs">{suggestion}</Button>
                ))}
              </div>
            </div>
            <DrawingCanvas strokes={strokes} onChange={setStrokes} disabled={disabled} />
            <p className="text-xs text-foreground-muted">画图表达，别把谜底写出来哦。发出后，大家可以直接在画作下猜答案。</p>
          </>
        )}

        {(!connected || error) && <p role="alert" className="text-xs text-danger">{!connected ? '连接已断开，恢复连接后可以继续发起。' : error}</p>}
        <div className="flex justify-end gap-2 pt-3">
          <Button variant="ghost" type="button" disabled={pending} onClick={onClose} className="px-4 py-2 text-sm">取消</Button>
          <Button variant="primary" type="button" loading={pending} icon={<Icon name="arrow-right" />} onClick={() => void submit()} disabled={disabled || (kind === 'rps' ? !choice : !strokes.length || wordLength < 2)} className={primaryButtonClass}>
            {pending ? '正在发起…' : kind === 'rps' ? '出拳并邀请' : '发起你画我猜'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

const SOLO_TITLES: Record<SoloGameKind, string> = { meow: '🐱 一只猫一格', blocks: '🧱 落一块' };

/** 单人小游戏面板：一只猫一格、落一块。 */
export function SoloGameModal({ kind, onClose }: { kind: SoloGameKind; onClose: () => void }) {
  return (
    <Modal className="soul-game-modal" title={SOLO_TITLES[kind]} open onCancel={onClose} footer={null} centered destroyOnHidden width={440} draggable={false}>
      {kind === 'meow' ? <MeowGame /> : <BlocksGame />}
    </Modal>
  );
}

export function GameLauncher() {
  const [open, setOpen] = useState(false);
  const [setup, setSetup] = useState<'rps' | 'draw' | null>(null);
  const [solo, setSolo] = useState<SoloGameKind | null>(null);
  const [imposterSetup, setImposterSetup] = useState(false);
  const [imposterId, setImposterId] = useState('');
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState('');
  const connected = useSoulStore((state) => state.connectionState === 'connected');
  const isSending = useSoulStore((state) => state.isSending);
  const disabled = !connected || isSending || pending;

  const rollDice = async () => {
    if (disabled || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError('');
    try {
      if (await soulChat.createGame({ kind: 'dice' })) setOpen(false);
      else setError(useSoulStore.getState().chatError || '骰子没掷出去，再试一次吧。');
    } catch {
      setError('骰子没掷出去，再试一次吧。');
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const launch = (kind: Exclude<GameKind, 'dice'>) => {
    setOpen(false);
    if (kind === 'meow' || kind === 'blocks') setSolo(kind);
    else if (kind === 'imposter') setImposterSetup(true);
    else setSetup(kind);
  };
  useOpenSoulGame((kind) => { if (kind !== 'dice') launch(kind); else void rollDice(); });

  const groups: { heading: string; games: { kind: GameKind; emoji: string; name: string; description: string }[] }[] = [
    { heading: '一起玩', games: [
      { kind: 'imposter', emoji: '🕵️', name: '卧底词', description: '谁拿到了不一样的词' },
      { kind: 'draw', emoji: '🎨', name: '你画我猜', description: '画出来，等伙伴来猜' },
      { kind: 'rps', emoji: '✊', name: '猜拳', description: '石头剪刀布' },
      { kind: 'dice', emoji: '🎲', name: '掷骰子', description: '看看掷出几点' }
    ] },
    { heading: '一个人玩', games: [
      { kind: 'meow', emoji: '🐱', name: '一只猫一格', description: '每行每列一只猫' },
      { kind: 'blocks', emoji: '🧱', name: '落一块', description: '填满一行就消除' }
    ] }
  ];

  return (
    <>
      <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setError(''); }} trigger="click" placement="top" width="min(288px, calc(100vw - 24px))" fitViewport boundaryPadding={12} radius="lg" arrow={false} bodyStyle={{ padding: 4 }} content={
        <div className={styles.gameMenu}>
          {groups.map((group) => <div key={group.heading} role="group" aria-label={group.heading}>
            <div className={styles.gameHeading}>{group.heading}</div>
            {group.games.map((game) => (
              <Button variant="ghost" align="start" key={game.kind} type="button" disabled={game.kind === 'meow' || game.kind === 'blocks' ? pending : disabled} onClick={() => { if (game.kind === 'dice') void rollDice(); else launch(game.kind); }} className={styles.gameButton}>
                <span aria-hidden="true" className={styles.gameIcon}>{game.kind === 'dice' && pending ? <Icon name="loading" /> : game.emoji}</span>
                <span className={styles.gameCopy}><span className={styles.gameName}>{game.name}</span><span className={styles.gameDescription}>{game.description}</span></span>
              </Button>
            ))}
          </div>)}
          {error && <p role="alert" className="px-2 py-1.5 text-xs text-danger">{error}</p>}
        </div>
      }>
        <Button size="sm" variant="ghost" type="button" disabled={disabled} aria-label="聊天室小游戏" aria-expanded={open} className="inline-flex h-8 items-center justify-center gap-1.5 px-2 text-xs">
          <Icon name="apps" /><span className="hidden sm:inline">小游戏</span>
        </Button>
      </Popover>
      {setup && <GameSetupModal key={setup} kind={setup} onClose={() => setSetup(null)} />}
      {solo && <SoloGameModal key={solo} kind={solo} onClose={() => setSolo(null)} />}
      {imposterSetup && <ImposterSetupModal onClose={() => setImposterSetup(false)} onCreated={(id) => { setImposterSetup(false); setImposterId(id); }} />}
      {imposterId && <ImposterPanel key={imposterId} messageId={imposterId} onClose={() => setImposterId('')} />}
    </>
  );
}

type GameKind = 'dice' | 'rps' | 'draw' | 'imposter' | SoloGameKind;
