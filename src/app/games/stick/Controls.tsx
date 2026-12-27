import styles from './bridge.module.css';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { getHeroSkin, type HeroSkinId } from './themes';
import { renderHeroPreview } from './renderer';
const icons = {
  back: 'M15 5L8 12L15 19',
  close: 'M5 5L19 19M19 5L5 19',
  home: 'M3 10L12 3L21 10V21H15V14H9V21H3Z',
  show: 'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22M19 17V21M17 19H21',
  pause: 'M8 5V19M16 5V19',
  gear: 'M3 7H7M11 7H21M3 17H13M17 17H21M7 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  shirt: 'M8 3Q12 10 16 3L22 6L20 11L17 10V21H7V10L4 11L2 6Z',
  race: 'M12 2Q14 10 22 12Q14 14 12 22Q10 14 2 12Q10 10 12 2ZM19 2V7M16.5 4.5H21.5',
  trophy: 'M6 3H18V8Q18 15 12 15Q6 15 6 8ZM6 5H2Q2 12 7 12M18 5H22Q22 12 17 12M12 15V21M7 21H17',
  shield: 'M12 2L21 6V11Q20 18 12 22Q4 18 3 11V6Z',
  stats: 'M5 20V14M12 20V5M19 20V10',
  retry: 'M3 4V10H9M3 10A9 9 0 1 1 5 18',
  hand: 'M9 12V4a2 2 0 0 1 4 0v6l6 2q2 1 1 5l-1 4H9l-6-7q-1-3 2-2l4 3ZM4 6a7 7 0 0 1 2-4',
  lock: 'M6 10H18V21H6ZM8 10V7a4 4 0 1 1 8 0v3'
};
export function I({ id, size = 22 }: { id: keyof typeof icons; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[id]} />
    </svg>
  );
}

type Action = { icon: keyof typeof icons; name: string; go: () => void };
export function Tool({ icon, name, go }: Action) {
  return <Button variant="ghost" size="lg" feedback="none" aria-label={name} icon={<I id={icon} />} onClick={go} />;
}
export function Nav({ icon, name, go }: Action) {
  return (
    <Button variant="ghost" size="lg" feedback="none" onClick={go}>
      <span className={styles.nav}>
        <I id={icon} />
        {name}
      </span>
    </Button>
  );
}
export function Portrait({ id, locked = false }: { id: HeroSkinId; locked?: boolean }) {
  return (
    <canvas
      ref={el => {
        if (el) renderHeroPreview(el, getHeroSkin(id), locked ? getComputedStyle(el).color : null);
      }}
      aria-hidden="true"
    />
  );
}
export function Dialog({
  name,
  title,
  close,
  children
}: {
  name: string;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    el.showModal();
    el.querySelector<HTMLElement>('header [aria-pressed="true"]')?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={box}
      className={[styles.dialog, styles['dialog-' + name], name === 'closet' ? styles.closet : ''].join(' ')}
      aria-label={title}
      onCancel={e => {
        e.preventDefault();
        close();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {name === 'settings' ? (
        <section className={styles.quick}>
          <Tool icon="close" name="关闭" go={close} />
          {children}
        </section>
      ) : (
        <section className={styles.sheet + ' ' + (name === 'closet' ? styles.wardrobe : '')}>
          {name !== 'closet' && (
            <header>
              <h2>{title}</h2>
              <Tool icon="close" name="关闭" go={close} />
            </header>
          )}
          {children}
        </section>
      )}
    </dialog>
  );
}
