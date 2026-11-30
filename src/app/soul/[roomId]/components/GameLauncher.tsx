'use client';

import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Popover } from '@/components/ui/popover';
import { Tabs } from '@/components/ui/tabs';
import { GAMES_CATALOG, PARTY_GAMES_CATALOG, type GameId } from '@/app/games/catalog';
import { GameCover } from '@/app/games/GameCovers';
import { soulChat } from '../../core';
import type { DrawingStroke, GameChoice, GameCreateInput } from '../../core/types';
import { useSoulStore } from '../../store';
import { DrawingCanvas } from './DrawingCanvas';
import { ImposterPanel, ImposterSetupModal } from '../../games/imposter/ImposterGame';
import { openSoulGame, useOpenSoulGame } from '../../games/shared';
import styles from './chat-menus.module.css';

export const GAME_CHOICES: { value: GameChoice; emoji: string; label: string }[] = [
  { value: 'rock', emoji: '✊', label: '石头' },
  { value: 'scissors', emoji: '✌️', label: '剪刀' },
  { value: 'paper', emoji: '✋', label: '布' }
];

const WORDS = ['小猫', '火箭', '向日葵', '热气球', '冰淇淋', '自行车', '宇航员', '彩虹'];
const primaryButtonClass = 'inline-flex min-h-9 items-center justify-center gap-2 px-4 py-2 text-sm font-medium';

export function GameChoicePicker({
  value,
  onChange,
  disabled = false
}: {
  value: GameChoice | null;
  onChange: (choice: GameChoice) => void;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="选择猜拳手势">
      {GAME_CHOICES.map((choice) => (
        <Button
          variant="ghost"
          key={choice.value}
          type="button"
          aria-pressed={value === choice.value}
          onClick={() => onChange(choice.value)}
          disabled={disabled}
          className="flex min-w-0 flex-col items-center gap-1.5 px-2 py-3 text-sm"
        >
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
      else setError(useSoulStore.getState().chatError || '发起失败，请重试。');
    } catch {
      setError('发起失败，请稍后重试。');
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  return (
    <Modal
      className="soul-game-modal"
      title={kind === 'rps' ? '✊ 猜拳' : '🎨 你画我猜'}
      open
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      width={kind === 'draw' ? 560 : 380}
      closable={!pending}
      mask={{ closable: !pending }}
      keyboard={!pending}
    >
      <div className="space-y-4 pt-1 text-sm text-foreground">
        {kind === 'rps' ? (
          <GameChoicePicker value={choice} onChange={setChoice} disabled={disabled} />
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={wordInputId} className="font-medium">谜底</label>
                <span className="text-caption text-foreground-muted">2–12 个字</span>
              </div>
              <Input
                id={wordInputId}
                value={word}
                onChange={(event) => setWord(Array.from(event.target.value).slice(0, 12).join(''))}
                disabled={disabled}
                autoComplete="off"
                placeholder="输入谜底"
                className="w-full"
              />
              <div className="flex flex-wrap gap-1.5">
                {WORDS.map((suggestion) => (
                  <Button
                    size="sm"
                    aria-pressed={word === suggestion}
                    variant="ghost"
                    key={suggestion}
                    type="button"
                    onClick={() => setWord(suggestion)}
                    disabled={disabled}
                    className="px-2.5 py-1 text-xs"
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
            </div>
            <DrawingCanvas strokes={strokes} onChange={setStrokes} disabled={disabled} />
          </>
        )}

        {(!connected || error) && (
          <p role="alert" className="text-caption text-danger">
            {!connected ? '连接已断开' : error}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" type="button" disabled={pending} onClick={onClose}>取消</Button>
          <Button
            variant="primary"
            type="button"
            loading={pending}
            icon={<Icon name="arrow-right" />}
            onClick={() => void submit()}
            disabled={disabled || (kind === 'rps' ? !choice : !strokes.length || wordLength < 2)}
            className={primaryButtonClass}
          >
            {kind === 'rps' ? '出拳' : '发起'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function GameLauncher() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'arcade' | 'party'>('arcade');
  const [setup, setSetup] = useState<'rps' | 'draw' | null>(null);
  const [imposterSetup, setImposterSetup] = useState(false);
  const [imposterId, setImposterId] = useState('');
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState('');

  const connected = useSoulStore((state) => state.connectionState === 'connected');
  const isSending = useSoulStore((state) => state.isSending);
  const direct = useSoulStore((state) => state.room?.kind === 'direct');
  const partyDisabled = !connected || isSending || pending;

  const rollDice = async () => {
    if (partyDisabled || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError('');
    try {
      if (await soulChat.createGame({ kind: 'dice' })) setOpen(false);
      else setError(useSoulStore.getState().chatError || '发送失败');
    } catch {
      setError('发送失败');
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  const launchParty = (kind: 'imposter' | 'draw' | 'rps' | 'dice') => {
    if (direct) return;
    if (kind === 'dice') {
      void rollDice();
      return;
    }
    setOpen(false);
    if (kind === 'imposter') setImposterSetup(true);
    else setSetup(kind);
  };

  const launchArcade = (id: GameId) => {
    setOpen(false);
    openSoulGame(id);
  };

  useOpenSoulGame((kind) => {
    if (kind === 'imposter' || kind === 'draw' || kind === 'rps' || kind === 'dice') {
      launchParty(kind);
    }
  });

  const arcadeGrid = (
    <div className={styles.gameGrid} role="group" aria-label="星游">
      {GAMES_CATALOG.map((game) => (
        <button
          key={game.id}
          type="button"
          className={styles.gameTile}
          onClick={() => launchArcade(game.id)}
        >
          <span className={styles.gameCoverWrap} aria-hidden="true">
            <GameCover id={game.id} />
          </span>
          <span className={styles.gameTileTitle}>{game.title}</span>
        </button>
      ))}
    </div>
  );

  const partyGrid = (
    <div className={styles.gameGrid} role="group" aria-label="一起玩">
      {PARTY_GAMES_CATALOG.map((game) => (
        <button
          key={game.id}
          type="button"
          className={styles.partyTile}
          disabled={partyDisabled}
          onClick={() => launchParty(game.id)}
        >
          <span className={styles.partyEmoji} aria-hidden="true">
            {game.id === 'dice' && pending ? <Icon name="loading" /> : game.emoji}
          </span>
          <span className={styles.partyName}>{game.title}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError('');
        }}
        trigger="click"
        placement="top"
        width="min(324px, calc(100vw - 24px))"
        fitViewport
        boundaryPadding={12}
        radius="lg"
        arrow={false}
        bodyStyle={{ padding: 0 }}
        content={
          <div className={styles.gameMenu}>
            {!direct ? (
              <Tabs
                size="sm"
                block
                activeKey={tab}
                onChange={(key) => setTab(key as 'arcade' | 'party')}
                items={[
                  { key: 'arcade', label: '星游' },
                  { key: 'party', label: '一起玩' }
                ]}
              />
            ) : null}

            {direct || tab === 'arcade' ? arcadeGrid : partyGrid}

            {error ? (
              <p role="alert" className="px-1 text-caption text-danger">
                {error}
              </p>
            ) : null}
          </div>
        }
      >
        <Button
          size="sm"
          variant="ghost"
          type="button"
          aria-label="星游"
          aria-expanded={open}
          className="inline-flex h-8 items-center justify-center gap-1.5 px-2 text-xs"
        >
          <Icon name="apps" />
          <span className="hidden sm:inline">星游</span>
        </Button>
      </Popover>

      {setup ? <GameSetupModal key={setup} kind={setup} onClose={() => setSetup(null)} /> : null}
      {imposterSetup ? (
        <ImposterSetupModal
          onClose={() => setImposterSetup(false)}
          onCreated={(id) => {
            setImposterSetup(false);
            setImposterId(id);
          }}
        />
      ) : null}
      {imposterId ? <ImposterPanel key={imposterId} messageId={imposterId} onClose={() => setImposterId('')} /> : null}
    </>
  );
}
