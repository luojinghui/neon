'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { formatTime } from '../shared';
import { CHAPTER_SIZE, chapterCount, chapterOf, createPuzzle, getChapter, starTime, starsFor } from './logic';
import { MiniBoard, Stars } from './parts';
import styles from './meow.module.css';

interface LevelMapProps {
  level: number;
  unlocked: number;
  best: Record<string, number>;
  /** 当前关卡已通关，可以重玩。 */
  won: boolean;
  /** 常驻在棋盘旁边时，正在玩的关卡不需要“继续”。 */
  inline?: boolean;
  onPlay: (level: number) => void;
}

export function LevelMap({ level, unlocked, best, won, inline = false, onPlay }: LevelMapProps) {
  const [chapter, setChapter] = useState(() => chapterOf(level));
  const [selected, setSelected] = useState(level);
  useEffect(() => { setChapter(chapterOf(level)); setSelected(level); }, [level]);

  const info = getChapter(chapter);
  const levels = Array.from({ length: CHAPTER_SIZE }, (_, index) => info.first + index);
  const earned = levels.reduce((sum, item) => sum + starsFor(item, best[item]), 0);
  const puzzle = useMemo(() => createPuzzle(selected), [selected]);
  const record = best[selected];
  const playing = selected === level && !won;
  const hasWater = puzzle.regions.some((line) => line.includes(-1));

  return <div className={styles.map}>
    <div className={`${styles.palette} ${styles.chapter}`} style={{ '--tone': `var(--meow-${chapter % 8})` } as CSSProperties}>
      <Button size="sm" variant="ghost" iconOnly aria-label="上一章" icon={<Icon name="left" />} disabled={chapter === 0} onClick={() => setChapter(chapter - 1)} />
      <div className={styles.chapterText} aria-live="polite">
        <span className={styles.chapterName}>{info.name}</span>
        <span className={styles.chapterStars}><Icon name="star-filled" size={11} className={styles.star} data-on="" />{earned}/{CHAPTER_SIZE * 3}</span>
      </div>
      <Button size="sm" variant="ghost" iconOnly aria-label="下一章" icon={<Icon name="right" />} disabled={chapter >= chapterCount(unlocked) - 1} onClick={() => setChapter(chapter + 1)} />
    </div>

    <div className={`${styles.palette} ${styles.tiles}`} role="group" aria-label={`${info.name}关卡`} style={{ '--tone': `var(--meow-${chapter % 8})` } as CSSProperties}>
      {levels.map((item) => {
        const locked = item > unlocked;
        const stars = starsFor(item, best[item]);
        const state = locked ? '未解锁' : stars ? `${stars} 星` : '未通关';
        return <div key={item} className={styles.tileSlot}>
          <Button variant="ghost" data-ui-surface className={styles.tileButton} disabled={locked}
            aria-pressed={item === selected} aria-label={`第 ${item} 关，${state}`} onClick={() => setSelected(item)}>
            <span className={styles.tile} data-locked={locked || undefined} data-done={stars > 0 || undefined}
              data-selected={item === selected || undefined} data-current={item === level || undefined}>
              {locked ? <Icon name="lock" size="sm" /> : <>
                <span className={styles.tileNumber}>{item}</span>
                <Stars value={stars} />
              </>}
            </span>
          </Button>
        </div>;
      })}
    </div>

    <div className={styles.preview} aria-live="polite">
      <MiniBoard regions={puzzle.regions} sleepers={puzzle.sleepers} className={styles.previewBoard} />
      <div className={styles.previewBody}>
        <span className={styles.previewTitle}>第 {selected} 关</span>
        <span className={styles.previewMeta}>
          {puzzle.size}×{puzzle.size}{hasWater && ' · 水洼'}{puzzle.sleepers.length > 0 && ' · 睡猫'}
        </span>
        <span className={styles.previewMeta}>{record ? <><Stars value={starsFor(selected, record)} />{formatTime(record)}</> : `三星 ${formatTime(starTime(selected))}`}</span>
        <Button size="sm" variant="primary" className={styles.previewAction} disabled={inline && playing} onClick={() => onPlay(selected)}>
          {playing ? (inline ? '进行中' : '继续') : record ? '重玩' : '开始'}
        </Button>
      </div>
    </div>
  </div>;
}
