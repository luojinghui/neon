'use client';

import { LeftOutlined } from '@ant-design/icons';
import Link from 'next/link';
import { Button, buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { Children, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

type TopBarProps = {
  /**
   * 中间区域：
   * - 传 string：使用默认标题样式渲染（推荐）
   * - 传 ReactNode：完全自定义渲染
   */
  middle?: string | ReactNode;
  /** 当前页面优先保留的单个图标操作 */
  primaryAction?: ReactNode;
  /** 右侧区域：按钮/开关/业务操作区 */
  right?: ReactNode;
  /** 右侧仅有标准尺寸的单图标按钮时，可按实际宽度展开。每个按钮作为 right 中的独立子项传入。 */
  inlineIcons?: boolean;
  /** 返回按钮的明确去向，不依赖浏览器历史栈 */
  backHref?: string;
  /** 返回目的地名称 */
  backLabel?: string;
  /** 首页等不需要返回按钮的页面，可传入品牌标识。 */
  leading?: ReactNode;
  position?: 'fixed' | 'sticky';
  className?: string;
};

type TopBarBackProps = { label?: string; className?: string } & (
  | { href?: string; onBack?: never; disabled?: never }
  | { href?: never; onBack: () => void; disabled?: boolean }
);

export function TopBarBack({ href = '/', label = '首页', className, onBack, disabled }: TopBarBackProps) {
  const icon = <LeftOutlined className="text-sm" />;
  const name = `返回${label}`;
  if (onBack) {
    return <Button iconOnly className={className} aria-label={name} disabled={disabled} onClick={onBack}>{icon}</Button>;
  }
  return (
    <Link href={href} replace className={buttonClassName({ iconOnly: true, className })} aria-label={name}>
      {icon}
    </Link>
  );
}

// Measure the space left by the title, independently of which actions are visible.
// A shortcut can render multiple links, so pages explicitly nominate one action.
export function TopBarActions({ primaryAction, right, inlineIcons }: Pick<TopBarProps, 'primaryAction' | 'right' | 'inlineIcons'>) {
  const iconCount = inlineIcons ? Children.toArray(right).length + Number(!!primaryAction) : 0;
  const controls = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<'full' | 'pair' | 'more'>('full');
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const node = controls.current!;
    const mobile = matchMedia('(max-width: 767px), (pointer: coarse) and (max-height: 640px)');
    const measure = () => {
      // A regular icon button is 2.25rem. Reserve the .5rem gap before
      // each, including clearance from the title for the innermost icon.
      const slot = 2.75 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      const full = !mobile.matches || (iconCount > 0 && node.clientWidth >= iconCount * slot);
      setLayout(full ? 'full' : node.clientWidth >= slot * 2 ? 'pair' : 'more');
      if (full) setOpen(false);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    mobile.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      mobile.removeEventListener('change', measure);
    };
  }, [iconCount]);

  const foldPrimary = layout === 'more' && !!right;
  return (
    <div ref={controls} className="app-topbar-controls [&_button]:touch-manipulation">
      {!foldPrimary && primaryAction}
      {layout === 'full' ? right : right && (
        <Popover
          trigger="click"
          placement="bottomRight"
          fitViewport
          boundaryPadding={12}
          open={open}
          onOpenChange={(next) => {
            if (!next && menu.current?.contains(document.activeElement)) trigger.current?.focus();
            setOpen(next);
          }}
          afterOpenChange={(visible) => {
            if (visible && document.activeElement === trigger.current) {
              menu.current?.querySelector<HTMLElement>('button:enabled, a[href]')?.focus();
            }
          }}
          content={
            <div
              ref={menu}
              className="flex max-w-[min(16rem,80vw)] flex-wrap items-center gap-2"
              onClick={(event) => {
                const action = (event.target as Element).closest('button,a');
                if (action && event.currentTarget.contains(action) && !action.hasAttribute('aria-expanded')) setOpen(false);
              }}
            >
              {foldPrimary && primaryAction}
              {right}
            </div>
          }
        >
          <Button ref={trigger} icon={<Icon name="more" />} aria-label="更多" aria-haspopup="dialog" aria-expanded={open} />
        </Popover>
      )}
    </div>
  );
}

export function TopBar({ middle, primaryAction, right, inlineIcons, backHref = '/', backLabel = '首页', leading, position = 'fixed', className }: TopBarProps) {
  const middleNode = typeof middle === 'string' ? <span className="truncate text-base font-semibold">{middle}</span> : middle ?? <span className="text-base font-semibold">标题</span>;

  return (
    <header className={`app-glass-header ${position === 'sticky' ? 'app-sticky-header sticky z-20' : 'app-topbar fixed z-10'} ${className || ''}`}>
      <div className="app-content-width">
        <div className="app-header-row app-topbar-grid">
          <div className="flex min-w-0 items-center">
            {leading ?? <TopBarBack href={backHref} label={backLabel} />}
          </div>

          <div className="app-topbar-title text-foreground">{middleNode}</div>

          <TopBarActions primaryAction={primaryAction} right={right} inlineIcons={inlineIcons} />
        </div>
      </div>
    </header>
  );
}
