import type { ItemId, UpgradeId } from './engine';

export type GlyphName = ItemId | UpgradeId | 'dash' | 'overdrive' | 'boss';

const DASH = 'M12.5 5l7 7-7 7M4.5 5l7 7-7 7';
const BOLT = 'M13 2 5 13.5h6L10 22l9-12.5h-6.5z';
const SLOW = 'M6.5 3h11M6.5 21h11M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9';
const BEAM = 'M2.5 12h19M6 7.5h9M9 16.5h9';
const TURRET = 'M5 20.5h14M8 20.5l1.2-6h5.6l1.2 6M8 9.5h8v5H8zM12 9.5v-6';

// 技能与强化的专用图形，通用图标库里没有对应含义
const PATHS: Record<GlyphName, string> = {
  dash: DASH,
  overdrive: BOLT,
  boss: 'M4 5l4 3.5h8L20 5l-1 9-4 5.5H9L5 14zM8.5 12.5l2 1.5M15.5 12.5l-2 1.5',
  pulse: 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M6 6a8.5 8.5 0 0 0 0 12M18 6a8.5 8.5 0 0 1 0 12',
  slow: SLOW,
  beam: BEAM,
  turret: TURRET,
  'fire-rate': BOLT,
  'damage-up': 'M12 2.5l2.4 6.1 6.1-2-2.3 5.6 3.3 4.3-6 .1-2.3 5.1-3.6-4.8-5.6 1.7 1.8-5.8-3.3-4.4 6.2-.4z',
  'move-dash': DASH,
  'item-cd': 'M20 12a8 8 0 1 1-2.6-5.9M20 3v4.2h-4.2M12 8v4.3l3 1.8',
  multishot: 'M3.5 12h13M3.5 12 16 6M3.5 12 16 18M20.5 12h.01M19.5 4.5h.01M19.5 19.5h.01',
  pierce: 'M2.5 12h18M16.5 7.5 21 12l-4.5 4.5M9.5 4v4.5M9.5 15.5V20',
  repair: 'M9.2 3.5h5.6v5.7h5.7v5.6h-5.7v5.7H9.2v-5.7H3.5V9.2h5.7z',
  'equip-slow': SLOW,
  'equip-beam': BEAM,
  'equip-turret': TURRET
};

export function Glyph({ name }: { name: GlyphName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>;
}

/** 冷却环：ratio 为 1 时是整圈。 */
export function CooldownRing({ ratio, className }: { ratio: number; className?: string }) {
  return <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
    <circle cx="50" cy="50" r="46" pathLength={1} />
    <circle cx="50" cy="50" r="46" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - ratio} data-value />
  </svg>;
}
