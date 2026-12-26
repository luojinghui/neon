'use client';

import { memo } from 'react';
import { Icon } from '@/components/ui/icon';
import { bossName, isBossWave, type ArenaSnapshot } from './engine';
import { Glyph } from './glyphs';
import styles from './arena.module.css';

export type GuideStep = 'move' | 'fire' | 'dash';

export const ArenaHud = memo(function ArenaHud({ snap, guide }: { snap: ArenaSnapshot; guide: GuideStep | null }) {
  const { boss, wave, clearing } = snap;
  const bossWave = isBossWave(wave);
  const ratio = bossWave ? boss?.ratio ?? (clearing ? 0 : 1) : snap.progress;
  // 一次连击只在跨过节点时提示，不随每次击杀重复跳动。
  const milestone = Math.floor(snap.streak / 10) * 10;
  return <>
    <div className={styles.hud} data-boss={bossWave || undefined}>
      <div className={styles.hp} role="img" aria-label={`生命 ${snap.hp}/${snap.maxHp}`} data-low={snap.hp === 1 || undefined}>
        <Icon name="heart-filled" size="sm" />
        {Array.from({ length: snap.maxHp }, (_, i) => <i key={i} data-on={i < snap.hp || undefined} />)}
      </div>
      <div className={styles.waveLabel}>
        {clearing ? '通关' : bossWave ? bossName(wave) : `第 ${wave} 关`}
        {boss?.enraged && !clearing ? <span>狂暴</span> : null}
      </div>
      <div className={styles.bar} role="progressbar" aria-label={bossWave ? `${bossName(wave)}血量` : '本关进度'}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
        <i style={{ transform: `scaleX(${ratio})` }} />
      </div>
    </div>
    {snap.overdriveOn ? <div className={styles.overdrive}>
      <Glyph name="overdrive" />过载
      <span><i style={{ transform: `scaleX(${snap.overdrive})` }} /></span>
    </div> : null}
    {milestone > 0 && !clearing ? <div key={milestone} className={styles.combo}>{milestone} 连击</div> : null}
    {snap.interference || guide ? <div role="status" className={styles.guide}>
      {snap.interference === 'active' ? '走出红圈恢复开火' : snap.interference === 'warning' ? '走出橙圈' : guide === 'move' ? <>
        <span className={styles.touchOnly}>拖动屏幕移动</span>
        <span className={styles.mouseOnly}>WASD 或方向键移动</span>
      </> : guide === 'fire' ? '自动开火，避开红色敌人' : <>
        <span className={styles.touchOnly}>点冲刺，撞穿敌人</span>
        <span className={styles.mouseOnly}>按空格冲刺，撞穿敌人</span>
      </>}
    </div> : null}
    {guide === 'move' ? <div className={`${styles.touchOnly} ${styles.dragHint}`} aria-hidden="true" /> : null}
  </>;
});
