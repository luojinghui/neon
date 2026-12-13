'use client';

import { useEffect } from 'react';
import { PlanetIllustration } from '@/components/ui/planet-illustration';
import { soulChat } from './core';

/** /soul：窄屏下由 layout 只展示侧栏；宽屏右侧是未选择会话的占位。 */
export default function SoulIndexPage() {
  useEffect(() => {
    void soulChat.initList();
    return () => soulChat.deactivate();
  }, []);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <PlanetIllustration size="lg" />
      <h1 className="text-title font-semibold">选择一段聊天</h1>
      <p className="text-body text-foreground-secondary">从左侧继续聊天，或点击「＋」找人和加入群组。</p>
    </div>
  );
}
