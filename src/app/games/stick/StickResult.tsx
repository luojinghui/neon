import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { ShareResultButton } from '../components/ShareResultButton';
import type { EmbeddedGameProps } from '../types';
import { trails, type Journey, type Trail } from './journey';
import { failureLabel } from './renderer';
import { HeroPreview } from './StickWardrobe';
import type { HudSnapshot } from './StickHud';
import type { HeroSkin } from './themes';
import styles from './stick.module.css';

export interface RunSummary {
  /** 本局开始前的最高分。 */
  previousBest: number;
  unlocked: HeroSkin | null;
}

/** 贴底的结算栏。分数在顶部 HUD，失误原因画在场景里，这里只放其余数据和操作。 */
export function StickResult({ progress, earned, trail, onTrail, onRace, hud, summary, skinId, onWear, onRestart, onShareScore }: {
  progress: Journey;
  earned: Trail[];
  trail: Trail;
  onTrail: (id: Trail) => void;
  onRace: () => void;
  hud: HudSnapshot;
  summary: RunSummary;
  skinId: string;
  onWear: (skin: HeroSkin) => void;
  onRestart: () => void;
  onShareScore?: EmbeddedGameProps['onShareScore'];
}) {
  const panel = useRef<HTMLElement>(null);
  // 焦点放在结算栏而不是按钮上：空格连按时不会误触重开
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);

  const { unlocked } = summary;

  return (
    <section ref={panel} className={styles.result} data-unlocked={unlocked || earned.length ? true : undefined} tabIndex={-1} aria-label="本局结算">
      {hud.failure ? <p className="sr-only">{failureLabel(hud.failure.cause, hud.failure.miss)}</p> : null}

      {/* 点画面空白处就重开，按钮和分享弹窗里的点击不能传到画面上 */}
      {unlocked ? (
        <div className={styles.unlock} onPointerDown={event => event.stopPropagation()}>
          <HeroPreview skin={unlocked} />
          <span>解锁 {unlocked.name}</span>
          {skinId === unlocked.id ? (
            <Icon name="check" tone="success" label="已换上" />
          ) : (
            <Button size="sm" onClick={() => onWear(unlocked)}>换上</Button>
          )}
        </div>
      ) : null}

      <div className={styles.reward} onPointerDown={e => e.stopPropagation()}>
        {earned.length ? <>
          <span>解锁{earned.length === 1 ? '足迹' : ' 2 件'}</span>
          {earned.map(id => <Button size="sm" key={id} aria-pressed={trail === id} onClick={() => onTrail(id)}>
            {trails[id]} · {trail === id ? '已换上' : '换上'}
          </Button>)}
        </> : <>
          <span>{progress.total >= 3 ? '下一次流星' : '星砂'} {progress.total % 3}/3</span>
          <span>{hud.missedGate && !progress.path ? '翻到桥下接住双环星币' : '进度保留 · 二连多亮一颗'}</span>
        </>}
      </div>
      <dl className={styles.stats}>
        <div>
          <dt>星币</dt>
          <dd>{hud.runCoins}</dd>
        </div>
        <div>
          <dt>本局完美</dt>
          <dd>{hud.perfectCount}</dd>
        </div>
        <div>
          <dt>过桥</dt>
          <dd>{hud.bridges}</dd>
        </div>
      </dl>

      <div className={styles.resultActions} onPointerDown={event => event.stopPropagation()}>
        <Button variant="primary" size="lg" className={styles.restartBtn} icon={<Icon name="reload" />} onClick={onRestart}>
          再来一局
        </Button>
        <Button size="lg" onClick={onRace}>好友竞速</Button>
        <ShareResultButton payload={{ kind: 'score', game: 'stick', score: hud.score }} onShareScore={onShareScore} size="lg" />
      </div>
    </section>
  );
}
