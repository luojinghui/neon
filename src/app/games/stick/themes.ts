/**
 * Visual themes & character skins for 星桥 (Star Bridge).
 *
 * Canvas palettes are content-data palettes (analogous to paint/cloth palettes)
 * while all surrounding page/control chrome consumes `src/styles/index.css` tokens.
 */

export type StickThemeId = 'sunset' | 'cyber' | 'dawn' | 'aurora';
export type HeroSkinId = 'wanderer' | 'cat' | 'mecha' | 'spirit';

export interface StickTheme {
  id: StickThemeId;
  name: string;
  /** Preview swatch gradient stops for the theme picker dot. */
  swatch: [string, string];
  /** Vertical sky gradient from top -> mid -> horizon. */
  sky: [string, string, string];
  /** Celestial body (sun / moon / cyber sun). */
  celestial: {
    color: string;
    glow: string;
    radius: number;
    xRatio: number;
    yRatio: number;
    striped?: boolean;
  };
  /** Distant parallax hills / skyline silhouettes (back -> front). */
  hills: [string, string];
  /** Subtle ambient particles (petals / stars / neon dust). */
  ambientColor: string;
  /** Whether to draw twinkling starfield in the upper sky. */
  stars: boolean;
  /** Whether to draw synthwave perspective grid near the horizon. */
  cyberGrid?: boolean;
  /** Whether to draw undulating aurora ribbons. */
  auroraRibbons?: [string, string];
  /** Pillar body gradient (top -> bottom) & subtle top rim highlight. */
  pillarTop: string;
  pillarBottom: string;
  pillarRim: string;
  pillarEdge?: string;
  pillarRail: string;
  /** Bridge stick stroke color & optional neon glow. */
  stickColor: string;
  stickGlow?: string;
  /** Red heart bullseye color & glow. */
  bullseyeColor: string;
  bullseyeGlow: string;
  /** Hanging star coin colors. */
  coinFill: string;
  coinRim: string;
  coinGlow: string;
  /** HUD text tone over the sky ('light' for dark skies, 'dark' for bright skies). */
  hudInk: 'light' | 'dark';
}

export const STICK_THEMES: readonly StickTheme[] = [
  {
    id: 'sunset',
    name: '暮光剪影',
    swatch: ['#ff8a5b', '#4a2545'],
    sky: ['#2b193d', '#8c3b55', '#f59c6b'],
    celestial: {
      color: '#ffe5b8',
      glow: 'rgba(255, 190, 125, 0.42)',
      radius: 56,
      xRatio: 0.72,
      yRatio: 0.32
    },
    hills: ['rgba(58, 28, 56, 0.52)', 'rgba(34, 17, 39, 0.78)'],
    ambientColor: 'rgba(255, 224, 185, 0.55)',
    stars: true,
    pillarTop: '#1f1326',
    pillarBottom: '#110a16',
    pillarRim: 'rgba(255, 172, 126, 0.45)',
    pillarRail: 'rgba(255, 196, 152, 0.32)',
    stickColor: '#26172e',
    stickGlow: 'rgba(255, 165, 120, 0.35)',
    bullseyeColor: '#ff4757',
    bullseyeGlow: 'rgba(255, 71, 87, 0.55)',
    coinFill: '#ffd166',
    coinRim: '#fff3c4',
    coinGlow: 'rgba(255, 209, 102, 0.55)',
    hudInk: 'light'
  },
  {
    id: 'cyber',
    name: '赛博霓虹',
    swatch: ['#00f5d4', '#f72585'],
    sky: ['#0e0a26', '#2a165a', '#68247f'],
    celestial: {
      color: '#ff2e93',
      glow: 'rgba(255, 46, 147, 0.52)',
      radius: 62,
      xRatio: 0.68,
      yRatio: 0.34,
      striped: true
    },
    hills: ['rgba(66, 30, 114, 0.52)', 'rgba(39, 19, 76, 0.68)'],
    ambientColor: 'rgba(0, 245, 212, 0.65)',
    stars: true,
    cyberGrid: true,
    pillarTop: '#161b3d',
    pillarBottom: '#0a0d22',
    pillarRim: '#00f5d4',
    pillarEdge: 'rgba(0, 245, 212, 0.48)',
    pillarRail: 'rgba(0, 245, 212, 0.45)',
    stickColor: '#00f5d4',
    stickGlow: 'rgba(0, 245, 212, 0.65)',
    bullseyeColor: '#ff2e63',
    bullseyeGlow: 'rgba(255, 46, 99, 0.7)',
    coinFill: '#ffe600',
    coinRim: '#ffffff',
    coinGlow: 'rgba(255, 230, 0, 0.6)',
    hudInk: 'light'
  },
  {
    id: 'dawn',
    name: '暖橘星晨',
    swatch: ['#f6a06e', '#fdf3e7'],
    sky: ['#fce8d5', '#f9cba7', '#f39c73'],
    celestial: {
      color: '#fff9ef',
      glow: 'rgba(255, 244, 224, 0.6)',
      radius: 52,
      xRatio: 0.76,
      yRatio: 0.28
    },
    hills: ['rgba(218, 134, 100, 0.36)', 'rgba(164, 92, 74, 0.45)'],
    ambientColor: 'rgba(255, 250, 240, 0.65)',
    stars: false,
    pillarTop: '#332421',
    pillarBottom: '#1f1514',
    pillarRim: 'rgba(255, 216, 184, 0.5)',
    pillarRail: 'rgba(92, 54, 42, 0.32)',
    stickColor: '#2f211e',
    bullseyeColor: '#e63946',
    bullseyeGlow: 'rgba(230, 57, 70, 0.45)',
    coinFill: '#ffb703',
    coinRim: '#fff8d6',
    coinGlow: 'rgba(255, 183, 3, 0.48)',
    hudInk: 'dark'
  },
  {
    id: 'aurora',
    name: '星夜极光',
    swatch: ['#38f2af', '#1e2b58'],
    sky: ['#0a1a34', '#183c66', '#336c8e'],
    celestial: {
      color: '#eef6ff',
      glow: 'rgba(180, 224, 255, 0.42)',
      radius: 36,
      xRatio: 0.78,
      yRatio: 0.24
    },
    hills: ['rgba(30, 74, 108, 0.48)', 'rgba(18, 48, 76, 0.66)'],
    ambientColor: 'rgba(114, 245, 200, 0.58)',
    stars: true,
    auroraRibbons: ['rgba(56, 242, 175, 0.28)', 'rgba(128, 114, 255, 0.22)'],
    pillarTop: '#0d1c2e',
    pillarBottom: '#050c17',
    pillarRim: '#5ef5c8',
    pillarEdge: 'rgba(94, 245, 200, 0.46)',
    pillarRail: 'rgba(94, 245, 200, 0.4)',
    stickColor: '#d9fff3',
    stickGlow: 'rgba(72, 240, 185, 0.45)',
    bullseyeColor: '#ff4d6d',
    bullseyeGlow: 'rgba(255, 77, 109, 0.65)',
    coinFill: '#ffd166',
    coinRim: '#fff9e6',
    coinGlow: 'rgba(255, 209, 102, 0.55)',
    hudInk: 'light'
  }
];

export interface HeroSkin {
  id: HeroSkinId;
  name: string;
  body: string;
  accent: string;
  eye: string;
}

export const HERO_SKINS: readonly HeroSkin[] = [
  {
    id: 'wanderer',
    name: '红巾旅人',
    body: '#18141c',
    accent: '#ff4d5a',
    eye: '#ffffff'
  },
  {
    id: 'cat',
    name: '黑曜星猫',
    body: '#1c1824',
    accent: '#ffb703',
    eye: '#ffe066'
  },
  {
    id: 'mecha',
    name: '霓虹机甲',
    body: '#1c2438',
    accent: '#00f5d4',
    eye: '#00f5d4'
  },
  {
    id: 'spirit',
    name: '微光星灵',
    body: '#f7f4ff',
    accent: '#ff8a5b',
    eye: '#261b33'
  }
];

export function getStickTheme(id: string): StickTheme {
  return STICK_THEMES.find(item => item.id === id) ?? STICK_THEMES[0];
}

export function getHeroSkin(id: string): HeroSkin {
  return HERO_SKINS.find(item => item.id === id) ?? HERO_SKINS[0];
}
