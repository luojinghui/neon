'use client';

import { useSearchParams } from 'next/navigation';
import type { AnchorHTMLAttributes } from 'react';
import { Tabs } from '@/components/ui/tabs';
import { CLOUD_PATH, PLAZA_PATH, RELAY_PATH } from '../navigation';

/** Native history updates URL state without a server navigation or remounting editors. */
export function CloudLink({ href, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...props} href={href} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (props.target && props.target !== '_self') || props.download) return;
    event.preventDefault();
    if (`${window.location.pathname}${window.location.search}` !== href) window.history.pushState(null, '', href);
  }} />;
}

export default function CloudTabs() {
  const params = useSearchParams();
  const tab = params.get('tab');
  return <Tabs aria-label="云传导航" className="cloud-tabs" size="md" activeKey={tab === 'plaza' || tab === 'relay' ? tab : 'cloud'}
    items={[{ key: 'cloud', label: '云传', href: CLOUD_PATH }, { key: 'plaza', label: '广场', href: PLAZA_PATH }, { key: 'relay', label: '接力', href: RELAY_PATH }]}
    onNavigate={(href, event) => {
      event.preventDefault();
      if (`${window.location.pathname}${window.location.search}` !== href) window.history.pushState(null, '', href);
    }} />;
}
