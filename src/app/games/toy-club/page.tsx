import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = {
  title: '玩具车俱乐部 · 星游',
  description: '在书桌上搭一条迷你赛道，操控遥控赛车漂移过弯，再约朋友来试圈。'
};

export default function ToyClubPage() {
  return (
    <SoloGameShell title="玩具车俱乐部" playfield="arena">
      <GameStageRenderer gameId="toy-club" />
    </SoloGameShell>
  );
}
