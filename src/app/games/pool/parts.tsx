'use client';

import { forwardRef, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/utils/cn';
import { poolAudio } from './audio';
import { ballColor, clothTheme } from './cues';
import styles from './parts.module.css';

/** 球厅场景根节点：固定深色语义 + 木、铜、台呢材质；台呢色随所选球台变化。 */
export const hallClass = `dark ${styles.materials} ${styles.hall}`;
export const materialsClass = styles.materials;

export function clothVars(clothId: string): CSSProperties {
  const theme = clothTheme(clothId);
  return { '--felt': theme.feltCenter, '--felt-deep': theme.feltEdge } as CSSProperties;
}

/** 立体台球。children 替换号码圆标的内容；传 label 时作为图像读出，否则为装饰。 */
export function PoolBall({ id, label, className, children }: { id: number; label?: string; className?: string; children?: ReactNode }) {
  return (
    <span
      className={cn(styles.ball, className)}
      data-stripe={id >= 9 || undefined}
      style={{ '--ball-color': ballColor(id) } as CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {id > 0 || children ? <span className={styles.ballMark}>{children ?? id}</span> : null}
    </span>
  );
}

interface GameKeyProps extends Omit<ButtonProps, 'variant' | 'size' | 'icon' | 'iconOnly' | 'loading'> {
  tone?: 'brass' | 'wood';
  shape?: 'bar' | 'round';
  icon?: ReactNode;
}

/** 实体按键：点击热区、焦点与禁用由 UIKit Button 负责，键帽是场景内容。 */
export const GameKey = forwardRef<HTMLButtonElement, GameKeyProps>(function GameKey(
  { tone = 'wood', shape = 'bar', icon, className, children, ...props },
  ref
) {
  return (
    <Button {...props} ref={ref} variant="ghost" data-ui-surface="" className={cn(styles.key, className)}>
      <span className={styles.keyCap} data-tone={tone} data-shape={shape}>
        {icon}
        {children}
      </span>
    </Button>
  );
});

/** 单选道具组：点击选择，方向键切换。 */
export function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
  children
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; name: string; title?: string }>;
  onChange: (id: T) => void;
  className?: string;
  children: (id: T, selected: boolean) => ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const pick = (id: T) => {
    if (id === value) return;
    poolAudio.ballHit(0.16);
    onChange(id);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex(item => item.id === value);
    const next = (index + step + options.length) % options.length;
    pick(options[next].id);
    root.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };
  return (
    <div ref={root} className={className} role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {options.map(item => {
        const selected = item.id === value;
        return (
          <Button
            key={item.id}
            variant="ghost"
            data-ui-surface=""
            role="radio"
            aria-checked={selected}
            aria-label={item.name}
            title={item.title}
            tabIndex={selected ? 0 : -1}
            className={styles.choice}
            onClick={() => pick(item.id)}
          >
            {children(item.id, selected)}
          </Button>
        );
      })}
    </div>
  );
}
