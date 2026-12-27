import styles from './bridge.module.css';
import { useState, useEffect } from 'react';
import { fetchLeaderboard } from '../client';
import type { LeaderboardResponse } from '../types';
import { Portrait } from './Controls';
import { HERO_SKINS, type HeroSkinId } from './themes';
// 星台插画。金色、月蓝和桃铜色区分排名。
function PlatformArt({ rank }: { rank: number }) {
  const [rim, light, middle, base] = [
    ['#fff3c2', '#ffda81', '#c88448', '#512747'],
    ['#edfaff', '#98d9ff', '#627fbf', '#382a68'],
    ['#ffe6c7', '#ffae8a', '#b26268', '#522444']
  ][rank];
  const num = [
    'M47 36L53 31V53M46 53H60',
    'M44 36C45 26 63 28 58 39L44 53H60',
    'M44 34C49 26 64 31 55 40L51 42C68 43 53 61 44 50'
  ][rank];
  return (
    <svg className={styles['isle']} viewBox="0 0 104 78" role="img" aria-label={'第 ' + (rank + 1) + ' 名'}>
      <defs>
        <linearGradient id={'rock' + rank} x2="0" y2="1">
          <stop stopColor={middle} />
          <stop offset=".34" stopColor={base} />
          <stop offset="1" stopColor={base} stopOpacity=".05" />
        </linearGradient>
        <linearGradient id={'edge' + rank}>
          <stop stopColor={middle} />
          <stop offset=".46" stopColor={rim} />
          <stop offset="1" stopColor={middle} />
        </linearGradient>
      </defs>
      <path d="M2 14L14 52L39 69L52 78L86 60L102 14Z" fill={'url(#rock' + rank + ')'} />
      <path d="M2 14L18 20L26 60L13 49ZM102 14L87 20L80 58L91 40Z" fill={middle} opacity=".42" />
      <path d="M17 19L35 22L27 57ZM70 21L89 18L79 50Z" fill={light} opacity=".16" />
      <path d="M37 21L52 78L67 21Z" fill={middle} opacity=".12" />
      <ellipse cx="52" cy="14" rx="50" ry="10" fill={base} stroke={'url(#edge' + rank + ')'} strokeWidth="2" />
      <ellipse cx="52" cy="13" rx="44" ry="7" fill={middle} opacity=".5" />
      <ellipse cx="52" cy="13" rx="34" ry="4" fill={light} opacity=".55" />
      <path d={num} stroke={rim} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function StickBoard({ skin }: { skin: HeroSkinId }) {
  const [data, set] = useState<LeaderboardResponse | null>(null);
  const [error, fail] = useState('');
  useEffect(() => {
    let live = true;
    fetchLeaderboard('stick', 20)
      .then(d => {
        if (live) set(d);
      })
      .catch(e => {
        if (live) fail(e instanceof Error ? e.message : '排行加载失败');
      });
    return () => {
      live = false;
    };
  }, []);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">正在加载…</p>;
  const rows = data.entries;
  if (!rows.length) return <p>暂无排行</p>;
  const rest = rows.slice(3);
  if (data.me && !rows.some(r => r.userId === data.me?.userId)) rest.push(data.me);
  const name = (entry: (typeof rows)[number]) => (entry.userId === data.me?.userId ? '你' : entry.name);
  return (
    <>
      <div className={styles['summit']}>
        <svg viewBox="0 0 400 300" className={styles['night']} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <radialGradient id="nebula">
              <stop stopColor="#923f97" stopOpacity=".52" />
              <stop offset="1" stopColor="#32284c" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="beam" x2="0" y2="1">
              <stop stopColor="#ffefbf" stopOpacity="0" />
              <stop offset="1" stopColor="#ffde94" stopOpacity=".24" />
            </linearGradient>
          </defs>
          <ellipse cx="200" cy="165" rx="252" ry="176" fill="url(#nebula)" />
          <path d="M99 0H301L242 130H158Z" fill="url(#beam)" />
          {Array.from({ length: 72 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 97 + 51) % 400}
              cy={(i * i * 17) % 241}
              r={0.45 + (i % 4) * 0.23}
              fill="#ffffea"
              opacity={0.18 + (i % 7) * 0.11}
            />
          ))}
          {[
            [55, 24],
            [127, 63],
            [251, 73],
            [340, 42],
            [310, 92],
            [95, 83]
          ].map(([x, y]) => (
            <path
              key={x}
              transform={'translate(' + x + ' ' + y + ')'}
              d="M0 -7Q1 -1 5 0Q1 1 0 7Q-1 1 -5 0Q-1 -1 0 -7"
              fill="#fff2ce"
            />
          ))}
        </svg>
        {[1, 0, 2].map(i => {
          const entry = rows[i];
          if (!entry) return null;
          return (
            <div key={entry.userId} className={styles.winner + ' ' + styles['w' + i]}>
              {!i && (
                <svg className={styles['diadem']} viewBox="0 0 52 31" aria-hidden="true">
                  <path d="M4 5L17 13L26 1L35 13L48 5L42 26Q26 21 10 26Z" fill="#ffdb7b" />
                  <path d="M4 5L18 20L26 1L34 20L48 5L42 26Q26 21 10 26Z" fill="#ffab52" />
                  <path d="M26 7L30 14L26 19L22 14Z" fill="#fff9d7" />
                  <path d="M10 28Q26 24 42 28" stroke="#ffedaa" strokeWidth="3" strokeLinecap="round" fill="none" />
                </svg>
              )}

              <Portrait id={entry.userId === data.me?.userId ? skin : HERO_SKINS[[8, 10, 11][i]].id} />
              <PlatformArt rank={i} />
              <b>{name(entry)}</b>
              <strong>{entry.score ?? 0}</strong>
            </div>
          );
        })}
      </div>
      <div className={styles.runners}>
        {rest.map(entry => (
          <div key={entry.userId}>
            <span>{entry.rank}</span>
            <span>{name(entry)}</span>
            <b>{entry.score ?? 0}</b>
          </div>
        ))}
      </div>
    </>
  );
}
