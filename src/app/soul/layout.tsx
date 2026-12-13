'use client';

import '@/styles/index.css';
import { usePathname } from 'next/navigation';
import { soulChat } from './core';
import { useEffect, type ReactNode } from 'react';
import { RoomSidebar } from './components/RoomSidebar';

/**
 * 类 Telegram 的双栏壳：左侧会话（星球）列表常驻，右侧是聊天面板。
 * 窄屏同一时间只显示一栏：/soul 显示列表，/soul/[roomId] 显示聊天。
 * 聊天面板用 contain: layout 为内部 fixed 的顶栏/浮层限定在面板内。
 */
export default function SoulLayout({ children }: { children: ReactNode }) {
  useEffect(() => () => soulChat.destroy(), []);
  const pathname = usePathname();
  const roomId = /^\/soul\/([^/]+)/.exec(pathname)?.[1];
  const activeId = roomId ? decodeURIComponent(roomId) : '';

  return (
    <div className="app-screen flex w-full overflow-hidden bg-background text-foreground">
      <RoomSidebar activeId={activeId} className={activeId ? 'hidden lg:flex' : 'flex'} />
      <section className={`relative min-w-0 flex-1 [contain:layout] ${activeId ? 'flex' : 'hidden lg:flex'}`}>
        {children}
      </section>
    </div>
  );
}
