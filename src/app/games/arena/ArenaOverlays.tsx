'use client';

import { Button } from '@/components/ui/button';
import { Tag } from '@/components/ui/display';
import { ShareResultButton } from '../components/ShareResultButton';
import type { GameScorePayload } from '../types';
import { gradeRun, type ArenaSnapshot, type UpgradeId } from './engine';
import { Glyph } from './glyphs';
import styles from './arena.module.css';

export interface ArenaRecord {
  best: number;
  bestWave: number;
  upgrades: string[];
  games: number;
}

/** checkpoint 接着存档打，fresh 从第 1 波重新成长。 */
export type RunMode = 'checkpoint' | 'fresh';

function upgradeTone(id: UpgradeId) {
  if (id.startsWith('equip-')) return 'skill';
  if (id === 'repair') return 'life';
  return id === 'move-dash' || id === 'item-cd' ? 'motion' : 'attack';
}

export function StartOverlay({ record, onStart }: { record: ArenaRecord; onStart: (mode: RunMode) => void }) {
  const saved = record.bestWave > 1;
  return <div className={styles.overlay} data-kind="start">
    <div className={styles.start}>
      <h2 className={styles.logo}><span>霓虹</span><span>特工</span></h2>
      {record.best > 0 ? <p className={styles.best}>最高 <strong>{record.best.toLocaleString()}</strong></p> : null}
      <div className={styles.startActions}>
        <Button variant="primary" size="lg" data-pill onClick={() => onStart('checkpoint')}>
          {saved ? `继续第 ${record.bestWave} 波` : '开始行动'}
        </Button>
        {saved ? <Button variant="outline" size="lg" data-pill onClick={() => onStart('fresh')}>从第 1 波开始</Button> : null}
      </div>
      <ul className={styles.howto} aria-label="操作">
        <li><kbd><span className={styles.mouseOnly}>WASD</span><span className={styles.touchOnly}>拖动</span></kbd>移动</li>
        <li><kbd><span className={styles.mouseOnly}>空格</span><span className={styles.touchOnly}><Glyph name="dash" /></span></kbd>冲刺撞敌</li>
        <li><kbd>自动</kbd>瞄准开火</li>
      </ul>
    </div>
  </div>;
}

export function PauseOverlay({ snap, onResume, onRestart }: { snap: ArenaSnapshot; onResume: () => void; onRestart: () => void }) {
  return <div className={styles.overlay}>
    <div className={styles.panel}>
      <h2 className={styles.title}>已暂停</h2>
      <p className={styles.sub}>第 {snap.wave} 波 · {snap.score.toLocaleString()} 分</p>
      <div className={styles.actions}>
        <Button variant="primary" size="lg" onClick={onResume}>继续行动</Button>
        <Button variant="outline" size="lg" onClick={onRestart}>重新开始</Button>
      </div>
    </div>
  </div>;
}

export function UpgradeOverlay({ snap, onSelect }: { snap: ArenaSnapshot; onSelect: (id: UpgradeId) => void }) {
  return <div className={styles.overlay} data-kind="upgrade">
    <div className={styles.upgrade}>
      <h2 className={styles.title}>选一项强化</h2>
      <ul className={styles.cards}>
        {snap.choices.map((option, index) => <li key={option.id} className={styles.cardSlot} data-tone={upgradeTone(option.id)}>
          <Button variant="ghost" data-ui-surface className={styles.cardButton} aria-keyshortcuts={String(index + 1)} onClick={() => onSelect(option.id)}>
            <span className={styles.card}>
              <span className={styles.cardIcon}><Glyph name={option.id} /></span>
              <span className={styles.cardText}>
                <span className={styles.cardTitle}>{option.title}</span>
                <span className={styles.cardEffect}>{option.effect}</span>
              </span>
              <span className={styles.cardLevel}>{option.level === 1 && option.id.startsWith('equip-') ? '新技能' : `${option.level} 级`}</span>
              <kbd className={styles.cardKey} aria-hidden="true">{index + 1}</kbd>
            </span>
          </Button>
        </li>)}
      </ul>
    </div>
  </div>;
}

export function ResultOverlay({ snap, record, newBest, mode, onRetry, onBack, onShareScore }: {
  snap: ArenaSnapshot;
  record: ArenaRecord;
  newBest: boolean;
  mode: RunMode;
  onRetry: () => void;
  onBack: () => void;
  onShareScore?: (payload: GameScorePayload) => void;
}) {
  const grade = gradeRun(snap.startWave, snap.wave, snap.maxStreak);
  return <div className={styles.overlay}>
    <div className={styles.panel}>
      <div className={styles.grade} data-grade={grade} role="img" aria-label={`评级 ${grade}`}>{grade}</div>
      <div className={styles.scoreRow}>
        <span className={styles.finalScore}>{snap.score.toLocaleString()}</span>
        {newBest ? <Tag color="warning">新纪录</Tag> : <span className={styles.sub}>最高 {record.best.toLocaleString()}</span>}
      </div>
      <dl className={styles.stats}>
        <div><dt>波次</dt><dd>{snap.wave}</dd></div>
        <div><dt>击杀</dt><dd>{snap.kills}</dd></div>
        <div><dt>最长连击</dt><dd>{snap.maxStreak}</dd></div>
      </dl>
      <div className={styles.actions}>
        <Button variant="primary" size="lg" onClick={onRetry}>
          {mode === 'checkpoint' && record.bestWave > 1 ? `再战第 ${record.bestWave} 波` : '再来一局'}
        </Button>
        <ShareResultButton size="lg" payload={{ kind: 'score', game: 'arena', score: snap.score }} onShareScore={onShareScore} />
        {record.bestWave > 1 ? <Button variant="ghost" size="lg" onClick={onBack}>返回</Button> : null}
      </div>
    </div>
  </div>;
}
