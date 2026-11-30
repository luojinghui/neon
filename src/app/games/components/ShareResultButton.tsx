'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { GameScorePayload } from '../types';
import { ShareGameModal } from './ShareGameModal';

export function ShareResultButton({
  payload,
  onShareScore,
  label = '分享',
  size = 'md',
  variant = 'outline'
}: {
  payload: GameScorePayload;
  onShareScore?: (payload: GameScorePayload) => void;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'outline' | 'ghost' | 'primary';
}) {
  const [open, setOpen] = useState(false);

  const handleClick = () => {
    if (onShareScore) {
      onShareScore(payload);
    } else {
      setOpen(true);
    }
  };

  return (
    <>
      <Button
        size={size}
        variant={variant}
        icon={<Icon name="share-alt" size="sm" />}
        onClick={handleClick}
      >
        {label}
      </Button>
      {!onShareScore ? (
        <ShareGameModal open={open} payload={payload} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
