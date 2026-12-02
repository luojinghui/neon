'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Popconfirm } from '@/components/ui/popconfirm';
import { Radio } from '@/components/ui/radio';
import { useEffect, useRef, useState } from 'react';
import { soulChat } from '../../core';
import type { ChatMessage, GameActionInput, ImposterCard, ImposterGame, ImposterMode, ImposterPlayer } from '../../core/types';
import { useSoulStore } from '../../store';
import { getAvatarUrl } from '../../[roomId]/components/types';
import { RulesPanel, RulesToggle } from '../shared';
import shared from '../games.module.css';
import styles from './imposter.module.css';

const RULES = ['大家拿到同一个词，卧底的词不一样', '轮流用一句话描述，别直接说出词', '投票找出卧底，卧底撑到最后就赢'];
const MODE_LABEL: Record<ImposterMode, string> = { blank: '无词卧底', similar: '近义卧底' };
const MODE_HINT: Record<ImposterMode, string> = { blank: '卧底只知道类别', similar: '卧底拿到相近的词' };
const PHASE: Record<ImposterGame['status'], string> = { lobby: '等人加入', clue: '描述', vote: '投票', guess: '卧底猜词', completed: '已结束', cancelled: '已取消' };

function initials(name: string) {
  return Array.from(name.trim() || '星')[0];
}

export function Avatar({ player, size = 'md' }: { player: ImposterPlayer; size?: 'sm' | 'md' }) {
  const [failed, setFailed] = useState(false);
  return <span className={styles.avatar} data-size={size} aria-hidden="true">
    {failed ? initials(player.name) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={getAvatarUrl(player.userId, player.avatar, player.publicKey)} alt="" draggable={false} onError={() => setFailed(true)} />
    )}
  </span>;
}

function useGameMessage(messageId: string) {
  return useSoulStore((state) => state.messages.find((item) => item.id === messageId));
}

function useGameAction(messageId: string) {
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const run = async (input: Omit<GameActionInput, 'messageId'>, after?: () => void) => {
    if (pending) return;
    setPending(input.action);
    setError('');
    try {
      if (await soulChat.actOnGame({ messageId, ...input })) after?.();
      else setError(useSoulStore.getState().chatError || '操作失败，请重试');
    } catch { setError('操作失败，请重试'); }
    finally { setPending(''); }
  };
  return { pending, error, run };
}

/** 发起一局：选模式后在聊天里放出等人卡片。 */
export function ImposterSetupModal({ onClose, onCreated }: { onClose: () => void; onCreated: (messageId: string) => void }) {
  const [mode, setMode] = useState<ImposterMode>('blank');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const connected = useSoulStore((state) => state.connectionState === 'connected');
  const create = async () => {
    setPending(true);
    setError('');
    const ok = await createImposterLobby(mode);
    setPending(false);
    if (ok) onCreated(ok);
    else setError(useSoulStore.getState().chatError || '发起失败，请重试');
  };
  return <Modal className="soul-game-modal" title="🕵️ 卧底词" open onCancel={onClose} footer={null} centered destroyOnHidden width={420} draggable={false}>
    <div className={shared.stage}>
      <RulesPanel open rules={RULES} />
      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-body font-medium">模式</legend>
        <Radio.Group<ImposterMode> appearance="card" aria-label="卧底模式" value={mode} onChange={(event) => setMode(event.target.value)} options={[
          { value: 'blank', label: MODE_LABEL.blank, description: MODE_HINT.blank, icon: <Icon name="eye-invisible" /> },
          { value: 'similar', label: MODE_LABEL.similar, description: MODE_HINT.similar, icon: <Icon name="swap" /> }
        ]} />
      </fieldset>
      <p className="text-caption text-foreground-muted">3–10 人，发起后星友在聊天里点加入。</p>
      {(error || !connected) && <p role="alert" className="text-caption text-danger">{connected ? error : '连接已断开'}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={pending}>取消</Button>
        <Button variant="primary" loading={pending} disabled={!connected} icon={<Icon name="arrow-right" />} onClick={() => void create()}>发起</Button>
      </div>
    </div>
  </Modal>;
}

async function createImposterLobby(mode: ImposterMode): Promise<string | null> {
  const ok = await soulChat.createGame({ kind: 'imposter', mode }).catch(() => false);
  if (!ok) return null;
  const mine = useSoulStore.getState().messages.filter((item) => item.isLocal && item.game?.kind === 'imposter' && item.game.status === 'lobby');
  return mine.at(-1)?.id || null;
}

/** 聊天流里的卧底词卡片。 */
export function ImposterMessageCard({ message }: { message: ChatMessage }) {
  const [open, setOpen] = useState(false);
  const game = message.game as ImposterGame;
  const self = soulChat.getSelfKey();
  const joined = game.players.some((player) => player.publicKey === self);
  const { pending, error, run } = useGameAction(message.id);
  const connected = useSoulStore((state) => state.connectionState === 'connected' && state.accessState === 'granted');
  const ended = game.status === 'completed' || game.status === 'cancelled';
  const status = game.status === 'completed'
    ? game.winner === 'civilians' ? '平民获胜' : game.winner === 'imposters' ? '卧底获胜' : '已结束'
    : game.status === 'lobby' ? `${game.players.length} 人已加入` : game.status === 'cancelled' ? '已取消' : `第 ${game.round} 轮 · ${PHASE[game.status]}`;

  return <>
    <section className={styles.card} data-ended={ended || undefined} aria-label="卧底词">
      <div className={styles.cardHead}>
        <span className={styles.cardIcon} aria-hidden="true">🕵️</span>
        <span className="min-w-0 flex-1">
          <span className={styles.cardTitle}>卧底词</span>
          <span className={styles.cardMeta}>{MODE_LABEL[game.mode]} · {status}</span>
        </span>
      </div>
      <div className={styles.stack} aria-label={`${game.players.length} 位玩家`}>
        {game.players.slice(0, 6).map((player) => <span key={player.publicKey} data-out={!player.alive || undefined}><Avatar player={player} size="sm" /></span>)}
        {game.players.length > 6 && <span className={styles.more}>+{game.players.length - 6}</span>}
      </div>
      <div className="flex gap-2">
        {game.status === 'lobby' && !joined && <Button size="sm" variant="primary" disabled={!connected} loading={pending === 'join'} onClick={() => void run({ action: 'join' }, () => setOpen(true))}>加入</Button>}
        <Button size="sm" variant={game.status === 'lobby' && !joined ? 'outline' : 'primary'} onClick={() => setOpen(true)} aria-haspopup="dialog">{ended ? '看结果' : joined ? '进入' : game.status === 'lobby' ? '查看' : '围观'}</Button>
      </div>
      {error && <p role="alert" className="text-caption text-danger">{error}</p>}
    </section>
    {open && <ImposterPanel messageId={message.id} onClose={() => setOpen(false)} />}
  </>;
}

function IdentityCard({ messageId, game }: { messageId: string; game: ImposterGame }) {
  const [card, setCard] = useState<ImposterCard | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const started = game.round > 0;
  useEffect(() => { setCard(null); setFlipped(false); }, [messageId, started]);
  const reveal = async () => {
    if (flipped) { setFlipped(false); return; }
    if (card) { setFlipped(true); return; }
    setLoading(true);
    setError('');
    try { setCard(await soulChat.peekGame(messageId)); setFlipped(true); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '没拿到身份牌'); }
    finally { setLoading(false); }
  };
  return <div className={styles.identity}>
    <Button variant="ghost" data-ui-surface className={styles.flip} data-flipped={flipped || undefined} onClick={() => void reveal()} aria-label={flipped ? '盖上身份牌' : '查看我的词'} aria-busy={loading || undefined}>
      <span className={styles.flipInner}>
        <span className={styles.face} data-side="back">
          <span className={styles.faceMark} aria-hidden="true">{loading ? <Icon name="loading" /> : '?'}</span>
          <span className={styles.faceHint}>点开看我的词</span>
        </span>
        <span className={styles.face} data-side="front" data-imposter={card?.imposter || undefined}>
          {card?.imposter ? <>
            <span className={styles.faceLabel}>你是卧底</span>
            <span className={styles.faceWord}>🕵️</span>
            <span className={styles.faceHint}>类别：{card.category}</span>
          </> : <>
            <span className={styles.faceLabel}>你的词</span>
            <span className={styles.faceWord}>{card?.word}</span>
            <span className={styles.faceHint}>{card?.category ? `类别：${card.category}` : '别让旁人看到'}</span>
          </>}
        </span>
      </span>
    </Button>
    {error && <p role="alert" className="text-caption text-danger">{error}</p>}
  </div>;
}

function PlayerTile({ player, game, self, selectable, selected, onSelect, hostKey }: {
  player: ImposterPlayer; game: ImposterGame; self: string; selectable: boolean; selected: boolean; onSelect: () => void; hostKey: string;
}) {
  const speaking = game.turn === player.publicKey && (game.status === 'clue' || game.status === 'guess');
  const voted = game.status === 'vote' && game.voted.includes(player.publicKey);
  const imposter = game.status === 'completed' && game.reveal?.imposters.includes(player.publicKey);
  const tag = player.publicKey === self ? '我' : player.publicKey === hostKey ? '房主' : '';
  const content = <>
    <Avatar player={player} />
    <span className={styles.tileName}>{player.name}</span>
    {tag && <span className={styles.tileTag}>{tag}</span>}
    {voted && <span className={styles.tileBadge} aria-label="已投票"><Icon name="check" size="sm" /></span>}
    {imposter && <span className={styles.tileBadge} data-tone="danger">卧底</span>}
  </>;
  const common = { className: styles.tile, 'data-out': !player.alive || undefined, 'data-speaking': speaking || undefined, 'data-selected': selected || undefined };
  if (selectable) return <div {...common}>{content}<Button variant="ghost" data-ui-surface className={styles.voteHit}
    aria-pressed={selected} aria-label={`投给 ${player.name}`} onClick={onSelect}/></div>;
  return <div {...common}>{content}</div>;
}

export function ImposterPanel({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const message = useGameMessage(messageId);
  const self = soulChat.getSelfKey();
  const { pending, error, run } = useGameAction(messageId);
  const connected = useSoulStore((state) => state.connectionState === 'connected' && state.accessState === 'granted');
  const [clue, setClue] = useState('');
  const [guess, setGuess] = useState('');
  const [target, setTarget] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [againPending, setAgainPending] = useState(false);
  const [nextId, setNextId] = useState('');
  const cluesRef = useRef<HTMLDivElement>(null);
  const game = message?.game?.kind === 'imposter' ? message.game : null;

  useEffect(() => { setTarget(''); }, [game?.status, game?.round]);
  useEffect(() => { cluesRef.current?.scrollTo({ top: cluesRef.current.scrollHeight, behavior: 'smooth' }); }, [game?.clues.length]);

  if (nextId) return <ImposterPanel key={nextId} messageId={nextId} onClose={onClose} />;
  if (!message || !game) return <Modal title="卧底词" open onCancel={onClose} footer={null} centered width={440}><p className="py-6 text-center text-foreground-muted">这局已经不在了</p></Modal>;

  const hostKey = message.senderKey || '';
  const isHost = message.isLocal;
  const me = game.players.find((player) => player.publicKey === self);
  const joined = !!me;
  const alive = game.players.filter((player) => player.alive);
  const speaker = game.players.find((player) => player.publicKey === game.turn);
  const disabled = !connected || !!pending;
  const inPlay = game.status === 'clue' || game.status === 'vote' || game.status === 'guess';
  const roundClues = game.clues.filter((item) => item.round === game.round);
  const earlierRounds = [...new Set(game.clues.filter((item) => item.round < game.round).map((item) => item.round))];
  const canVote = game.status === 'vote' && !!me?.alive && !game.voted.includes(self);

  const playAgain = async () => {
    setAgainPending(true);
    const id = await createImposterLobby(game.mode);
    setAgainPending(false);
    if (id) setNextId(id);
  };

  const title = <span className="flex items-center gap-2">🕵️ 卧底词{inPlay && <span className={styles.phase}>第 {game.round} 轮 · {PHASE[game.status]}</span>}</span>;

  return <Modal className="soul-game-modal soul-game-board" title={title} open onCancel={onClose} footer={null} centered destroyOnHidden width={480} draggable={false}>
    <div className={shared.stage}>
      {game.status === 'lobby' && <>
        <div className={shared.bar}>
          <span className="text-caption text-foreground-secondary">{MODE_LABEL[game.mode]} · {MODE_HINT[game.mode]}</span>
          <RulesToggle open={rulesOpen} onToggle={() => setRulesOpen((value) => !value)} />
        </div>
        <RulesPanel open={rulesOpen} rules={RULES} />
        {isHost && <div className={styles.modes} role="group" aria-label="切换模式">
          {(['blank', 'similar'] as const).map((mode) => <Button key={mode} size="sm" variant="ghost" aria-pressed={game.mode === mode} disabled={disabled} onClick={() => { if (game.mode !== mode) void run({ action: 'mode', mode }); }}>{MODE_LABEL[mode]}</Button>)}
        </div>}
        <div className={styles.grid}>
          {game.players.map((player) => <PlayerTile key={player.publicKey} player={player} game={game} self={self} hostKey={hostKey} selectable={false} selected={false} onSelect={() => undefined} />)}
          {Array.from({ length: Math.max(0, 3 - game.players.length) }, (_, index) => <div key={`seat-${index}`} className={styles.seat}>空位</div>)}
        </div>
        <p className={shared.hint}>{game.players.length < 3 ? `还差 ${3 - game.players.length} 人` : isHost ? '人齐了就开始吧' : '等房主开始'}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {isHost ? <>
            <Button variant="ghost" disabled={disabled} loading={pending === 'finish'} onClick={() => void run({ action: 'finish' })}>取消这局</Button>
            <Button variant="primary" disabled={disabled || game.players.length < 3} loading={pending === 'start'} icon={<Icon name="play-circle-filled" />} onClick={() => void run({ action: 'start' })}>开始发词</Button>
          </> : joined ? <Button variant="outline" disabled={disabled} loading={pending === 'leave'} onClick={() => void run({ action: 'leave' })}>退出</Button>
            : <Button variant="primary" disabled={disabled || game.players.length >= 10} loading={pending === 'join'} icon={<Icon name="user-add" />} onClick={() => void run({ action: 'join' })}>加入</Button>}
        </div>
      </>}

      {inPlay && <>
        {joined ? <IdentityCard messageId={messageId} game={game} /> : <p className={styles.spectate}><Icon name="eye" /> 围观中</p>}
        {game.lastOut !== undefined && game.round > 1 && game.status !== 'guess' && <p className={styles.banner} data-tone={game.lastOut?.imposter ? 'success' : undefined}>
          {game.lastOut ? `${game.lastOut.name} 出局 · ${game.lastOut.imposter ? '是卧底' : '不是卧底'}` : '平票，无人出局'}
        </p>}
        {game.status === 'guess' && <p className={styles.banner} data-tone="success">{game.lastOut?.name} 是卧底！最后机会：猜出平民的词就翻盘</p>}

        <div className={styles.grid}>
          {game.players.map((player) => <PlayerTile key={player.publicKey} player={player} game={game} self={self} hostKey={hostKey}
            selectable={canVote && player.alive && player.publicKey !== self} selected={target === player.publicKey} onSelect={() => setTarget(player.publicKey)} />)}
        </div>

        <div ref={cluesRef} className={styles.clues} aria-label="描述记录">
          {earlierRounds.length > 0 && <details className={styles.earlier}>
            <summary>前 {earlierRounds.length} 轮</summary>
            {earlierRounds.map((round) => <div key={round} className={styles.roundBlock}>
              <span className={styles.roundLabel}>第 {round} 轮</span>
              {game.clues.filter((item) => item.round === round).map((item, index) => <p key={index} className={styles.clue}><b>{item.name}</b>{item.skipped ? <i>跳过</i> : item.text}</p>)}
              {(() => { const result = game.history.find((item) => item.round === round); return result ? <p className={styles.roundOut}>{result.out ? `${result.out.name} 出局` : '平票'}</p> : null; })()}
            </div>)}
          </details>}
          {roundClues.length === 0 && <p className={styles.empty}>还没有人描述</p>}
          {roundClues.map((item, index) => <p key={index} className={styles.clue} data-self={item.publicKey === self || undefined}><b>{item.name}</b>{item.skipped ? <i>跳过</i> : item.text}</p>)}
        </div>

        {game.status === 'clue' && (game.turn === self ? <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (clue.trim()) void run({ action: 'clue', clue: clue.trim() }, () => setClue('')); }}>
          <Input autoFocus value={clue} onChange={(event) => setClue(Array.from(event.target.value).slice(0, 12).join(''))} onKeyDown={(event) => { if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault(); }} placeholder="一句话描述你的词" aria-label="描述" maxLength={24} autoComplete="off" className="min-w-0 flex-1" disabled={disabled} />
          <Button type="submit" variant="primary" disabled={disabled || !clue.trim()} loading={pending === 'clue'}>发送</Button>
        </form> : <p className={shared.hint}>轮到 <b>{speaker?.name}</b> 描述</p>)}

        {game.status === 'vote' && (canVote
          ? <Button variant="primary" block disabled={disabled || !target} loading={pending === 'vote'} onClick={() => void run({ action: 'vote', target })}>{target ? `投给 ${game.players.find((item) => item.publicKey === target)?.name}` : '点上方头像选择卧底'}</Button>
          : <p className={shared.hint}>{me?.alive ? '已投票' : me ? '你已出局' : '围观中'} · {game.voted.length}/{alive.length} 已投</p>)}

        {game.status === 'guess' && (game.turn === self ? <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (guess.trim()) void run({ action: 'guess', guess: guess.trim() }); }}>
          <Input autoFocus value={guess} onChange={(event) => setGuess(Array.from(event.target.value).slice(0, 8).join(''))} placeholder="平民的词是…" aria-label="猜词" autoComplete="off" className="min-w-0 flex-1" disabled={disabled} />
          <Button type="submit" variant="primary" disabled={disabled || !guess.trim()} loading={pending === 'guess'}>猜</Button>
        </form> : <p className={shared.hint}>{speaker?.name} 正在猜词…</p>)}

        {(isHost || (game.status === 'guess' && game.turn === self)) && <details>
          <summary className="cursor-pointer text-caption text-foreground-secondary">本局操作</summary>
          <div className="flex flex-wrap gap-2">
          {isHost && game.status === 'clue' && <Button size="sm" variant="ghost" disabled={disabled} loading={pending === 'skip'} onClick={() => void run({ action: 'skip' })}>跳过 {speaker?.name}</Button>}
          {isHost && game.status === 'vote' && <Button size="sm" variant="ghost" disabled={disabled || !game.voted.length} loading={pending === 'tally'} onClick={() => void run({ action: 'tally' })}>提前计票</Button>}
          {game.status === 'guess' && <Button size="sm" variant="ghost" disabled={disabled} loading={pending === 'skip'} onClick={() => void run({ action: 'skip' })}>{game.turn === self ? '放弃' : '跳过猜词'}</Button>}
          {isHost && <Popconfirm title="结束并公布答案？" okText="结束" cancelText="继续玩" onConfirm={() => run({ action: 'finish' })}>
            <Button size="sm" variant="ghost" disabled={disabled}>结束本局</Button>
          </Popconfirm>}
          </div>
        </details>}
      </>}

      {game.status === 'completed' && game.reveal && <>
        <div className={styles.result} data-winner={game.winner || 'none'}>
          <span className={shared.resultEmoji} aria-hidden="true">{game.winner === 'imposters' ? '🕵️' : game.winner === 'civilians' ? '🎉' : '🏁'}</span>
          <span className={shared.resultTitle}>{game.winner === 'civilians' ? '平民获胜' : game.winner === 'imposters' ? '卧底获胜' : '本局结束'}</span>
          <span className={shared.resultMeta}>{game.reason === 'guessed' ? `${game.guess?.name} 猜中了词` : game.reason === 'outnumber' ? '卧底撑到了最后' : game.reason === 'caught' ? (game.guess ? `卧底猜「${game.guess.text}」，没猜中` : '卧底被找出来了') : '房主结束了本局'}</span>
        </div>
        <div className={styles.reveal}>
          <div><span>平民词</span><b>{game.reveal.word}</b></div>
          <div><span>卧底词</span><b>{game.reveal.imposterWord || '（无词）'}</b></div>
          <div><span>卧底</span><b>{game.players.filter((player) => game.reveal?.imposters.includes(player.publicKey)).map((player) => player.name).join('、')}</b></div>
        </div>
        <div className={styles.grid}>
          {game.players.map((player) => <PlayerTile key={player.publicKey} player={player} game={game} self={self} hostKey={hostKey} selectable={false} selected={false} onSelect={() => undefined} />)}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>关闭</Button>
          <Button variant="primary" disabled={!connected} loading={againPending} icon={<Icon name="reload" />} onClick={() => void playAgain()}>再来一局</Button>
        </div>
      </>}

      {game.status === 'cancelled' && <p className="py-6 text-center text-foreground-muted">这局已取消</p>}
      {error && <p role="alert" className="text-caption text-danger">{error}</p>}
      {!connected && !['completed', 'cancelled'].includes(game.status) && <p role="status" className="text-caption text-foreground-muted">连接已断开，恢复后继续</p>}
    </div>
  </Modal>;
}
