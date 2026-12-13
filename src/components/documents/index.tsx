'use client';

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { format } from './client';

export const DocumentViewer = dynamic(() => import('./Viewer'), { ssr: false });

type AttachmentProps = { name: string; children?: ReactNode; className?: string } & ({ url: string } | { file: File; replace: (file: File) => void });

export function DocumentAttachment(props: AttachmentProps) {
  const [open, setOpen] = useState(false);
  const { name, children, className } = props;
  if (!format(name)) return <>{children || name}</>;
  return (
    <>
      <Button variant="ghost" size="sm" align="start" title={name} className={className || 'min-w-0 max-w-full'} aria-label={'预览 ' + name} onClick={() => setOpen(true)}>
        <span className="truncate">{children || name}</span>
      </Button>
      {open && <DocumentViewer source={props} onClose={() => setOpen(false)} />}
    </>
  );
}
