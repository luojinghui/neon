import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { ShareResultButton } from '../components/ShareResultButton';
import type { EmbeddedGameProps } from '../types';
import { STATION_LENGTH } from './engine';
import { HeroPreview } from './StickWardrobe';
import type { HudSnapshot } from './StickHud';
import type { HeroSkin } from './themes';
import styles from './stick.module.css';

export interface RunSummary {
  /** 本局开始前的最高分。 */
  previousBest: number;
  unlocked: HeroSkin | null;
}

export function StickResult({ hud, summary, skinId, onWear, onRestart, onShareScore }: {
  hud: HudSnapshot;
  summary: RunSummary;
  skinId: string;
  onWear: (skin: HeroSkin) => void;
  onRestart: () => void;
  onShareScore?: EmbeddedGameProps['onShareScore'];
}) {
  const card = useRef<HTMLDivElement>(null);
  // 焦点放在卡片而不是按钮上：空格连按时不会误触重开
  useEffect(() => card.current?.focus({ preventScroll: true }), []);

  const { previousBest, unlocked } = summary;
  const { score } = hud;
  const isRecord = score > previousBest;
  const done = hud.bridges % STATION_LENGTH;
  const ratio = previousBest > 0 ? Math.min(1, score / previousBest) : 0;

  return (
    <div className={styles.overlay} onPointerDown={event => event.stopPropagation()}>
      <div ref={card} className={styles.resultFocus} tabIndex={-1} role="dialog" aria-modal="true" aria-label="本局结算">
        <Card className={styles.resultCard} padding="none" bodyWrap={false}>
          <div className={styles.resultMain}>
            <div className={styles.resultRoute}>
              <span>到达第 {hud.station} 站</span>
              <span className={styles.routeDots} aria-hidden="true">
                {Array.from({ length: STATION_LENGTH }, (_, i) => <span key={i} data-on={i < done || undefined} />)}
              </span>
            </div>

            <div className={styles.resultScore}>{score}</div>

            <div className={styles.goal}>
              {isRecord ? (
                <span className={styles.recordTag}>
                  <Icon name="trophy" size="sm" />
                  {previousBest > 0 ? `新纪录 +${score - previousBest}` : '新纪录'}
                </span>
              ) : previousBest > 0 ? (
                <>
                  <span className={styles.goalBar} aria-hidden="true"><span style={{ width: `${ratio * 100}%` }} /></span>
                  <span className={styles.goalText}>
                    {score === previousBest ? `追平最高 ${previousBest}` : `距最高 ${previousBest} 还差 ${previousBest - score}`}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className={styles.resultSide}>
            <dl className={styles.stats}>
              <div>
                <dt>星币</dt>
                <dd><Icon name="star-filled" size="sm" className={styles.coinIcon} />{hud.runCoins}</dd>
              </div>
              <div>
                <dt>最长连击</dt>
                <dd><Icon name="heart-filled" size="sm" tone="danger" />{hud.maxCombo}</dd>
              </div>
              <div>
                <dt>过桥</dt>
                <dd>{hud.bridges}</dd>
              </div>
            </dl>

            {unlocked ? (
              <div className={styles.unlock}>
                <HeroPreview skin={unlocked} />
                <span className={styles.unlockText}>解锁 {unlocked.name}</span>
                {skinId === unlocked.id ? (
                  <Icon name="check" tone="success" label="已换上" />
                ) : (
                  <Button size="sm" onClick={() => onWear(unlocked)}>换上</Button>
                )}
              </div>
            ) : null}

            <div className={styles.resultActions}>
              <Button variant="primary" size="lg" className={styles.restartBtn} icon={<Icon name="reload" />} onClick={onRestart}>
                再来一局
              </Button>
              <ShareResultButton payload={{ kind: 'score', game: 'stick', score }} onShareScore={onShareScore} size="lg" />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
