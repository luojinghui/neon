'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { observeMomentMasonry } from '../masonry';

type CollapseTarget = {
  textId: string;
  collapse: () => void;
  focusRequested: RefObject<boolean>;
};
const VisiblePosts = createContext<Dispatch<SetStateAction<CollapseTarget[]>> | null>(null);

export function useMomentCollapse(textRef: RefObject<HTMLElement | null>, expanded: boolean, collapse: () => void) {
  const setVisible = useContext(VisiblePosts);
  const focusRequested = useRef(false);

  useEffect(() => {
    const text = textRef.current;
    if (!expanded || !text || !setVisible) return;
    const target = { textId: text.id, collapse, focusRequested };
    const remove = () => setVisible(posts => posts.filter(post => post !== target));
    const observer = new IntersectionObserver(entries => {
      if (entries.at(-1)?.isIntersecting) setVisible(posts => [...posts, target]);
      else remove();
    }, { root: text.closest('[data-moment-list]') });
    observer.observe(text);
    return () => {
      observer.disconnect();
      observer.takeRecords();
      remove();
    };
  }, [textRef, expanded, collapse, setVisible]);

  return focusRequested;
}

export function MomentFeed({ children }: { children: ReactNode }) {
  const feedRef = useRef<HTMLDivElement>(null);
  const collapseRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState<CollapseTarget[]>([]);
  // 双列同时显示多篇长文时，底部操作只对应最近进入视口的展开正文。
  const active = visible.at(-1);

  useLayoutEffect(() => {
    if (feedRef.current) return observeMomentMasonry(feedRef.current);
  }, [children]);

  useLayoutEffect(() => {
    if (!active?.focusRequested.current) return;
    active.focusRequested.current = false;
    collapseRef.current?.focus({ preventScroll: true });
  }, [active]);

  return (
    <VisiblePosts.Provider value={setVisible}>
      <div ref={feedRef} className="moment-feed-grid">{children}</div>
      {active && (
        <div className="app-footer pointer-events-none fixed z-20 flex justify-center pb-4">
          <Button
            ref={collapseRef}
            variant="outline"
            data-pill=""
            className="pointer-events-auto"
            aria-expanded
            aria-controls={active.textId}
            onClick={active.collapse}
          >
            <Icon name="down" size="sm" className="rotate-180" />收起
          </Button>
        </div>
      )}
    </VisiblePosts.Provider>
  );
}
