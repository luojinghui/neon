'use client';

import { PushpinOutlined } from '@ant-design/icons';
import { Icon } from '@/components/ui/icon';
import { Switch } from '@/components/ui/switch';
import { useId, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useConfirm } from '@/components/ui/confirm';
import { message } from '@/components/ui/message';
import { socialAction, useSocialStore } from '@/app/social/client';
import { soulChat } from '../core';
import type { ServerChatMessage } from '../core/types';

type Props = { id: string; name: string; direct: boolean; owner: boolean; active: boolean; close: () => void; menu?: boolean; children?: ReactNode };

export function ConversationActions({ id, name, direct, owner, active, close, menu, children }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const item = useSocialStore((s) => s.conversations.find((c) => c.id === id));
  const ready = useSocialStore((s) => s.ready);
  const prefix = useId();
  const [saving, setSaving] = useState<'pinned' | 'muted'>();
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<boolean>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ServerChatMessage[]>([]);
  const preference = async (key: 'pinned' | 'muted', checked: boolean) => {
    setSaving(key);
    try {
      await socialAction('conversation:preferences', { roomId: id, [key]: checked });
      if (menu) close();
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setSaving(undefined);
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
    <div className="grid min-w-0 gap-4">
      {menu ? (
        <Button block icon={<Icon name="message" />} onClick={() => {
          close();
          router.push('/soul/' + id + '?details=1');
        }}>聊天详情</Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {['搜索记录', '图片与文件'].map((label, index) => (
            <Button key={label} size="lg" icon={<Icon tone="primary" name={index ? 'file-image' : 'search'} />}
              onClick={() => {
                setQuery('');
                void search(index === 1, '');
              }}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {item && (
        <section aria-label="聊天偏好" className="divide-y divide-border rounded-lg bg-surface-inset px-4">
          {([
            { key: 'pinned', label: '置顶聊天', hint: '在聊天列表顶部显示', icon: <PushpinOutlined /> },
            { key: 'muted', label: '消息静音', hint: '仍可接收消息，未读数不计入总数', icon: <Icon name="bell" /> }
          ] as const).map(({ key, label, hint, icon }) => (
            <div key={key} className="flex items-center gap-3">
              <label htmlFor={prefix + key} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-3">
                <span className="flex text-body-lg text-foreground-secondary" aria-hidden>{icon}</span>
                <span className="grid gap-0.5">
                  <span className="text-body font-medium">{label}</span>
                  <span id={prefix + key + '-hint'} className="text-caption text-foreground-muted">{hint}</span>
                </span>
              </label>
              <Switch id={prefix + key} aria-label={label} aria-describedby={prefix + key + '-hint'}
                checked={!!item[key]} disabled={!ready || !!saving} loading={saving === key}
                onChange={(checked) => void preference(key, checked)} />
            </div>
          ))}
        </section>
      )}
      {children}
      <div className="border-t border-border pt-3">
        <Button block variant="ghost" size="lg" onClick={remove}>
          <span className="inline-flex items-center gap-2 text-danger">
            <Icon name={direct ? 'user-delete' : owner ? 'trash' : 'logout'} />{action}
          </span>
        </Button>
      </div>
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
