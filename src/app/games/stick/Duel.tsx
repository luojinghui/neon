import styles from './bridge.module.css';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Portrait } from './Controls';
import { HERO_SKINS, isSkinUnlocked, type HeroSkinId } from './themes';
import { lastRound, type ScoreCard, type Duel } from './challenge';
export function Pair({ a, b, left, right }: { a: HeroSkinId; b?: HeroSkinId; left: string; right: string }) {
  return (
    <div className={styles['contest']}>
      <div>
        <Portrait id={a} />
        <span>{left}</span>
      </div>
      <svg
        viewBox="0 0 110 40"
        width="94"
        height="34"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      >
        <path d="M2 35V24H17V35M93 35V24H108V35M17 24Q55 36 93 24" opacity=".65" />
        <path d="M55 2Q56 12 64 13Q56 14 55 24Q54 14 46 13Q54 12 55 2Z" fill="currentColor" />
      </svg>
      <div>
        {b == null ? (
          <span className={styles['mystery']}>
            <Portrait id={a === 'spirit' ? 'bun' : 'spirit'} />
          </span>
        ) : (
          <Portrait id={b} />
        )}
        <span>{right}</span>
      </div>
    </div>
  );
}

export function DuelLobby({
  skin,
  coins,
  start,
  share
}: {
  skin: HeroSkinId;
  coins: number;
  start: (duel: Duel) => void;
  share: (record: ScoreCard) => void;
}) {
  const [local, setLocal] = useState(false);
  const choices = HERO_SKINS.filter(h => h.id !== skin && isSkinUnlocked(h, coins));
  const [other, setOther] = useState(choices.find(h => h.id === 'bun')?.id ?? choices[0].id);
  const [last] = useState(lastRound);
  return (
    <>
      <div className={styles.pair}>
        <Button variant="ghost" aria-pressed={!local} onClick={() => setLocal(false)}>
          发给好友
        </Button>
        <Button variant="ghost" aria-pressed={local} onClick={() => setLocal(true)}>
          同屏双人
        </Button>
      </div>
      <Pair a={skin} b={local ? other : undefined} left={local ? '玩家一' : '你'} right={local ? '玩家二' : '好友'} />
      {local ? (
        <>
          <p>同一条路，每人玩一局，分高者胜</p>
          <div className={styles.picker}>
            {choices.map(h => (
              <Button
                key={h.id}
                variant="ghost"
                aria-label={'玩家二选' + h.name}
                aria-pressed={other === h.id}
                onClick={() => setOther(h.id)}
              >
                <Portrait id={h.id} />
              </Button>
            ))}
          </div>
          <Button size="lg" variant="primary" onClick={() => start({ kind: 'local', other })}>
            玩家一开始
          </Button>
        </>
      ) : (
        <>
          <p>玩一局，邀好友在同一路线比高分</p>
          <Button variant="primary" size="lg" onClick={() => start({ kind: 'send' })}>
            开始搭桥
          </Button>
          {last && (
            <div className={styles.last}>
              <Button variant="ghost" onClick={() => share(last)}>
                分享上局 · {last.score} 分
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
export function Comparison({
  target,
  local,
  skin,
  score
}: {
  target: ScoreCard;
  local: boolean;
  skin: HeroSkinId;
  score: number;
}) {
  const diff = score - target.score;
  const title =
    diff === 0 ? '平分秋色' : local ? (diff > 0 ? '玩家二获胜' : '玩家一获胜') : diff > 0 ? '超越好友' : '好友领先';
  return (
    <div className={styles.compare} aria-live="polite">
      <h2>{title}</h2>
      <Pair
        a={target.skin}
        b={skin}
        left={(local ? '玩家一' : '好友') + '　' + target.score}
        right={(local ? '玩家二' : '你') + '　' + score}
      />
    </div>
  );
}
export function Settings({
  settings,
  toggle
}: {
  settings: { audio: boolean; weather: boolean };
  toggle: (id: 'audio' | 'weather') => void;
}) {
  return (
    <div className={styles['toggles']}>
      {(
        [
          ['audio', '音效', 'M4 9H8L13 5V19L8 15H4ZM16 8Q20 12 16 16M19 5Q26 12 19 19'],
          ['weather', '天气', 'M5 15A4 4 0 1 1 6 7A6 6 0 0 1 18 8A4 4 0 1 1 18 15ZM7 18L6 21M13 18L12 21M19 18L18 21']
        ] as const
      ).map(([k, n, path]) => (
        <Button
          key={k}
          variant="ghost"
          feedback="none"
          aria-label={n}
          aria-pressed={settings[k]}
          onClick={() => toggle(k)}
        >
          <span className={styles['nav']}>
            <svg
              width="27"
              height="27"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <path d={path} />
              {!settings[k] && <path d="M2 2L22 22" />}
            </svg>
            {n}
          </span>
        </Button>
      ))}
    </div>
  );
}
