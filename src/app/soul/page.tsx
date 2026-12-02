'use client';

import '@/styles/index.css';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TopBar } from '@/components/topbar';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import { buttonClassName } from '@/components/ui/button-styles';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { ProfileShortcut } from '../profile/components/ProfileShortcut';
import { soulChat } from './core';
import type { Topic, TopicNotice } from './core/topics';
import { useSoulStore } from './store';
import { MyPlanets } from './components/MyPlanets';
import { TopicComposer } from './components/TopicComposer';
import { TopicDiscussion, TopicFeed, TopicStatus, topicHref } from './components/PublicDiscussions';
import { useTopicData } from './components/useTopicData';

function SoulPage() {
  const router = useRouter();
  const params = useSearchParams();
  const mine = params.get('view') === 'mine';
  const tab = mine ? 'mine' : 'browse';
  const topicId = params.get('topic') || '';
  const roomId = params.get('planet') || '';
  const rooms = useSoulStore(state => state.rooms);
  const room = rooms.find(item => item.id === roomId);
  const [composer, setComposer] = useState<{ origin?: string; previous?: Topic } | null>(null);
  const [showInbox, setShowInbox] = useState(false);
  const [noticeError, setNoticeError] = useState('');
  const [opening, setOpening] = useState('');
  const feed = useTopicData('feed');
  const inbox = useTopicData('inbox');
  const count = inbox.data?.length || 0;
  useEffect(() => {
    void soulChat.initList();
    return () => soulChat.destroy();
  }, []);

  async function openNotice(notice: TopicNotice) {
    setOpening(notice.id);
    setNoticeError('');
    try {
      await soulChat.topics.read(notice);
      setShowInbox(false);
      router.push(topicHref(notice.topicId) + (notice.type === 'reply' ? `#${notice.id}` : ''));
    } catch (reason) { setNoticeError(reason instanceof Error ? reason.message : '打开提醒失败'); }
    finally { setOpening(''); }
  }

  return <div className="app-screen soul-page flex w-full flex-col bg-background text-foreground">
    <TopBar middle="星球" backHref={topicId || roomId ? '/soul' : '/'} backLabel={topicId || roomId ? '逛逛' : '首页'}
      right={<div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" icon={<Icon name="bell" />} aria-label={`话题提醒${count ? `，${count} 条未读` : ''}`} onClick={() => setShowInbox(true)}>{count || null}</Button>
        <ProfileShortcut returnTo="/soul" />
        <ThemeToggle />
      </div>} />
    <main className="app-scroll-main w-full flex-1 overflow-y-auto overflow-x-hidden pb-10 pt-[var(--app-page-top)]">
      <div className="app-content-width">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <Tabs id="soul-tabs" aria-label="星球导航" activeKey={tab}
            items={[{ key: 'browse', label: '逛逛', href: '/soul' }, { key: 'mine', label: '我的星球', href: '/soul?view=mine' }]}
            onNavigate={(href, event) => {
              event.preventDefault();
              if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== href) window.history.pushState(null, '', href);
            }} />
          {!mine && !topicId && <Button variant="primary" icon={<Icon name="plus" />} disabled={!inbox.connected} onClick={() => setComposer({ origin: roomId })}>发起话题</Button>}
        </div>
        <div role="region" aria-labelledby={`soul-tabs-tab-${tab}`}>
          {mine ? <MyPlanets /> : topicId ? <TopicDiscussion key={topicId} id={topicId} next={previous => setComposer({ previous, origin: previous.room?.id })} /> : <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-title font-semibold">{roomId ? `${room?.name || '星球'}的公开话题` : '公开话题'}</h1>
              {roomId && <Link href="/soul" className={buttonClassName({ variant: 'ghost', size: 'sm' })}>查看全部</Link>}
            </div>
            <TopicFeed roomId={roomId} {...feed} />
          </>}
        </div>
      </div>
    </main>
    {composer && <TopicComposer {...composer} close={() => setComposer(null)} published={id => { setComposer(null); router.push(topicHref(id)); }} />}
    <Modal open={showInbox} title="话题提醒" onCancel={() => setShowInbox(false)} footer={null} width={460}>
      {(!inbox.data || inbox.error) && <TopicStatus error={inbox.error} retry={inbox.retry} />}
      {inbox.data?.length === 0 && <p className="py-3 text-body text-foreground-secondary">暂无未读提醒。</p>}
      {inbox.data?.map(notice => <div key={notice.id} className="flex items-center justify-between gap-3 border-b border-border py-3">
        <div className="min-w-0"><p className="break-words text-body font-medium">{notice.title}</p>
          <p className="text-caption text-foreground-secondary">{notice.authorName}{notice.type === 'reply' ? ' 回复了你' : ' 邀请你加入话题的星球'}</p></div>
        <Button size="sm" disabled={!inbox.connected || Boolean(opening)} loading={opening === notice.id} onClick={() => void openNotice(notice)}>查看</Button>
      </div>)}
      {noticeError && <p role="alert" className="text-body text-danger">{noticeError}</p>}
    </Modal>
  </div>;
}

export default function Home() {
  return <Suspense fallback={<main aria-busy="true" className="app-content-width py-5">正在加载星球…</main>}><SoulPage /></Suspense>;
}
