'use client';

import { Button, buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { FileOutlined } from '@ant-design/icons';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import { ContactActions } from '@/app/social/ContactActions';
import { Modal } from '@/components/ui/modal';
import Link from 'next/link';
import { message as toast } from '@/components/ui/message';
import { useState } from 'react';
import { useSoulStore } from '../../store';
import { createProfileHref } from '@/app/profile/navigation';
import { ImagePreview } from '@/components/image-viewer/ImagePreview';
import type { ChatMessage } from './types';
import { formatTime, getAvatarUrl } from './types';
import { MessageActions } from './MessageActions';
import styles from './chat-menus.module.css';
import { FilePreviewModal } from './FilePreviewModal';
import { MessageText } from './MessageText';
import { MessageReply } from './MessageReply';
import { GameMessage } from './GameMessage';
import { PollMessage } from './PollMessage';

function formatFileSize(size = 0): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function getFileType(name = '', mimeType = ''): string {
  const extension = name.split('.').pop()?.trim().toUpperCase();
  if (extension && extension !== name.toUpperCase()) return extension;
  const subtype = mimeType.split('/').pop()?.split(/[.+-]/)[0]?.trim().toUpperCase();
  return subtype || '文件';
}

function MessageContent({
  message,
  onPreviewFile,
  onPreviewImage
}: {
  message: ChatMessage;
  onPreviewFile: () => void;
  onPreviewImage: () => void;
}) {
  if (message.type === 'game' && message.game) return <GameMessage message={message} />;
  if ((message.type === 'poll' || message.type === 'poll-result') && message.poll) return <PollMessage message={message} />;

  if (message.type === 'image' || message.type === 'gif') {
    const url = message.attachment?.url || message.content;
    const name = message.attachment?.name || (message.type === 'gif' ? message.content : '聊天图片');
    if (message.type === 'gif') {
      const label = name.replace(/\.(gif|png|webp)$/i, '');
      return <ImagePreview images={[{ id: message.id, url, name: label }]} imageId={message.id} title="表情" variant="sticker">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={label} draggable={false} className="block h-28 w-28 max-w-full rounded-lg object-contain" />
      </ImagePreview>;
    }
    return (
      <Button data-ui-surface variant="ghost" type="button" onClick={onPreviewImage} aria-label={`查看大图：${name}`} aria-haspopup="dialog" className="image-preview-trigger max-w-[min(280px,70vw)] overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={name} draggable={false} className="block max-h-72 w-auto max-w-full rounded-lg object-contain" />
      </Button>
    );
  }

  if (message.type === 'file') {
    return (
      <Button variant="ghost"
        type="button"
        onClick={onPreviewFile}
        className="flex max-w-[min(300px,72vw)] items-center gap-3 px-3 py-2.5 text-left"
        aria-label={`预览 ${message.attachment?.name || message.content}`}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
          <FileOutlined className="text-lg" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-foreground">{message.attachment?.name || message.content}</div>
          <div className="mt-0.5 text-xs text-foreground-muted">
            {getFileType(message.attachment?.name || message.content, message.attachment?.mimeType)} · {formatFileSize(message.attachment?.size)}
          </div>
        </div>
      </Button>
    );
  }

  return (
    <div
      className={`soul-message-content inline-block max-w-[min(680px,100%)] overflow-hidden whitespace-pre-wrap break-words rounded-md px-3 py-2 text-left text-sm leading-relaxed ${
        message.isLocal ? 'bg-chat-self text-chat-self-foreground' : 'bg-chat-other text-chat-other-foreground'
      }`}
    >
      {message.replyTo && <MessageReply replyTo={message.replyTo} />}
      {message.bottle ? <span className="flex flex-col gap-2">
        <strong>来自漂流瓶 · 已接受回信</strong>
        <span>原信　{message.bottle.body}</span>
        <span className="border-t border-current/20 pt-2">回信　{message.bottle.reply}</span>
      </span> : <MessageText content={message.content} />}
    </div>
  );
}

export function MessageBubble({ message, onPreviewImage }: { message: ChatMessage; onPreviewImage: () => void }) {
  const isLocal = message.isLocal;
  const direct = useSoulStore(state => state.room?.kind === 'direct');
  const readOnly = useSoulStore(state => state.room?.readOnly);
  const [card, showCard] = useState(false);
  const avatarUrl = getAvatarUrl(message.senderId, message.senderAvatar, message.senderKey);
  const profileHref = createProfileHref(message.senderId, { publicKey: message.senderKey, returnTo: `/soul/${message.roomId}` });
  const [filePreviewOpen, setFilePreviewOpen] = useState(false);
  const selecting = useSoulStore((state) => state.shareSelecting);
  const selected = useSoulStore((state) => state.shareSelectedIds.includes(message.id));
  const toggleSelected = () => {
    const state = useSoulStore.getState();
    if (!state.shareSelectedIds.includes(message.id) && state.shareSelectedIds.length >= 20) {
      toast.warning('一次最多选择 20 条');
      return;
    }
    state.toggleShareSelection(message.id);
  };

  return (
    <article id={`msg-${message.id}`} className={`flex w-full gap-2 py-2 ${isLocal ? 'flex-row-reverse' : 'flex-row'}`} data-selected={selected || undefined} onClick={(event) => {
      if (!selecting) return;
      const target = event.target as HTMLElement;
      if (target.closest('a, button')) return;
      toggleSelected();
    }}>
      {selecting && <Button variant="outline" size="sm" iconOnly type="button" aria-pressed={selected} aria-label={selected ? '取消选择这条消息' : '选择这条消息'} onClick={toggleSelected}><Icon name="check" /></Button>}
      {isLocal || !message.senderKey ? (
        <Link href={profileHref} className={buttonClassName({variant:'ghost',size:'sm',iconOnly:true})} aria-label={`查看${message.senderName}的主页`}>
          <ContactAvatar name={message.senderName} src={avatarUrl} size={32}/>
        </Link>
      ) : <>
        <Button variant="ghost" size="sm" iconOnly aria-label={`查看${message.senderName}的名片`} onClick={()=>showCard(true)}>
          <ContactAvatar name={message.senderName} src={avatarUrl} size={32}/>
        </Button>
        {card && <Modal open title={message.senderName} onCancel={()=>showCard(false)} footer={null}>
          <Link href={profileHref} className="text-primary">查看个人主页 · @{message.senderId}</Link>
          <ContactActions contact={{publicKey:message.senderKey,userId:message.senderId,name:message.senderName,avatarUrl:message.senderAvatar || ''}} showMessage={!direct}/>
        </Modal>}
      </>}
      <div className={`${styles.message} flex min-w-0 max-w-[85%] flex-col ${isLocal ? 'items-end' : 'items-start'}`}>
        <div className={`flex max-w-full items-center gap-1.5 leading-none ${isLocal ? 'flex-row-reverse' : ''}`}>
          {!direct && <><Link href={profileHref} className="max-w-[min(52vw,320px)] truncate rounded-sm text-sm font-medium text-foreground outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/30">
            {message.senderName}
          </Link>
          <span className="text-xs text-foreground-muted">·</span></>}
          <time className="whitespace-nowrap text-xs text-foreground-muted" dateTime={new Date(message.timestamp).toISOString()}>
            {formatTime(message.timestamp)}
          </time>
        </div>

        <div className={`mt-1.5 flex max-w-full items-start gap-1 ${isLocal ? 'flex-row-reverse' : 'flex-row'}`}>
          <MessageContent message={message} onPreviewFile={() => setFilePreviewOpen(true)} onPreviewImage={onPreviewImage} />
          {!readOnly && <MessageActions messageId={message.id} messageType={message.type} hasAttachment={Boolean(message.attachment)} isLocal={isLocal} game={message.game} />}
        </div>
      </div>

      {message.type === 'file' && (
        <FilePreviewModal attachment={message.attachment} open={filePreviewOpen} onClose={() => setFilePreviewOpen(false)} />
      )}
    </article>
  );
}
