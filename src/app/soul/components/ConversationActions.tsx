'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useConfirm } from '@/components/ui/confirm';
import { message } from '@/components/ui/message';
import { socialAction, useSocialStore } from '@/app/social/client';
import { soulChat } from '../core';
import type { ServerChatMessage } from '../core/types';

type Props = { id: string; name: string; direct: boolean; owner: boolean; active: boolean; close: () => void; menu?: boolean };

export function ConversationActions({ id, name, direct, owner, active, close, menu }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const item = useSocialStore((s) => s.conversations.find((c) => c.id === id));
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<boolean>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ServerChatMessage[]>([]);
  const preference = async (key: 'pinned' | 'muted') => {
    setBusy(true);
    try {
      await socialAction('conversation:preferences', { roomId: id, [key]: !item?.[key] });
      if (menu) close();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const search = async (onlyFiles: boolean, text: string) => {
    setFiles(onlyFiles);
    setBusy(true);
    try {
      setResults(await socialAction<ServerChatMessage[]>('conversation:search', { roomId: id, files: onlyFiles, query: text }));
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const action = direct ? '删除对方' : owner ? '解散群组' : '退出群组';
  const remove = () =>
    confirm.confirm({
      title: (direct ? '删除' : owner ? '解散' : '退出') + name + '？',
      content: direct
        ? '将从你的聊天列表和联系人中移除对方。恢复联系前，双方无法互发消息、通话或发起「一起」。对方仍可查看历史记录，共同群组不受影响。'
        : owner
          ? '群组和全部成员的聊天记录将被永久删除。'
          : '将从列表移除该群。再次加入时需遵循群组的加入规则。',
      okText: action,
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          if (direct) await socialAction('conversation:contact', { roomId: id, remove: true });
          else if (owner) await soulChat.deleteRoom(id);
          else await socialAction('room:exit', { roomId: id });
          close();
          if (active) router.replace('/soul');
        } catch (e) {
          message.error((e as Error).message);
        }
      }
    });
  return (
    <div className="my-3 flex flex-wrap gap-2">
      {item && (
        <>
          <Button size="sm" disabled={busy} onClick={() => void preference('pinned')}>
            {item.pinned ? '取消置顶' : '置顶聊天'}
          </Button>
          <Button size="sm" disabled={busy} onClick={() => void preference('muted')}>
            {item.muted ? '取消静音' : '消息静音'}
          </Button>
        </>
      )}
      {menu ? (
        <Button
          size="sm"
          onClick={() => {
            close();
            router.push('/soul/' + id + '?details=1');
          }}
        >
          聊天详情
        </Button>
      ) : (
        <>
          <Button
            size="sm"
            onClick={() => {
              setQuery('');
              void search(false, '');
            }}
          >
            搜索记录
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setQuery('');
              void search(true, '');
            }}
          >
            图片与文件
          </Button>
        </>
      )}
      <Button size="sm" onClick={remove}>
        {action}
      </Button>
      <Modal open={files !== undefined} title={files ? '图片与文件' : '搜索聊天记录'} footer={null} onCancel={() => setFiles(undefined)}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void search(!!files, query);
          }}
        >
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="发送人、内容、文件名" aria-label="搜索聊天记录" />
          <Button loading={busy} type="submit">
            搜索
          </Button>
        </form>
        <p className="my-2 text-caption text-foreground-muted">{busy ? '正在查找…' : results.length ? '显示最近 100 条匹配记录' : '没有匹配的记录'}</p>
        <div className="max-h-[50dvh] divide-y divide-border overflow-auto">
          {results.map((m) => (
            <div key={m.id} className="break-words py-2">
              <p className="text-caption text-foreground-muted">
                {m.senderName} · {new Date(m.timestamp).toLocaleString()}
              </p>
              {m.content}{' '}
              {m.attachment && (
                <a href={m.attachment.url} target="_blank" rel="noreferrer" className="text-primary">
                  {m.attachment.name || '查看附件'}
                </a>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
