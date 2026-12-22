import type { Metadata } from 'next';
import { GamesHub } from './GamesHub';

export const metadata: Metadata = {
  title: '星游 · Soul 星球',
  description: 'Soul 星球小游戏集合：中式八球、一只猫一格、落一块、星桥、双轨跃迁、霓虹特工，随时随手开一局。'
};

export default function GamesPage() {
  return <GamesHub />;
}
