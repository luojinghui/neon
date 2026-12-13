'use client';

import { Popconfirm } from '@/components/ui/popconfirm';
import { BottleDialog } from '../bottle/BottleDialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ReloadOutlined, SearchOutlined, StarOutlined, UserAddOutlined } from '@ant-design/icons';
import { useRef, useState } from 'react';
import { createProfileHref } from '../profile/navigation';
import { getProfileAvatar } from '../profile/types';
import { ContactActions } from './ContactActions';
import { bottleAction, refreshSocial, useSocialStore, socialAction } from './client';

export function SocialPanel({ section }: { section: 'messages' | 'friends' }) {
  const router = useRouter();
  const { applications, relationships, notifications, favorites, error, ready } = useSocialStore();
  const [dialog, setDialog] = useState<string>();
  const [queries, setQueries] = useState({ messages: '', friends: '' });
  const [userId, setUserId] = useState('');
  const [findUserOpen, setFindUserOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const userIdInput = useRef<HTMLInputElement>(null);
  const isFriends = section === 'friends';
  const query = queries[section];
  const search = query.trim().toLowerCase();
  const today = new Date().toDateString();
  const [selectedId, select] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [deleted, showDeleted] = useState(false);
  const selected = applications.find((a) => a.id === selectedId);
  const act = async (event: string, decision?: string) => {
    if (!selected || busy) return;
    setBusy(true);
    setNotice('');
    try {
      await socialAction(event, { roomId: selected.roomId, requesterId: selected.id, withdraw: true, decision });
      select('');
      await refreshSocial();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : '请重试');
    } finally {
      setBusy(false);
    }
  };
  const status = { pending: '待审核', approved: '已通过', rejected: '未通过' };
  const empty = !applications.length && !notifications.length && !query;
  const history = (
    <Button variant="ghost" size="sm" icon={<Icon name="history" />} aria-haspopup="dialog" onClick={() => setDialog('')}>
      漂流记录
    </Button>
  );
  const items = [
    ...applications.map((a) => ({
      id: a.id,
      application: a,
      unread: a.unread,
      time: a.time,
      title: a.incoming ? a.applicant : a.name,
      preview: [a.incoming ? a.name : '', a.note].filter(Boolean).join(' · '),
      label: a.status === 'pending' ? (a.incoming ? '入群申请' : '等待审核') : '申请' + status[a.status]
    })),
    ...notifications.map((n) => ({
      id: n.id,
      application: null,
      unread: n.unread,
      time: n.time,
      title: '漂流瓶回信',
      preview: n.preview,
      label: ''
    }))
  ]
    .filter((item) => `${item.title} ${item.label} ${item.preview}`.toLowerCase().includes(search))
    .sort((a, b) => b.time - a.time);
  const friends = (deleted ? relationships.filter((r) => r.removedByMe).map((r) => r.peer) : favorites).filter((item) =>
    `${item.name} ${item.userId}`.toLowerCase().includes(search)
  );
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refreshSocial();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section className={isFriends ? 'pt-5' : 'pt-2'} aria-label={section === 'messages' ? '我的消息列表' : '我的联系人'}>
      {isFriends && (
        <div className="mb-3 flex gap-2">
          <Button size="sm" variant={deleted ? 'ghost' : 'outline'} onClick={() => showDeleted(false)}>
            联系人
          </Button>
          <Button size="sm" variant={deleted ? 'outline' : 'ghost'} onClick={() => showDeleted(true)}>
            已删除
          </Button>
        </div>
      )}
      {!isFriends && selected && (
        <Modal title={selected.name} open footer={null} onCancel={() => select('')}>
          <p>
            {selected.incoming ? selected.applicant : '我的申请'} · {status[selected.status]}
          </p>
          <p className="my-3 break-words text-foreground-secondary">{selected.note}</p>
          {notice && <p role="alert">{notice}</p>}
          <div className="flex justify-end gap-2">
            {selected.status === 'pending' &&
              (selected.incoming ? (
                <>
                  <Button disabled={busy} onClick={() => void act('room:access:decide', 'rejected')}>
                    拒绝
                  </Button>
                  <Button variant="primary" loading={busy} onClick={() => void act('room:access:decide', 'approved')}>
                    通过
                  </Button>
                </>
              ) : (
                <Button loading={busy} onClick={() => void act('room:exit')}>
                  撤回申请
                </Button>
              ))}
            {selected.status === 'approved' && (
              <Button variant="primary" onClick={() => router.push('/soul/' + selected.roomId)}>
                进入星球
              </Button>
            )}
            {!selected.incoming && selected.status === 'rejected' && <Button onClick={() => router.push('/soul/' + selected.roomId)}>查看星球</Button>}
          </div>
        </Modal>
      )}
      {!isFriends && dialog !== undefined && <BottleDialog initialId={dialog || undefined} close={() => setDialog(undefined)} />}
      {(isFriends || !empty || error) && (
        <div className="mb-2 flex items-center gap-2 sm:gap-4">
          <div className="min-w-0 flex-1 sm:max-w-72">
            <Input
              prefix={<SearchOutlined aria-hidden="true" />}
              allowClear
              type="search"
              aria-label={isFriends ? '搜索联系人昵称或 ID' : '搜索消息'}
              placeholder={isFriends ? '搜索联系人' : '搜索消息'}
              value={query}
              onChange={(event) => setQueries((current) => ({ ...current, [section]: event.target.value }))}
            />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {!isFriends && history}
            {isFriends && (
              <Button
                variant="primary"
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  setUserId('');
                  setFindUserOpen(true);
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <UserAddOutlined aria-hidden="true" />
                找朋友
              </Button>
            )}
            {(isFriends || error) && (
              <Button
                variant="ghost"
                iconOnly
                type="button"
                aria-label={isFriends ? '刷新联系人' : '刷新消息'}
                title="刷新"
                disabled={refreshing}
                onClick={() => void handleRefresh()}
                className="inline-flex w-9 items-center justify-center"
              >
                <ReloadOutlined spin={refreshing} aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      )}
      {isFriends && (
        <Modal
          title="找朋友"
          open={findUserOpen}
          onCancel={() => setFindUserOpen(false)}
          afterOpenChange={(open) => {
            if (open) userIdInput.current?.focus();
          }}
          footer={null}
          centered
          destroyOnHidden
          width={400}
        >
          <p className="mb-4 text-sm text-foreground-muted">输入对方的用户 ID，前往主页添加联系人或发消息。</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!userId.trim()) return;
              setFindUserOpen(false);
              router.push(createProfileHref(userId.trim(), { returnTo: '/profile' }));
            }}
          >
            <label htmlFor="social-user-id" className="mb-2 block text-sm font-medium text-foreground">
              用户 ID
            </label>
            <Input
              ref={userIdInput}
              id="social-user-id"
              placeholder="输入用户 ID"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
            />
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" type="button" onClick={() => setFindUserOpen(false)}>
                取消
              </Button>
              <Button variant="primary" type="submit" disabled={!userId.trim()}>
                查看主页
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {error}
        </p>
      )}
      {!ready && !error && (
        <p role="status" className="py-6 text-sm text-foreground-muted">
          正在加载…
        </p>
      )}
      {section === 'messages' ? (
        <div className="divide-y divide-border">
          {items.map((item) => {
            const date = new Date(item.time);
            const timestamp = date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            const app = item.application;
            const notice = app && { roomId: app.roomId, id: app.id, time: app.time, status: app.status };
            return (
              <div key={`${app ? 'application' : 'bottle'}:${item.id}:${item.time}:${app?.status}`} className="flex items-center gap-2">
                <div className="min-w-0 flex-1 rounded-md">
                  <Button
                    block
                    variant="ghost"
                    data-ui-surface=""
                    aria-haspopup="dialog"
                    disabled={!ready}
                    onClick={() => {
                      if (!notice) return setDialog(item.id);
                      select(item.id);
                      setNotice('');
                      if (item.unread) void socialAction('room:access:read', notice).catch(() => setNotice('已读状态同步失败'));
                    }}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left sm:py-4">
                      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${app ? 'bg-primary-soft text-primary' : 'bg-accent-soft text-accent'}`}>
                        <Icon name={app ? (app.incoming ? 'user-add' : 'team') : 'send'} size="lg" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="sr-only">{item.unread ? '未读' : '已读'}</span>
                        <span className="flex items-center gap-2">
                          <span className={`truncate text-body font-medium ${item.unread ? 'text-foreground' : 'text-foreground-muted'}`}>{item.title}</span>
                          <time className="ml-auto shrink-0 text-caption font-normal text-foreground-muted" title={timestamp} dateTime={date.toISOString()}>
                            {date.toDateString() === today
                              ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
                              : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}
                          </time>
                        </span>
                        <span className={`mt-1 block truncate text-caption font-normal ${item.unread ? 'text-foreground' : 'text-foreground-muted'}`}>
                          {[item.label, item.preview].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </span>
                  </Button>
                </div>
                <Popconfirm
                  title="删除这条消息？"
                  description={app?.status === 'pending' ? '不会取消入群申请' : !app ? '漂流记录仍会保留' : undefined}
                  okText="删除"
                  onConfirm={async () => {
                    if (notice) await socialAction('room:access:dismiss', notice);
                    else await bottleAction('dismiss', { id: item.id });
                  }}
                >
                  <Button variant="ghost" icon={<Icon name="trash" />} disabled={!ready} aria-label={`删除消息：${item.title}`} title="删除消息" />
                </Popconfirm>
              </div>
            );
          })}
          {ready && !error && items.length === 0 && (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-primary-soft text-primary">
                <Icon name={search ? 'search' : 'inbox'} size={24} />
              </span>
              <p role="status" className="text-body text-foreground-muted">{search ? '未找到消息' : '暂无消息'}</p>
              {empty && history}
            </div>
          )}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {friends.map((contact) => (
            <div key={contact.publicKey} className="flex items-center gap-3 py-4">
              <Link
                href={createProfileHref(contact.userId, { publicKey: contact.publicKey, returnTo: '/profile' })}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Image src={getProfileAvatar(contact)} alt="" width={44} height={44} unoptimized className="h-11 w-11 shrink-0 rounded-full bg-surface-inset object-cover" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{contact.name}</p>
                  <p className="mt-1 truncate text-xs text-foreground-muted">@{contact.userId}</p>
                </div>
              </Link>
              <ContactActions contact={contact} compact />
            </div>
          ))}
          {ready && friends.length === 0 && (
            <div className="flex flex-col items-center py-10 text-center">
              <StarOutlined className="mb-3 text-2xl text-foreground-muted/60" aria-hidden="true" />
              <p className="text-sm text-foreground-secondary">{deleted ? '没有已删除的联系人' : search ? '没有匹配的联系人' : '把同频的人，留在身边'}</p>
              <p className="mt-2 text-xs text-foreground-muted">{search ? '试试联系人的昵称或 ID。' : '在对方主页添加联系人，方便下次聊天。'}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
