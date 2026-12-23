'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { BOSS_EVERY, STAR_HITS, bossName, chapterCount, chapterName, chapterOf, isBossWave } from './engine';
import { Glyph } from './glyphs';
import styles from './arena.module.css';

export function Stars({ value, size = 10, className = '' }: { value: number; size?: number; className?: string }) {
  return <span className={`${styles.stars} ${className}`} role="img" aria-label={`${value} 星`}>
    {[1, 2, 3].map(star => <Icon key={star} name="star-filled" size={size} className={styles.star} data-on={star <= value || undefined} />)}
  </span>;
}

export function LevelPicker({ level, unlocked, stars, onSelect }: {
  level: number;
  unlocked: number;
  stars: Record<string, number>;
  onSelect: (level: number) => void;
}) {
  const [chapter, setChapter] = useState(() => chapterOf(level));
  useEffect(() => setChapter(chapterOf(level)), [level]);

  const first = chapter * BOSS_EVERY + 1;
  const levels = Array.from({ length: BOSS_EVERY }, (_, index) => first + index);
  const earned = levels.reduce((sum, item) => sum + (stars[item] || 0), 0);

  return <div className={styles.levels}>
    <div className={styles.chapter}>
      <Button size="sm" variant="ghost" iconOnly aria-label="上一章" icon={<Icon name="left" />} disabled={chapter === 0} onClick={() => setChapter(chapter - 1)} />
      <div className={styles.chapterText} aria-live="polite">
        <span className={styles.chapterName}>{chapterName(chapter)}</span>
        <span className={styles.chapterStars}><Icon name="star-filled" size={12} className={styles.star} data-on />{earned}/{BOSS_EVERY * 3}</span>
      </div>
      <Button size="sm" variant="ghost" iconOnly aria-label="下一章" icon={<Icon name="right" />} disabled={chapter >= chapterCount(unlocked) - 1} onClick={() => setChapter(chapter + 1)} />
    </div>

    <div className={styles.tiles} role="group" aria-label={`${chapterName(chapter)}关卡`}>
      {levels.map(item => {
        const locked = item > unlocked, boss = isBossWave(item), value = stars[item] || 0;
        const state = locked ? '未解锁' : value ? `${value} 星` : item < unlocked ? '已通过' : '未通过';
        return <div key={item} className={styles.tileSlot} data-boss={boss || undefined}>
          <Button variant="ghost" data-ui-surface className={styles.tileButton} disabled={locked} aria-pressed={item === level}
            aria-label={`第 ${item} 关${boss ? ` Boss ${bossName(item)}` : ''}，${state}`} onClick={() => onSelect(item)}>
            <span className={styles.tile} data-locked={locked || undefined} data-selected={item === level || undefined}>
              {boss ? <Glyph name="boss" /> : locked ? <Icon name="lock" size="sm" /> : <span className={styles.tileNumber}>{item}</span>}
              {locked ? null : <Stars value={value} />}
            </span>
          </Button>
        </div>;
      })}
    </div>
    <p className={styles.sub}>{isBossWave(level) ? `${bossName(level)} · ` : ''}最多受伤 {STAR_HITS[0]} 次得三星</p>
  </div>;
}
