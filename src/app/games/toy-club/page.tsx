import { GameStageRenderer } from '../GameStageRenderer';
import { SoloGameShell } from '../SoloGameShell';

export const metadata = {
  title: '玩具车俱乐部 · 星游',
  description: '书桌、厨房、游戏房三张迷你赛道，和三辆对手车同场竞速，漂移攒火花、捡电池放氮气，还能改装赛道分享给朋友。'
};

export default function ToyClubPage() {
  return (
    <SoloGameShell title="玩具车俱乐部" playfield="arena">
      <GameStageRenderer gameId="toy-club" />
    </SoloGameShell>
  );
}
