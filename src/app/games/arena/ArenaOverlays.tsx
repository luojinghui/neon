'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ShareResultButton } from '../components/ShareResultButton';
import type { GameScorePayload } from '../types';
import { STAR_HITS, isBossWave, type ArenaSnapshot, type ItemId, type UpgradeId } from './engine';
import { Glyph } from './glyphs';
import { LevelPicker, Stars } from './LevelPicker';
import styles from './arena.module.css';

export interface ArenaRecord {
  best: number;
  /** 已解锁的最高关卡。 */
  bestWave: number;
  upgrades: string[];
  /** 每关最好成绩，1–3 星。 */
  stars: Record<string, number>;
  games: number;
}

function upgradeTone(id: UpgradeId) {
  if (id.startsWith('equip-')) return 'skill';
  if (id === 'repair') return 'life';
  return id === 'move-dash' || id === 'item-cd' ? 'motion' : 'attack';
}

export function StartOverlay({ record, level, onSelect, onStart }: {
  record: ArenaRecord;
  level: number;
  onSelect: (level: number) => void;
  onStart: () => void;
}) {
  const latest = level === record.bestWave;
  return <div className={styles.overlay} data-kind="start">
    <div className={styles.start}>
      <h2 className={styles.logo}><span>霓虹</span><span>特工</span></h2>
      <LevelPicker level={level} unlocked={record.bestWave} stars={record.stars} onSelect={onSelect} />
      <div className={styles.startActions}>
        <Button variant="primary" size="lg" data-pill onClick={onStart}>
          {!latest ? `重玩第 ${level} 关` : level > 1 ? `继续第 ${level} 关` : '开始行动'}
        </Button>
      </div>
      <ul className={styles.howto} aria-label="操作">
        <li><kbd><span className={styles.mouseOnly}>WASD</span><span className={styles.touchOnly}>拖动</span></kbd>移动</li>
        <li><kbd><span className={styles.mouseOnly}>空格</span><span className={styles.touchOnly}><Glyph name="dash" /></span></kbd>冲刺撞敌</li>
        <li><kbd>自动</kbd>瞄准开火</li>
      </ul>
    </div>
  </div>;
}

const ITEM_NAMES: Record<ItemId, string> = { pulse: '震荡波', slow: '时间力场', beam: '贯穿光束', turret: '全息炮台' };

export function PauseOverlay({ snap, soundButton, onResume, onRetry, onLevels }: {
  snap: ArenaSnapshot;
  soundButton: ReactNode;
  onResume: () => void;
  onRetry: () => void;
  onLevels: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return <section className={styles.pauseDock} aria-label="游戏暂停">
    <div className={styles.pauseHeader}>
      <h2>已暂停</h2>
      <p>第 {snap.wave} 关 · {snap.score.toLocaleString()} 分</p>
      <div className={styles.pauseTools}>
        <Button variant="ghost" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>技能</Button>
        {soundButton}
      </div>
    </div>
    {expanded ? <ul className={styles.skills} aria-label="自动技能">
      {snap.items.map(item => <li key={item.id}>
        <Glyph name={item.id} />{ITEM_NAMES[item.id]} {item.level} 级
      </li>)}
    </ul> : null}
    <div className={styles.pauseActions}>
      <Button variant="primary" size="lg" onClick={onResume}>继续行动</Button>
      <Button variant="outline" size="lg" onClick={onRetry}>重打本关</Button>
      <Button variant="ghost" size="lg" onClick={onLevels}>选关</Button>
    </div>
  </section>;
}

export function UpgradeOverlay({ snap, onSelect }: { snap: ArenaSnapshot; onSelect: (id: UpgradeId) => void }) {
  return <div className={styles.overlay} data-kind="upgrade">
    <div className={styles.upgrade}>
      <div className={styles.upgradeHead}>
        {snap.stars ? <Stars value={snap.stars} size={22} /> : null}
        <h2 className={styles.title}>{snap.stars ? `第 ${snap.wave} 关通过，选一项强化` : '选一项强化'}</h2>
      </div>
      {snap.stars ? <p className={styles.sub}>{snap.score.toLocaleString()} 分</p> : null}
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

/** 重玩旧关后的结算；首次通关直接进选卡，不多一步。 */
export function ClearOverlay({ snap, onNext, onRetry, onLevels }: {
  snap: ArenaSnapshot;
  onNext: () => void;
  onRetry: () => void;
  onLevels: () => void;
}) {
  return <div className={styles.overlay}>
    <div className={styles.panel}>
      <Stars value={snap.stars} size={44} className={styles.bigStars} />
      <h2 className={styles.title}>第 {snap.wave} 关通过</h2>
      <p className={styles.sub}>
        {snap.score.toLocaleString()} 分 · {snap.hits ? `受伤 ${snap.hits} 次` : '毫发无伤'}{snap.stars < 3 ? `，三星最多 ${STAR_HITS[0]} 次` : ''}
      </p>
      <div className={styles.actions}>
        <Button variant="primary" size="lg" onClick={onNext}>下一关</Button>
        <Button variant="outline" size="lg" onClick={onRetry}>重玩</Button>
        <Button variant="ghost" size="lg" onClick={onLevels}>选关</Button>
      </div>
    </div>
  </div>;
}

export function ResultOverlay({ snap, record, newBest, onRetry, onLevels, onShareScore }: {
  snap: ArenaSnapshot;
  record: ArenaRecord;
  newBest: boolean;
  onRetry: () => void;
  onLevels: () => void;
  onShareScore?: (payload: GameScorePayload) => void;
}) {
  // 向下取整且不到 100%，差一点就是差一点
  const progress = Math.min(99, Math.floor(snap.progress * 100));
  return <div className={styles.overlay}>
    <div className={styles.panel}>
      <h2 className={styles.title}>第 {snap.wave} 关</h2>
      <div className={styles.reached}>
        <strong>{progress}%</strong>
        <span className={styles.bar} aria-hidden="true"><i style={{ transform: `scaleX(${progress / 100})` }} /></span>
        <span className={styles.sub}>{isBossWave(snap.wave) ? 'Boss 血量已削减' : '本关进度'}</span>
      </div>
      <dl className={styles.stats}>
        <div><dt>{newBest ? '新纪录' : '得分'}</dt><dd data-best={newBest || undefined}>{snap.score.toLocaleString()}</dd></div>
        <div><dt>击杀</dt><dd>{snap.kills}</dd></div>
        <div><dt>最长连击</dt><dd>{snap.maxStreak}</dd></div>
      </dl>
      {newBest ? null : <p className={styles.sub}>最高 {record.best.toLocaleString()}</p>}
      <div className={styles.actions}>
        <Button variant="primary" size="lg" onClick={onRetry}>再战一次</Button>
        <Button variant="outline" size="lg" onClick={onLevels}>选关</Button>
        <ShareResultButton size="lg" payload={{ kind: 'score', game: 'arena', score: snap.score }} onShareScore={onShareScore} />
      </div>
    </div>
  </div>;
}
