'use client';

import { buttonClassName } from '@/components/ui/button-styles';
import { UserOutlined, MessageOutlined } from '@ant-design/icons';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import Link from 'next/link';
import { createProfileHref } from '../navigation';
import { getProfileAvatar } from '../types';
import { useCurrentProfile } from '../useCurrentProfile';
import { useSocialStore, countUnread, chatUnread } from '@/app/social/client';

export function ProfileShortcut({ returnTo = '/' }: { returnTo?: string }) {
  const profile = useCurrentProfile();
  const unread = useSocialStore(countUnread);

  const chats = useSocialStore(chatUnread);
  return (
    <>
      {!returnTo.startsWith('/soul') && (
        <Link href="/soul" aria-label={`星河，${chats} 条未读`} className={buttonClassName({ iconOnly: true, className: 'relative' })}>
          <MessageOutlined />
          {chats > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-primary px-1 text-caption text-primary-foreground">{chats > 99 ? '99+' : chats}</span>}
        </Link>
      )}
      <Link
        href={createProfileHref('', { returnTo })}
        className={buttonClassName({ iconOnly: true, className: 'relative' })}
        aria-label={unread ? `打开个人中心，${unread} 条未读` : profile ? `打开${profile.name}的个人中心` : '打开个人中心'}
      >
        {unread > 0 && <span aria-label={`${unread} 条未读消息`} className="absolute right-0.5 top-0.5 z-10 h-2.5 w-2.5 rounded-full border-2 border-surface bg-danger" />}
        {profile ? (
          <ContactAvatar name={profile.name} src={getProfileAvatar(profile)} size={24} />
        ) : (
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs text-primary">
            <UserOutlined />
          </span>
        )}
      </Link>
    </>
  );
}
