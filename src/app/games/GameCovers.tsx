'use client';

import type { GameId } from './catalog';
import styles from './games-hub.module.css';

/**
 * 小游戏列表卡片的互动封面。
 * 球台绿呢、谜题色块与彩色方块属于游戏内容数据，外层容器与 UI 仍跟随主题变量。
 */
export function GameCover({ id }: { id: GameId }) {
  if (id === 'pool') return <PoolCover />;
  if (id === 'meow') return <MeowCover />;
  if (id === 'stick') return <StickCover />;
  if (id === 'orbit') return <OrbitCover />;
  if (id === 'arena') return <ArenaCover />;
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

/* 双轨与特工的封面沿用各自舞台的夜色，是画面内容，不随主题变化 */
function OrbitCover() {
  return (
    <div className={styles.coverStage} aria-hidden="true">
      <svg viewBox="0 0 320 176" preserveAspectRatio="xMidYMid slice" className={styles.coverSvg} fill="none">
        <defs>
          <radialGradient id="orbit-cover-sky" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(160 88) scale(190)">
            <stop stopColor="#3B2670" />
            <stop offset="1" stopColor="#120B26" />
          </radialGradient>
          <linearGradient id="orbit-cover-planet" x1="136" y1="62" x2="184" y2="114" gradientUnits="userSpaceOnUse">
            <stop stopColor="#B79CFF" />
            <stop offset="1" stopColor="#5B3BB0" />
          </linearGradient>
          <linearGradient id="orbit-cover-trail" x1="98" y1="62" x2="160" y2="20" gradientUnits="userSpaceOnUse">
            <stop stopColor="#7BE9FF" stopOpacity="0" />
            <stop offset="1" stopColor="#7BE9FF" />
          </linearGradient>
        </defs>
        <rect width="320" height="176" fill="url(#orbit-cover-sky)" />
        <path d="M34 30h.1M72 142h.1M52 92h.1M284 34h.1M266 132h.1M250 70h.1M96 24h.1M226 160h.1" stroke="#D9CCFF" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
        <circle cx="160" cy="88" r="66" stroke="#8C74E8" strokeOpacity=".34" strokeWidth="15" />
        <circle cx="160" cy="88" r="44" stroke="#8C74E8" strokeOpacity=".22" strokeWidth="15" />
        <circle cx="160" cy="88" r="25" fill="url(#orbit-cover-planet)" />
        <path d="M137 84q22 9 46-3M140 98q20 6 38-1" stroke="#fff" strokeOpacity=".22" strokeWidth="3" strokeLinecap="round" />
        <path d="M196 62a44 44 0 0 1 7 36" stroke="#FF5D7A" strokeWidth="12" strokeLinecap="round" />
        <path className={styles.orbitCrystal} d="M160 121l3.4 7 7.6 1-5.6 5.3 1.4 7.7-6.8-3.7-6.8 3.7 1.4-7.7-5.6-5.3 7.6-1Z" fill="#FFD166" />
        <g className={styles.orbitRunner}>
          <path d="M98 66A66 66 0 0 1 160 22" stroke="url(#orbit-cover-trail)" strokeWidth="11" strokeLinecap="round" />
          <circle cx="160" cy="22" r="9.5" fill="#7BE9FF" />
          <circle cx="163" cy="20" r="3.5" fill="#fff" />
        </g>
      </svg>
    </div>
  );
}

function StickCover() {
  return (
    <div className={styles.coverStage} aria-hidden="true">
      <svg viewBox="0 0 320 176" preserveAspectRatio="xMidYMid slice" className={styles.coverSvg} fill="none">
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
        <rect x="202" y="114" width="66" height="62" rx="4" fill="#1F1326" />
        <rect x="203" y="114" width="64" height="2" rx="1" fill="rgba(255,172,126,0.5)" />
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
      <svg viewBox="0 0 320 176" preserveAspectRatio="xMidYMid slice" className={styles.coverSvg} fill="none">
        <defs>
          <linearGradient id="arena-cover-floor" x1="0" y1="0" x2="320" y2="176" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0B1130" />
            <stop offset="1" stopColor="#2A0F3F" />
          </linearGradient>
          <radialGradient id="arena-cover-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(136 96) scale(78)">
            <stop stopColor="#2FE6FF" stopOpacity=".42" />
            <stop offset="1" stopColor="#2FE6FF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="320" height="176" fill="url(#arena-cover-floor)" />
        <path d="M40 0v176M80 0v176M120 0v176M160 0v176M200 0v176M240 0v176M280 0v176M0 8h320M0 48h320M0 88h320M0 128h320M0 168h320" stroke="#6C7BFF" strokeOpacity=".16" />
        <circle cx="136" cy="96" r="78" fill="url(#arena-cover-glow)" />
        <circle cx="136" cy="96" r="40" stroke="#2FE6FF" strokeOpacity=".45" strokeWidth="2" />
        <g className={styles.arenaBolts} stroke="#9FF6FF" strokeWidth="4" strokeLinecap="round">
          <path d="M160 85l10-4.500M182 75l10-4.500M118 77l-7-8" />
        </g>
        <g className={styles.arenaAgent}>
          <path d="M98 118l22-13" stroke="#2FE6FF" strokeOpacity=".35" strokeWidth="13" strokeLinecap="round" />
          <circle cx="136" cy="96" r="14" fill="#2FE6FF" />
          <path d="M133 97l15-7" stroke="#0B1130" strokeWidth="6" strokeLinecap="round" />
        </g>
        <path d="M218 44l17 10v20l-17 10-17-10V54Z" fill="#FF3D9A" fillOpacity=".24" stroke="#FF3D9A" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="218" cy="64" r="5" fill="#FFD0E6" />
        <path d="M94 38l12 19H82Z" fill="#FFB13D" fillOpacity=".3" stroke="#FFB13D" strokeWidth="3" strokeLinejoin="round" />
        <path d="M206 124h20v20h-20Z" fill="#A66BFF" fillOpacity=".3" stroke="#A66BFF" strokeWidth="3" strokeLinejoin="round" />
        <path d="M262 100l11 17h-22Z" fill="#FFB13D" fillOpacity=".3" stroke="#FFB13D" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
