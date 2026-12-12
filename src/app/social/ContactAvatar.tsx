'use client';

import Image from 'next/image';
import { useState } from 'react';

export function ContactAvatar({ name, src, size }: { name: string; src: string; size: 24 | 32 | 48 }) {
  const [failed, fail] = useState('');
  const dimensions = size === 24 ? 'size-6' : size === 32 ? 'size-8' : 'size-12';
  if (!src || failed === src)
    return (
      <span aria-hidden className={dimensions + ' grid shrink-0 place-items-center rounded-full bg-primary-soft font-medium text-primary'}>
        {Array.from(name.trim())[0] || '星'}
      </span>
    );
  return (
    <Image unoptimized width={size} height={size} alt="" draggable={false} src={src} className={dimensions + ' shrink-0 rounded-full object-cover'} onError={() => fail(src)} />
  );
}
