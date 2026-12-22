import type { Tone } from './engine';

/**
 * 战场是固定的霓虹夜色，敌我和危险全靠颜色区分，不能随页面皮肤或明暗变化，
 * 所以 canvas 单独用这一份色板；HUD 和弹层仍然走主题变量。
 */
export const TONES: Record<Tone, string> = {
  player: '#4df3ff',
  gold: '#ffd84d',
  // 敌弹与所有落点、冲撞预警共用这一个红，看到红就躲
  danger: '#ff3d5e',
  heal: '#4dffa3',
  slow: '#6f8cff',
  beam: '#ff7bf2',
  white: '#ffffff',
  chaser: '#ff4fa8',
  sniper: '#b48cff',
  charger: '#ffab2e',
  spinner: '#c8ff4a',
  splitter: '#ff8763',
  boss: '#ff3f8f'
};

export const SCENE = {
  sky: '#05040f',
  skyGlow: '#1d1147',
  city: ['#0d0b24', '#120f30', '#0a0820'],
  windows: ['#4df3ff', '#ff4fa8', '#ffd84d', '#7d6bff'],
  floor: ['#14133a', '#121132', '#171543'],
  floorLight: '#5a4fd6',
  centerLight: '#33207c',
  edgeA: '#17556f',
  edgeB: '#6b1c5c',
  seam: '#070616',
  grid: '#5146c9',
  railA: '#4df3ff',
  railB: '#ff4fa8',
  cliff: '#1c1850',
  shadow: '#02010a',
  hull: '#0d0b22',
  hullLight: '#2c2a63'
} as const;
