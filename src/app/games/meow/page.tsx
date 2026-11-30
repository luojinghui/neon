import type { Metadata } from 'next';
import { MeowGame } from '@/app/soul/games/meow/MeowGame';
import { SoloGameShell } from '../SoloGameShell';

export const metadata: Metadata = {
  title: '一只猫一格 · 星游',
  description: '每行、每列、每个色块各放一只猫，猫和猫不能相邻。'
};

export default function MeowGamePage() {
  return (
    <SoloGameShell title="一只猫一格" gameId="meow">
      <MeowGame />
    </SoloGameShell>
  );
}
