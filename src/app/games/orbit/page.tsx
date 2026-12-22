import type { Metadata } from 'next';
import { SoloGameShell } from '../SoloGameShell';

export const metadata: Metadata = {
  title: '双轨跃迁 · 星游',
  description: '在内外两条轨道间切换，躲开障碍，收集星星，攒满能量撞碎一切。'
};

export default function OrbitGamePage() {
  return <SoloGameShell title="双轨跃迁" gameId="orbit" playfield="square" />;
}
