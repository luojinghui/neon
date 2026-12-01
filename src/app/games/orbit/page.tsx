import type { Metadata } from 'next';
import { SoloGameShell } from '../SoloGameShell';
import { OrbitGame } from './OrbitGame';

export const metadata: Metadata = {
  title: '星轨跳跃 · 星游',
  description: '在双轨星环间零延迟跃迁，蓄能冲刺撞碎红色晶体，感受极速星轨心流。'
};

export default function OrbitGamePage() {
  return (
    <SoloGameShell title="双轨跃迁" gameId="orbit" playfield="square">
      <OrbitGame />
    </SoloGameShell>
  );
}
