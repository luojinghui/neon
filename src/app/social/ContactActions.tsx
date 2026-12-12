'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageOutlined, StarFilled, StarOutlined } from '@ant-design/icons';
import { message } from '@/components/ui/message';
import { Modal } from '@/components/ui/modal';
import { socialAction, openDirect, setFavorite, useSocialStore, type Contact } from './client';

export function ContactActions({ contact, showMessage = true, compact = false }: { contact: Contact; showMessage?: boolean; compact?: boolean }) {
  const router = useRouter();
  const favorite = useSocialStore((state) => state.favorites.some((item) => item.publicKey === contact.publicKey));
  const relationship = useSocialStore((s) => s.relationships.find((r) => r.peer.publicKey === contact.publicKey));
  const [confirm, setConfirm] = useState(false);
  const ready = useSocialStore((state) => state.ready);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const act = async (action: 'favorite' | 'message') => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      if (action === 'favorite') await setFavorite(contact.publicKey, !favorite);
      else router.push(relationship ? '/soul/' + relationship.roomId : await openDirect(contact.publicKey));
    } catch (error) {
      setError(error instanceof Error ? error.message : '操作失败，请重试');
    } finally {
      setPending(false);
    }
  };
  if (relationship?.removedByMe)
    return (
      <>
        <Button size="sm" onClick={() => setConfirm(true)}>
          恢复联系
        </Button>
        <Modal
          open={confirm}
          title={'恢复与' + contact.name + '的联系？'}
          confirmLoading={pending}
          onCancel={() => setConfirm(false)}
          onOk={async () => {
            setPending(true);
            try {
              const result = await socialAction<{ blocked: boolean }>('conversation:contact', { roomId: relationship.roomId, remove: false });
              if (result.blocked) message.info('当前仍无法发消息');
              setConfirm(false);
            } catch (e) {
              setError(e instanceof Error ? e.message : '恢复失败');
            } finally {
              setPending(false);
            }
          }}
        >
          恢复后可重新查看聊天记录，不会自动添加联系人。{error}
        </Modal>
      </>
    );
  return (
    <div className={`${compact ? 'max-w-36 justify-end' : 'my-3'} flex shrink-0 flex-wrap items-center gap-2`}>
      <Button
        variant={compact ? 'ghost' : 'outline'}
        size={compact ? 'sm' : 'md'}
        iconOnly={compact}
        type="button"
        disabled={!ready || pending}
        aria-label={favorite ? '移出联系人' : '添加到联系人'}
        title={favorite ? '移出联系人' : '添加到联系人'}
        aria-pressed={favorite}
        onClick={() => void act('favorite')}
      >
        {favorite ? <StarFilled /> : <StarOutlined />}
        {!compact && (favorite ? '已添加' : '添加到联系人')}
      </Button>
      {showMessage && (
        <Button variant={compact ? 'outline' : 'primary'} size={compact ? 'sm' : 'md'} type="button" disabled={!ready || pending} onClick={() => void act('message')}>
          <MessageOutlined />
          {relationship ? '查看记录' : '发消息'}
        </Button>
      )}
      {error && (
        <p role="alert" className="w-full text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
