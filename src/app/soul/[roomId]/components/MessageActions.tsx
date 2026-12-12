'use client';

import { Dropdown, type DropdownGroup, type DropdownItem } from '@/components/ui/dropdown';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import styles from './chat-menus.module.css';

import { useConfirm } from '@/components/ui/confirm';
import { useRef, useState } from 'react';
import { soulChat } from '../../core';
import { useSoulStore } from '../../store';
import type { MessageType } from './types';
import type { ChatGame } from '../../core/types';
import { GameSetupModal } from './GameLauncher';
import { openSoulGame } from '../../games/shared';

interface MessageActionsProps {
  messageId: string;
  messageType: MessageType;
  hasAttachment: boolean;
  isLocal: boolean;
  game?: ChatGame;
}

const quickReplies = [
  { emoji: '🥰', label: '喜欢你' },
  { emoji: '🥺', label: '可怜巴巴' },
  { emoji: '🤭', label: '偷偷笑' },
  { emoji: '🐱', label: '猫猫贴贴' },
  { emoji: '🫶', label: '比个心' },
  { emoji: '✨', label: '闪闪发光' }
];

export function MessageActions({ messageId, messageType, hasAttachment, isLocal, game }: MessageActionsProps) {
  const canDelete = useSoulStore((state) => state.room?.isOwner === true);
  const direct = useSoulStore((state) => state.room?.kind === 'direct');
  const canPin = useSoulStore((state) => state.room?.isOwner === true && state.room.kind !== 'direct');
  const pinned = useSoulStore((state) => state.room?.pinnedMessages?.some((item) => item.id === messageId) === true);
  const connected = useSoulStore((state) => state.connectionState === 'connected');
  const isSending = useSoulStore((state) => state.isSending);
  const canAccess = useSoulStore((state) => state.accessState === 'granted');
  const [setup, setSetup] = useState<'rps' | 'draw' | null>(null);
  const [gamePending, setGamePending] = useState(false);
  const gamePendingRef = useRef(false);
  const [gameError, setGameError] = useState('');
  const gameDisabled = gamePending || !connected || !canAccess || isSending;
  const canFinishGame = isLocal && ((game?.kind === 'rps' && game.status === 'waiting') || (game?.kind === 'draw' && game.status === 'playing'));
  const modal = useConfirm();
  const [open, setOpen] = useState(false);
  const [replyPending, setReplyPending] = useState(false);
  const [pendingEmoji, setPendingEmoji] = useState('');
  const [replyError, setReplyError] = useState('');
  const replyPendingRef = useRef(false);
  const canCopy = messageType === 'text';
  const canDownload = hasAttachment && ['image', 'gif', 'file'].includes(messageType);
  const canShare = canDownload && !direct;

  const close = () => setOpen(false);

  const reply = async (emoji: string) => {
    if (replyPendingRef.current || !connected || !canAccess || isSending) return;
    replyPendingRef.current = true;
    setReplyPending(true);
    setPendingEmoji(emoji);
    setReplyError('');
    try {
      const sent = await soulChat.replyWithEmoji(messageId, emoji);
      if (sent) close();
      else setReplyError(useSoulStore.getState().chatError || '表情回复失败，请重试');
    } catch (error) {
      setReplyError(error instanceof Error ? error.message : '表情回复失败，请重试');
    } finally {
      replyPendingRef.current = false;
      setReplyPending(false);
      setPendingEmoji('');
    }
  };

  const runGame = async (finish = false) => {
    if (!game || gameDisabled || gamePendingRef.current) return;
    if (!finish && game.kind === 'score') { close(); openSoulGame(game.game); return; }
    if (!finish && game.kind === 'imposter') { close(); openSoulGame('imposter'); return; }
    if (!finish && (game.kind === 'rps' || game.kind === 'draw')) { close(); setSetup(game.kind); return; }
    gamePendingRef.current = true;
    setGamePending(true);
    setGameError('');
    try {
      const sent = finish ? await soulChat.actOnGame({ messageId, action: 'finish' }) : await soulChat.createGame({ kind: 'dice' });
      if (sent) close(); else setGameError(useSoulStore.getState().chatError || '操作失败，请重试');
    } catch { setGameError('操作失败，请重试'); }
    finally { gamePendingRef.current = false; setGamePending(false); }
  };

  const offline = !connected || !canAccess;
  const publishToMoments = (ids: string[]) => {
    modal.confirm({
      title: ids.length > 1 ? `把这 ${ids.length} 条发布到动态？` : '把这条消息发布到动态？',
      content: '会按聊天里从上到下的顺序公开。图片会带上，文件、语音和投票会写成文字。',
      okText: '发布到动态',
      cancelText: '再想想',
      onOk: () => soulChat.shareToMoments(ids)
    });
  };
  const confirmDelete = () => modal.confirm({
    title: '删除这条消息？',
    content: '删除后，所有成员都会同步移除。',
    okText: '删除',
    cancelText: '取消',
    okButtonProps: { danger: true },
    onOk: () => soulChat.deleteMessage(messageId)
  });

  const gameActions: DropdownItem[] = [];
  if (game) {
    // Game actions report failures inside the menu, so they close it themselves on success.
    gameActions.push({ key: 'resend', icon: <Icon name={gamePending ? 'loading' : 'reload'} />, label: game.kind === 'score' ? '去玩' : game.kind === 'imposter' ? '再开一局' : '重新发送', disabled: gameDisabled, keepOpen: true, onClick: () => void runGame() });
    if (canFinishGame) gameActions.push({ key: 'finish', icon: <Icon name="check" />, label: game.kind === 'draw' ? '揭晓答案' : '取消邀请', disabled: gameDisabled, keepOpen: true, onClick: () => void runGame(true) });
  }
  const commonActions: DropdownItem[] = [];
  if (canCopy) commonActions.push({ key: 'copy', icon: <Icon name="copy" />, label: '复制', onClick: () => soulChat.copyMessage(messageId) });
  if (canDownload) commonActions.push({ key: 'download', icon: <Icon name="download" />, label: '下载', onClick: () => soulChat.downloadMessage(messageId) });
  if (canShare) commonActions.push({ key: 'share', icon: <Icon name="share" />, label: '分享', onClick: () => void soulChat.shareMessage(messageId) });
  commonActions.push({ key: 'moment', icon: <Icon name="heart" />, label: '动态', onClick: () => publishToMoments([messageId]) });
  commonActions.push({ key: 'select', icon: <Icon name="check" />, label: '分享', onClick: () => useSoulStore.getState().startShareSelection(messageId) });
  if (canPin && !game) commonActions.push({ key: 'pin', icon: <Icon name="environment" />, label: pinned ? '取消置顶' : '置顶', disabled: offline, onClick: () => void soulChat.pinMessage(messageId, !pinned) });
  const dangerActions: DropdownItem[] = [];
  if (isLocal) dangerActions.push({ key: 'recall', icon: <Icon name="rollback" />, label: '撤回', danger: true, disabled: offline, onClick: () => void soulChat.recallMessage(messageId) });
  if (canDelete && !isLocal) dangerActions.push({ key: 'delete', icon: <Icon name="delete" />, label: '删除', danger: true, onClick: confirmDelete });
  // One compact row under the emoji, sharing their six-column grid; destructive actions stay last and red.
  const actionGroup: DropdownGroup = { type: 'group', key: 'actions', layout: 'icons', columns: 6, items: [...gameActions, ...commonActions, ...dangerActions] };

  const header = (!isLocal || gameError) ? <div className={styles.messageMenuHeader}>
    {!isLocal && <div className={styles.quickReplies} role="group" aria-label="选择表情回复" aria-busy={replyPending}>
      {quickReplies.map(({ emoji, label }) => {
        const pending = replyPending && pendingEmoji === emoji;
        return <Button key={emoji} variant="ghost" data-ui-surface="" className={styles.replyButton} aria-label={`用${label}${emoji}回复此条消息`}
          aria-busy={pending || undefined} disabled={offline || isSending || replyPending} onClick={() => void reply(emoji)}>
          {pending ? <Icon name="loading" size={18} /> : <span aria-hidden="true">{emoji}</span>}
        </Button>;
      })}
    </div>}
    {replyError && <p role="alert" className={styles.error}>{replyError}</p>}
    {gameError && <p role="alert" className={styles.error}>{gameError}</p>}
  </div> : undefined;

  return (
    <><Dropdown
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) { setReplyError(''); setGameError(''); }
      }}
      placement="top"
      aria-label="消息操作"
      header={header}
      items={[actionGroup]}
      divided={false}
      className={styles.messageMenu}
    >
      <Button size="sm" variant="ghost" iconOnly
        type="button"
        onClick={(event) => event.stopPropagation()}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center"
        aria-label="更多操作"
        aria-expanded={open}
      >
        <Icon name="ellipsis" />
      </Button>
    </Dropdown>
    {setup && <GameSetupModal key={setup} kind={setup} onClose={() => setSetup(null)} />}
    </>
  );
}
