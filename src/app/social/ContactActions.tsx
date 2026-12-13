'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import { Tooltip } from '@/components/ui/tooltip';
import { StarFilled, StarOutlined } from '@ant-design/icons';
import { message } from '@/components/ui/message';
import { Modal } from '@/components/ui/modal';
import { socialAction, openDirect, setFavorite, useSocialStore, type Contact } from './client';

type Props = {
  contact: Contact;
  showMessage?: boolean;
  compact?: boolean;
  profileSection?: string;
  self?: boolean;
  onOpenChat?: () => void;
};

export function ContactActions({ contact, showMessage = true, compact = false, profileSection, self, onOpenChat }: Props) {
  const profile = profileSection !== undefined;
  const label = self ? '给自己发消息' : '给' + contact.name + '发私信';
  const router = useRouter();
  const favorite = useSocialStore((state) => state.favorites.some((item) => item.publicKey === contact.publicKey));
  const relationship = useSocialStore((s) => s.relationships.find((r) => r.peer.publicKey === contact.publicKey));
  const [confirm, setConfirm] = useState(false);
  const ready = useSocialStore((state) => state.ready);
  const [pending, setPending] = useState<'favorite' | 'message' | 'restore'>();
  const [error, setError] = useState('');
  const act = async (action: 'favorite' | 'message') => {
    if (pending) return;
    setPending(action);
    setError('');
    try {
      if (action === 'favorite') await setFavorite(contact.publicKey, !favorite);
      else {
        const path = relationship ? '/soul/' + relationship.roomId : await openDirect(contact.publicKey);
        onOpenChat?.();
        router.push(profile ? path + '?via=profile&section=' + encodeURIComponent(profileSection) : path);
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : '操作失败，请重试';
      if (profile) message.error(reason);
      else setError(reason);
    } finally {
      setPending(undefined);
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
          confirmLoading={!!pending}
          onCancel={() => setConfirm(false)}
          onOk={async () => {
            setPending('restore');
            try {
              const result = await socialAction<{ blocked: boolean }>('conversation:contact', { roomId: relationship.roomId, remove: false });
              if (result.blocked) message.info('当前仍无法发消息');
              setConfirm(false);
            } catch (e) {
              setError(e instanceof Error ? e.message : '恢复失败');
            } finally {
              setPending(undefined);
            }
          }}
        >
          恢复后可重新查看聊天记录，不会自动添加联系人。{error}
        </Modal>
      </>
    );
  return (
    <div className={`${profile ? '' : compact ? 'max-w-36 justify-end' : 'my-3'} flex shrink-0 flex-wrap items-center gap-2`}>
      {!self && <Button
        variant={compact ? 'ghost' : 'outline'}
        size={compact ? 'sm' : 'md'}
        iconOnly={compact || profile}
        type="button"
        disabled={!ready || !!pending}
        aria-label={favorite ? '移出联系人' : '添加到联系人'}
        title={favorite ? '移出联系人' : '添加到联系人'}
        loading={pending === 'favorite'}
        aria-pressed={favorite}
        onClick={() => void act('favorite')}
      >
        {favorite ? <StarFilled /> : <StarOutlined />}
        {!compact && !profile && (favorite ? '已添加' : '添加到联系人')}
      </Button>}
      {showMessage && (
        <Tooltip title={relationship ? '查看记录' : label}>
          <Button variant="outline" icon={<Icon name="message" size="lg" />} iconOnly={profile}
            size={compact ? 'sm' : 'md'} aria-label={relationship ? '查看记录' : label}
            disabled={!ready || !!pending} loading={pending === 'message'} onClick={() => void act('message')}>
            {!profile && (relationship ? '查看记录' : '发消息')}
          </Button>
        </Tooltip>
      )}
      {error && (
        <p role="alert" className="w-full text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
