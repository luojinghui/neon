'use client';

import Link from 'next/link';
import { cloneElement, isValidElement, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { Button } from './button';
import { Icon } from './icon';
import { Popover } from './popover';
import type { XYPopoverPlacement, XYPopoverTrigger } from './popover/index.type';
import styles from './dropdown.module.css';

export interface DropdownItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  /** Second line under the label (list layout only). */
  description?: ReactNode;
  /** Right-aligned hint such as a shortcut, value or badge (list layout only). */
  extra?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  /** Shows a check mark and exposes the row as a menuitemcheckbox. */
  checked?: boolean;
  /** Renders a real link; modified clicks keep native behavior. */
  href?: string;
  /** Keep the menu open after choosing, e.g. for toggles. */
  keepOpen?: boolean;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}
export interface DropdownGroup {
  type: 'group';
  key: string;
  title?: ReactNode;
  /** `list` rows (default) or a horizontal row of icon buttons. */
  layout?: 'list' | 'icons';
  /** Icon layout only: fixed column count, so short rows keep a steady grid. Defaults to fitting up to 4. */
  columns?: number;
  items: DropdownItem[];
}
export type DropdownEntry = DropdownItem | DropdownGroup;

export interface DropdownProps {
  /** Plain items and groups can be mixed; consecutive plain items form one list group. */
  items: DropdownEntry[];
  trigger?: XYPopoverTrigger[];
  placement?: XYPopoverPlacement;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Free content above the groups, e.g. a profile summary. */
  header?: ReactNode;
  /** Hairline separators between the header and groups, default true. */
  divided?: boolean;
  /** Menu width; defaults to fit content between 180px and 320px. */
  width?: number | string;
  'aria-label'?: string;
  className?: string;
  children: ReactElement;
}

const isGroup = (entry: DropdownEntry): entry is DropdownGroup => (entry as DropdownGroup).type === 'group';
const ITEM_SELECTOR = '[data-dropdown-item]:not(:disabled):not([aria-disabled="true"])';

function normalize(entries: DropdownEntry[]): DropdownGroup[] {
  const groups: DropdownGroup[] = [];
  let loose: DropdownItem[] = [];
  const flush = () => { if (loose.length) groups.push({ type: 'group', key: `__list-${groups.length}`, items: loose }); loose = []; };
  entries.forEach(entry => { if (isGroup(entry)) { flush(); if (entry.items.length) groups.push(entry); } else loose.push(entry); });
  flush();
  return groups;
}

/** Glass action menu anchored to its child. Supports titled groups and a horizontal icon-button row. */
export function Dropdown({ items, trigger = ['click'], placement = 'bottomRight', open: openProp, defaultOpen = false, onOpenChange,
  disabled, header, divided = true, width, 'aria-label': label = '操作菜单', className, children }: DropdownProps) {
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const open = openProp ?? localOpen;
  const menu = useRef<HTMLDivElement>(null);
  const setOpen = (next: boolean) => { if (openProp === undefined) setLocalOpen(next); onOpenChange?.(next); };
  const groups = normalize(items);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => menu.current?.querySelector<HTMLElement>(ITEM_SELECTOR)?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key) || !menu.current) return;
    const all = Array.from(menu.current.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
    if (!all.length) return;
    const current = all.indexOf(document.activeElement as HTMLElement);
    const inIcons = !!(document.activeElement as HTMLElement | null)?.closest('[data-layout="icons"]');
    // Left/Right only walk the icon row; in list rows they are left to the page.
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !inIcons) return;
    event.preventDefault();
    const rtl = getComputedStyle(menu.current).direction === 'rtl';
    const step = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : current < 0 ? 0 : (current + step + all.length) % all.length;
    all[next].focus();
  };

  const choose = (item: DropdownItem, event: MouseEvent<HTMLElement>) => {
    if (item.disabled) { event.preventDefault(); return; }
    if (item.href && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    if (!item.keepOpen) setOpen(false);
    item.onClick?.(event);
  };

  const renderItem = (item: DropdownItem, layout: 'list' | 'icons') => {
    const role = item.checked === undefined ? 'menuitem' : 'menuitemcheckbox';
    const common = {
      role, 'data-dropdown-item': '', 'data-ui-button': '', 'data-tone': item.danger ? 'danger' : undefined, tabIndex: -1,
      'aria-checked': item.checked, 'aria-disabled': item.disabled || undefined,
      className: layout === 'icons' ? styles.tile : styles.row,
      onClick: (event: MouseEvent<HTMLElement>) => choose(item, event)
    };
    const content = layout === 'icons'
      ? <><span className={styles.tileIcon} aria-hidden="true">{item.icon}</span><span className={styles.tileLabel}>{item.label}</span></>
      : <>
        {item.icon != null && <span className={styles.rowIcon} aria-hidden="true">{item.icon}</span>}
        <span className={styles.text}><span className={styles.label}>{item.label}</span>{item.description != null && <span className={styles.description}>{item.description}</span>}</span>
        {item.extra != null && <span className={styles.extra}>{item.extra}</span>}
        {item.checked && <span className={styles.check} aria-hidden="true"><Icon name="check" size="sm" /></span>}
      </>;
    if (item.href && !item.disabled) return <Link key={item.key} {...common} href={item.href} draggable={false}>{content}</Link>;
    return <Button key={item.key} {...common} variant="ghost" data-ui-surface="" disabled={item.disabled}>{content}</Button>;
  };

  const menuContent = <div ref={menu} role="menu" aria-label={label} className={cn(styles.menu, className)} onKeyDown={onKeyDown}
    /* React events bubble through the portal; keep menu clicks away from the trigger's clickable ancestors. */
    onClick={event => event.stopPropagation()} style={width !== undefined ? { width } : undefined}>
    {header != null && <div className={styles.header}>{header}</div>}
    {groups.map((group, index) => {
      const layout = group.layout ?? 'list';
      const columns = Math.max(1, group.columns ?? Math.min(4, group.items.length));
      return <div key={group.key} className={styles.group} data-layout={layout}>
        {divided && (index > 0 || header != null) && <div role="separator" className={styles.separator} />}
        {group.title != null && <div className={styles.title} aria-hidden="true">{group.title}</div>}
        <div role="group" aria-label={typeof group.title === 'string' ? group.title : undefined}
          className={layout === 'icons' ? styles.tiles : styles.rows} style={layout === 'icons' ? { '--dropdown-columns': columns } as CSSProperties : undefined}>
          {group.items.map(item => renderItem(item, layout))}
        </div>
      </div>;
    })}
  </div>;

  const anchor = isValidElement<Record<string, unknown>>(children) ? cloneElement(children, { 'aria-haspopup': 'menu' }) : children;
  return <Popover open={open && !disabled} onOpenChange={next => setOpen(next && !disabled)} trigger={trigger} placement={placement}
    arrow={false} role="presentation" radius="lg" overlayClassName={styles.overlay} bodyStyle={{ padding: 0 }}
    fitViewport boundaryPadding={12} content={menuContent}>{anchor}</Popover>;
}
