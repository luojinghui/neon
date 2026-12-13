'use client';

import { useState, type ReactNode } from 'react';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import './documents.css';

type PanelProps = { name: string; onClose: () => void; children: ReactNode };

export function PreviewPanel({ name, onClose, children }: PanelProps) {
  return (
    <Modal open centered footer={null} closable={false} draggable={false} onCancel={onClose} rootClassName="note-view" width="100%" aria-label={name}>
      {children}
    </Modal>
  );
}

type ContentProps = PanelProps & {
  status?: string;
  actions?: ReactNode;
  notice?: ReactNode;
  pending?: boolean;
  nativePdf?: boolean;
  onComposition?: (active: boolean) => void;
};

export function PreviewContent({ name, status, actions, notice, pending, nativePdf, onClose, onComposition, children }: ContentProps) {
  const [percent, setPercent] = useState(100);
  const scale = percent / 100;
  // Native PDF viewers ignore CSS zoom. Scale the frame and keep its visible bounds fixed.
  const contentStyle = nativePdf
    ? { transform: `scale(${scale})`, transformOrigin: 'top left', width: `${100 / scale}%`, height: `${100 / scale}%` }
    : { zoom: scale };
  return (
    <>
      <TopBar
        position="sticky"
        className="shrink-0"
        leading={false}
        middle={
          <div>
            <div className="truncate text-body-lg font-semibold" title={name}>
              {name}
            </div>
            <div className="text-caption text-foreground-muted" role="status">
              {status}
            </div>
          </div>
        }
        primaryAction={
          <>
            {actions}
            <Button variant="ghost" aria-label="关闭" title="关闭" icon={<Icon name="close" size="lg" />} onClick={onClose} />
          </>
        }
      />
      {notice}
      {pending ? (
        children
      ) : (
        <>
          <div
            className="note-scroll"
            data-selectable=""
            style={nativePdf ? { overflow: 'clip' } : undefined}
            onCompositionStart={() => onComposition?.(true)}
            onCompositionEnd={() => onComposition?.(false)}
          >
            <div className="note-content" style={contentStyle}>
              {children}
            </div>
          </div>
          <div className="note-zoom" role="group" aria-label="文档缩放">
            <Button variant="ghost" aria-label="缩小" icon={<Icon name="minus" />} disabled={percent <= 50} onClick={() => setPercent((value) => Math.max(50, value - 5))} />
            <output className="w-12 text-center text-body tabular-nums">{percent}%</output>
            <Button variant="ghost" aria-label="放大" icon={<Icon name="plus" />} disabled={percent >= 150} onClick={() => setPercent((value) => Math.min(150, value + 5))} />
          </div>
        </>
      )}
    </>
  );
}
