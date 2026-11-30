import type { Metadata } from 'next';
import { BlocksGame } from '@/app/soul/games/blocks/BlocksGame';
import { SoloGameShell } from '../SoloGameShell';

export const metadata: Metadata = {
  title: '落一块 · 星游',
  description: '把候选方块拖进 8×8 棋盘，填满整行或整列即可消除，连续消除叠加连击。'
};

export default function BlocksGamePage() {
  return (
    <SoloGameShell title="落一块" gameId="blocks">
      <BlocksGame />
    </SoloGameShell>
  );
}
