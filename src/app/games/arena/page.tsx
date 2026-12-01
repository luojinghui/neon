import type { Metadata } from 'next';
import { SoloGameShell } from '../SoloGameShell';
import { ArenaGame } from './ArenaGame';

export const metadata: Metadata = {
  title: '霓虹特工 · 星游',
  description: '双端自适应俯视角竞技场动作小游戏：走位瞄准、无敌冲刺擦弹，释放弹反波与时间力场破局。'
};

export default function ArenaGamePage() {
  return (
    <SoloGameShell title="霓虹特工" gameId="arena" playfield="arena">
      <ArenaGame />
    </SoloGameShell>
  );
}
