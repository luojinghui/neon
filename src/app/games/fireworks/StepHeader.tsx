import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/tabs';
import type { Step } from './Editor';
import styles from './Editor.module.css';

export type SheetSize = 'compact' | 'normal' | 'large';
const steps = [
  { key: 'card', label: '卡片' },
  { key: 'main', label: '烟火' },
  { key: 'ending', label: '收尾' }
] as const;
const items = steps.map(({ key, label }, i) => ({
  key,
  label: (
    <span className={styles.step}>
      <span aria-hidden="true">{i + 1}</span>
      {label}
    </span>
  )
}));

export function StepHeader({ page, turn, size, resize, close }: { page: Step; turn: (next: Step) => void; size: SheetSize; resize: (size: SheetSize) => void; close: () => void }) {
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  // Only the grab bar changes sheet height. Native tab gestures, card framing and
  // cue sorting own their respective surfaces. Resize the scene once on release.
  return (
    <>
      <Button
        className={styles.grip}
        variant="ghost"
        data-ui-surface=""
        aria-label={size === 'normal' ? '收起编辑面板' : '恢复编辑面板'}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          start.current = e.clientY;
          dragged.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onPointerUp={(e) => {
          if (start.current === null || !e.isPrimary) return;
          const dy = e.clientY - start.current;
          start.current = null;
          if (Math.abs(dy) < 12) return;
          dragged.current = true;
          if (dy < 0) resize(size === 'compact' ? 'normal' : 'large');
          else if (size === 'compact' || dy > window.innerHeight * 0.45) close();
          else resize(size === 'large' ? 'normal' : 'compact');
        }}
        onClick={(e) => {
          if (!e.detail || !dragged.current) resize(size === 'normal' ? 'compact' : 'normal');
        }}
      >
        <span />
      </Button>
      <Tabs block size="lg" data-mode="dark" aria-label="创作步骤" items={items} activeKey={page} onChange={(key) => turn(key as Step)} />
    </>
  );
}
