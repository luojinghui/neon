'use client';

import { buttonClassName } from '@/components/ui/button-styles';
import { UserOutlined } from '@ant-design/icons';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import Link from 'next/link';
import { createProfileHref } from '../navigation';
import { getProfileAvatar } from '../types';
import { useCurrentProfile } from '../useCurrentProfile';

export function ProfileShortcut({ returnTo = '/' }: { returnTo?: string }) {
  const profile = useCurrentProfile();
  return (
    <Link
      href={createProfileHref('', { returnTo })}
      className={buttonClassName({ iconOnly: true })}
      aria-label={profile ? `打开${profile.name}的个人中心` : '打开个人中心'}
    >
      {profile ? (
        <ContactAvatar name={profile.name} src={getProfileAvatar(profile)} size={24} />
      ) : (
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs text-primary">
          <UserOutlined />
        </span>
      )}
    </Link>
  );
}
