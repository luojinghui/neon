export const arcadeGames = [
  { id: 'merge', title: '合成乐园', tagline: '轻滑投放，合出新伙伴', badge: '水果 / 星球 / 萌宠', tone: 'warning' },
  { id: 'city', title: '吞噬都市', tagline: '吞掉街区，十秒反扑', badge: '黑洞混战 · 2–4 人', tone: 'primary' },
  { id: 'ink', title: '领地战争', tagline: '圈地扩张，截断尾迹', badge: '圈地对决 · 2–4 人', tone: 'info' },
  { id: 'road', title: '穿越小镇', tagline: '跳过车流，搭木筏过河', badge: '跳跃竞速 · 2–4 人', tone: 'success' }
] as const;

export type ArcadeId = (typeof arcadeGames)[number]['id'];
