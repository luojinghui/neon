'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { PlanetIllustration } from '@/components/ui/planet-illustration';
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { refreshMomentFeed, useMomentFeed } from './useMomentFeed';
import { MomentCard } from './components/MomentCard';
import { MomentComposer } from './components/MomentComposer';
import { MomentFeed } from './components/MomentFeed';
import { MomentPermalink } from './components/MomentPermalink';
import { alignMomentListScroll, clearMomentListPlace, momentListPlaceSettled, readMomentListPlace } from './listScroll';

import './moments.css';
import './moments-journal.css';

export default function MomentsPage() {
  const { data, loading: refreshing, loadingMore, error } = useMomentFeed();
  const items = data?.items || [];
  const hasMore = data?.hasMore || false;
  const loading = refreshing || (!data && !error);
  const [quote,setQuote]=useState<import("./types").Moment|null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const scrollRef = useRef<HTMLElement>(null);
  const restoredScroll = useRef(false);
  const itemKey = items.map((item) => item.id).join(',');
  useLayoutEffect(() => {
    if (restoredScroll.current || items.length === 0) return;
    const scroller = scrollRef.current;
    const place = readMomentListPlace();
    if (!place) {
      restoredScroll.current = true;
      return;
    }
    if (!scroller) return;
    let quietTimer = 0;
    let deadline = 0;
    let ignoreScrollUntil = 0;
    let stopped = false;
    let observer: ResizeObserver | null = null;
    const stop = (done: boolean) => {
      if (stopped) return;
      stopped = true;
      observer?.disconnect();
      scroller.removeEventListener('scroll', onScroll);
      window.clearTimeout(quietTimer);
      window.clearTimeout(deadline);
      if (done) {
        restoredScroll.current = true;
        clearMomentListPlace();
      }
    };
    const apply = () => {
      if (stopped || restoredScroll.current) {
        stop(false);
        return;
      }
      const card = document.getElementById(`moment-${place.id}`);
      ignoreScrollUntil = performance.now() + 80;
      if (!(card instanceof HTMLElement) || !scroller.contains(card)) {
        if (Math.abs(scroller.scrollTop - place.top) > 1) scroller.scrollTop = place.top;
        return;
      }
      const offset = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const next = alignMomentListScroll(scroller.scrollTop, offset, place.offset);
      if (Math.abs(next - scroller.scrollTop) > 1) scroller.scrollTop = next;
      const seen = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      if (momentListPlaceSettled(seen, place.offset)) {
        window.clearTimeout(quietTimer);
        quietTimer = window.setTimeout(() => stop(true), 400);
      }
    };
    const onScroll = () => {
      if (performance.now() < ignoreScrollUntil) return;
      stop(true);
    };
    observer = new ResizeObserver(() => apply());
    observer.observe(scroller);
    const feed = scroller.querySelector('.moment-feed-grid');
    if (feed) observer.observe(feed);
    scroller.addEventListener('scroll', onScroll, { passive: true });
    apply();
    deadline = window.setTimeout(() => stop(true), 2000);
    return () => stop(false);
  }, [itemKey, items.length]);
  const load = () => refreshMomentFeed();
  const loadMore = () => refreshMomentFeed(true);
  const canAutoLoad = hasMore && !loading && !loadingMore && !error && items.length > 0;
  // 滚动到距底部 600px 内时加载下一页。每次加载结束（canAutoLoad 恢复为 true）都会立即复查一次，
  // 这样内容不足一屏、或请求被后台刷新合并掉时也能继续加载，不会卡住。
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!canAutoLoad || !scroller) return undefined;
    const check = () => {
      if (!restoredScroll.current && readMomentListPlace()) return;
      if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 600) void refreshMomentFeed(true);
    };
    check();
    scroller.addEventListener('scroll', check, { passive: true });
    return () => scroller.removeEventListener('scroll', check);
  }, [canAutoLoad, items.length]);
  return (
    <div className="moments-screen app-screen flex w-full flex-col overflow-hidden bg-background">
      <TopBar
        middle="星河"
        backHref="/"
        backLabel="首页"
        primaryAction={<Button variant="ghost" iconOnly type="button" icon={<Icon name="refresh" />} loading={loading || loadingMore} onClick={() => void load()} aria-label="刷新星河" title="刷新" />}
        right={
          <div className="flex items-center gap-2">
            <ProfileShortcut returnTo="/moments" />
            <ThemeToggle />
          </div>
        }
      />

      <main ref={scrollRef} data-moment-list="" className="moment-scroll-area app-scroll-main chat-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="app-content-width moment-journal-content">
          <Suspense fallback={null}><MomentPermalink /></Suspense>
          <header className="moment-hero">
            <div className="moment-hero-intro">
              <PlanetIllustration size="sm" />
              <p className="moment-hero-tagline">每一句话，都是一颗星</p>
            </div>
            <Card as="div" padding="sm" bodyWrap={false} className="moment-hero-actions" role="group" aria-label="星语操作">
              <Button variant="ghost" align="start" type="button" icon={<Icon name="edit" />} className="moment-journal-prompt" aria-label="写一条星语" aria-haspopup="dialog" aria-expanded={composerOpen} onClick={() => setComposerOpen(true)}>
                <span className="moment-journal-prompt-text">向星河说点什么…</span>
              </Button>
              <Button variant="primary" type="button" aria-haspopup="dialog" aria-expanded={composerOpen} onClick={() => setComposerOpen(true)}>发布</Button>
            </Card>
          </header>

          <section className="moment-feed-section" aria-label="星河" aria-busy={loading}>
            {loading && items.length === 0 ? (
              <div className="moment-feed-grid" aria-label="正在加载星河">
                {[0, 1, 2, 3].map((index) => <Card as="div" key={index} padding="none" bodyWrap={false} className="moment-card-skeleton" aria-hidden="true"><div /><div /><div /></Card>)}
              </div>
            ) : error && items.length === 0 ? (
              <div className="moment-empty-state" role="alert">
                <span>星河加载失败</span>
                <p>{error}</p>
                <Button variant="ghost" type="button" onClick={() => void load()}><Icon name="refresh" />重试</Button>
              </div>
            ) : items.length === 0 ? (
              <div className="moment-empty-state">
                <Icon name="edit" className="moment-empty-icon" />
                <span>还没有星语</span>
                <p>投下第一颗星吧。</p>
                <Button variant="primary" type="button" onClick={() => setComposerOpen(true)}><Icon name="plus" />发布</Button>
              </div>
            ) : (
              <MomentFeed>
                {items.map((moment) => (
                  <MomentCard onQuote={source=>{setQuote(source);setComposerOpen(true)}}
                    key={moment.id}
                    moment={moment}
                    onDeleted={() => { void refreshMomentFeed(false, true); }}
                    onUpdated={() => { void refreshMomentFeed(false, true); }}
                  />
                ))}
              </MomentFeed>
            )}

            {items.length > 0 && hasMore && (
              <div className="moment-load-more" role="status" aria-live="polite">
                {error ? (
                  <Button variant="outline" type="button" onClick={() => void loadMore()}><Icon name="refresh" />加载失败，点击重试</Button>
                ) : loadingMore ? (
                  <span className="moment-feed-end"><Icon name="loading" />正在加载更多…</span>
                ) : (
                  <Button variant="ghost" size="sm" type="button" className="moment-feed-end" onClick={() => void loadMore()}>继续下滑加载更多</Button>
                )}
              </div>
            )}
            {items.length > 0 && !hasMore && !loading && !error && <p className="moment-feed-end">— 星河到底了 —</p>}
            {error && items.length > 0 && <p className="moment-inline-error mt-4" role="alert">{error}</p>}
          </section>
        </div>
      </main>

      <MomentComposer appearance="journal" open={composerOpen} initialQuote={quote} onClose={() => {setComposerOpen(false);setQuote(null)}} onPublished={() => {
        clearMomentListPlace();
        restoredScroll.current = true;
        scrollRef.current?.scrollTo({ top: 0 });
        void refreshMomentFeed(false, true);
      }} />
    </div>
  );
}
