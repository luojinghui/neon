import styles from './bridge.module.css';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { I, Portrait, Tool } from './Controls';
import { HERO_SKINS, STICK_THEMES as scenes } from './themes';
import { drawVista, drawColumn } from './scenery';
import { trailIcon } from './trails';
import { selection, pick, lock, tabs, traceIds, labels, type Outfit } from './collection';
import type { Journey } from './journey';
function Sample({ i, n, category }: { i: number; n: string; category: number }) {
  const sky = category === 2;
  const ref = React.useCallback(
    (el: HTMLCanvasElement | null) => {
      if (!el) return;
      const c = el.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, 192, 108);
      if (!i) {
        for (let k = 0; k < 4; k++) {
          const s = scenes[[0, 3, 1, 2][k]];
          c.save();
          c.beginPath();
          c.rect(k * 48, 0, 48, 108);
          c.clip();
          c.scale(0.22, 0.22);
          c.translate(218 * k - 152, -65);
          drawVista(c, s, 440, 0, 0);
          c.restore();
        }
        c.save();
        c.translate(96, 54);
        c.scale(3, 3);
        c.fillStyle = '#fff9db';
        c.fill(new Path2D('M0 -12Q1 -1 11 0Q1 1 0 12Q-1 1 -11 0Q-1 -1 0 -12'));
        c.restore();
      } else {
        const s = scenes[i - 1];
        if (sky) {
          c.scale(0.22, 0.22);
          c.translate(0, -142);
          drawVista(c, { ...s, celestial: { ...s.celestial, radius: 81, xRatio: 0.62 } }, 874, 0, 0);
        } else {
          c.scale(1.24, 1.24);
          drawColumn(c, s, i, 44, 5, 67, 92, 0);
        }
      }
    },
    [i, sky]
  );
  return (
    <span className={styles['sample']}>
      <canvas width="192" height="108" ref={ref} aria-hidden="true" />
      {sky ? ['旅途', '暮光', '霓虹', '星晨', '极光', '星环', '涟漪', '千灯'][i] : n}
    </span>
  );
}

export function StickWardrobe({
  saved,
  draft,
  category,
  coins,
  progress,
  onTab,
  onDraft,
  close,
  wear
}: {
  saved: Outfit;
  draft: Outfit;
  category: number;
  coins: number;
  progress: Journey;
  onTab: (i: number) => void;
  onDraft: (o: Outfit) => void;
  close: () => void;
  wear: () => void;
}) {
  const slots = selection(draft),
    original = selection(saved);
  const active = slots[category],
    locked = lock(category, active, coins, progress);
  const changed = slots.some((v, i) => original[i] !== v);
  function switchTab(i: number) {
    if (locked) onDraft(pick(draft, category, original[category]));
    onTab(i);
  }
  return (
    <>
      <header>
        {tabs.map((n, i) => (
          <Button variant="ghost" size="sm" aria-pressed={category === i} key={n} onClick={() => switchTab(i)}>
            {n}
          </Button>
        ))}
        <Tool icon="close" name="关闭装扮" go={close} />
      </header>
      <div className={styles.tiles + ' ' + styles['t' + category]}>
        {labels[category].map((n, i) => {
          const reason = lock(category, i, coins, progress);
          return (
            <Button
              key={n}
              block
              variant="ghost"
              aria-label={n + (reason ? '，未解锁' : '')}
              aria-pressed={i === active}
              onClick={() => onDraft(pick(draft, category, i))}
            >
              {category === 0 ? (
                <Portrait id={HERO_SKINS[i].id} locked={!!reason} />
              ) : category === 1 ? (
                <span className={styles.sample}>
                  <canvas
                    ref={el => {
                      if (el) trailIcon(el, traceIds[i]);
                    }}
                    width="168"
                    height="96"
                    aria-hidden="true"
                  />
                  {n}
                </span>
              ) : (
                <Sample category={category} i={i} n={n} />
              )}
              {reason ? (
                <small>
                  <I id="lock" size={14} />
                </small>
              ) : (
                active === i && <small>✓</small>
              )}
            </Button>
          );
        })}
      </div>
      <footer aria-live="polite">
        {locked ? (
          <span>{locked}</span>
        ) : (
          <>
            {category >= 2 && (
              <span>
                {slots[2] ? labels[2][slots[2]] : '每站换景'}　·　
                {draft.column ? labels[3][draft.column] : slots[2] ? labels[3][slots[2]] : '配套柱子'}
              </span>
            )}
            {changed ? (
              <Button variant="primary" size="lg" onClick={wear}>
                换上
              </Button>
            ) : (
              <span>✓ 已装备</span>
            )}
          </>
        )}
      </footer>
    </>
  );
}
