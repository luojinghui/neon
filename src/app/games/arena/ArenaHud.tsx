'use client';

import { memo } from 'react';
import { Icon } from '@/components/ui/icon';
import { bossName, isBossWave, type ArenaSnapshot, type ItemId } from './engine';
import { CooldownRing, Glyph } from './glyphs';
import styles from './arena.module.css';

const ITEM_NAMES: Record<ItemId, string> = { pulse: '震荡波', slow: '时间力场', beam: '贯穿光束', turret: '全息炮台' };

export const ArenaHud = memo(function ArenaHud({ snap }: { snap: ArenaSnapshot }) {
  const { boss } = snap;
  const ratio = boss ? boss.ratio : snap.progress;
  return <>
    <div className={styles.hud}>
      <div className={styles.vitals}>
        <div className={styles.hp} role="img" aria-label={`生命 ${snap.hp}/${snap.maxHp}`} data-low={snap.hp === 1 || undefined}>
          <Icon name="heart-filled" size="sm" />
          {Array.from({ length: snap.maxHp }, (_, i) => <i key={i} data-on={i < snap.hp || undefined} />)}
        </div>
        <div className={styles.overdrive} role="img" aria-label={snap.overdriveOn ? '过载中' : `过载 ${Math.round(snap.overdrive * 100)}%`} data-on={snap.overdriveOn || undefined}>
          <Glyph name="overdrive" />
          <span><i style={{ transform: `scaleX(${snap.overdrive})` }} /></span>
        </div>
      </div>

      <div className={styles.wave} data-boss={boss ? true : undefined}>
        <div className={styles.waveLabel}>
          <span>{boss ? boss.name : `第 ${snap.wave} 关`}</span>
          {boss?.enraged ? <span>狂暴</span> : null}
        </div>
        <div className={styles.bar} role="progressbar" aria-label={boss ? `${boss.name}血量` : '本关进度'}
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
          <i style={{ transform: `scaleX(${ratio})` }} />
        </div>
      </div>

      <div className={styles.score}>{snap.score.toLocaleString()}</div>
    </div>

    {snap.streak >= 3 ? <div className={styles.combo} data-hot={snap.combo >= 12 || undefined}>
      {/* 换 key 重播跳动，击杀的节奏看得见 */}
      <span key={snap.streak} className={styles.comboCount}>{snap.streak}</span>
      <span className={styles.comboMeta}>连击 ×{snap.combo}</span>
      <span className={styles.comboTime}><i style={{ transform: `scaleX(${snap.comboRatio})` }} /></span>
    </div> : null}

    {snap.phase !== 'upgrade' && snap.phase !== 'cleared' ? <WaveBanner wave={snap.wave} clearing={snap.clearing} /> : null}
  </>;
});

const WaveBanner = memo(function WaveBanner({ wave, clearing }: { wave: number; clearing: boolean }) {
  const boss = isBossWave(wave) && !clearing;
  return <div key={`${wave}-${clearing}`} className={styles.banner} data-boss={boss || undefined} role="status">
    <strong>{clearing ? '通关' : boss ? bossName(wave) : `第 ${wave} 关`}</strong>
  </div>;
});

export const SkillRow = memo(function SkillRow({ items }: { items: ArenaSnapshot['items'] }) {
  return <ul className={styles.skills} aria-label="自动技能">
    {items.map(item => <li key={item.id} className={styles.skill} data-skill={item.id} data-ready={item.ratio >= 1 || undefined} data-fired={item.ratio < 0.09 || undefined}
      aria-label={`${ITEM_NAMES[item.id]} ${item.level} 级`}>
      <CooldownRing ratio={item.ratio} className={styles.ring} />
      <Glyph name={item.id} />
      {item.level > 1 ? <b aria-hidden="true">{item.level}</b> : null}
    </li>)}
  </ul>;
});
