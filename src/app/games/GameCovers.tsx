'use client';

import type { GameId } from './catalog';
import { Poster } from './voyage/Art';
import Image from 'next/image';
import { isDriveId } from './drives/collection';
import styles from './games-hub.module.css';

/**
 * 小游戏列表卡片的互动封面。
 * 球台绿呢、谜题色块与彩色方块属于游戏内容数据，外层容器与 UI 仍跟随主题变量。
 */
export function GameCover({ id }: { id: GameId }) {
  if (id === 'harbor' || id === 'radio' || id === 'repair' || id === 'beacon') {
    return <div className={styles.coverStage} aria-hidden="true"><Poster game={id}/></div>;
  }
  if (id === 'pool') return <PoolCover />;
  if (id === 'meow') return <MeowCover />;
  if (id === 'stick') return <StickCover />;
  if (id === 'orbit') return <OrbitCover />;
  if (id === 'arena') return <ArenaCover />;
  if (id === 'downhill' || id === 'toy-club' || isDriveId(id)) {
    const cover = isDriveId(id) ? `/drive-art/${id}-cover.webp` : `/game-covers/${id}.webp`;
    return (
      <div className={styles.coverStage} aria-hidden="true">
        <Image src={cover} alt="" fill unoptimized className="object-cover" />
      </div>
    );
  }
  return <BlocksCover />;
}

function PoolCover() {
  return (
    <div className={`${styles.coverStage} ${styles.coverPool}`} aria-hidden="true">
      <svg viewBox="0 0 320 176" className={styles.coverSvg} fill="none">
        {/* Table frame & felt */}
        <rect x="24" y="20" width="272" height="136" rx="14" fill="#4A2E1E" />
        <rect x="34" y="30" width="252" height="116" rx="8" fill="#1E6B52" />
        <rect x="34" y="30" width="252" height="116" rx="8" fill="url(#pool-felt-glow)" />
        {/* Pockets */}
        <circle cx="38" cy="34" r="6.5" fill="#171717" />
        <circle cx="160" cy="31" r="6" fill="#171717" />
        <circle cx="282" cy="34" r="6.5" fill="#171717" />
        <circle cx="38" cy="142" r="6.5" fill="#171717" />
        <circle cx="160" cy="145" r="6" fill="#171717" />
        <circle cx="282" cy="142" r="6.5" fill="#171717" />
        {/* Aim guide */}
        <line x1="106" y1="96" x2="184" y2="76" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" strokeDasharray="4 4" className={styles.poolGuide} />
        {/* Cue stick: pulls back slightly on hover */}
        <g className={styles.poolCue}>
          <line x1="46" y1="112" x2="94" y2="99" stroke="#E5C08D" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="46" y1="112" x2="66" y2="107" stroke="#6E4427" strokeWidth="5" strokeLinecap="round" />
        </g>
        {/* Cue ball: glides toward the rack on hover */}
        <g className={styles.poolCueBall}>
          <circle cx="106" cy="96" r="8.5" fill="#FAF8F5" />
          <circle cx="103.5" cy="93.5" r="2.2" fill="#FFFFFF" opacity="0.9" />
        </g>
        {/* Object balls: gently fan out on hover */}
        <circle cx="192" cy="74" r="8.5" fill="#E6B422" className={styles.poolBallLead} />
        <circle cx="209" cy="65" r="8.5" fill="#D9483B" className={styles.poolBallTop} />
        <g className={styles.poolBallEight}>
          <circle cx="209" cy="83" r="8.5" fill="#232326" />
          <circle cx="209" cy="83" r="3.4" fill="#FAF8F5" />
        </g>
        <circle cx="226" cy="56" r="8.5" fill="#3B82C4" className={styles.poolBallTop} />
        <circle cx="226" cy="74" r="8.5" fill="#7D52B8" className={styles.poolBallRight} />
        <circle cx="226" cy="92" r="8.5" fill="#E07234" className={styles.poolBallBottom} />
        <defs>
          <radialGradient id="pool-felt-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(160 88) rotate(90) scale(70 135)">
            <stop stopColor="#359E7A" stopOpacity="0.45" />
            <stop offset="1" stopColor="#124736" stopOpacity="0.35" />
          </radialGradient>
        </defs>
      </svg>
    </div>
  );
}

const MEOW_MINI_GRID = [
  { r: 0, mark: '' }, { r: 0, mark: 'cat', order: 0 }, { r: 1, mark: 'x' }, { r: 1, mark: '' },
  { r: 0, mark: 'x' }, { r: 2, mark: 'x' }, { r: 2, mark: '' }, { r: 1, mark: 'cat', order: 1 },
  { r: 3, mark: 'cat', order: 2 }, { r: 2, mark: '' }, { r: 4, mark: 'x' }, { r: 4, mark: '' },
  { r: 3, mark: '' }, { r: 3, mark: 'x' }, { r: 4, mark: 'cat', order: 3 }, { r: 4, mark: 'x' }
];

function MeowCover() {
  return (
    <div className={`${styles.coverStage} ${styles.coverMeow}`} aria-hidden="true">
      <div className={styles.meowMiniBoard}>
        {MEOW_MINI_GRID.map((cell, index) => (
          <span key={index} className={styles.meowMiniCell} data-region={cell.r}>
            {cell.mark === 'cat' ? (
              <svg
                viewBox="0 0 32 32"
                className={styles.meowMiniCat}
                style={{ transitionDelay: `${(cell.order ?? 0) * 45}ms` }}
              >
                <path d="M6 5.5 11.5 10a12 12 0 0 1 9 0L26 5.5c.8-.6 1.8 0 1.8 1V17c0 6.2-5.3 10.5-11.8 10.5S4.2 23.2 4.2 17V6.5c0-1 1-1.6 1.8-1Z" fill="currentColor" />
                <circle cx="11.6" cy="17" r="2" fill="hsl(var(--surface))" />
                <circle cx="20.4" cy="17" r="2" fill="hsl(var(--surface))" />
              </svg>
            ) : cell.mark === 'x' ? (
              <span className={styles.meowMiniCross} />
            ) : null}
          </span>
        ))}
      </div>
    </div>
  );
}

const BLOCKS_MINI_GRID = [
  0, 0, 4, 4, 0,
  2, 0, 4, 0, 0,
  2, 2, 1, 1, 1,
  0, 3, 3, 5, 0,
  0, 3, 5, 5, 6
];

function BlocksCover() {
  return (
    <div className={`${styles.coverStage} ${styles.coverBlocks}`} aria-hidden="true">
      <div className={styles.blocksMiniBoard}>
        {BLOCKS_MINI_GRID.map((tone, index) => {
          const isClearRow = index >= 10 && index <= 14;
          return (
            <span key={index} className={styles.blocksMiniSlot}>
              {tone > 0 ? (
                <span
                  className={styles.blocksMiniBlock}
                  data-tone={tone}
                  data-clear-row={isClearRow || undefined}
                />
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function OrbitCover() {
  return (
    <div className={`${styles.coverStage} ${styles.coverOrbit}`} aria-hidden="true">
      <svg viewBox="0 0 320 176" className={styles.coverSvg} fill="none">
        {/* Subtle compass ticks */}
        <circle cx="160" cy="88" r="68" stroke="hsl(var(--foreground) / 0.1)" strokeWidth="1" strokeDasharray="2 9" />
        {/* Dual orbital rails */}
        <circle cx="160" cy="88" r="56" stroke="hsl(var(--primary) / 0.52)" strokeWidth="2.4" className={styles.orbitOuterRail} />
        <circle cx="160" cy="88" r="38" stroke="hsl(var(--foreground) / 0.2)" strokeWidth="1.6" />
        {/* Inner solid barrier arc */}
        <path d="M 192.9 69 A 38 38 0 0 1 192.9 107" stroke="hsl(var(--foreground) / 0.78)" strokeWidth="7" strokeLinecap="round" />
        {/* Outer fragile crimson crystal */}
        <g className={styles.orbitCrystal} transform="translate(211 65) rotate(24)">
          <polygon points="0,-9 8,-2 6,7 0,9 -6,7 -8,-2" fill="hsl(var(--danger))" />
          <path d="M -3,-3 L 0,1 L 3,-2 M 0,1 L -1,5" stroke="hsl(0 0% 100% / 0.8)" strokeWidth="1.2" strokeLinecap="round" />
        </g>
        {/* Inner glowing energy diamond */}
        <g transform="translate(132 114)">
          <polygon points="0,-6.5 4.2,0 0,6.5 -4.2,0" fill="hsl(var(--primary))" />
          <polygon points="0,-3 2,0 0,3 -2,0" fill="hsl(0 0% 100% / 0.85)" />
        </g>
        {/* Luminous orb + tapered trail */}
        <g className={styles.orbitRunner}>
          <path d="M 110 64 A 56 56 0 0 1 160 32" stroke="url(#orbit-trail)" strokeWidth="6" strokeLinecap="round" />
          <circle cx="160" cy="32" r="14" fill="hsl(var(--accent) / 0.24)" />
          <circle cx="160" cy="32" r="6.5" fill="hsl(var(--primary))" />
          <circle cx="158.5" cy="30.5" r="2.6" fill="hsl(0 0% 100% / 0.9)" />
        </g>
        <defs>
          <linearGradient id="orbit-trail" x1="110" y1="64" x2="160" y2="32" gradientUnits="userSpaceOnUse">
            <stop stopColor="hsl(var(--primary))" stopOpacity="0" />
            <stop offset="1" stopColor="hsl(var(--primary))" stopOpacity="0.85" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

function StickCover() {
  return (
    <div className={styles.coverStage} aria-hidden="true">
      <svg viewBox="0 0 320 176" className={styles.coverSvg} fill="none">
        <defs>
          <linearGradient id="stick-cover-sky" x1="0" y1="0" x2="0" y2="176" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2B193D" />
            <stop offset="0.56" stopColor="#8C3B55" />
            <stop offset="1" stopColor="#F59C6B" />
          </linearGradient>
          <radialGradient id="stick-cover-sun" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(226 56) scale(48)">
            <stop stopColor="#FFE5B8" stopOpacity="0.65" />
            <stop offset="1" stopColor="#FFE5B8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="176" fill="url(#stick-cover-sky)" />
        {/* Sun & glow */}
        <circle cx="226" cy="56" r="48" fill="url(#stick-cover-sun)" />
        <circle cx="226" cy="56" r="20" fill="#FFE5B8" />
        {/* Distant hills */}
        <path d="M0 124 Q80 100 160 118 T320 112 L320 176 L0 176 Z" fill="rgba(58,28,56,0.52)" />
        {/* Pillars */}
        <rect x="44" y="114" width="56" height="62" rx="4" fill="#1F1326" />
        <rect x="45" y="114" width="54" height="2" rx="1" fill="rgba(255,172,126,0.5)" />
        <rect x="206" y="114" width="58" height="62" rx="4" fill="#1F1326" />
        <rect x="207" y="114" width="56" height="2" rx="1" fill="rgba(255,172,126,0.5)" />
        {/* Red heart bullseye */}
        <g className={styles.stickHeart}>
          <rect x="228" y="114" width="14" height="4" rx="2" fill="#FF4757" />
          <path d="M235 108 C231 105 232 101.5 235 104 C238 101.5 239 105 235 108 Z" fill="#FF4757" />
        </g>
        {/* Bridge stick */}
        <line x1="100" y1="115" x2="235" y2="115" stroke="#26172E" strokeWidth="4" strokeLinecap="round" />
        {/* Hanging star coin */}
        <g className={styles.stickCoin}>
          <line x1="154" y1="117" x2="154" y2="132" stroke="rgba(255,209,102,0.5)" strokeWidth="1" />
          <circle cx="154" cy="138" r="7.5" fill="#FFD166" />
          <path d="M154 133.5 L155.3 136.7 L158.5 138 L155.3 139.3 L154 142.5 L152.7 139.3 L149.5 138 L152.7 136.7 Z" fill="#FFF3C4" />
        </g>
        {/* Silhouette hero: glides across bridge on hover */}
        <g className={styles.stickHero}>
          <path d="M74 97 Q66 95 60 99" stroke="#FF4D5A" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="74" y="92" width="13" height="17" rx="6" fill="#18141C" />
          <rect x="74" y="95" width="13" height="3" fill="#FF4D5A" />
          <circle cx="83.5" cy="97.5" r="1.5" fill="#FFFFFF" />
          <line x1="78" y1="108" x2="77" y2="114" stroke="#18141C" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="83" y1="108" x2="84" y2="114" stroke="#18141C" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}

function ArenaCover() {
  return (
    <div className={styles.coverStage} aria-hidden="true">
      <svg viewBox="0 0 320 176" className={styles.coverSvg} fill="none">
        {/* Tactical grid */}
        <path
          d="M 40 0 V 176 M 80 0 V 176 M 120 0 V 176 M 160 0 V 176 M 200 0 V 176 M 240 0 V 176 M 280 0 V 176 M 0 44 H 320 M 0 88 H 320 M 0 132 H 320"
          stroke="hsl(var(--border) / 0.65)"
          strokeWidth="1"
        />
        {/* Chrono slow field ring */}
        <circle
          cx="116"
          cy="94"
          r="46"
          fill="hsl(var(--info) / 0.12)"
          stroke="hsl(var(--info) / 0.65)"
          strokeWidth="1.6"
          strokeDasharray="6 5"
        />
        {/* Pulse shockwave */}
        <circle
          cx="116"
          cy="94"
          r="28"
          stroke="hsl(var(--primary) / 0.45)"
          strokeWidth="2.5"
        />
        {/* Sniper red telegraph line */}
        <line
          x1="256"
          y1="52"
          x2="130"
          y2="90"
          stroke="hsl(var(--danger) / 0.55)"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        {/* Friendly energy bolts */}
        <circle cx="152" cy="82" r="4" fill="hsl(var(--primary))" />
        <circle cx="176" cy="74" r="3.5" fill="hsl(var(--primary) / 0.78)" />
        {/* Player agent */}
        <g transform="translate(116 94) rotate(-18)">
          <circle cx="0" cy="0" r="15" fill="hsl(var(--primary) / 0.22)" />
          <rect x="4" y="-3" width="14" height="6" rx="2" fill="hsl(var(--foreground))" />
          <circle cx="0" cy="0" r="10.5" fill="hsl(var(--primary))" stroke="hsl(var(--surface))" strokeWidth="2" />
          <circle cx="3" cy="0" r="3" fill="hsl(0 0% 100% / 0.9)" />
        </g>
        {/* Sniper enemy */}
        <g transform="translate(256 52) rotate(162)">
          <polygon points="12,0 -9,8 -9,-8" fill="hsl(var(--accent))" stroke="hsl(var(--surface))" strokeWidth="1.5" />
        </g>
        {/* Chaser enemies */}
        <g transform="translate(226 126) rotate(-155)">
          <polygon points="11,0 -3,8 -8,0 -3,-8" fill="hsl(var(--danger))" stroke="hsl(var(--surface))" strokeWidth="1.5" />
        </g>
        <g transform="translate(72 44) rotate(48)">
          <polygon points="10,0 -3,7 -7,0 -3,-7" fill="hsl(var(--warning))" stroke="hsl(var(--surface))" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}
