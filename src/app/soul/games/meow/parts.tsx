import type { CSSProperties } from 'react';
import { Icon } from '@/components/ui/icon';
import { key } from './logic';
import styles from './meow.module.css';

const HEAD = 'M6 5.5 11.5 10a12 12 0 0 1 9 0L26 5.5c.8-.6 1.8 0 1.8 1V17c0 6.2-5.3 10.5-11.8 10.5S4.2 23.2 4.2 17V6.5c0-1 1-1.6 1.8-1Z';

export function CatFace({ className, asleep = false }: { className?: string; asleep?: boolean }) {
  return <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path d={HEAD} fill="currentColor" />
    {asleep
      ? <path d="M9.4 17.2q2.2 2 4.4 0M18.2 17.2q2.2 2 4.4 0" className={styles.catLine} />
      : <>
        <circle cx="11.6" cy="17" r="1.9" className={styles.catEye} />
        <circle cx="20.4" cy="17" r="1.9" className={styles.catEye} />
      </>}
    <path d="M14.6 21.2h2.8L16 22.8Z" className={styles.catEye} />
  </svg>;
}

export function Stars({ value, size = 10, className }: { value: number; size?: number; className?: string }) {
  return <span className={`${styles.stars} ${className ?? ''}`} role="img" aria-label={`${value} 星`}>
    {[1, 2, 3].map((star) => <Icon key={star} name="star-filled" size={size} className={styles.star} data-on={star <= value || undefined} />)}
  </span>;
}

interface MiniBoardProps {
  regions: number[][];
  cats?: number[];
  sleepers?: number[];
  crosses?: number[];
  bad?: boolean;
  className?: string;
}

/** 棋盘缩略图，用在关卡预览和玩法图示里，只画题面。 */
export function MiniBoard({ regions, cats = [], sleepers = [], crosses = [], bad = false, className }: MiniBoardProps) {
  const size = regions.length;
  const lines: string[] = [];
  regions.forEach((line, row) => line.forEach((region, col) => {
    if (col > 0 && line[col - 1] !== region) lines.push(`M${col} ${row}v1`);
    if (row > 0 && regions[row - 1][col] !== region) lines.push(`M${col} ${row}h1`);
  }));
  const at = (cell: number) => ({ x: (cell % 64) + .16, y: Math.floor(cell / 64) + .16, width: .68, height: .68 });
  return <svg viewBox={`0 0 ${size} ${size}`} className={`${styles.palette} ${styles.mini} ${className ?? ''}`} aria-hidden="true">
    {regions.map((line, row) => line.map((region, col) => <rect key={key(row, col)} x={col} y={row} width="1.01" height="1.01"
      style={{ fill: `hsl(var(--meow-${region < 0 ? 'water' : region}))` } as CSSProperties} />))}
    <path d={lines.join('')} className={styles.miniLine} />
    {crosses.map((cell) => {
      const x = cell % 64 + .5;
      const y = Math.floor(cell / 64) + .5;
      return <path key={cell} d={`M${x - .13} ${y - .13}l.26 .26m0 -.26l-.26 .26`} className={styles.miniCross} />;
    })}
    {[...cats, ...sleepers].map((cell) => <svg key={cell} {...at(cell)} viewBox="0 0 32 32" className={styles.miniCat} data-bad={bad || undefined}>
      <path d={HEAD} fill="currentColor" />
    </svg>)}
  </svg>;
}

const RULES: { text: string; board: MiniBoardProps }[] = [
  { text: '每行、每列、每个色块，各放一只猫', board: { regions: [[0, 0, 1, 1], [0, 1, 1, 1], [2, 2, 3, 3], [2, 2, 2, 3]], cats: [key(0, 1), key(1, 3), key(2, 0), key(3, 2)] } },
  { text: '猫和猫不能挨着，斜角也不行', board: { regions: [[4, 4, 1], [4, 1, 1], [1, 1, 1]], cats: [key(0, 0), key(1, 1)], bad: true } },
  { text: '点一下画 ×，再点放猫，按住拖动连续画 ×', board: { regions: [[5, 5, 5], [5, 5, 5], [5, 5, 5]], cats: [key(1, 1)], crosses: [key(0, 0), key(0, 1), key(0, 2)] } },
  { text: '水洼不能放猫；睡着的猫不会动，也算一只', board: { regions: [[3, 3, -1], [3, 3, -1], [3, 3, 3]], sleepers: [key(1, 0)] } }
];

export function MeowRules() {
  return <ul className={styles.rules} aria-label="玩法">
    {RULES.map(({ text, board }) => <li key={text}><MiniBoard {...board} className={styles.ruleBoard} /><span>{text}</span></li>)}
  </ul>;
}
