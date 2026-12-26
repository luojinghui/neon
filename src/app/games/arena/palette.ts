import type { Tone } from './engine';

/**
 * Canvas 的阵营色不随外层主题变化。青白为玩家，蓝为友方，红为敌人，
 * 橙色为攻击预警。形状和明暗同时表明身份，HUD 和弹层仍走主题变量。
 */
export const TONES: Record<Tone, string> = {
  player: '#62f6ff',
  gold: '#ffd568',
  danger: '#ff304b',
  heal: '#55ffa6',
  slow: '#539aff',
  beam: '#75c0ff',
  white: '#ffffff',
  chaser: '#ff526a',
  sniper: '#ff6577',
  charger: '#ff6161',
  spinner: '#ff4c64',
  splitter: '#ff5865',
  boss: '#ff405d'
};

export const SCENE = {
  sky: '#05040f',
  skyGlow: '#1d1147',
  city: ['#0d0b24', '#120f30', '#0a0820'],
  windows: ['#4df3ff', '#ff4fa8', '#ffd84d', '#7d6bff'],
  floor: '#0b1022',
  hostileHull: '#47132b',
  hostileCore: '#ffbfbb',
  warning: '#ff883e',
  floorLight: '#5a4fd6',
  centerLight: '#33207c',
  edgeA: '#17556f',
  edgeB: '#6b1c5c',
  grid: '#5146c9',
  railA: '#4df3ff',
  railB: '#ff4fa8',
  cliff: '#1c1850',
  shadow: '#02010a',
  hull: '#0d0b22',
  hullLight: '#2c2a63'
} as const;

type SceneTheme = Partial<Record<'floorLight' | 'centerLight' | 'edgeA' | 'edgeB' | 'grid' | 'railA' | 'railB' | 'cliff', string>>;

/** 每章只换地板和护栏的灯光，避开敌弹的红色，敌我辨识不受影响。 */
const THEMES: SceneTheme[] = [
  {},
  { floorLight: '#2f9f9a', centerLight: '#0f4a52', edgeA: '#15665a', edgeB: '#2b3f8f', grid: '#2b8f9c', railA: '#4dffc4', railB: '#6f8cff', cliff: '#0f2f45' },
  { floorLight: '#b07a34', centerLight: '#4d3318', edgeA: '#6b4a17', edgeB: '#4a2a6b', grid: '#8a6a3c', railA: '#ffc24d', railB: '#a06bff', cliff: '#33241c' },
  { floorLight: '#3f74e0', centerLight: '#173a80', edgeA: '#1a4a86', edgeB: '#17646f', grid: '#3a66cc', railA: '#5aa8ff', railB: '#4df3ff', cliff: '#142a55' },
  { floorLight: '#5fae3f', centerLight: '#23501f', edgeA: '#3b6b1a', edgeB: '#155f55', grid: '#4f9440', railA: '#b4ff4a', railB: '#3dffb0', cliff: '#1b3a20' },
  { floorLight: '#c25ad6', centerLight: '#5a2277', edgeA: '#6b2b78', edgeB: '#70591c', grid: '#a04cc4', railA: '#f08bff', railB: '#ffd84d', cliff: '#3a1a52' }
];

export const sceneFor = (chapter: number) => ({ ...SCENE, ...THEMES[chapter % THEMES.length] });
