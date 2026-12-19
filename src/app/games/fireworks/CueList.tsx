import { useEffect, useRef, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { sequenceFor } from './show';
import styles from './Editor.module.css';

export const label = (value: number | string) => (typeof value === 'string' ? value : '照片 ' + (value + 1));

type Props = {
  sequence: (string | number)[];
  slots: ReturnType<typeof sequenceFor>['slots'];
  thumbs: string[];
  selected: number | 'end';
  select: (index: number) => void;
  edit: (index: number) => void;
  move: (from: number, to: number) => void;
  sort: (index: number) => void;
};

const stamp = (v: number) => '0' + Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0');

export function CueList({ sequence, slots, thumbs, selected, select, edit, move, sort }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const suppressClick = useRef(false);
  const release = useRef<() => void>(() => {});
  useEffect(() => () => release.current(), []);
  useEffect(() => {
    const node = list.current;
    if (!node || selected === 'end') return;
    const row = node.children[selected] as HTMLElement;
    if (!row) return;
    if (row.offsetTop < node.scrollTop) node.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > node.scrollTop + node.clientHeight)
      node.scrollTop = row.offsetTop + row.offsetHeight - node.clientHeight;
  }, [selected, sequence]);

  // Only the handle owns the gesture. Swiping on captions scrolls the list.
  function drag(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (!event.isPrimary || event.button !== 0) return;
    release.current();
    suppressClick.current = false;
    const handle = event.currentTarget,
      host = list.current!;
    const rows = Array.from(host.children) as HTMLElement[];
    const row = rows[index],
      height = row.offsetHeight;
    const start = event.clientY,
      top = host.scrollTop;
    let y = start,
      target = index,
      frame = 0;
    const constrain = (v: number) => Math.max(0, Math.min(rows.length - 1, v));
    const position = () => {
      cancelAnimationFrame(frame);
      const box = host.getBoundingClientRect();
      const speed = y < box.top + 32 ? -6 : y > box.bottom - 32 ? 6 : 0;
      if (speed) {
        const before = host.scrollTop;
        host.scrollTop += speed;
        if (host.scrollTop !== before) frame = requestAnimationFrame(position);
      }
      const pos = constrain(index + (y - start + host.scrollTop - top) / height);
      target = Math.round(pos);
      row.dataset.lifted = '';
      rows.forEach((node, i) => {
        const shift = i === index ? pos - index : i > index && i <= target ? -1 : i < index && i >= target ? 1 : 0;
        node.style.transform = 'translateY(' + shift * height + 'px)';
      });
    };
    const pointer = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== event.pointerId || (!suppressClick.current && Math.abs(e.clientY - start) < 5)) return;
      suppressClick.current = true;
      y = e.clientY;
      position();
    };
    const end = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      release.current();
      if (e.type === 'pointerup' && target !== index) move(index, target);
    };
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove', pointer);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('lostpointercapture', end);
    release.current = () => {
      cancelAnimationFrame(frame);
      delete row.dataset.lifted;
      for (const node of rows) node.style.removeProperty('transform');
      handle.removeEventListener('pointermove', pointer);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('lostpointercapture', end);
      release.current = () => {};
    };
  }

  let words = 0;
  return (
    <ol className={styles.order} ref={list} aria-label="出场顺序">
      {sequence.map((item, i) => {
        const title = typeof item === 'string' ? '文字 ' + ++words : label(item);
        return (
          <li key={i} className={styles.cue} data-active={selected === i || undefined}>
            <Button variant="ghost" data-ui-surface="" align="start" aria-label={'定位' + title} onClick={() => select(i)}>
              <span className={styles.cueTime}>{stamp(slots[i].at)}</span>
            </Button>
            <Button variant="ghost" data-ui-surface="" align="start" aria-label={'编辑' + title} onClick={() => edit(i)}>
              {typeof item === 'string' ? (
                <span className={styles.letter}>
                  <Icon name="font-size" />
                </span>
              ) : (
                <span className={styles.thumb} style={{ backgroundImage: 'url(' + thumbs[item] + ')' }} />
              )}
              <span className={styles.ellipsis}>{label(item)}</span>
            </Button>
            <Button
              variant="ghost"
              className={styles.handle}
              disabled={sequence.length < 2}
              aria-label={'排序 ' + (i + 1)}
              icon={
                <svg width="18" height="18" aria-hidden="true" viewBox="0 0 18 18" fill="currentColor">
                  {[4, 9, 14].map((cy) => (
                    <g key={cy}>
                      <circle cx="6" cy={cy} r="1.35" />
                      <circle cx="12" cy={cy} r="1.35" />
                    </g>
                  ))}
                </svg>
              }
              onPointerDown={(event) => drag(event, i)}
              onKeyDown={(e) => {
                if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
                e.preventDefault();
                const to = i + (e.key === 'ArrowUp' ? -1 : 1);
                if (to < 0 || to >= sequence.length) return;
                move(i, to);
                (list.current?.children[to].lastElementChild as HTMLElement)?.focus();
              }}
              onClick={(e) => {
                if (!suppressClick.current || !e.detail) sort(i);
                suppressClick.current = false;
              }}
            />
          </li>
        );
      })}
    </ol>
  );
}
